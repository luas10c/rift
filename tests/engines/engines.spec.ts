import { describe, expect, it } from 'vitest'

import {
  buildItemByEntryQuery,
  buildItemSearchQuery,
  DEFAULT_ENGINE,
  ENGINES,
  isTemplateFieldVisible,
  itemScriptNameExpression,
  itemScriptNameJoin,
  itemSelectColumns,
  normalizeEngine
} from '#/engines'

describe('engines', () => {
  it('exposes the six supported engines', () => {
    expect(ENGINES.map((engine) => engine.value)).toEqual([
      'azerothcore-335a',
      'trinitycore-335a',
      'skyfire-548',
      'cmangos-wotlk',
      'cmangos-tbc',
      'cmangos-classic'
    ])
  })

  it('normalizes unknown engines to the default', () => {
    expect(normalizeEngine('azerothcore-335a')).toBe('azerothcore-335a')
    expect(normalizeEngine('trinitycore-335a')).toBe('trinitycore-335a')
    expect(normalizeEngine('skyfire-548')).toBe('skyfire-548')
    expect(normalizeEngine(undefined)).toBe(DEFAULT_ENGINE)
    expect(normalizeEngine(null)).toBe(DEFAULT_ENGINE)
    expect(normalizeEngine('skyfire')).toBe(DEFAULT_ENGINE)
    expect(normalizeEngine(42)).toBe(DEFAULT_ENGINE)
  })

  it('uses item_template.ScriptName column for AzerothCore and TrinityCore 3.3.5a', () => {
    expect(itemScriptNameExpression('azerothcore-335a')).toBe('`i`.`ScriptName`')
    expect(itemScriptNameJoin('azerothcore-335a')).toBe('')

    expect(itemScriptNameExpression('trinitycore-335a')).toBe('`i`.`ScriptName`')
    expect(itemScriptNameJoin('trinitycore-335a')).toBe('')
  })

  it('uses item_script_names join for SkyFire', () => {
    expect(itemScriptNameExpression('skyfire-548')).toBe('`isn`.`ScriptName`')
    expect(itemScriptNameJoin('skyfire-548')).toBe(' LEFT JOIN `item_script_names` `isn` ON `isn`.`Id` = `i`.`entry`')
  })

  it('selects shared columns and aliases ScriptName on every engine', () => {
    for (const engine of ['azerothcore-335a', 'trinitycore-335a', 'skyfire-548'] as const) {
      const cols = itemSelectColumns(engine)
      expect(cols).toContain('i.`entry`')
      expect(cols).toContain('i.`Quality`')
      expect(cols).toContain('i.`InventoryType`')
      expect(cols).toContain('i.`ItemLevel`')
      expect(cols).toContain('AS `ScriptName`')
    }
  })

  it('builds a search query with shared filters', () => {
    const { sql, values } = buildItemSearchQuery('azerothcore-335a', {
      search: 'sword',
      classId: '2',
      quality: '4',
      inventoryType: '13',
      itemLevelMin: 120,
      itemLevelMax: 300,
      requiredLevelMax: 80,
      orderBy: 'ItemLevel',
      direction: 'desc',
      limit: 25,
      offset: 50
    })

    expect(sql).toContain('FROM `item_template` `i`')
    expect(sql).not.toContain('LEFT JOIN `item_script_names`')
    expect(sql).toContain('`i`.`name` LIKE ? OR `i`.`ScriptName` LIKE ?')
    expect(sql).toContain('`i`.`class` = ?')
    expect(sql).toContain('`i`.`Quality` = ?')
    expect(sql).toContain('`i`.`InventoryType` = ?')
    expect(sql).toContain('`i`.`ItemLevel` >= ?')
    expect(sql).toContain('`i`.`ItemLevel` <= ?')
    expect(sql).toContain('`i`.`RequiredLevel` <= ?')
    expect(sql).toContain('ORDER BY `i`.`ItemLevel` DESC')
    expect(sql).toContain('LIMIT 25 OFFSET 50')
    expect(values).toEqual(['%sword%', '%sword%', '%sword%', '%sword%', '2', '4', '13', 80, 120, 300])
  })

  it('builds a TrinityCore search without the join and with direct ScriptName predicates', () => {
    const { sql, values } = buildItemSearchQuery('trinitycore-335a', {
      search: 'blade',
      scriptOnly: true
    })

    expect(sql).not.toContain('LEFT JOIN `item_script_names`')
    expect(sql).toContain('`i`.`ScriptName` LIKE ?')
    expect(sql).toContain('`i`.`ScriptName` <> \'\'')
    expect(values).toEqual(['%blade%', '%blade%', '%blade%', '%blade%'])
  })

  it('builds a SkyFire search with the join and SkyFire scriptOnly predicate', () => {
    const { sql } = buildItemSearchQuery('skyfire-548', { scriptOnly: true })

    expect(sql).toContain('LEFT JOIN `item_script_names`')
    expect(sql).toContain('`isn`.`ScriptName` IS NOT NULL AND `isn`.`ScriptName` <> \'\'')
  })

  it('clamps limit and offset to safe ranges', () => {
    const { sql } = buildItemSearchQuery('azerothcore-335a', { limit: 99999, offset: -10 })
    expect(sql).toContain('LIMIT 500 OFFSET 0')

    const defaults = buildItemSearchQuery('azerothcore-335a')
    expect(defaults.sql).toContain('LIMIT 50 OFFSET 0')
  })

  it('builds an item lookup by entry per engine', () => {
    const ac = buildItemByEntryQuery('azerothcore-335a', 12345)
    expect(ac.sql).not.toContain('item_script_names')
    expect(ac.sql).toContain('WHERE `i`.`entry` = ?')
    expect(ac.values).toEqual([12345])

    const tc = buildItemByEntryQuery('trinitycore-335a', 12345)
    expect(tc.sql).not.toContain('item_script_names')
    expect(tc.values).toEqual([12345])

    const sf = buildItemByEntryQuery('skyfire-548', 12345)
    expect(sf.sql).toContain('LEFT JOIN `item_script_names`')
    expect(sf.sql).toContain('WHERE `i`.`entry` = ?')
    expect(sf.values).toEqual([12345])
  })

  it('determines template field visibility per engine while preserving auxiliary-table fields', () => {
    // AzerothCore excludes StatsCount on items and legacy inline fields on creatures
    expect(isTemplateFieldVisible('azerothcore-335a', 'item_template', 'statscount')).toBe(false)
    expect(isTemplateFieldVisible('trinitycore-335a', 'item_template', 'statscount')).toBe(true)
    expect(isTemplateFieldVisible('azerothcore-335a', 'creature_template', 'modelid1')).toBe(false)
    expect(isTemplateFieldVisible('azerothcore-335a', 'creature_template', 'resistance1')).toBe(false)
    expect(isTemplateFieldVisible('skyfire-548', 'creature_template', 'modelid1')).toBe(true)

    // SkyFire keeps `faction` (mapped to faction_A/faction_H) and itemAddonTable fields
    expect(isTemplateFieldVisible('skyfire-548', 'creature_template', 'faction')).toBe(true)
    expect(isTemplateFieldVisible('skyfire-548', 'item_template', 'minmoneyloot')).toBe(true)
    expect(isTemplateFieldVisible('skyfire-548', 'item_template', 'foodtype')).toBe(true)
    expect(isTemplateFieldVisible('skyfire-548', 'item_template', 'armor')).toBe(false)
    expect(isTemplateFieldVisible('skyfire-548', 'item_template', 'dmg_min1')).toBe(false)

    for (const key of [
      'flags3',
      'statscalingfactor',
      'currencysubstitutionid',
      'currencysubstitutioncount',
      'unk430_1',
      'unk430_2',
      'stat_unk1_1',
      'stat_unk2_1'
    ]) {
      expect(isTemplateFieldVisible('skyfire-548', 'item_template', key)).toBe(true)
      expect(isTemplateFieldVisible('azerothcore-335a', 'item_template', key)).toBe(false)
      expect(isTemplateFieldVisible('trinitycore-335a', 'item_template', key)).toBe(false)
    }
  })
})
