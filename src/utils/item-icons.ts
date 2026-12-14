import fallbackItemIcon from '#/assets/icons/inv_misc_questionmark.png'
import { getIconAssetUrls } from '#/bridge/resources'

export const FALLBACK_ITEM_ICON = fallbackItemIcon

export function resolveItemIconUrl(url?: string | null): string {
  return url && url.length > 0 ? url : FALLBACK_ITEM_ICON
}

/**
 * Process-wide cache for icon data URLs, keyed by `build:displayId`.
 * Hits are kept forever; misses (icon not downloaded yet) are kept for
 * NEGATIVE_CACHE_TTL_MS only, so a search before a pack finished
 * downloading doesn't permanently hide icons acquired afterwards.
 */
const NEGATIVE_CACHE_TTL_MS = 60_000

type CacheEntry = { value: string | null, at: number }

const cache = new Map<string, CacheEntry>()

function cacheKey(build: string, displayId: number): string {
  return `${build}:${displayId}`
}

function readCache(build: string, displayId: number): string | null | undefined {
  const entry = cache.get(cacheKey(build, displayId))
  if (!entry) return undefined
  if (entry.value === null && Date.now() - entry.at > NEGATIVE_CACHE_TTL_MS) {
    cache.delete(cacheKey(build, displayId))
    return undefined
  }
  return entry.value
}

/**
 * Returns the icons for the requested displayIds, fetching the missing ones
 * in a single batch IPC call. Missing icons stay cached (per build) for
 * NEGATIVE_CACHE_TTL_MS before being retried.
 */
export async function loadIcons(
  build: string,
  displayIds: number[]
): Promise<Record<number, string>> {
  const unique = [...new Set(displayIds.filter((id) => Number.isFinite(id) && id > 0))]
  const missing = unique.filter((id) => readCache(build, id) === undefined)

  if (missing.length > 0) {
    try {
      const urls = await getIconAssetUrls(build, missing)
      const now = Date.now()
      for (const id of missing) {
        cache.set(cacheKey(build, id), { value: urls?.[String(id)] ?? null, at: now })
      }
    } catch (error) {
      // Leave misses uncached — a transient IPC failure shouldn't poison the
      // cache, so the next render retries the fetch.
      console.error('get_icon_paths failed', error)
      return collectCached(build, unique)
    }
  }

  return collectCached(build, unique)
}

function collectCached(build: string, ids: number[]): Record<number, string> {
  const out: Record<number, string> = {}
  for (const id of ids) {
    const value = readCache(build, id)
    if (value) out[id] = value
  }
  return out
}

/** Test/maintenance helper: clears the process-wide cache. */
export function __clearIconCache(): void {
  cache.clear()
}
