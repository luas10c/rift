/**
 * SQL + mapping for quest dialogue and chain/addon tables:
 *   quest_request_items(ID, EmoteOnComplete, EmoteOnIncomplete, CompletionText, VerifiedBuild)
 *   quest_offer_reward(ID, Emote1..4, EmoteDelay1..4, RewardText, VerifiedBuild)
 *   quest_template_addon(ID, MaxLevel, AllowableClasses, SourceSpellID, PrevQuestID,
 *     NextQuestID, ExclusiveGroup, RewardMailTemplateID, RewardMailDelay, RequiredSkillID,
 *     RequiredSkillPoints, RequiredMinRepFaction, RequiredMaxRepFaction,
 *     RequiredMinRepValue, RequiredMaxRepValue, ProvidedItemCount, SpecialFlags)
 */

import { sqlLiteral } from '#/utils/sql-literal'

export type QuestRequestItemsRow = {
  exists: boolean
  emoteOnComplete: string
  emoteOnIncomplete: string
  /** TC 3.3.5a only (preservation). */
  emoteOnCompleteDelay?: string
  /** TC 3.3.5a only (preservation). */
  emoteOnIncompleteDelay?: string
  completionText: string
  verifiedBuild: string
}

export type QuestOfferRewardRow = {
  exists: boolean
  emote1: string
  emote2: string
  emote3: string
  emote4: string
  emoteDelay1: string
  emoteDelay2: string
  emoteDelay3: string
  emoteDelay4: string
  rewardText: string
  verifiedBuild: string
}

export type QuestTemplateAddonRow = {
  exists: boolean
  maxLevel: string
  allowableClasses: string
  sourceSpellId: string
  prevQuestId: string
  nextQuestId: string
  exclusiveGroup: string
  breadcrumbForQuestId: string
  rewardMailTemplateId: string
  rewardMailDelay: string
  requiredSkillId: string
  requiredSkillPoints: string
  requiredMinRepFaction: string
  requiredMaxRepFaction: string
  requiredMinRepValue: string
  requiredMaxRepValue: string
  providedItemCount: string
  specialFlags: string
}

export const EMPTY_REQUEST_ITEMS_ROW: QuestRequestItemsRow = {
  exists: false,
  emoteOnComplete: '0',
  emoteOnIncomplete: '0',
  emoteOnCompleteDelay: '0',
  emoteOnIncompleteDelay: '0',
  completionText: '',
  verifiedBuild: '0'
}

export const EMPTY_OFFER_REWARD_ROW: QuestOfferRewardRow = {
  exists: false,
  emote1: '0',
  emote2: '0',
  emote3: '0',
  emote4: '0',
  emoteDelay1: '0',
  emoteDelay2: '0',
  emoteDelay3: '0',
  emoteDelay4: '0',
  rewardText: '',
  verifiedBuild: '0'
}

export const EMPTY_QUEST_TEMPLATE_ADDON_ROW: QuestTemplateAddonRow = {
  exists: false,
  maxLevel: '0',
  allowableClasses: '0',
  sourceSpellId: '0',
  prevQuestId: '0',
  nextQuestId: '0',
  exclusiveGroup: '0',
  breadcrumbForQuestId: '0',
  rewardMailTemplateId: '0',
  rewardMailDelay: '0',
  requiredSkillId: '0',
  requiredSkillPoints: '0',
  requiredMinRepFaction: '0',
  requiredMaxRepFaction: '0',
  requiredMinRepValue: '0',
  requiredMaxRepValue: '0',
  providedItemCount: '0',
  specialFlags: '0'
}

export function questRequestItemsSelectSql(engine = 'azerothcore-335a'): string {
  if (engine === 'trinitycore-335a') {
    return 'SELECT `EmoteOnComplete`, `EmoteOnIncomplete`, `EmoteOnCompleteDelay`, `EmoteOnIncompleteDelay`, `CompletionText`, `VerifiedBuild` FROM `quest_request_items` WHERE `ID` = ?'
  }
  return 'SELECT `EmoteOnComplete`, `EmoteOnIncomplete`, `CompletionText`, `VerifiedBuild` FROM `quest_request_items` WHERE `ID` = ?'
}

export const QUEST_REQUEST_ITEMS_SELECT_SQL = questRequestItemsSelectSql('azerothcore-335a')

export const QUEST_OFFER_REWARD_SELECT_SQL = 'SELECT `Emote1`, `Emote2`, `Emote3`, `Emote4`, `EmoteDelay1`, `EmoteDelay2`, `EmoteDelay3`, `EmoteDelay4`, `RewardText`, `VerifiedBuild` FROM `quest_offer_reward` WHERE `ID` = ?'

