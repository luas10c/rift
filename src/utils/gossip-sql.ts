/**
 * SQL builders, row mappers, and catalog metadata for Gossip editing
 * (`gossip_menu`, `gossip_menu_option`, `npc_text`, `broadcast_text`),
 * declaratively driven by the active engine extension spec (`getEngineSpec`).
 */

import { DEFAULT_ENGINE_ID, getEngineSpec } from '#/engines/registry'
import type {
  EngineBroadcastTextProfile,
  EngineGossipMenuOptionProfile,
  EngineGossipMenuProfile
} from '#/engines/types'
import { sqlLiteral, sqlStringLiteral } from '#/utils/sql-literal'

function sqlString(raw: string): string {
  return sqlStringLiteral(String(raw ?? ''))
}

function quoteId(identifier: string): string {
  return `\`${identifier.replaceAll('`', '')}\``
}

function isIntegerString(raw: string, min = -2147483648, max = 2147483647): boolean {
  const trimmed = String(raw ?? '').trim()
  if (trimmed === '') return false
  const n = Number(trimmed)
  return Number.isFinite(n) && Number.isInteger(n) && n >= min && n <= max
}

function isFloatString(raw: string, min = 0, max = 1000): boolean {
  const trimmed = String(raw ?? '').trim()
  if (trimmed === '') return false
  const n = Number(trimmed)
  return Number.isFinite(n) && n >= min && n <= max
}

export const GOSSIP_OPTION_ICONS: ReadonlyArray<{ value: string, label: string }> = [
  { value: '0', label: '0 · Chat (Balão)' },
  { value: '1', label: '1 · Vendor (Saco)' },
  { value: '2', label: '2 · Taxi (Asa)' },
  { value: '3', label: '3 · Trainer (Livro)' },
  { value: '4', label: '4 · Spirit Healer (Engrenagem)' },
  { value: '5', label: '5 · Innkeeper (Engrenagem)' },
  { value: '6', label: '6 · Banker (Dinheiro)' },
  { value: '7', label: '7 · Petitioner (Balão)' },
  { value: '8', label: '8 · Tabard (Escudo)' },
  { value: '9', label: '9 · Battlemaster (Espadas)' },
  { value: '10', label: '10 · Auctioneer (Ponto)' },
  { value: '11', label: '11 · Talent / Chat' },
  { value: '12', label: '12 · Quest / Chat' },
  { value: '13', label: '13 · Barber / Chat' },
  { value: '20', label: '20 · Transmog / Chat' }
]

export const GOSSIP_OPTION_TYPES: ReadonlyArray<{ value: string, label: string }> = [
  { value: '1', label: '1 · GOSSIP_OPTION_GOSSIP' },
  { value: '2', label: '2 · GOSSIP_OPTION_VENDOR' },
  { value: '3', label: '3 · GOSSIP_OPTION_TAXIVENDOR' },
  { value: '4', label: '4 · GOSSIP_OPTION_TRAINER' },
  { value: '5', label: '5 · GOSSIP_OPTION_SPIRITHEALER' },
  { value: '6', label: '6 · GOSSIP_OPTION_SPIRITGUIDE' },
  { value: '7', label: '7 · GOSSIP_OPTION_INNKEEPER' },
  { value: '8', label: '8 · GOSSIP_OPTION_BANKER' },
  { value: '9', label: '9 · GOSSIP_OPTION_PETITIONER' },
  { value: '10', label: '10 · GOSSIP_OPTION_TABARDDESIGNER' },
  { value: '11', label: '11 · GOSSIP_OPTION_BATTLEFIELD' },
  { value: '12', label: '12 · GOSSIP_OPTION_AUCTIONEER' },
  { value: '13', label: '13 · GOSSIP_OPTION_STABLEPET' },
  { value: '14', label: '14 · GOSSIP_OPTION_ARMORER' },
  { value: '15', label: '15 · GOSSIP_OPTION_UNLEARNTALENTS' },
  { value: '16', label: '16 · GOSSIP_OPTION_UNLEARNPETSKILLS' },
  { value: '17', label: '17 · GOSSIP_OPTION_LEARNDUALSPEC' },
  { value: '18', label: '18 · GOSSIP_OPTION_OUTDOORPVP' }
]

export type GossipMenuRow = {
  _id: string
  menuId: string
  textId: string
  verifiedBuild: string
}

export type GossipMenuOptionRow = {
  _id: string
  menuId: string
  optionId: string
  optionIcon: string
  optionText: string
  optionBroadcastTextId: string
  optionType: string
  optionNpcFlag: string
  actionMenuId: string
  actionPoiId: string
  boxCoded: string
  boxMoney: string
  boxText: string
  boxBroadcastTextId: string
  verifiedBuild: string
}

export type GossipMenuSummary = {
  menuId: number
  textId: number
  sampleText: string
  optionCount: number
  creatureCount: number
}

export type GossipReferencingCreature = {
  entry: number
  name: string
  subname: string
  npcflag: number
}

export type NpcTextSlot = {
  index: number
  text0: string
  text1: string
  probability: string
  broadcastTextId: string
  language: string
}

export type NpcTextRecord = {
  id: string
  slots: NpcTextSlot[]
  verifiedBuild: string
}

export type NpcTextSummary = {
  id: number
  sampleText: string
}

export type BroadcastTextRow = {
  id: string
  languageId: string
  maleText: string
  femaleText: string
  emoteId1: string
  emoteDelay1: string
  soundEntriesId: string
  flags: string
  verifiedBuild: string
}

