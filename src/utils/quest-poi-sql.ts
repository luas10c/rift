/**
 * SQL + mapping for Quest Point of Interest (`quest_poi` + `quest_poi_points`)
 * driven declaratively by the active engine extension spec (`getEngineSpec`),
 * with AC/TC 3.3.5a defaults.
 */

import { getEngineSpec } from '#/engines/registry'
import type { EngineQuestPoiPointsProfile, EngineQuestPoiProfile } from '#/engines/types'
import { sqlLiteral } from '#/utils/sql-literal'

export type QuestPoiRow = {
  _id: string
  id: string
  objectiveIndex: string
  mapId: string
  worldMapAreaId: string
  floor: string
  priority: string
  flags: string
  verifiedBuild: string
}

export type QuestPoiPointRow = {
  _id: string
  idx1: string
  idx2: string
  x: string
  y: string
  verifiedBuild: string
}

export type QuestRelatedSpawn = {
  role: 'starter' | 'ender' | 'objective'
  kind: 'creature' | 'gameobject'
  entry: number
  name: string
  mapId: number
  x: number
  y: number
}

export type ResolvedQuestPoiSchema = {
  poi: Required<Omit<EngineQuestPoiProfile, 'verifiedColumn'>> & { verifiedColumn: string | null }
  points: Required<Omit<EngineQuestPoiPointsProfile, 'verifiedColumn'>> & { verifiedColumn: string | null }
  creatureTable: string
  creatureEntryColumn: string
  supportsObjectiveSpawns: boolean
}

const DEFAULT_POI_PROFILE: ResolvedQuestPoiSchema['poi'] = {
  table: 'quest_poi',
  questIdColumn: 'QuestID',
  idColumn: 'id',
  objectiveIndexColumn: 'ObjectiveIndex',
  mapIdColumn: 'MapID',
  worldMapAreaIdColumn: 'WorldMapAreaId',
  floorColumn: 'Floor',
  priorityColumn: 'Priority',
  flagsColumn: 'Flags',
  verifiedColumn: 'VerifiedBuild'
}

const DEFAULT_POINTS_PROFILE: ResolvedQuestPoiSchema['points'] = {
  table: 'quest_poi_points',
  questIdColumn: 'QuestID',
  poiIdColumn: 'Idx1',
  pointIndexColumn: 'Idx2',
  xColumn: 'X',
  yColumn: 'Y',
  verifiedColumn: 'VerifiedBuild'
}

/** Resolves table and column names for Quest POI queries from the engine extension spec. */
export function resolveQuestPoiSchema(engine = 'azerothcore-335a'): ResolvedQuestPoiSchema {
  const spec = getEngineSpec(engine)
  const poiSpec = spec?.tables.quest_poi
  const pointsSpec = spec?.tables.quest_poi_points
  const creatureSpec = spec?.tables.creature
  const hasObjectiveCols = spec?.features?.questPoi?.supportsObjectiveSpawns
    ?? !spec?.tables.quest_template.formDropKeys.includes('requirednpcorgo1')

  return {
    poi: {
      table: poiSpec?.table ?? DEFAULT_POI_PROFILE.table,
      questIdColumn: poiSpec?.questIdColumn ?? DEFAULT_POI_PROFILE.questIdColumn,
      idColumn: poiSpec?.idColumn ?? DEFAULT_POI_PROFILE.idColumn,
      objectiveIndexColumn: poiSpec?.objectiveIndexColumn ?? DEFAULT_POI_PROFILE.objectiveIndexColumn,
      mapIdColumn: poiSpec?.mapIdColumn ?? DEFAULT_POI_PROFILE.mapIdColumn,
      worldMapAreaIdColumn: poiSpec?.worldMapAreaIdColumn ?? DEFAULT_POI_PROFILE.worldMapAreaIdColumn,
      floorColumn: poiSpec?.floorColumn ?? DEFAULT_POI_PROFILE.floorColumn,
      priorityColumn: poiSpec?.priorityColumn ?? DEFAULT_POI_PROFILE.priorityColumn,
      flagsColumn: poiSpec?.flagsColumn ?? DEFAULT_POI_PROFILE.flagsColumn,
      verifiedColumn: poiSpec && 'verifiedColumn' in poiSpec
        ? (poiSpec.verifiedColumn ?? null)
        : DEFAULT_POI_PROFILE.verifiedColumn
    },
    points: {
      table: pointsSpec?.table ?? DEFAULT_POINTS_PROFILE.table,
      questIdColumn: pointsSpec?.questIdColumn ?? DEFAULT_POINTS_PROFILE.questIdColumn,
      poiIdColumn: pointsSpec?.poiIdColumn ?? DEFAULT_POINTS_PROFILE.poiIdColumn,
      pointIndexColumn: pointsSpec?.pointIndexColumn ?? DEFAULT_POINTS_PROFILE.pointIndexColumn,
      xColumn: pointsSpec?.xColumn ?? DEFAULT_POINTS_PROFILE.xColumn,
      yColumn: pointsSpec?.yColumn ?? DEFAULT_POINTS_PROFILE.yColumn,
      verifiedColumn: pointsSpec && 'verifiedColumn' in pointsSpec
        ? (pointsSpec.verifiedColumn ?? null)
        : DEFAULT_POINTS_PROFILE.verifiedColumn
    },
    creatureTable: creatureSpec?.table ?? 'creature',
    creatureEntryColumn: creatureSpec?.entryColumn ?? 'id1',
    supportsObjectiveSpawns: hasObjectiveCols
  }
}

