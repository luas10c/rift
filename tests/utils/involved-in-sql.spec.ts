import { describe, expect, it } from 'vitest'

import { involvedInQuery, mapInvolvedQuestRow } from '#/utils/involved-in-sql'

describe('involvedInQuery', () => {
  it('starts: joins creature_queststarter with quest_template without RewardBonusMoney', () => {
    const query = involvedInQuery('starts', 299)
    expect(query.values).toEqual([299])
    expect(query.sql).toContain('`creature_queststarter` ci')
    expect(query.sql).toContain('ci.`quest` = qt.`ID`')
    expect(query.sql).not.toContain('RewardBonusMoney')
  })

  it('ends: joins creature_questender with quest_template', () => {
    const query = involvedInQuery('ends', 299)
    expect(query.values).toEqual([299])
    expect(query.sql).toContain('`creature_questender` ci')
  })

  it('objective: matches positive RequiredNpcOrGo entries', () => {
    const query = involvedInQuery('objective', 299)
    expect(query.values).toEqual([299, 299, 299, 299])
    expect(query.sql).toContain('`RequiredNpcOrGo1`')
  })

  it('uses skyfire listing aliases', () => {
    const query = involvedInQuery('starts', 299, 'skyfire-548')
    expect(query.sql).toContain('qt.`Id` AS `id`')
    expect(query.sql).toContain('qt.`Title` AS `logtitle`')
    expect(query.sql).toContain('qt.`Level` AS `questlevel`')
    expect(query.sql).toContain('qt.`RewardMoney` AS `rewardmoney`')
  })

  it('truncates the entry', () => {
    expect(involvedInQuery('starts', 10.9).values).toEqual([10])
  })
})

describe('mapInvolvedQuestRow', () => {
  it('maps numeric cells to strings', () => {
    expect(mapInvolvedQuestRow([7, 'Kobold Camp Cleanup', 2, 50])).toEqual({
      id: '7',
      logtitle: 'Kobold Camp Cleanup',
      questlevel: '2',
      rewardmoney: '50'
    })
  })
})
