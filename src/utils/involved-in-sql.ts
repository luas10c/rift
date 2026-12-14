/**
 * Read-only queries for the Creature / GameObject "Involved in" tabs: quests
 * an entity starts, ends, or is an objective of.
 *
 * Uses `quest_template.listing` from the active engine spec so AzerothCore,
 * TrinityCore, and SkyFire column names all resolve without referencing
 * engine-specific columns like `RewardBonusMoney`.
 */

import { getEngineSpec } from '#/engines/registry'

export type InvolvedKind = 'starts' | 'ends' | 'objective'
export type InvolvedEntityKind = 'creature' | 'gameobject'

export type InvolvedSearchQuery = {
  sql: string
  values: Array<number>
}

export type InvolvedQuestRow = {
  id: string
  logtitle: string
  questlevel: string
  rewardmoney: string
}

function questColumns(engine = 'azerothcore-335a'): { select: string, id: string } {
  const listing = getEngineSpec(engine)?.tables.quest_template.listing
  const id = listing?.id ?? 'ID'
  const logTitle = listing?.logTitle ?? 'LogTitle'
  const level = listing?.questLevel ?? 'QuestLevel'
  const money = listing?.rewardMoney ?? 'RewardMoney'
  return {
    id,
    select: `qt.\`${id}\` AS \`id\`, qt.\`${logTitle}\` AS \`logtitle\`, qt.\`${level}\` AS \`questlevel\`, qt.\`${money}\` AS \`rewardmoney\``
  }
}

export function buildInvolvedInQuery(
  entity: InvolvedEntityKind,
  kind: InvolvedKind,
  entry: number,
  engine = 'azerothcore-335a'
): InvolvedSearchQuery {
  const idv = Math.trunc(entry)
  const { select, id } = questColumns(engine)
  const isCmangos = engine.startsWith('cmangos-')
  const isSkyFire = engine === 'skyfire-548'
  switch (kind) {
    case 'starts': {
      const table = isCmangos ? `${entity}_questrelation` : `${entity}_queststarter`
      return {
        sql: `SELECT ${select} FROM \`${table}\` ci INNER JOIN \`quest_template\` qt ON ci.\`quest\` = qt.\`${id}\` WHERE ci.\`id\` = ? ORDER BY qt.\`${id}\``,
        values: [idv]
      }
    }
    case 'ends': {
      const table = isCmangos ? `${entity}_involvedrelation` : `${entity}_questender`
      return {
        sql: `SELECT ${select} FROM \`${table}\` ci INNER JOIN \`quest_template\` qt ON ci.\`quest\` = qt.\`${id}\` WHERE ci.\`id\` = ? ORDER BY qt.\`${id}\``,
        values: [idv]
      }
    }
    case 'objective': {
      if (isSkyFire) {
        const objType = entity === 'gameobject' ? 2 : 0
        return {
          sql: `SELECT ${select} FROM \`quest_objective\` qo INNER JOIN \`quest_template\` qt ON qt.\`${id}\` = qo.\`questId\` WHERE qo.\`type\` = ${objType} AND qo.\`objectId\` = ? ORDER BY qt.\`${id}\``,
          values: [idv]
        }
      }
      // GameObjects are referenced by negative id in RequiredNpcOrGo1..4 / ReqCreatureOrGOId1..4.
      const targetId = entity === 'gameobject' ? -idv : idv
      const prefix = isCmangos ? 'ReqCreatureOrGOId' : 'RequiredNpcOrGo'
      return {
        sql: `SELECT ${select} FROM \`quest_template\` qt WHERE \`${prefix}1\` = ? OR \`${prefix}2\` = ? OR \`${prefix}3\` = ? OR \`${prefix}4\` = ? ORDER BY qt.\`${id}\``,
        values: [targetId, targetId, targetId, targetId]
      }
    }
  }
}

export function involvedInQuery(
  kind: InvolvedKind,
  entry: number,
  engine = 'azerothcore-335a'
): InvolvedSearchQuery {
  return buildInvolvedInQuery('creature', kind, entry, engine)
}

export function mapInvolvedQuestRow(row: Array<unknown>): InvolvedQuestRow {
  const cell = (value: unknown): string => (value === null || value === undefined ? '' : String(value))
  return {
    id: cell(row[0]),
    logtitle: cell(row[1]),
    questlevel: cell(row[2]),
    rewardmoney: cell(row[3])
  }
}