export function questPoiSelectSql(engine = 'azerothcore-335a'): string {
  const { poi } = resolveQuestPoiSchema(engine)
  const cols = [
    poi.idColumn,
    poi.objectiveIndexColumn,
    poi.mapIdColumn,
    poi.worldMapAreaIdColumn,
    poi.floorColumn,
    poi.priorityColumn,
    poi.flagsColumn,
    ...(poi.verifiedColumn ? [poi.verifiedColumn] : [])
  ]
  return `SELECT ${cols.map((c) => `\`${c}\``).join(', ')} FROM \`${poi.table}\` WHERE \`${poi.questIdColumn}\` = ? ORDER BY \`${poi.idColumn}\``
}

export function questPoiPointsSelectSql(engine = 'azerothcore-335a'): string {
  const { points } = resolveQuestPoiSchema(engine)
  const hasDistinctPointIndex = Boolean(points.pointIndexColumn) && points.pointIndexColumn !== points.poiIdColumn
  const selectParts = [
    `\`${points.poiIdColumn}\``,
    hasDistinctPointIndex ? `\`${points.pointIndexColumn}\`` : '0 AS `idx2`',
    `\`${points.xColumn}\``,
    `\`${points.yColumn}\``,
    ...(points.verifiedColumn ? [`\`${points.verifiedColumn}\``] : [])
  ]
  const orderBy = hasDistinctPointIndex
    ? `\`${points.poiIdColumn}\`, \`${points.pointIndexColumn}\``
    : `\`${points.poiIdColumn}\``
  return `SELECT ${selectParts.join(', ')} FROM \`${points.table}\` WHERE \`${points.questIdColumn}\` = ? ORDER BY ${orderBy}`
}

export function questSpawnCreatureAttachmentsSql(engine = 'azerothcore-335a'): string {
  const { creatureTable, creatureEntryColumn } = resolveQuestPoiSchema(engine)
  const starterTable = engine.startsWith('cmangos-') ? 'creature_questrelation' : 'creature_queststarter'
  const enderTable = engine.startsWith('cmangos-') ? 'creature_involvedrelation' : 'creature_questender'
  return `SELECT 'starter' AS \`role\`, \`ct\`.\`entry\`, \`ct\`.\`name\`, \`c\`.\`map\`, \`c\`.\`position_x\`, \`c\`.\`position_y\` `
    + `FROM \`${starterTable}\` \`qs\` `
    + `INNER JOIN \`creature_template\` \`ct\` ON \`ct\`.\`entry\` = \`qs\`.\`id\` `
    + `INNER JOIN \`${creatureTable}\` \`c\` ON \`c\`.\`${creatureEntryColumn}\` = \`qs\`.\`id\` `
    + `WHERE \`qs\`.\`quest\` = ? `
    + `UNION ALL `
    + `SELECT 'ender' AS \`role\`, \`ct\`.\`entry\`, \`ct\`.\`name\`, \`c\`.\`map\`, \`c\`.\`position_x\`, \`c\`.\`position_y\` `
    + `FROM \`${enderTable}\` \`qe\` `
    + `INNER JOIN \`creature_template\` \`ct\` ON \`ct\`.\`entry\` = \`qe\`.\`id\` `
    + `INNER JOIN \`${creatureTable}\` \`c\` ON \`c\`.\`${creatureEntryColumn}\` = \`qe\`.\`id\` `
    + `WHERE \`qe\`.\`quest\` = ? `
    + `LIMIT 200`
}

