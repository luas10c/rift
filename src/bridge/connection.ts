import { invoke } from '@tauri-apps/api/core'
import { listen } from '@tauri-apps/api/event'

import { normalizeEngine, type EngineId } from '#/engines'

export type SavedSshConfig = {
  host: string
  port: number
  username: string
  private_key_path?: string | null
  has_password: boolean
}

export type SavedSslConfig = {
  ca_cert?: string | null
  client_cert?: string | null
  client_key?: string | null
  accept_invalid_certs: boolean
}

export type TestConnectionDetails = {
  latency_ms: number
  server_version: string
  detected_engine?: string | null
}

export type SavedConnection = {
  name: string
  host: string
  port: number
  username: string
  database?: string | null
  color?: string | null
  engine?: string | null
  ssh?: SavedSshConfig | null
  ssl?: SavedSslConfig | null
}

export type SaveSshPayload = {
  host: string
  port: number
  username: string
  private_key_path?: string | null
  password?: string | null
}

export type SaveSslPayload = {
  ca_cert?: string | null
  client_cert?: string | null
  client_key?: string | null
  accept_invalid_certs: boolean
}

export type SaveConnectionPayload = {
  name: string
  host: string
  port: number
  username: string
  password: string
  database?: string | null
  color?: string | null
  engine?: string | null
  ssh?: SaveSshPayload | null
  ssl?: SaveSslPayload | null
}

export type ConnectionConfig = {
  host: string
  port: number
  username: string
  password: string
  database?: string | null
  ssh?: {
    host: string
    port: number
    username: string
    private_key_path?: string | null
    password?: string | null
  } | null
  ssl?: {
    ca_cert?: string | null
    client_cert?: string | null
    client_key?: string | null
    accept_invalid_certs: boolean
  } | null
}

export type ConnectionFilterTab = 'all' | 'ssh' | 'ssl' | 'direct'

export const CONNECTION_STATE_EVENT = 'connection://state'

export type ConnectionLifecycleStatus =
  | 'disconnected'
  | 'connecting'
  | 'connected'
  | 'reconnecting'
  | 'lost'
  | 'error'

export type ConnectionErrorCategory =
  | 'timeout'
  | 'credentials'
  | 'ssh'
  | 'ssl'
  | 'network'
  | 'cancelled'
  | 'unknown'

export type ActiveConnectionDescriptor = {
  id: string
  name: string
  host: string
  port: number
  username: string
  database?: string | null
  engine?: string | null
  color?: string | null
  sshEnabled: boolean
  sslEnabled: boolean
}

export type ConnectionErrorDetails = {
  category: ConnectionErrorCategory | string
  message: string
}

export type ConnectionStateSnapshot = {
  status: ConnectionLifecycleStatus
  activeConnection: ActiveConnectionDescriptor | null
  connections: ActiveConnectionDescriptor[]
  attemptId: number
  lastError: ConnectionErrorDetails | null
  inFlightQueries: number
  reconnectAttempt: number
  maxReconnectAttempts: number
  nextRetryMs: number | null
  updatedAt: string
}

export async function listConnections(): Promise<SavedConnection[]> {
  const results = await invoke<SavedConnection[]>('list_connections')
  return Array.isArray(results) ? results : []
}

export async function saveConnection(
  payload: SaveConnectionPayload
): Promise<void> {
  await invoke('save_connection', { payload })
}

export async function deleteConnection(name: string): Promise<void> {
  await invoke('delete_connection', { name })
}

export async function connectSaved(name: string): Promise<void> {
  await invoke('connect_saved', { name })
}

export async function testConnection(
  config: ConnectionConfig
): Promise<void> {
  await invoke('test_connection', { config })
}

export async function testConnectionDetails(
  config: ConnectionConfig
): Promise<TestConnectionDetails> {
  return invoke<TestConnectionDetails>('test_connection_details', { config })
}

export async function testSavedConnection(name: string): Promise<void> {
  await invoke('test_saved_connection', { name })
}

export async function connect(config: ConnectionConfig): Promise<void> {
  await invoke('connect', { config })
}

export async function disconnect(cancelPending = false): Promise<void> {
  await invoke('disconnect', { cancelPending })
}

export async function getConnectionState(): Promise<ConnectionStateSnapshot> {
  return invoke<ConnectionStateSnapshot>('connection_get_state')
}

export async function cancelConnection(): Promise<ConnectionStateSnapshot> {
  return invoke<ConnectionStateSnapshot>('connection_cancel')
}

export async function reconnectConnection(): Promise<ConnectionStateSnapshot> {
  return invoke<ConnectionStateSnapshot>('connection_reconnect')
}

export async function getPendingQueriesCount(): Promise<number> {
  try {
    const count = await invoke<number>('connection_pending_queries')
    return typeof count === 'number' && Number.isFinite(count) ? count : 0
  } catch {
    return 0
  }
}

export async function listenConnectionState(
  handler: (snapshot: ConnectionStateSnapshot) => void
): Promise<() => void> {
  try {
    return await listen<ConnectionStateSnapshot>(CONNECTION_STATE_EVENT, (event) => {
      handler(event.payload)
    })
  } catch {
    return () => undefined
  }
}

export async function isConnected(): Promise<boolean> {
  try {
    return await invoke<boolean>('is_connected')
  } catch {
    return false
  }
}

/** Resolve the engine of a saved (or currently active) connection. Defaults to AzerothCore. */
export async function getConnectionEngine(name?: string | null): Promise<EngineId> {
  try {
    const list = await listConnections()
    const target = name ? list.find((c) => c.name === name) : list[0]
    return normalizeEngine(target?.engine)
  } catch {
    return normalizeEngine(null)
  }
}

/** Export all saved connections as a TOML document (no secrets). */
export async function getConnectionsExport(): Promise<string> {
  return invoke<string>('get_connections_export')
}

export type ParsedConnectionsImport = {
  connections: SavedConnection[]
  invalid: number
}

/** Parse a connections TOML document into saved connections, counting invalid entries. */
export async function parseConnectionsImport(contents: string): Promise<ParsedConnectionsImport> {
  return invoke<ParsedConnectionsImport>('parse_connections_import', { contents })
}

/**
 * Opens a native file dialog (in Rust) and returns the picked connections
 * TOML document, or `null` when the dialog is cancelled. The webview never
 * supplies a filesystem path.
 */
export async function pickConnectionsImportContents(): Promise<string | null> {
  return invoke<string | null>('pick_connections_import_via_dialog')
}

/**
 * Opens a native save dialog (in Rust) and writes the connections export to
 * the picked path. Resolves `false` when the dialog is cancelled.
 */
export async function saveConnectionsExportToFile(): Promise<boolean> {
  return invoke<boolean>('save_connections_export_via_dialog')
}
