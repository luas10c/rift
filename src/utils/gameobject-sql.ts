import { getEngineSpec, type EngineId } from '#/engines'

import {
  buildBatchUpdateStatement,
  buildDeleteInsertStatement,
  changedFormKeys,
  type GeneratedUpdateSql
} from '#/utils/update-sql'

/**
 * SkyFire-only columns that AC/TC 3.3.5a does not carry.
 */
export const GAMEOBJECT_SF_ONLY_KEYS = [
  'faction',
  'flags',
  'questitem1',
  'questitem2',
  'questitem3',
  'questitem4',
  'questitem5',
  'questitem6',
  'unkint32',
  'data24',
  'data25',
  'data26',
  'data27',
  'data28',
  'data29',
  'data30',
  'data31'
] as const

const SF_ONLY = new Set<string>(GAMEOBJECT_SF_ONLY_KEYS)

const VERIFIED_BUILD_COLUMN: Record<EngineId, string> = {
  'azerothcore-335a': 'VerifiedBuild',
  'trinitycore-335a': 'VerifiedBuild',
  'skyfire-548': 'WDBVerified'
}

function numericEntry(entry: string | number): number | string {
  const raw = String(entry).trim()
  const asNumber = Number(raw)
  return Number.isFinite(asNumber) && raw !== '' ? asNumber : raw
}

/**
 * Maps a form key to the real column name on `gameobject_template` for the
 * given engine, or null when the column is not written on that engine.
 */
export function mapGameObjectTemplateColumn(engine: EngineId, key: string): string | null {
  const spec = getEngineSpec(engine)
  const profile = spec?.tables.gameobject_template
  const lower = key.toLowerCase()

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
    const alias = profile.writeAliases?.[key] ?? profile.writeAliases?.[lower]
    return alias ?? key
  }
  const hasInlineAddon = spec?.features?.gameobjectInlineAddon ?? false
  const dataCount = spec?.features?.gameobjectDataFieldCount ?? 24
  if (lower.startsWith('data')) {
    const idx = Number(lower.slice(4))
    if (Number.isInteger(idx) && idx >= dataCount) {
      return null
    }
  }
  if (!hasInlineAddon && SF_ONLY.has(lower)) {
    return null
  }
  return key
}

const GAMEOBJECT_TEXT_COLUMNS = new Set<string>(['name', 'iconname', 'castbarcaption', 'unk1', 'ainame', 'scriptname'])

function renameFormForEngine(engine: EngineId, form: Record<string, string>): Record<string, string> {
  const deduped = new Map<string, { column: string, value: string }>()
  for (const [key, value] of Object.entries(form)) {
    const column = mapGameObjectTemplateColumn(engine, key)
    if (column === null) continue
    deduped.set(column.toLowerCase(), { column, value })
  }
  const renamed: Record<string, string> = {}
  for (const { column, value } of deduped.values()) {
    renamed[column] = value
  }
  return renamed
}

/** Full sync (DELETE + INSERT) of a gameobject_template row, engine-aware. */
export function buildGameObjectFullSql(
  engine: EngineId,
  form: Record<string, string>,
  allowedColumns?: ReadonlySet<string> | null
): GeneratedUpdateSql {
  const current = renameFormForEngine(engine, form)
  const entry = numericEntry(form.entry)

  return buildDeleteInsertStatement({
    table: 'gameobject_template',
    whereColumn: 'entry',
    whereValue: entry,
    current,
    textColumns: GAMEOBJECT_TEXT_COLUMNS,
    allowedColumns
  })
}

/** Incremental UPDATE (only changed fields), engine-aware. */
export function buildGameObjectBatchSql(
  engine: EngineId,
  baseline: Record<string, string>,
  current: Record<string, string>
): GeneratedUpdateSql {
  const mappedBaseline = renameFormForEngine(engine, baseline)
  const mappedCurrent = renameFormForEngine(engine, current)

  return buildBatchUpdateStatement({
    table: 'gameobject_template',
    whereColumn: 'entry',
    whereValue: numericEntry(baseline.entry) ?? numericEntry(current.entry),
    baseline: mappedBaseline,
    current: mappedCurrent
  })
}

export { changedFormKeys }
