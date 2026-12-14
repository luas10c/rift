/**
 * SQL + mapping for the creature-template Formations tab (`creature_formations`),
 * matched by spawn GUIDs belonging to `creature.id1 = ?`.
 */

import { getEngineSpec } from '#/engines/registry'
import { sqlLiteral } from '#/utils/sql-literal'

function creatureSpawnEntry(engine = 'azerothcore-335a') {
  const spec = getEngineSpec(engine)?.tables.creature
  return {
    table: spec?.table ?? 'creature',
    entryColumn: spec?.entryColumn ?? 'id1'
  }
}

export type CreatureFormationRow = {
  leaderGUID: string
  memberGUID: string
  dist: string
  angle: string
  groupAI: string
  point_1: string
  point_2: string
}

export function formationsSelectSql(engine = 'azerothcore-335a'): string {
  const { table, entryColumn } = creatureSpawnEntry(engine)
  return 'SELECT DISTINCT `cf`.`leaderGUID`, `cf`.`memberGUID`, `cf`.`dist`, `cf`.`angle`, `cf`.`groupAI`, `cf`.`point_1`, `cf`.`point_2` '
    + 'FROM `creature_formations` `cf` '
    + `INNER JOIN \`${table}\` \`c\` ON \`c\`.\`guid\` = \`cf\`.\`memberGUID\` OR \`c\`.\`guid\` = \`cf\`.\`leaderGUID\` `
    + `WHERE \`c\`.\`${entryColumn}\` = ? `
    + 'ORDER BY `cf`.`leaderGUID`, `cf`.`memberGUID`'
}

export const FORMATIONS_SELECT_SQL = formationsSelectSql('azerothcore-335a')

export function mapFormationRow(row: Array<unknown>): CreatureFormationRow {
  const cell = (value: unknown): string => (value === null || value === undefined ? '' : String(value))
  return {
    leaderGUID: cell(row[0]),
    memberGUID: cell(row[1]),
    dist: cell(row[2]),
    angle: cell(row[3]),
    groupAI: cell(row[4]),
    point_1: cell(row[5]),
    point_2: cell(row[6])
  }
}

export function formationsFullSyncStatements(
  entry: number,
  rows: Array<CreatureFormationRow>,
  engine = 'azerothcore-335a'
): Array<string> {
  const id = Math.trunc(entry)
  const { table, entryColumn } = creatureSpawnEntry(engine)
  const memberGuids = Array.from(new Set(
    rows
      .map((row) => Number(String(row.memberGUID).trim()))
      .filter((guid) => Number.isInteger(guid) && guid > 0)
  ))

  const whereParts = [
    `\`memberGUID\` IN (SELECT \`guid\` FROM \`${table}\` WHERE \`${entryColumn}\` = ${id})`,
    `\`leaderGUID\` IN (SELECT \`guid\` FROM \`${table}\` WHERE \`${entryColumn}\` = ${id})`
  ]
  if (memberGuids.length > 0) {
    whereParts.push(`\`memberGUID\` IN (${memberGuids.join(', ')})`)
  }

  const statements = [`DELETE FROM \`creature_formations\` WHERE ${whereParts.join(' OR ')};`]
  if (rows.length > 0) {
    const tuples = rows.map((row) =>
      `(${sqlLiteral(row.leaderGUID)}, ${sqlLiteral(row.memberGUID)}, ${sqlLiteral(row.dist)}, ${sqlLiteral(row.angle)}, ${sqlLiteral(row.groupAI)}, ${sqlLiteral(row.point_1)}, ${sqlLiteral(row.point_2)})`).join(', ')
    statements.push(`INSERT INTO \`creature_formations\` (\`leaderGUID\`, \`memberGUID\`, \`dist\`, \`angle\`, \`groupAI\`, \`point_1\`, \`point_2\`) VALUES ${tuples};`)
  }
  return statements
}

/** 1-based indexes of invalid rows (non-numeric fields, non-positive GUIDs, or duplicate memberGUID). */
export function invalidFormationRows(rows: Array<CreatureFormationRow>): Array<number> {
  const invalid: Array<number> = []
  const seenMembers = new Set<string>()
  const intKeys: Array<keyof CreatureFormationRow> = ['leaderGUID', 'memberGUID', 'groupAI', 'point_1', 'point_2']
  const floatKeys: Array<keyof CreatureFormationRow> = ['dist', 'angle']

  rows.forEach((row, index) => {
    const intsOk = intKeys.every((key) => {
      const value = String(row[key]).trim()
      if (value === '') return false
      return Number.isFinite(Number(value)) && Number.isInteger(Number(value))
    })
    const floatsOk = floatKeys.every((key) => {
      const value = String(row[key]).trim()
      if (value === '') return false
      return Number.isFinite(Number(value))
    })
    const memberKey = String(row.memberGUID).trim()
    const duplicate = memberKey !== '' && seenMembers.has(memberKey)
    if (memberKey !== '') seenMembers.add(memberKey)

    if (!intsOk || !floatsOk || Number(row.leaderGUID) <= 0 || Number(row.memberGUID) <= 0 || Number(row.groupAI) < 0 || Number(row.point_1) < 0 || Number(row.point_2) < 0 || duplicate) {
      invalid.push(index + 1)
    }
  })

  return invalid
}
