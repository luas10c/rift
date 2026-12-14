/**
 * SQL + mapping for the creature-template Equip Template tab, backed by the real
 * `creature_equip_template` table (one set of equipment per entry/ID).
 */

import { sqlLiteral } from '#/utils/sql-literal'

export type CreatureEquipRow = {
  CreatureID: string
  ID: string
  ItemID1: string
  ItemID2: string
  ItemID3: string
  VerifiedBuild: string
}

export function equipSelectSql(engine = 'azerothcore-335a'): string {
  if (engine === 'skyfire-548') {
    return 'SELECT `entry` AS `CreatureID`, `id` AS `ID`, `itemEntry1` AS `ItemID1`, `itemEntry2` AS `ItemID2`, `itemEntry3` AS `ItemID3`, 0 AS `VerifiedBuild` FROM `creature_equip_template` WHERE `entry` = ? ORDER BY `id` ASC'
  }
  if (engine.startsWith('cmangos-')) {
    return 'SELECT `entry` AS `CreatureID`, 1 AS `ID`, `equipentry1` AS `ItemID1`, `equipentry2` AS `ItemID2`, `equipentry3` AS `ItemID3`, 0 AS `VerifiedBuild` FROM `creature_equip_template` WHERE `entry` = ?'
  }
  return 'SELECT `CreatureID`, `ID`, `ItemID1`, `ItemID2`, `ItemID3`, `VerifiedBuild` FROM `creature_equip_template` WHERE `CreatureID` = ? ORDER BY `ID` ASC'
}

export const EQUIP_SELECT_SQL = equipSelectSql('azerothcore-335a')

export function mapEquipRow(row: Array<unknown>): CreatureEquipRow {
  const cell = (value: unknown): string => (value === null || value === undefined ? '' : String(value))
  return {
    CreatureID: cell(row[0]),
    ID: cell(row[1]),
    ItemID1: cell(row[2]),
    ItemID2: cell(row[3]),
    ItemID3: cell(row[4]),
    VerifiedBuild: cell(row[5])
  }
}

export function equipFullSyncStatements(
  entry: number,
  rows: Array<CreatureEquipRow>,
  engine = 'azerothcore-335a'
): Array<string> {
  const id = Math.trunc(entry)
  if (engine === 'skyfire-548') {
    const statements = [`DELETE FROM \`creature_equip_template\` WHERE \`entry\` = ${id};`]
    if (rows.length > 0) {
      const tuples = rows.map((row) =>
        `(${id}, ${sqlLiteral(row.ID)}, ${sqlLiteral(row.ItemID1)}, ${sqlLiteral(row.ItemID2)}, ${sqlLiteral(row.ItemID3)})`).join(', ')
      statements.push(`INSERT INTO \`creature_equip_template\` (\`entry\`, \`id\`, \`itemEntry1\`, \`itemEntry2\`, \`itemEntry3\`) VALUES ${tuples};`)
    }
    return statements
  }
  if (engine.startsWith('cmangos-')) {
    const statements = [`DELETE FROM \`creature_equip_template\` WHERE \`entry\` = ${id};`]
    if (rows.length > 0) {
      const first = rows[0]
      statements.push(`INSERT INTO \`creature_equip_template\` (\`entry\`, \`equipentry1\`, \`equipentry2\`, \`equipentry3\`) VALUES (${id}, ${sqlLiteral(first.ItemID1)}, ${sqlLiteral(first.ItemID2)}, ${sqlLiteral(first.ItemID3)});`)
    }
    return statements
  }
  const statements = [`DELETE FROM \`creature_equip_template\` WHERE \`CreatureID\` = ${id};`]
  if (rows.length > 0) {
    const tuples = rows.map((row) =>
      `(${id}, ${sqlLiteral(row.ID)}, ${sqlLiteral(row.ItemID1)}, ${sqlLiteral(row.ItemID2)}, ${sqlLiteral(row.ItemID3)}, ${sqlLiteral(row.VerifiedBuild)})`).join(', ')
    statements.push(`INSERT INTO \`creature_equip_template\` (\`CreatureID\`, \`ID\`, \`ItemID1\`, \`ItemID2\`, \`ItemID3\`, \`VerifiedBuild\`) VALUES ${tuples};`)
  }
  return statements
}

export function nextEquipSetId(rows: Array<{ ID: string }>): string {
  const max = rows.reduce((acc, row) => Math.max(acc, Number(row.ID) || 0), 0)
  return String(max + 1)
}

export function invalidEquipRows(rows: Array<CreatureEquipRow>): Array<number> {
  const invalid: Array<number> = []
  const numericKeys: Array<keyof CreatureEquipRow> = ['ID', 'ItemID1', 'ItemID2', 'ItemID3']
  rows.forEach((row, index) => {
    const ok = numericKeys.every((key) => {
      const value = String(row[key]).trim()
      if (value === '') return false
      return Number.isFinite(Number(value)) && Number.isInteger(Number(value)) && Number(value) >= 0
    })
    if (!ok || Number(row.ID) <= 0) invalid.push(index + 1)
  })
  return invalid
}
