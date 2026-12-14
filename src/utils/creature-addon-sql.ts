/**
 * SQL + mapping for the creature-template Addon tabs backed by `creature_template_addon`
 * (keyed by creature entry) and `creature_addon` (keyed by spawn guid, joined to the entry).
 * Shared columns: path_id, mount, bytes1, bytes2, emote, visibilityDistanceType, auras.
 */

import { getEngineSpec } from '#/engines/registry'
import { sqlLiteral } from '#/utils/sql-literal'

function creatureSpawnEntry(engine = 'azerothcore-335a') {
  const spec = getEngineSpec(engine)?.tables.creature
  return {
    table: spec?.table ?? 'creature',
    entryColumn: spec?.entryColumn ?? 'id1'
  }
}

export type CreatureTemplateAddonRow = {
  entry: string
  path_id: string
  mount: string
  MountCreatureID?: string
  StandState?: string
  AnimTier?: string
  VisFlags?: string
  SheathState?: string
  PvPFlags?: string
  bytes1: string
  bytes2: string
  emote: string
  visibilityDistanceType: string
  auras: string
  /** CMaNGOS-WotLK only (`creature_template_addon.pvp_flags`). */
  pvp_flags?: string
}

export type CreatureAddonRow = {
  guid: string
  path_id: string
  mount: string
  MountCreatureID?: string
  StandState?: string
  AnimTier?: string
  VisFlags?: string
  SheathState?: string
  PvPFlags?: string
  bytes1: string
  bytes2: string
  emote: string
  visibilityDistanceType: string
  auras: string
  /** CMaNGOS-WotLK only (`creature_addon.pvp_flags`). */
  pvp_flags?: string
}

function isCmangosWotlk(engine: string): boolean {
  return engine === 'cmangos-wotlk'
}

export function isTrinitySplitAddon(engine = 'azerothcore-335a'): boolean {
  return engine === 'trinitycore-335a'
}

function isCmangos(engine: string): boolean {
  return engine.startsWith('cmangos-')
}

function addonHasVisibility(engine = 'azerothcore-335a'): boolean {
  return getEngineSpec(engine)?.features?.creatureAddonHasVisibility ?? true
}

export function templateAddonSelectSql(engine = 'azerothcore-335a'): string {
  if (isTrinitySplitAddon(engine)) {
    return 'SELECT `entry`, `path_id`, `mount`, `MountCreatureID`, `StandState`, `AnimTier`, `VisFlags`, `SheathState`, `PvPFlags`, `emote`, `visibilityDistanceType`, `auras` FROM `creature_template_addon` WHERE `entry` = ?'
  }
  if (isCmangos(engine)) {
    // CMaNGOS addon schema: entry, mount, stand_state, sheath_state, emote,
    // moveflags, auras (+ pvp_flags on WotLK). stand_state/sheath_state ride
    // in the bytes1/bytes2 form fields; moveflags rides in path_id
    // (preservation only — the path field is hidden for CMaNGOS).
    const pvpCol = isCmangosWotlk(engine) ? ', `pvp_flags`' : ''
    return `SELECT \`entry\`, \`moveflags\` AS \`path_id\`, \`mount\`, \`stand_state\` AS \`bytes1\`, \`sheath_state\` AS \`bytes2\`, \`emote\`, 0 AS \`visibilityDistanceType\`, \`auras\`${pvpCol} FROM \`creature_template_addon\` WHERE \`entry\` = ?`
  }
  const visCol = addonHasVisibility(engine) ? '`visibilityDistanceType`' : '0 AS `visibilityDistanceType`'
  return `SELECT \`entry\`, \`path_id\`, \`mount\`, \`bytes1\`, \`bytes2\`, \`emote\`, ${visCol}, \`auras\` FROM \`creature_template_addon\` WHERE \`entry\` = ?`
}

export const TEMPLATE_ADDON_SELECT_SQL = templateAddonSelectSql('azerothcore-335a')

