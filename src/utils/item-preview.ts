import { executeQuery } from '#/bridge/database'
import { buildItemFullRowQuery, itemRowToFormValues, type EngineId } from '#/engines'
import { subscribeDatabaseMutations } from '#/state/database-mutations'
import { parseWowColorName } from '#/utils/wow-color'

/**
 * Item lookup preview used by the ItemEntryField molecule.
 * Resolves an entry against `item_template` once per session and caches the
 * result process-wide (invalidated automatically when a SQL mutation runs).
 */

export type FoundItemPreview = {
  entry: number
  displayId: number
  /** Raw name as stored (may contain WoW color escapes — parse with parseWowColorName). */
  name: string
  quality: string
  classId: string
  subclass: string
  itemLevel: string
  requiredLevel: string
  sellPrice: string
}

export type ItemPreviewResult = FoundItemPreview | 'missing'

const previewCache = new Map<string, ItemPreviewResult>()
const inflight = new Map<string, Promise<ItemPreviewResult>>()

function cacheKey(engine: EngineId, entry: number): string {
  return `${engine}:${entry}`
}

/** Test/maintenance helper: clears the process-wide preview cache. */
export function __clearPreviewCache(): void {
  previewCache.clear()
  inflight.clear()
}

subscribeDatabaseMutations(() => {
  __clearPreviewCache()
})

/** Drops a single cache entry so the next fetch hits the database again. */
export function __invalidatePreview(engine: EngineId, entry: number): void {
  previewCache.delete(cacheKey(engine, entry))
}

export async function fetchItemPreview(
  engine: EngineId,
  entry: number
): Promise<ItemPreviewResult> {
  const key = cacheKey(engine, entry)
  const cached = previewCache.get(key)
  if (cached !== undefined) return cached

  const pending = inflight.get(key)
  if (pending) return pending

  const request = (async (): Promise<ItemPreviewResult> => {
    const { sql, values } = buildItemFullRowQuery(engine, entry)
    const result = await executeQuery({ query: sql, values, limit: 1 })
    if (result.rows.length === 0) {
      previewCache.set(key, 'missing')
      return 'missing'
    }
    const form = itemRowToFormValues(result.columns, result.rows[0], engine)
    const preview = buildFoundPreview(entry, form)
    previewCache.set(key, preview)
    return preview
  })()

  inflight.set(key, request)
  try {
    return await request
  } finally {
    inflight.delete(key)
  }
}

export function buildFoundPreview(
  entry: number,
  form: Record<string, string>
): FoundItemPreview {
  const displayId = Number(form.displayid)
  const sellPrice = Number(form.sellprice)
  return {
    entry,
    displayId: Number.isFinite(displayId) ? displayId : 0,
    name: form.name ?? '',
    quality: form.quality ?? '',
    classId: form.class ?? '',
    subclass: form.subclass ?? '',
    itemLevel: form.itemlevel ?? '',
    requiredLevel: form.requiredlevel ?? '',
    sellPrice: Number.isFinite(sellPrice) ? String(Math.max(0, Math.trunc(sellPrice))) : '0'
  }
}

/** WoW class ids → English labels (client constants, stable across AC/TC/SF). */
const CLASS_LABELS: Record<string, string> = {
  '0': 'Consumable',
  '1': 'Container',
  '2': 'Weapon',
  '3': 'Gem',
  '4': 'Armor',
  '5': 'Reagent',
  '6': 'Projectile',
  '7': 'Trade Goods',
  '9': 'Recipe',
  '11': 'Quiver',
  '12': 'Quest',
  '13': 'Key',
  '15': 'Miscellaneous',
  '16': 'Glyph',
  '17': 'Battle Pet'
}

export function classLabelFromValue(value: string | null | undefined): string {
  if (!value) return '—'
  return CLASS_LABELS[value] ?? value
}

/** Splits a stored name into display text and the embedded WoW color escape, if any. */
export function displayNameFrom(preview: FoundItemPreview): { text: string, color: string | null } {
  const raw = preview.name?.trim()
  if (!raw) return { text: `Item ${preview.entry}`, color: null }
  const parsed = parseWowColorName(raw)
  return { text: parsed.text.trim() || `Item ${preview.entry}`, color: parsed.color }
}

/** Formats a copper amount as WoW money (e.g. "12g 34s 56c"). */
export function formatWowMoney(copperInput: string | number | null | undefined): string {
  const copper = typeof copperInput === 'number' ? copperInput : Number(copperInput)
  if (!Number.isFinite(copper) || copper < 0) return '0c'
  const total = Math.trunc(copper)
  const gold = Math.floor(total / 10_000)
  const silver = Math.floor((total % 10_000) / 100)
  const remainder = total % 100
  const parts: Array<string> = []
  if (gold > 0) parts.push(`${gold}g`)
  if (gold > 0 || silver > 0) parts.push(`${silver}s`)
  parts.push(`${remainder}c`)
  return parts.join(' ')
}
