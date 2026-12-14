/**
 * SQL builders, row mappers, and route geometry helpers for Waypoints
 * (`waypoint_data` for spawn path_id + `waypoints`/`smart_waypoints` for SmartAI),
 * declaratively driven by the active engine extension spec (`getEngineSpec`).
 */

import { DEFAULT_ENGINE_ID, getEngineSpec } from '#/engines/registry'
import type { EngineSmartWaypointsProfile, EngineWaypointDataProfile } from '#/engines/types'
import { sqlLiteral, sqlStringLiteral } from '#/utils/sql-literal'

function quoteId(identifier: string): string {
  return `\`${identifier.split('`').join('')}\``
}

function sqlString(raw: string): string {
  return sqlStringLiteral(String(raw ?? ''))
}

function isFloatString(raw: string): boolean {
  const trimmed = String(raw ?? '').trim()
  if (trimmed === '') return false
  return Number.isFinite(Number(trimmed))
}

function isIntString(raw: string, min = -2147483648, max = 2147483647): boolean {
  const trimmed = String(raw ?? '').trim()
  if (trimmed === '') return false
  const n = Number(trimmed)
  return Number.isFinite(n) && Number.isInteger(n) && n >= min && n <= max
}

function nullableCol(
  obj: Record<string, unknown> | undefined,
  key: string,
  fallback: string | null
): string | null {
  if (!obj || !(key in obj)) return fallback
  const val = obj[key]
  return typeof val === 'string' && val.trim() !== '' ? val : null
}

export type WaypointKind = 'spawn' | 'smart'

export const WAYPOINT_MOVE_TYPES: ReadonlyArray<{ value: string, label: string }> = [
  { value: '0', label: '0 · Walk' },
  { value: '1', label: '1 · Run' },
  { value: '2', label: '2 · Flight / Swim' }
]

export type WaypointPointRow = {
  _id: string
  pathId: string
  point: string
  x: string
  y: string
  z: string
  orientation: string
  delay: string
  moveType: string
  action: string
  actionChance: string
  wpguid: string
  comment: string
}

export type WaypointPathSummary = {
  pathId: number
  pointCount: number
  sampleComment: string
  refCount: number
}

export type WaypointReference = {
  label: string
  detail: string
  targetKind: 'creature' | 'smartai'
  sourceType?: number
  entry: number
}

export type ResolvedWaypointSchema = {
  spawn: Required<EngineWaypointDataProfile>
  smart: {
    table: string
    entryColumn: string
    pointIdColumn: string
    xColumn: string
    yColumn: string
    zColumn: string
    orientationColumn: string | null
    delayColumn: string | null
    commentColumn: string | null
  }
  creatureTable: string
  creatureEntryColumn: string
}

const DEFAULT_SPAWN_PROFILE: ResolvedWaypointSchema['spawn'] = {
  table: 'waypoint_data',
  idColumn: 'id',
  pointColumn: 'point',
  xColumn: 'position_x',
  yColumn: 'position_y',
  zColumn: 'position_z',
  orientationColumn: 'orientation',
  delayColumn: 'delay',
  moveTypeColumn: 'move_type',
  actionColumn: 'action',
  actionChanceColumn: 'action_chance',
  wpguidColumn: 'wpguid'
}

const DEFAULT_SMART_PROFILE: ResolvedWaypointSchema['smart'] = {
  table: 'waypoints',
  entryColumn: 'entry',
  pointIdColumn: 'pointid',
  xColumn: 'position_x',
  yColumn: 'position_y',
  zColumn: 'position_z',
  orientationColumn: null,
  delayColumn: null,
  commentColumn: 'point_comment'
}