export function addonSelectSql(engine = 'azerothcore-335a'): string {
  const { table, entryColumn } = creatureSpawnEntry(engine)
  if (isTrinitySplitAddon(engine)) {
    return `SELECT \`ca\`.\`guid\`, \`ca\`.\`path_id\`, \`ca\`.\`mount\`, \`ca\`.\`MountCreatureID\`, \`ca\`.\`StandState\`, \`ca\`.\`AnimTier\`, \`ca\`.\`VisFlags\`, \`ca\`.\`SheathState\`, \`ca\`.\`PvPFlags\`, \`ca\`.\`emote\`, \`ca\`.\`visibilityDistanceType\`, \`ca\`.\`auras\` FROM \`creature_addon\` \`ca\` INNER JOIN \`${table}\` \`c\` ON \`c\`.\`guid\` = \`ca\`.\`guid\` WHERE \`c\`.\`${entryColumn}\` = ? ORDER BY \`ca\`.\`guid\``
  }
  if (isCmangos(engine)) {
    const pvpCol = isCmangosWotlk(engine) ? ', `ca`.`pvp_flags`' : ''
    return `SELECT \`ca\`.\`guid\`, \`ca\`.\`moveflags\` AS \`path_id\`, \`ca\`.\`mount\`, \`ca\`.\`stand_state\` AS \`bytes1\`, \`ca\`.\`sheath_state\` AS \`bytes2\`, \`ca\`.\`emote\`, 0 AS \`visibilityDistanceType\`, \`ca\`.\`auras\`${pvpCol} FROM \`creature_addon\` \`ca\` INNER JOIN \`${table}\` \`c\` ON \`c\`.\`guid\` = \`ca\`.\`guid\` WHERE \`c\`.\`${entryColumn}\` = ? ORDER BY \`ca\`.\`guid\``
  }
  const visCol = addonHasVisibility(engine) ? '`ca`.`visibilityDistanceType`' : '0 AS `visibilityDistanceType`'
  return `SELECT \`ca\`.\`guid\`, \`ca\`.\`path_id\`, \`ca\`.\`mount\`, \`ca\`.\`bytes1\`, \`ca\`.\`bytes2\`, \`ca\`.\`emote\`, ${visCol}, \`ca\`.\`auras\` FROM \`creature_addon\` \`ca\` INNER JOIN \`${table}\` \`c\` ON \`c\`.\`guid\` = \`ca\`.\`guid\` WHERE \`c\`.\`${entryColumn}\` = ? ORDER BY \`ca\`.\`guid\``
}

export function mapTemplateAddonRow(row: Array<unknown>, engine = 'azerothcore-335a'): CreatureTemplateAddonRow {
  const cell = (value: unknown): string => (value === null || value === undefined ? '' : String(value))
  if (isTrinitySplitAddon(engine)) {
    return {
      entry: cell(row[0]),
      path_id: cell(row[1]),
      mount: cell(row[2]),
      MountCreatureID: cell(row[3]),
      StandState: cell(row[4]),
      AnimTier: cell(row[5]),
      VisFlags: cell(row[6]),
      SheathState: cell(row[7]),
      PvPFlags: cell(row[8]),
      bytes1: '0',
      bytes2: '0',
      emote: cell(row[9]),
      visibilityDistanceType: cell(row[10]),
      auras: cell(row[11])
    }
  }
  return {
    entry: cell(row[0]),
    path_id: cell(row[1]),
    mount: cell(row[2]),
    bytes1: cell(row[3]),
    bytes2: cell(row[4]),
    emote: cell(row[5]),
    visibilityDistanceType: cell(row[6]),
    auras: cell(row[7]),
    ...(row.length > 8 ? { pvp_flags: cell(row[8]) } : {})
  }
}

export function mapAddonRow(row: Array<unknown>, engine = 'azerothcore-335a'): CreatureAddonRow {
  const cell = (value: unknown): string => (value === null || value === undefined ? '' : String(value))
  if (isTrinitySplitAddon(engine)) {
    return {
      guid: cell(row[0]),
      path_id: cell(row[1]),
      mount: cell(row[2]),
      MountCreatureID: cell(row[3]),
      StandState: cell(row[4]),
      AnimTier: cell(row[5]),
      VisFlags: cell(row[6]),
      SheathState: cell(row[7]),
      PvPFlags: cell(row[8]),
      bytes1: '0',
      bytes2: '0',
      emote: cell(row[9]),
      visibilityDistanceType: cell(row[10]),
      auras: cell(row[11])
    }
  }
  return {
    guid: cell(row[0]),
    path_id: cell(row[1]),
    mount: cell(row[2]),
    bytes1: cell(row[3]),
    bytes2: cell(row[4]),
    emote: cell(row[5]),
    visibilityDistanceType: cell(row[6]),
    auras: cell(row[7]),
    ...(row.length > 8 ? { pvp_flags: cell(row[8]) } : {})
  }
}

