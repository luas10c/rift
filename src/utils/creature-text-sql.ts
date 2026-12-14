/**
 * SQL + mapping for the creature-template Text tab, backed by the real
 * `creature_text` table (used by SmartAI / scripts for creature dialogue).
 */

import { sqlLiteral } from '#/utils/sql-literal'

export type CreatureTextRow = {
  CreatureID: string
  GroupID: string
  ID: string
  Text: string
  Type: string
  Language: string
  Probability: string
  Emote: string
  Duration: string
  Sound: string
  BroadcastTextId: string
  TextRange: string
  comment: string
}

function isLegacyTextEngine(engine: string): boolean {
  // SkyFire and the MaNGOS lineage (CMaNGOS) use the lowercase
  // entry/groupid/id/... layout without BroadcastTextId/TextRange.
  return engine === 'skyfire-548' || engine.startsWith('cmangos-')
}

export function textSelectSql(engine = 'azerothcore-335a'): string {
  if (isLegacyTextEngine(engine)) {
    return 'SELECT `entry` AS `CreatureID`, `groupid` AS `GroupID`, `id` AS `ID`, `text` AS `Text`, `type` AS `Type`, `language` AS `Language`, `probability` AS `Probability`, `emote` AS `Emote`, `duration` AS `Duration`, `sound` AS `Sound`, 0 AS `BroadcastTextId`, 0 AS `TextRange`, `comment` FROM `creature_text` WHERE `entry` = ? ORDER BY `groupid` ASC, `id` ASC'
  }
  return 'SELECT `CreatureID`, `GroupID`, `ID`, `Text`, `Type`, `Language`, `Probability`, `Emote`, `Duration`, `Sound`, `BroadcastTextId`, `TextRange`, `comment` FROM `creature_text` WHERE `CreatureID` = ? ORDER BY `GroupID` ASC, `ID` ASC'
}

export const TEXT_SELECT_SQL = textSelectSql('azerothcore-335a')

export function mapTextRow(row: Array<unknown>): CreatureTextRow {
  const cell = (value: unknown): string => (value === null || value === undefined ? '' : String(value))
  return {
    CreatureID: cell(row[0]),
    GroupID: cell(row[1]),
    ID: cell(row[2]),
    Text: cell(row[3]),
    Type: cell(row[4]),
    Language: cell(row[5]),
    Probability: cell(row[6]),
    Emote: cell(row[7]),
    Duration: cell(row[8]),
    Sound: cell(row[9]),
    BroadcastTextId: cell(row[10]),
    TextRange: cell(row[11]),
    comment: cell(row[12])
  }
}

export function textFullSyncStatements(
  entry: number,
  rows: Array<CreatureTextRow>,
  engine = 'azerothcore-335a'
): Array<string> {
  const id = Math.trunc(entry)
  if (isLegacyTextEngine(engine)) {
    const statements = [`DELETE FROM \`creature_text\` WHERE \`entry\` = ${id};`]
    if (rows.length > 0) {
      const tuples = rows.map((row) =>
        `(${id}, ${sqlLiteral(row.GroupID)}, ${sqlLiteral(row.ID)}, '${String(row.Text ?? '').split('\'').join('\'\'')}', ${sqlLiteral(row.Type)}, ${sqlLiteral(row.Language)}, ${sqlLiteral(row.Probability)}, ${sqlLiteral(row.Emote)}, ${sqlLiteral(row.Duration)}, ${sqlLiteral(row.Sound)}, '${String(row.comment ?? '').split('\'').join('\'\'')}')`).join(', ')
      statements.push(`INSERT INTO \`creature_text\` (\`entry\`, \`groupid\`, \`id\`, \`text\`, \`type\`, \`language\`, \`probability\`, \`emote\`, \`duration\`, \`sound\`, \`comment\`) VALUES ${tuples};`)
    }
    return statements
  }
  const statements = [`DELETE FROM \`creature_text\` WHERE \`CreatureID\` = ${id};`]
  if (rows.length > 0) {
    const tuples = rows.map((row) =>
      `(${id}, ${sqlLiteral(row.GroupID)}, ${sqlLiteral(row.ID)}, '${String(row.Text ?? '').split('\'').join('\'\'')}', ${sqlLiteral(row.Type)}, ${sqlLiteral(row.Language)}, ${sqlLiteral(row.Probability)}, ${sqlLiteral(row.Emote)}, ${sqlLiteral(row.Duration)}, ${sqlLiteral(row.Sound)}, ${sqlLiteral(row.BroadcastTextId)}, ${sqlLiteral(row.TextRange)}, '${String(row.comment ?? '').split('\'').join('\'\'')}')`).join(', ')
    statements.push(`INSERT INTO \`creature_text\` (\`CreatureID\`, \`GroupID\`, \`ID\`, \`Text\`, \`Type\`, \`Language\`, \`Probability\`, \`Emote\`, \`Duration\`, \`Sound\`, \`BroadcastTextId\`, \`TextRange\`, \`comment\`) VALUES ${tuples};`)
  }
  return statements
}

export function invalidTextRows(rows: Array<CreatureTextRow>): Array<number> {
  const invalid: Array<number> = []
  rows.forEach((row, index) => {
    const isInt = (raw: string, min: number, max: number): boolean => {
      const value = String(raw).trim()
      if (value === '') return false
      const asNumber = Number(value)
      return Number.isFinite(asNumber) && Number.isInteger(asNumber) && asNumber >= min && asNumber <= max
    }
    const chance = Number(String(row.Probability).trim())
    const ok = isInt(row.GroupID, 0, 255)
      && isInt(row.ID, 0, 255)
      && Number.isFinite(chance) && chance >= 0 && chance <= 100
      && isInt(row.Type, 0, 255)
      && isInt(row.Language, 0, 32767)
      && isInt(row.Emote, 0, 2147483647)
      && isInt(row.Duration, 0, 2147483647)
      && isInt(row.Sound, 0, 2147483647)
      && isInt(row.BroadcastTextId, 0, 2147483647)
      && isInt(row.TextRange, 0, 255)
    if (!ok) invalid.push(index + 1)
  })
  return invalid
}
