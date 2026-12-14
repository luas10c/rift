/**
 * SQL + mapping for the SmartAI (`smart_scripts`) table, parametrized by
 * source type:
 *   0 — Creature
 *   1 — GameObject
 *   2 — AreaTrigger
 *   9 — Timed ActionList
 *
 * Columns match the official AzerothCore 3.3.5a / TrinityCore 3.3.5a schema:
 * event_param5/6, action_param5/6, target_param3/4, target_x/y/z/o, comment.
 * (There is no `priority` column — an earlier editor version assumed one and
 * crashed against real worlds.)
 */

import { sqlLiteral } from '#/utils/sql-literal'
import type { EngineId } from '#/engines'

export type SmartAiSourceType = 0 | 1 | 2 | 9

export type SmartAiRow = {
  entryorguid: string
  source_type: string
  id: string
  link: string
  event_type: string
  event_phase_mask: string
  event_chance: string
  event_flags: string
  event_param1: string
  event_param2: string
  event_param3: string
  event_param4: string
  event_param5: string
  event_param6: string
  action_type: string
  action_param1: string
  action_param2: string
  action_param3: string
  action_param4: string
  action_param5: string
  action_param6: string
  target_type: string
  target_param1: string
  target_param2: string
  target_param3: string
  target_param4: string
  target_x: string
  target_y: string
  target_z: string
  target_o: string
  comment: string
}

export type SmartAiScriptSummary = {
  entryorguid: number
  source_type: SmartAiSourceType
  rowCount: number
  sampleComment: string
}

export type QuestSmartAiLinkRow = {
  entryorguid: number
  source_type: SmartAiSourceType
  id: number
  event_type: number
  action_type: number
  comment: string
}

export const SMART_AI_SOURCE_META: Record<SmartAiSourceType, {
  id: SmartAiSourceType
  label: string
  shortLabel: string
  aiName: string | null
  description: string
}> = {
  0: {
    id: 0,
    label: 'Creature',
    shortLabel: 'Creature',
    aiName: 'SmartAI',
    description: 'Scripts de criaturas (entry > 0 para creature_template, ou < 0 para GUID de spawn).'
  },
  1: {
    id: 1,
    label: 'GameObject',
    shortLabel: 'GameObject',
    aiName: 'SmartGameObjectAI',
    description: 'Scripts de GameObjects (entry > 0 para gameobject_template, ou < 0 para GUID de spawn).'
  },
  2: {
    id: 2,
    label: 'AreaTrigger',
    shortLabel: 'AreaTrigger',
    aiName: 'SmartTrigger',
    description: 'Scripts disparados ao entrar/sair de AreaTriggers (vinculado via areatrigger_scripts).'
  },
  9: {
    id: 9,
    label: 'Timed ActionList',
    shortLabel: 'ActionList',
    aiName: null,
    description: 'Sequências temporizadas reutilizáveis chamadas via ação CALL_TIMED_ACTIONLIST (80/87).'
  }
}

export function normalizeSmartAiSourceType(raw: unknown): SmartAiSourceType {
  const num = Number(raw)
  if (num === 1 || num === 2 || num === 9) return num
  return 0
}

export interface SmartAiColumnLayout {
  hasEventParam5: boolean
  hasEventParam6: boolean
  hasTargetParam4: boolean
}

export function getSmartAiColumnLayout(engine?: EngineId): SmartAiColumnLayout {
  if (engine === 'skyfire-548') {
    return { hasEventParam5: false, hasEventParam6: false, hasTargetParam4: false }
  }
  if (engine === 'trinitycore-335a') {
    return { hasEventParam5: true, hasEventParam6: false, hasTargetParam4: true }
  }
  return { hasEventParam5: true, hasEventParam6: true, hasTargetParam4: true }
}

function smartAiColumns(engine?: EngineId): Array<keyof SmartAiRow> {
  const layout = getSmartAiColumnLayout(engine)
  const cols: Array<keyof SmartAiRow> = [
    'entryorguid',
    'source_type',
    'id',
    'link',
    'event_type',
    'event_phase_mask',
    'event_chance',
    'event_flags',
    'event_param1',
    'event_param2',
    'event_param3',
    'event_param4'
  ]
  if (layout.hasEventParam5) cols.push('event_param5')
  if (layout.hasEventParam6) cols.push('event_param6')
  cols.push(
    'action_type',
    'action_param1',
    'action_param2',
    'action_param3',
    'action_param4',
    'action_param5',
    'action_param6',
    'target_type',
    'target_param1',
    'target_param2',
    'target_param3'
  )
  if (layout.hasTargetParam4) cols.push('target_param4')
  cols.push('target_x', 'target_y', 'target_z', 'target_o', 'comment')
  return cols
}