export function templateAddonFullSyncStatements(
  entry: number,
  rows: Array<CreatureTemplateAddonRow>,
  engine = 'azerothcore-335a'
): Array<string> {
  const id = Math.trunc(entry)
  const statements = [`DELETE FROM \`creature_template_addon\` WHERE \`entry\` = ${id};`]
  if (rows.length > 0) {
    if (isTrinitySplitAddon(engine)) {
      const tuples = rows.map((row) =>
        `(${id}, ${sqlLiteral(row.path_id)}, ${sqlLiteral(row.mount)}, ${sqlLiteral(row.MountCreatureID ?? '0')}, ${sqlLiteral(row.StandState ?? '0')}, ${sqlLiteral(row.AnimTier ?? '0')}, ${sqlLiteral(row.VisFlags ?? '0')}, ${sqlLiteral(row.SheathState ?? '1')}, ${sqlLiteral(row.PvPFlags ?? '0')}, ${sqlLiteral(row.emote)}, ${sqlLiteral(row.visibilityDistanceType)}, '${String(row.auras ?? '').split('\'').join('\'\'')}')`).join(', ')
      statements.push(`INSERT INTO \`creature_template_addon\` (\`entry\`, \`path_id\`, \`mount\`, \`MountCreatureID\`, \`StandState\`, \`AnimTier\`, \`VisFlags\`, \`SheathState\`, \`PvPFlags\`, \`emote\`, \`visibilityDistanceType\`, \`auras\`) VALUES ${tuples};`)
    } else if (isCmangos(engine)) {
      const withPvp = isCmangosWotlk(engine)
      const tuples = rows.map((row) =>
        `(${id}, ${sqlLiteral(row.mount)}, ${sqlLiteral(row.bytes1)}, ${sqlLiteral(row.bytes2)}, ${sqlLiteral(row.emote)}, ${sqlLiteral(row.path_id)}, '${String(row.auras ?? '').split('\'').join('\'\'')}'${withPvp ? `, ${sqlLiteral(row.pvp_flags ?? '0')}` : ''})`).join(', ')
      statements.push(`INSERT INTO \`creature_template_addon\` (\`entry\`, \`mount\`, \`stand_state\`, \`sheath_state\`, \`emote\`, \`moveflags\`, \`auras\`${withPvp ? ', `pvp_flags`' : ''}) VALUES ${tuples};`)
    } else if (addonHasVisibility(engine)) {
      const tuples = rows.map((row) =>
        `(${id}, ${sqlLiteral(row.path_id)}, ${sqlLiteral(row.mount)}, ${sqlLiteral(row.bytes1)}, ${sqlLiteral(row.bytes2)}, ${sqlLiteral(row.emote)}, ${sqlLiteral(row.visibilityDistanceType)}, '${String(row.auras ?? '').split('\'').join('\'\'')}')`).join(', ')
      statements.push(`INSERT INTO \`creature_template_addon\` (\`entry\`, \`path_id\`, \`mount\`, \`bytes1\`, \`bytes2\`, \`emote\`, \`visibilityDistanceType\`, \`auras\`) VALUES ${tuples};`)
    } else {
      const tuples = rows.map((row) =>
        `(${id}, ${sqlLiteral(row.path_id)}, ${sqlLiteral(row.mount)}, ${sqlLiteral(row.bytes1)}, ${sqlLiteral(row.bytes2)}, ${sqlLiteral(row.emote)}, '${String(row.auras ?? '').split('\'').join('\'\'')}')`).join(', ')
      statements.push(`INSERT INTO \`creature_template_addon\` (\`entry\`, \`path_id\`, \`mount\`, \`bytes1\`, \`bytes2\`, \`emote\`, \`auras\`) VALUES ${tuples};`)
    }
  }
  return statements
}

/**
 * creature_addon rows are keyed by spawn GUID; syncing by deleting only the
 * addons whose spawn GUIDs exist on this entry keeps rows for other sources.
 */
