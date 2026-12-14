import { beforeEach, describe, expect, it, vi } from 'vitest'

import {
  __resetDatabaseMutations,
  getDatabaseMutationRevision,
  subscribeDatabaseMutations
} from '#/state/database-mutations'

const invokeMock = vi.fn()

vi.mock('@tauri-apps/api/core', () => ({
  invoke: (...args: Array<unknown>) => invokeMock(...args)
}))

import { executeMutation, executeTransaction } from '#/bridge/database'

describe('database mutation notifications', () => {
  beforeEach(() => {
    invokeMock.mockReset()
    __resetDatabaseMutations()
  })

  it('notifies subscribers and increments revision after executeMutation and executeTransaction succeed', async () => {
    invokeMock.mockResolvedValue({ affected_rows: 1, last_insert_id: 0 })
    const events: Array<{ revision: number, queries: string[] }> = []
    const unsub = subscribeDatabaseMutations((ev) => {
      events.push({ revision: ev.revision, queries: ev.queries })
    })

    await executeMutation('UPDATE item_template SET quality = 4 WHERE entry = 50001')
    expect(getDatabaseMutationRevision()).toBe(1)

    await executeTransaction([
      'UPDATE item_template SET name = \'Updated\' WHERE entry = 50001',
      'UPDATE item_template SET itemlevel = 277 WHERE entry = 50001'
    ])
    expect(getDatabaseMutationRevision()).toBe(2)

    expect(events).toEqual([
      {
        revision: 1,
        queries: ['UPDATE item_template SET quality = 4 WHERE entry = 50001']
      },
      {
        revision: 2,
        queries: [
          'UPDATE item_template SET name = \'Updated\' WHERE entry = 50001',
          'UPDATE item_template SET itemlevel = 277 WHERE entry = 50001'
        ]
      }
    ])
    unsub()
  })

  it('does not notify when executeMutation fails', async () => {
    invokeMock.mockRejectedValueOnce(new Error('SQL syntax error'))
    const listener = vi.fn()
    const unsub = subscribeDatabaseMutations(listener)

    await expect(executeMutation('INVALID SQL')).rejects.toThrow('SQL syntax error')
    expect(getDatabaseMutationRevision()).toBe(0)
    expect(listener).not.toHaveBeenCalled()
    unsub()
  })
})