export function smartAiSelectSql(sourceType: SmartAiSourceType, engine?: EngineId): string {
  const cols = smartAiColumns(engine).map((c) => `\`${c}\``).join(', ')
  return `SELECT ${cols} FROM \`smart_scripts\` WHERE \`entryorguid\` = ? AND \`source_type\` = ${sourceType} ORDER BY \`id\``
}

export const SMARTAI_SELECT_SQL_GO = smartAiSelectSql(1)

export function smartAiSearchScriptsQuery(options: {
  sourceType: SmartAiSourceType | 'all'
  query: string
  eventType?: string
  actionType?: string
  limit?: number
}): { query: string, values: Array<string | number> } {
  const where: string[] = []
  const values: Array<string | number> = []

  if (options.sourceType !== 'all') {
    where.push('`source_type` = ?')
    values.push(options.sourceType)
  } else {
    where.push('`source_type` IN (0, 1, 2, 9)')
  }

  const trimmed = options.query.trim()
  if (trimmed) {
    const numeric = Number(trimmed)
    if (Number.isInteger(numeric) && /^-?\d+$/.test(trimmed)) {
      where.push('(`entryorguid` = ? OR CAST(`entryorguid` AS CHAR) LIKE ? OR `comment` LIKE ?)')
      values.push(numeric, `%${trimmed}%`, `%${trimmed}%`)
    } else {
      where.push('`comment` LIKE ?')
      values.push(`%${trimmed}%`)
    }
  }

  const eventNum = options.eventType?.trim() ?? ''
  if (eventNum !== '' && Number.isInteger(Number(eventNum))) {
    where.push('`event_type` = ?')
    values.push(Number(eventNum))
  }

  const actionNum = options.actionType?.trim() ?? ''
  if (actionNum !== '' && Number.isInteger(Number(actionNum))) {
    where.push('`action_type` = ?')
    values.push(Number(actionNum))
  }

  const limit = Math.max(1, Math.min(200, Math.trunc(options.limit ?? 80)))
  const whereClause = where.length > 0 ? `WHERE ${where.join(' AND ')}` : ''
  const query = `SELECT \`entryorguid\`, \`source_type\`, COUNT(*) AS row_count, COALESCE(MAX(\`comment\`), '') AS sample_comment FROM \`smart_scripts\` ${whereClause} GROUP BY \`entryorguid\`, \`source_type\` ORDER BY \`source_type\` ASC, ABS(\`entryorguid\`) ASC LIMIT ${limit}`

  return { query, values }
}

export const SMARTAI_QUEST_LINKS_SQL = 'SELECT `entryorguid`, `source_type`, `id`, `event_type`, `action_type`, `comment` FROM `smart_scripts` WHERE `event_type` IN (19, 20) AND `event_param1` = ? ORDER BY `source_type` ASC, `entryorguid` ASC, `id` ASC'

export function mapSmartAiRow(row: Array<unknown>, engine?: EngineId): SmartAiRow {
  const cell = (value: unknown): string => (value === null || value === undefined ? '' : String(value))
  const cols = smartAiColumns(engine)
  const out: SmartAiRow = {
    entryorguid: '',
    source_type: '0',
    id: '0',
    link: '0',
    event_type: '0',
    event_phase_mask: '0',
    event_chance: '100',
    event_flags: '0',
    event_param1: '0',
    event_param2: '0',
    event_param3: '0',
    event_param4: '0',
    event_param5: '0',
    event_param6: '0',
    action_type: '0',
    action_param1: '0',
    action_param2: '0',
    action_param3: '0',
    action_param4: '0',
    action_param5: '0',
    action_param6: '0',
    target_type: '1',
    target_param1: '0',
    target_param2: '0',
    target_param3: '0',
    target_param4: '0',
    target_x: '0',
    target_y: '0',
    target_z: '0',
    target_o: '0',
    comment: ''
  }
  cols.forEach((col, index) => {
    out[col] = cell(row[index])
  })
  return out
}

