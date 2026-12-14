import { useSyncExternalStore } from 'react'

import { getAppConfig, patchAppConfig } from '#/bridge/config'
import type { DraftEntityType } from '#/bridge/drafts'

const MAX_RECENTS = 50

export interface EntityRecent {
  connectionName: string
  entityType: DraftEntityType
  entityId: string
  title: string
  /** Item display id, for rendering the item icon. */
  displayId?: number | null
  /** Item quality (0-7), for coloring item names in Explorer. */
  quality?: string | null
  openedAt: number
}

const listeners = new Set<() => void>()

function emit() {
  for (const listener of listeners) listener()
}

function isEntityRecent(value: unknown): value is EntityRecent {
  if (!value || typeof value !== 'object') return false
  const v = value as Record<string, unknown>
  return (
    typeof v.connectionName === 'string'
    && typeof v.entityType === 'string'
    && typeof v.entityId === 'string'
    && typeof v.title === 'string'
    && typeof v.openedAt === 'number'
  )
}

function load(): EntityRecent[] {
  const parsed = getAppConfig().explorer?.recents
  if (!Array.isArray(parsed)) return []
  return parsed
    .filter(isEntityRecent)
    .sort((a, b) => b.openedAt - a.openedAt)
    .slice(0, MAX_RECENTS)
}

function persist(items: EntityRecent[]) {
  void patchAppConfig([{ key: 'explorer.recents', value: items }]).catch(() => {})
}

let recents: EntityRecent[] | null = null

function ensureLoaded(): EntityRecent[] {
  if (recents === null) recents = load()
  return recents
}

function sameEntity(a: EntityRecent, b: EntityRecent): boolean {
  return (
    a.connectionName === b.connectionName
    && a.entityType === b.entityType
    && a.entityId === b.entityId
  )
}

export function getEntityRecents(): EntityRecent[] {
  return ensureLoaded()
}

/** Recently opened entities for one connection, newest first. */
export function getEntityRecentsForConnection(
  connectionName: string
): EntityRecent[] {
  const conn = connectionName.trim() || 'default'
  return ensureLoaded().filter((r) => r.connectionName === conn)
}

export function recordRecentOpen(
  entry: Omit<EntityRecent, 'openedAt'> & { openedAt?: number }
): void {
  recents = ensureLoaded()
  const trimmedId = entry.entityId.trim()
  if (trimmedId === '') return
  const connectionName = entry.connectionName.trim() || 'default'
  const existing = recents.find(
    (r) =>
      r.connectionName === connectionName
      && r.entityType === entry.entityType
      && r.entityId === trimmedId
  )
  const next: EntityRecent = {
    connectionName,
    entityType: entry.entityType,
    entityId: trimmedId,
    title:
      entry.title.trim() !== '' ? entry.title : (existing?.title ?? trimmedId),
    displayId: entry.displayId ?? existing?.displayId ?? null,
    quality: entry.quality ?? existing?.quality ?? null,
    openedAt: entry.openedAt ?? Date.now()
  }
  recents = [next, ...recents.filter((r) => !sameEntity(r, next))].slice(
    0,
    MAX_RECENTS
  )
  persist(recents)
  emit()
}

export function removeRecent(
  target: Pick<EntityRecent, 'connectionName' | 'entityType' | 'entityId'>
): void {
  recents = ensureLoaded().filter((r) => !sameEntity(r, target as EntityRecent))
  persist(recents)
  emit()
}

export function updateRecentMetadata(entry: {
  connectionName: string
  entityType: DraftEntityType
  entityId: string
  title?: string
  displayId?: number | null
  quality?: string | null
}): boolean {
  const conn = entry.connectionName.trim() || 'default'
  const id = entry.entityId.trim()
  if (id === '') return false
  let changed = false
  const next = ensureLoaded().map((r) => {
    if (r.connectionName !== conn || r.entityType !== entry.entityType || r.entityId !== id) {
      return r
    }
    const nextTitle
      = entry.title !== undefined && entry.title.trim() !== ''
        ? entry.title
        : r.title
    const nextDisplayId
      = entry.displayId !== undefined ? entry.displayId : (r.displayId ?? null)
    const nextQuality
      = entry.quality !== undefined ? entry.quality : (r.quality ?? null)
    if (
      nextTitle === r.title
      && (r.displayId ?? null) === nextDisplayId
      && (r.quality ?? null) === nextQuality
    ) {
      return r
    }
    changed = true
    return {
      ...r,
      title: nextTitle,
      displayId: nextDisplayId,
      quality: nextQuality
    }
  })
  if (!changed) return false
  recents = next
  persist(recents)
  emit()
  return true
}

export function clearRecents(connectionName?: string): void {
  recents
    = connectionName === undefined
      ? []
      : ensureLoaded().filter(
          (r) => r.connectionName !== (connectionName.trim() || 'default')
        )
  persist(recents)
  emit()
}

export function useEntityRecents(): EntityRecent[] {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb)
      return () => listeners.delete(cb)
    },
    getEntityRecents,
    () => []
  )
}

/** Test/maintenance helper. */
export function __resetEntityRecents(): void {
  recents = []
  persist(recents)
  emit()
}