export type ResolvedGossipSchema = {
  menu: Required<Omit<EngineGossipMenuProfile, 'verifiedColumn'>> & { verifiedColumn: string | null }
  option: Required<Omit<EngineGossipMenuOptionProfile, 'verifiedColumn' | 'optionBroadcastTextIdColumn' | 'boxBroadcastTextIdColumn'>> & {
    optionBroadcastTextIdColumn: string | null
    boxBroadcastTextIdColumn: string | null
    verifiedColumn: string | null
  }
  npcText: {
    table: string
    idColumn: string
    textPrefix: string
    probabilityPrefix: string
    broadcastTextIdPrefix: string | null
    languagePrefix: string | null
    verifiedColumn: string | null
    slotCount: number
  }
  broadcastText: {
    supported: boolean
    table: string
    idColumn: string
    languageIdColumn: string
    maleTextColumn: string
    femaleTextColumn: string
    emoteId1Column: string | null
    emoteDelay1Column: string | null
    soundEntriesIdColumn: string | null
    flagsColumn: string | null
    verifiedColumn: string | null
  }
  supportsSubMenus: boolean
  supportsBroadcastText: boolean
}

const DEFAULT_MENU_PROFILE: ResolvedGossipSchema['menu'] = {
  table: 'gossip_menu',
  menuIdColumn: 'MenuID',
  textIdColumn: 'TextID',
  verifiedColumn: 'VerifiedBuild'
}

const DEFAULT_OPTION_PROFILE: ResolvedGossipSchema['option'] = {
  table: 'gossip_menu_option',
  menuIdColumn: 'MenuID',
  optionIdColumn: 'OptionID',
  optionIconColumn: 'OptionIcon',
  optionTextColumn: 'OptionText',
  optionBroadcastTextIdColumn: 'OptionBroadcastTextID',
  optionTypeColumn: 'OptionType',
  optionNpcFlagColumn: 'OptionNpcFlag',
  actionMenuIdColumn: 'ActionMenuID',
  actionPoiIdColumn: 'ActionPoiID',
  boxCodedColumn: 'BoxCoded',
  boxMoneyColumn: 'BoxMoney',
  boxTextColumn: 'BoxText',
  boxBroadcastTextIdColumn: 'BoxBroadcastTextID',
  verifiedColumn: 'VerifiedBuild'
}

const DEFAULT_NPC_TEXT_PROFILE: ResolvedGossipSchema['npcText'] = {
  table: 'npc_text',
  idColumn: 'ID',
  textPrefix: 'text',
  probabilityPrefix: 'Probability',
  broadcastTextIdPrefix: 'BroadcastTextID',
  languagePrefix: null,
  verifiedColumn: 'VerifiedBuild',
  slotCount: 8
}

const DEFAULT_BROADCAST_TEXT_PROFILE: Omit<ResolvedGossipSchema['broadcastText'], 'supported'> = {
  table: 'broadcast_text',
  idColumn: 'ID',
  languageIdColumn: 'LanguageID',
  maleTextColumn: 'MaleText',
  femaleTextColumn: 'FemaleText',
  emoteId1Column: 'EmoteID1',
  emoteDelay1Column: 'EmoteDelay1',
  soundEntriesIdColumn: 'SoundEntriesID',
  flagsColumn: 'Flags',
  verifiedColumn: 'VerifiedBuild'
}

function nullableCol<T extends string>(
  obj: Record<string, unknown> | undefined,
  key: T,
  fallback: string | null
): string | null {
  if (!obj || !(key in obj)) return fallback
  const val = obj[key]
  return typeof val === 'string' && val.trim() !== '' ? val : null
}

export type GossipSchemaOverrides = {
  menuVerifiedColumn?: string | null
  optionVerifiedColumn?: string | null
  npcTextVerifiedColumn?: string | null
  broadcastTextVerifiedColumn?: string | null
}

/** Detects MySQL "Unknown column '<col>'" errors for optional schema columns. */
export function isUnknownColumnError(err: unknown, columnName: string | null): boolean {
  if (!columnName) return false
  const msg = err instanceof Error ? err.message : String(err)
  return /unknown column/i.test(msg) && msg.toLowerCase().includes(columnName.toLowerCase())
}

/**
 * Runs an engine-spec query using `verifiedColumn` and retries once with `null`
 * if the connected database omits that optional column (MySQL error 1054).
 */
export async function runWithVerifiedFallback<T>(
  verifiedColumn: string | null,
  run: (verifiedCol: string | null) => Promise<T>
): Promise<{ result: T, verifiedDisabled: boolean }> {
  try {
    return { result: await run(verifiedColumn), verifiedDisabled: false }
  } catch (err) {
    if (!isUnknownColumnError(err, verifiedColumn)) throw err
    return { result: await run(null), verifiedDisabled: true }
  }
}

