/**
 * SQL + mapping for the GO Location tab, backed by the real `gameobject`
 * spawn table (AC 3.3.5a / TC 3.3.5a). The full sync preserves existing
 * spawn GUIDs so per-GUID references (e.g. gameobject_addon, waypoints) stay
 * valid. SkyFire 5.4.8 carries a compatible `gameobject` table.
 */

import { getEngineSpec } from '#/engines/registry'
import { sqlLiteral } from '#/utils/sql-literal'

function goSpawnCaps(engine = 'azerothcore-335a') {
  const feat = getEngineSpec(engine)?.features?.gameobjectSpawn
  return {
    hasZoneArea: feat?.hasZoneArea ?? true,
    hasPhaseMask: feat?.hasPhaseMask ?? true,
    hasPhaseId: feat?.hasPhaseId ?? false,
    hasAnimState: feat?.hasAnimState ?? true,
    hasScriptName: feat?.hasScriptName ?? true,
    hasVerifiedBuild: feat?.hasVerifiedBuild ?? true,
    respawnMode: feat?.respawnMode ?? 'single'
  }
}

export type GameObjectSpawnRow = {
  guid: string
  id: string
  map: string
  zoneId: string
  areaId: string
  spawnMask: string
  phaseMask: string
  position_x: string
  position_y: string
  position_z: string
  orientation: string
  rotation0: string
  rotation1: string
  rotation2: string
  rotation3: string
  spawntimesecs: string
  animprogress: string
  state: string
  ScriptName: string
  VerifiedBuild: string
}

export function goSpawnSelectSql(engine = 'azerothcore-335a'): string {
  const { hasZoneArea, hasPhaseMask, hasPhaseId, hasAnimState, hasScriptName, hasVerifiedBuild, respawnMode } = goSpawnCaps(engine)
  const zoneAreaExpr = hasZoneArea ? '`zoneId`, `areaId`' : '0 AS `zoneId`, 0 AS `areaId`'
  const phaseMaskExpr = hasPhaseId
    ? '`phaseid` AS `phaseMask`'
    : hasPhaseMask ? '`phaseMask`' : '1 AS `phaseMask`'
  const animStateExpr = hasAnimState ? '`animprogress`, `state`' : '0 AS `animprogress`, 0 AS `state`'
  const respawnExpr = respawnMode === 'minmax' ? '`spawntimesecsmin` AS `spawntimesecs`' : '`spawntimesecs`'
  const scriptExpr = hasScriptName ? '`ScriptName`' : '\'\' AS `ScriptName`'
  const verifiedExpr = hasVerifiedBuild ? '`VerifiedBuild`' : '0 AS `VerifiedBuild`'
  return `SELECT \`guid\`, \`id\`, \`map\`, ${zoneAreaExpr}, \`spawnMask\`, ${phaseMaskExpr}, \`position_x\`, \`position_y\`, \`position_z\`, \`orientation\`, \`rotation0\`, \`rotation1\`, \`rotation2\`, \`rotation3\`, ${respawnExpr}, ${animStateExpr}, ${scriptExpr}, ${verifiedExpr} FROM \`gameobject\` WHERE \`id\` = ? ORDER BY \`guid\``
}

export const SPAWN_SELECT_SQL = goSpawnSelectSql('azerothcore-335a')

export function mapSpawnRow(row: Array<unknown>): GameObjectSpawnRow {
  const cell = (value: unknown): string => (value === null || value === undefined ? '' : String(value))
  return {
    guid: cell(row[0]),
    id: cell(row[1]),
    map: cell(row[2]),
    zoneId: cell(row[3]),
    areaId: cell(row[4]),
    spawnMask: cell(row[5]),
    phaseMask: cell(row[6]),
    position_x: cell(row[7]),
    position_y: cell(row[8]),
    position_z: cell(row[9]),
    orientation: cell(row[10]),
    rotation0: cell(row[11]),
    rotation1: cell(row[12]),
    rotation2: cell(row[13]),
    rotation3: cell(row[14]),
    spawntimesecs: cell(row[15]),
    animprogress: cell(row[16]),
    state: cell(row[17]),
    ScriptName: cell(row[18]),
    VerifiedBuild: cell(row[19])
  }
}

