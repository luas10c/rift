import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { SharedDbcData, SpellFileRecord } from '#/bridge/resources'

const mocks = vi.hoisted(() => ({
  getSpellRecord: vi.fn(),
  getSharedDbcData: vi.fn(),
  getSpellIndex: vi.fn(),
  getEnchantmentRecord: vi.fn(),
  getItemSetRecord: vi.fn()
}))

vi.mock('#/bridge/resources', () => ({
  getSpellRecord: (...args: unknown[]) => mocks.getSpellRecord(...args),
  getSharedDbcData: (...args: unknown[]) => mocks.getSharedDbcData(...args),
  getSpellIndex: (...args: unknown[]) => mocks.getSpellIndex(...args),
  getEnchantmentRecord: (...args: unknown[]) => mocks.getEnchantmentRecord(...args),
  getItemSetRecord: (...args: unknown[]) => mocks.getItemSetRecord(...args),
  spellIconAssetUrl: (path?: string | null) => path ?? null
}))

import {
  __getDbcCacheStats,
  acquireEnchantment,
  acquireItemSet,
  acquireSpell,
  getSharedDbcData,
  getSpellIndex,
  releaseEnchantment,
  releaseItemSet,
  releaseSpell,
  resetDbcCaches
} from '#/state/dbc-records'

const BUILD = '12340'
const LANG = 'en-US'

const emptyShared: SharedDbcData = {
  castTimes: {},
  ranges: {},
  durations: {},
  radii: {},
  spellIcons: {}
}

function spellRecord(
  overrides: Partial<SpellFileRecord> & { id: number }
): SpellFileRecord {
  return {
    name: { enUs: `Spell ${overrides.id}` },
    effectBasePoints: [0, 0, 0],
    effectDieSides: [0, 0, 0],
    effectRadiusIndex: [0, 0, 0],
    effectAmplitude: [0, 0, 0],
    effectChainTarget: [0, 0, 0],
    source: 'dbc',
    ...overrides
  }
}

function deferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((res) => {
    resolve = res
  })
  return { promise, resolve }
}