export function questSpawnGoAttachmentsSql(engine = 'azerothcore-335a'): string {
  const starterTable = engine.startsWith('cmangos-') ? 'gameobject_questrelation' : 'gameobject_queststarter'
  const enderTable = engine.startsWith('cmangos-') ? 'gameobject_involvedrelation' : 'gameobject_questender'
  return 'SELECT \'starter\' AS `role`, `gt`.`entry`, `gt`.`name`, `g`.`map`, `g`.`position_x`, `g`.`position_y` '
    + `FROM \`${starterTable}\` \`qs\` `
    + 'INNER JOIN `gameobject_template` `gt` ON `gt`.`entry` = `qs`.`id` '
    + 'INNER JOIN `gameobject` `g` ON `g`.`id` = `qs`.`id` '
    + 'WHERE `qs`.`quest` = ? '
    + 'UNION ALL '
    + 'SELECT \'ender\' AS `role`, `gt`.`entry`, `gt`.`name`, `g`.`map`, `g`.`position_x`, `g`.`position_y` '
    + `FROM \`${enderTable}\` \`qe\` `
    + 'INNER JOIN `gameobject_template` `gt` ON `gt`.`entry` = `qe`.`id` '
    + 'INNER JOIN `gameobject` `g` ON `g`.`id` = `qe`.`id` '
    + 'WHERE `qe`.`quest` = ? '
    + 'LIMIT 200'
}

export const QUEST_SPAWN_GO_ATTACHMENTS_SQL = questSpawnGoAttachmentsSql('azerothcore-335a')

export function questObjectiveSpawnsSql(
  entries: ReadonlyArray<number>,
  engine = 'azerothcore-335a'
): { sql: string, values: Array<number> } | null {
  const schema = resolveQuestPoiSchema(engine)
  if (!schema.supportsObjectiveSpawns) return null

  const creatureIds = Array.from(new Set(entries.filter((n) => Number.isInteger(n) && n > 0)))
  const goIds = Array.from(new Set(entries.filter((n) => Number.isInteger(n) && n < 0).map((n) => Math.abs(n))))
  if (creatureIds.length === 0 && goIds.length === 0) return null

  const parts: Array<string> = []
  const values: Array<number> = []

  if (creatureIds.length > 0) {
    const placeholders = creatureIds.map(() => '?').join(', ')
    parts.push(
      `SELECT 'objective' AS \`role\`, 'creature' AS \`kind\`, \`ct\`.\`entry\`, \`ct\`.\`name\`, \`c\`.\`map\`, \`c\`.\`position_x\`, \`c\`.\`position_y\` `
      + `FROM \`${schema.creatureTable}\` \`c\` INNER JOIN \`creature_template\` \`ct\` ON \`ct\`.\`entry\` = \`c\`.\`${schema.creatureEntryColumn}\` WHERE \`c\`.\`${schema.creatureEntryColumn}\` IN (${placeholders})`
    )
    values.push(...creatureIds)
  }

  if (goIds.length > 0) {
    const placeholders = goIds.map(() => '?').join(', ')
    parts.push(
      `SELECT 'objective' AS \`role\`, 'gameobject' AS \`kind\`, \`gt\`.\`entry\`, \`gt\`.\`name\`, \`g\`.\`map\`, \`g\`.\`position_x\`, \`g\`.\`position_y\` `
      + `FROM \`gameobject\` \`g\` INNER JOIN \`gameobject_template\` \`gt\` ON \`gt\`.\`entry\` = \`g\`.\`id\` WHERE \`g\`.\`id\` IN (${placeholders})`
    )
    values.push(...goIds)
  }

  return {
    sql: `${parts.join(' UNION ALL ')} LIMIT 250`,
    values
  }
}

let poiLocalId = 0
export const nextPoiLocalId = (): string => `poi-${++poiLocalId}`

const cell = (value: unknown): string => (value === null || value === undefined ? '' : String(value))

export function mapQuestPoiRow(row: Array<unknown>, hasVerifiedColumn = true): QuestPoiRow {
  return {
    _id: nextPoiLocalId(),
    id: cell(row[0]) || '0',
    objectiveIndex: cell(row[1]) || '0',
    mapId: cell(row[2]) || '0',
    worldMapAreaId: cell(row[3]) || '0',
    floor: cell(row[4]) || '0',
    priority: cell(row[5]) || '0',
    flags: cell(row[6]) || '0',
    verifiedBuild: hasVerifiedColumn ? (cell(row[7]) || '0') : '0'
  }
}