/** Resolves all Gossip, NPC Text, and Broadcast Text table/column names from the engine spec. */
export function resolveGossipSchema(
  engine = DEFAULT_ENGINE_ID,
  overrides?: GossipSchemaOverrides
): ResolvedGossipSchema {
  const spec = getEngineSpec(engine)
  const gm = spec?.tables.gossip_menu
  const gmo = spec?.tables.gossip_menu_option
  const nt = spec?.tables.npc_text
  const bt = spec?.tables.broadcast_text as EngineBroadcastTextProfile | undefined

  const broadcastSupported = spec?.features?.broadcastText?.supported
    ?? (bt !== undefined ? true : !engine.toLowerCase().startsWith('skyfire'))

  const optionBroadcastCol = nullableCol(gmo as Record<string, unknown> | undefined, 'optionBroadcastTextIdColumn', DEFAULT_OPTION_PROFILE.optionBroadcastTextIdColumn)
  const boxBroadcastCol = nullableCol(gmo as Record<string, unknown> | undefined, 'boxBroadcastTextIdColumn', DEFAULT_OPTION_PROFILE.boxBroadcastTextIdColumn)

  const supportsBroadcastText = spec?.features?.gossip?.supportsBroadcastText
    ?? (broadcastSupported && Boolean(optionBroadcastCol))

  const menuVerifiedCol = overrides?.menuVerifiedColumn !== undefined
    ? overrides.menuVerifiedColumn
    : nullableCol(gm as Record<string, unknown> | undefined, 'verifiedColumn', DEFAULT_MENU_PROFILE.verifiedColumn)
  const optionVerifiedCol = overrides?.optionVerifiedColumn !== undefined
    ? overrides.optionVerifiedColumn
    : nullableCol(gmo as Record<string, unknown> | undefined, 'verifiedColumn', DEFAULT_OPTION_PROFILE.verifiedColumn)
  const npcTextVerifiedCol = overrides?.npcTextVerifiedColumn !== undefined
    ? overrides.npcTextVerifiedColumn
    : nullableCol(nt as Record<string, unknown> | undefined, 'verifiedColumn', DEFAULT_NPC_TEXT_PROFILE.verifiedColumn)
  const broadcastVerifiedCol = overrides?.broadcastTextVerifiedColumn !== undefined
    ? overrides.broadcastTextVerifiedColumn
    : nullableCol(bt as Record<string, unknown> | undefined, 'verifiedColumn', DEFAULT_BROADCAST_TEXT_PROFILE.verifiedColumn)

  return {
    menu: {
      table: gm?.table ?? DEFAULT_MENU_PROFILE.table,
      menuIdColumn: gm?.menuIdColumn ?? DEFAULT_MENU_PROFILE.menuIdColumn,
      textIdColumn: gm?.textIdColumn ?? DEFAULT_MENU_PROFILE.textIdColumn,
      verifiedColumn: menuVerifiedCol
    },
    option: {
      table: gmo?.table ?? DEFAULT_OPTION_PROFILE.table,
      menuIdColumn: gmo?.menuIdColumn ?? DEFAULT_OPTION_PROFILE.menuIdColumn,
      optionIdColumn: gmo?.optionIdColumn ?? DEFAULT_OPTION_PROFILE.optionIdColumn,
      optionIconColumn: gmo?.optionIconColumn ?? DEFAULT_OPTION_PROFILE.optionIconColumn,
      optionTextColumn: gmo?.optionTextColumn ?? DEFAULT_OPTION_PROFILE.optionTextColumn,
      optionBroadcastTextIdColumn: optionBroadcastCol,
      optionTypeColumn: nullableCol(gmo as Record<string, unknown> | undefined, 'optionTypeColumn', DEFAULT_OPTION_PROFILE.optionTypeColumn),
      optionNpcFlagColumn: gmo?.optionNpcFlagColumn ?? DEFAULT_OPTION_PROFILE.optionNpcFlagColumn,
      actionMenuIdColumn: gmo?.actionMenuIdColumn ?? DEFAULT_OPTION_PROFILE.actionMenuIdColumn,
      actionPoiIdColumn: gmo?.actionPoiIdColumn ?? DEFAULT_OPTION_PROFILE.actionPoiIdColumn,
      boxCodedColumn: gmo?.boxCodedColumn ?? DEFAULT_OPTION_PROFILE.boxCodedColumn,
      boxMoneyColumn: gmo?.boxMoneyColumn ?? DEFAULT_OPTION_PROFILE.boxMoneyColumn,
      boxTextColumn: gmo?.boxTextColumn ?? DEFAULT_OPTION_PROFILE.boxTextColumn,
      boxBroadcastTextIdColumn: boxBroadcastCol,
      verifiedColumn: optionVerifiedCol
    },
    npcText: {
      table: nt?.table ?? DEFAULT_NPC_TEXT_PROFILE.table,
      idColumn: nt?.idColumn ?? DEFAULT_NPC_TEXT_PROFILE.idColumn,
      textPrefix: nt?.textPrefix ?? DEFAULT_NPC_TEXT_PROFILE.textPrefix,
      probabilityPrefix: nt?.probabilityPrefix ?? DEFAULT_NPC_TEXT_PROFILE.probabilityPrefix,
      broadcastTextIdPrefix: nullableCol(nt as Record<string, unknown> | undefined, 'broadcastTextIdPrefix', DEFAULT_NPC_TEXT_PROFILE.broadcastTextIdPrefix),
      languagePrefix: nullableCol(nt as Record<string, unknown> | undefined, 'languagePrefix', DEFAULT_NPC_TEXT_PROFILE.languagePrefix),
      verifiedColumn: npcTextVerifiedCol,
      slotCount: typeof nt?.slotCount === 'number' && nt.slotCount > 0 ? Math.trunc(nt.slotCount) : DEFAULT_NPC_TEXT_PROFILE.slotCount
    },
    broadcastText: {
      supported: broadcastSupported,
      table: spec?.features?.broadcastText?.table ?? bt?.table ?? DEFAULT_BROADCAST_TEXT_PROFILE.table,
      idColumn: bt?.idColumn ?? DEFAULT_BROADCAST_TEXT_PROFILE.idColumn,
      languageIdColumn: bt?.languageIdColumn ?? DEFAULT_BROADCAST_TEXT_PROFILE.languageIdColumn,
      maleTextColumn: bt?.maleTextColumn ?? DEFAULT_BROADCAST_TEXT_PROFILE.maleTextColumn,
      femaleTextColumn: bt?.femaleTextColumn ?? DEFAULT_BROADCAST_TEXT_PROFILE.femaleTextColumn,
      emoteId1Column: nullableCol(bt as Record<string, unknown> | undefined, 'emoteId1Column', DEFAULT_BROADCAST_TEXT_PROFILE.emoteId1Column),
      emoteDelay1Column: nullableCol(bt as Record<string, unknown> | undefined, 'emoteDelay1Column', DEFAULT_BROADCAST_TEXT_PROFILE.emoteDelay1Column),
      soundEntriesIdColumn: nullableCol(bt as Record<string, unknown> | undefined, 'soundEntriesIdColumn', DEFAULT_BROADCAST_TEXT_PROFILE.soundEntriesIdColumn),
      flagsColumn: nullableCol(bt as Record<string, unknown> | undefined, 'flagsColumn', DEFAULT_BROADCAST_TEXT_PROFILE.flagsColumn),
      verifiedColumn: broadcastVerifiedCol
    },
    supportsSubMenus: spec?.features?.gossip?.supportsSubMenus ?? true,
    supportsBroadcastText
  }
}