export const QUEST_TEMPLATE_ADDON_SELECT_SQL = 'SELECT `MaxLevel`, `AllowableClasses`, `SourceSpellID`, `PrevQuestID`, `NextQuestID`, `ExclusiveGroup`, `BreadcrumbForQuestId`, `RewardMailTemplateID`, `RewardMailDelay`, `RequiredSkillID`, `RequiredSkillPoints`, `RequiredMinRepFaction`, `RequiredMaxRepFaction`, `RequiredMinRepValue`, `RequiredMaxRepValue`, `ProvidedItemCount`, `SpecialFlags` FROM `quest_template_addon` WHERE `ID` = ?'

const cell = (value: unknown): string => (value === null || value === undefined ? '' : String(value))
const sqlText = (raw: string): string => `'${String(raw ?? '').replaceAll('\'', '\'\'')}'`

export function mapQuestRequestItemsRow(row: Array<unknown>, engine = 'azerothcore-335a'): QuestRequestItemsRow {
  if (engine === 'trinitycore-335a') {
    return {
      exists: true,
      emoteOnComplete: cell(row[0]) || '0',
      emoteOnIncomplete: cell(row[1]) || '0',
      emoteOnCompleteDelay: cell(row[2]) || '0',
      emoteOnIncompleteDelay: cell(row[3]) || '0',
      completionText: cell(row[4]),
      verifiedBuild: cell(row[5]) || '0'
    }
  }
  return {
    exists: true,
    emoteOnComplete: cell(row[0]) || '0',
    emoteOnIncomplete: cell(row[1]) || '0',
    emoteOnCompleteDelay: '0',
    emoteOnIncompleteDelay: '0',
    completionText: cell(row[2]),
    verifiedBuild: cell(row[3]) || '0'
  }
}

export function mapQuestOfferRewardRow(row: Array<unknown>): QuestOfferRewardRow {
  return {
    exists: true,
    emote1: cell(row[0]) || '0',
    emote2: cell(row[1]) || '0',
    emote3: cell(row[2]) || '0',
    emote4: cell(row[3]) || '0',
    emoteDelay1: cell(row[4]) || '0',
    emoteDelay2: cell(row[5]) || '0',
    emoteDelay3: cell(row[6]) || '0',
    emoteDelay4: cell(row[7]) || '0',
    rewardText: cell(row[8]),
    verifiedBuild: cell(row[9]) || '0'
  }
}

export function mapQuestTemplateAddonRow(row: Array<unknown>): QuestTemplateAddonRow {
  return {
    exists: true,
    maxLevel: cell(row[0]) || '0',
    allowableClasses: cell(row[1]) || '0',
    sourceSpellId: cell(row[2]) || '0',
    prevQuestId: cell(row[3]) || '0',
    nextQuestId: cell(row[4]) || '0',
    exclusiveGroup: cell(row[5]) || '0',
    breadcrumbForQuestId: cell(row[6]) || '0',
    rewardMailTemplateId: cell(row[7]) || '0',
    rewardMailDelay: cell(row[8]) || '0',
    requiredSkillId: cell(row[9]) || '0',
    requiredSkillPoints: cell(row[10]) || '0',
    requiredMinRepFaction: cell(row[11]) || '0',
    requiredMaxRepFaction: cell(row[12]) || '0',
    requiredMinRepValue: cell(row[13]) || '0',
    requiredMaxRepValue: cell(row[14]) || '0',
    providedItemCount: cell(row[15]) || '0',
    specialFlags: cell(row[16]) || '0'
  }
}

export function rowsDiffer<T extends Record<string, string | boolean>>(a: T, b: T): boolean {
  return (Object.keys(a) as Array<keyof T>).some((key) => a[key] !== b[key])
}

