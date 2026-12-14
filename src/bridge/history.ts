import { invoke } from '@tauri-apps/api/core'
import { listen, type UnlistenFn } from '@tauri-apps/api/event'

export const HISTORY_CHANGED_EVENT = 'history://changed'
export const HISTORY_WARNING_EVENT = 'history://warning'

export type HistoryStatus = 'ok' | 'error'

export type HistoryRecord = {
  id: number
  executedAt: string
  connectionId?: string | null
  connection?: string | null
  host?: string | null
  database?: string | null
  sql: string
  sqlTruncated: boolean
  durationMs?: number | null
  rows?: number | null
  status: HistoryStatus | string
  error?: string | null
  source?: string | null
  targetTable?: string | null
  whereSignature?: string | null
  favorite: boolean
}

export type HistoryListFilter = {
  query?: string
  connectionId?: string
  status?: HistoryStatus | string
  from?: string
  to?: string
  favoriteOnly?: boolean
  source?: string
  whereSignature?: string
  writesOnly?: boolean
  cursor?: string
  limit?: number
}

export type HistoryListPage = {
  items: HistoryRecord[]
  nextCursor: string | null
  hasMore: boolean
}

export type HistoryStats = {
  totalCount: number
  favoriteCount: number
  fileSizeBytes: number
  oldestExecutedAt?: string | null
  dbPath: string
  fts5Enabled: boolean
  corruptionWarning?: string | null
}

export type HistorySettings = {
  enabled: boolean
  maxRecords: number
  maxAgeDays: number
  maskSensitive: boolean
  maxSqlBytes: number
  recordReadQueries: boolean
}

export function isTauriRuntime(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window
}

export function historyList(filter?: HistoryListFilter): Promise<HistoryListPage> {
  return invoke<HistoryListPage>('history_list', { filter: filter ?? {} })
}

export function historyGet(id: number): Promise<HistoryRecord | null> {
  return invoke<HistoryRecord | null>('history_get', { id })
}

export function historyToggleFavorite(id: number): Promise<HistoryRecord> {
  return invoke<HistoryRecord>('history_toggle_favorite', { id })
}

export function historyDelete(ids: number[]): Promise<number> {
  return invoke<number>('history_delete', { ids })
}

export function historyClear(keepFavorites: boolean): Promise<number> {
  return invoke<number>('history_clear', { keepFavorites })
}

export function historyStats(): Promise<HistoryStats> {
  return invoke<HistoryStats>('history_stats')
}

export function historyGetSettings(): Promise<HistorySettings> {
  return invoke<HistorySettings>('history_get_settings')
}

export function historySetSettings(settings: HistorySettings): Promise<HistorySettings> {
  return invoke<HistorySettings>('history_set_settings', { settings })
}

export function historyExport(
  format: 'csv' | 'json',
  filter?: HistoryListFilter
): Promise<number | null> {
  return invoke<number | null>('history_export', {
    format,
    filter: filter ?? {}
  })
}

export async function listenHistoryChanged(
  handler: (count: number) => void
): Promise<UnlistenFn> {
  if (!isTauriRuntime()) return () => {}
  return listen<number>(HISTORY_CHANGED_EVENT, (event) => {
    handler(event.payload)
  })
}

export async function listenHistoryWarning(
  handler: (warning: string) => void
): Promise<UnlistenFn> {
  if (!isTauriRuntime()) return () => {}
  return listen<string>(HISTORY_WARNING_EVENT, (event) => {
    handler(event.payload)
  })
}
