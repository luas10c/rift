import {
  DEFAULT_ENGINE_ID,
  getEngineSpec,
  normalizeEngine as normalizeEngineId
} from '#/engines/registry'
import type { EngineId, EngineSpec } from '#/engines/types'

export type { EngineId, EngineSpec, EngineFeatures, EngineDefinitions } from '#/engines/types'
export { ENGINES, engineShortLabel, getEngineSpec, iconBuildForEngine, listEngines } from '#/engines/registry'
export {
  resolveEngineDefinitions,
  useEngineDefinitions,
  type ResolvedEngineDefinitions,
  type SelectOptionItem
} from '#/engines/definitions'
export {
  engineNamespace,
  flushPendingEngineTranslations,
  registerEngineTranslations,
  resolveEngineObject,
  translateForEngine,
  unregisterEngineTranslations,
  type EngineTranslationCatalog
} from '#/engines/i18n'

export const DEFAULT_ENGINE: EngineId = DEFAULT_ENGINE_ID

const getSpec = (engine: EngineId): EngineSpec => getEngineSpec(engine)!

export function normalizeEngine(value: unknown): EngineId {
  return normalizeEngineId(value)
}

export type TemplateTableKey = 'creature_template' | 'item_template' | 'quest_template' | 'gameobject_template'

const ITEM_ADDON_UI_KEYS = new Set(['minmoneyloot', 'maxmoneyloot', 'foodtype'])

/**
 * Returns whether a form field is supported by the selected engine (either directly
 * on the template table or via a paired auxiliary table/mapping).
 */
export function isTemplateFieldVisible(
  engine: EngineId,
  table: TemplateTableKey,
  key: string
): boolean {
  const spec = getEngineSpec(engine)
  if (!spec) return true
  const lower = key.toLowerCase()
  const excluded = spec.tables[table].writeExcludedKeys ?? []
  if (!excluded.some((k) => k.toLowerCase() === lower)) {
    return true
  }
  if (table === 'creature_template' && lower === 'faction' && spec.tables.creature_template.faction === 'dual') {
    return true
  }
  if (table === 'item_template' && spec.features?.itemAddonTable && ITEM_ADDON_UI_KEYS.has(lower)) {
    return true
  }
  return false
}

export type ItemFlagField = 'flags' | 'flagsextra' | 'flagscustom'

export function itemScriptNameExpression(engine: EngineId): string {
  return getSpec(engine).tables.item_template.scriptName.expression
}

export function itemScriptNameJoin(engine: EngineId): string {
  return getSpec(engine).tables.item_template.scriptName.join ?? ''
}

export function itemSelectColumns(engine: EngineId): string {
  const columns = getSpec(engine).tables.item_template.selectColumns.map((col) => `i.\`${col}\``)
  columns.push(`${itemScriptNameExpression(engine)} AS \`ScriptName\``)
  return columns.join(', ')
}

const ITEM_FLAG_KEY_MAP: Record<ItemFlagField, string> = {
  flags: 'Flags',
  flagsextra: 'FlagsExtra',
  flagscustom: 'flagsCustom'
}

export function engineDefinesFlagField(engine: EngineId, field: ItemFlagField): boolean {
  return getEngineSpec(engine)?.tables.item_template.selectColumns.includes(ITEM_FLAG_KEY_MAP[field]) ?? false
}

export type ItemSearchFilters = {
  search?: string
  entry?: string
  name?: string
  description?: string
  script?: string
  classId?: string
  subclass?: string
  quality?: string
  inventorytype?: string
  inventoryType?: string
  displayid?: string
  requiredLevelMin?: number
  requiredLevelMax?: number
  itemLevelMin?: number
  itemLevelMax?: number
  statType?: string
  armorMin?: number
  armorMax?: number
  buyPriceMin?: number
  buyPriceMax?: number
  sellPriceMin?: number
  sellPriceMax?: number
  bonding?: string
  stackableMin?: number
  stackableMax?: number
  material?: string
  verifiedBuild?: number | string
  scriptOnly?: boolean
  hasDescription?: boolean
  orderBy?: string
  direction?: 'asc' | 'desc'
  limit?: number
  offset?: number
}

export type ItemSearchQuery = {
  sql: string
  values: Array<string | number>
}

export type SqlQuery = ItemSearchQuery

function clampLimitOffset(limit?: number, offset?: number) {
  return {
    limit: Math.max(1, Math.min(limit ?? 50, 500)),
    offset: Math.max(0, offset ?? 0)
  }
}