/** Resolves table/column definitions for `waypoint_data` and `waypoints` from the engine spec. */
export function resolveWaypointSchema(engine = DEFAULT_ENGINE_ID): ResolvedWaypointSchema {
  const spec = getEngineSpec(engine)
  const wd = spec?.tables.waypoint_data
  const wp = spec?.tables.waypoints as EngineSmartWaypointsProfile | undefined
  const cr = spec?.tables.creature

  return {
    spawn: {
      table: wd?.table ?? DEFAULT_SPAWN_PROFILE.table,
      idColumn: wd?.idColumn ?? DEFAULT_SPAWN_PROFILE.idColumn,
      pointColumn: wd?.pointColumn ?? DEFAULT_SPAWN_PROFILE.pointColumn,
      xColumn: wd?.xColumn ?? DEFAULT_SPAWN_PROFILE.xColumn,
      yColumn: wd?.yColumn ?? DEFAULT_SPAWN_PROFILE.yColumn,
      zColumn: wd?.zColumn ?? DEFAULT_SPAWN_PROFILE.zColumn,
      orientationColumn: wd?.orientationColumn ?? DEFAULT_SPAWN_PROFILE.orientationColumn,
      delayColumn: wd?.delayColumn ?? DEFAULT_SPAWN_PROFILE.delayColumn,
      moveTypeColumn: wd?.moveTypeColumn ?? DEFAULT_SPAWN_PROFILE.moveTypeColumn,
      actionColumn: wd?.actionColumn ?? DEFAULT_SPAWN_PROFILE.actionColumn,
      actionChanceColumn: wd?.actionChanceColumn ?? DEFAULT_SPAWN_PROFILE.actionChanceColumn,
      wpguidColumn: wd?.wpguidColumn ?? DEFAULT_SPAWN_PROFILE.wpguidColumn
    },
    smart: {
      table: wp?.table ?? DEFAULT_SMART_PROFILE.table,
      entryColumn: wp?.entryColumn ?? DEFAULT_SMART_PROFILE.entryColumn,
      pointIdColumn: wp?.pointIdColumn ?? DEFAULT_SMART_PROFILE.pointIdColumn,
      xColumn: wp?.xColumn ?? DEFAULT_SMART_PROFILE.xColumn,
      yColumn: wp?.yColumn ?? DEFAULT_SMART_PROFILE.yColumn,
      zColumn: wp?.zColumn ?? DEFAULT_SMART_PROFILE.zColumn,
      orientationColumn: nullableCol(wp as Record<string, unknown> | undefined, 'orientationColumn', DEFAULT_SMART_PROFILE.orientationColumn),
      delayColumn: nullableCol(wp as Record<string, unknown> | undefined, 'delayColumn', DEFAULT_SMART_PROFILE.delayColumn),
      commentColumn: nullableCol(wp as Record<string, unknown> | undefined, 'commentColumn', DEFAULT_SMART_PROFILE.commentColumn)
    },
    creatureTable: cr?.table ?? 'creature',
    creatureEntryColumn: cr?.entryColumn ?? 'id1'
  }
}

let seq = 0
function nextClientId(): string {
  seq += 1
  return `wp-${Date.now()}-${seq}`
}

export function createEmptyWaypointRow(pathId = 0, point = 1): WaypointPointRow {
  return {
    _id: nextClientId(),
    pathId: String(pathId),
    point: String(point),
    x: '0',
    y: '0',
    z: '0',
    orientation: '0',
    delay: '0',
    moveType: '0',
    action: '0',
    actionChance: '100',
    wpguid: '0',
    comment: ''
  }
}

export function waypointNextIdSql(kind: WaypointKind, engine = DEFAULT_ENGINE_ID): string {
  const schema = resolveWaypointSchema(engine)
  if (kind === 'spawn') {
    return `SELECT COALESCE(MAX(${quoteId(schema.spawn.idColumn)}), 0) + 1 FROM ${quoteId(schema.spawn.table)}`
  }
  return `SELECT COALESCE(MAX(${quoteId(schema.smart.entryColumn)}), 0) + 1 FROM ${quoteId(schema.smart.table)}`
}

