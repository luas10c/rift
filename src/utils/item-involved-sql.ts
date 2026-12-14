/**
 * Read-only queries for the item-template "Involved in" tab: quests this item
 * starts, is required for (objective), is dropped by (source), is given by
 * (provided), or is rewarded by.
 *
 * Layouts differ per engine:
 *  - azerothcore-335a / trinitycore-335a: quest_template carries
 *    `ID | LogTitle | QuestLevel | RewardMoney` (there is no RewardBonusMoney on AC 3.3.5a),
 *    `RequiredItemId1..6`, `ItemDrop1..4`, `StartItem`,
 *    `RewardChoiceItemID1..6`, `RewardItem1..4`.
 *  - skyfire-548: quest_template carries
 *    `Id | Title | Level | RewardMoney`,
 *    `RequiredSourceItemId1..4` (objective-equivalent), `SourceItemId`
 *    (provided-equivalent), `RewardChoiceItemId1..6`, `RewardItemId1..4`,
 *    plus the `quest_objective` table (type = 1 → item objectives).
 *    `ItemDrop` has no 5.4.8 equivalent — "Source for" is unsupported there.
 */

import { getEngineSpec } from '#/engines/registry'

export type ItemInvolvedKind = 'starts' | 'objective' | 'source' | 'provided' | 'reward'

export const ITEM_SUB_TABS: ReadonlyArray<{ value: ItemInvolvedKind, label: string }> = [
  { value: 'starts', label: 'Starts' },
  { value: 'objective', label: 'Objective of' },
  { value: 'source', label: 'Source for' },
  { value: 'provided', label: 'Provided for' },
  { value: 'reward', label: 'Reward from' }
]

export type ItemInvolvedQuery = { sql: string, values: Array<number> } | null

type QuestColumns = {
  select: string
  id: string
}

function questColumns(engine: string): QuestColumns {
  const spec = getEngineSpec(engine)
  const listing = spec?.tables.quest_template.listing
  const id = listing?.id ?? 'ID'
  const logTitle = listing?.logTitle ?? 'LogTitle'
  const level = listing?.questLevel ?? 'QuestLevel'
  const money = listing?.rewardMoney ?? 'RewardMoney'
  const hasBonusMoney = spec?.features?.questHasRewardBonusMoney ?? isSkyFire(engine)
  const bonusExpr = isCmangos(engine)
    ? 'qt.`RewMoneyMaxLevel`'
    : !hasBonusMoney
        ? '0'
        : isSkyFire(engine)
          ? 'qt.`RewardMoneyMaxLevel`'
          : 'qt.`RewardBonusMoney`'
  return {
    id,
    select: `qt.\`${id}\` AS \`id\`, qt.\`${logTitle}\` AS \`logtitle\`, qt.\`${level}\` AS \`questlevel\`, qt.\`${money}\` AS \`rewardmoney\`, ${bonusExpr} AS \`rewardbonusmoney\``
  }
}

function isSkyFire(engine: string): boolean {
  return engine.startsWith('skyfire')
}

function isCmangos(engine: string): boolean {
  return engine.startsWith('cmangos-')
}