export function spawnFullSyncStatements(
  entry: number,
  rows: Array<GameObjectSpawnRow>,
  engine = 'azerothcore-335a'
): Array<string> {
  const id = Math.trunc(entry)
  const { hasZoneArea, hasPhaseMask, hasPhaseId, hasAnimState, hasScriptName, hasVerifiedBuild, respawnMode } = goSpawnCaps(engine)
  const statements = [`DELETE FROM \`gameobject\` WHERE \`id\` = ${id};`]
  if (rows.length > 0) {
    const cols: Array<string> = ['`guid`', '`id`', '`map`']
    if (hasZoneArea) cols.push('`zoneId`', '`areaId`')
    cols.push('`spawnMask`')
    if (hasPhaseId) cols.push('`phaseid`')
    else if (hasPhaseMask) cols.push('`phaseMask`')
    cols.push(
      '`position_x`',
      '`position_y`',
      '`position_z`',
      '`orientation`',
      '`rotation0`',
      '`rotation1`',
      '`rotation2`',
      '`rotation3`'
    )
    if (respawnMode === 'minmax') {
      cols.push('`spawntimesecsmin`', '`spawntimesecsmax`')
    } else {
      cols.push('`spawntimesecs`')
    }
    if (hasAnimState) cols.push('`animprogress`', '`state`')
    if (hasScriptName) cols.push('`ScriptName`')
    if (hasVerifiedBuild) cols.push('`VerifiedBuild`')

    const tuples = rows.map((row) => {
      const vals: Array<string> = [sqlLiteral(row.guid), String(id), sqlLiteral(row.map)]
      if (hasZoneArea) vals.push(sqlLiteral(row.zoneId), sqlLiteral(row.areaId))
      vals.push(sqlLiteral(row.spawnMask))
      if (hasPhaseId || hasPhaseMask) vals.push(sqlLiteral(row.phaseMask))
      vals.push(
        sqlLiteral(row.position_x),
        sqlLiteral(row.position_y),
        sqlLiteral(row.position_z),
        sqlLiteral(row.orientation),
        sqlLiteral(row.rotation0),
        sqlLiteral(row.rotation1),
        sqlLiteral(row.rotation2),
        sqlLiteral(row.rotation3)
      )
      if (respawnMode === 'minmax') {
        vals.push(sqlLiteral(row.spawntimesecs), sqlLiteral(row.spawntimesecs))
      } else {
        vals.push(sqlLiteral(row.spawntimesecs))
      }
      if (hasAnimState) vals.push(sqlLiteral(row.animprogress), sqlLiteral(row.state))
      if (hasScriptName) {
        vals.push(`'${String(row.ScriptName ?? '').split('\'').join('\'\'')}'`)
      }
      if (hasVerifiedBuild) vals.push(sqlLiteral(row.VerifiedBuild))
      return `(${vals.join(', ')})`
    }).join(', ')

    statements.push(`INSERT INTO \`gameobject\` (${cols.join(', ')}) VALUES ${tuples};`)
  }
  return statements
}

/** Next free guid = max(guid)+1 — guids are global. */
export function nextSpawnGuid(rows: Array<{ guid: string }>): string {
  const max = rows.reduce((acc, row) => Math.max(acc, Number(row.guid) || 0), 0)
  return String(max + 1)
}

/** 1-based indexes of invalid rows. */
export function invalidSpawnRows(rows: Array<GameObjectSpawnRow>): Array<number> {
  const invalid: Array<number> = []
  const intKeys: Array<keyof GameObjectSpawnRow> = ['guid', 'map', 'zoneId', 'areaId', 'spawnMask', 'phaseMask', 'spawntimesecs', 'animprogress', 'state']
  const floatKeys: Array<keyof GameObjectSpawnRow> = ['position_x', 'position_y', 'position_z', 'orientation', 'rotation0', 'rotation1', 'rotation2', 'rotation3']
  rows.forEach((row, index) => {
    const intsOk = intKeys.every((key) => {
      const value = String(row[key]).trim()
      if (value === '') return false
      return Number.isFinite(Number(value)) && Number.isInteger(Number(value))
    })
    const floatsOk = floatKeys.every((key) => {
      const value = String(row[key]).trim()
      if (value === '') return false
      return Number.isFinite(Number(value))
    })
    if (!intsOk || !floatsOk || Number(row.guid) <= 0) invalid.push(index + 1)
  })
  return invalid
}
