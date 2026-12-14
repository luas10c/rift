/**
 * SQL + mapping for the quest locale tables (AC 3.3.5a / TC 3.3.5a / SF 5.4.8):
 *
 *   quest_template_locale  — Title, Details, Objectives, EndText, CompletedText,
 *                            ObjectiveText1..4, VerifiedBuild
 *   quest_request_items_locale — CompletionText
 *   quest_offer_reward_locale  — RewardText
 *
 * All three are keyed by (ID, locale). Saves use full REPLACE-style sync
 * (DELETE + INSERT for the selected locale row) in one transaction.
 */

import { getEngineSpec } from '#/engines/registry'
import { sqlLiteral } from '#/utils/sql-literal'
import { columnLocaleSuffix, isColumnLocalesEngine } from '#/utils/locale-mode'

function questLocaleProfile(engine?: string) {
  const spec = getEngineSpec(engine)?.tables.quest_template_locale
  return {
    table: spec?.table ?? 'quest_template_locale',
    titleColumn: spec?.titleColumn ?? 'Title',
    detailsColumn: spec?.detailsColumn ?? 'Details',
    objectivesColumn: spec?.objectivesColumn ?? 'Objectives',
    endTextColumn: spec?.endTextColumn ?? 'EndText',
    completedTextColumn: spec?.completedTextColumn ?? 'CompletedText',
    verifiedColumn: spec?.verifiedColumn !== undefined ? spec.verifiedColumn : 'VerifiedBuild'
  }
}

export const LOCALES = [
  'enUS',
  'ptBR',
  'deDE',
  'esES',
  'esMX',
  'esAR',
  'frFR',
  'itIT',
  'ruRU',
  'koKR',
  'zhCN',
  'zhTW'
] as const
export type QuestLocaleRow = {
  id: string
  locale: string
  title: string
  details: string
  objectives: string
  endtext: string
  completedtext: string
  objectivetext1: string
  objectivetext2: string
  objectivetext3: string
  objectivetext4: string
  verifiedbuild: string
  rewardtext: string
  completiontext: string
}

export const EMPTY_QUEST_LOCALE_ROW: QuestLocaleRow = {
  id: '',
  locale: 'enUS',
  title: '',
  details: '',
  objectives: '',
  endtext: '',
  completedtext: '',
  objectivetext1: '',
  objectivetext2: '',
  objectivetext3: '',
  objectivetext4: '',
  verifiedbuild: '0',
  rewardtext: '',
  completiontext: ''
}

export const LOCALE_READ_SQL = 'SELECT loc.`locale`, loc.`Title`, loc.`Details`, loc.`Objectives`, loc.`EndText`, loc.`CompletedText`, loc.`ObjectiveText1`, loc.`ObjectiveText2`, loc.`ObjectiveText3`, loc.`ObjectiveText4`, loc.`VerifiedBuild`, rir.`RewardText`, ric.`CompletionText` '
  + 'FROM `quest_template_locale` loc '
  + 'LEFT JOIN `quest_offer_reward_locale` rir ON rir.`ID` = loc.`ID` AND rir.`locale` = loc.`locale` '
  + 'LEFT JOIN `quest_request_items_locale` ric ON ric.`ID` = loc.`ID` AND ric.`locale` = loc.`locale` '
  + 'WHERE loc.`ID` = ? AND loc.`locale` = ?'

export const EXISTING_LOCALES_SQL = 'SELECT `locale` FROM `quest_template_locale` WHERE `ID` = ? ORDER BY `locale`'

export function mapQuestLocaleRow(id: number, row: Array<unknown>): QuestLocaleRow {
  const cell = (value: unknown): string => (value === null || value === undefined ? '' : String(value))
  return {
    id: String(id),
    locale: cell(row[0]),
    title: cell(row[1]),
    details: cell(row[2]),
    objectives: cell(row[3]),
    endtext: cell(row[4]),
    completedtext: cell(row[5]),
    objectivetext1: cell(row[6]),
    objectivetext2: cell(row[7]),
    objectivetext3: cell(row[8]),
    objectivetext4: cell(row[9]),
    verifiedbuild: cell(row[10]),
    rewardtext: cell(row[11]),
    completiontext: cell(row[12])
  }
}