function spawnSelectColumns(s: {
  idColumn: string
  pointColumn: string
  xColumn: string
  yColumn: string
  zColumn: string
  orientationColumn: string | null
  delayColumn: string | null
  moveTypeColumn: string | null
  actionColumn: string | null
  actionChanceColumn: string | null
  wpguidColumn: string | null
}): { select: string[], cols: string[], aliases: string[] } {
  const spec: Array<{ col: string | null, alias: string }> = [
    { col: s.idColumn, alias: 'id' },
    { col: s.pointColumn, alias: 'point' },
    { col: s.xColumn, alias: 'x' },
    { col: s.yColumn, alias: 'y' },
    { col: s.zColumn, alias: 'z' },
    { col: s.orientationColumn, alias: 'orientation' },
    { col: s.delayColumn, alias: 'delay' },
    { col: s.moveTypeColumn, alias: 'moveType' },
    { col: s.actionColumn, alias: 'action' },
    { col: s.actionChanceColumn, alias: 'actionChance' },
    { col: s.wpguidColumn, alias: 'wpguid' }
  ]
  const select: string[] = []
  const cols: string[] = []
  const aliases: string[] = []
  for (const { col, alias } of spec) {
    if (col) {
      select.push(quoteId(col))
      cols.push(quoteId(col))
      aliases.push(alias)
    } else {
      select.push(`0 AS \`${alias}\``)
    }
  }
  return { select, cols, aliases }
}

export function waypointSelectSql(kind: WaypointKind, engine = DEFAULT_ENGINE_ID): string {
  const schema = resolveWaypointSchema(engine)
  if (kind === 'spawn') {
    const s = schema.spawn
    const { select } = spawnSelectColumns(s)
    return `SELECT ${select.join(', ')} FROM ${quoteId(s.table)} WHERE ${quoteId(s.idColumn)} = ? ORDER BY ${quoteId(s.pointColumn)} ASC`
  }

  const sm = schema.smart
  const cols = [
    quoteId(sm.entryColumn),
    quoteId(sm.pointIdColumn),
    quoteId(sm.xColumn),
    quoteId(sm.yColumn),
    quoteId(sm.zColumn),
    sm.orientationColumn ? quoteId(sm.orientationColumn) : '0',
    sm.delayColumn ? quoteId(sm.delayColumn) : '0',
    sm.commentColumn ? quoteId(sm.commentColumn) : '\'\''
  ]
  return `SELECT ${cols.join(', ')} FROM ${quoteId(sm.table)} WHERE ${quoteId(sm.entryColumn)} = ? ORDER BY ${quoteId(sm.pointIdColumn)} ASC`
}

export function mapWaypointRow(kind: WaypointKind, row: Array<unknown>): WaypointPointRow {
  const numCell = (v: unknown, fallback = '0') => (v === null || v === undefined ? fallback : String(v))
  const strCell = (v: unknown) => (v === null || v === undefined ? '' : String(v))

  if (kind === 'spawn') {
    return {
      _id: nextClientId(),
      pathId: numCell(row[0]),
      point: numCell(row[1], '1'),
      x: numCell(row[2]),
      y: numCell(row[3]),
      z: numCell(row[4]),
      orientation: numCell(row[5]),
      delay: numCell(row[6]),
      moveType: numCell(row[7]),
      action: numCell(row[8]),
      actionChance: numCell(row[9], '100'),
      wpguid: numCell(row[10]),
      comment: ''
    }
  }

  return {
    _id: nextClientId(),
    pathId: numCell(row[0]),
    point: numCell(row[1], '1'),
    x: numCell(row[2]),
    y: numCell(row[3]),
    z: numCell(row[4]),
    orientation: numCell(row[5]),
    delay: numCell(row[6]),
    moveType: '0',
    action: '0',
    actionChance: '100',
    wpguid: '0',
    comment: strCell(row[7])
  }
}

