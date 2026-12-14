/**
 * SQL for the Quest Starters / Quest Enders tabs. Three relations feed
 * quest-starter rows:
 *   creature_queststarter(id, quest) — creature offers/starts the quest
 *   gameobject_queststarter(id, quest) — gameobject offers/starts the quest
 *   item_template.startquest — right-clicking the item starts the quest
 *
 * And two relations feed quest-ender rows:
 *   creature_questender(id, quest) — creature turns in the quest
 *   gameobject_questender(id, quest) — gameobject turns in the quest
 *
 * Attachments are synced in one transaction (DELETE + INSERT per relation),
 * mirroring the save strategy of the other live tabs.
 */

export type AttachmentKind = 'creature' | 'gameobject' | 'item'

export type AttachmentRow = {
  kind: AttachmentKind
  entry: string
  name: string
}

export const STARTER_KINDS: ReadonlyArray<AttachmentKind> = ['creature', 'gameobject', 'item']
export const ENDER_KINDS: ReadonlyArray<AttachmentKind> = ['creature', 'gameobject']

function attachmentTable(kind: 'creature' | 'gameobject', side: 'starters' | 'enders', engine?: string): string {
  if (engine?.startsWith('cmangos-')) {
    return side === 'starters' ? `${kind}_questrelation` : `${kind}_involvedrelation`
  }
  return side === 'starters' ? `${kind}_queststarter` : `${kind}_questender`
}

/** SELECT queries (with join for the name) for one kind + quest id. */
export function attachmentSelectSql(
  kind: AttachmentKind,
  side: 'starters' | 'enders',
  engine?: string | boolean
): string {
  const resolvedEngine = typeof engine === 'string' ? engine : undefined
  if (side === 'starters') {
    if (kind === 'creature') {
      const table = attachmentTable('creature', 'starters', resolvedEngine)
      return `SELECT t.\`entry\`, t.\`name\` FROM \`${table}\` q INNER JOIN \`creature_template\` t ON t.\`entry\` = q.\`id\` WHERE q.\`quest\` = ? ORDER BY t.\`entry\``
    }
    if (kind === 'gameobject') {
      const table = attachmentTable('gameobject', 'starters', resolvedEngine)
      return `SELECT t.\`entry\`, t.\`name\` FROM \`${table}\` q INNER JOIN \`gameobject_template\` t ON t.\`entry\` = q.\`id\` WHERE q.\`quest\` = ? ORDER BY t.\`entry\``
    }
    return 'SELECT `entry`, `name` FROM `item_template` WHERE `startquest` = ? ORDER BY `entry`'
  }
  if (kind === 'creature') {
    const table = attachmentTable('creature', 'enders', resolvedEngine)
    return `SELECT t.\`entry\`, t.\`name\` FROM \`${table}\` q INNER JOIN \`creature_template\` t ON t.\`entry\` = q.\`id\` WHERE q.\`quest\` = ? ORDER BY t.\`entry\``
  }
  const table = attachmentTable('gameobject', 'enders', resolvedEngine)
  return `SELECT t.\`entry\`, t.\`name\` FROM \`${table}\` q INNER JOIN \`gameobject_template\` t ON t.\`entry\` = q.\`id\` WHERE q.\`quest\` = ? ORDER BY t.\`entry\``
}

/** Existence check for an entity entry, used to validate user-entered rows. */
export function attachmentExistsSql(kind: AttachmentKind): string {
  if (kind === 'creature') return 'SELECT `entry`, `name` FROM `creature_template` WHERE `entry` = ?'
  if (kind === 'gameobject') return 'SELECT `entry`, `name` FROM `gameobject_template` WHERE `entry` = ?'
  return 'SELECT `entry`, `name` FROM `item_template` WHERE `entry` = ?'
}

export function attachmentFullSyncStatements(
  side: 'starters' | 'enders',
  questId: number,
  rows: Array<AttachmentRow>,
  engine?: string
): Array<string> {
  const id = Math.trunc(questId)
  const creatures = rows.filter((r) => r.kind === 'creature').map((r) => Math.trunc(Number(r.entry))).filter((n) => Number.isFinite(n) && n > 0)
  const gameobjects = rows.filter((r) => r.kind === 'gameobject').map((r) => Math.trunc(Number(r.entry))).filter((n) => Number.isFinite(n) && n > 0)
  const items = rows.filter((r) => r.kind === 'item').map((r) => Math.trunc(Number(r.entry))).filter((n) => Number.isFinite(n) && n > 0)

  const statements: Array<string> = []
  const creatureTable = attachmentTable('creature', side, engine)
  const goTable = attachmentTable('gameobject', side, engine)

  if (side === 'starters') {
    statements.push(`DELETE FROM \`${creatureTable}\` WHERE \`quest\` = ${id};`)
    if (creatures.length > 0) {
      statements.push(`INSERT INTO \`${creatureTable}\` (\`id\`, \`quest\`) VALUES ${creatures.map((c) => `(${c}, ${id})`).join(', ')};`)
    }
    statements.push(`DELETE FROM \`${goTable}\` WHERE \`quest\` = ${id};`)
    if (gameobjects.length > 0) {
      statements.push(`INSERT INTO \`${goTable}\` (\`id\`, \`quest\`) VALUES ${gameobjects.map((g) => `(${g}, ${id})`).join(', ')};`)
    }
    // items start the quest via item_template.startquest — reset then re-link
    statements.push(`UPDATE \`item_template\` SET \`startquest\` = 0 WHERE \`startquest\` = ${id};`)
    for (const item of items) {
      statements.push(`UPDATE \`item_template\` SET \`startquest\` = ${id} WHERE \`entry\` = ${item};`)
    }
    return statements
  }

  statements.push(`DELETE FROM \`${creatureTable}\` WHERE \`quest\` = ${id};`)
  if (creatures.length > 0) {
    statements.push(`INSERT INTO \`${creatureTable}\` (\`id\`, \`quest\`) VALUES ${creatures.map((c) => `(${c}, ${id})`).join(', ')};`)
  }
  statements.push(`DELETE FROM \`${goTable}\` WHERE \`quest\` = ${id};`)
  if (gameobjects.length > 0) {
    statements.push(`INSERT INTO \`${goTable}\` (\`id\`, \`quest\`) VALUES ${gameobjects.map((g) => `(${g}, ${id})`).join(', ')};`)
  }
  return statements
}

export function attachmentChangedSignature(rows: Array<AttachmentRow>): string {
  return rows
    .map((row) => `${row.kind}:${String(row.entry).trim()}`)
    .sort()
    .join('|')
}