const sqlText = (raw: string): string => {
  const value = String(raw ?? '').replaceAll('\'', '\'\'')
  return `'${value}'`
}

const LOCALE_TAG = /^[A-Za-z]{2,4}([_-][A-Za-z0-9]{2,4})?$/

export function questLocaleReadQuery(id: number, locale: string, engine?: string): { sql: string, values: Array<string | number | null> } {
  if (isColumnLocalesEngine(engine)) {
    const suffix = columnLocaleSuffix(locale)
    if (!suffix) {
      return {
        sql: 'SELECT ? AS `locale`, \'\' AS `Title`, \'\' AS `Details`, \'\' AS `Objectives`, \'\' AS `EndText`, \'\' AS `CompletedText`, \'\' AS `ObjectiveText1`, \'\' AS `ObjectiveText2`, \'\' AS `ObjectiveText3`, \'\' AS `ObjectiveText4`, 0 AS `VerifiedBuild`, \'\' AS `RewardText`, \'\' AS `CompletionText` WHERE 1 = 0',
        values: [locale]
      }
    }
    const pkCol = engine?.startsWith('cmangos-') ? 'entry' : 'Id'
    const hasObjectiveText = !(getEngineSpec(engine)?.features?.questObjectivesTable ?? false)
    const objExpr = hasObjectiveText
      ? `\`ObjectiveText1_${suffix}\`, \`ObjectiveText2_${suffix}\`, \`ObjectiveText3_${suffix}\`, \`ObjectiveText4_${suffix}\``
      : '\'\' AS `ObjectiveText1`, \'\' AS `ObjectiveText2`, \'\' AS `ObjectiveText3`, \'\' AS `ObjectiveText4`'
    // CMaNGOS Classic/TBC locales_quest has no CompletedText_loc* columns.
    const completedExpr = (engine === 'cmangos-classic' || engine === 'cmangos-tbc')
      ? '\'\' AS `CompletedText`'
      : `\`CompletedText_${suffix}\``
    return {
      sql: `SELECT ? AS \`locale\`, \`Title_${suffix}\`, \`Details_${suffix}\`, \`Objectives_${suffix}\`, \`EndText_${suffix}\`, ${completedExpr}, ${objExpr}, 0 AS \`VerifiedBuild\`, \`OfferRewardText_${suffix}\`, \`RequestItemsText_${suffix}\` FROM \`locales_quest\` WHERE \`${pkCol}\` = ?`,
      values: [locale, Math.trunc(id)]
    }
  }
  const p = questLocaleProfile(engine)
  const verifiedExpr = p.verifiedColumn ? `loc.\`${p.verifiedColumn}\`` : '0 AS `VerifiedBuild`'
  const sql = `SELECT loc.\`locale\`, loc.\`${p.titleColumn}\`, loc.\`${p.detailsColumn}\`, loc.\`${p.objectivesColumn}\`, loc.\`${p.endTextColumn}\`, loc.\`${p.completedTextColumn}\`, loc.\`ObjectiveText1\`, loc.\`ObjectiveText2\`, loc.\`ObjectiveText3\`, loc.\`ObjectiveText4\`, ${verifiedExpr}, rir.\`RewardText\`, ric.\`CompletionText\` `
    + `FROM \`${p.table}\` loc `
    + 'LEFT JOIN `quest_offer_reward_locale` rir ON rir.`ID` = loc.`ID` AND rir.`locale` = loc.`locale` '
    + 'LEFT JOIN `quest_request_items_locale` ric ON ric.`ID` = loc.`ID` AND ric.`locale` = loc.`locale` '
    + 'WHERE loc.`ID` = ? AND loc.`locale` = ?'
  return { sql, values: [Math.trunc(id), locale] }
}

