/**
 * Shared SQL literal helpers used by the entity SQL builders.
 */

const SINGLE_QUOTE = String.fromCharCode(39)

/**
 * Renders a raw input value as a SQL literal: numeric strings stay unquoted,
 * everything else is single-quote escaped.
 */
/** Escapes a string for safe inclusion inside a single-quoted MySQL literal (without the quotes). */
export function escapeSqlString(raw: string): string {
  return raw
    .replaceAll('\\', '\\\\')
    .replaceAll('\0', '\\0')
    .replaceAll('\n', '\\n')
    .replaceAll('\r', '\\r')
    .replaceAll('\x1a', '\\Z')
    .split(SINGLE_QUOTE)
    .join(SINGLE_QUOTE + SINGLE_QUOTE)
}

/** Renders a raw input value as a quoted, escaped SQL string literal. */
export function sqlStringLiteral(raw: string): string {
  return `${SINGLE_QUOTE}${escapeSqlString(raw)}${SINGLE_QUOTE}`
}

export function sqlLiteral(raw: string): string {
  const trimmed = raw.trim()
  if (trimmed === '') return '0'
  const asNumber = Number(trimmed)
  if (Number.isFinite(asNumber)) return String(asNumber)
  return sqlStringLiteral(trimmed)
}
