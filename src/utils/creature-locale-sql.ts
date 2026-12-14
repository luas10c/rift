/**
 * SQL + mapping for `creature_template_locale` (keyed by entry + locale).
 */

import { sqlLiteral } from '#/utils/sql-literal'
import { columnLocaleSuffix, isColumnLocalesEngine } from '#/utils/locale-mode'

export type CreatureLocaleRow = {
  entry: string
  locale: string
  name: string
  title: string
  verifiedbuild: string
}

export const EMPTY_CREATURE_LOCALE_ROW: CreatureLocaleRow = {
  entry: '',
  locale: 'enUS',
  name: '',
  title: '',
  verifiedbuild: '0'
}

export const CREATURE_LOCALE_READ_SQL = 'SELECT `locale`, `Name`, `Title`, `VerifiedBuild` FROM `creature_template_locale` WHERE `entry` = ? AND `locale` = ?'
export const CREATURE_EXISTING_LOCALES_SQL = 'SELECT `locale` FROM `creature_template_locale` WHERE `entry` = ? ORDER BY `locale`'

export function creatureLocaleReadQuery(entry: number, locale: string, engine?: string): { sql: string, values: Array<string | number | null> } {
  if (isColumnLocalesEngine(engine)) {
    const suffix = columnLocaleSuffix(locale)
    if (!suffix) {
      return { sql: 'SELECT ? AS `locale`, \'\' AS `Name`, \'\' AS `Title`, 0 AS `VerifiedBuild` WHERE 1 = 0', values: [locale] }
    }
    return {
      sql: `SELECT ? AS \`locale\`, \`name_${suffix}\`, \`subname_${suffix}\`, 0 AS \`VerifiedBuild\` FROM \`locales_creature\` WHERE \`entry\` = ?`,
      values: [locale, Math.trunc(entry)]
    }
  }
  return { sql: CREATURE_LOCALE_READ_SQL, values: [Math.trunc(entry), locale] }
}

export function mapCreatureLocaleRow(entry: number, row: Array<unknown>): CreatureLocaleRow {
  const cell = (value: unknown): string => (value === null || value === undefined ? '' : String(value))
  return {
    entry: String(entry),
    locale: cell(row[0]),
    name: cell(row[1]),
    title: cell(row[2]),
    verifiedbuild: cell(row[3])
  }
}

const sqlText = (raw: string): string => `'${String(raw ?? '').replaceAll('\'', '\'\'')}'`
const LOCALE_TAG = /^[A-Za-z]{2,4}([_-][A-Za-z0-9]{2,4})?$/

export function creatureLocaleFullSyncStatements(entry: number, row: CreatureLocaleRow, engine?: string): Array<string> {
  const creatureEntry = Math.trunc(entry)
  const rawLocale = String(row.locale ?? '').trim()
  if (!LOCALE_TAG.test(rawLocale)) {
    throw new Error(`locale inválido: ${rawLocale}`)
  }
  if (isColumnLocalesEngine(engine)) {
    const suffix = columnLocaleSuffix(rawLocale)
    if (!suffix) return []
    const nameCol = `name_${suffix}`
    const subCol = `subname_${suffix}`
    return [
      `INSERT INTO \`locales_creature\` (\`entry\`, \`${nameCol}\`, \`${subCol}\`) VALUES (${creatureEntry}, ${sqlText(row.name)}, ${sqlText(row.title)}) ON DUPLICATE KEY UPDATE \`${nameCol}\` = VALUES(\`${nameCol}\`), \`${subCol}\` = VALUES(\`${subCol}\`);`
    ]
  }
  return [
    `DELETE FROM \`creature_template_locale\` WHERE \`entry\` = ${creatureEntry} AND \`locale\` = ${sqlText(rawLocale)};`,
    `INSERT INTO \`creature_template_locale\` (\`entry\`, \`locale\`, \`Name\`, \`Title\`, \`VerifiedBuild\`) VALUES (${creatureEntry}, ${sqlText(rawLocale)}, ${sqlText(row.name)}, ${sqlText(row.title)}, ${sqlLiteral(row.verifiedbuild)});`
  ]
}

export function creatureLocaleChanged(snapshot: CreatureLocaleRow, current: CreatureLocaleRow): boolean {
  return (Object.keys(snapshot) as Array<keyof CreatureLocaleRow>).some((key) => snapshot[key] !== current[key])
}
