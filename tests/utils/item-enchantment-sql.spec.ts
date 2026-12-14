import { describe, expect, it } from 'vitest'

import {
  enchantmentFullSyncStatements,
  invalidEnchantmentRows,
  mapEnchantmentRow
} from '#/utils/item-enchantment-sql'

describe('mapEnchantmentRow', () => {
  it('stringifies numeric JSON cells', () => {
    expect(mapEnchantmentRow([17182, 3002, 50])).toEqual({ entry: '17182', ench: '3002', chance: '50' })
  })

  it('maps null cells to empty strings', () => {
    expect(mapEnchantmentRow([null, null, null])).toEqual({ entry: '', ench: '', chance: '' })
  })
})

describe('enchantmentFullSyncStatements', () => {
  it('builds a delete plus a multi-row insert', () => {
    expect(enchantmentFullSyncStatements(7, [
      { entry: '7', ench: '3002', chance: '50' },
      { entry: '7', ench: '3003', chance: '25' }
    ])).toEqual([
      'DELETE FROM `item_enchantment_template` WHERE `entry` = 7;',
      'INSERT INTO `item_enchantment_template` (`entry`, `ench`, `chance`) VALUES (7, 3002, 50), (7, 3003, 25);'
    ])
  })

  it('emits only the delete when there are no rows', () => {
    expect(enchantmentFullSyncStatements(7, [])).toEqual(['DELETE FROM `item_enchantment_template` WHERE `entry` = 7;'])
  })
})

describe('invalidEnchantmentRows', () => {
  it('accepts valid rows', () => {
    expect(invalidEnchantmentRows([
      { entry: '7', ench: '3002', chance: '50' },
      { entry: '7', ench: '3003', chance: '12.5' }
    ])).toEqual([])
  })

  it('flags bad ench ids and chances', () => {
    expect(invalidEnchantmentRows([
      { entry: '7', ench: 'abc', chance: '50' },
      { entry: '7', ench: '3002', chance: '-1' },
      { entry: '7', ench: '', chance: '50' },
      { entry: '7', ench: '3002', chance: 'nope' }
    ])).toEqual([1, 2, 3, 4])
  })
})
