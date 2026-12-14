import type { Mock } from 'vitest'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { getTauriMocks } from '~/mocks/tauri'

import trinitycoreSpec from '../../src-tauri/src/extension/builtin/engine-trinitycore-335a/engine.json'
import skyfireSpec from '../../src-tauri/src/extension/builtin/engine-skyfire-548/engine.json'

async function freshSync() {
  const mod = await import('#/bridge/extension-engines')
  const registry = await import('#/engines/registry')
  return { ...mod, registry }
}

const mkSpec = () => ({
  specVersion: 1,
  id: 'thirdparty-100',
  label: 'Third Party 1.0',
  shortLabel: 'TP',
  description: 'Test engine',
  build: '100',
  tables: {
    item_template: {
      verifiedColumn: 'VerifiedBuild',
      scriptName: { mode: 'column', expression: '`i`.`ScriptName`' },
      scriptOnly: '`i`.`ScriptName` <> \'\'',
      selectColumns: ['entry', 'name'],
      writeExcludedKeys: [],
      formDropKeys: [],
      formDropPatterns: ['^stat_unk[12]_[0-9]+$'],
      formAliases: { wdbverified: 'verifiedbuild' }
    },
    quest_template: {
      verifiedColumn: 'VerifiedBuild',
      listing: {
        id: 'ID',
        logTitle: 'LogTitle',
        questLevel: 'QuestLevel',
        minLevel: 'MinLevel',
        questType: 'QuestType',
        sortId: 'QuestSortID',
        rewardMoney: 'RewardMoney',
        nextQuest: 'RewardNextQuest'
      },
      formAliases: { wdbverified: 'verifiedbuild' },
      formDropKeys: []
    },
    creature_template: {
      verifiedColumn: 'VerifiedBuild',
      faction: 'single',
      scriptName: { mode: 'column', expression: '`i`.`ScriptName`' },
      scriptOnly: '`i`.`ScriptName` <> \'\'',
      aiOnly: '`i`.`AIName` <> \'\'',
      selectColumns: ['entry', 'name'],
      formAliases: { wdbverified: 'verifiedbuild' }
    },
    gameobject_template: {
      verifiedColumn: 'VerifiedBuild',
      listing: {
        entry: 'entry',
        name: 'name',
        type: 'type',
        displayId: 'displayId',
        size: 'size',
        aiName: 'AIName',
        scriptName: 'ScriptName'
      },
      scriptName: { mode: 'column', expression: '`i`.`ScriptName`' },
      scriptOnly: '`i`.`ScriptName` <> \'\'',
      formAliases: { wdbverified: 'verifiedbuild' }
    }
  }
})

function mockInvoke(handler: (cmd: string, args?: Record<string, unknown>) => unknown): Mock {
  const mocks = getTauriMocks()
  mocks.invoke.mockImplementation(async (cmd: string, args?: Record<string, unknown>) => handler(cmd, args))
  return mocks.invoke
}

describe('syncEngineExtensions', () => {
  beforeEach(() => {
    vi.resetModules()
  })

  it('registers only the engines returned by the backend (disabled builtin absent)', async () => {
    mockInvoke((cmd) => {
      if (cmd === 'list_engine_specs') {
        return [
          { extensionId: 'rift.engine-trinitycore-335a', builtin: true, spec: trinitycoreSpec, locales: null, error: null }
        ]
      }
      throw new Error(`unexpected command: ${cmd}`)
    })

    const { syncEngineExtensions, registry } = await freshSync()
    const result = await syncEngineExtensions()

    expect(registry.listEngines().map((spec) => spec.id)).toEqual(['trinitycore-335a'])
    expect(result.registered).toBe(1)
    expect(result.errors).toEqual([])
  })

  it('registers a valid non-builtin engine extension', async () => {
    const spec = mkSpec()
    mockInvoke((cmd) => {
      if (cmd === 'list_engine_specs') {
        return [
          { extensionId: 'keira.thirdparty-100', builtin: false, spec, locales: null, error: null }
        ]
      }
      throw new Error(`unexpected command: ${cmd}`)
    })

    const { syncEngineExtensions, registry } = await freshSync()
    const result = await syncEngineExtensions()

    expect(result.registered).toBe(1)
    expect(registry.getEngineSpec('thirdparty-100')?.build).toBe('100')
    expect(result.errors).toEqual([])
  })

  it('records an activation error for a conflicting id, builtin wins', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    try {
      const spec = { ...mkSpec(), id: 'skyfire-548' }
      mockInvoke((cmd) => {
        if (cmd === 'list_engine_specs') {
          return [
            { extensionId: 'rift.engine-skyfire-548', builtin: true, spec: skyfireSpec, locales: null, error: null },
            { extensionId: 'evil.engine-skyfire-548', builtin: false, spec, locales: null, error: null }
          ]
        }
        throw new Error(`unexpected command: ${cmd}`)
      })

      const { syncEngineExtensions, registry } = await freshSync()
      await syncEngineExtensions()

      expect(registry.getEngineSpec('skyfire-548')?.label).toBe('SkyFire 5.4.8 (18414)')
      expect(result_errors_has(registry.getEngineActivationErrors(), 'evil.engine-skyfire-548')).toBe(true)
      expect(errorSpy).toHaveBeenCalledTimes(1)
    } finally {
      errorSpy.mockRestore()
    }
  })

  it('records an activation error for a broken spec entry', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    try {
      mockInvoke((cmd) => {
        if (cmd === 'list_engine_specs') {
          return [
            { extensionId: 'keira.broken-100', builtin: false, spec: null, locales: null, error: 'extension does not contribute any engine' }
          ]
        }
        throw new Error(`unexpected command: ${cmd}`)
      })

      const { syncEngineExtensions } = await freshSync()
      const result = await syncEngineExtensions()

      expect(result.registered).toBe(0)
      expect(result.errors).toHaveLength(1)
      expect(result.errors[0].extensionId).toBe('keira.broken-100')
      expect(errorSpy).toHaveBeenCalledTimes(1)
    } finally {
      errorSpy.mockRestore()
    }
  })

  it('re-sync drops engines removed from the list', async () => {
    const spec = mkSpec()
    let entries: unknown[] = [
      { extensionId: 'keira.thirdparty-100', builtin: false, spec, locales: null, error: null }
    ]
    mockInvoke((cmd) => {
      if (cmd === 'list_engine_specs') return entries
      throw new Error(`unexpected command: ${cmd}`)
    })

    const { syncEngineExtensions, registry } = await freshSync()
    await syncEngineExtensions()
    expect(registry.getEngineSpec('thirdparty-100')?.id).toBe('thirdparty-100')

    entries = []
    await syncEngineExtensions()
    expect(registry.getEngineSpec('thirdparty-100')).toBeNull()
    expect(registry.listEngines()).toEqual([])
  })
})

function result_errors_has(
  errors: Array<{ extensionId: string }>,
  extensionId: string
): boolean {
  return errors.some((error) => error.extensionId === extensionId)
}
