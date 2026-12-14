import { describe, expect, it } from 'vitest'

import {
  creatureLootFullSyncStatements,
  emptyLootRow,
  invalidLootRows,
  mapLootRow
} from '#/utils/creature-loot-sql'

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
    expect(mapLootRow([null, undefined, 0, 0, 1, 1, 1, 1]).Comment).toBe('')
    expect(mapLootRow([null, undefined, 0, 0, 1, 1, 1, 1]).Item).toBe('')
  })
})

describe('creatureLootFullSyncStatements', () => {
  it('builds a delete plus a multi-row insert with quoted comment', () => {
    expect(creatureLootFullSyncStatements(2103, [
      { Item: '4856', Reference: '0', Chance: '50', QuestRequired: '0', LootMode: '1', GroupId: '1', MinCount: '1', MaxCount: '1', Comment: 'O\'Reilly' },
      { Item: '0', Reference: '120', Chance: '100', QuestRequired: '1', LootMode: '1', GroupId: '2', MinCount: '1', MaxCount: '2', Comment: '' }
    ])).toEqual([
      'DELETE FROM `creature_loot_template` WHERE `entry` = 2103;',
      'INSERT INTO `creature_loot_template` (`entry`, `Item`, `Reference`, `Chance`, `QuestRequired`, `LootMode`, `GroupId`, `MinCount`, `MaxCount`, `Comment`) VALUES (2103, 4856, 0, 50, 0, 1, 1, 1, 1, \'O\'\'Reilly\'), (2103, 0, 120, 100, 1, 1, 2, 1, 2, \'\');'
    ])
  })

  it('emits only the delete when there are no rows', () => {
    expect(creatureLootFullSyncStatements(2103, [])).toEqual(['DELETE FROM `creature_loot_template` WHERE `entry` = 2103;'])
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

  it('flags non-numeric chance and integer violations', () => {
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
