import { getEngineSpec, type EngineId } from '#/engines'

import {
  buildBatchUpdateStatement,
  buildDeleteInsertStatement,
  changedFormKeys,
  type GeneratedUpdateSql
} from '#/utils/update-sql'

/**
 * AC/TC 3.3.5a-only columns that the SkyFire 5.4.8 item_template/creature_template
 * does not carry (those moved to dedicated tables or were renamed).
 */
export const CREATURE_335A_EXCLUDED_KEYS = [
  'faction',
  'speed_swim',
  'speed_flight',
  'detection_range',
  'damagemodifier',
  'basevariance',
  'rangevariance',
  'healthmodifier',
  'manamodifier',
  'armormodifier',
  'experiencemodifier',
  'creatureimmunitiesid'
] as const

/**
 * SkyFire-only keys that AC/TC 3.3.5a does not carry.
 */
export const CREATURE_SF_EXCLUDED_KEYS = [
  'modelid1',
  'modelid2',
  'modelid3',
  'modelid4',
  'exp_unk',
  'faction_a',
  'faction_h',
  'scale',
  'mindmg',
  'maxdmg',
  'attackpower',
  'dmg_multiplier',
  'trainer_type',
  'trainer_class',
  'trainer_race',
  'trainer_spell',
  'minrangedmg',
  'maxrangedmg',
  'rangedattackpower',
  'type_flags2',
  'resistance1',
  'resistance2',
  'resistance3',
  'resistance4',
  'resistance5',
  'resistance6',
  'spell1',
  'spell2',
  'spell3',
  'spell4',
  'spell5',
  'spell6',
  'spell7',
  'spell8',
  'inhabit_type',
  'health_mod',
  'mana_mod',
  'mana_mod_extra',
  'armor_mod',
  'questItem1',
  'questItem2',
  'questItem3',
  'questItem4',
  'questItem5',
  'questItem6',
  'mechanic_immune_mask',
  'spell_school_immune_mask'
] as const

const SF_EXCLUDED = new Set<string>(CREATURE_SF_EXCLUDED_KEYS.map((k) => k.toLowerCase()))
const AC_EXCLUDED = new Set<string>(CREATURE_335A_EXCLUDED_KEYS.map((k) => k.toLowerCase()))

function numericEntry(entry: string | number): number | string {
  const raw = String(entry).trim()
  const asNumber = Number(raw)
  return Number.isFinite(asNumber) && raw !== '' ? asNumber : raw
}

/**
 * Maps a form key to the real column name on `creature_template` for the given
 * engine, or null when the column is not written to `creature_template` on
 * that engine.
 */
export function mapCreatureTemplateColumn(engine: EngineId, key: string): string | null {
  const spec = getEngineSpec(engine)
  const profile = spec?.tables.creature_template
  const lower = key.toLowerCase()

  if (lower === 'verifiedbuild') {
    // An explicit `verifiedColumn: null` in the spec means the engine has no
    // such column (e.g. CMaNGOS templates) — never fall back to a name.
    if (profile && 'verifiedColumn' in profile) return profile.verifiedColumn ?? null
    return 'VerifiedBuild'
  }
  if (profile?.writeExcludedKeys) {
    if (profile.writeExcludedKeys.some((k) => k.toLowerCase() === lower)) {
      return null
    }
    const alias = profile.writeAliases?.[key] ?? profile.writeAliases?.[lower]
    return alias ?? key
  }
  if (profile?.writeAliases) {
    const alias = profile.writeAliases[key] ?? profile.writeAliases[lower]
    if (alias) return alias
  }
  const isDualFaction = profile?.faction === 'dual'
  if (isDualFaction && AC_EXCLUDED.has(lower)) {
    return null
  }
  if (!isDualFaction && SF_EXCLUDED.has(lower)) {
    return null
  }
  return key
}

const CREATURE_TEXT_COLUMNS = new Set<string>(['name', 'subname', 'iconname', 'ainame', 'scriptname'])

function renameFormForEngine(engine: EngineId, form: Record<string, string>): Record<string, string> {
  const deduped = new Map<string, { column: string, value: string }>()
  for (const [key, value] of Object.entries(form)) {
    const column = mapCreatureTemplateColumn(engine, key)
    if (column === null) continue
    deduped.set(column.toLowerCase(), { column, value })
  }
  const renamed: Record<string, string> = {}
  for (const { column, value } of deduped.values()) {
    renamed[column] = value
  }
  return renamed
}

/** Full sync (DELETE + INSERT) of a creature_template row, engine-aware. */
export function buildCreatureFullSql(
  engine: EngineId,
  form: Record<string, string>,
  allowedColumns?: ReadonlySet<string> | null
): GeneratedUpdateSql {
  const current = renameFormForEngine(engine, form)
  const entry = numericEntry(form.entry)

  return buildDeleteInsertStatement({
    table: 'creature_template',
    whereColumn: 'entry',
    whereValue: entry,
    current,
    textColumns: CREATURE_TEXT_COLUMNS,
    allowedColumns
  })
}

/** Incremental UPDATE (only changed fields), engine-aware. */
export function buildCreatureBatchSql(
  engine: EngineId,
  baseline: Record<string, string>,
  current: Record<string, string>
): GeneratedUpdateSql {
  const mappedBaseline = renameFormForEngine(engine, baseline)
  const mappedCurrent = renameFormForEngine(engine, current)

  return buildBatchUpdateStatement({
    table: 'creature_template',
    whereColumn: 'entry',
    whereValue: numericEntry(baseline.entry) ?? numericEntry(current.entry),
    baseline: mappedBaseline,
    current: mappedCurrent
  })
}

export { changedFormKeys }
