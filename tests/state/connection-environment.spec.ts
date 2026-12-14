import { beforeEach, describe, expect, it } from 'vitest'

import { setActiveConnection, clearActiveConnection } from '#/state/connection'
import {
  getConnectionEnvironment,
  isProductionEnvironment,
  setConnectionEnvironment
} from '#/state/connection-environment'

describe('connection environment', () => {
  beforeEach(() => {
    clearActiveConnection()
    window.localStorage.clear()
  })

  it('defaults to development for plain connections', () => {
    setActiveConnection('Local Dev', 'azerothcore-335a')
    expect(getConnectionEnvironment()).toBe('development')
    expect(isProductionEnvironment()).toBe(false)
  })

  it('detects production-like connection names heuristically', () => {
    setActiveConnection('AzerothCore PROD', 'azerothcore-335a')
    expect(isProductionEnvironment()).toBe(true)
  })

  it('honors explicit overrides over the heuristic', () => {
    setActiveConnection('AzerothCore PROD', 'azerothcore-335a')
    setConnectionEnvironment('development')
    expect(isProductionEnvironment()).toBe(false)

    setConnectionEnvironment('production')
    expect(isProductionEnvironment()).toBe(true)
  })
})