function appendVerifiedBuildFilter(
  where: string[],
  values: Array<string | number>,
  verifiedColumn: string | null | undefined,
  verifiedBuild: number | string | undefined
) {
  if (verifiedColumn === null) return
  if (verifiedBuild === undefined || String(verifiedBuild).trim() === '') return
  const parsed = Number(verifiedBuild)
  if (!Number.isNaN(parsed)) {
    where.push(`\`i\`.\`${verifiedColumn ?? 'VerifiedBuild'}\` = ?`)
    values.push(parsed)
  }
}

function appendRangeFilters(
  where: string[],
  values: Array<string | number>,
  column: string,
  min?: number,
  max?: number
) {
  if (min !== undefined && !Number.isNaN(min)) {
    where.push(`\`i\`.\`${column}\` >= ?`)
    values.push(min)
  }
  if (max !== undefined && !Number.isNaN(max)) {
    where.push(`\`i\`.\`${column}\` <= ?`)
    values.push(max)
  }
}

function mapTableRowToFormValues(
  columns: Array<string>,
  row: Array<string | null>,
  aliases: Record<string, string>,
  dropKeys: string[] = [],
  dropPatterns: RegExp[] = []
): Record<string, string> {
  const result: Record<string, string> = {}
  for (let i = 0; i < columns.length; i += 1) {
    const colLower = columns[i].toLowerCase()
    if (dropKeys.includes(colLower) || dropPatterns.some((re) => re.test(colLower))) {
      continue
    }
    const value = row[i]
    const targetKey = aliases[colLower] ?? colLower
    result[targetKey] = value == null ? '' : String(value)
  }
  return result
}

function buildItemFilterClauses(
  engine: EngineId,
  filters: ItemSearchFilters = {}
): { where: string[], values: Array<string | number> } {
  const values: Array<string | number> = []
  const where: string[] = []

  const search = filters.search?.trim()
  if (search) {
    const like = `%${search}%`
    const scriptExpr = getSpec(engine).tables.item_template.scriptName.expression
    where.push(
      `(\`i\`.\`name\` LIKE ? OR ${scriptExpr} LIKE ? OR \`i\`.\`entry\` LIKE ? OR \`i\`.\`description\` LIKE ?)`
    )
    values.push(like, like, like, like)
  }

  const entry = filters.entry?.trim()
  if (entry) {
    where.push('`i`.`entry` LIKE ?')
    values.push(`%${entry}%`)
  }

  const name = filters.name?.trim()
  if (name) {
    where.push('`i`.`name` LIKE ?')
    values.push(`%${name}%`)
  }

  const description = filters.description?.trim()
  if (description) {
    where.push('`i`.`description` LIKE ?')
    values.push(`%${description}%`)
  }

  const script = filters.script?.trim()
  if (script) {
    where.push(`${getSpec(engine).tables.item_template.scriptName.expression} LIKE ?`)
    values.push(`%${script}%`)
  }

  if (filters.classId && filters.classId !== 'All') {
    where.push('`i`.`class` = ?')
    values.push(filters.classId)
  }

  if (filters.subclass && filters.subclass !== 'All') {
    where.push('`i`.`subclass` = ?')
    values.push(filters.subclass)
  }

  if (filters.quality && filters.quality !== 'All') {
    where.push('`i`.`Quality` = ?')
    values.push(filters.quality)
  }

  const invType = filters.inventorytype ?? filters.inventoryType
  if (invType && invType !== 'All') {
    where.push('`i`.`InventoryType` = ?')
    values.push(invType)
  }

  const displayid = filters.displayid?.trim()
  if (displayid) {
    where.push('`i`.`displayid` LIKE ?')
    values.push(`%${displayid}%`)
  }

  appendRangeFilters(where, values, 'RequiredLevel', filters.requiredLevelMin, filters.requiredLevelMax)
  appendRangeFilters(where, values, 'ItemLevel', filters.itemLevelMin, filters.itemLevelMax)

  const statType = filters.statType?.trim()
  if (statType && statType !== 'All') {
    where.push(
      '(? IN (`i`.`stat_type1`, `i`.`stat_type2`, `i`.`stat_type3`, `i`.`stat_type4`, `i`.`stat_type5`, `i`.`stat_type6`, `i`.`stat_type7`, `i`.`stat_type8`, `i`.`stat_type9`, `i`.`stat_type10`))'
    )
    values.push(statType)
  }

  if (!getSpec(engine).tables.item_template.writeExcludedKeys.includes('armor')) {
    appendRangeFilters(where, values, 'armor', filters.armorMin, filters.armorMax)
  }

  appendRangeFilters(where, values, 'BuyPrice', filters.buyPriceMin, filters.buyPriceMax)
  appendRangeFilters(where, values, 'SellPrice', filters.sellPriceMin, filters.sellPriceMax)

  if (filters.bonding && filters.bonding !== 'All' && String(filters.bonding).trim() !== '') {
    where.push('`i`.`bonding` = ?')
    values.push(filters.bonding)
  }

  appendRangeFilters(where, values, 'stackable', filters.stackableMin, filters.stackableMax)

  if (filters.material && filters.material !== 'All' && String(filters.material).trim() !== '') {
    where.push('`i`.`Material` = ?')
    values.push(filters.material)
  }

  appendVerifiedBuildFilter(where, values, getSpec(engine).tables.item_template.verifiedColumn, filters.verifiedBuild)

  if (filters.scriptOnly) {
    where.push(getSpec(engine).tables.item_template.scriptOnly)
  }

  if (filters.hasDescription) {
    where.push('`i`.`description` IS NOT NULL AND `i`.`description` <> \'\'')
  }

  return { where, values }
}