describe('dbc record cache (acquire/release)', () => {
  beforeEach(() => {
    resetDbcCaches()
    Object.values(mocks).forEach((fn) => fn.mockReset())
    mocks.getSharedDbcData.mockResolvedValue(emptyShared)
  })

  it('acquiring the same spell twice performs a single fetch', async () => {
    mocks.getSpellRecord.mockResolvedValue(spellRecord({ id: 133, name: { enUs: 'Fireball' } }))

    const [first, second] = await Promise.all([
      acquireSpell(BUILD, LANG, 133),
      acquireSpell(BUILD, LANG, 133)
    ])

    expect(first?.name).toBe('Fireball')
    expect(second).toBe(first)
    expect(mocks.getSpellRecord).toHaveBeenCalledTimes(1)
    expect(mocks.getSharedDbcData).toHaveBeenCalledTimes(1)
    expect(__getDbcCacheStats().spells).toBe(1)

    releaseSpell(BUILD, LANG, 133)
    expect(__getDbcCacheStats().spells).toBe(1)

    const third = await acquireSpell(BUILD, LANG, 133)
    expect(third).toBe(first)
    expect(mocks.getSpellRecord).toHaveBeenCalledTimes(1)

    releaseSpell(BUILD, LANG, 133)
    releaseSpell(BUILD, LANG, 133)
    expect(__getDbcCacheStats().spells).toBe(0)
  })

  it('releasing to zero evicts; the next acquire refetches', async () => {
    mocks.getSpellRecord.mockResolvedValue(spellRecord({ id: 133 }))

    await acquireSpell(BUILD, LANG, 133)
    releaseSpell(BUILD, LANG, 133)
    expect(__getDbcCacheStats().spells).toBe(0)

    await acquireSpell(BUILD, LANG, 133)
    expect(mocks.getSpellRecord).toHaveBeenCalledTimes(2)

    releaseSpell(BUILD, LANG, 133)
  })

  it('release during loading does not repopulate the cache', async () => {
    const pending = deferred<SpellFileRecord>()
    mocks.getSpellRecord
      .mockImplementationOnce(() => pending.promise)
      .mockResolvedValue(spellRecord({ id: 133 }))

    const acquiring = acquireSpell(BUILD, LANG, 133)
    releaseSpell(BUILD, LANG, 133)
    pending.resolve(spellRecord({ id: 133 }))
    await acquiring

    expect(__getDbcCacheStats().spells).toBe(0)

    await acquireSpell(BUILD, LANG, 133)
    expect(mocks.getSpellRecord).toHaveBeenCalledTimes(2)
    expect(__getDbcCacheStats().spells).toBe(1)

    releaseSpell(BUILD, LANG, 133)
  })

  it('language switch keeps entries separate and releasing the old language evicts only it', async () => {
    mocks.getSpellRecord.mockImplementation(
      async () =>
        spellRecord({
          id: 133,
          name: { enUs: 'Fireball', ptBr: 'Bola de Fogo' },
          description: { enUs: 'Hurls fire.', ptBr: 'Arremessa fogo.' }
        })
    )

    const pt = await acquireSpell(BUILD, 'pt-BR', 133)
    const en = await acquireSpell(BUILD, 'en-US', 133)
    expect(pt?.name).toBe('Bola de Fogo')
    expect(pt?.description).toBe('Arremessa fogo.')
    expect(en?.name).toBe('Fireball')
    expect(en?.description).toBe('Hurls fire.')
    expect(__getDbcCacheStats().spells).toBe(2)

    releaseSpell(BUILD, 'pt-BR', 133)
    expect(__getDbcCacheStats().spells).toBe(1)

    const ptAgain = await acquireSpell(BUILD, 'pt-BR', 133)
    expect(ptAgain?.name).toBe('Bola de Fogo')
    expect(mocks.getSpellRecord).toHaveBeenCalledTimes(3)

    releaseSpell(BUILD, 'en-US', 133)
    releaseSpell(BUILD, 'pt-BR', 133)
    expect(__getDbcCacheStats().spells).toBe(0)
  })

  it('acquire/release cycle works for enchantments and item sets', async () => {
    mocks.getEnchantmentRecord.mockResolvedValue('+3 Stamina')
    mocks.getItemSetRecord.mockResolvedValue('Some Set')

    const enchant = await acquireEnchantment(BUILD, LANG, 250)
    const itemSet = await acquireItemSet(BUILD, LANG, 500)
    expect(enchant).toBe('+3 Stamina')
    expect(itemSet).toBe('Some Set')
    expect(__getDbcCacheStats().enchantments).toBe(1)
    expect(__getDbcCacheStats().itemSets).toBe(1)

    releaseEnchantment(BUILD, LANG, 250)
    releaseItemSet(BUILD, LANG, 500)
    expect(__getDbcCacheStats().enchantments).toBe(0)
    expect(__getDbcCacheStats().itemSets).toBe(0)

    await acquireEnchantment(BUILD, LANG, 250)
    expect(mocks.getEnchantmentRecord).toHaveBeenCalledTimes(2)
    releaseEnchantment(BUILD, LANG, 250)
  })

  it('loads the spell index and shared maps once per build/lang', async () => {
    mocks.getSpellIndex.mockResolvedValue({ 133: { name: 'Fireball' } })
    mocks.getSharedDbcData.mockResolvedValue({
      ...emptyShared,
      durations: { 1: 4000 }
    })

    const first = await getSpellIndex(BUILD, LANG)
    const second = await getSpellIndex(BUILD, LANG)
    expect(first).toBe(second)
    expect(mocks.getSpellIndex).toHaveBeenCalledTimes(1)

    await getSharedDbcData(BUILD)
    await getSharedDbcData(BUILD)
    expect(mocks.getSharedDbcData).toHaveBeenCalledTimes(1)
  })

  it('interpolates cross-spell references from acquired referenced records', async () => {
    mocks.getSharedDbcData.mockResolvedValue({
      castTimes: {},
      ranges: {},
      durations: { 1: 10000 },
      radii: { 18: 15 },
      spellIcons: {}
    })
    const records: Record<number, SpellFileRecord> = {
      71903: spellRecord({
        id: 71903,
        name: { enUs: 'Shadowmourne' },
        description: {
          enUs:
            'Bonus $71905s1, $71905u fragments, $71904s1 damage in $71904a1 yards, $73422s1 strength for $73422d.'
        }
      }),
      71905: spellRecord({
        id: 71905,
        effectBasePoints: [29, 0, 0],
        effectDieSides: [1, 0, 0],
        procCharges: 10
      }),
      71904: spellRecord({
        id: 71904,
        effectBasePoints: [1899, 0, 0],
        effectDieSides: [201, 0, 0],
        effectRadiusIndex: [18, 0, 0]
      }),
      73422: spellRecord({
        id: 73422,
        effectBasePoints: [269, 0, 0],
        effectDieSides: [1, 0, 0],
        durationIndex: 1
      })
    }
    mocks.getSpellRecord.mockImplementation(
      async (_engine: unknown, _build: unknown, _lang: unknown, spellId: unknown) =>
        records[spellId as number] ?? null
    )

    const spell = await acquireSpell(BUILD, LANG, 71903)

    expect(spell?.description).toBe(
      'Bonus 30, 10 fragments, 1900 to 2100 damage in 15 yards, 270 strength for 10 sec.'
    )
    // Referenced raw records were released after interpolation; only the
    // acquired main spell remains cached.
    expect(__getDbcCacheStats().spells).toBe(1)
    expect(__getDbcCacheStats().rawSpells).toBe(0)

    releaseSpell(BUILD, LANG, 71903)
    expect(__getDbcCacheStats().spells).toBe(0)
  })
})
