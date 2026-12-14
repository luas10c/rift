import { describe, expect, it } from 'vitest'

import {
  emptyLootRow,
  invalidLootRows,
  lootFullSyncStatements,
  lootSelectSql,
  mapLootRow
} from '#/utils/item-loot-sql'

describe('lootSelectSql', () => {
  it.each([
    'item_loot_template',
    'disenchant_loot_template',
    'prospecting_loot_template',
    'milling_loot_template',
    'reference_loot_template'
  ] as const)('selects from %s keyed by Entry', (table) => {
    const sql = lootSelectSql(table)
    expect(sql).toContain(`FROM \`${table}\``)
    expect(sql).toContain('WHERE `Entry` = ?')
  })
})

describe('mapLootRow', () => {
  it('stringifies numeric JSON cells and keeps strings', () => {
    expect(mapLootRow([4856, 0, 50, 0, 1, 1, 1, 1, 'Mahogany'])).toEqual({
      Item: '4856',
      Reference: '0',
      Chance: '50',
      QuestRequired: '0',
      LootMode: '1',
      GroupId: '1',
      MinCount: '1',
      MaxCount: '1',
      Comment: 'Mahogany'
    })
  })

  it('maps null/undefined cells to empty strings', () => {
    expect(mapLootRow([null, undefined, 0, 0, 1, 1, 1, 1]).Item).toBe('')
    expect(mapLootRow([null, undefined, 0, 0, 1, 1, 1, 1]).Comment).toBe('')
  })
})

describe('lootFullSyncStatements', () => {
  it('builds a delete plus a multi-row insert with quoted comment', () => {
    expect(lootFullSyncStatements(17182, [
      { Item: '4856', Reference: '0', Chance: '50', QuestRequired: '0', LootMode: '1', GroupId: '1', MinCount: '1', MaxCount: '1', Comment: 'O\'Reilly' },
      { Item: '0', Reference: '120', Chance: '100', QuestRequired: '1', LootMode: '1', GroupId: '2', MinCount: '1', MaxCount: '2', Comment: '' }
    ], 'item_loot_template')).toEqual([
      'DELETE FROM `item_loot_template` WHERE `Entry` = 17182;',
      'INSERT INTO `item_loot_template` (`Entry`, `Item`, `Reference`, `Chance`, `QuestRequired`, `LootMode`, `GroupId`, `MinCount`, `MaxCount`, `Comment`) VALUES (17182, 4856, 0, 50, 0, 1, 1, 1, 1, \'O\'\'Reilly\'), (17182, 0, 120, 100, 1, 1, 2, 1, 2, \'\');'
    ])
  })

  it('emits only the delete when there are no rows', () => {
    expect(lootFullSyncStatements(17182, [], 'milling_loot_template')).toEqual(['DELETE FROM `milling_loot_template` WHERE `Entry` = 17182;'])
  })

  it('targets disenchant_loot_template with the given entry', () => {
    const [first] = lootFullSyncStatements(9001, [], 'disenchant_loot_template')
    expect(first).toBe('DELETE FROM `disenchant_loot_template` WHERE `Entry` = 9001;')
  })
})

describe('invalidLootRows', () => {
  it('accepts a valid item row and a valid reference row', () => {
    expect(invalidLootRows([
      { Item: '4856', Reference: '0', Chance: '50', QuestRequired: '0', LootMode: '1', GroupId: '1', MinCount: '1', MaxCount: '2', Comment: '' },
      { Item: '0', Reference: '120', Chance: '12.5', QuestRequired: '1', LootMode: '1', GroupId: '2', MinCount: '1', MaxCount: '1', Comment: '' }
    ])).toEqual([])
  })

  it('flags rows where both Item and Reference are zero or both non-zero', () => {
    expect(invalidLootRows([
      { Item: '0', Reference: '0', Chance: '50', QuestRequired: '0', LootMode: '1', GroupId: '1', MinCount: '1', MaxCount: '1', Comment: '' },
      { Item: '4856', Reference: '120', Chance: '50', QuestRequired: '0', LootMode: '1', GroupId: '1', MinCount: '1', MaxCount: '1', Comment: '' }
    ])).toEqual([1, 2])
  })

  it('flags non-numeric chance and constraint violations', () => {
    expect(invalidLootRows([
      { Item: '4856', Reference: '0', Chance: 'abc', QuestRequired: '0', LootMode: '1', GroupId: '1', MinCount: '1', MaxCount: '1', Comment: '' },
      { Item: '4856', Reference: '0', Chance: '50', QuestRequired: '2', LootMode: '1', GroupId: '1', MinCount: '1', MaxCount: '1', Comment: '' },
      { Item: '4856', Reference: '0', Chance: '50', QuestRequired: '0', LootMode: '1', GroupId: '1', MinCount: '0', MaxCount: '1', Comment: '' },
      { Item: '4856', Reference: '0', Chance: '50', QuestRequired: '0', LootMode: '1', GroupId: '1', MinCount: '3', MaxCount: '1', Comment: '' }
    ])).toEqual([1, 2, 3, 4])
  })
})

describe('emptyLootRow', () => {
  it('provides safe defaults', () => {
    expect(emptyLootRow()).toEqual({
      Item: '',
      Reference: '0',
      Chance: '100',
      QuestRequired: '0',
      LootMode: '1',
      GroupId: '1',
      MinCount: '1',
      MaxCount: '1',
      Comment: ''
    })
  })
})