export function waypointSearchPathsQuery(
  kind: WaypointKind,
  params: { query?: string, limit?: number },
  engine = DEFAULT_ENGINE_ID
): { sql: string, values: Array<string | number> } {
  const schema = resolveWaypointSchema(engine)
  const trimmed = (params.query ?? '').trim()
  const limit = Math.min(Math.max(1, Math.trunc(params.limit ?? 80)), 250)
  const values: Array<string | number> = []

  if (kind === 'spawn') {
    const s = schema.spawn
    const idCol = `\`w\`.${quoteId(s.idColumn)}`
    let where = ''
    if (trimmed !== '') {
      const asNumber = Number(trimmed)
      const pattern = `%${trimmed}%`
      if (Number.isInteger(asNumber) && asNumber > 0) {
        where = `WHERE (${idCol} = ? OR EXISTS (SELECT 1 FROM \`creature_template_addon\` \`cta2\` INNER JOIN \`creature_template\` \`ct2\` ON \`ct2\`.\`entry\` = \`cta2\`.\`entry\` WHERE \`cta2\`.\`path_id\` = ${idCol} AND \`ct2\`.\`name\` LIKE ?))`
        values.push(asNumber, pattern)
      } else {
        where = `WHERE EXISTS (SELECT 1 FROM \`creature_template_addon\` \`cta2\` INNER JOIN \`creature_template\` \`ct2\` ON \`ct2\`.\`entry\` = \`cta2\`.\`entry\` WHERE \`cta2\`.\`path_id\` = ${idCol} AND \`ct2\`.\`name\` LIKE ?)`
        values.push(pattern)
      }
    }
    const sql = `SELECT ${idCol} AS path_id, COUNT(*) AS point_count, '' AS sample_comment, ((SELECT COUNT(*) FROM \`creature_template_addon\` \`cta\` WHERE \`cta\`.\`path_id\` = ${idCol}) + (SELECT COUNT(*) FROM \`creature_addon\` \`ca\` WHERE \`ca\`.\`path_id\` = ${idCol})) AS ref_count FROM ${quoteId(s.table)} \`w\` ${where} GROUP BY ${idCol} ORDER BY ${idCol} ASC LIMIT ${limit}`
    return { sql, values }
  }

  const sm = schema.smart
  const entryCol = `\`w\`.${quoteId(sm.entryColumn)}`
  const commentExpr = sm.commentColumn ? `COALESCE(MAX(\`w\`.${quoteId(sm.commentColumn)}), '')` : '\'\''
  let where = ''
  if (trimmed !== '') {
    const asNumber = Number(trimmed)
    const pattern = `%${trimmed}%`
    if (Number.isInteger(asNumber) && asNumber > 0) {
      where = sm.commentColumn
        ? `WHERE (${entryCol} = ? OR COALESCE(\`w\`.${quoteId(sm.commentColumn)}, '') LIKE ?)`
        : `WHERE ${entryCol} = ?`
      values.push(asNumber)
      if (sm.commentColumn) values.push(pattern)
    } else if (sm.commentColumn) {
      where = `WHERE COALESCE(\`w\`.${quoteId(sm.commentColumn)}, '') LIKE ?`
      values.push(pattern)
    } else {
      where = 'WHERE 1 = 0'
    }
  }
  const sql = `SELECT ${entryCol} AS path_id, COUNT(*) AS point_count, ${commentExpr} AS sample_comment, (SELECT COUNT(*) FROM \`smart_scripts\` \`ss\` WHERE (\`ss\`.\`action_type\` = 53 AND \`ss\`.\`action_param2\` = ${entryCol}) OR (\`ss\`.\`action_type\` = 113 AND ${entryCol} IN (\`ss\`.\`action_param1\`, \`ss\`.\`action_param2\`, \`ss\`.\`action_param3\`, \`ss\`.\`action_param4\`, \`ss\`.\`action_param5\`, \`ss\`.\`action_param6\`))) AS ref_count FROM ${quoteId(sm.table)} \`w\` ${where} GROUP BY ${entryCol} ORDER BY ${entryCol} ASC LIMIT ${limit}`
  return { sql, values }
}

