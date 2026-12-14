import { describe, expect, it } from 'vitest'

import {
  involvedInQuery,
  mapInvolvedQuestRow
} from '#/utils/item-involved-sql'

describe('involvedInQuery (azerothcore-335a / trinitycore-335a)', () => {
  it('starts: joins quest_template to item_template via startquest with a single value', () => {
    const query = involvedInQuery('starts', 17182)!
    expect(query.values).toEqual([17182])
    expect(query.sql).toContain('it.`startquest` = qt.`ID`')
    expect(query.sql).toContain('it.`entry` = ?')
  })

  it('objective: checks the six RequiredItemId columns', () => {
    const query = involvedInQuery('objective', 9001)!
    expect(query.values).toEqual([9001, 9001, 9001, 9001, 9001, 9001])
    expect(query.sql).toContain('RequiredItemId1')
    expect(query.sql).toContain('RequiredItemId6')
  })

  it('source: checks the four ItemDrop columns', () => {
    const query = involvedInQuery('source', 9001)!
    expect(query.values).toEqual([9001, 9001, 9001, 9001])
    expect(query.sql).toContain('ItemDrop1')
    expect(query.sql).toContain('ItemDrop4')
  })

  it('provided: filters quest_template by StartItem', () => {
    const query = involvedInQuery('provided', 4863)!
    expect(query.values).toEqual([4863])
    expect(query.sql).toContain('`StartItem` = ?')
  })

  it('reward: covers all six choice items and four reward items', () => {
    const query = involvedInQuery('reward', 4863)!
    expect(query.values).toEqual(Array(10).fill(4863))
    expect(query.sql).toContain('RewardChoiceItemID1')
    expect(query.sql).toContain('RewardChoiceItemID6')
    expect(query.sql).toContain('RewardItem1')
    expect(query.sql).toContain('RewardItem4')
    // defensive: never references unknown columns
    expect(query.sql).not.toContain('RewardItem5')
  })

  it('truncates fractional entries', () => {
    expect(involvedInQuery('provided', 10.9)!.values).toEqual([10])
  })

  it('selects RewardBonusMoney on TrinityCore but literals 0 on AzerothCore', () => {
    expect(involvedInQuery('objective', 9001, 'trinitycore-335a')!.sql)
      .toContain('qt.`RewardBonusMoney` AS `rewardbonusmoney`')
    expect(involvedInQuery('objective', 9001, 'azerothcore-335a')!.sql)
      .toContain('0 AS `rewardbonusmoney`')
  })
})

describe('involvedInQuery (skyfire-548)', () => {
  it('starts: same shape, Id column and Title/Level aliases', () => {
    const query = involvedInQuery('starts', 17182, 'skyfire-548')!
    expect(query.values).toEqual([17182])
    expect(query.sql).toContain('it.`startquest` = qt.`Id`')
    expect(query.sql).toContain('qt.`Title` AS `logtitle`')
    expect(query.sql).toContain('qt.`Level` AS `questlevel`')
    expect(query.sql).toContain('qt.`RewardMoney` AS `rewardmoney`')
  })

  it('objective: checks RequiredSourceItemId1-4 and the quest_objective table (type 1)', () => {
    const query = involvedInQuery('objective', 9001, 'skyfire-548')!
    expect(query.values).toEqual([9001, 9001, 9001, 9001, 9001])
    expect(query.sql).toContain('RequiredSourceItemId1')
    expect(query.sql).toContain('quest_objective')
    expect(query.sql).toContain('qo.`type` = 1')
  })

  it('source: unsupported on skyfire (no ItemDrop equivalent)', () => {
    expect(involvedInQuery('source', 9001, 'skyfire-548')).toBeNull()
  })

  it('provided: uses SourceItemId', () => {
    const query = involvedInQuery('provided', 4863, 'skyfire-548')!
    expect(query.values).toEqual([4863])
    expect(query.sql).toContain('`SourceItemId` = ?')
  })

  it('reward: covers all six choice items and four reward items', () => {
    const query = involvedInQuery('reward', 4863, 'skyfire-548')!
    expect(query.values).toEqual(Array(10).fill(4863))
    expect(query.sql).toContain('RewardChoiceItemId1')
    expect(query.sql).toContain('RewardChoiceItemId6')
    expect(query.sql).toContain('RewardItemId1')
    expect(query.sql).toContain('RewardItemId4')
  })
})

describe('mapInvolvedQuestRow', () => {
  it('maps numeric cells and keeps strings', () => {
    expect(mapInvolvedQuestRow([495, 'Mine Ore', 25, 150])).toEqual({
      id: '495',
      logtitle: 'Mine Ore',
      questlevel: '25',
      rewardmoney: '150',
      rewardbonusmoney: ''
    })
  })

  it('maps null cells to empty strings', () => {
    expect(mapInvolvedQuestRow([null, undefined, null, null])).toEqual({
      id: '',
      logtitle: '',
      questlevel: '',
      rewardmoney: '',
      rewardbonusmoney: ''
    })
  })
})