export function buildItemSearchQuery(
  engine: EngineId,
  filters: ItemSearchFilters = {}
): ItemSearchQuery {
  const { where, values } = buildItemFilterClauses(engine, filters)
  const orderBy = filters.orderBy ?? 'entry'
  const dir = filters.direction === 'desc' ? 'DESC' : 'ASC'
  const { limit, offset } = clampLimitOffset(filters.limit, filters.offset)
  const join = itemScriptNameJoin(engine)
  const whereClause = where.length > 0 ? ` WHERE ${where.join(' AND ')}` : ''
  return {
    sql: `SELECT ${itemSelectColumns(engine)} FROM \`item_template\` \`i\`${join}${whereClause} ORDER BY \`i\`.\`${orderBy}\` ${dir} LIMIT ${limit} OFFSET ${offset}`,
    values
  }
}

export function buildItemCountQuery(
  engine: EngineId,
  filters: ItemSearchFilters = {}
): ItemSearchQuery {
  const { where, values } = buildItemFilterClauses(engine, filters)
  const whereClause = where.length > 0 ? ` WHERE ${where.join(' AND ')}` : ''
  return {
    sql: `SELECT COUNT(*) AS total FROM \`item_template\` \`i\`${itemScriptNameJoin(engine)}${whereClause}`,
    values
  }
}

export function buildItemFullRowQuery(
  engine: EngineId,
  entry: number
): ItemSearchQuery {
  const scriptName = getSpec(engine).tables.item_template.scriptName
  if (scriptName.mode === 'join') {
    return {
      sql: 'SELECT `i`.*, `isn`.`ScriptName` AS `ScriptName` FROM `item_template` `i` LEFT JOIN `item_script_names` `isn` ON `isn`.`Id` = `i`.`entry` WHERE `i`.`entry` = ?',
      values: [entry]
    }
  }
  return {
    sql: 'SELECT `i`.* FROM `item_template` `i` WHERE `i`.`entry` = ?',
    values: [entry]
  }
}

export function buildItemByEntryQuery(
  engine: EngineId,
  entry: number
): ItemSearchQuery {
  return buildItemFullRowQuery(engine, entry)
}

/**
 * Plain single-table row read used when the join-based full-row query fails
 * (e.g. a SkyFire DB without `item_script_names`/`item_template_addon`).
 */
export function buildItemFallbackRowQuery(entry: number): ItemSearchQuery {
  return {
    sql: 'SELECT * FROM `item_template` WHERE `entry` = ?',
    values: [entry]
  }
}

/**
 * Best-effort `item_template_addon` row (SkyFire): money loot, food type,
 * flags-custom and spell PPM chance live there instead of `item_template`.
 * Aliased to the lowercase form keys the editors/tooltip consume.
 */
export function buildItemAddonRowQuery(engine: EngineId, entry: number): ItemSearchQuery | null {
  if (!getEngineSpec(engine)?.features?.itemAddonTable) return null
  return {
    sql: 'SELECT `FlagsCu` AS `flagsCustom`, `FoodType`, `MinMoneyLoot`, `MaxMoneyLoot`, `SpellPPMChance` AS `spellppmRate_1` FROM `item_template_addon` WHERE `Id` = ?',
    values: [entry]
  }
}

