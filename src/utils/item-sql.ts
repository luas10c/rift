import { getEngineSpec, type EngineId } from '#/engines'

import {
  buildBatchUpdateStatement,
  buildDeleteInsertStatement,
  changedFormKeys,
  type GeneratedUpdateSql
} from '#/utils/update-sql'

export const ITEM_SF_EXCLUDED_KEYS = [
  'statsCount',
  'scalingStatValue',
  'dmg_min1',
  'dmg_max1',
  'dmg_type1',
  'dmg_min2',
  'dmg_max2',
  'dmg_type2',
  'armor',
  'holy_res',
  'fire_res',
  'nature_res',
  'frost_res',
  'shadow_res',
  'arcane_res',
  'ammo_type',
  'block',
  'requiredDisenchantSkill',
  'disenchantID',
  'spellppmRate_1',
  'spellppmRate_2',
  'spellppmRate_3',
  'spellppmRate_4',
  'spellppmRate_5',
  'minMoneyLoot',
  'maxMoneyLoot',
  'foodType'
] as const

const SF_EXCLUDED_LOWER = new Set<string>(ITEM_SF_EXCLUDED_KEYS.map((k) => k.toLowerCase()))

export const ITEM_AC_EXCLUDED_KEYS = ['statsCount'] as const

const AC_EXCLUDED_LOWER = new Set<string>(ITEM_AC_EXCLUDED_KEYS.map((k) => k.toLowerCase()))

const VERIFIED_BUILD_COLUMN: Record<EngineId, string> = {
  'azerothcore-335a': 'VerifiedBuild',
  'trinitycore-335a': 'WDBVerified',
  'skyfire-548': 'WDBVerified'
}

const ITEM_ADDON_KEYS = ['minMoneyLoot', 'maxMoneyLoot', 'foodType'] as const
const ITEM_ADDON_KEYS_LOWER = new Set<string>(ITEM_ADDON_KEYS.map((k) => k.toLowerCase()))

const ADDON_COLUMN: Record<string, string> = {
  minMoneyLoot: 'MinMoneyLoot',
  maxMoneyLoot: 'MaxMoneyLoot',
  foodType: 'FoodType'
}

function singleQuoteEscape(value: string): string {
  return value.split('\'').join('\'\'')
}

function numericEntry(entry: string | number): number | string {
  const raw = String(entry).trim()
  const asNumber = Number(raw)
  return Number.isFinite(asNumber) && raw !== '' ? asNumber : raw
}

/**
 * Maps a form key to the real column name on `item_template` for the given engine,
 * or null when the column is not written to `item_template` on that engine.
 */
export function mapItemTemplateColumn(engine: EngineId, key: string): string | null {
  const spec = getEngineSpec(engine)
  const profile = spec?.tables.item_template
  const lower = key.toLowerCase()
  const usesJoinScript = profile?.scriptName.mode === 'join'

  if (lower === 'scriptname') {
    return usesJoinScript ? null : 'ScriptName'
  }
  if (lower === 'verifiedbuild') {
    // An explicit `verifiedColumn: null` in the spec means the engine has no
    // such column (e.g. CMaNGOS templates) — never fall back to a name.
    if (profile && 'verifiedColumn' in profile) return profile.verifiedColumn ?? null
    return VERIFIED_BUILD_COLUMN[engine] ?? 'VerifiedBuild'
  }
  if (profile?.writeExcludedKeys) {
    if (profile.writeExcludedKeys.some((k) => k.toLowerCase() === lower)) {
      return null
    }
    return profile.writeAliases?.[key] ?? profile.writeAliases?.[lower] ?? key
  }
  if (engine === 'skyfire-548' && SF_EXCLUDED_LOWER.has(lower)) {
    return null
  }
  if (engine === 'azerothcore-335a' && AC_EXCLUDED_LOWER.has(lower)) {
    return null
  }
  return key
}

const ITEM_TEXT_COLUMNS = new Set<string>(['name', 'description', 'scriptname'])

function renameFormForEngine(engine: EngineId, form: Record<string, string>): Record<string, string> {
  const deduped = new Map<string, { column: string, value: string }>()
  for (const [key, value] of Object.entries(form)) {
    const column = mapItemTemplateColumn(engine, key)
    if (column === null) continue
    deduped.set(column.toLowerCase(), { column, value })
  }
  const renamed: Record<string, string> = {}
  for (const { column, value } of deduped.values()) {
    renamed[column] = value
  }
  return renamed
}

function buildItemScriptStatements(engine: EngineId, entry: string | number, scriptName: string): Array<string> {
  const usesJoinScript = getEngineSpec(engine)?.tables.item_template.scriptName.mode === 'join'
  if (!usesJoinScript) {
    return []
  }
  const numeric = numericEntry(entry)
  const trimmed = scriptName.trim()
  if (trimmed) {
    return [
      `INSERT INTO \`item_script_names\` (\`Id\`, \`ScriptName\`) VALUES (${numeric}, '${singleQuoteEscape(trimmed)}') ON DUPLICATE KEY UPDATE \`ScriptName\` = VALUES(\`ScriptName\`);`
    ]
  }
  return [`DELETE FROM \`item_script_names\` WHERE \`Id\` = ${numeric};`]
}

