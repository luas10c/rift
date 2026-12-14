import { useSyncExternalStore } from 'react'

import { getConnectionStore } from '#/state/connection'

export type ConnectionEnvironment = 'production' | 'development'

const listeners = new Set<() => void>()

function emitChange() {
  for (const listener of listeners) listener()
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

function storageKeyFor(connectionName: string): string {
  return `rift:connection-environment:${connectionName}`
}

function looksLikeProduction(name: string, host: string, database: string | null | undefined): boolean {
  const haystack = `${name} ${host} ${database ?? ''}`
  return /\bprod\b|production|produccion|produção/i.test(haystack)
}

export function getConnectionEnvironment(): ConnectionEnvironment {
  const active = getConnectionStore().activeConnection
  if (!active) return 'development'
  try {
    const stored = window.localStorage.getItem(storageKeyFor(active.name))
    if (stored === 'production' || stored === 'development') return stored
  } catch {
    /* storage unavailable */
  }
  return looksLikeProduction(active.name, active.host, active.database) ? 'production' : 'development'
}

export function isProductionEnvironment(): boolean {
  return getConnectionEnvironment() === 'production'
}

export function setConnectionEnvironment(environment: ConnectionEnvironment): void {
  const active = getConnectionStore().activeConnection
  if (!active) return
  try {
    window.localStorage.setItem(storageKeyFor(active.name), environment)
  } catch {
    /* storage unavailable */
  }
  emitChange()
}

export function useConnectionEnvironment(): ConnectionEnvironment {
  return useSyncExternalStore(subscribe, getConnectionEnvironment, () => 'development')
}
