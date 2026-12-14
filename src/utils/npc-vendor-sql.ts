/**
 * SQL + mapping for the creature-template Vendor tab, backed by the real
 * `npc_vendor` table (identical columns on AC/TC/SF).
 *
 * Write strategy: full sync inside one transaction (DELETE for the creature,
 * then one multi-row INSERT with the final desired state).
 */

import { sqlLiteral } from '#/utils/sql-literal'

export type NpcVendorRow = {
  slot: string
  item: string
  maxcount: string
  incrtime: string
  ExtendedCost: string
  type?: string
}

export function vendorSelectSql(hasType = false, engine?: string): string {
  if (engine === 'cmangos-classic') {
    // CMaNGOS Classic npc_vendor has no ExtendedCost column (but does have slot).
    return 'SELECT `slot`, `item`, `maxcount`, `incrtime`, 0 AS `ExtendedCost` FROM `npc_vendor` WHERE `entry` = ? ORDER BY `slot`'
  }
  if (engine?.startsWith('cmangos-')) {
    return 'SELECT `slot`, `item`, `maxcount`, `incrtime`, `ExtendedCost` FROM `npc_vendor` WHERE `entry` = ? ORDER BY `slot`'
  }
  if (hasType) {
    return 'SELECT `slot`, `item`, `maxcount`, `incrtime`, `ExtendedCost`, `type` FROM `npc_vendor` WHERE `entry` = ? ORDER BY `slot`'
  }
  return 'SELECT `slot`, `item`, `maxcount`, `incrtime`, `ExtendedCost` FROM `npc_vendor` WHERE `entry` = ? ORDER BY `slot`'
}

export const VENDOR_COLUMNS = ['slot', 'item', 'maxcount', 'incrtime', 'ExtendedCost'] as const
export const VENDOR_COLUMNS_WITH_TYPE = ['slot', 'item', 'maxcount', 'incrtime', 'ExtendedCost', 'type'] as const

/** Maps a raw query row (MySQL returns numeric cells as JSON numbers) into string form rows. */
export function mapVendorRow(row: Array<unknown>): NpcVendorRow {
  const cell = (value: unknown): string => (value === null || value === undefined ? '' : String(value))
  const mapped: NpcVendorRow = {
    slot: cell(row[0]),
    item: cell(row[1]),
    maxcount: cell(row[2]),
    incrtime: cell(row[3]),
    ExtendedCost: cell(row[4])
  }
  if (row.length > 5) {
    mapped.type = cell(row[5]) || '1'
  }
  return mapped
}

export function npcVendorFullSyncStatements(
  entry: number,
  rows: Array<NpcVendorRow>,
  hasType = false,
  engine?: string
): Array<string> {
  const id = Math.trunc(entry)
  const statements = [`DELETE FROM \`npc_vendor\` WHERE \`entry\` = ${id};`]
  if (rows.length > 0) {
    if (engine === 'cmangos-classic') {
      const tuples = rows.map((row) =>
        `(${id}, ${sqlLiteral(row.slot)}, ${sqlLiteral(row.item)}, ${sqlLiteral(row.maxcount)}, ${sqlLiteral(row.incrtime)})`).join(', ')
      statements.push(`INSERT INTO \`npc_vendor\` (\`entry\`, \`slot\`, \`item\`, \`maxcount\`, \`incrtime\`) VALUES ${tuples};`)
    } else if (engine?.startsWith('cmangos-')) {
      const tuples = rows.map((row) =>
        `(${id}, ${sqlLiteral(row.slot)}, ${sqlLiteral(row.item)}, ${sqlLiteral(row.maxcount)}, ${sqlLiteral(row.incrtime)}, ${sqlLiteral(row.ExtendedCost)})`).join(', ')
      statements.push(`INSERT INTO \`npc_vendor\` (\`entry\`, \`slot\`, \`item\`, \`maxcount\`, \`incrtime\`, \`ExtendedCost\`) VALUES ${tuples};`)
    } else if (hasType) {
      const tuples = rows.map((row) =>
        `(${id}, ${sqlLiteral(row.slot)}, ${sqlLiteral(row.item)}, ${sqlLiteral(row.maxcount)}, ${sqlLiteral(row.incrtime)}, ${sqlLiteral(row.ExtendedCost)}, ${sqlLiteral(row.type ?? '1')})`).join(', ')
      statements.push(`INSERT INTO \`npc_vendor\` (\`entry\`, \`slot\`, \`item\`, \`maxcount\`, \`incrtime\`, \`ExtendedCost\`, \`type\`) VALUES ${tuples};`)
    } else {
      const tuples = rows.map((row) =>
        `(${id}, ${sqlLiteral(row.slot)}, ${sqlLiteral(row.item)}, ${sqlLiteral(row.maxcount)}, ${sqlLiteral(row.incrtime)}, ${sqlLiteral(row.ExtendedCost)})`).join(', ')
      statements.push(`INSERT INTO \`npc_vendor\` (\`entry\`, \`slot\`, \`item\`, \`maxcount\`, \`incrtime\`, \`ExtendedCost\`) VALUES ${tuples};`)
    }
  }
  return statements
}

/** Next free slot (max slot + 1, starts at 0 when empty). */
export function nextVendorSlot(rows: Array<{ slot: string }>): number {
  return rows.reduce((acc, row) => Math.max(acc, Number(row.slot) || 0), -1) + 1
}

/** Returns 1-based row indexes whose required fields are not valid non-negative integers. */
export function invalidVendorRows(rows: Array<NpcVendorRow>): Array<number> {
  const invalid: Array<number> = []
  rows.forEach((row, index) => {
    const values = [row.slot, row.item, row.maxcount, row.incrtime, row.ExtendedCost]
    const ok = values.every((raw) => {
      const value = String(raw).trim()
      if (value === '') return false
      const asNumber = Number(value)
      return Number.isFinite(asNumber) && Number.isInteger(asNumber) && asNumber >= 0
    })
    if (!ok || Number(row.item) <= 0) invalid.push(index + 1)
  })
  return invalid
}
