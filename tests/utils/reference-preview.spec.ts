import { beforeEach, describe, expect, it, vi } from 'vitest'

import {
  __clearReferencePreviewCache,
  fetchReferencePreview
} from '#/utils/reference-preview'

const executeQueryMock = vi.fn()

vi.mock('#/bridge/database', () => ({
  executeQuery: (...args: Array<unknown>) => executeQueryMock(...args)
}))

const REFERENCE_QUERY = 'reference_loot_template'

const referenceRows = {
  columns: ['Item', 'Chance', 'MinCount', 'MaxCount', 'GroupId', 'Comment'],
  rows: [
    [884, '50', '1', '2', '0', 'Ghoul Rib'],
    [885, '10', '1', '1', '0', 'Black Metal Axe'],
    [887, '100', '2', '4', '1', 'Pound of Flesh']
  ],
  limit: 500,
  hasNext: false
}

const itemRows = {
  columns: ['entry', 'name', 'Quality', 'displayid'],
  rows: [
    [884, 'Ghoul Rib', '1', '6368'],
    [885, 'Black Metal Axe', '2', '8494'],
    [887, 'Pound of Flesh', '0', '6680']
  ],
  limit: 4,
  hasNext: false
}

describe('fetchReferencePreview', () => {
  beforeEach(() => {
    executeQueryMock.mockReset()
    executeQueryMock.mockImplementation((args: { query: string }) => {
      if (args.query.includes(REFERENCE_QUERY)) return Promise.resolve(referenceRows)
      return Promise.resolve(itemRows)
    })
    __clearReferencePreviewCache()
  })

  it('returns the rows and the resolved item map', async () => {
    const result = await fetchReferencePreview('azerothcore-335a' as never, 990001)
    expect(result).not.toBe('missing')
    if (result === 'missing') throw new Error('unreachable')
    expect(result.rows).toHaveLength(3)
    expect(result.rows[0]).toMatchObject({ item: 884, chance: '50', groupId: '0' })
    expect(result.items['884']?.name).toBe('Ghoul Rib')
    expect(result.items['885']?.quality).toBe('2')
    // items resolved with a single IN query
    const itemQueries = executeQueryMock.mock.calls.filter((call) =>
      String((call[0] as { query: string }).query).includes('item_template'))
    expect(itemQueries).toHaveLength(1)
    expect((itemQueries[0][0] as { query: string }).query).toContain('IN (?, ?, ?)')
  })

  it('returns missing when the entry has no rows', async () => {
    executeQueryMock.mockResolvedValue({ ...referenceRows, rows: [] })
    const result = await fetchReferencePreview('azerothcore-335a' as never, 123)
    expect(result).toBe('missing')
  })

  it('caches previews within the session', async () => {
    await fetchReferencePreview('azerothcore-335a' as never, 990001)
    await fetchReferencePreview('azerothcore-335a' as never, 990001)
    const referenceQueries = executeQueryMock.mock.calls.filter((call) =>
      String((call[0] as { query: string }).query).includes(REFERENCE_QUERY))
    expect(referenceQueries).toHaveLength(1)
  })
})
