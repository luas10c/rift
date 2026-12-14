/**
 * SQL + mapping for the creature-template Movement tab, backed by the real
 * `creature_template_movement` table (one row per creature entry).
 */

import { sqlLiteral } from '#/utils/sql-literal'

export type CreatureMovementRow = {
  Ground: string
  Swim: string
  Flight: string
  Rooted: string
  Chase: string
  Random: string
  InteractionPauseTimer: string
}

export const MOVEMENT_SELECT_SQL = 'SELECT `Ground`, `Swim`, `Flight`, `Rooted`, `Chase`, `Random`, `InteractionPauseTimer` FROM `creature_template_movement` WHERE `CreatureId` = ?'

export function mapMovementRow(row: Array<unknown>): CreatureMovementRow {
  const cell = (value: unknown): string => (value === null || value === undefined ? '' : String(value))
  return {
    Ground: cell(row[0]),
    Swim: cell(row[1]),
    Flight: cell(row[2]),
    Rooted: cell(row[3]),
    Chase: cell(row[4]),
    Random: cell(row[5]),
    InteractionPauseTimer: cell(row[6])
  }
}

export function movementFullSyncStatements(entry: number, rows: Array<CreatureMovementRow>): Array<string> {
  const id = Math.trunc(entry)
  const statements = [`DELETE FROM \`creature_template_movement\` WHERE \`CreatureId\` = ${id};`]
  if (rows.length > 0) {
    const row = rows[0]
    statements.push(`INSERT INTO \`creature_template_movement\` (\`CreatureId\`, \`Ground\`, \`Swim\`, \`Flight\`, \`Rooted\`, \`Chase\`, \`Random\`, \`InteractionPauseTimer\`) VALUES (${id}, ${sqlLiteral(row.Ground)}, ${sqlLiteral(row.Swim)}, ${sqlLiteral(row.Flight)}, ${sqlLiteral(row.Rooted)}, ${sqlLiteral(row.Chase)}, ${sqlLiteral(row.Random)}, ${sqlLiteral(row.InteractionPauseTimer)});`)
  }
  return statements
}

export function invalidMovementRows(rows: Array<CreatureMovementRow>): Array<number> {
  const invalid: Array<number> = []
  const numericKeys: Array<keyof CreatureMovementRow> = ['Ground', 'Swim', 'Flight', 'Rooted', 'Chase', 'Random', 'InteractionPauseTimer']
  rows.forEach((row, index) => {
    const ok = numericKeys.every((key) => {
      const value = String(row[key]).trim()
      if (value === '') return row[key] === undefined // nullable values allowed
      return Number.isFinite(Number(value)) && Number.isInteger(Number(value)) && Number(value) >= 0
    })
    if (!ok) invalid.push(index + 1)
  })
  return invalid
}
