import { useSyncExternalStore } from 'react'

import type { DraftEntityType } from '#/bridge/drafts'

export interface PendingDraftRestoreRequest {
  connectionName: string
  entityType: DraftEntityType
  entityId: string
  forceApply?: boolean
  requestedAt: number
}

export interface NewEntityRequest {
  connectionName: string
  entityType: DraftEntityType
  /** Suggested next free id (not yet inserted in the DB). */
  suggestedId?: string
  requestedAt: number
}

interface EntityRequestChannel<T extends { entityType: DraftEntityType, requestedAt: number }> {
  request: (req: Omit<T, 'requestedAt'>) => void
  consume: (entityType: DraftEntityType) => T | null
  subscribe: (cb: () => void) => () => void
  getSnapshot: () => T | null
}

function createEntityRequestChannel<
  T extends { entityType: DraftEntityType, requestedAt: number }
>(): EntityRequestChannel<T> {
  let pending: T | null = null
  const listeners = new Set<() => void>()

  const emit = () => {
    for (const listener of listeners) listener()
  }

  return {
    request: (req) => {
      pending = { ...req, requestedAt: Date.now() } as T
      emit()
    },
    consume: (entityType) => {
      if (!pending || pending.entityType !== entityType) return null
      const match = pending
      pending = null
      emit()
      return match
    },
    subscribe: (cb) => {
      listeners.add(cb)
      return () => {
        listeners.delete(cb)
      }
    },
    getSnapshot: () => pending
  }
}

function useChannelPending<T extends { entityType: DraftEntityType, requestedAt: number }>(
  channel: EntityRequestChannel<T>,
  entityType: DraftEntityType
): T | null {
  const current = useSyncExternalStore(
    channel.subscribe,
    channel.getSnapshot,
    () => null
  )
  return current?.entityType === entityType ? current : null
}

const draftRestoreChannel = createEntityRequestChannel<PendingDraftRestoreRequest>()
const newEntityChannel = createEntityRequestChannel<NewEntityRequest>()
export const requestDraftRestore = draftRestoreChannel.request
export const consumeDraftRestore = draftRestoreChannel.consume
export function usePendingDraftRestore(
  entityType: DraftEntityType
): PendingDraftRestoreRequest | null {
  return useChannelPending(draftRestoreChannel, entityType)
}

export const requestNewEntity = newEntityChannel.request
export const consumeNewEntity = newEntityChannel.consume
export function usePendingNewEntity(
  entityType: DraftEntityType
): NewEntityRequest | null {
  return useChannelPending(newEntityChannel, entityType)
}