export function involvedInQuery(kind: ItemInvolvedKind, entry: number, engine: string = 'azerothcore-335a'): ItemInvolvedQuery {
  const idv = Math.trunc(entry)
  const { select, id } = questColumns(engine)

  switch (kind) {
    case 'starts':
      return {
        sql: `SELECT ${select} FROM \`quest_template\` qt INNER JOIN \`item_template\` it ON it.\`startquest\` = qt.\`${id}\` WHERE it.\`entry\` = ? ORDER BY qt.\`${id}\``,
        values: [idv]
      }

    case 'objective':
      if (isSkyFire(engine)) {
        return {
          sql: `SELECT ${select} FROM \`quest_template\` qt WHERE qt.\`RequiredSourceItemId1\` = ? OR qt.\`RequiredSourceItemId2\` = ? OR qt.\`RequiredSourceItemId3\` = ? OR qt.\`RequiredSourceItemId4\` = ? UNION SELECT ${select} FROM \`quest_objective\` qo INNER JOIN \`quest_template\` qt ON qt.\`${id}\` = qo.\`questId\` WHERE qo.\`type\` = 1 AND qo.\`objectId\` = ? ORDER BY \`id\``,
          values: [idv, idv, idv, idv, idv]
        }
      }
      if (isCmangos(engine)) {
        return {
          sql: `SELECT ${select} FROM \`quest_template\` qt WHERE \`ReqItemId1\` = ? OR \`ReqItemId2\` = ? OR \`ReqItemId3\` = ? OR \`ReqItemId4\` = ? ORDER BY qt.\`${id}\``,
          values: [idv, idv, idv, idv]
        }
      }
      return {
        sql: `SELECT ${select} FROM \`quest_template\` qt WHERE \`RequiredItemId1\` = ? OR \`RequiredItemId2\` = ? OR \`RequiredItemId3\` = ? OR \`RequiredItemId4\` = ? OR \`RequiredItemId5\` = ? OR \`RequiredItemId6\` = ? ORDER BY qt.\`${id}\``,
        values: [idv, idv, idv, idv, idv, idv]
      }

    case 'source':
      // MoP (5.4.8) has no ItemDrop columns — there is no quest_template field
      // linking a quest to items it drops.
      if (isSkyFire(engine)) return null
      if (isCmangos(engine)) {
        return {
          sql: `SELECT ${select} FROM \`quest_template\` qt WHERE \`ReqSourceId1\` = ? OR \`ReqSourceId2\` = ? OR \`ReqSourceId3\` = ? OR \`ReqSourceId4\` = ? ORDER BY qt.\`${id}\``,
          values: [idv, idv, idv, idv]
        }
      }
      return {
        sql: `SELECT ${select} FROM \`quest_template\` qt WHERE \`ItemDrop1\` = ? OR \`ItemDrop2\` = ? OR \`ItemDrop3\` = ? OR \`ItemDrop4\` = ? ORDER BY qt.\`${id}\``,
        values: [idv, idv, idv, idv]
      }

    case 'provided':
      // SkyFire aliases SourceItemId ↔ startitem (quest-provided item on accept).
      if (isSkyFire(engine)) {
        return {
          sql: `SELECT ${select} FROM \`quest_template\` qt WHERE qt.\`SourceItemId\` = ? ORDER BY qt.\`${id}\``,
          values: [idv]
        }
      }
      if (isCmangos(engine)) {
        return {
          sql: `SELECT ${select} FROM \`quest_template\` qt WHERE \`SrcItemId\` = ? ORDER BY qt.\`${id}\``,
          values: [idv]
        }
      }
      return {
        sql: `SELECT ${select} FROM \`quest_template\` qt WHERE \`StartItem\` = ? ORDER BY qt.\`${id}\``,
        values: [idv]
      }

    case 'reward':
      if (isSkyFire(engine)) {
        return {
          sql: `SELECT ${select} FROM \`quest_template\` qt WHERE \`RewardChoiceItemId1\` = ? OR \`RewardChoiceItemId2\` = ? OR \`RewardChoiceItemId3\` = ? OR \`RewardChoiceItemId4\` = ? OR \`RewardChoiceItemId5\` = ? OR \`RewardChoiceItemId6\` = ? OR \`RewardItemId1\` = ? OR \`RewardItemId2\` = ? OR \`RewardItemId3\` = ? OR \`RewardItemId4\` = ? ORDER BY qt.\`${id}\``,
          values: [idv, idv, idv, idv, idv, idv, idv, idv, idv, idv]
        }
      }
      if (isCmangos(engine)) {
        return {
          sql: `SELECT ${select} FROM \`quest_template\` qt WHERE \`RewChoiceItemId1\` = ? OR \`RewChoiceItemId2\` = ? OR \`RewChoiceItemId3\` = ? OR \`RewChoiceItemId4\` = ? OR \`RewChoiceItemId5\` = ? OR \`RewChoiceItemId6\` = ? OR \`RewItemId1\` = ? OR \`RewItemId2\` = ? OR \`RewItemId3\` = ? OR \`RewItemId4\` = ? ORDER BY qt.\`${id}\``,
          values: [idv, idv, idv, idv, idv, idv, idv, idv, idv, idv]
        }
      }
      return {
        sql: `SELECT ${select} FROM \`quest_template\` qt WHERE \`RewardChoiceItemID1\` = ? OR \`RewardChoiceItemID2\` = ? OR \`RewardChoiceItemID3\` = ? OR \`RewardChoiceItemID4\` = ? OR \`RewardChoiceItemID5\` = ? OR \`RewardChoiceItemID6\` = ? OR \`RewardItem1\` = ? OR \`RewardItem2\` = ? OR \`RewardItem3\` = ? OR \`RewardItem4\` = ? ORDER BY qt.\`${id}\``,
        values: [idv, idv, idv, idv, idv, idv, idv, idv, idv, idv]
      }
  }
}

export type InvolvedQuestRow = {
  id: string
  logtitle: string
  questlevel: string
  rewardmoney: string
  rewardbonusmoney: string
}

export function mapInvolvedQuestRow(row: Array<unknown>): InvolvedQuestRow {
  const cell = (value: unknown): string => (value === null || value === undefined ? '' : String(value))
  return {
    id: cell(row[0]),
    logtitle: cell(row[1]),
    questlevel: cell(row[2]),
    rewardmoney: cell(row[3]),
    rewardbonusmoney: cell(row[4])
  }
}