export function mapQuestPoiPointRow(row: Array<unknown>, hasVerifiedColumn = true): QuestPoiPointRow {
  return {
    _id: nextPoiLocalId(),
    idx1: cell(row[0]) || '0',
    idx2: cell(row[1]) || '0',
    x: cell(row[2]) || '0',
    y: cell(row[3]) || '0',
    verifiedBuild: hasVerifiedColumn ? (cell(row[4]) || '0') : '0'
  }
}

export function nextPoiId(pois: ReadonlyArray<QuestPoiRow>): string {
  const max = pois.reduce((acc, row) => Math.max(acc, Number(row.id) || 0), -1)
  return String(max + 1)
}

export function nextPointIdx2(points: ReadonlyArray<QuestPoiPointRow>, idx1: string): string {
  const max = points
    .filter((pt) => pt.idx1 === idx1)
    .reduce((acc, pt) => Math.max(acc, Number(pt.idx2) || 0), -1)
  return String(max + 1)
}

export function createEmptyPoi(pois: ReadonlyArray<QuestPoiRow>): QuestPoiRow {
  return {
    _id: nextPoiLocalId(),
    id: nextPoiId(pois),
    objectiveIndex: '0',
    mapId: '0',
    worldMapAreaId: '0',
    floor: '0',
    priority: '0',
    flags: '0',
    verifiedBuild: '0'
  }
}

export function createEmptyPoiPoint(idx1: string, idx2: string, x = '0', y = '0'): QuestPoiPointRow {
  return {
    _id: nextPoiLocalId(),
    idx1,
    idx2,
    x,
    y,
    verifiedBuild: '0'
  }
}

/** Builds a clockwise/perimeter rectangle around spawn points when multiple points exist, or a diamond around a single spawn. */
export function buildPolygonAroundSpawns(
  spawns: ReadonlyArray<{ x: number, y: number }>,
  padding = 45
): Array<{ x: number, y: number }> {
  if (spawns.length === 0) return []
  const xs = spawns.map((s) => s.x)
  const ys = spawns.map((s) => s.y)
  const minX = Math.round(Math.min(...xs) - padding)
  const maxX = Math.round(Math.max(...xs) + padding)
  const minY = Math.round(Math.min(...ys) - padding)
  const maxY = Math.round(Math.max(...ys) + padding)
  return [
    { x: maxX, y: maxY },
    { x: maxX, y: minY },
    { x: minX, y: minY },
    { x: minX, y: maxY }
  ]
}

export function poiDataSignature(
  pois: ReadonlyArray<QuestPoiRow>,
  points: ReadonlyArray<QuestPoiPointRow>
): string {
  const stripLocalId = (row: Record<string, string>) =>
    Object.fromEntries(Object.entries(row).filter(([key]) => key !== '_id'))
  return JSON.stringify({
    pois: pois.map(stripLocalId),
    points: points.map(stripLocalId)
  })
}

function isIntString(raw: string): boolean {
  const trimmed = String(raw ?? '').trim()
  if (trimmed === '') return false
  const parsed = Number(trimmed)
  return Number.isFinite(parsed) && Number.isInteger(parsed)
}

