import { invoke } from '@tauri-apps/api/core'
import { listen, type UnlistenFn } from '@tauri-apps/api/event'

export const DRAFTS_WARNING_EVENT = 'drafts://warning'
export const FLUSH_DRAFTS_EVENT = 'rift:flush-drafts'

export type DraftEntityType = 'item' | 'creature' | 'quest' | 'gameobject'

export type BackendDraftRecord = {
  connectionId: string
  entityType: DraftEntityType | string
  entityId: string
  title: string
  sourceTab: string
  schemaVersion: number
  baseHash?: string | null
  payload: string
  updatedAt: string
}

export type DraftSaveArgs = {
  connectionId: string
  entityType: DraftEntityType | string
  entityId: string
  title: string
  sourceTab: string
  schemaVersion?: number
  baseHash?: string | null
  payload: string
  updatedAt?: string
}

export type DraftKeyArgs = {
  connectionId: string
  entityType: DraftEntityType | string
  entityId: string
}

export function isTauriRuntime(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window
}

export function draftSave(args: DraftSaveArgs): Promise<BackendDraftRecord> {
  return invoke<BackendDraftRecord>('draft_save', { args })
}

export function draftGet(args: DraftKeyArgs): Promise<BackendDraftRecord | null> {
  return invoke<BackendDraftRecord | null>('draft_get', { args })
}

export function draftList(connectionId?: string): Promise<BackendDraftRecord[]> {
  return invoke<BackendDraftRecord[]>('draft_list', {
    args: connectionId ? { connectionId } : null
  })
}

export function draftDelete(args: DraftKeyArgs): Promise<boolean> {
  return invoke<boolean>('draft_delete', { args })
}

export function draftDeleteAll(connectionId?: string): Promise<number> {
  return invoke<number>('draft_delete_all', {
    args: connectionId ? { connectionId } : null
  })
}

export function draftFlush(): Promise<void> {
  return invoke<void>('draft_flush')
}

export function draftGetWarning(): Promise<string | null> {
  return invoke<string | null>('draft_get_warning')
}

export async function listenDraftsWarning(
  handler: (warning: string) => void
): Promise<UnlistenFn> {
  if (!isTauriRuntime()) return () => {}
  return listen<string>(DRAFTS_WARNING_EVENT, (event) => {
    handler(event.payload)
  })
}

/**
 * Triggers all mounted editors to flush their pending debounced drafts and waits
 * for SQLite WAL checkpoint before window close or updater restart.
 */
export async function flushAllPendingDrafts(): Promise<void> {
  if (typeof window === 'undefined') return
  const pendingFlushes: Promise<unknown>[] = []
  const register = (promise: Promise<unknown>) => {
    pendingFlushes.push(promise)
  }
  window.dispatchEvent(
    new CustomEvent<{ register?: (promise: Promise<unknown>) => void }>(FLUSH_DRAFTS_EVENT, {
      detail: { register }
    })
  )
  if (pendingFlushes.length > 0) {
    await Promise.race([
      Promise.allSettled(pendingFlushes),
      new Promise<void>((resolve) => window.setTimeout(resolve, 400))
    ])
  }
  if (isTauriRuntime()) {
    await draftFlush().catch(() => {})
  }
}