export function createEmptySmartAiRow(sourceType: SmartAiSourceType, existingRows: Array<{ id: string }>): SmartAiRow {
  return {
    entryorguid: '',
    source_type: String(sourceType),
    id: nextSmartAiId(existingRows),
    link: '0',
    event_type: sourceType === 9 ? '1' : sourceType === 2 ? '46' : '0',
    event_phase_mask: '0',
    event_chance: '100',
    event_flags: '0',
    event_param1: '0',
    event_param2: '0',
    event_param3: '0',
    event_param4: '0',
    event_param5: '0',
    event_param6: '0',
    action_type: '0',
    action_param1: '0',
    action_param2: '0',
    action_param3: '0',
    action_param4: '0',
    action_param5: '0',
    action_param6: '0',
    target_type: '1',
    target_param1: '0',
    target_param2: '0',
    target_param3: '0',
    target_param4: '0',
    target_x: '0',
    target_y: '0',
    target_z: '0',
    target_o: '0',
    comment: ''
  }
}

export function nextSmartAiId(rows: Array<{ id: string }>): string {
  if (rows.length === 0) return '0'
  const max = rows.reduce((acc, row) => Math.max(acc, Number(row.id) || 0), 0)
  return String(max + 1)
}

const sqlNumber = (raw: string): string => {
  const value = String(raw ?? '').trim()
  if (value === '' || value === '.' || value === '.-') return '0'
  const asNumber = Number(value)
  return Number.isFinite(asNumber) ? String(asNumber) : '0'
}

export function smartAiFullSyncStatementsForType(
  sourceType: SmartAiSourceType,
  entry: number,
  rows: Array<SmartAiRow>,
  options?: { ensureAiName?: boolean, engine?: EngineId }
): Array<string> {
  const id = Math.trunc(entry)
  const statements = [`DELETE FROM \`smart_scripts\` WHERE \`entryorguid\` = ${id} AND \`source_type\` = ${sourceType};`]
  if (rows.length > 0) {
    const cols = smartAiColumns(options?.engine)
    const insertCols = cols.map((c) => `\`${c}\``).join(', ')
    const formatCell = (col: keyof SmartAiRow, row: SmartAiRow): string => {
      if (col === 'entryorguid') return String(id)
      if (col === 'source_type') return String(sourceType)
      if (col === 'target_x' || col === 'target_y' || col === 'target_z' || col === 'target_o') {
        return sqlNumber(row[col])
      }
      if (col === 'comment') {
        return `'${String(row.comment ?? '').split(String.fromCharCode(39)).join(String.fromCharCode(39) + String.fromCharCode(39))}'`
      }
      return sqlLiteral(row[col])
    }
    const tuples = rows.map((row) =>
      `(${cols.map((col) => formatCell(col, row)).join(', ')})`).join(', ')
    statements.push(`INSERT INTO \`smart_scripts\` (${insertCols}) VALUES ${tuples};`)

    if (options?.ensureAiName && id > 0) {
      if (sourceType === 0) {
        statements.push(`UPDATE \`creature_template\` SET \`AIName\` = 'SmartAI' WHERE \`entry\` = ${id};`)
      } else if (sourceType === 1) {
        statements.push(`UPDATE \`gameobject_template\` SET \`AIName\` = 'SmartGameObjectAI' WHERE \`entry\` = ${id};`)
      } else if (sourceType === 2) {
        statements.push(`DELETE FROM \`areatrigger_scripts\` WHERE \`entry\` = ${id};`)
        statements.push(`INSERT INTO \`areatrigger_scripts\` (\`entry\`, \`ScriptName\`) VALUES (${id}, 'SmartTrigger');`)
      }
    }
  }
  return statements
}

export function invalidSmartAiRows(rows: Array<SmartAiRow>): Array<number> {
  const invalid: Array<number> = []
  const intKeys: Array<keyof SmartAiRow> = ['id', 'link', 'event_type', 'event_phase_mask', 'event_chance', 'event_flags', 'event_param1', 'event_param2', 'event_param3', 'event_param4', 'event_param5', 'event_param6', 'action_type', 'action_param1', 'action_param2', 'action_param3', 'action_param4', 'action_param5', 'action_param6', 'target_type', 'target_param1', 'target_param2', 'target_param3', 'target_param4']
  const floatKeys: Array<keyof SmartAiRow> = ['target_x', 'target_y', 'target_z', 'target_o']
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
    if (!intsOk || !floatsOk) invalid.push(index + 1)
  })
  return invalid
}
