import { act, renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'

import {
  applyConnectionStateSnapshot,
  clearActiveConnection,
  connectionErrorCategoryForMessage,
  connectionErrorCategoryKey,
  getActiveConnection,
  getConnectionStore,
  resolveShellMode,
  setActiveConnection,
  setConnectionBooting,
  useActiveConnection,
  useConnectionStore
} from '#/state/connection'

describe('connection state', () => {
  beforeEach(() => {
    setConnectionBooting(false)
    clearActiveConnection()
  })

  it('starts disconnected with no name', () => {
    expect(getActiveConnection()).toEqual({ name: null, connected: false, engine: null })
    expect(getConnectionStore().shellMode).toBe('launcher')
  })

  it('maps lifecycle statuses cleanly to launcher vs workspace vs boot', () => {
    expect(resolveShellMode('disconnected', false)).toBe('boot')
    expect(resolveShellMode('disconnected', true)).toBe('launcher')
    expect(resolveShellMode('connecting', true)).toBe('launcher')
    expect(resolveShellMode('error', true)).toBe('launcher')
    expect(resolveShellMode('connected', true)).toBe('workspace')
    expect(resolveShellMode('reconnecting', true)).toBe('workspace')
    expect(resolveShellMode('lost', true)).toBe('workspace')
  })

  it('sets active connection name and connected flag', () => {
    act(() => {
      setActiveConnection('AzerothCore Local', 'azerothcore-335a')
    })

    expect(getActiveConnection()).toEqual({
      name: 'AzerothCore Local',
      connected: true,
      engine: 'azerothcore-335a'
    })
    expect(getConnectionStore().shellMode).toBe('workspace')
  })

  it('defaults engine to null when not provided', () => {
    act(() => {
      setActiveConnection('AzerothCore Local')
    })

    expect(getActiveConnection().engine).toBeNull()
  })

  it('clears active connection', () => {
    act(() => {
      setActiveConnection('AzerothCore Local', 'skyfire-548')
      clearActiveConnection()
    })

    expect(getActiveConnection()).toEqual({ name: null, connected: false, engine: null })
    expect(getConnectionStore().shellMode).toBe('launcher')
  })

  it('useActiveConnection subscribes to updates', () => {
    const { result } = renderHook(() => useActiveConnection())
    expect(result.current.connected).toBe(false)

    act(() => {
      setActiveConnection('TrinityCore', 'trinitycore-335a')
    })

    expect(result.current).toEqual({ name: 'TrinityCore', connected: true, engine: 'trinitycore-335a' })
  })

  it('applies backend connection://state snapshots across connecting, error, connected, lost, and reconnecting', () => {
    const { result } = renderHook(() => useConnectionStore())

    act(() => {
      applyConnectionStateSnapshot({
        status: 'connecting',
        activeConnection: null,
        connections: [],
        attemptId: 1,
        lastError: null,
        inFlightQueries: 0,
        reconnectAttempt: 0,
        maxReconnectAttempts: 4,
        nextRetryMs: null,
        updatedAt: '2026-11-27T18:00:00Z'
      })
    })
    expect(result.current.shellMode).toBe('launcher')
    expect(result.current.status).toBe('connecting')

    act(() => {
      applyConnectionStateSnapshot({
        status: 'error',
        activeConnection: null,
        connections: [],
        attemptId: 1,
        lastError: { category: 'credentials', message: 'Access denied' },
        inFlightQueries: 0,
        reconnectAttempt: 0,
        maxReconnectAttempts: 4,
        nextRetryMs: null,
        updatedAt: '2026-11-27T18:00:01Z'
      })
    })
    expect(result.current.shellMode).toBe('launcher')
    expect(result.current.lastError?.category).toBe('credentials')

    act(() => {
      applyConnectionStateSnapshot({
        status: 'lost',
        activeConnection: {
          id: 'ProdAC',
          name: 'ProdAC',
          host: '10.0.0.5',
          port: 3306,
          username: 'acore',
          database: 'acore_world',
          engine: 'azerothcore-335a',
          color: '#20e28e',
          sshEnabled: false,
          sslEnabled: false
        },
        connections: [],
        attemptId: 2,
        lastError: { category: 'network', message: 'Lost connection' },
        inFlightQueries: 0,
        reconnectAttempt: 2,
        maxReconnectAttempts: 4,
        nextRetryMs: 5000,
        updatedAt: '2026-11-27T18:00:02Z'
      })
    })
    expect(result.current.shellMode).toBe('workspace')
    expect(result.current.isServerUnavailable).toBe(true)
    expect(result.current.activeConnection?.name).toBe('ProdAC')
  })

  it('classifies raw driver messages into localizable categories', () => {
    expect(connectionErrorCategoryForMessage('Could not connect: Connection refused (os error 111)')).toBe('network')
    expect(connectionErrorCategoryForMessage('Conexão recusada (os error 111)')).toBe('network')
    expect(connectionErrorCategoryForMessage('Access denied for user')).toBe('credentials')
    expect(connectionErrorCategoryForMessage('Connection timed out')).toBe('timeout')
    expect(connectionErrorCategoryForMessage('something else entirely')).toBe('unknown')
    expect(connectionErrorCategoryKey('network')).toBe('connections.errorCategory.network')
    expect(connectionErrorCategoryKey(null)).toBe('connections.errorCategory.unknown')
  })
})
