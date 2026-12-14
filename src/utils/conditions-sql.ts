/**
 * SQL builders and mappers for `conditions`
 * declaratively driven by the active engine extension spec (`getEngineSpec`).
 */

import { DEFAULT_ENGINE_ID, getEngineSpec } from '#/engines/registry'
import type { EngineConditionsProfile } from '#/engines/types'
import { sqlLiteral, sqlStringLiteral } from '#/utils/sql-literal'

function quoteId(identifier: string): string {
  return `\`${identifier.split('`').join('')}\``
}

function sqlString(raw: string): string {
  return sqlStringLiteral(String(raw ?? ''))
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

export type ConditionScope = {
  sourceType: number
  sourceGroup: number
  sourceEntry: number
  sourceId: number
}

export type ConditionRow = {
  _id: string
  sourceType: string
  sourceGroup: string
  sourceEntry: string
  sourceId: string
  elseGroup: string
  conditionType: string
  conditionTarget: string
  value1: string
  value2: string
  value3: string
  negativeCondition: string
  errorType: string
  errorTextId: string
  scriptName: string
  comment: string
  stringValue1: string
}

export type ConditionScopeSummary = {
  sourceType: number
  sourceGroup: number
  sourceEntry: number
  sourceId: number
  ruleCount: number
  sampleComment: string
}

export type ResolvedConditionsSchema = Required<Omit<EngineConditionsProfile, 'stringValue1Column'>> & {
  stringValue1Column: string | null
}

const DEFAULT_CONDITIONS_SCHEMA: ResolvedConditionsSchema = {
  table: 'conditions',
  sourceTypeColumn: 'SourceTypeOrReferenceId',
  sourceGroupColumn: 'SourceGroup',
  sourceEntryColumn: 'SourceEntry',
  sourceIdColumn: 'SourceId',
  elseGroupColumn: 'ElseGroup',
  conditionTypeColumn: 'ConditionTypeOrReference',
  conditionTargetColumn: 'ConditionTarget',
  value1Column: 'ConditionValue1',
  value2Column: 'ConditionValue2',
  value3Column: 'ConditionValue3',
  negativeConditionColumn: 'NegativeCondition',
  errorTypeColumn: 'ErrorType',
  errorTextIdColumn: 'ErrorTextId',
  scriptNameColumn: 'ScriptName',
  commentColumn: 'Comment',
  stringValue1Column: null
}

/** Resolves `conditions` table/column definitions from the engine spec. */
export function resolveConditionsSchema(engine = DEFAULT_ENGINE_ID): ResolvedConditionsSchema {
  const c = getEngineSpec(engine)?.tables.conditions
  return {
    table: c?.table ?? DEFAULT_CONDITIONS_SCHEMA.table,
    sourceTypeColumn: c?.sourceTypeColumn ?? DEFAULT_CONDITIONS_SCHEMA.sourceTypeColumn,
    sourceGroupColumn: c?.sourceGroupColumn ?? DEFAULT_CONDITIONS_SCHEMA.sourceGroupColumn,
    sourceEntryColumn: c?.sourceEntryColumn ?? DEFAULT_CONDITIONS_SCHEMA.sourceEntryColumn,
    sourceIdColumn: c?.sourceIdColumn ?? DEFAULT_CONDITIONS_SCHEMA.sourceIdColumn,
    elseGroupColumn: c?.elseGroupColumn ?? DEFAULT_CONDITIONS_SCHEMA.elseGroupColumn,
    conditionTypeColumn: c?.conditionTypeColumn ?? DEFAULT_CONDITIONS_SCHEMA.conditionTypeColumn,
    conditionTargetColumn: c?.conditionTargetColumn ?? DEFAULT_CONDITIONS_SCHEMA.conditionTargetColumn,
    value1Column: c?.value1Column ?? DEFAULT_CONDITIONS_SCHEMA.value1Column,
    value2Column: c?.value2Column ?? DEFAULT_CONDITIONS_SCHEMA.value2Column,
    value3Column: c?.value3Column ?? DEFAULT_CONDITIONS_SCHEMA.value3Column,
    negativeConditionColumn: c?.negativeConditionColumn ?? DEFAULT_CONDITIONS_SCHEMA.negativeConditionColumn,
    errorTypeColumn: c?.errorTypeColumn ?? DEFAULT_CONDITIONS_SCHEMA.errorTypeColumn,
    errorTextIdColumn: c?.errorTextIdColumn ?? DEFAULT_CONDITIONS_SCHEMA.errorTextIdColumn,
    scriptNameColumn: c?.scriptNameColumn ?? DEFAULT_CONDITIONS_SCHEMA.scriptNameColumn,
    commentColumn: c?.commentColumn ?? DEFAULT_CONDITIONS_SCHEMA.commentColumn,
    stringValue1Column: nullableCol(c as Record<string, unknown> | undefined, 'stringValue1Column', DEFAULT_CONDITIONS_SCHEMA.stringValue1Column)
  }
}

let condSeq = 0
function nextCondId(): string {
  condSeq += 1
  return `cond-${Date.now()}-${condSeq}`
}

export function createEmptyConditionRow(scope: ConditionScope, elseGroup = 0): ConditionRow {
  return {
    _id: nextCondId(),
    sourceType: String(scope.sourceType),
    sourceGroup: String(scope.sourceGroup),
    sourceEntry: String(scope.sourceEntry),
    sourceId: String(scope.sourceId),
    elseGroup: String(elseGroup),
    conditionType: '8',
    conditionTarget: '0',
    value1: '0',
    value2: '0',
    value3: '0',
    negativeCondition: '0',
    errorType: '0',
    errorTextId: '0',
    scriptName: '',
    comment: '',
    stringValue1: ''
  }
}

export function conditionsScopeSelectSql(engine = DEFAULT_ENGINE_ID): string {
  const s = resolveConditionsSchema(engine)
  const cols = [
    quoteId(s.sourceTypeColumn),
    quoteId(s.sourceGroupColumn),
    quoteId(s.sourceEntryColumn),
    quoteId(s.sourceIdColumn),
    quoteId(s.elseGroupColumn),
    quoteId(s.conditionTypeColumn),
    quoteId(s.conditionTargetColumn),
    quoteId(s.value1Column),
    quoteId(s.value2Column),
    quoteId(s.value3Column),
    quoteId(s.negativeConditionColumn),
    quoteId(s.errorTypeColumn),
    quoteId(s.errorTextIdColumn),
    quoteId(s.scriptNameColumn),
    quoteId(s.commentColumn),
    s.stringValue1Column ? quoteId(s.stringValue1Column) : '\'\''
  ]
  return `SELECT ${cols.join(', ')} FROM ${quoteId(s.table)} WHERE ${quoteId(s.sourceTypeColumn)} = ? AND ${quoteId(s.sourceGroupColumn)} = ? AND ${quoteId(s.sourceEntryColumn)} = ? AND ${quoteId(s.sourceIdColumn)} = ? ORDER BY ${quoteId(s.elseGroupColumn)} ASC, ${quoteId(s.conditionTypeColumn)} ASC`
}

export function mapConditionRow(row: Array<unknown>): ConditionRow {
  const numCell = (v: unknown, fallback = '0') => (v === null || v === undefined ? fallback : String(v))
  const strCell = (v: unknown) => (v === null || v === undefined ? '' : String(v))
  return {
    _id: nextCondId(),
    sourceType: numCell(row[0]),
    sourceGroup: numCell(row[1]),
    sourceEntry: numCell(row[2]),
    sourceId: numCell(row[3]),
    elseGroup: numCell(row[4]),
    conditionType: numCell(row[5]),
    conditionTarget: numCell(row[6]),
    value1: numCell(row[7]),
    value2: numCell(row[8]),
    value3: numCell(row[9]),
    negativeCondition: numCell(row[10]),
    errorType: numCell(row[11]),
    errorTextId: numCell(row[12]),
    scriptName: strCell(row[13]),
    comment: strCell(row[14]),
    stringValue1: strCell(row[15])
  }
}

export function conditionsSearchScopesQuery(
  params: {
    sourceType?: number | 'all'
    query?: string
    conditionType?: string
    limit?: number
  },
  engine = DEFAULT_ENGINE_ID
): { sql: string, values: Array<string | number> } {
  const s = resolveConditionsSchema(engine)
  const limit = Math.min(Math.max(1, Math.trunc(params.limit ?? 100)), 300)
  const where: string[] = []
  const values: Array<string | number> = []

  if (params.sourceType !== undefined && params.sourceType !== 'all') {
    where.push(`${quoteId(s.sourceTypeColumn)} = ?`)
    values.push(Math.trunc(params.sourceType))
  }

  const condFilter = (params.conditionType ?? '').trim()
  if (condFilter !== '' && Number.isInteger(Number(condFilter))) {
    where.push(`${quoteId(s.conditionTypeColumn)} = ?`)
    values.push(Number(condFilter))
  }

  const trimmed = (params.query ?? '').trim()
  if (trimmed !== '') {
    const asNumber = Number(trimmed)
    const pattern = `%${trimmed}%`
    if (Number.isInteger(asNumber)) {
      where.push(
        `(${quoteId(s.sourceEntryColumn)} = ? OR ${quoteId(s.sourceGroupColumn)} = ? OR ${quoteId(s.value1Column)} = ? OR COALESCE(${quoteId(s.commentColumn)}, '') LIKE ?)`
      )
      values.push(asNumber, asNumber, asNumber, pattern)
    } else {
      where.push(`(COALESCE(${quoteId(s.commentColumn)}, '') LIKE ? OR COALESCE(${quoteId(s.scriptNameColumn)}, '') LIKE ?)`)
      values.push(pattern, pattern)
    }
  }

  const whereClause = where.length > 0 ? `WHERE ${where.join(' AND ')}` : ''
  const sql = `SELECT ${quoteId(s.sourceTypeColumn)}, ${quoteId(s.sourceGroupColumn)}, ${quoteId(s.sourceEntryColumn)}, ${quoteId(s.sourceIdColumn)}, COUNT(*) AS rule_count, COALESCE(MAX(${quoteId(s.commentColumn)}), '') AS sample_comment FROM ${quoteId(s.table)} ${whereClause} GROUP BY ${quoteId(s.sourceTypeColumn)}, ${quoteId(s.sourceGroupColumn)}, ${quoteId(s.sourceEntryColumn)}, ${quoteId(s.sourceIdColumn)} ORDER BY ${quoteId(s.sourceTypeColumn)} ASC, ${quoteId(s.sourceGroupColumn)} ASC, ${quoteId(s.sourceEntryColumn)} ASC, ${quoteId(s.sourceIdColumn)} ASC LIMIT ${limit}`

  return { sql, values }
}

export function invalidConditionRows(rows: ReadonlyArray<ConditionRow>): number[] {
  const invalid: number[] = []
  rows.forEach((row, index) => {
    const ok = isIntString(row.elseGroup, 0)
      && isIntString(row.conditionType)
      && isIntString(row.conditionTarget, 0, 255)
      && isIntString(row.value1)
      && isIntString(row.value2)
      && isIntString(row.value3)
      && isIntString(row.negativeCondition, 0, 1)
      && isIntString(row.errorType, 0)
      && isIntString(row.errorTextId, 0)
    if (!ok) invalid.push(index + 1)
  })
  return invalid
}

export function conditionsFullSyncStatements(
  scope: ConditionScope,
  rows: ReadonlyArray<ConditionRow>,
  engine = DEFAULT_ENGINE_ID
): string[] {
  const s = resolveConditionsSchema(engine)
  const st = Math.trunc(scope.sourceType)
  const sg = Math.trunc(scope.sourceGroup)
  const se = Math.trunc(scope.sourceEntry)
  const si = Math.trunc(scope.sourceId)

  const statements = [
    `DELETE FROM ${quoteId(s.table)} WHERE ${quoteId(s.sourceTypeColumn)} = ${st} AND ${quoteId(s.sourceGroupColumn)} = ${sg} AND ${quoteId(s.sourceEntryColumn)} = ${se} AND ${quoteId(s.sourceIdColumn)} = ${si};`
  ]

  if (rows.length > 0) {
    const cols = [
      quoteId(s.sourceTypeColumn),
      quoteId(s.sourceGroupColumn),
      quoteId(s.sourceEntryColumn),
      quoteId(s.sourceIdColumn),
      quoteId(s.elseGroupColumn),
      quoteId(s.conditionTypeColumn),
      quoteId(s.conditionTargetColumn),
      quoteId(s.value1Column),
      quoteId(s.value2Column),
      quoteId(s.value3Column),
      quoteId(s.negativeConditionColumn),
      quoteId(s.errorTypeColumn),
      quoteId(s.errorTextIdColumn),
      quoteId(s.scriptNameColumn),
      quoteId(s.commentColumn)
    ]
    if (s.stringValue1Column) cols.push(quoteId(s.stringValue1Column))

    const tuples = rows.map((row) => {
      const vals = [
        String(st),
        String(sg),
        String(se),
        String(si),
        sqlLiteral(row.elseGroup),
        sqlLiteral(row.conditionType),
        sqlLiteral(row.conditionTarget),
        sqlLiteral(row.value1),
        sqlLiteral(row.value2),
        sqlLiteral(row.value3),
        sqlLiteral(row.negativeCondition),
        sqlLiteral(row.errorType),
        sqlLiteral(row.errorTextId),
        sqlString(row.scriptName),
        sqlString(row.comment)
      ]
      if (s.stringValue1Column) vals.push(sqlString(row.stringValue1))
      return `(${vals.join(', ')})`
    }).join(', ')

    statements.push(`INSERT INTO ${quoteId(s.table)} (${cols.join(', ')}) VALUES ${tuples};`)
  }

  return statements
}
