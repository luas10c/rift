const READ_ONLY_START_RE = /^(?:SELECT|SHOW|DESCRIBE|DESC|EXPLAIN)\b/i
const WRITE_KEYWORD_RE = /\b(?:INSERT|UPDATE|DELETE|REPLACE|ALTER|DROP|TRUNCATE|CREATE|RENAME|GRANT|REVOKE|LOCK|UNLOCK|CALL|LOAD|IMPORT)\b/i

function stripSqlComments(sql: string): string {
  return sql
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/--[^\r\n]*/g, ' ')
    .replace(/#[^\r\n]*/g, ' ')
    .trim()
}

export function splitSqlStatements(sql: string): string[] {
  const statements: string[] = []
  let current = ''
  let inSingle = false
  let inDouble = false
  let inBacktick = false

  for (let i = 0; i < sql.length; i += 1) {
    const ch = sql[i]
    const prev = i > 0 ? sql[i - 1] : ''

    if (ch === '\'' && !inDouble && !inBacktick && prev !== '\\') {
      inSingle = !inSingle
    } else if (ch === '"' && !inSingle && !inBacktick && prev !== '\\') {
      inDouble = !inDouble
    } else if (ch === '`' && !inSingle && !inDouble) {
      inBacktick = !inBacktick
    }

    if (ch === ';' && !inSingle && !inDouble && !inBacktick) {
      const trimmed = current.trim()
      if (trimmed) statements.push(trimmed)
      current = ''
    } else {
      current += ch
    }
  }

  const tail = current.trim()
  if (tail) statements.push(tail)
  return statements
}