/** Returns user-readable validation problems; empty array means valid. */
export function validateQuestPoiData(
  pois: ReadonlyArray<QuestPoiRow>,
  points: ReadonlyArray<QuestPoiPointRow>,
  engine = 'azerothcore-335a'
): Array<string> {
  const problems: Array<string> = []
  const poiIds = new Set<string>()
  // Engines whose quest_poi_points has no distinct point-index column
  // (CMaNGOS-WotLK: questId/poiId/x/y) synthesize idx2=0 for every point,
  // so the duplicate-combo check must not apply to them.
  const { points: pts } = resolveQuestPoiSchema(engine)
  const hasDistinctPointIndex = Boolean(pts.pointIndexColumn) && pts.pointIndexColumn !== pts.poiIdColumn

  pois.forEach((poi, index) => {
    const label = `POI #${index + 1}`
    const requiredInts: Array<[keyof Omit<QuestPoiRow, '_id'>, number?]> = [
      ['id', 0],
      ['objectiveIndex', undefined],
      ['mapId', 0],
      ['worldMapAreaId', 0],
      ['floor', 0],
      ['priority', 0],
      ['flags', 0],
      ['verifiedBuild', 0]
    ]
    for (const [key, min] of requiredInts) {
      if (!isIntString(poi[key]) || (min !== undefined && Number(poi[key]) < min)) {
        problems.push(`${label}: campo ${key} inválido (${poi[key]}).`)
        break
      }
    }
    const idKey = String(poi.id).trim()
    if (poiIds.has(idKey)) {
      problems.push(`${label}: id duplicado (${idKey}).`)
    }
    poiIds.add(idKey)
  })

  const pointKeys = new Set<string>()
  points.forEach((pt, index) => {
    const label = `Ponto #${index + 1}`
    if (!isIntString(pt.idx1) || Number(pt.idx1) < 0) {
      problems.push(`${label}: Idx1 inválido.`)
      return
    }
    if (!isIntString(pt.idx2) || Number(pt.idx2) < 0) {
      problems.push(`${label}: Idx2 inválido.`)
      return
    }
    if (!isIntString(pt.x) || !isIntString(pt.y)) {
      problems.push(`${label}: X e Y devem ser inteiros.`)
      return
    }
    if (!poiIds.has(String(pt.idx1).trim())) {
      problems.push(`${label}: Idx1 (${pt.idx1}) não corresponde a nenhum quest_poi.`)
    }
    const combo = `${String(pt.idx1).trim()}:${String(pt.idx2).trim()}`
    if (hasDistinctPointIndex && pointKeys.has(combo)) {
      problems.push(`${label}: combinação Idx1=${pt.idx1}, Idx2=${pt.idx2} duplicada.`)
    }
    pointKeys.add(combo)
  })

  return problems
}

export function questPoiFullSyncStatements(
  questId: number,
  pois: ReadonlyArray<QuestPoiRow>,
  points: ReadonlyArray<QuestPoiPointRow>,
  engine = 'azerothcore-335a'
): Array<string> {
  const id = Math.trunc(questId)
  const { poi, points: pts } = resolveQuestPoiSchema(engine)
  const statements: Array<string> = [
    `DELETE FROM \`${pts.table}\` WHERE \`${pts.questIdColumn}\` = ${id};`,
    `DELETE FROM \`${poi.table}\` WHERE \`${poi.questIdColumn}\` = ${id};`
  ]

  if (pois.length > 0) {
    const poiCols = [
      poi.questIdColumn,
      poi.idColumn,
      poi.objectiveIndexColumn,
      poi.mapIdColumn,
      poi.worldMapAreaIdColumn,
      poi.floorColumn,
      poi.priorityColumn,
      poi.flagsColumn,
      ...(poi.verifiedColumn ? [poi.verifiedColumn] : [])
    ]
    const poiTuples = pois.map((row) => {
      const vals = [
        String(id),
        sqlLiteral(row.id),
        sqlLiteral(row.objectiveIndex),
        sqlLiteral(row.mapId),
        sqlLiteral(row.worldMapAreaId),
        sqlLiteral(row.floor),
        sqlLiteral(row.priority),
        sqlLiteral(row.flags),
        ...(poi.verifiedColumn ? [sqlLiteral(row.verifiedBuild)] : [])
      ]
      return `(${vals.join(', ')})`
    }).join(', ')
    statements.push(
      `INSERT INTO \`${poi.table}\` (${poiCols.map((c) => `\`${c}\``).join(', ')}) VALUES ${poiTuples};`
    )
  }

  if (points.length > 0) {
    const hasDistinctPointIndex = Boolean(pts.pointIndexColumn) && pts.pointIndexColumn !== pts.poiIdColumn
    const pointCols = [
      pts.questIdColumn,
      pts.poiIdColumn,
      ...(hasDistinctPointIndex ? [pts.pointIndexColumn] : []),
      pts.xColumn,
      pts.yColumn,
      ...(pts.verifiedColumn ? [pts.verifiedColumn] : [])
    ]
    const pointTuples = points.map((row) => {
      const vals = [
        String(id),
        sqlLiteral(row.idx1),
        ...(hasDistinctPointIndex ? [sqlLiteral(row.idx2)] : []),
        sqlLiteral(row.x),
        sqlLiteral(row.y),
        ...(pts.verifiedColumn ? [sqlLiteral(row.verifiedBuild)] : [])
      ]
      return `(${vals.join(', ')})`
    }).join(', ')
    statements.push(
      `INSERT INTO \`${pts.table}\` (${pointCols.map((c) => `\`${c}\``).join(', ')}) VALUES ${pointTuples};`
    )
  }

  return statements
}
