import {
  getEnchantmentRecord,
  getItemNameDescription,
  getItemSetRecord,
  getSharedDbcData as fetchSharedDbcData,
  getSpellIndex as fetchSpellIndex,
  getSpellRecord,
  type ItemNameDescriptionRecord,
  type ResolvedSpellTooltip,
  type SharedDbcData,
  type SpellFileRecord,
  type SpellIndexEntry
} from '#/bridge/resources'
import {
  extractCrossSpellRefIds,
  interpolateSpellDescription,
  pickLocalizedText,
  type SpellInterpolationCtx,
  type SpellRefMeta
} from '#/utils/spell-format'

/**
 * Refcounted cache for per-file generated DBC records.
 *
 * `acquire*` increments the refcount for `build:lang:id` and returns the
 * record (sharing a single in-flight request between concurrent acquirers).
 * `release*` decrements; at zero the entry is evicted from memory. If a
 * release to zero happens while loading, the result is discarded on arrival
 * instead of repopulating the cache. The shared maps and the per-language
 * spell index are loaded once per build/lang and are not refcounted.
 */

type CacheEntry<T> = {
  refs: number
  promise?: Promise<T | null>
  data?: T | null
}

function createRefCache<T>(loader: (build: string, lang: string, id: number) => Promise<T | null>) {
  const entries = new Map<string, CacheEntry<T>>()
  const keyOf = (build: string, lang: string, id: number) => `${build}:${lang}:${id}`

  async function acquire(build: string, lang: string, id: number): Promise<T | null> {
    const key = keyOf(build, lang, id)
    let entry = entries.get(key)
    if (!entry) {
      entry = { refs: 0 }
      entries.set(key, entry)
    }
    entry.refs += 1
    const cached = entry.data
    if (cached !== undefined) return cached
    let pending = entry.promise
    if (!pending) {
      const current = entry
      pending = (async () => {
        try {
          const data = await loader(build, lang, id)
          if (entries.get(key) === current && current.refs > 0) {
            current.data = data
          }
          return data
        } finally {
          if (entries.get(key) === current) current.promise = undefined
        }
      })()
      current.promise = pending
    }
    return pending
  }

  function release(build: string, lang: string, id: number) {
    const key = keyOf(build, lang, id)
    const entry = entries.get(key)
    if (!entry) return
    entry.refs = Math.max(0, entry.refs - 1)
    if (entry.refs === 0) entries.delete(key)
  }

  return {
    acquire,
    release,
    clearAll: () => entries.clear(),
    size: () => entries.size
  }
}

const indexCache = new Map<string, Promise<Record<string, SpellIndexEntry>>>()
const sharedCache = new Map<string, Promise<SharedDbcData>>()

export function getSpellIndex(build: string, lang: string): Promise<Record<string, SpellIndexEntry>> {
  const key = `${build}:${lang}`
  let pending = indexCache.get(key)
  if (!pending) {
    pending = (async () => {
      try {
        return await fetchSpellIndex(build, lang)
      } catch (error) {
        indexCache.delete(key)
        throw error
      }
    })()
    indexCache.set(key, pending)
  }
  return pending
}

export function getSharedDbcData(build: string): Promise<SharedDbcData> {
  let pending = sharedCache.get(build)
  if (!pending) {
    pending = (async () => {
      try {
        return await fetchSharedDbcData(build)
      } catch (error) {
        sharedCache.delete(build)
        throw error
      }
    })()
    sharedCache.set(build, pending)
  }
  return pending
}

type MappedSpell = {
  spellId: number
  name: string
  rank: string | null
  descriptionRaw: string | null
  auraRaw: string | null
  iconName: string | null
  iconPath: string | null
  castTimeMs: number | null
  cooldownMs: number | null
  rangeMin: number | null
  rangeMax: number | null
  powerType: number | null
  manaCost: number | null
  manaCostPercentage: number | null
  schoolMask: number | null
  durationMs: number | null
  radius: number | null
  procChance: number | null
  procCharges: number | null
  effectBasePoints: [number, number, number]
  effectDieSides: [number, number, number]
  effectAmplitude: [number, number, number]
  effectChainTarget: [number, number, number]
  source: 'dbc' | 'db'
}