export function itemRowToFormValues(
  columns: Array<string>,
  row: Array<string | null>,
  engine: EngineId = DEFAULT_ENGINE
): Record<string, string> {
  const itemSpec = getSpec(engine).tables.item_template
  return mapTableRowToFormValues(
    columns,
    row,
    itemSpec.formAliases,
    itemSpec.formDropKeys,
    itemSpec.formDropPatterns.map((p) => new RegExp(p))
  )
}

export type CreatureSearchFilters = {
  entry?: string
  name?: string
  subname?: string
  script?: string
  type?: string
  rank?: string
  faction?: string
  npcflag?: string | number
  family?: string
  movementType?: string
  verifiedBuild?: string | number
  minLevel?: number
  maxLevel?: number
  scriptOnly?: boolean
  aiOnly?: boolean
  orderBy?: string
  direction?: 'asc' | 'desc'
  limit?: number
  offset?: number
}

function buildCreatureFilterClauses(
  engine: EngineId,
  filters: CreatureSearchFilters = {}
): { where: string[], values: Array<string | number> } {
  const values: Array<string | number> = []
  const where: string[] = []

  const entry = filters.entry?.trim()
  if (entry) {
    where.push('`i`.`entry` LIKE ?')
    values.push(`%${entry}%`)
  }

  const name = filters.name?.trim()
  if (name) {
    where.push('`i`.`name` LIKE ?')
    values.push(`%${name}%`)
  }

  const subname = filters.subname?.trim()
  if (subname) {
    where.push('`i`.`subname` LIKE ?')
    values.push(`%${subname}%`)
  }

  const script = filters.script?.trim()
  if (script) {
    where.push('`i`.`ScriptName` LIKE ?')
    values.push(`%${script}%`)
  }

  const isCmangos = engine.startsWith('cmangos-')
  const typeColumn = isCmangos ? 'CreatureType' : 'type'
  const npcFlagColumn = isCmangos ? 'NpcFlags' : 'npcflag'

  if (filters.type && filters.type !== 'All') {
    where.push(`\`i\`.\`${typeColumn}\` = ?`)
    values.push(filters.type)
  }

  if (filters.rank && filters.rank !== 'All') {
    const rankColumn = getSpec(engine).tables.creature_template.rankColumn ?? 'rank'
    where.push(`\`i\`.\`${rankColumn}\` = ?`)
    values.push(filters.rank)
  }

  const faction = filters.faction?.trim()
  if (faction) {
    if (getSpec(engine).tables.creature_template.faction === 'dual') {
      where.push('(`i`.`faction_A` = ? OR `i`.`faction_H` = ?)')
      values.push(faction, faction)
    } else {
      where.push('`i`.`faction` = ?')
      values.push(faction)
    }
  }

  if (filters.npcflag !== undefined && String(filters.npcflag).trim() !== '') {
    const flag = Number(filters.npcflag)
    if (!Number.isNaN(flag) && flag > 0) {
      where.push(`(\`i\`.\`${npcFlagColumn}\` & ?) = ?`)
      values.push(flag, flag)
    }
  }

  if (filters.family && filters.family !== 'All' && String(filters.family).trim() !== '') {
    where.push('`i`.`family` = ?')
    values.push(filters.family)
  }

  if (filters.movementType && filters.movementType !== 'All' && String(filters.movementType).trim() !== '') {
    where.push('`i`.`MovementType` = ?')
    values.push(filters.movementType)
  }

  appendVerifiedBuildFilter(where, values, getSpec(engine).tables.creature_template.verifiedColumn, filters.verifiedBuild)
  appendRangeFilters(where, values, 'minlevel', filters.minLevel, undefined)
  appendRangeFilters(where, values, 'maxlevel', undefined, filters.maxLevel)

  if (filters.scriptOnly) {
    where.push(getSpec(engine).tables.creature_template.scriptOnly)
  }
  if (filters.aiOnly) {
    where.push(getSpec(engine).tables.creature_template.aiOnly)
  }

  return { where, values }
}

