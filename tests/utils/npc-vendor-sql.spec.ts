import { describe, expect, it } from 'vitest'

import {
  invalidVendorRows,
  mapVendorRow,
  nextVendorSlot,
  npcVendorFullSyncStatements
} from '#/utils/npc-vendor-sql'

describe('mapVendorRow', () => {
  it('stringifies numeric JSON cells and keeps strings', () => {
    expect(mapVendorRow([0, 4856, 5, 300, 0])).toEqual({
      slot: '0',
      item: '4856',
      maxcount: '5',
      incrtime: '300',
      ExtendedCost: '0'
    })
  })

  it('maps null/undefined cells to empty strings', () => {
    expect(mapVendorRow([null, '17207', undefined, '60', ''])).toEqual({
      slot: '',
      item: '17207',
      maxcount: '',
      incrtime: '60',
      ExtendedCost: ''
    })
  })
})

describe('npcVendorFullSyncStatements', () => {
  it('builds a delete plus a multi-row insert', () => {
    expect(npcVendorFullSyncStatements(2103, [
      { slot: '0', item: '4856', maxcount: '0', incrtime: '0', ExtendedCost: '0' },
      { slot: '1', item: '17207', maxcount: '5', incrtime: '300', ExtendedCost: '0' }
    ])).toEqual([
      'DELETE FROM `npc_vendor` WHERE `entry` = 2103;',
      'INSERT INTO `npc_vendor` (`entry`, `slot`, `item`, `maxcount`, `incrtime`, `ExtendedCost`) VALUES (2103, 0, 4856, 0, 0, 0), (2103, 1, 17207, 5, 300, 0);'
    ])
  })

  it('emits only the delete when there are no rows', () => {
    expect(npcVendorFullSyncStatements(2103, [])).toEqual(['DELETE FROM `npc_vendor` WHERE `entry` = 2103;'])
  })

  it('treats empty numeric inputs as zero, truncates the id and quotes garbage', () => {
    const [del, insert] = npcVendorFullSyncStatements(2103.9, [
      { slot: 'zero', item: '4856', maxcount: '', incrtime: '', ExtendedCost: '' }
    ])
    expect(del).toBe('DELETE FROM `npc_vendor` WHERE `entry` = 2103;')
    expect(insert).toContain('(2103, \'zero\', 4856, 0, 0, 0)')
  })
})

describe('nextVendorSlot', () => {
  it('starts at 0 when empty and increments max slot', () => {
    expect(nextVendorSlot([])).toBe(0)
    expect(nextVendorSlot([{ slot: '3' }, { slot: '7' }])).toBe(8)
    expect(nextVendorSlot([{ slot: 'not-a-number' }])).toBe(1)
  })
})

describe('invalidVendorRows', () => {
  it('accepts non-negative integers with an item > 0', () => {
    expect(invalidVendorRows([{ slot: '0', item: '4856', maxcount: '0', incrtime: '0', ExtendedCost: '0' }])).toEqual([])
  })

  it('flags rows with non-numeric or fractional values and item <= 0', () => {
    expect(invalidVendorRows([
      { slot: '0', item: '4856', maxcount: '0', incrtime: '0', ExtendedCost: '0' },
      { slot: '', item: '1', maxcount: '0', incrtime: '0', ExtendedCost: '0' },
      { slot: '2.5', item: '1', maxcount: '0', incrtime: '0', ExtendedCost: '0' },
      { slot: '0', item: '0', maxcount: '0', incrtime: '0', ExtendedCost: '0' }
    ])).toEqual([2, 3, 4])
  })
})
