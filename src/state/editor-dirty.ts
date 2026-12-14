import { useEffect, useSyncExternalStore } from 'react'

import type { DraftEntityType } from '#/bridge/drafts'

const dirtySources = new Set<string>()
const subTabDirtyByScope = new Map<DraftEntityType, Set<string>>()
const listeners = new Set<() => void>()

function emitChange() {
  for (const listener of listeners) {
    listener()
  }
}

export function setEditorDirty(sourceId: string, dirty: boolean): void {
  const existed = dirtySources.has(sourceId)
  if (dirty && !existed) {
    dirtySources.add(sourceId)
    emitChange()
  } else if (!dirty && existed) {
    dirtySources.delete(sourceId)
    emitChange()
  }
}

export function isAnyEditorDirty(): boolean {
  return dirtySources.size > 0
}

export function clearAllEditorDirty(): void {
  if (dirtySources.size === 0 && subTabDirtyByScope.size === 0) return
  dirtySources.clear()
  subTabDirtyByScope.clear()
  emitChange()
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function useAnyEditorDirty(): boolean {
  return useSyncExternalStore(subscribe, isAnyEditorDirty, () => false)
}

export function useRegisterDirtyEditor(sourceId: string, dirty: boolean): void {
  useEffect(() => {
    setEditorDirty(sourceId, dirty)
    return () => {
      setEditorDirty(sourceId, false)
    }
  }, [sourceId, dirty])
}

export function setSubTabDirty(
  entityType: DraftEntityType,
  tabId: string,
  dirty: boolean
): void {
  let set = subTabDirtyByScope.get(entityType)
  if (dirty) {
    if (!set) {
      set = new Set<string>()
      subTabDirtyByScope.set(entityType, set)
    }
    if (!set.has(tabId)) {
      set.add(tabId)
      emitChange()
    }
  } else if (set?.has(tabId)) {
    set.delete(tabId)
    if (set.size === 0) subTabDirtyByScope.delete(entityType)
    emitChange()
  }
}

export function clearEntitySubTabDirty(entityType: DraftEntityType): void {
  if (subTabDirtyByScope.has(entityType)) {
    subTabDirtyByScope.delete(entityType)
    emitChange()
  }
}

export function getSubTabDirtyCount(entityType: DraftEntityType): number {
  return subTabDirtyByScope.get(entityType)?.size ?? 0
}

export function useSubTabDirtyCount(entityType: DraftEntityType): number {
  return useSyncExternalStore(
    subscribe,
    () => getSubTabDirtyCount(entityType),
    () => 0
  )
}

export function useRegisterSubTabDirty(
  entityType: DraftEntityType | undefined,
  tabId: string,
  dirty: boolean
): void {
  useEffect(() => {
    if (!entityType) return undefined
    setSubTabDirty(entityType, tabId, dirty)
    return () => {
      setSubTabDirty(entityType, tabId, false)
    }
  }, [entityType, tabId, dirty])
}

export function __resetDirtyEditorsForTests(): void {
  dirtySources.clear()
  subTabDirtyByScope.clear()
  emitChange()
}