export function waypointReferencingSql(kind: WaypointKind, engine = DEFAULT_ENGINE_ID): string {
  const schema = resolveWaypointSchema(engine)
  if (kind === 'spawn') {
    return `SELECT 'template' AS ref_kind, \`cta\`.\`entry\` AS ref_id, COALESCE(\`ct\`.\`name\`, '') AS ref_name, 0 AS source_type FROM \`creature_template_addon\` \`cta\` LEFT JOIN \`creature_template\` \`ct\` ON \`ct\`.\`entry\` = \`cta\`.\`entry\` WHERE \`cta\`.\`path_id\` = ? UNION ALL SELECT 'spawn' AS ref_kind, \`ca\`.\`guid\` AS ref_id, COALESCE(\`ct2\`.\`name\`, '') AS ref_name, COALESCE(\`c\`.\`${schema.creatureEntryColumn}\`, 0) AS source_type FROM \`creature_addon\` \`ca\` LEFT JOIN ${quoteId(schema.creatureTable)} \`c\` ON \`c\`.\`guid\` = \`ca\`.\`guid\` LEFT JOIN \`creature_template\` \`ct2\` ON \`ct2\`.\`entry\` = \`c\`.\`${schema.creatureEntryColumn}\` WHERE \`ca\`.\`path_id\` = ? LIMIT 40`
  }

  return 'SELECT DISTINCT `entryorguid`, `source_type`, COALESCE(MAX(`comment`), \'\') FROM `smart_scripts` WHERE (`action_type` = 53 AND `action_param2` = ?) OR (`action_type` = 113 AND ? IN (`action_param1`, `action_param2`, `action_param3`, `action_param4`, `action_param5`, `action_param6`)) GROUP BY `entryorguid`, `source_type` ORDER BY `source_type` ASC, `entryorguid` ASC LIMIT 40'
}

export function invalidWaypointRows(kind: WaypointKind, rows: ReadonlyArray<WaypointPointRow>): number[] {
  const invalid: number[] = []
  rows.forEach((row, index) => {
    const baseOk = isIntString(row.point, 0)
      && isFloatString(row.x)
      && isFloatString(row.y)
      && isFloatString(row.z)
      && isFloatString(row.orientation)
      && isIntString(row.delay, 0)
    if (kind === 'smart') {
      if (!baseOk) invalid.push(index + 1)
      return
    }
    const spawnOk = baseOk
      && isIntString(row.moveType, 0, 255)
      && isIntString(row.action, 0)
      && isIntString(row.actionChance, 0, 100)
      && isIntString(row.wpguid, 0)
    if (!spawnOk) invalid.push(index + 1)
  })
  return invalid
}