let rowCounter = 0

export function nextGossipClientId(prefix = 'gossip'): string {
  rowCounter += 1
  return `${prefix}-${Date.now()}-${rowCounter}`
}

export function createEmptyGossipMenuRow(menuId = 0): GossipMenuRow {
  return {
    _id: nextGossipClientId('gm'),
    menuId: String(menuId),
    textId: '0',
    verifiedBuild: '0'
  }
}

export function createEmptyGossipOptionRow(menuId = 0, optionId = 0): GossipMenuOptionRow {
  return {
    _id: nextGossipClientId('gmo'),
    menuId: String(menuId),
    optionId: String(optionId),
    optionIcon: '0',
    optionText: '',
    optionBroadcastTextId: '0',
    optionType: '1',
    optionNpcFlag: '1',
    actionMenuId: '0',
    actionPoiId: '0',
    boxCoded: '0',
    boxMoney: '0',
    boxText: '',
    boxBroadcastTextId: '0',
    verifiedBuild: '0'
  }
}

export function createEmptyNpcTextRecord(id = 0, slotCount = 8): NpcTextRecord {
  const slots: NpcTextSlot[] = Array.from({ length: slotCount }, (_, index) => ({
    index,
    text0: '',
    text1: '',
    probability: index === 0 ? '1' : '0',
    broadcastTextId: '0',
    language: '0'
  }))
  return {
    id: String(id),
    slots,
    verifiedBuild: '0'
  }
}

export function createEmptyBroadcastTextRow(id = 0): BroadcastTextRow {
  return {
    id: String(id),
    languageId: '0',
    maleText: '',
    femaleText: '',
    emoteId1: '0',
    emoteDelay1: '0',
    soundEntriesId: '0',
    flags: '0',
    verifiedBuild: '0'
  }
}

export function gossipMenuSelectSql(
  engine = DEFAULT_ENGINE_ID,
  overrides?: GossipSchemaOverrides
): string {
  const { menu } = resolveGossipSchema(engine, overrides)
  const cols = [quoteId(menu.menuIdColumn), quoteId(menu.textIdColumn)]
  if (menu.verifiedColumn) cols.push(quoteId(menu.verifiedColumn))
  return `SELECT ${cols.join(', ')} FROM ${quoteId(menu.table)} WHERE ${quoteId(menu.menuIdColumn)} = ? ORDER BY ${quoteId(menu.textIdColumn)} ASC`
}

export function mapGossipMenuRow(row: Array<unknown>, hasVerifiedColumn = true): GossipMenuRow {
  const cell = (v: unknown, fallback = '0') => (v === null || v === undefined ? fallback : String(v))
  return {
    _id: nextGossipClientId('gm'),
    menuId: cell(row[0]),
    textId: cell(row[1]),
    verifiedBuild: hasVerifiedColumn ? cell(row[2]) : '0'
  }
}

export function gossipMenuOptionsSelectSql(
  engine = DEFAULT_ENGINE_ID,
  overrides?: GossipSchemaOverrides
): string {
  const { option } = resolveGossipSchema(engine, overrides)
  const cols = [
    quoteId(option.menuIdColumn),
    quoteId(option.optionIdColumn),
    quoteId(option.optionIconColumn),
    quoteId(option.optionTextColumn),
    option.optionBroadcastTextIdColumn ? quoteId(option.optionBroadcastTextIdColumn) : '0',
    option.optionTypeColumn ? quoteId(option.optionTypeColumn) : '0',
    quoteId(option.optionNpcFlagColumn),
    quoteId(option.actionMenuIdColumn),
    quoteId(option.actionPoiIdColumn),
    quoteId(option.boxCodedColumn),
    quoteId(option.boxMoneyColumn),
    quoteId(option.boxTextColumn),
    option.boxBroadcastTextIdColumn ? quoteId(option.boxBroadcastTextIdColumn) : '0',
    option.verifiedColumn ? quoteId(option.verifiedColumn) : '0'
  ]
  return `SELECT ${cols.join(', ')} FROM ${quoteId(option.table)} WHERE ${quoteId(option.menuIdColumn)} = ? ORDER BY ${quoteId(option.optionIdColumn)} ASC`
}