export function buildCreatureSearchQuery(
  engine: EngineId,
  filters: CreatureSearchFilters = {}
): SqlQuery {
  const { where, values } = buildCreatureFilterClauses(engine, filters)
  const orderBy = filters.orderBy ?? 'entry'
  const dir = filters.direction === 'desc' ? 'DESC' : 'ASC'
  const { limit, offset } = clampLimitOffset(filters.limit, filters.offset)
  const whereClause = where.length > 0 ? ` WHERE ${where.join(' AND ')}` : ''
  const factionCol = getSpec(engine).tables.creature_template.faction === 'dual' ? '`faction_A` AS `faction`, ' : ''
  const rankColumn = getSpec(engine).tables.creature_template.rankColumn ?? 'rank'
  const typeColumn = engine.startsWith('cmangos-') ? 'CreatureType' : 'type'
  const resolvedOrderBy = orderBy === 'rank' ? rankColumn : orderBy === 'type' ? typeColumn : orderBy
  return {
    sql: `SELECT i.\`entry\`, i.\`name\`, i.\`subname\`, i.\`minlevel\`, i.\`maxlevel\`, i.\`${rankColumn}\` AS \`rank\`, i.\`${typeColumn}\` AS \`type\`, ${factionCol}i.\`ScriptName\`, i.\`AIName\` FROM \`creature_template\` \`i\`${whereClause} ORDER BY \`i\`.\`${resolvedOrderBy}\` ${dir} LIMIT ${limit} OFFSET ${offset}`,
    values
  }
}

export function buildCreatureCountQuery(
  engine: EngineId,
  filters: CreatureSearchFilters = {}
): SqlQuery {
  const { where, values } = buildCreatureFilterClauses(engine, filters)
  const whereClause = where.length > 0 ? ` WHERE ${where.join(' AND ')}` : ''
  return {
    sql: `SELECT COUNT(*) AS total FROM \`creature_template\` \`i\`${whereClause}`,
    values
  }
}

export function buildCreatureFullRowQuery(entry: number): SqlQuery {
  return {
    sql: 'SELECT `i`.* FROM `creature_template` `i` WHERE `i`.`entry` = ?',
    values: [entry]
  }
}

export function creatureRowToFormValues(
  columns: Array<string>,
  row: Array<string | null>,
  engine: EngineId = DEFAULT_ENGINE
): Record<string, string> {
  return mapTableRowToFormValues(columns, row, getSpec(engine).tables.creature_template.formAliases)
}

export type QuestSearchFilters = {
  entry?: string
  title?: string
  sort?: string
  type?: string
  questLevelMin?: number
  questLevelMax?: number
  minLevelMin?: number
  minLevelMax?: number
  minLevel?: number
  maxLevel?: number
  requiredClasses?: string | number
  requiredRaces?: string | number
  rewardItem1?: string | number
  rewardChoiceItem1?: string | number
  prevQuestId?: string | number
  nextQuestId?: string | number
  exclusiveGroup?: string | number
  verifiedBuild?: string | number
  minRewardMoney?: number
  hasNextQuest?: boolean
  hasPreQuest?: boolean
  orderBy?: string
  direction?: 'asc' | 'desc'
  limit?: number
  offset?: number
}

function questListing(engine: EngineId) {
  return getSpec(engine).tables.quest_template.listing
}

function questSelectColumns(engine: EngineId): string {
  const listing = questListing(engine)
  return [
    `\`i\`.\`${listing.id}\` AS \`id\``,
    `\`i\`.\`${listing.logTitle}\` AS \`logtitle\``,
    `\`i\`.\`${listing.questLevel}\` AS \`questlevel\``,
    `\`i\`.\`${listing.minLevel}\` AS \`minlevel\``,
    `\`i\`.\`${listing.questType}\` AS \`questtype\``,
    `\`i\`.\`${listing.sortId}\` AS \`sortid\``,
    `\`i\`.\`${listing.rewardMoney}\` AS \`rewardmoney\``,
    `\`i\`.\`${listing.nextQuest}\` AS \`nextquestid\``
  ].join(', ')
}

function castLikeClause(col: string, val: string) {
  return {
    clause: `CAST(\`i\`.\`${col}\` AS CHAR) LIKE ?`,
    value: val
  }
}