function getCaseInsensitiveValue(form: Record<string, string>, key: string): string {
  if (key in form) return form[key] ?? ''
  const lower = key.toLowerCase()
  if (lower in form) return form[lower] ?? ''
  for (const [k, v] of Object.entries(form)) {
    if (k.toLowerCase() === lower) return v ?? ''
  }
  return ''
}

function buildItemAddonStatement(form: Record<string, string>): string {
  const numeric = numericEntry(form.entry)
  const coalesce = (key: string) => {
    const raw = String(getCaseInsensitiveValue(form, key)).trim()
    const asNumber = Number(raw)
    return Number.isFinite(asNumber) && raw !== '' ? raw : '0'
  }
  const minMoneyLoot = coalesce('minMoneyLoot')
  const maxMoneyLoot = coalesce('maxMoneyLoot')
  const foodType = coalesce('foodType')
  const flagsCu = coalesce('flagsCustom')
  const spellPPMChance = coalesce('spellppmRate_1')
  return `INSERT INTO \`item_template_addon\` (\`Id\`, \`FlagsCu\`, \`FoodType\`, \`MinMoneyLoot\`, \`MaxMoneyLoot\`, \`SpellPPMChance\`) VALUES (${numeric}, ${flagsCu}, ${foodType}, ${minMoneyLoot}, ${maxMoneyLoot}, ${spellPPMChance}) ON DUPLICATE KEY UPDATE \`FlagsCu\` = VALUES(\`FlagsCu\`), \`FoodType\` = VALUES(\`FoodType\`), \`MinMoneyLoot\` = VALUES(\`MinMoneyLoot\`), \`MaxMoneyLoot\` = VALUES(\`MaxMoneyLoot\`), \`SpellPPMChance\` = VALUES(\`SpellPPMChance\`);`
}

function mergeStatements(
  base: GeneratedUpdateSql,
  extra: Array<string>
): GeneratedUpdateSql {
  const statements = [...base.statements, ...extra]
  const sql = statements.length > 0 ? statements.join('\n') : base.sql
  return { sql, statements, changedKeys: base.changedKeys }
}

/** Full sync (DELETE + INSERT) of an item_template row, engine-aware. */
export function buildItemFullSql(
  engine: EngineId,
  form: Record<string, string>,
  allowedColumns?: ReadonlySet<string> | null
): GeneratedUpdateSql {
  const current = renameFormForEngine(engine, form)
  const entry = numericEntry(form.entry)

  const base = buildDeleteInsertStatement({
    table: 'item_template',
    whereColumn: 'entry',
    whereValue: entry,
    current,
    textColumns: ITEM_TEXT_COLUMNS,
    allowedColumns
  })

  const hasAddonTable = getEngineSpec(engine)?.features?.itemAddonTable ?? false
  const extra = [
    ...buildItemScriptStatements(engine, entry, getCaseInsensitiveValue(form, 'scriptName')),
    ...(hasAddonTable ? [buildItemAddonStatement(form)] : [])
  ]

  return mergeStatements(base, extra)
}

/** Incremental UPDATE (only changed fields), engine-aware. */
export function buildItemBatchSql(
  engine: EngineId,
  baseline: Record<string, string>,
  current: Record<string, string>
): GeneratedUpdateSql {
  const mappedBaseline = renameFormForEngine(engine, baseline)
  const mappedCurrent = renameFormForEngine(engine, current)

  const base = buildBatchUpdateStatement({
    table: 'item_template',
    whereColumn: 'entry',
    whereValue: numericEntry(baseline.entry) ?? numericEntry(current.entry),
    baseline: mappedBaseline,
    current: mappedCurrent
  })

  const rawChanged = changedFormKeys(baseline, current)
  const rawChangedLower = new Set(rawChanged.map((k) => k.toLowerCase()))
  const extra: Array<string> = []

  if (rawChangedLower.has('scriptname')) {
    extra.push(...buildItemScriptStatements(engine, numericEntry(current.entry), getCaseInsensitiveValue(current, 'scriptName')))
  }

  const hasAddonTable = getEngineSpec(engine)?.features?.itemAddonTable ?? false
  if (hasAddonTable && (Array.from(ITEM_ADDON_KEYS_LOWER).some((key) => rawChangedLower.has(key)) || rawChangedLower.has('flagscustom') || rawChangedLower.has('spellppmrate_1'))) {
    extra.push(buildItemAddonStatement(current))
  }

  return mergeStatements(base, extra)
}

export { ADDON_COLUMN }
