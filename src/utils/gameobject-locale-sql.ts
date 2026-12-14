/**
 * SQL + mapping for `gameobject_template_locale` (keyed by entry + locale).
 */

import { sqlLiteral } from '#/utils/sql-literal'
import { columnLocaleSuffix, isColumnLocalesEngine } from '#/utils/locale-mode'

export type GameObjectLocaleRow = {
  entry: string
  locale: string
  name: string
  castBarCaption: string
  verifiedbuild: string
}

export const EMPTY_GO_LOCALE_ROW: GameObjectLocaleRow = {
  entry: '',
  locale: 'enUS',
  name: '',
  castBarCaption: '',
  verifiedbuild: '0'
}

export const GO_LOCALE_READ_SQL = 'SELECT `locale`, `name`, `castBarCaption`, `VerifiedBuild` FROM `gameobject_template_locale` WHERE `entry` = ? AND `locale` = ?'
export const GO_EXISTING_LOCALES_SQL = 'SELECT `locale` FROM `gameobject_template_locale` WHERE `entry` = ? ORDER BY `locale`'

export function goLocaleReadQuery(entry: number, locale: string, engine?: string): { sql: string, values: Array<string | number | null> } {
  if (isColumnLocalesEngine(engine)) {
    const suffix = columnLocaleSuffix(locale)
    if (!suffix) {
      return { sql: 'SELECT ? AS `locale`, \'\' AS `name`, \'\' AS `castBarCaption`, 0 AS `VerifiedBuild` WHERE 1 = 0', values: [locale] }
    }
    return {
      sql: `SELECT ? AS \`locale\`, \`name_${suffix}\`, \`castbarcaption_${suffix}\`, 0 AS \`VerifiedBuild\` FROM \`locales_gameobject\` WHERE \`entry\` = ?`,
      values: [locale, Math.trunc(entry)]
    }
  }
  return { sql: GO_LOCALE_READ_SQL, values: [Math.trunc(entry), locale] }
}

export function mapGoLocaleRow(entry: number, row: Array<unknown>): GameObjectLocaleRow {
  const cell = (value: unknown): string => (value === null || value === undefined ? '' : String(value))
  return {
    entry: String(entry),
    locale: cell(row[0]),
    name: cell(row[1]),
    castBarCaption: cell(row[2]),
    verifiedbuild: cell(row[3])
  }
}

const sqlText = (raw: string): string => `'${String(raw ?? '').replaceAll('\'', '\'\'')}'`
const LOCALE_TAG = /^[A-Za-z]{2,4}([_-][A-Za-z0-9]{2,4})?$/

export function goLocaleFullSyncStatements(entry: number, row: GameObjectLocaleRow, engine?: string): Array<string> {
  const goEntry = Math.trunc(entry)
  const rawLocale = String(row.locale ?? '').trim()
  if (!LOCALE_TAG.test(rawLocale)) {
    throw new Error(`locale inválido: ${rawLocale}`)
  }
  if (isColumnLocalesEngine(engine)) {
    const suffix = columnLocaleSuffix(rawLocale)
    if (!suffix) return []
    const nameCol = `name_${suffix}`
    const capCol = `castbarcaption_${suffix}`
    return [
      `INSERT INTO \`locales_gameobject\` (\`entry\`, \`${nameCol}\`, \`${capCol}\`) VALUES (${goEntry}, ${sqlText(row.name)}, ${sqlText(row.castBarCaption)}) ON DUPLICATE KEY UPDATE \`${nameCol}\` = VALUES(\`${nameCol}\`), \`${capCol}\` = VALUES(\`${capCol}\`);`
    ]
  }
  return [
    `DELETE FROM \`gameobject_template_locale\` WHERE \`entry\` = ${goEntry} AND \`locale\` = ${sqlText(rawLocale)};`,
    `INSERT INTO \`gameobject_template_locale\` (\`entry\`, \`locale\`, \`name\`, \`castBarCaption\`, \`VerifiedBuild\`) VALUES (${goEntry}, ${sqlText(rawLocale)}, ${sqlText(row.name)}, ${sqlText(row.castBarCaption)}, ${sqlLiteral(row.verifiedbuild)});`
  ]
}

export function goLocaleChanged(snapshot: GameObjectLocaleRow, current: GameObjectLocaleRow): boolean {
  return (Object.keys(snapshot) as Array<keyof GameObjectLocaleRow>).some((key) => snapshot[key] !== current[key])
}