export function mapGossipOptionRow(row: Array<unknown>): GossipMenuOptionRow {
  const numCell = (v: unknown, fallback = '0') => (v === null || v === undefined ? fallback : String(v))
  const textCell = (v: unknown) => (v === null || v === undefined ? '' : String(v))
  return {
    _id: nextGossipClientId('gmo'),
    menuId: numCell(row[0]),
    optionId: numCell(row[1]),
    optionIcon: numCell(row[2]),
    optionText: textCell(row[3]),
    optionBroadcastTextId: numCell(row[4]),
    optionType: numCell(row[5], '1'),
    optionNpcFlag: numCell(row[6], '1'),
    actionMenuId: numCell(row[7]),
    actionPoiId: numCell(row[8]),
    boxCoded: numCell(row[9]),
    boxMoney: numCell(row[10]),
    boxText: textCell(row[11]),
    boxBroadcastTextId: numCell(row[12]),
    verifiedBuild: numCell(row[13])
  }
}

export function gossipReferencingCreaturesSql(engine = DEFAULT_ENGINE_ID): string {
  if (engine.startsWith('cmangos-')) {
    return 'SELECT `entry`, `name`, `subname`, `NpcFlags` AS `npcflag` FROM `creature_template` WHERE `GossipMenuId` = ? ORDER BY `entry` ASC LIMIT 50'
  }
  return 'SELECT `entry`, `name`, `subname`, `npcflag` FROM `creature_template` WHERE `gossip_menu_id` = ? ORDER BY `entry` ASC LIMIT 50'
}

export function gossipNextMenuIdSql(engine = DEFAULT_ENGINE_ID): string {
  const { menu } = resolveGossipSchema(engine)
  return `SELECT COALESCE(MAX(${quoteId(menu.menuIdColumn)}), 0) + 1 FROM ${quoteId(menu.table)}`
}

export function gossipSearchMenusQuery(
  params: { query?: string, limit?: number },
  engine = DEFAULT_ENGINE_ID
): { sql: string, values: Array<string | number> } {
  const { menu, option, npcText } = resolveGossipSchema(engine)
  const trimmed = (params.query ?? '').trim()
  const limit = Math.min(Math.max(1, Math.trunc(params.limit ?? 80)), 250)
  const text0Col = `${npcText.textPrefix}0_0`

  const whereParts: string[] = []
  const values: Array<string | number> = []

  const creatureGossipCol = engine.startsWith('cmangos-') ? 'GossipMenuId' : 'gossip_menu_id'
  if (trimmed !== '') {
    const pattern = `%${trimmed}%`
    const asNumber = Number(trimmed)
    const numericOr = Number.isInteger(asNumber) && asNumber > 0
      ? `\`m\`.${quoteId(menu.menuIdColumn)} = ? OR \`m\`.${quoteId(menu.textIdColumn)} = ? OR `
      : ''
    if (numericOr) {
      values.push(asNumber, asNumber)
    }
    whereParts.push(
      `(${numericOr}COALESCE(\`nt\`.${quoteId(text0Col)}, '') LIKE ? OR EXISTS (SELECT 1 FROM ${quoteId(option.table)} \`o2\` WHERE \`o2\`.${quoteId(option.menuIdColumn)} = \`m\`.${quoteId(menu.menuIdColumn)} AND COALESCE(\`o2\`.${quoteId(option.optionTextColumn)}, '') LIKE ?) OR EXISTS (SELECT 1 FROM \`creature_template\` \`c2\` WHERE \`c2\`.\`${creatureGossipCol}\` = \`m\`.${quoteId(menu.menuIdColumn)} AND \`c2\`.\`name\` LIKE ?))`
    )
    values.push(pattern, pattern, pattern)
  }

  const whereClause = whereParts.length > 0 ? `WHERE ${whereParts.join(' AND ')}` : ''
  const sql = `SELECT \`m\`.${quoteId(menu.menuIdColumn)}, MIN(\`m\`.${quoteId(menu.textIdColumn)}) AS text_id, COALESCE(MAX(\`nt\`.${quoteId(text0Col)}), '') AS sample_text, (SELECT COUNT(*) FROM ${quoteId(option.table)} \`o\` WHERE \`o\`.${quoteId(option.menuIdColumn)} = \`m\`.${quoteId(menu.menuIdColumn)}) AS option_count, (SELECT COUNT(*) FROM \`creature_template\` \`c\` WHERE \`c\`.\`${creatureGossipCol}\` = \`m\`.${quoteId(menu.menuIdColumn)}) AS creature_count FROM ${quoteId(menu.table)} \`m\` LEFT JOIN ${quoteId(npcText.table)} \`nt\` ON \`nt\`.${quoteId(npcText.idColumn)} = \`m\`.${quoteId(menu.textIdColumn)} ${whereClause} GROUP BY \`m\`.${quoteId(menu.menuIdColumn)} ORDER BY \`m\`.${quoteId(menu.menuIdColumn)} ASC LIMIT ${limit}`

  return { sql, values }
}