export function addonFullSyncStatements(
  entry: number,
  rows: Array<CreatureAddonRow>,
  engine = 'azerothcore-335a'
): Array<string> {
  const id = Math.trunc(entry)
  const { table, entryColumn } = creatureSpawnEntry(engine)
  const statements = [`DELETE FROM \`creature_addon\` WHERE \`guid\` IN (SELECT \`guid\` FROM \`${table}\` WHERE \`${entryColumn}\` = ${id});`]
  if (rows.length > 0) {
    if (isTrinitySplitAddon(engine)) {
      const tuples = rows.map((row) =>
        `(${sqlLiteral(row.guid)}, ${sqlLiteral(row.path_id)}, ${sqlLiteral(row.mount)}, ${sqlLiteral(row.MountCreatureID ?? '0')}, ${sqlLiteral(row.StandState ?? '0')}, ${sqlLiteral(row.AnimTier ?? '0')}, ${sqlLiteral(row.VisFlags ?? '0')}, ${sqlLiteral(row.SheathState ?? '1')}, ${sqlLiteral(row.PvPFlags ?? '0')}, ${sqlLiteral(row.emote)}, ${sqlLiteral(row.visibilityDistanceType)}, '${String(row.auras ?? '').split('\'').join('\'\'')}')`).join(', ')
      statements.push(`INSERT INTO \`creature_addon\` (\`guid\`, \`path_id\`, \`mount\`, \`MountCreatureID\`, \`StandState\`, \`AnimTier\`, \`VisFlags\`, \`SheathState\`, \`PvPFlags\`, \`emote\`, \`visibilityDistanceType\`, \`auras\`) VALUES ${tuples};`)
    } else if (isCmangos(engine)) {
      const withPvp = isCmangosWotlk(engine)
      const tuples = rows.map((row) =>
        `(${sqlLiteral(row.guid)}, ${sqlLiteral(row.mount)}, ${sqlLiteral(row.bytes1)}, ${sqlLiteral(row.bytes2)}, ${sqlLiteral(row.emote)}, ${sqlLiteral(row.path_id)}, '${String(row.auras ?? '').split('\'').join('\'\'')}'${withPvp ? `, ${sqlLiteral(row.pvp_flags ?? '0')}` : ''})`).join(', ')
      statements.push(`INSERT INTO \`creature_addon\` (\`guid\`, \`mount\`, \`stand_state\`, \`sheath_state\`, \`emote\`, \`moveflags\`, \`auras\`${withPvp ? ', `pvp_flags`' : ''}) VALUES ${tuples};`)
    } else if (addonHasVisibility(engine)) {
      const tuples = rows.map((row) =>
        `(${sqlLiteral(row.guid)}, ${sqlLiteral(row.path_id)}, ${sqlLiteral(row.mount)}, ${sqlLiteral(row.bytes1)}, ${sqlLiteral(row.bytes2)}, ${sqlLiteral(row.emote)}, ${sqlLiteral(row.visibilityDistanceType)}, '${String(row.auras ?? '').split('\'').join('\'\'')}')`).join(', ')
      statements.push(`INSERT INTO \`creature_addon\` (\`guid\`, \`path_id\`, \`mount\`, \`bytes1\`, \`bytes2\`, \`emote\`, \`visibilityDistanceType\`, \`auras\`) VALUES ${tuples};`)
    } else {
      const tuples = rows.map((row) =>
        `(${sqlLiteral(row.guid)}, ${sqlLiteral(row.path_id)}, ${sqlLiteral(row.mount)}, ${sqlLiteral(row.bytes1)}, ${sqlLiteral(row.bytes2)}, ${sqlLiteral(row.emote)}, '${String(row.auras ?? '').split('\'').join('\'\'')}')`).join(', ')
      statements.push(`INSERT INTO \`creature_addon\` (\`guid\`, \`path_id\`, \`mount\`, \`bytes1\`, \`bytes2\`, \`emote\`, \`auras\`) VALUES ${tuples};`)
    }
  }
  return statements
}

export function invalidAddonRows(
  rows: Array<Partial<CreatureTemplateAddonRow>>,
  engine = 'azerothcore-335a'
): Array<number> {
  const invalid: Array<number> = []
  const numericKeys = isTrinitySplitAddon(engine)
    ? (['path_id', 'mount', 'MountCreatureID', 'StandState', 'AnimTier', 'VisFlags', 'SheathState', 'PvPFlags', 'emote', 'visibilityDistanceType'] as const)
    : (['path_id', 'mount', 'bytes1', 'bytes2', 'emote', 'visibilityDistanceType'] as const)
  rows.forEach((row, index) => {
    const ok = numericKeys.every((key) => {
      const value = String(row[key] ?? '').trim()
      if (value === '') return false
      return Number.isFinite(Number(value)) && Number.isInteger(Number(value))
    })
    if (!ok) invalid.push(index + 1)
  })
  return invalid
}
