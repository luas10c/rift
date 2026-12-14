/**
 * SQL + mapping for the creature-template On Kill Reputation tab, backed by the real
 * `creature_onkill_reputation` table (one row per creature entry).
 */

import { sqlLiteral } from '#/utils/sql-literal'

export type CreatureReputationRow = {
  RewOnKillRepFaction1: string
  RewOnKillRepFaction2: string
  RewOnKillRepValue1: string
  MaxStanding1: string
  IsTeamAward1: string
  RewOnKillRepValue2: string
  MaxStanding2: string
  IsTeamAward2: string
  TeamDependent: string
}

export const REPUTATION_SELECT_SQL = 'SELECT `RewOnKillRepFaction1`, `RewOnKillRepFaction2`, `RewOnKillRepValue1`, `MaxStanding1`, `IsTeamAward1`, `RewOnKillRepValue2`, `MaxStanding2`, `IsTeamAward2`, `TeamDependent` FROM `creature_onkill_reputation` WHERE `creature_id` = ?'

export function mapReputationRow(row: Array<unknown>): CreatureReputationRow {
  const cell = (value: unknown): string => (value === null || value === undefined ? '' : String(value))
  return {
    RewOnKillRepFaction1: cell(row[0]),
    RewOnKillRepFaction2: cell(row[1]),
    RewOnKillRepValue1: cell(row[2]),
    MaxStanding1: cell(row[3]),
    IsTeamAward1: cell(row[4]),
    RewOnKillRepValue2: cell(row[5]),
    MaxStanding2: cell(row[6]),
    IsTeamAward2: cell(row[7]),
    TeamDependent: cell(row[8])
  }
}

export function reputationFullSyncStatements(entry: number, rows: Array<CreatureReputationRow>): Array<string> {
  const id = Math.trunc(entry)
  const statements = [`DELETE FROM \`creature_onkill_reputation\` WHERE \`creature_id\` = ${id};`]
  if (rows.length > 0) {
    const row = rows[0]
    statements.push(`INSERT INTO \`creature_onkill_reputation\` (\`creature_id\`, \`RewOnKillRepFaction1\`, \`RewOnKillRepFaction2\`, \`RewOnKillRepValue1\`, \`MaxStanding1\`, \`IsTeamAward1\`, \`RewOnKillRepValue2\`, \`MaxStanding2\`, \`IsTeamAward2\`, \`TeamDependent\`) VALUES (${id}, ${sqlLiteral(row.RewOnKillRepFaction1)}, ${sqlLiteral(row.RewOnKillRepFaction2)}, ${sqlLiteral(row.RewOnKillRepValue1)}, ${sqlLiteral(row.MaxStanding1)}, ${sqlLiteral(row.IsTeamAward1)}, ${sqlLiteral(row.RewOnKillRepValue2)}, ${sqlLiteral(row.MaxStanding2)}, ${sqlLiteral(row.IsTeamAward2)}, ${sqlLiteral(row.TeamDependent)});`)
  }
  return statements
}

const INT_KEYS = ['RewOnKillRepFaction1', 'RewOnKillRepFaction2', 'MaxStanding1', 'IsTeamAward1', 'MaxStanding2', 'IsTeamAward2', 'TeamDependent'] as const
const FLOAT_KEYS = ['RewOnKillRepValue1', 'RewOnKillRepValue2'] as const

export function invalidReputationRows(rows: Array<CreatureReputationRow>): Array<number> {
  const invalid: Array<number> = []
  rows.forEach((row, index) => {
    const intsOk = INT_KEYS.every((key) => {
      const value = String(row[key]).trim()
      if (value === '') return true // optional zeroes may be cleared
      return Number.isFinite(Number(value)) && Number.isInteger(Number(value))
    })
    const floatsOk = FLOAT_KEYS.every((key) => {
      const value = String(row[key]).trim()
      if (value === '') return true
      return Number.isFinite(Number(value))
    })
    if (!intsOk || !floatsOk) invalid.push(index + 1)
  })
  return invalid
}