export function invalidGossipMenuRows(rows: ReadonlyArray<GossipMenuRow>): number[] {
  const invalid: number[] = []
  rows.forEach((row, index) => {
    const ok = isIntegerString(row.textId, 0) && isIntegerString(row.verifiedBuild)
    if (!ok) invalid.push(index + 1)
  })
  return invalid
}

export function invalidGossipOptionRows(rows: ReadonlyArray<GossipMenuOptionRow>): number[] {
  const invalid: number[] = []
  rows.forEach((row, index) => {
    const ok = isIntegerString(row.optionId, 0, 65535)
      && isIntegerString(row.optionIcon, 0, 255)
      && isIntegerString(row.optionType, 0, 255)
      && isIntegerString(row.optionNpcFlag, 0)
      && isIntegerString(row.actionMenuId, 0)
      && isIntegerString(row.actionPoiId, 0)
      && isIntegerString(row.boxCoded, 0, 255)
      && isIntegerString(row.boxMoney, 0)
      && isIntegerString(row.optionBroadcastTextId, 0)
      && isIntegerString(row.boxBroadcastTextId, 0)
      && isIntegerString(row.verifiedBuild)
    if (!ok) invalid.push(index + 1)
  })
  return invalid
}

export function gossipMenuFullSyncStatements(
  menuId: number,
  menuRows: ReadonlyArray<GossipMenuRow>,
  optionRows: ReadonlyArray<GossipMenuOptionRow>,
  engine = DEFAULT_ENGINE_ID,
  overrides?: GossipSchemaOverrides
): string[] {
  const id = Math.trunc(menuId)
  const { menu, option } = resolveGossipSchema(engine, overrides)
  const statements: string[] = []

  // Sync gossip_menu
  statements.push(`DELETE FROM ${quoteId(menu.table)} WHERE ${quoteId(menu.menuIdColumn)} = ${id};`)
  if (menuRows.length > 0) {
    const cols = [quoteId(menu.menuIdColumn), quoteId(menu.textIdColumn)]
    if (menu.verifiedColumn) cols.push(quoteId(menu.verifiedColumn))
    const tuples = menuRows.map((row) => {
      const vals = [String(id), sqlLiteral(row.textId)]
      if (menu.verifiedColumn) vals.push(sqlLiteral(row.verifiedBuild))
      return `(${vals.join(', ')})`
    }).join(', ')
    statements.push(`INSERT INTO ${quoteId(menu.table)} (${cols.join(', ')}) VALUES ${tuples};`)
  }

  // Sync gossip_menu_option
  statements.push(`DELETE FROM ${quoteId(option.table)} WHERE ${quoteId(option.menuIdColumn)} = ${id};`)
  if (optionRows.length > 0) {
    const cols = [
      quoteId(option.menuIdColumn),
      quoteId(option.optionIdColumn),
      quoteId(option.optionIconColumn),
      quoteId(option.optionTextColumn)
    ]
    if (option.optionBroadcastTextIdColumn) cols.push(quoteId(option.optionBroadcastTextIdColumn))
    if (option.optionTypeColumn) cols.push(quoteId(option.optionTypeColumn))
    cols.push(
      quoteId(option.optionNpcFlagColumn),
      quoteId(option.actionMenuIdColumn),
      quoteId(option.actionPoiIdColumn),
      quoteId(option.boxCodedColumn),
      quoteId(option.boxMoneyColumn),
      quoteId(option.boxTextColumn)
    )
    if (option.boxBroadcastTextIdColumn) cols.push(quoteId(option.boxBroadcastTextIdColumn))
    if (option.verifiedColumn) cols.push(quoteId(option.verifiedColumn))

    const tuples = optionRows.map((row) => {
      const vals = [
        String(id),
        sqlLiteral(row.optionId),
        sqlLiteral(row.optionIcon),
        sqlString(row.optionText)
      ]
      if (option.optionBroadcastTextIdColumn) vals.push(sqlLiteral(row.optionBroadcastTextId))
      if (option.optionTypeColumn) vals.push(sqlLiteral(row.optionType))
      vals.push(
        sqlLiteral(row.optionNpcFlag),
        sqlLiteral(row.actionMenuId),
        sqlLiteral(row.actionPoiId),
        sqlLiteral(row.boxCoded),
        sqlLiteral(row.boxMoney),
        sqlString(row.boxText)
      )
      if (option.boxBroadcastTextIdColumn) vals.push(sqlLiteral(row.boxBroadcastTextId))
      if (option.verifiedColumn) vals.push(sqlLiteral(row.verifiedBuild))
      return `(${vals.join(', ')})`
    }).join(', ')
    statements.push(`INSERT INTO ${quoteId(option.table)} (${cols.join(', ')}) VALUES ${tuples};`)
  }

  return statements
}

export function npcTextColumns(schema: ResolvedGossipSchema): string[] {
  const { npcText } = schema
  const cols: string[] = [quoteId(npcText.idColumn)]
  for (let i = 0; i < npcText.slotCount; i += 1) {
    cols.push(
      quoteId(`${npcText.textPrefix}${i}_0`),
      quoteId(`${npcText.textPrefix}${i}_1`),
      quoteId(`${npcText.probabilityPrefix}${i}`)
    )
    if (npcText.broadcastTextIdPrefix) cols.push(quoteId(`${npcText.broadcastTextIdPrefix}${i}`))
    if (npcText.languagePrefix) cols.push(quoteId(`${npcText.languagePrefix}${i}`))
  }
  if (npcText.verifiedColumn) cols.push(quoteId(npcText.verifiedColumn))
  return cols
}

