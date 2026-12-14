import { describe, expect, it } from 'vitest'

import {
  GO_SUB_TABS,
  goInvolvedInQuery,
  mapInvolvedQuestRow
} from '#/utils/gameobject-involved-sql'

describe('goInvolvedInQuery', () => {
  it('starts: joins gameobject_queststarter with quest_template', () => {
    const query = goInvolvedInQuery('starts', 32)!
    expect(query.values).toEqual([32])
    expect(query.sql).toContain('`gameobject_queststarter` ci')
    expect(query.sql).toContain('ci.`quest` = qt.`ID`')
  })

  it('ends: joins gameobject_questender with quest_template', () => {
    const query = goInvolvedInQuery('ends', 32)!
    expect(query.values).toEqual([32])
    expect(query.sql).toContain('`gameobject_questender` ci')
  })

  it('objective: matches negative RequiredNpcOrGo entries', () => {
    const query = goInvolvedInQuery('objective', 32)!
    expect(query.values).toEqual([-32, -32, -32, -32])
    expect(query.sql).toContain('`RequiredNpcOrGo1`')
  })

  it('behaves with skyfire listing aliases', () => {
    const query = goInvolvedInQuery('starts', 32, 'skyfire-548')!
    expect(query.sql).toContain('qt.`Id` AS `id`')
    expect(query.sql).toContain('qt.`Title` AS `logtitle`')
  })

  it('truncates the entry', () => {
    expect(goInvolvedInQuery('starts', 10.9)!.values).toEqual([10])
  })
})

describe('GO_SUB_TABS', () => {
  it('has starts / ends / objective', () => {
    expect(GO_SUB_TABS.map((t) => t.value)).toEqual(['starts', 'ends', 'objective'])
  })
})

describe('mapInvolvedQuestRow', () => {
  it('maps numeric cells to strings', () => {
    expect(mapInvolvedQuestRow([2, 'Sharptalon', 30, 0])).toEqual({
      id: '2',
      logtitle: 'Sharptalon',
      questlevel: '30',
      rewardmoney: '0'
    })
  })
})