export function buildQuestDialogueAddonStatements(
  questId: number,
  options: {
    requestItems?: { current: QuestRequestItemsRow, baseline: QuestRequestItemsRow }
    offerReward?: { current: QuestOfferRewardRow, baseline: QuestOfferRewardRow }
    addon?: { current: QuestTemplateAddonRow, baseline: QuestTemplateAddonRow }
  },
  engine = 'azerothcore-335a'
): Array<string> {
  const id = Math.trunc(questId)
  const statements: Array<string> = []

  if (options.requestItems && rowsDiffer(options.requestItems.current, options.requestItems.baseline)) {
    const row = options.requestItems.current
    statements.push(`DELETE FROM \`quest_request_items\` WHERE \`ID\` = ${id};`)
    if (row.exists) {
      if (engine === 'trinitycore-335a') {
        statements.push(
          `INSERT INTO \`quest_request_items\` (\`ID\`, \`EmoteOnComplete\`, \`EmoteOnIncomplete\`, \`EmoteOnCompleteDelay\`, \`EmoteOnIncompleteDelay\`, \`CompletionText\`, \`VerifiedBuild\`) `
          + `VALUES (${id}, ${sqlLiteral(row.emoteOnComplete)}, ${sqlLiteral(row.emoteOnIncomplete)}, ${sqlLiteral(row.emoteOnCompleteDelay ?? '0')}, ${sqlLiteral(row.emoteOnIncompleteDelay ?? '0')}, ${sqlText(row.completionText)}, ${sqlLiteral(row.verifiedBuild)});`
        )
      } else {
        statements.push(
          `INSERT INTO \`quest_request_items\` (\`ID\`, \`EmoteOnComplete\`, \`EmoteOnIncomplete\`, \`CompletionText\`, \`VerifiedBuild\`) `
          + `VALUES (${id}, ${sqlLiteral(row.emoteOnComplete)}, ${sqlLiteral(row.emoteOnIncomplete)}, ${sqlText(row.completionText)}, ${sqlLiteral(row.verifiedBuild)});`
        )
      }
    }
  }

  if (options.offerReward && rowsDiffer(options.offerReward.current, options.offerReward.baseline)) {
    const row = options.offerReward.current
    statements.push(`DELETE FROM \`quest_offer_reward\` WHERE \`ID\` = ${id};`)
    if (row.exists) {
      statements.push(
        `INSERT INTO \`quest_offer_reward\` (\`ID\`, \`Emote1\`, \`Emote2\`, \`Emote3\`, \`Emote4\`, \`EmoteDelay1\`, \`EmoteDelay2\`, \`EmoteDelay3\`, \`EmoteDelay4\`, \`RewardText\`, \`VerifiedBuild\`) `
        + `VALUES (${id}, ${sqlLiteral(row.emote1)}, ${sqlLiteral(row.emote2)}, ${sqlLiteral(row.emote3)}, ${sqlLiteral(row.emote4)}, ${sqlLiteral(row.emoteDelay1)}, ${sqlLiteral(row.emoteDelay2)}, ${sqlLiteral(row.emoteDelay3)}, ${sqlLiteral(row.emoteDelay4)}, ${sqlText(row.rewardText)}, ${sqlLiteral(row.verifiedBuild)});`
      )
    }
  }

  if (options.addon && rowsDiffer(options.addon.current, options.addon.baseline)) {
    const row = options.addon.current
    statements.push(`DELETE FROM \`quest_template_addon\` WHERE \`ID\` = ${id};`)
    if (row.exists) {
      statements.push(
        `INSERT INTO \`quest_template_addon\` (\`ID\`, \`MaxLevel\`, \`AllowableClasses\`, \`SourceSpellID\`, \`PrevQuestID\`, \`NextQuestID\`, \`ExclusiveGroup\`, \`BreadcrumbForQuestId\`, \`RewardMailTemplateID\`, \`RewardMailDelay\`, \`RequiredSkillID\`, \`RequiredSkillPoints\`, \`RequiredMinRepFaction\`, \`RequiredMaxRepFaction\`, \`RequiredMinRepValue\`, \`RequiredMaxRepValue\`, \`ProvidedItemCount\`, \`SpecialFlags\`) `
        + `VALUES (${id}, ${sqlLiteral(row.maxLevel)}, ${sqlLiteral(row.allowableClasses)}, ${sqlLiteral(row.sourceSpellId)}, ${sqlLiteral(row.prevQuestId)}, ${sqlLiteral(row.nextQuestId)}, ${sqlLiteral(row.exclusiveGroup)}, ${sqlLiteral(row.breadcrumbForQuestId ?? '0')}, ${sqlLiteral(row.rewardMailTemplateId)}, ${sqlLiteral(row.rewardMailDelay)}, ${sqlLiteral(row.requiredSkillId)}, ${sqlLiteral(row.requiredSkillPoints)}, ${sqlLiteral(row.requiredMinRepFaction)}, ${sqlLiteral(row.requiredMaxRepFaction)}, ${sqlLiteral(row.requiredMinRepValue)}, ${sqlLiteral(row.requiredMaxRepValue)}, ${sqlLiteral(row.providedItemCount)}, ${sqlLiteral(row.specialFlags)});`
      )
    }
  }

  return statements
}
