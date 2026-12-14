import { spellIconAssetUrl, type ResolvedSpellTooltip } from '#/bridge/resources'
import { iconBuildForEngine, type EngineId } from '#/engines'
import { subscribeDatabaseMutations } from '#/state/database-mutations'
import { acquireSpell, releaseSpell, resetDbcCaches } from '#/state/dbc-records'

export type FoundSpellPreview = {
  spellId: number
  name: string
  rank: string | null
  description: string | null
  auraDescription: string | null
  iconName: string | null
  iconUrl: string | null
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
  source: 'dbc' | 'db'
}

function toFoundSpellPreview(spell: ResolvedSpellTooltip): FoundSpellPreview {
  return {
    spellId: spell.spellId,
    name: spell.name,
    rank: spell.rank,
    description: spell.description,
    auraDescription: spell.auraDescription,
    iconName: spell.iconName,
    iconUrl: spellIconAssetUrl(spell.iconPath),
    castTimeMs: spell.castTimeMs,
    cooldownMs: spell.cooldownMs,
    rangeMin: spell.rangeMin,
    rangeMax: spell.rangeMax,
    powerType: spell.powerType,
    manaCost: spell.manaCost,
    manaCostPercentage: spell.manaCostPercentage,
    schoolMask: spell.schoolMask,
    durationMs: spell.durationMs,
    radius: spell.radius,
    procChance: spell.procChance,
    procCharges: spell.procCharges,
    source: spell.source
  }
}

/**
 * Acquires a spell preview for display. The returned `release` decrements
 * the refcount; at zero the record is unloaded from memory. Callers must
 * invoke `release` on unmount, when switching to another spell/language,
 * or when the preview is otherwise no longer displayed.
 */
export async function acquireSpellPreview(
  engine: EngineId,
  spellId: number,
  lang?: string
): Promise<{ spell: FoundSpellPreview | null, release: () => void }> {
  if (!Number.isInteger(spellId) || spellId <= 0) {
    return { spell: null, release: () => {} }
  }
  const build = iconBuildForEngine(engine)
  const effLang = lang ?? 'en-US'
  const resolved = await acquireSpell(build, effLang, spellId)
  let released = false
  return {
    spell: resolved ? toFoundSpellPreview(resolved) : null,
    release: () => {
      if (released) return
      released = true
      releaseSpell(build, effLang, spellId)
    }
  }
}

export function clearSpellPreviewCache(): void {
  resetDbcCaches()
}

subscribeDatabaseMutations(() => {
  clearSpellPreviewCache()
})
