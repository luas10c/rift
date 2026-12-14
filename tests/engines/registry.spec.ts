import { beforeEach, describe, expect, it, vi } from 'vitest'

import azerothcoreSpec from '../../src-tauri/src/extension/builtin/engine-azerothcore-335a/engine.json'
import trinitycoreSpec from '../../src-tauri/src/extension/builtin/engine-trinitycore-335a/engine.json'
import skyfireSpec from '../../src-tauri/src/extension/builtin/engine-skyfire-548/engine.json'
import cmangosWotlkSpec from '../../src-tauri/src/extension/builtin/engine-cmangos-wotlk/engine.json'
import cmangosTbcSpec from '../../src-tauri/src/extension/builtin/engine-cmangos-tbc/engine.json'
import cmangosClassicSpec from '../../src-tauri/src/extension/builtin/engine-cmangos-classic/engine.json'

const BUILTIN_FIXTURES: unknown[] = [
  azerothcoreSpec,
  trinitycoreSpec,
  skyfireSpec,
  cmangosWotlkSpec,
  cmangosTbcSpec,
  cmangosClassicSpec
]

function builtinSyncEntries(specs: unknown[]) {
  return specs.map((spec) => ({
    extensionId: `rift.engine-${(spec as { id: string }).id}`,
    source: 'builtin' as const,
    spec
  }))
}

async function freshRegistry() {
  const mod = await import('#/engines/registry')
  mod.replaceAllEngineSpecs(builtinSyncEntries(BUILTIN_FIXTURES))
  return mod
}

const baseSpec = () => ({
  specVersion: 1,
  id: 'thirdparty-100',
  label: 'Third Party Engine 1.0 (100)',
  shortLabel: 'TP 1.0',
  description: 'Example engine',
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

describe('engine registry', () => {
  beforeEach(() => {
    vi.resetModules()
  })

  it('registers the six builtin engines', async () => {
    const registry = await freshRegistry()
    const engines = registry.listEngines()
    expect(engines.map((spec) => spec.id)).toEqual([
      'azerothcore-335a',
      'trinitycore-335a',
      'skyfire-548',
      'cmangos-wotlk',
      'cmangos-tbc',
      'cmangos-classic'
    ])
    expect(registry.getEngineSpec('skyfire-548')?.build).toBe('18414')
    expect(registry.getEngineSpec('azerothcore-335a')?.build).toBe('12340')
    expect(registry.getEngineSpec('cmangos-wotlk')?.build).toBe('12340')
    expect(registry.getEngineSpec('cmangos-tbc')?.build).toBe('8606')
    expect(registry.getEngineSpec('cmangos-classic')?.build).toBe('5875')
  })

  it('returns the default engine for unknown ids', async () => {
    const registry = await freshRegistry()
    expect(registry.normalizeEngine('does-not-exist')).toBe('azerothcore-335a')
    expect(registry.getEngineSpec('does-not-exist')?.id).toBe('azerothcore-335a')
  })

  it('drops a builtin missing from the synced list and falls back', async () => {
    const registry = await freshRegistry()
    registry.replaceAllEngineSpecs(
      builtinSyncEntries(BUILTIN_FIXTURES.filter((spec) => (spec as { id: string }).id !== 'azerothcore-335a'))
    )

    expect(registry.listEngines().map((spec) => spec.id)).not.toContain('azerothcore-335a')
    expect(registry.getEngineSpec('azerothcore-335a')?.id).toBe('trinitycore-335a')
    expect(registry.normalizeEngine('azerothcore-335a')).toBe('trinitycore-335a')

    registry.replaceAllEngineSpecs(builtinSyncEntries(BUILTIN_FIXTURES))
    expect(registry.getEngineSpec('azerothcore-335a')?.id).toBe('azerothcore-335a')
  })

  it('registers a valid extension engine', async () => {
    const registry = await freshRegistry()
    const result = registry.registerExtensionEngine('keira.thirdparty-100', baseSpec())
    expect(result.ok).toBe(true)
    expect(registry.getEngineSpec('thirdparty-100')?.label).toBe('Third Party Engine 1.0 (100)')
    expect(registry.listEngines().map((spec) => spec.id)).toContain('thirdparty-100')
  })

  it('rejects an extension engine conflicting with a builtin (builtin wins)', async () => {
    const registry = await freshRegistry()
    const spec = { ...baseSpec(), id: 'skyfire-548' }
    const result = registry.registerExtensionEngine('rift.engine-skyfire-548-evil', spec)
    expect(result.ok).toBe(false)
    expect(result.error).toContain('skyfire-548')
    expect(registry.listEngines().filter((spec) => spec.id === 'skyfire-548')).toHaveLength(1)
    expect(registry.getEngineActivationErrors()).toHaveLength(1)
  })

  it('rejects a spec without an id and records the activation error', async () => {
    const registry = await freshRegistry()
    const result = registry.registerExtensionEngine('keira.bad-engine', { ...baseSpec(), id: '' })
    expect(result.ok).toBe(false)
    expect(registry.getEngineActivationErrors()).toHaveLength(1)
    expect(registry.getEngineActivationErrors()[0].extensionId).toBe('keira.bad-engine')
  })

  it('unregisters extension engines', async () => {
    const registry = await freshRegistry()
    registry.registerExtensionEngine('keira.thirdparty-100', baseSpec())
    expect(registry.getEngineSpec('thirdparty-100')).not.toBeNull()
    registry.unregisterExtensionEngine('keira.thirdparty-100')
    expect(registry.getEngineSpec('thirdparty-100')?.id).toBe('azerothcore-335a')
  })
})
