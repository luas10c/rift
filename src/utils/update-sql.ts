/**
 * Builds the DML statements the editors produce, from the flat string-map
 * form state. Two flavors are offered in the UI:
 *
 * - Full SQL — `DELETE FROM t WHERE pk = …; INSERT INTO t (…) VALUES (…);`
 *   (complete row replacement, executed as one transaction)
 * - Batch SQL — `UPDATE t SET changed_cols… WHERE pk = …;`
 *   (only the fields that differ from the baseline snapshot)
 *
 * Numeric literals (integer/decimal) are emitted raw, everything else is
 * quoted with single quotes ANSI-escaped (doubled).
 */

import { sqlStringLiteral } from '#/utils/sql-literal'

type SqlLiteral = string | number | boolean | null | undefined

function asText(value: SqlLiteral): string {
  if (value === undefined || value === null) return ''
  return String(value)
}

function normalizeFormValue(value: SqlLiteral): string {
  const trimmed = asText(value).trim()
  if (trimmed === '') return ''
  const asNumber = Number(trimmed)
  if (Number.isFinite(asNumber)) return String(asNumber)
  return trimmed
}

function isNumericLiteral(value: SqlLiteral): boolean {
  const trimmed = asText(value).trim()
  return trimmed !== '' && Number.isFinite(Number(trimmed))
}

/** SQL string literal with MySQL-safe escaping (backslash, quotes, control chars). */
function quoteString(value: SqlLiteral): string {
  return sqlStringLiteral(asText(value))
}

function formatValue(value: SqlLiteral): string {
  if (isNumericLiteral(value)) return asText(value).trim()
  return quoteString(value)
}

/**
 * Returns the keys whose normalized values differ from `baseline` to
 * `current`. Order follows `Object.keys(current)` (the form's declaration
 * order), with any baseline-only keys appended.
 */
export function changedFormKeys(
  baseline: Record<string, string>,
  current: Record<string, string>
): string[] {
  const currentKeys = Object.keys(current)
  const seen = new Set(currentKeys)
  const ordered = [...currentKeys, ...Object.keys(baseline).filter((k) => !seen.has(k))]
  const changed: string[] = []
  for (const key of ordered) {
    if (normalizeFormValue(baseline[key]) !== normalizeFormValue(current[key])) {
      changed.push(key)
    }
  }
  return changed
}

export type GeneratedUpdateSql = {
  /** The generated statement(s) as a displayable/copyable string. */
  sql: string
  /** The statements split for transactional execution (same order). */
  statements: Array<string>
  /** The keys set by the statement (form declaration order; for the batch
   *  update, only the changed keys; for Full SQL, every column). */
  changedKeys: Array<string>
}

export type BatchUpdateSqlOptions = {
  /** Target table, e.g. `item_template`. */
  table: string
  /** Primary/unique key column, e.g. `entry` (or `id` for quests). */
  whereColumn: string
  /** Value that identifies the row in the database — typically the
   *  baseline (pre-edit) PK, kept stable even when the PK itself changes. */
  whereValue: string | number
  /** Baseline state: the values as last loaded/saved. */
  baseline: Record<string, string>
  /** Current form state. */
  current: Record<string, string>
}

/**
 * Builds the "Batch SQL" mode — an `UPDATE` covering only the fields whose
 * normalized values differ between `baseline` and `current`. The statement is
 * targeted at the row matching `whereColumn` = `whereValue`; a changed PK is
 * assigned in the SET clause (the WHERE keeps the original value). Emits an
 * empty result when nothing changed, so "nothing to update" disables the
 * execute/copy actions.
 */
export function buildBatchUpdateStatement({
  table,
  whereColumn,
  whereValue,
  baseline,
  current
}: BatchUpdateSqlOptions): GeneratedUpdateSql {
  const currentKeys = new Set(Object.keys(current))
  const changed = changedFormKeys(baseline, current).filter((key) => currentKeys.has(key))

  if (changed.length === 0) {
    return { sql: '', statements: [], changedKeys: [] }
  }

  const assignments = changed
    .map((key) => `\`${key}\` = ${formatValue(current[key] ?? '')}`)
    .join(', ')
  const whereLiteral = isNumericLiteral(String(whereValue))
    ? String(whereValue).trim()
    : quoteString(String(whereValue))

  const sql = `UPDATE \`${table}\` SET ${assignments} WHERE \`${whereColumn}\` = ${whereLiteral};`
  return { sql, statements: [sql], changedKeys: changed }
}

export type DeleteInsertSqlOptions = {
  /** Target table, e.g. `item_template`. */
  table: string
  /** Primary/unique key column used by the WHERE of the DELETE, e.g. `entry`. */
  whereColumn: string
  /** Value identifying the row to delete (typically the locked PK). */
  whereValue: string | number
  /** Complete current form state (every form key is emitted). */
  current: Record<string, string>
  /**
   * Optional set of lowercase column names that hold text/string values.
   * When provided, any column NOT in this set whose value is an empty string
   * (`''`, e.g. from SQL `NULL` or a blank numeric input) is omitted from the
   * INSERT so MySQL applies the column's own DEFAULT instead of failing in
   * strict mode with "Incorrect integer value: ''".
   */
  textColumns?: ReadonlySet<string>
  /**
   * Optional set of lowercase column names known to exist on the connected
   * database table (e.g. from `SELECT *`). When provided, keys outside this
   * set are omitted from the INSERT so schema differences across core commits
   * never fail with "Unknown column".
   */
  allowedColumns?: ReadonlySet<string> | null
}

/**
 * Builds the "Full SQL" pair — a `DELETE` of the identified row followed by a
 * complete re-`INSERT` — the canonical full-replacement of a row. The two
 * statements are meant to run inside one transaction.
 */
export function buildDeleteInsertStatement({
  table,
  whereColumn,
  whereValue,
  current,
  textColumns,
  allowedColumns
}: DeleteInsertSqlOptions): GeneratedUpdateSql {
  // Deduplicate keys case-insensitively (last-wins) so MySQL never receives
  // duplicate column names like `socketColor_1` and `socketcolor_1`.
  const deduped = new Map<string, { column: string, value: string }>()
  for (const [key, rawValue] of Object.entries(current)) {
    const lower = key.toLowerCase()
    if (allowedColumns && allowedColumns.size > 0 && !allowedColumns.has(lower)) {
      continue
    }
    const value = rawValue ?? ''
    if (textColumns && value.trim() === '' && !textColumns.has(lower)) {
      continue
    }
    deduped.set(lower, { column: key, value })
  }

  const entries = [...deduped.values()]
  if (entries.length === 0) {
    return { sql: '', statements: [], changedKeys: [] }
  }

  const keys = entries.map((entry) => entry.column)
  const columns = entries.map((entry) => `\`${entry.column}\``).join(', ')
  const values = entries.map((entry) => formatValue(entry.value)).join(', ')
  const whereLiteral = isNumericLiteral(String(whereValue))
    ? String(whereValue).trim()
    : quoteString(String(whereValue))

  const deleteStatement = `DELETE FROM \`${table}\` WHERE \`${whereColumn}\` = ${whereLiteral};`
  const insertStatement = `INSERT INTO \`${table}\` (${columns}) VALUES (${values});`

  return {
    sql: `${deleteStatement}\n${insertStatement}`,
    statements: [deleteStatement, insertStatement],
    changedKeys: keys
  }
}