function buildQuestFilterClauses(
  engine: EngineId,
  filters: QuestSearchFilters = {}
): { where: string[], values: Array<string | number> } {
  const values: Array<string | number> = []
  const where: string[] = []
  const listing = questListing(engine)

  const entry = filters.entry?.trim()
  if (entry) {
    const { clause, value } = castLikeClause(listing.id, `%${entry}%`)
    where.push(clause)
    values.push(value)
  }

  const title = filters.title?.trim()
  if (title) {
    where.push(`\`i\`.\`${listing.logTitle}\` LIKE ?`)
    values.push(`%${title}%`)
  }

  const sort = filters.sort?.trim()
  if (sort) {
    const { clause, value } = castLikeClause(listing.sortId, `%${sort}%`)
    where.push(clause)
    values.push(value)
  }

  if (filters.type && filters.type !== 'All') {
    where.push(`\`i\`.\`${listing.questType}\` = ?`)
    values.push(filters.type)
  }

  appendRangeFilters(where, values, listing.questLevel, filters.questLevelMin, filters.questLevelMax)
  appendRangeFilters(
    where,
    values,
    listing.minLevel,
    filters.minLevelMin ?? filters.minLevel,
    filters.minLevelMax ?? filters.maxLevel
  )

  const spec = getSpec(engine)
  const isCmangos = engine.startsWith('cmangos-')
  const isInlineQuest = (spec.features?.questDialogueInline ?? false) || isCmangos

  if (filters.requiredClasses !== undefined && String(filters.requiredClasses).trim() !== '') {
    const flag = Number(filters.requiredClasses)
    if (!Number.isNaN(flag) && flag > 0) {
      where.push(isInlineQuest ? '(`i`.`RequiredClasses` & ?) > 0' : '(`a`.`AllowableClasses` & ?) > 0')
      values.push(flag)
    }
  }

  if (filters.requiredRaces !== undefined && String(filters.requiredRaces).trim() !== '') {
    const flag = Number(filters.requiredRaces)
    if (!Number.isNaN(flag) && flag > 0) {
      const col = isInlineQuest ? 'RequiredRaces' : 'AllowableRaces'
      where.push(`(\`i\`.\`${col}\` & ?) > 0`)
      values.push(flag)
    }
  }

  if (filters.rewardItem1 !== undefined && String(filters.rewardItem1).trim() !== '') {
    const id = Number(filters.rewardItem1)
    if (!Number.isNaN(id) && id > 0) {
      const col = isCmangos ? 'RewItemId1' : isInlineQuest ? 'RewardItemId1' : 'RewardItem1'
      where.push(`\`i\`.\`${col}\` = ?`)
      values.push(id)
    }
  }

  if (filters.rewardChoiceItem1 !== undefined && String(filters.rewardChoiceItem1).trim() !== '') {
    const id = Number(filters.rewardChoiceItem1)
    if (!Number.isNaN(id) && id > 0) {
      const col = isCmangos ? 'RewChoiceItemId1' : 'RewardChoiceItemId1'
      where.push(`\`i\`.\`${col}\` = ?`)
      values.push(id)
    }
  }

  if (filters.prevQuestId !== undefined && String(filters.prevQuestId).trim() !== '') {
    const id = Number(filters.prevQuestId)
    if (!Number.isNaN(id) && id > 0) {
      where.push(!spec.hasPreQuest ? '`a`.`PrevQuestID` = ?' : '`i`.`PrevQuestId` = ?')
      values.push(id)
    }
  }

  if (filters.nextQuestId !== undefined && String(filters.nextQuestId).trim() !== '') {
    const id = Number(filters.nextQuestId)
    if (!Number.isNaN(id) && id > 0) {
      if (!spec.hasPreQuest) {
        where.push('(`a`.`NextQuestID` = ? OR `i`.`RewardNextQuest` = ?)')
        values.push(id, id)
      } else if (!isInlineQuest) {
        where.push('(`i`.`NextQuestId` = ? OR `i`.`RewardNextQuest` = ?)')
        values.push(id, id)
      } else {
        where.push('`i`.`NextQuestId` = ?')
        values.push(id)
      }
    }
  }

  if (filters.exclusiveGroup !== undefined && String(filters.exclusiveGroup).trim() !== '') {
    const id = Number(filters.exclusiveGroup)
    if (!Number.isNaN(id)) {
      where.push(isInlineQuest ? '`i`.`ExclusiveGroup` = ?' : '`a`.`ExclusiveGroup` = ?')
      values.push(id)
    }
  }

  appendVerifiedBuildFilter(where, values, getSpec(engine).tables.quest_template.verifiedColumn, filters.verifiedBuild)
  appendRangeFilters(where, values, listing.rewardMoney, filters.minRewardMoney, undefined)

  if (filters.hasNextQuest) {
    where.push(`\`i\`.\`${listing.nextQuest}\` > 0`)
  }

  if (filters.hasPreQuest && getSpec(engine).hasPreQuest) {
    where.push('`i`.`PrevQuestId` > 0')
  }

  return { where, values }
}

