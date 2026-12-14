import { describe, expect, it } from 'vitest'

import { LOOTED_FROM_UNION_SQL, LOOTED_FROM_PARAM_COUNT, mapLootedFromRow } from '#/utils/item-looted-from-sql'

describe('LOOTED_FROM_UNION_SQL', () => {
  it('unions every loot table keyed by Item with a single parameter', () => {
    const unionTables = [
      'creature_loot_template',
      'gameobject_loot_template',
      'item_loot_template',
      'pickpocketing_loot_template',
      'skinning_loot_template',
      'disenchant_loot_template',
      'prospecting_loot_template',
      'milling_loot_template'
    ]
    for (const table of unionTables) {
      expect(LOOTED_FROM_UNION_SQL).toContain(`FROM \`${table}\``)
    }
    // one ? placeholder per unioned SELECT
    expect(LOOTED_FROM_UNION_SQL.split('?')).toHaveLength(10)
    expect(LOOTED_FROM_PARAM_COUNT).toBe(9)
  })

  it('exposes a table alias column for the source', () => {
    expect(LOOTED_FROM_UNION_SQL).toContain('AS `table`')
  })
})

describe('mapLootedFromRow', () => {
  it('maps the 11-column union shape with numeric cells stringified', () => {
    expect(mapLootedFromRow([2103, 4856, 0, 50, 0, 1, 1, 1, 1, 'Mahogany', 'gameobject_loot_template'])).toEqual({
      entry: '2103',
      item: '4856',
      reference: '0',
      chance: '50',
      questRequired: '0',
      lootMode: '1',
      groupId: '1',
      minCount: '1',
      maxCount: '1',
      comment: 'Mahogany',
      table: 'gameobject_loot_template'
    })
  })
})
