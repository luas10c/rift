import type { CSSProperties } from 'react'
import { useEffect, useState, useSyncExternalStore } from 'react'

import { getIconAssetUrls, isTauriRuntime } from '#/bridge/resources'
import { FALLBACK_ITEM_ICON, resolveItemIconUrl } from '#/utils/item-icons'

type ItemIconProps = {
  displayId?: number | string | null
  build?: string
  fallbackUrl?: string | null
  src?: string | null
  size?: number
  alt?: string
  className?: string
  style?: CSSProperties
  draggable?: boolean
}

function normalizeDisplayId(value?: number | string | null): number | undefined {
  if (typeof value === 'number') {
    return Number.isFinite(value) && value > 0 ? Math.trunc(value) : undefined
  }
  if (typeof value === 'string') {
    const trimmed = value.trim()
    if (!trimmed) return undefined
    const parsed = Number(trimmed)
    return Number.isFinite(parsed) && parsed > 0 ? Math.trunc(parsed) : undefined
  }
  return undefined
}

const DEFAULT_BUILD = '12340'
const MAX_RESOLVED_ICON_CACHE = 2000
const resolvedIconCache = new Map<string, string | null>()
const inflightLookups = new Set<string>()
const subscribers = new Set<() => void>()

function setResolvedIconCache(key: string, value: string | null) {
  if (resolvedIconCache.has(key)) {
    resolvedIconCache.delete(key)
  } else if (resolvedIconCache.size >= MAX_RESOLVED_ICON_CACHE) {
    const oldest = resolvedIconCache.keys().next().value
    if (oldest !== undefined) resolvedIconCache.delete(oldest)
  }
  resolvedIconCache.set(key, value)
}

function notifySubscribers() {
  for (const listener of subscribers) {
    listener()
  }
}

function subscribeToIconCache(listener: () => void): () => void {
  subscribers.add(listener)
  return () => {
    subscribers.delete(listener)
  }
}

export function __clearResolvedItemIconCache() {
  resolvedIconCache.clear()
  inflightLookups.clear()
  notifySubscribers()
}

export function ItemIcon({
  displayId,
  build,
  fallbackUrl,
  src,
  size = 36,
  alt = '',
  className = 'size-9 shrink-0 rounded-md border border-(--input-border-color) bg-(--input-background) object-cover',
  style,
  draggable = false
}: ItemIconProps) {
  const normalizedId = normalizeDisplayId(displayId)
  const targetBuild = build?.trim() || DEFAULT_BUILD
  const cacheKey = normalizedId !== undefined ? `${targetBuild}:${normalizedId}` : null

  const resourceUrl = useSyncExternalStore(
    subscribeToIconCache,
    () => (cacheKey ? (resolvedIconCache.get(cacheKey) ?? null) : null),
    () => null
  )

  const [erroredSrc, setErroredSrc] = useState<string | null>(null)

  useEffect(() => {
    if (src || !cacheKey || normalizedId === undefined || !isTauriRuntime()) return
    if (resolvedIconCache.has(cacheKey) || inflightLookups.has(cacheKey)) return

    inflightLookups.add(cacheKey)
    void getIconAssetUrls(targetBuild, [normalizedId])
      .then((map) => {
        setResolvedIconCache(cacheKey, map[String(normalizedId)] || null)
      })
      .catch(() => {
        setResolvedIconCache(cacheKey, null)
      })
      .finally(() => {
        inflightLookups.delete(cacheKey)
        notifySubscribers()
      })
  }, [cacheKey, normalizedId, resourceUrl, src, targetBuild])

  const preferredSrc = src ?? resourceUrl ?? resolveItemIconUrl(fallbackUrl ?? undefined)
  const finalSrc = erroredSrc === preferredSrc ? FALLBACK_ITEM_ICON : preferredSrc

  return (
    <img
      src={finalSrc}
      alt={alt}
      width={size}
      height={size}
      loading="lazy"
      decoding="async"
      draggable={draggable}
      onError={() => {
        if (finalSrc !== FALLBACK_ITEM_ICON) {
          setErroredSrc(preferredSrc)
        }
      }}
      style={style}
      className={className}
    />
  )
}