export function npcTextSelectSql(
  engine = DEFAULT_ENGINE_ID,
  overrides?: GossipSchemaOverrides
): string {
  const schema = resolveGossipSchema(engine, overrides)
  const cols = npcTextColumns(schema)
  return `SELECT ${cols.join(', ')} FROM ${quoteId(schema.npcText.table)} WHERE ${quoteId(schema.npcText.idColumn)} = ? LIMIT 1`
}

export function npcTextNextIdSql(engine = DEFAULT_ENGINE_ID): string {
  const { npcText } = resolveGossipSchema(engine)
  return `SELECT COALESCE(MAX(${quoteId(npcText.idColumn)}), 0) + 1 FROM ${quoteId(npcText.table)}`
}

export function npcTextSearchQuery(
  params: { query?: string, limit?: number },
  engine = DEFAULT_ENGINE_ID
): { sql: string, values: Array<string | number> } {
  const { npcText } = resolveGossipSchema(engine)
  const trimmed = (params.query ?? '').trim()
  const limit = Math.min(Math.max(1, Math.trunc(params.limit ?? 80)), 250)
  const text0Col = `${npcText.textPrefix}0_0`
  const values: Array<string | number> = []
  let where = ''
  if (trimmed !== '') {
    const asNumber = Number(trimmed)
    const pattern = `%${trimmed}%`
    if (Number.isInteger(asNumber) && asNumber > 0) {
      where = `WHERE (${quoteId(npcText.idColumn)} = ? OR COALESCE(${quoteId(text0Col)}, '') LIKE ?)`
      values.push(asNumber, pattern)
    } else {
      where = `WHERE COALESCE(${quoteId(text0Col)}, '') LIKE ?`
      values.push(pattern)
    }
  }
  const sql = `SELECT ${quoteId(npcText.idColumn)}, COALESCE(${quoteId(text0Col)}, '') FROM ${quoteId(npcText.table)} ${where} ORDER BY ${quoteId(npcText.idColumn)} ASC LIMIT ${limit}`
  return { sql, values }
}

export function mapNpcTextRow(
  row: Array<unknown>,
  engine = DEFAULT_ENGINE_ID,
  overrides?: GossipSchemaOverrides
): NpcTextRecord {
  const { npcText } = resolveGossipSchema(engine, overrides)
  const slots: NpcTextSlot[] = []
  let cursor = 1
  const strCell = (v: unknown) => (v === null || v === undefined ? '' : String(v))
  const numCell = (v: unknown, fallback = '0') => (v === null || v === undefined ? fallback : String(v))

  for (let i = 0; i < npcText.slotCount; i += 1) {
    const text0 = strCell(row[cursor++])
    const text1 = strCell(row[cursor++])
    const probability = numCell(row[cursor++], i === 0 ? '1' : '0')
    const broadcastTextId = npcText.broadcastTextIdPrefix ? numCell(row[cursor++]) : '0'
    const language = npcText.languagePrefix ? numCell(row[cursor++]) : '0'
    slots.push({
      index: i,
      text0,
      text1,
      probability,
      broadcastTextId,
      language
    })
  }

  const verifiedBuild = npcText.verifiedColumn ? numCell(row[cursor]) : '0'

  return {
    id: numCell(row[0]),
    slots,
    verifiedBuild
  }
}

export function invalidNpcTextRecord(record: NpcTextRecord): string | null {
  if (!isIntegerString(record.id, 1)) return 'ID do npc_text deve ser um inteiro positivo.'
  if (!isIntegerString(record.verifiedBuild)) return 'VerifiedBuild inválido.'
  for (const slot of record.slots) {
    if (!isFloatString(slot.probability)) return `Slot ${slot.index}: Probability inválida.`
    if (!isIntegerString(slot.broadcastTextId, 0)) return `Slot ${slot.index}: BroadcastTextID inválido.`
    if (!isIntegerString(slot.language, 0, 255)) return `Slot ${slot.index}: Language inválida.`
  }
  return null
}

export function npcTextSaveStatements(
  record: NpcTextRecord,
  engine = DEFAULT_ENGINE_ID,
  overrides?: GossipSchemaOverrides
): string[] {
  const schema = resolveGossipSchema(engine, overrides)
  const { npcText } = schema
  const id = Math.trunc(Number(record.id) || 0)
  const cols = npcTextColumns(schema)
  const vals: string[] = [String(id)]

  for (let i = 0; i < npcText.slotCount; i += 1) {
    const slot = record.slots[i] ?? {
      index: i,
      text0: '',
      text1: '',
      probability: i === 0 ? '1' : '0',
      broadcastTextId: '0',
      language: '0'
    }
    vals.push(
      sqlString(slot.text0),
      sqlString(slot.text1),
      sqlLiteral(slot.probability)
    )
    if (npcText.broadcastTextIdPrefix) vals.push(sqlLiteral(slot.broadcastTextId))
    if (npcText.languagePrefix) vals.push(sqlLiteral(slot.language))
  }
  if (npcText.verifiedColumn) vals.push(sqlLiteral(record.verifiedBuild))

  return [
    `DELETE FROM ${quoteId(npcText.table)} WHERE ${quoteId(npcText.idColumn)} = ${id};`,
    `INSERT INTO ${quoteId(npcText.table)} (${cols.join(', ')}) VALUES (${vals.join(', ')});`
  ]
}