function questFiltersRequireAddon(engine: EngineId, filters: QuestSearchFilters): boolean {
  const spec = getSpec(engine)
  if (spec.features?.questDialogueInline || engine.startsWith('cmangos-')) return false
  return (
    (filters.requiredClasses !== undefined && String(filters.requiredClasses).trim() !== '')
    || (filters.exclusiveGroup !== undefined && String(filters.exclusiveGroup).trim() !== '')
    || (!spec.hasPreQuest && (
      (filters.prevQuestId !== undefined && String(filters.prevQuestId).trim() !== '')
      || (filters.nextQuestId !== undefined && String(filters.nextQuestId).trim() !== '')
    ))
  )
}

export function buildQuestSearchQuery(
  engine: EngineId,
  filters: QuestSearchFilters = {}
): SqlQuery {
  const { where, values } = buildQuestFilterClauses(engine, filters)
  const orderBy = filters.orderBy ?? 'id'
  const dir = filters.direction === 'desc' ? 'DESC' : 'ASC'
  const { limit, offset } = clampLimitOffset(filters.limit, filters.offset)
  const join = questFiltersRequireAddon(engine, filters) ? ' LEFT JOIN `quest_template_addon` `a` ON `a`.`ID` = `i`.`ID`' : ''
  const whereClause = where.length > 0 ? ` WHERE ${where.join(' AND ')}` : ''
  return {
    sql: `SELECT ${questSelectColumns(engine)} FROM \`quest_template\` \`i\`${join}${whereClause} ORDER BY \`${orderBy}\` ${dir} LIMIT ${limit} OFFSET ${offset}`,
    values
  }
}

export function buildQuestCountQuery(
  engine: EngineId,
  filters: QuestSearchFilters = {}
): SqlQuery {
  const { where, values } = buildQuestFilterClauses(engine, filters)
  const join = questFiltersRequireAddon(engine, filters) ? ' LEFT JOIN `quest_template_addon` `a` ON `a`.`ID` = `i`.`ID`' : ''
  const whereClause = where.length > 0 ? ` WHERE ${where.join(' AND ')}` : ''
  return {
    sql: `SELECT COUNT(*) AS total FROM \`quest_template\` \`i\`${join}${whereClause}`,
    values
  }
}

export function buildQuestFullRowQuery(id: number, engine?: EngineId): SqlQuery {
  const idCol = engine ? (getSpec(engine).tables.quest_template.listing?.id ?? 'ID') : 'ID'
  return {
    sql: `SELECT \`i\`.* FROM \`quest_template\` \`i\` WHERE \`i\`.\`${idCol}\` = ?`,
    values: [id]
  }
}

export function questRowToFormValues(
  engine: EngineId,
  columns: Array<string>,
  row: Array<string | null>
): Record<string, string> {
  const questSpec = getSpec(engine).tables.quest_template
  const dropPatterns = questSpec.formObjectiveTextPattern ? [new RegExp(questSpec.formObjectiveTextPattern)] : []
  const values = mapTableRowToFormValues(columns, row, questSpec.formAliases, questSpec.formDropKeys)
  if (dropPatterns.length === 0) return values
  for (const key of Object.keys(values)) {
    if (dropPatterns.some((re) => re.test(key))) {
      delete values[key]
    }
  }
  return values
}

export type GameObjectSearchFilters = {
  entry?: string
  name?: string
  script?: string
  type?: string
  displayId?: string
  aiName?: string
  minSize?: number
  maxSize?: number
  faction?: string
  flags?: string | number
  data0?: string | number
  data1?: string | number
  verifiedBuild?: string | number
  scriptOnly?: boolean
  hasAi?: boolean
  orderBy?: string
  direction?: 'asc' | 'desc'
  limit?: number
  offset?: number
}

function gameObjectListing(engine: EngineId) {
  return getSpec(engine).tables.gameobject_template.listing
}

function gameObjectSelectColumns(engine: EngineId): string {
  const listing = gameObjectListing(engine)
  return [
    `\`i\`.\`${listing.entry}\` AS \`entry\``,
    `\`i\`.\`${listing.name}\` AS \`name\``,
    `\`i\`.\`${listing.type}\` AS \`type\``,
    `\`i\`.\`${listing.displayId}\` AS \`displayid\``,
    `\`i\`.\`${listing.size}\` AS \`size\``,
    `\`i\`.\`${listing.aiName}\` AS \`ainame\``,
    `\`i\`.\`${listing.scriptName}\` AS \`scriptname\``
  ].join(', ')
}

