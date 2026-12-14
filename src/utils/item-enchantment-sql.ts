/**
 * SQL + mapping for the item-template Enchantment tab, backed by the real
 * `item_enchantment_template` table.
 *
 * The table maps an enchantment id (e.g. `RandomProperty`/`RandomSuffix`) to
 * one or more enchant ids that can roll when the entry is enchanted/disenchanted.
 * `entry` here is the RandomProperty / RandomSuffix value from the form.
 */

import { sqlLiteral } from '#/utils/sql-literal'

export type ItemEnchantmentRow = {
  entry: string
  ench: string
  chance: string
}

export const ENCHANT_SELECT_SQL = 'SELECT `entry`, `ench`, `chance` FROM `item_enchantment_template` WHERE `entry` = ? ORDER BY `ench` ASC'

export function mapEnchantmentRow(row: Array<unknown>): ItemEnchantmentRow {
  const cell = (value: unknown): string => (value === null || value === undefined ? '' : String(value))
  return {
    entry: cell(row[0]),
    ench: cell(row[1]),
    chance: cell(row[2])
  }
}

export function enchantmentFullSyncStatements(entry: number, rows: Array<ItemEnchantmentRow>): Array<string> {
  const id = Math.trunc(entry)
  const statements = [`DELETE FROM \`item_enchantment_template\` WHERE \`entry\` = ${id};`]
  if (rows.length > 0) {
    const tuples = rows.map((row) => `(${id}, ${sqlLiteral(row.ench)}, ${sqlLiteral(row.chance)})`).join(', ')
    statements.push(`INSERT INTO \`item_enchantment_template\` (\`entry\`, \`ench\`, \`chance\`) VALUES ${tuples};`)
  }
  return statements
}

export function invalidEnchantmentRows(rows: Array<ItemEnchantmentRow>): Array<number> {
  const invalid: Array<number> = []
  rows.forEach((row, index) => {
    const isInt = (raw: string, min: number): boolean => {
      const value = String(raw).trim()
      if (value === '') return false
      const asNumber = Number(value)
      return Number.isFinite(asNumber) && Number.isInteger(asNumber) && asNumber >= min
    }
    const chance = Number(String(row.chance).trim())
    const ok = isInt(row.ench, 0) && Number.isFinite(chance) && chance >= 0
    if (!ok) invalid.push(index + 1)
  })
  return invalid
}