export function broadcastTextSearchQuery(
  params: { query?: string, limit?: number },
  engine = DEFAULT_ENGINE_ID,
  overrides?: GossipSchemaOverrides
): { sql: string, values: Array<string | number> } {
  const { broadcastText } = resolveGossipSchema(engine, overrides)
  const trimmed = (params.query ?? '').trim()
  const limit = Math.min(Math.max(1, Math.trunc(params.limit ?? 80)), 250)
  const values: Array<string | number> = []

  const cols = [
    quoteId(broadcastText.idColumn),
    quoteId(broadcastText.languageIdColumn),
    quoteId(broadcastText.maleTextColumn),
    quoteId(broadcastText.femaleTextColumn),
    broadcastText.emoteId1Column ? quoteId(broadcastText.emoteId1Column) : '0',
    broadcastText.emoteDelay1Column ? quoteId(broadcastText.emoteDelay1Column) : '0',
    broadcastText.soundEntriesIdColumn ? quoteId(broadcastText.soundEntriesIdColumn) : '0',
    broadcastText.flagsColumn ? quoteId(broadcastText.flagsColumn) : '0',
    broadcastText.verifiedColumn ? quoteId(broadcastText.verifiedColumn) : '0'
  ]

  let where = ''
  if (trimmed !== '') {
    const asNumber = Number(trimmed)
    const pattern = `%${trimmed}%`
    if (Number.isInteger(asNumber) && asNumber > 0) {
      where = `WHERE (${quoteId(broadcastText.idColumn)} = ? OR COALESCE(${quoteId(broadcastText.maleTextColumn)}, '') LIKE ? OR COALESCE(${quoteId(broadcastText.femaleTextColumn)}, '') LIKE ?)`
      values.push(asNumber, pattern, pattern)
    } else {
      where = `WHERE (COALESCE(${quoteId(broadcastText.maleTextColumn)}, '') LIKE ? OR COALESCE(${quoteId(broadcastText.femaleTextColumn)}, '') LIKE ?)`
      values.push(pattern, pattern)
    }
  }

  const sql = `SELECT ${cols.join(', ')} FROM ${quoteId(broadcastText.table)} ${where} ORDER BY ${quoteId(broadcastText.idColumn)} ASC LIMIT ${limit}`
  return { sql, values }
}

export function broadcastTextNextIdSql(engine = DEFAULT_ENGINE_ID): string {
  const { broadcastText } = resolveGossipSchema(engine)
  return `SELECT COALESCE(MAX(${quoteId(broadcastText.idColumn)}), 0) + 1 FROM ${quoteId(broadcastText.table)}`
}

export function mapBroadcastTextRow(row: Array<unknown>): BroadcastTextRow {
  const numCell = (v: unknown, fallback = '0') => (v === null || v === undefined ? fallback : String(v))
  const textCell = (v: unknown) => (v === null || v === undefined ? '' : String(v))
  return {
    id: numCell(row[0]),
    languageId: numCell(row[1]),
    maleText: textCell(row[2]),
    femaleText: textCell(row[3]),
    emoteId1: numCell(row[4]),
    emoteDelay1: numCell(row[5]),
    soundEntriesId: numCell(row[6]),
    flags: numCell(row[7]),
    verifiedBuild: numCell(row[8])
  }
}

export function broadcastTextSaveStatements(
  row: BroadcastTextRow,
  engine = DEFAULT_ENGINE_ID,
  overrides?: GossipSchemaOverrides
): string[] {
  const { broadcastText } = resolveGossipSchema(engine, overrides)
  const id = Math.trunc(Number(row.id) || 0)
  const cols = [
    quoteId(broadcastText.idColumn),
    quoteId(broadcastText.languageIdColumn),
    quoteId(broadcastText.maleTextColumn),
    quoteId(broadcastText.femaleTextColumn)
  ]
  const vals = [
    String(id),
    sqlLiteral(row.languageId),
    sqlString(row.maleText),
    sqlString(row.femaleText)
  ]
  if (broadcastText.emoteId1Column) {
    cols.push(quoteId(broadcastText.emoteId1Column))
    vals.push(sqlLiteral(row.emoteId1))
  }
  if (broadcastText.emoteDelay1Column) {
    cols.push(quoteId(broadcastText.emoteDelay1Column))
    vals.push(sqlLiteral(row.emoteDelay1))
  }
  if (broadcastText.soundEntriesIdColumn) {
    cols.push(quoteId(broadcastText.soundEntriesIdColumn))
    vals.push(sqlLiteral(row.soundEntriesId))
  }
  if (broadcastText.flagsColumn) {
    cols.push(quoteId(broadcastText.flagsColumn))
    vals.push(sqlLiteral(row.flags))
  }
  if (broadcastText.verifiedColumn) {
    cols.push(quoteId(broadcastText.verifiedColumn))
    vals.push(sqlLiteral(row.verifiedBuild))
  }

  return [
    `DELETE FROM ${quoteId(broadcastText.table)} WHERE ${quoteId(broadcastText.idColumn)} = ${id};`,
    `INSERT INTO ${quoteId(broadcastText.table)} (${cols.join(', ')}) VALUES (${vals.join(', ')});`
  ]
}
