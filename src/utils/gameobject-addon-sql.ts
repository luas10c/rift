/**
 * SQL + mapping for `gameobject_template_addon` (keyed by gameobject entry).
 */

import { sqlLiteral } from '#/utils/sql-literal'

export type GameObjectTemplateAddonRow = {
  entry: string
  faction: string
  flags: string
  mingold: string
  maxgold: string
  artkit0: string
  artkit1: string
  artkit2: string
  artkit3: string
}

export const GO_TEMPLATE_ADDON_SELECT_SQL = 'SELECT `entry`, `faction`, `flags`, `mingold`, `maxgold`, `artkit0`, `artkit1`, `artkit2`, `artkit3` FROM `gameobject_template_addon` WHERE `entry` = ?'

export function mapGoTemplateAddonRow(row: Array<unknown>): GameObjectTemplateAddonRow {
  const cell = (value: unknown): string => (value === null || value === undefined ? '' : String(value))
  return {
    entry: cell(row[0]),
    faction: cell(row[1]),
    flags: cell(row[2]),
    mingold: cell(row[3]),
    maxgold: cell(row[4]),
    artkit0: cell(row[5]),
    artkit1: cell(row[6]),
    artkit2: cell(row[7]),
    artkit3: cell(row[8])
  }
}

export function goTemplateAddonFullSyncStatements(
  entry: number,
  rows: Array<GameObjectTemplateAddonRow>
): Array<string> {
  const id = Math.trunc(entry)
  const statements = [`DELETE FROM \`gameobject_template_addon\` WHERE \`entry\` = ${id};`]
  if (rows.length > 0) {
    const tuples = rows.map((row) =>
      `(${id}, ${sqlLiteral(row.faction)}, ${sqlLiteral(row.flags)}, ${sqlLiteral(row.mingold)}, ${sqlLiteral(row.maxgold)}, ${sqlLiteral(row.artkit0)}, ${sqlLiteral(row.artkit1)}, ${sqlLiteral(row.artkit2)}, ${sqlLiteral(row.artkit3)})`).join(', ')
    statements.push(`INSERT INTO \`gameobject_template_addon\` (\`entry\`, \`faction\`, \`flags\`, \`mingold\`, \`maxgold\`, \`artkit0\`, \`artkit1\`, \`artkit2\`, \`artkit3\`) VALUES ${tuples};`)
  }
  return statements
}

export function invalidGoAddonRows(rows: Array<GameObjectTemplateAddonRow>): Array<number> {
  const intKeys: Array<keyof GameObjectTemplateAddonRow> = [
    'faction',
    'flags',
    'mingold',
    'maxgold',
    'artkit0',
    'artkit1',
    'artkit2',
    'artkit3'
  ]
  const invalid: Array<number> = []
  rows.forEach((row, index) => {
    const ok = intKeys.every((key) => {
      const value = String(row[key]).trim()
      if (value === '') return false
      const parsed = Number(value)
      return Number.isFinite(parsed) && Number.isInteger(parsed) && parsed >= 0
    })
    if (!ok) invalid.push(index + 1)
  })
  return invalid
}
