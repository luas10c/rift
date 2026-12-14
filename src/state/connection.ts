import { useSyncExternalStore } from 'react'

import type {
  ActiveConnectionDescriptor,
  ConnectionErrorCategory,
  ConnectionErrorDetails,
  ConnectionLifecycleStatus,
  ConnectionStateSnapshot
} from '#/bridge/connection'

export type AppShellMode = 'boot' | 'launcher' | 'workspace'

export interface ActiveConnectionState {
  name: string | null
  connected: boolean
  engine: string | null
}

export type ConnectionStoreState = {
  initialized: boolean
  shellMode: AppShellMode
  status: ConnectionLifecycleStatus
  activeConnection: ActiveConnectionDescriptor | null
  connections: ActiveConnectionDescriptor[]
  attemptId: number
  lastError: ConnectionErrorDetails | null
  inFlightQueries: number
  reconnectAttempt: number
  maxReconnectAttempts: number
  nextRetryMs: number | null
  isServerUnavailable: boolean
}

export function resolveShellMode(
  status: ConnectionLifecycleStatus,
  initialized = true
): AppShellMode {
  if (!initialized) return 'boot'
  if (status === 'connected' || status === 'reconnecting' || status === 'lost') {
    return 'workspace'
  }
  return 'launcher'
}

export function connectionErrorCategoryKey(category: string | null | undefined): string {
  return `connections.errorCategory.${category ?? 'unknown'}`
}

export function connectionErrorCategoryForMessage(message: string): ConnectionErrorCategory {
  const lower = message.toLowerCase()
  if (lower.includes('cancel')) return 'cancelled'
  if (lower.includes('timeout') || lower.includes('timed out') || lower.includes('tempo limite')) return 'timeout'
  if (
    lower.includes('access denied')
    || lower.includes('authentication')
    || lower.includes('password')
    || lower.includes('acesso negado')
  ) return 'credentials'
  if (
    lower.includes('ssh')
    || lower.includes('known_hosts')
    || lower.includes('host key')
    || lower.includes('private key')
    || lower.includes('port forward')
  ) return 'ssh'
  if (
    lower.includes('ssl')
    || lower.includes('tls')
    || lower.includes('certificate')
    || lower.includes('handshake')
  ) return 'ssl'
  if (
    lower.includes('connection refused')
    || lower.includes('could not connect')
    || lower.includes('server disconnected')
    || lower.includes('recusada')
    || lower.includes('rechazada')
    || lower.includes('unreachable')
    || lower.includes('broken pipe')
    || lower.includes('connection reset')
    || lower.includes('server has gone away')
    || lower.includes('lost connection')
    || lower.includes('dns')
    || lower.includes('name resolution')
  ) return 'network'
  return 'unknown'
}

function buildDisconnectedStore(initialized = true): ConnectionStoreState {
  return {
    initialized,
    shellMode: resolveShellMode('disconnected', initialized),
    status: 'disconnected',
    activeConnection: null,
    connections: [],
    attemptId: 0,
    lastError: null,
    inFlightQueries: 0,
    reconnectAttempt: 0,
    maxReconnectAttempts: 4,
    nextRetryMs: null,
    isServerUnavailable: false
  }
}

const DISCONNECTED_ACTIVE: ActiveConnectionState = {
  name: null,
  connected: false,
  engine: null
}

let connectionStoreState: ConnectionStoreState = buildDisconnectedStore(true)
let cachedActiveConnection: { store: ConnectionStoreState, value: ActiveConnectionState } | null = null
const listeners = new Set<() => void>()

function emitChange() {
  for (const listener of listeners) {
    listener()
  }
}

function deriveActiveConnection(store: ConnectionStoreState): ActiveConnectionState {
  const active = store.activeConnection
  if (!active || (store.status !== 'connected' && store.status !== 'reconnecting' && store.status !== 'lost')) {
    return DISCONNECTED_ACTIVE
  }

  return {
    name: active.name,
    connected: true,
    engine: active.engine ?? null
  }
}

export function applyConnectionStateSnapshot(
  snapshot: ConnectionStateSnapshot,
  initialized = true
): ConnectionStoreState {
  const status = snapshot.status
  const activeConnection = snapshot.activeConnection ?? null
  const connections = Array.isArray(snapshot.connections)
    ? snapshot.connections
    : activeConnection
      ? [activeConnection]
      : []

  connectionStoreState = {
    initialized,
    shellMode: resolveShellMode(status, initialized),
    status,
    activeConnection,
    connections,
    attemptId: snapshot.attemptId ?? 0,
    lastError: snapshot.lastError ?? null,
    inFlightQueries: snapshot.inFlightQueries ?? 0,
    reconnectAttempt: snapshot.reconnectAttempt ?? 0,
    maxReconnectAttempts: snapshot.maxReconnectAttempts ?? 4,
    nextRetryMs: snapshot.nextRetryMs ?? null,
    isServerUnavailable: status === 'lost' || status === 'reconnecting'
  }
  emitChange()
  return connectionStoreState
}

export function setConnectionBooting(booting: boolean): void {
  const nextInitialized = !booting
  if (connectionStoreState.initialized === nextInitialized) return
  connectionStoreState = {
    ...connectionStoreState,
    initialized: nextInitialized,
    shellMode: resolveShellMode(connectionStoreState.status, nextInitialized)
  }
  emitChange()
}

export function getConnectionStore(): ConnectionStoreState {
  return connectionStoreState
}

export function useConnectionStore(): ConnectionStoreState {
  return useSyncExternalStore(subscribe, getConnectionStore, getConnectionStore)
}

export function getActiveConnection(): ActiveConnectionState {
  if (cachedActiveConnection?.store === connectionStoreState) {
    return cachedActiveConnection.value
  }
  const value = deriveActiveConnection(connectionStoreState)
  cachedActiveConnection = { store: connectionStoreState, value }
  return value
}

export function setActiveConnection(name: string | null, engine: string | null = null) {
  if (name === null) {
    clearActiveConnection()
    return
  }

  const descriptor: ActiveConnectionDescriptor = {
    id: name,
    name,
    host: '127.0.0.1',
    port: 3306,
    username: 'acore',
    database: null,
    engine,
    color: null,
    sshEnabled: false,
    sslEnabled: false
  }

  connectionStoreState = {
    ...connectionStoreState,
    initialized: true,
    status: 'connected',
    shellMode: 'workspace',
    activeConnection: descriptor,
    connections: [descriptor],
    lastError: null,
    reconnectAttempt: 0,
    nextRetryMs: null,
    isServerUnavailable: false
  }
  emitChange()
}

export function clearConnectionError() {
  if (connectionStoreState.lastError === null && connectionStoreState.status !== 'error') return
  connectionStoreState = {
    ...connectionStoreState,
    status: connectionStoreState.status === 'error' ? 'disconnected' : connectionStoreState.status,
    lastError: null
  }
  emitChange()
}

export function clearActiveConnection() {
  const active = getActiveConnection()
  const hadConnection
    = active.name !== null
      || active.connected
      || connectionStoreState.status !== 'disconnected'
      || connectionStoreState.activeConnection !== null
      || connectionStoreState.lastError !== null

  if (!hadConnection) return

  connectionStoreState = buildDisconnectedStore(connectionStoreState.initialized)
  emitChange()
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function useActiveConnection(): ActiveConnectionState {
  return useSyncExternalStore(subscribe, getActiveConnection, getActiveConnection)
}
