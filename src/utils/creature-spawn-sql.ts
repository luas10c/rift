/**
 * SQL + mapping for the creature-template Location tab, backed by the real
 * `creature` table (spawn instances). The full sync preserves existing spawn
 * GUIDs so per-GUID references (e.g. creature_addon) stay valid.
 */

import { getEngineSpec } from '#/engines/registry'
import { sqlLiteral } from '#/utils/sql-literal'

function spawnSpec(engine = 'azerothcore-335a') {
  const spec = getEngineSpec(engine)
  const creatureSpec = spec?.tables.creature
  const spawnFeat = spec?.features?.creatureSpawn
  const entryColumn = creatureSpec?.entryColumn ?? 'id1'
  return {
    table: creatureSpec?.table ?? 'creature',
    entryColumn,
    hasDifficultySlots: creatureSpec?.hasDifficultySlots ?? entryColumn === 'id1',
    hasZoneArea: spawnFeat?.hasZoneArea ?? true,
    hasScriptName: spawnFeat?.hasScriptName ?? true,
    respawnMode: spawnFeat?.respawnMode ?? 'single',
    hasEquipmentId: spawnFeat?.hasEquipmentId ?? true,
    hasSpawnState: spawnFeat?.hasSpawnState ?? true,
    hasSpawnMask: spawnFeat?.hasSpawnMask ?? false,
    hasPhaseMask: spawnFeat?.hasPhaseMask ?? false,
    hasPhaseId: spawnFeat?.hasPhaseId ?? false,
    hasSpawnDist: spawnFeat?.hasSpawnDist ?? false,
    hasWanderDistance: spawnFeat?.hasWanderDistance ?? false,
    hasNpcFlags: spawnFeat?.hasNpcFlags ?? false,
    hasModelId: spawnFeat?.hasModelId ?? false
  }
}

export type CreatureSpawnRow = {
  guid: string
  id1: string
  map: string
  zoneId: string
  areaId: string
  equipment_id: string
  /** Preservation-only columns (round-tripped when the engine carries them). */
  spawnMask: string
  /** `phaseMask` bitmask, or the `phaseid` value on MoP-lineage engines (SkyFire). */
  phaseMask: string
  spawndist: string
  wander_distance: string
  modelid: string
  npcflag: string
  unit_flags: string
  dynamicflags: string
  position_x: string
  position_y: string
  position_z: string
  orientation: string
  spawntimesecs: string
  currentwaypoint: string
  curhealth: string
  curmana: string
  MovementType: string
  ScriptName: string
}

export function spawnSelectSql(engine = 'azerothcore-335a'): string {
  const s = spawnSpec(engine)
  const zoneAreaExpr = s.hasZoneArea ? '`zoneId`, `areaId`' : '0 AS `zoneId`, 0 AS `areaId`'
  const equipmentExpr = s.hasEquipmentId ? '`equipment_id`' : '0 AS `equipment_id`'
  const spawnMaskExpr = s.hasSpawnMask ? '`spawnMask`' : '1 AS `spawnMask`'
  const phaseExpr = s.hasPhaseId
    ? '`phaseid` AS `phaseMask`'
    : s.hasPhaseMask ? '`phaseMask`' : '1 AS `phaseMask`'
  const distExpr = s.hasSpawnDist ? '`spawndist`' : '0 AS `spawndist`'
  const wanderExpr = s.hasWanderDistance ? '`wander_distance`' : '0 AS `wander_distance`'
  const modelExpr = s.hasModelId ? '`modelid`' : '0 AS `modelid`'
  const npcFlagsExpr = s.hasNpcFlags
    ? '`npcflag`, `unit_flags`, `dynamicflags`'
    : '0 AS `npcflag`, 0 AS `unit_flags`, 0 AS `dynamicflags`'
  const stateExpr = s.hasSpawnState
    ? '`currentwaypoint`, `curhealth`, `curmana`'
    : '0 AS `currentwaypoint`, 1 AS `curhealth`, 0 AS `curmana`'
  const respawnExpr = s.respawnMode === 'minmax' ? '`spawntimesecsmin` AS `spawntimesecs`' : '`spawntimesecs`'
  const scriptExpr = s.hasScriptName ? '`ScriptName`' : '\'\' AS `ScriptName`'
  return `SELECT \`guid\`, \`${s.entryColumn}\`, \`map\`, ${zoneAreaExpr}, ${equipmentExpr}, ${spawnMaskExpr}, ${phaseExpr}, ${distExpr}, ${wanderExpr}, ${modelExpr}, ${npcFlagsExpr}, \`position_x\`, \`position_y\`, \`position_z\`, \`orientation\`, ${respawnExpr}, ${stateExpr}, \`MovementType\`, ${scriptExpr} FROM \`${s.table}\` WHERE \`${s.entryColumn}\` = ? ORDER BY \`guid\``
}

export const SPAWN_SELECT_SQL = spawnSelectSql('azerothcore-335a')

export function mapSpawnRow(row: Array<unknown>): CreatureSpawnRow {
  const cell = (value: unknown): string => (value === null || value === undefined ? '' : String(value))
  return {
    guid: cell(row[0]),
    id1: cell(row[1]),
    map: cell(row[2]),
    zoneId: cell(row[3]),
    areaId: cell(row[4]),
    equipment_id: cell(row[5]),
    spawnMask: cell(row[6]),
    phaseMask: cell(row[7]),
    spawndist: cell(row[8]),
    wander_distance: cell(row[9]),
    modelid: cell(row[10]),
    npcflag: cell(row[11]),
    unit_flags: cell(row[12]),
    dynamicflags: cell(row[13]),
    position_x: cell(row[14]),
    position_y: cell(row[15]),
    position_z: cell(row[16]),
    orientation: cell(row[17]),
    spawntimesecs: cell(row[18]),
    currentwaypoint: cell(row[19]),
    curhealth: cell(row[20]),
    curmana: cell(row[21]),
    MovementType: cell(row[22]),
    ScriptName: cell(row[23])
  }
}

