/**
 * SQL + mapping for `quest_objective` (MoP 5.4.8+ / SkyFire / modern TC).
 * Columns: id, questId, type, index, objectId, amount, flags, description
 */

import { sqlLiteral } from '#/utils/sql-literal'

export type QuestObjectiveRow = {
  id: string
  type: string
  index: string
  objectId: string
  amount: string
  flags: string
  description: string
}

export const QUEST_OBJECTIVES_SELECT_SQL = 'SELECT `id`, `type`, `index`, `objectId`, `amount`, `flags`, `description` FROM `quest_objective` WHERE `questId` = ? ORDER BY `index` ASC, `id` ASC'

export function mapQuestObjectiveRow(row: Array<unknown>): QuestObjectiveRow {
  const cell = (v: unknown) => (v === null || v === undefined ? '' : String(v))
  return {
    id: cell(row[0]),
    type: cell(row[1]),
    index: cell(row[2]),
    objectId: cell(row[3]),
    amount: cell(row[4]),
    flags: cell(row[5]),
    description: cell(row[6])
  }
}

const sqlText = (raw: string): string => `'${String(raw ?? '').replaceAll('\'', '\'\'')}'`

export function questObjectivesFullSyncStatements(questId: number, rows: Array<QuestObjectiveRow>): Array<string> {
  const qid = Math.trunc(questId)
  const statements = [`DELETE FROM \`quest_objective\` WHERE \`questId\` = ${qid};`]
  if (rows.length > 0) {
    const tuples = rows.map((row) =>
      `(${sqlLiteral(row.id)}, ${qid}, ${sqlLiteral(row.type)}, ${sqlLiteral(row.index)}, ${sqlLiteral(row.objectId)}, ${sqlLiteral(row.amount)}, ${sqlLiteral(row.flags)}, ${sqlText(row.description)})`).join(', ')
    statements.push(`INSERT INTO \`quest_objective\` (\`id\`, \`questId\`, \`type\`, \`index\`, \`objectId\`, \`amount\`, \`flags\`, \`description\`) VALUES ${tuples};`)
  }
  return statements
}

export function invalidQuestObjectiveRows(rows: Array<QuestObjectiveRow>): Array<number> {
  const invalid: Array<number> = []
  rows.forEach((row, idx) => {
    const ints = [row.id, row.type, row.index, row.objectId, row.amount, row.flags]
    const ok = ints.every((raw) => {
      const value = String(raw).trim()
      if (value === '') return false
      const n = Number(value)
      return Number.isFinite(n) && Number.isInteger(n)
    })
    if (!ok || Number(row.id) <= 0) invalid.push(idx + 1)
  })
  return invalid
}