export function waypointFullSyncStatements(
  kind: WaypointKind,
  pathId: number,
  rows: ReadonlyArray<WaypointPointRow>,
  engine = DEFAULT_ENGINE_ID
): string[] {
  const id = Math.trunc(pathId)
  const schema = resolveWaypointSchema(engine)

  if (kind === 'spawn') {
    const s = schema.spawn
    const statements = [`DELETE FROM ${quoteId(s.table)} WHERE ${quoteId(s.idColumn)} = ${id};`]
    if (rows.length > 0) {
      const { cols, aliases } = spawnSelectColumns(s)
      const getValue = (row: Readonly<WaypointPointRow>, alias: string): string => {
        switch (alias) {
          case 'id': return String(id)
          case 'point': return sqlLiteral(row.point)
          case 'x': return sqlLiteral(row.x)
          case 'y': return sqlLiteral(row.y)
          case 'z': return sqlLiteral(row.z)
          case 'orientation': return sqlLiteral(row.orientation)
          case 'delay': return sqlLiteral(row.delay)
          case 'moveType': return sqlLiteral(row.moveType)
          case 'action': return sqlLiteral(row.action)
          case 'actionChance': return sqlLiteral(row.actionChance)
          case 'wpguid': return sqlLiteral(row.wpguid)
          default: return sqlLiteral('')
        }
      }
      const tuples = rows.map((row) => `(${aliases.map((a) => getValue(row, a)).join(', ')})`).join(', ')
      statements.push(`INSERT INTO ${quoteId(s.table)} (${cols.join(', ')}) VALUES ${tuples};`)
    }
    return statements
  }

  const sm = schema.smart
  const statements = [`DELETE FROM ${quoteId(sm.table)} WHERE ${quoteId(sm.entryColumn)} = ${id};`]
  if (rows.length > 0) {
    const cols = [
      quoteId(sm.entryColumn),
      quoteId(sm.pointIdColumn),
      quoteId(sm.xColumn),
      quoteId(sm.yColumn),
      quoteId(sm.zColumn)
    ]
    if (sm.orientationColumn) cols.push(quoteId(sm.orientationColumn))
    if (sm.delayColumn) cols.push(quoteId(sm.delayColumn))
    if (sm.commentColumn) cols.push(quoteId(sm.commentColumn))

    const tuples = rows.map((row) => {
      const vals = [
        String(id),
        sqlLiteral(row.point),
        sqlLiteral(row.x),
        sqlLiteral(row.y),
        sqlLiteral(row.z)
      ]
      if (sm.orientationColumn) vals.push(sqlLiteral(row.orientation))
      if (sm.delayColumn) vals.push(sqlLiteral(row.delay))
      if (sm.commentColumn) vals.push(sqlString(row.comment))
      return `(${vals.join(', ')})`
    }).join(', ')
    statements.push(`INSERT INTO ${quoteId(sm.table)} (${cols.join(', ')}) VALUES ${tuples};`)
  }
  return statements
}

export function renumberWaypointRows(rows: ReadonlyArray<WaypointPointRow>, startAt = 1): WaypointPointRow[] {
  return rows.map((row, idx) => ({
    ...row,
    point: String(startAt + idx)
  }))
}

export function reverseWaypointRows(rows: ReadonlyArray<WaypointPointRow>): WaypointPointRow[] {
  const startPoint = rows.length > 0 && Number.isInteger(Number(rows[0].point))
    ? Number(rows[0].point)
    : 1
  return renumberWaypointRows([...rows].reverse(), startPoint)
}

export type WaypointRouteStats = {
  totalDistance2d: number
  totalDistance3d: number
  minX: number
  maxX: number
  minY: number
  maxY: number
  minZ: number
  maxZ: number
}

export function computeWaypointRouteStats(rows: ReadonlyArray<WaypointPointRow>): WaypointRouteStats {
  const coords = rows
    .map((r) => ({ x: Number(r.x), y: Number(r.y), z: Number(r.z) }))
    .filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.z))

  if (coords.length === 0) {
    return {
      totalDistance2d: 0,
      totalDistance3d: 0,
      minX: 0,
      maxX: 0,
      minY: 0,
      maxY: 0,
      minZ: 0,
      maxZ: 0
    }
  }

  let totalDistance2d = 0
  let totalDistance3d = 0
  let minX = coords[0].x
  let maxX = coords[0].x
  let minY = coords[0].y
  let maxY = coords[0].y
  let minZ = coords[0].z
  let maxZ = coords[0].z

  for (let i = 0; i < coords.length; i += 1) {
    const p = coords[i]
    minX = Math.min(minX, p.x)
    maxX = Math.max(maxX, p.x)
    minY = Math.min(minY, p.y)
    maxY = Math.max(maxY, p.y)
    minZ = Math.min(minZ, p.z)
    maxZ = Math.max(maxZ, p.z)
    if (i > 0) {
      const prev = coords[i - 1]
      const dx = p.x - prev.x
      const dy = p.y - prev.y
      const dz = p.z - prev.z
      totalDistance2d += Math.hypot(dx, dy)
      totalDistance3d += Math.hypot(dx, dy, dz)
    }
  }

  return { totalDistance2d, totalDistance3d, minX, maxX, minY, maxY, minZ, maxZ }
}