export function spawnFullSyncStatements(
  entry: number,
  rows: Array<CreatureSpawnRow>,
  engine = 'azerothcore-335a'
): Array<string> {
  const id = Math.trunc(entry)
  const s = spawnSpec(engine)
  const { table, entryColumn } = s
  const statements = [`DELETE FROM \`${table}\` WHERE \`${entryColumn}\` = ${id};`]
  if (rows.length > 0) {
    const cols: Array<string> = ['`guid`']
    if (s.hasDifficultySlots) {
      cols.push(`\`${entryColumn}\``, '`id2`', '`id3`')
    } else {
      cols.push(`\`${entryColumn}\``)
    }
    cols.push('`map`')
    if (s.hasZoneArea) cols.push('`zoneId`', '`areaId`')
    if (s.hasEquipmentId) cols.push('`equipment_id`')
    if (s.hasSpawnMask) cols.push('`spawnMask`')
    if (s.hasPhaseId) cols.push('`phaseid`')
    else if (s.hasPhaseMask) cols.push('`phaseMask`')
    if (s.hasSpawnDist) cols.push('`spawndist`')
    if (s.hasWanderDistance) cols.push('`wander_distance`')
    if (s.hasModelId) cols.push('`modelid`')
    if (s.hasNpcFlags) cols.push('`npcflag`', '`unit_flags`', '`dynamicflags`')
    cols.push('`position_x`', '`position_y`', '`position_z`', '`orientation`')
    if (s.respawnMode === 'minmax') {
      cols.push('`spawntimesecsmin`', '`spawntimesecsmax`')
    } else {
      cols.push('`spawntimesecs`')
    }
    if (s.hasSpawnState) cols.push('`currentwaypoint`', '`curhealth`', '`curmana`')
    cols.push('`MovementType`')
    if (s.hasScriptName) cols.push('`ScriptName`')

    const tuples = rows.map((row) => {
      const vals: Array<string> = [sqlLiteral(row.guid)]
      if (s.hasDifficultySlots) {
        vals.push(String(id), '0', '0')
      } else {
        vals.push(String(id))
      }
      vals.push(sqlLiteral(row.map))
      if (s.hasZoneArea) vals.push(sqlLiteral(row.zoneId), sqlLiteral(row.areaId))
      if (s.hasEquipmentId) vals.push(sqlLiteral(row.equipment_id))
      if (s.hasSpawnMask) vals.push(sqlLiteral(row.spawnMask ?? '1'))
      if (s.hasPhaseId || s.hasPhaseMask) vals.push(sqlLiteral(row.phaseMask ?? '1'))
      if (s.hasSpawnDist) vals.push(sqlLiteral(row.spawndist ?? '0'))
      if (s.hasWanderDistance) vals.push(sqlLiteral(row.wander_distance ?? '0'))
      if (s.hasModelId) vals.push(sqlLiteral(row.modelid ?? '0'))
      if (s.hasNpcFlags) vals.push(sqlLiteral(row.npcflag ?? '0'), sqlLiteral(row.unit_flags ?? '0'), sqlLiteral(row.dynamicflags ?? '0'))
      vals.push(
        sqlLiteral(row.position_x),
        sqlLiteral(row.position_y),
        sqlLiteral(row.position_z),
        sqlLiteral(row.orientation)
      )
      if (s.respawnMode === 'minmax') {
        vals.push(sqlLiteral(row.spawntimesecs), sqlLiteral(row.spawntimesecs))
      } else {
        vals.push(sqlLiteral(row.spawntimesecs))
      }
      if (s.hasSpawnState) {
        vals.push(
          sqlLiteral(row.currentwaypoint),
          sqlLiteral(row.curhealth),
          sqlLiteral(row.curmana)
        )
      }
      vals.push(sqlLiteral(row.MovementType))
      if (s.hasScriptName) {
        vals.push(`'${String(row.ScriptName ?? '').split('\'').join('\'\'')}'`)
      }
      return `(${vals.join(', ')})`
    }).join(', ')

    statements.push(`INSERT INTO \`${table}\` (${cols.join(', ')}) VALUES ${tuples};`)
  }
  return statements
}

export function nextSpawnGuid(rows: Array<{ guid: string }>): string {
  const max = rows.reduce((acc, row) => Math.max(acc, Number(row.guid) || 0), 0)
  return String(max + 1)
}

/** 1-based indexes of rows whose required numeric fields are not valid. */
export function invalidSpawnRows(rows: Array<CreatureSpawnRow>): Array<number> {
  const invalid: Array<number> = []
  rows.forEach((row, index) => {
    const intKeys: Array<keyof CreatureSpawnRow> = ['guid', 'map', 'zoneId', 'areaId', 'equipment_id', 'spawntimesecs', 'currentwaypoint', 'curhealth', 'curmana', 'MovementType']
    const floatKeys: Array<keyof CreatureSpawnRow> = ['position_x', 'position_y', 'position_z', 'orientation']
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
    const ok = intsOk && floatsOk
    if (!ok || Number(row.guid) <= 0) invalid.push(index + 1)
  })
  return invalid
}
