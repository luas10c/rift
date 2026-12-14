import { describe, expect, it } from 'vitest'

import {
  buildExplorerSearchCountQuery,
  buildExplorerSearchQuery
} from '#/utils/explorer-entity-types'

describe('buildExplorerSearchQuery pagination', () => {
  it('defaults to LIMIT 50 OFFSET 0', () => {
    const built = buildExplorerSearchQuery('azerothcore-335a', 'item', 'sword')
    expect(built?.sql).toContain('LIMIT 50 OFFSET 0')
  })

  it('emits LIMIT/OFFSET for the requested page', () => {
    const built = buildExplorerSearchQuery('azerothcore-335a', 'item', 'sword', 25, 50)
    expect(built?.sql).toContain('LIMIT 25 OFFSET 50')
  })

  it('clamps limit and offset to safe ranges', () => {
    const built = buildExplorerSearchQuery('azerothcore-335a', 'item', 'sword', 99999, -10)
    expect(built?.sql).toContain('LIMIT 200 OFFSET 0')
  })

  it('keeps the bound values unchanged when paging', () => {
    const firstPage = buildExplorerSearchQuery('azerothcore-335a', 'item', '19019', 25, 0)
    const secondPage = buildExplorerSearchQuery('azerothcore-335a', 'item', '19019', 25, 25)
    expect(secondPage?.values).toEqual(firstPage?.values)
  })
})

describe('buildExplorerSearchCountQuery', () => {
  it('counts rows matching the same WHERE as the search', () => {
    const built = buildExplorerSearchCountQuery('azerothcore-335a', 'creature', 'kobold')
    expect(built?.sql).toContain('SELECT COUNT(*) AS `total` FROM `creature_template`')
    expect(built?.sql).toContain('LIKE ? ESCAPE')
    expect(built?.sql).not.toContain('ORDER BY')
    expect(built?.sql).not.toContain('LIMIT')
  })

  it('binds the same LIKE values as the search query (without the exact-id value)', () => {
    const search = buildExplorerSearchQuery('azerothcore-335a', 'creature', '2103', 25, 0)
    const count = buildExplorerSearchCountQuery('azerothcore-335a', 'creature', '2103')
    // Search binds [likeId, likeName, exactId]; count binds only the LIKEs.
    expect(count?.values).toEqual(search?.values.slice(0, -1))
  })

  it('returns null for types without a searchable table', () => {
    expect(buildExplorerSearchCountQuery('azerothcore-335a', 'spell', 'fireball')).toBeNull()
    expect(buildExplorerSearchQuery('azerothcore-335a', 'spell', 'fireball')).toBeNull()
  })
})
