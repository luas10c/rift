import { useSyncExternalStore } from 'react'

export interface DatabaseMutationEvent {
  revision: number
  queries: string[]
  timestamp: number
}

type DatabaseMutationListener = (event: DatabaseMutationEvent) => void

let mutationRevision = 0
const mutationListeners = new Set<DatabaseMutationListener>()
const storeListeners = new Set<() => void>()

export function getDatabaseMutationRevision(): number {
  return mutationRevision
}

export function notifyDatabaseMutated(queries: string[] | string = []): number {
  const normalized = (Array.isArray(queries) ? queries : [queries])
    .map((q) => q.trim())
    .filter((q) => q !== '')

  mutationRevision += 1
  const event: DatabaseMutationEvent = {
    revision: mutationRevision,
    queries: normalized,
    timestamp: Date.now()
  }

  for (const listener of mutationListeners) {
    listener(event)
  }
  for (const listener of storeListeners) {
    listener()
  }
  return mutationRevision
}

export function subscribeDatabaseMutations(
  listener: DatabaseMutationListener
): () => void {
  mutationListeners.add(listener)
  return () => {
    mutationListeners.delete(listener)
  }
}

export function useDatabaseMutationRevision(): number {
  return useSyncExternalStore(
    (cb) => {
      storeListeners.add(cb)
      return () => {
        storeListeners.delete(cb)
      }
    },
    getDatabaseMutationRevision,
    () => 0
  )
}

/** Test/maintenance helper. */
export function __resetDatabaseMutations(): void {
  mutationRevision = 0
  for (const listener of storeListeners) {
    listener()
  }
}