export function localeFullSyncStatements(id: number, row: QuestLocaleRow, engine?: string): Array<string> {
  const questId = Math.trunc(id)
  const rawLocale = String(row.locale ?? '').trim()
  if (!LOCALE_TAG.test(rawLocale)) {
    throw new Error(`locale inválido: ${rawLocale}`)
  }
  if (isColumnLocalesEngine(engine)) {
    const suffix = columnLocaleSuffix(rawLocale)
    if (!suffix) return []
    const hasObjectiveText = !(getEngineSpec(engine)?.features?.questObjectivesTable ?? false)
    const cols: Array<readonly [string, string]> = [
      [`Title_${suffix}`, row.title],
      [`Details_${suffix}`, row.details],
      [`Objectives_${suffix}`, row.objectives],
      [`OfferRewardText_${suffix}`, row.rewardtext],
      [`RequestItemsText_${suffix}`, row.completiontext],
      [`EndText_${suffix}`, row.endtext]
    ]
    if (engine !== 'cmangos-classic' && engine !== 'cmangos-tbc') {
      cols.push([`CompletedText_${suffix}`, row.completedtext])
    }
    if (hasObjectiveText) {
      cols.push(
        [`ObjectiveText1_${suffix}`, row.objectivetext1],
        [`ObjectiveText2_${suffix}`, row.objectivetext2],
        [`ObjectiveText3_${suffix}`, row.objectivetext3],
        [`ObjectiveText4_${suffix}`, row.objectivetext4]
      )
    }
    const colNames = cols.map(([c]) => `\`${c}\``).join(', ')
    const colVals = cols.map(([, v]) => sqlText(v)).join(', ')
    const updates = cols.map(([c]) => `\`${c}\` = VALUES(\`${c}\`)`).join(', ')
    const pkCol = engine?.startsWith('cmangos-') ? 'entry' : 'Id'
    return [
      `INSERT INTO \`locales_quest\` (\`${pkCol}\`, ${colNames}) VALUES (${questId}, ${colVals}) ON DUPLICATE KEY UPDATE ${updates};`
    ]
  }
  const locale = rawLocale
  const p = questLocaleProfile(engine)
  const cols = [
    '`ID`',
    '`locale`',
    `\`${p.titleColumn}\``,
    `\`${p.detailsColumn}\``,
    `\`${p.objectivesColumn}\``,
    `\`${p.endTextColumn}\``,
    `\`${p.completedTextColumn}\``,
    '`ObjectiveText1`',
    '`ObjectiveText2`',
    '`ObjectiveText3`',
    '`ObjectiveText4`'
  ]
  const vals = [
    String(questId),
    sqlText(locale),
    sqlText(row.title),
    sqlText(row.details),
    sqlText(row.objectives),
    sqlText(row.endtext),
    sqlText(row.completedtext),
    sqlText(row.objectivetext1),
    sqlText(row.objectivetext2),
    sqlText(row.objectivetext3),
    sqlText(row.objectivetext4)
  ]
  if (p.verifiedColumn) {
    cols.push(`\`${p.verifiedColumn}\``)
    vals.push(sqlLiteral(row.verifiedbuild))
  }
  return [
    `DELETE FROM \`${p.table}\` WHERE \`ID\` = ${questId} AND \`locale\` = '${locale}';`,
    `INSERT INTO \`${p.table}\` (${cols.join(', ')}) VALUES (${vals.join(', ')});`,
    `DELETE FROM \`quest_request_items_locale\` WHERE \`ID\` = ${questId} AND \`locale\` = '${locale}';`,
    `INSERT INTO \`quest_request_items_locale\` (\`ID\`, \`locale\`, \`CompletionText\`) VALUES (${questId}, ${sqlText(locale)}, ${sqlText(row.completiontext)});`,
    `DELETE FROM \`quest_offer_reward_locale\` WHERE \`ID\` = ${questId} AND \`locale\` = '${locale}';`,
    `INSERT INTO \`quest_offer_reward_locale\` (\`ID\`, \`locale\`, \`RewardText\`) VALUES (${questId}, ${sqlText(locale)}, ${sqlText(row.rewardtext)});`
  ]
}

export function localeChanged(snapshot: QuestLocaleRow, current: QuestLocaleRow): boolean {
  return (Object.keys(snapshot) as Array<keyof QuestLocaleRow>).some((key) => snapshot[key] !== current[key])
}