function triple(values?: ReadonlyArray<number | undefined> | null): [number, number, number] {
  return [values?.[0] ?? 0, values?.[1] ?? 0, values?.[2] ?? 0]
}

function mapSpellRecord(record: SpellFileRecord, shared: SharedDbcData, lang: string): MappedSpell {
  const name = pickLocalizedText(record.name, lang) || `Spell #${record.id}`
  const rankRaw = pickLocalizedText(record.rank, lang)
  const range
    = record.rangeIndex && record.rangeIndex > 0 ? shared.ranges[String(record.rangeIndex)] : undefined
  const radiusIndex = (record.effectRadiusIndex ?? []).find((value) => value !== undefined && value > 0)
  return {
    spellId: record.id,
    name,
    rank: rankRaw && rankRaw.trim() !== '' ? rankRaw : null,
    descriptionRaw: pickLocalizedText(record.description, lang),
    auraRaw: pickLocalizedText(record.auraDescription, lang),
    iconName: record.iconName ?? null,
    iconPath: record.iconPath ?? null,
    castTimeMs:
      record.castingTimeIndex && record.castingTimeIndex > 0
        ? shared.castTimes[String(record.castingTimeIndex)] ?? null
        : null,
    cooldownMs: record.recoveryTime && record.recoveryTime > 0 ? record.recoveryTime : null,
    rangeMin: range ? range[0] : null,
    rangeMax: range ? range[1] : null,
    powerType:
      (record.manaCost ?? 0) > 0 || (record.manaCostPercentage ?? 0) > 0
        ? record.powerType ?? 0
        : null,
    manaCost: record.manaCost && record.manaCost > 0 ? record.manaCost : null,
    manaCostPercentage:
      record.manaCostPercentage && record.manaCostPercentage > 0 ? record.manaCostPercentage : null,
    schoolMask: record.schoolMask && record.schoolMask > 0 ? record.schoolMask : null,
    durationMs:
      record.durationIndex && record.durationIndex > 0
        ? shared.durations[String(record.durationIndex)] ?? null
        : null,
    radius: radiusIndex ? shared.radii[String(radiusIndex)] ?? null : null,
    procChance: record.procChance && record.procChance > 0 ? record.procChance : null,
    procCharges: record.procCharges && record.procCharges > 0 ? record.procCharges : null,
    effectBasePoints: triple(record.effectBasePoints),
    effectDieSides: triple(record.effectDieSides),
    effectAmplitude: triple(record.effectAmplitude),
    effectChainTarget: triple(record.effectChainTarget),
    source: record.source
  }
}

function toRefMeta(mapped: MappedSpell): SpellRefMeta {
  return {
    description: mapped.descriptionRaw,
    effect1: mapped.effectBasePoints[0],
    effectDieSides1: mapped.effectDieSides[0],
    effect2: mapped.effectBasePoints[1],
    effectDieSides2: mapped.effectDieSides[1],
    effect3: mapped.effectBasePoints[2],
    effectDieSides3: mapped.effectDieSides[2],
    durationMs: mapped.durationMs ?? undefined,
    radius: mapped.radius ?? undefined,
    charges: mapped.procCharges ?? undefined
  }
}

function toInterpolationCtx(
  mapped: MappedSpell,
  referencedSpells: Record<number, SpellRefMeta>
): SpellInterpolationCtx {
  return {
    ...toRefMeta(mapped),
    tickMs: mapped.effectAmplitude.find((value) => value > 0),
    procChance: mapped.procChance ?? undefined,
    chainTargets: mapped.effectChainTarget.find((value) => value > 0),
    referencedSpells
  }
}

function engineForBuild(build: string): string {
  return build === '18414' ? 'skyfire-548' : 'azerothcore-335a'
}

const EMPTY_SHARED: SharedDbcData = {
  castTimes: {},
  ranges: {},
  durations: {},
  radii: {},
  spellIcons: {}
}

const rawSpellCache = createRefCache<MappedSpell>(async (build, lang, id) => {
  const record = await getSpellRecord(engineForBuild(build), build, lang, id)
  if (!record) return null
  const shared = await getSharedDbcData(build).catch(() => EMPTY_SHARED)
  return mapSpellRecord(record, shared ?? EMPTY_SHARED, lang)
})

