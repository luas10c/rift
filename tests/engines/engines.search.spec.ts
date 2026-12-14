import { describe, expect, it } from 'vitest'

import {
  buildCreatureCountQuery,
  buildCreatureSearchQuery,
  buildGameObjectCountQuery,
  buildGameObjectSearchQuery,
  buildItemCountQuery,
  buildItemSearchQuery,
  buildQuestCountQuery,
  buildQuestSearchQuery,
  type EngineId
} from '#/engines'

const ENGINES: EngineId[] = ['azerothcore-335a', 'trinitycore-335a', 'skyfire-548']

describe('engine search queries', () => {
  for (const engine of ENGINES) {
    describe(`${engine}`, () => {
      it('builds item search + count with bound params and engine columns', () => {
        const filters = { search: 'sword', limit: 5, offset: 0 }
        const rows = buildItemSearchQuery(engine, filters)
        const count = buildItemCountQuery(engine, filters)

        expect(rows.sql).toContain('FROM `item_template` `i`')
        expect(rows.sql).toContain('`i`.`name` LIKE ?')
        expect(rows.sql).toContain('ORDER BY `i`.`entry` ASC')
        expect(rows.sql).toContain('LIMIT 5 OFFSET 0')
        expect(rows.values.length).toBeGreaterThan(0)
        expect(rows.values.every((v) => v === '%sword%')).toBe(true)

        expect(count.sql).toContain('SELECT COUNT(*) AS total FROM `item_template` `i`')
        expect(count.values.length).toBe(rows.values.length)
      })

      it('builds creature search + count', () => {
        const rows = buildCreatureSearchQuery(engine, { name: 'goblin', limit: 5 })
        const count = buildCreatureCountQuery(engine, { name: 'goblin' })

        expect(rows.sql).toContain('FROM `creature_template` `i`')
        expect(rows.sql).toContain('ORDER BY `i`.`entry`')
        expect(count.sql).toContain('SELECT COUNT(*) AS total FROM `creature_template` `i`')
      })

      it('does not search creatures by AIName', () => {
        const rows = buildCreatureSearchQuery(engine, { name: 'x' })
        const count = buildCreatureCountQuery(engine, {})
        expect(rows.sql).not.toContain('AIName` LIKE')
        expect(count.sql).not.toContain('AIName` LIKE')
      })

      it('builds gameobject search + count', () => {
        const rows = buildGameObjectSearchQuery(engine, { name: 'chest', limit: 5 })
        const count = buildGameObjectCountQuery(engine, { name: 'chest' })

        expect(rows.sql).toContain('FROM `gameobject_template` `i`')
        expect(count.sql).toContain('SELECT COUNT(*) AS total FROM `gameobject_template` `i`')
      })

      it('builds quest search + count', () => {
        const rows = buildQuestSearchQuery(engine, { title: 'test', limit: 5 })
        const count = buildQuestCountQuery(engine, { title: 'test' })

        expect(rows.sql).toContain('FROM `quest_template` `i`')
        expect(rows.sql).toContain('LIKE ?')
        expect(rows.values).toEqual(['%test%'])
        expect(count.sql).toContain('SELECT COUNT(*) AS total FROM `quest_template` `i`')
      })
    })
  }

  it('skyfire uses item_script_names join + faction_A + quest id columns', () => {
    const item = buildItemSearchQuery('skyfire-548', { script: 'x' })
    expect(item.sql).toContain('LEFT JOIN `item_script_names` `isn` ON `isn`.`Id` = `i`.`entry`')
    expect(item.sql).toContain('`isn`.`ScriptName`')

    const creature = buildCreatureSearchQuery('skyfire-548', {})
    expect(creature.sql).toContain('`faction_A` AS `faction`')

    const quest = buildQuestSearchQuery('skyfire-548', {})
    expect(quest.sql).toContain('`i`.`Id` AS `id`')
    expect(quest.sql).toContain('`i`.`Title`')
  })

  it('azerothcore uses inline ScriptName column + RewardNextQuest', () => {
    const item = buildItemSearchQuery('azerothcore-335a', {})
    expect(item.sql).toContain('`i`.`ScriptName` AS `ScriptName`')
    expect(item.sql).not.toContain('item_script_names')

    const quest = buildQuestSearchQuery('azerothcore-335a', {})
    expect(quest.sql).toContain('`i`.`LogTitle` AS `logtitle`')
    expect(quest.sql).toContain('`i`.`RewardNextQuest` AS `nextquestid`')
  })
})
