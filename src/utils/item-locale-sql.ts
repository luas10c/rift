/**
 * SQL + mapping for `item_template_locale` (keyed by ID + locale).
 */

import { sqlLiteral } from '#/utils/sql-literal'
import { columnLocaleSuffix, isColumnLocalesEngine } from '#/utils/locale-mode'

export type ItemLocaleRow = {
  id: string
  locale: string
  name: string
  description: string
  verifiedbuild: string
}

export const EMPTY_ITEM_LOCALE_ROW: ItemLocaleRow = {
  id: '',
  locale: 'enUS',
  name: '',
  description: '',
  verifiedbuild: '0'
}

export const ITEM_LOCALE_READ_SQL = 'SELECT `locale`, `Name`, `Description`, `VerifiedBuild` FROM `item_template_locale` WHERE `ID` = ? AND `locale` = ?'
export const ITEM_EXISTING_LOCALES_SQL = 'SELECT `locale` FROM `item_template_locale` WHERE `ID` = ? ORDER BY `locale`'

export function itemLocaleReadQuery(id: number, locale: string, engine?: string): { sql: string, values: Array<string | number | null> } {
  if (isColumnLocalesEngine(engine)) {
    const suffix = columnLocaleSuffix(locale)
    if (!suffix) {
      return { sql: 'SELECT ? AS `locale`, \'\' AS `Name`, \'\' AS `Description`, 0 AS `VerifiedBuild` WHERE 1 = 0', values: [locale] }
    }
    return {
      sql: `SELECT ? AS \`locale\`, \`name_${suffix}\`, \`description_${suffix}\`, 0 AS \`VerifiedBuild\` FROM \`locales_item\` WHERE \`entry\` = ?`,
      values: [locale, Math.trunc(id)]
    }
  }
  return { sql: ITEM_LOCALE_READ_SQL, values: [Math.trunc(id), locale] }
}

export function mapItemLocaleRow(id: number, row: Array<unknown>): ItemLocaleRow {
  const cell = (value: unknown): string => (value === null || value === undefined ? '' : String(value))
  return {
    id: String(id),
    locale: cell(row[0]),
    name: cell(row[1]),
    description: cell(row[2]),
    verifiedbuild: cell(row[3])
  }
}

const sqlText = (raw: string): string => `'${String(raw ?? '').replaceAll('\'', '\'\'')}'`
const LOCALE_TAG = /^[A-Za-z]{2,4}([_-][A-Za-z0-9]{2,4})?$/

export function itemLocaleFullSyncStatements(id: number, row: ItemLocaleRow, engine?: string): Array<string> {
  const itemId = Math.trunc(id)
  const rawLocale = String(row.locale ?? '').trim()
  if (!LOCALE_TAG.test(rawLocale)) {
    throw new Error(`locale inválido: ${rawLocale}`)
  }
  if (isColumnLocalesEngine(engine)) {
    const suffix = columnLocaleSuffix(rawLocale)
    if (!suffix) return []
    const nameCol = `name_${suffix}`
    const descCol = `description_${suffix}`
    return [
      `INSERT INTO \`locales_item\` (\`entry\`, \`${nameCol}\`, \`${descCol}\`) VALUES (${itemId}, ${sqlText(row.name)}, ${sqlText(row.description)}) ON DUPLICATE KEY UPDATE \`${nameCol}\` = VALUES(\`${nameCol}\`), \`${descCol}\` = VALUES(\`${descCol}\`);`
    ]
  }
  return [
    `DELETE FROM \`item_template_locale\` WHERE \`ID\` = ${itemId} AND \`locale\` = ${sqlText(rawLocale)};`,
    `INSERT INTO \`item_template_locale\` (\`ID\`, \`locale\`, \`Name\`, \`Description\`, \`VerifiedBuild\`) VALUES (${itemId}, ${sqlText(rawLocale)}, ${sqlText(row.name)}, ${sqlText(row.description)}, ${sqlLiteral(row.verifiedbuild)});`
  ]
}

export function itemLocaleChanged(snapshot: ItemLocaleRow, current: ItemLocaleRow): boolean {
  return (Object.keys(snapshot) as Array<keyof ItemLocaleRow>).some((key) => snapshot[key] !== current[key])
}
