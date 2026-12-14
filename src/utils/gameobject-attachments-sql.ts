/**
 * SQL + mapping for GameObject quest attachments:
 *   gameobject_queststarter(id, quest)
 *   gameobject_questender(id, quest)
 */

import { getEngineSpec } from '#/engines/registry'

export type GOQuestAttachmentSide = 'starter' | 'ender'

export type GOQuestAttachmentRow = {
  quest: string
  title: string
}

function questListingCols(engine?: string): { id: string, title: string } {
  const listing = engine ? getEngineSpec(engine)?.tables.quest_template.listing : undefined
  return {
    id: listing?.id ?? 'ID',
    title: listing?.logTitle ?? 'LogTitle'
  }
}

export function goQuestExistsSql(engine?: string): string {
  const { id, title } = questListingCols(engine)
  return `SELECT \`${id}\`, \`${title}\` FROM \`quest_template\` WHERE \`${id}\` = ?`
}

function goAttachmentTable(side: GOQuestAttachmentSide, engine?: string): string {
  if (engine?.startsWith('cmangos-')) {
    return side === 'starter' ? 'gameobject_questrelation' : 'gameobject_involvedrelation'
  }
  return side === 'starter' ? 'gameobject_queststarter' : 'gameobject_questender'
}

export function goQuestAttachmentSelectSql(side: GOQuestAttachmentSide, engine?: string): string {
  const table = goAttachmentTable(side, engine)
  const { id, title } = questListingCols(engine)
  return `SELECT \`q\`.\`quest\`, \`qt\`.\`${title}\` FROM \`${table}\` \`q\` LEFT JOIN \`quest_template\` \`qt\` ON \`qt\`.\`${id}\` = \`q\`.\`quest\` WHERE \`q\`.\`id\` = ? ORDER BY \`q\`.\`quest\``
}

export function goQuestAttachmentFullSyncStatements(
  side: GOQuestAttachmentSide,
  gameobjectEntry: number,
  rows: Array<GOQuestAttachmentRow>,
  engine?: string
): Array<string> {
  const entry = Math.trunc(gameobjectEntry)
  const table = goAttachmentTable(side, engine)
  const questIds = Array.from(new Set(
    rows
      .map((row) => Math.trunc(Number(row.quest)))
      .filter((id) => Number.isFinite(id) && id > 0)
  ))
  const statements = [`DELETE FROM \`${table}\` WHERE \`id\` = ${entry};`]
  if (questIds.length > 0) {
    statements.push(`INSERT INTO \`${table}\` (\`id\`, \`quest\`) VALUES ${questIds.map((id) => `(${entry}, ${id})`).join(', ')};`)
  }
  return statements
}

export function goQuestAttachmentSignature(rows: Array<GOQuestAttachmentRow>): string {
  return rows
    .map((row) => String(row.quest).trim())
    .filter((id) => id !== '')
    .sort()
    .join(',')
}