function buildGameObjectFilterClauses(
  engine: EngineId,
  filters: GameObjectSearchFilters = {}
): { where: string[], values: Array<string | number> } {
  const values: Array<string | number> = []
  const where: string[] = []
  const listing = gameObjectListing(engine)

  const entry = filters.entry?.trim()
  if (entry) {
    where.push(`CAST(\`i\`.\`${listing.entry}\` AS CHAR) LIKE ?`)
    values.push(`%${entry}%`)
  }

  const name = filters.name?.trim()
  if (name) {
    where.push(`\`i\`.\`${listing.name}\` LIKE ?`)
    values.push(`%${name}%`)
  }

  const script = filters.script?.trim()
  if (script) {
    where.push(`\`i\`.\`${listing.scriptName}\` LIKE ?`)
    values.push(`%${script}%`)
  }

  if (filters.type && filters.type !== 'All') {
    where.push(`\`i\`.\`${listing.type}\` = ?`)
    values.push(filters.type)
  }

  const displayId = filters.displayId?.trim()
  if (displayId) {
    where.push(`CAST(\`i\`.\`${listing.displayId}\` AS CHAR) LIKE ?`)
    values.push(`%${displayId}%`)
  }

  const aiName = filters.aiName?.trim()
  if (aiName) {
    where.push(`\`i\`.\`${listing.aiName}\` LIKE ?`)
    values.push(`%${aiName}%`)
  }

  appendRangeFilters(where, values, listing.size, filters.minSize, filters.maxSize)

  const hasInlineGoAddon = getSpec(engine).features?.gameobjectInlineAddon ?? false

  if (filters.faction !== undefined && String(filters.faction).trim() !== '' && filters.faction !== 'All' && hasInlineGoAddon) {
    where.push('`i`.`faction` = ?')
    values.push(filters.faction)
  }

  if (filters.flags !== undefined && String(filters.flags).trim() !== '' && hasInlineGoAddon) {
    const flag = Number(filters.flags)
    if (!Number.isNaN(flag) && flag > 0) {
      where.push('(`i`.`flags` & ?) = ?')
      values.push(flag, flag)
    }
  }

  if (filters.data0 !== undefined && String(filters.data0).trim() !== '') {
    where.push('`i`.`data0` = ?')
    values.push(filters.data0)
  }

  if (filters.data1 !== undefined && String(filters.data1).trim() !== '') {
    where.push('`i`.`data1` = ?')
    values.push(filters.data1)
  }

  appendVerifiedBuildFilter(where, values, getSpec(engine).tables.gameobject_template.verifiedColumn, filters.verifiedBuild)

  if (filters.scriptOnly) {
    where.push(`\`i\`.\`${listing.scriptName}\` IS NOT NULL AND \`i\`.\`${listing.scriptName}\` <> ''`)
  }

  if (filters.hasAi) {
    where.push(`\`i\`.\`${listing.aiName}\` IS NOT NULL AND \`i\`.\`${listing.aiName}\` <> ''`)
  }

  return { where, values }
}

export function buildGameObjectSearchQuery(
  engine: EngineId,
  filters: GameObjectSearchFilters = {}
): SqlQuery {
  const { where, values } = buildGameObjectFilterClauses(engine, filters)
  const orderBy = filters.orderBy ?? 'entry'
  const dir = filters.direction === 'desc' ? 'DESC' : 'ASC'
  const { limit, offset } = clampLimitOffset(filters.limit, filters.offset)
  const whereClause = where.length > 0 ? ` WHERE ${where.join(' AND ')}` : ''
  return {
    sql: `SELECT ${gameObjectSelectColumns(engine)} FROM \`gameobject_template\` \`i\`${whereClause} ORDER BY \`${orderBy}\` ${dir} LIMIT ${limit} OFFSET ${offset}`,
    values
  }
}

export function buildGameObjectCountQuery(
  engine: EngineId,
  filters: GameObjectSearchFilters = {}
): SqlQuery {
  const { where, values } = buildGameObjectFilterClauses(engine, filters)
  const whereClause = where.length > 0 ? ` WHERE ${where.join(' AND ')}` : ''
  return {
    sql: `SELECT COUNT(*) AS total FROM \`gameobject_template\` \`i\`${whereClause}`,
    values
  }
}

export function buildGameObjectFullRowQuery(entry: number): SqlQuery {
  return {
    sql: 'SELECT `i`.* FROM `gameobject_template` `i` WHERE `i`.`entry` = ?',
    values: [entry]
  }
}

export function gameObjectRowToFormValues(
  columns: Array<string>,
  row: Array<string | null>,
  engine: EngineId = DEFAULT_ENGINE
): Record<string, string> {
  return mapTableRowToFormValues(columns, row, getSpec(engine).tables.gameobject_template.formAliases)
}