const spellCache = createRefCache<ResolvedSpellTooltip>(async (build, lang, id) => {
  const raw = await rawSpellCache.acquire(build, lang, id)
  if (!raw) return null
  try {
    const refIds = extractCrossSpellRefIds(raw.descriptionRaw, raw.auraRaw).filter(
      (refId) => refId !== id
    )
    const referencedSpells: Record<number, SpellRefMeta> = {}
    try {
      await Promise.all(
        refIds.map(async (refId) => {
          const ref = await rawSpellCache.acquire(build, lang, refId)
          if (ref) referencedSpells[refId] = toRefMeta(ref)
        })
      )
    } finally {
      for (const refId of refIds) rawSpellCache.release(build, lang, refId)
    }

    const ctx = toInterpolationCtx(raw, referencedSpells)
    const description = raw.descriptionRaw
      ? interpolateSpellDescription(raw.descriptionRaw, ctx, lang) || null
      : null
    const interpolatedAura = raw.auraRaw
      ? interpolateSpellDescription(raw.auraRaw, ctx, lang)
      : null
    const auraDescription
      = interpolatedAura && interpolatedAura !== description ? interpolatedAura : null

    return {
      spellId: raw.spellId,
      name: raw.name,
      rank: raw.rank,
      description,
      auraDescription,
      iconName: raw.iconName,
      iconPath: raw.iconPath,
      castTimeMs: raw.castTimeMs,
      cooldownMs: raw.cooldownMs,
      rangeMin: raw.rangeMin,
      rangeMax: raw.rangeMax,
      powerType: raw.powerType,
      manaCost: raw.manaCost,
      manaCostPercentage: raw.manaCostPercentage,
      schoolMask: raw.schoolMask,
      durationMs: raw.durationMs,
      radius: raw.radius,
      procChance: raw.procChance,
      procCharges: raw.procCharges,
      source: raw.source
    }
  } finally {
    rawSpellCache.release(build, lang, id)
  }
})

const enchantmentCache = createRefCache<string>(async (build, lang, id) => {
  const text = await getEnchantmentRecord(build, lang, id)
  return text && text.trim() !== '' ? text : null
})

const itemSetCache = createRefCache<string>(async (build, lang, id) => {
  const text = await getItemSetRecord(build, lang, id)
  return text && text.trim() !== '' ? text : null
})

const itemNameDescriptionCache = createRefCache<ItemNameDescriptionRecord>(async (build, lang, id) => {
  if (build !== '18414' || id <= 0) return null
  const record = await getItemNameDescription(build, lang, id)
  return record && record.text.trim() !== '' ? record : null
})

export const acquireSpell = spellCache.acquire
export const releaseSpell = spellCache.release
export const acquireEnchantment = enchantmentCache.acquire
export const releaseEnchantment = enchantmentCache.release
export const acquireItemSet = itemSetCache.acquire
export const releaseItemSet = itemSetCache.release
export const acquireItemNameDescription = itemNameDescriptionCache.acquire
export const releaseItemNameDescription = itemNameDescriptionCache.release

/** Clears all in-memory DBC record caches (database mutations, tests). */
export function resetDbcCaches(): void {
  spellCache.clearAll()
  rawSpellCache.clearAll()
  enchantmentCache.clearAll()
  itemSetCache.clearAll()
  itemNameDescriptionCache.clearAll()
  indexCache.clear()
  sharedCache.clear()
}

if (typeof window !== 'undefined') {
  // Manual QA hook: inspect refcounted cache sizes from the devtools console.
  ;(window as unknown as { __dbcCacheStats?: () => ReturnType<typeof __getDbcCacheStats> }).__dbcCacheStats
    = () => __getDbcCacheStats()
}

/** Cache sizes for QA/diagnostics (records currently held in memory). */
export function __getDbcCacheStats(): {
  spells: number
  rawSpells: number
  enchantments: number
  itemSets: number
  itemNameDescriptions: number
  indexes: number
  shared: number
} {
  return {
    spells: spellCache.size(),
    rawSpells: rawSpellCache.size(),
    enchantments: enchantmentCache.size(),
    itemSets: itemSetCache.size(),
    itemNameDescriptions: itemNameDescriptionCache.size(),
    indexes: indexCache.size,
    shared: sharedCache.size
  }
}