export function isWriteSqlQuery(sql: string): boolean {
  const statements = splitSqlStatements(sql)
  if (statements.length === 0) return false

  return statements.some((stmt) => {
    const stripped = stripSqlComments(stmt).replace(/^\(+/, '').trim()
    if (!stripped) return false
    if (/^WITH\b/i.test(stripped)) {
      return WRITE_KEYWORD_RE.test(stripped)
    }
    if (!READ_ONLY_START_RE.test(stripped)) {
      return true
    }
    return false
  })
}

export function firstLineSnippet(sql: string): string {
  const lines = sql
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
  return lines[0] ?? sql.trim()
}

export function formatRelativeTime(isoDate: string, locale: string): string {
  const targetMs = Date.parse(isoDate)
  if (!Number.isFinite(targetMs)) return isoDate
  const diffSecs = Math.round((targetMs - Date.now()) / 1000)
  const absSecs = Math.abs(diffSecs)

  try {
    const rtf = new Intl.RelativeTimeFormat(locale || 'en-US', { numeric: 'auto' })
    if (absSecs < 60) return rtf.format(diffSecs, 'second')
    const diffMins = Math.round(diffSecs / 60)
    if (Math.abs(diffMins) < 60) return rtf.format(diffMins, 'minute')
    const diffHours = Math.round(diffSecs / 3600)
    if (Math.abs(diffHours) < 24) return rtf.format(diffHours, 'hour')
    const diffDays = Math.round(diffSecs / 86400)
    return rtf.format(diffDays, 'day')
  } catch {
    return new Date(targetMs).toLocaleString(locale)
  }
}

export type SqlVerb = 'SELECT' | 'UPDATE' | 'INSERT' | 'DELETE' | 'DDL' | 'SQL'

export function detectSqlVerb(sql: string): SqlVerb {
  const first = stripSqlComments(splitSqlStatements(sql)[0] ?? sql).replace(/^\(+/, '').trim()
  if (/^(?:SELECT|SHOW|DESCRIBE|DESC|EXPLAIN|WITH)\b/i.test(first)) {
    return isWriteSqlQuery(sql) ? 'UPDATE' : 'SELECT'
  }
  if (/^UPDATE\b/i.test(first)) return 'UPDATE'
  if (/^(?:INSERT|REPLACE)\b/i.test(first)) return 'INSERT'
  if (/^DELETE\b/i.test(first)) return 'DELETE'
  if (/^(?:CREATE|ALTER|DROP|TRUNCATE|RENAME)\b/i.test(first)) return 'DDL'
  return 'SQL'
}

export function extractSqlTargetTable(sql: string): string | null {
  const match = sql.match(
    /(?:\bUPDATE\s+(?:IGNORE\s+)?|\bDELETE\s+FROM\s+|\bINSERT\s+(?:IGNORE\s+)?INTO\s+|\bFROM\s+)([`"]?[A-Za-z0-9_]+[`"]?(?:\s*\.\s*[`"]?[A-Za-z0-9_]+[`"]?)?)/i
  )
  if (!match?.[1]) return null
  const leaf = match[1].split('.').pop() ?? match[1]
  const cleaned = leaf.trim().replace(/^[`"]+|[`"]+$/g, '')
  return cleaned || null
}

function normalizeWhereClause(raw: string): string | null {
  const cleaned = raw
    .replace(/`/g, '')
    .replace(/\s+/g, ' ')
    .replace(/\s*(=|!=|<>|<=|>=|<|>)\s*/g, ' $1 ')
    .replace(/\s+/g, ' ')
    .replace(/;\s*$/, '')
    .trim()
  return cleaned || null
}

export function extractSqlWhereSignature(sql: string): string | null {
  let depth = 0
  let inSingle = false
  let inDouble = false
  let inBacktick = false
  let whereStart: number | null = null
  const boundaryRe = /^(?:ORDER\s+BY|GROUP\s+BY|HAVING|LIMIT|OFFSET|FOR\s+UPDATE|LOCK\s+IN|RETURNING|UNION|ON\s+DUPLICATE)\b/i

  for (let i = 0; i < sql.length; i += 1) {
    const ch = sql[i]
    const prev = i > 0 ? sql[i - 1] : ''

    if (inSingle) {
      if (ch === '\'' && prev !== '\\') {
        if (sql[i + 1] === '\'') {
          i += 1
        } else {
          inSingle = false
        }
      }
      continue
    }
    if (inDouble) {
      if (ch === '"' && prev !== '\\') inDouble = false
      continue
    }
    if (inBacktick) {
      if (ch === '`') inBacktick = false
      continue
    }

    if (ch === '-' && sql[i + 1] === '-') {
      const nl = sql.indexOf('\n', i)
      if (nl === -1) break
      i = nl
      continue
    }
    if (ch === '/' && sql[i + 1] === '*') {
      const endComment = sql.indexOf('*/', i + 2)
      if (endComment === -1) break
      i = endComment + 1
      continue
    }

    if (ch === '\'') inSingle = true
    else if (ch === '"') inDouble = true
    else if (ch === '`') inBacktick = true
    else if (ch === '(') depth += 1
    else if (ch === ')') depth = Math.max(0, depth - 1)
    else if (ch === ';' && depth === 0 && whereStart !== null) {
      return normalizeWhereClause(sql.slice(whereStart, i))
    } else if (depth === 0) {
      const prevChar = i === 0 ? '' : sql[i - 1]
      const prevOk = i === 0 || !/[A-Za-z0-9_]/.test(prevChar)
      if (prevOk) {
        if (
          whereStart === null
          && sql.slice(i, i + 5).toUpperCase() === 'WHERE'
          && (i + 5 === sql.length || !/[A-Za-z0-9_]/.test(sql[i + 5]))
        ) {
          whereStart = i + 5
          i += 4
        } else if (whereStart !== null && boundaryRe.test(sql.slice(i))) {
          return normalizeWhereClause(sql.slice(whereStart, i))
        }
      }
    }
  }

  return whereStart !== null ? normalizeWhereClause(sql.slice(whereStart)) : null
}

export type SetAssignment = {
  column: string
  value: string
}

export function extractUpdateSetAssignments(sql: string, limit = 5): SetAssignment[] {
  const first = splitSqlStatements(sql)[0] ?? sql
  const setMatch = first.match(/\bSET\s+([\s\S]+?)(?:\bWHERE\b|$)/i)
  if (!setMatch?.[1]) return []

  const body = setMatch[1]
  const parts: string[] = []
  let start = 0
  let depth = 0
  let inSingle = false
  let inDouble = false
  let inBacktick = false

  for (let i = 0; i < body.length; i += 1) {
    const ch = body[i]
    const prev = i > 0 ? body[i - 1] : ''
    if (ch === '\'' && !inDouble && !inBacktick && prev !== '\\') inSingle = !inSingle
    else if (ch === '"' && !inSingle && !inBacktick && prev !== '\\') inDouble = !inDouble
    else if (ch === '`' && !inSingle && !inDouble) inBacktick = !inBacktick
    else if (!inSingle && !inDouble && !inBacktick) {
      if (ch === '(') depth += 1
      else if (ch === ')') depth = Math.max(0, depth - 1)
      else if (ch === ',' && depth === 0) {
        parts.push(body.slice(start, i))
        start = i + 1
      }
    }
  }
  parts.push(body.slice(start))

  const result: SetAssignment[] = []
  for (const rawPart of parts) {
    const eqIdx = rawPart.indexOf('=')
    if (eqIdx === -1) continue
    const col = rawPart.slice(0, eqIdx).trim().replace(/`/g, '')
    const val = rawPart.slice(eqIdx + 1).trim().replace(/\s+/g, ' ')
    if (col) {
      result.push({ column: col, value: val })
    }
    if (result.length >= limit) break
  }
  return result
}

export function formatTimelineClock(isoDate: string, locale: string): string {
  const ms = Date.parse(isoDate)
  if (!Number.isFinite(ms)) return ''
  try {
    return new Intl.DateTimeFormat(locale || 'en-US', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit'
    }).format(new Date(ms))
  } catch {
    return new Date(ms).toLocaleTimeString()
  }
}

export type TimelineDayBucket<T> = {
  dayKey: string
  kind: 'today' | 'yesterday' | 'date'
  dateIso: string
  items: T[]
}

function localDayKey(date: Date): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function groupByTimelineDay<T extends { executedAt: string }>(
  items: T[]
): TimelineDayBucket<T>[] {
  const now = new Date()
  const todayKey = localDayKey(now)
  const yesterday = new Date(now)
  yesterday.setDate(now.getDate() - 1)
  const yesterdayKey = localDayKey(yesterday)

  const buckets: TimelineDayBucket<T>[] = []
  const byKey = new Map<string, TimelineDayBucket<T>>()

  for (const item of items) {
    const parsed = new Date(item.executedAt)
    const key = Number.isFinite(parsed.getTime()) ? localDayKey(parsed) : 'unknown'
    let bucket = byKey.get(key)
    if (!bucket) {
      const kind: 'today' | 'yesterday' | 'date'
        = key === todayKey ? 'today' : key === yesterdayKey ? 'yesterday' : 'date'
      bucket = {
        dayKey: key,
        kind,
        dateIso: item.executedAt,
        items: []
      }
      byKey.set(key, bucket)
      buckets.push(bucket)
    }
    bucket.items.push(item)
  }

  return buckets
}
