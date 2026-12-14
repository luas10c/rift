import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { ReactComponent as CheckIcon } from '#/assets/check.svg'
import { ReactComponent as ChevronDownIcon } from '#/assets/chevron-down.svg'
import { executeQuery } from '#/bridge/database'
import {
  listExtendedCosts,
  type CurrencyTypeRecord,
  type ExtendedCostCatalog,
  type ExtendedCostRecord
} from '#/bridge/resources'
import { Popover } from '#/components/Popover'
import { Scrollable } from '#/components/Scrollable'
import { SearchField } from '#/components/SearchField'
import { SELECT_TRIGGER_CLASS } from '#/components/SelectField'
import { Tooltip } from '#/components/Tooltip'
import { DEFAULT_ENGINE, iconBuildForEngine, normalizeEngine } from '#/engines'
import { useActiveConnection } from '#/state/connection'
import { cn } from '#/utils/cn'
import { loadIcons, resolveItemIconUrl } from '#/utils/item-icons'
import { qualityColorFromValue } from '#/utils/item-quality'

type ItemMiniInfo = {
  entry: number
  name: string
  quality: string
  displayId: number
}

type ExtendedCostFilter = 'all' | 'items' | 'honor' | 'arena' | 'currencies'

const catalogCache = new Map<string, Promise<ExtendedCostCatalog>>()
const itemMiniCache = new Map<string, ItemMiniInfo>()

function getCachedExtendedCostCatalog(build: string, lang: string): Promise<ExtendedCostCatalog> {
  const key = `${build}:${lang}`
  const existing = catalogCache.get(key)
  if (existing) return existing
  const promise = listExtendedCosts(build, lang).catch(() => ({
    build,
    available: false,
    records: [],
    currencies: {}
  }))
  catalogCache.set(key, promise)
  return promise
}

async function resolveItemMiniBatch(
  connectionKey: string,
  itemIds: number[]
): Promise<Map<number, ItemMiniInfo>> {
  const result = new Map<number, ItemMiniInfo>()
  const missing: number[] = []
  for (const id of itemIds) {
    if (id <= 0) continue
    const cached = itemMiniCache.get(`${connectionKey}:${id}`)
    if (cached) {
      result.set(id, cached)
    } else {
      missing.push(id)
    }
  }
  if (missing.length > 0) {
    const uniqueMissing = Array.from(new Set(missing)).slice(0, 200)
    try {
      const placeholders = uniqueMissing.map(() => '?').join(', ')
      const queryRes = await executeQuery({
        query: `SELECT \`entry\`, \`name\`, \`Quality\`, \`displayid\` FROM \`item_template\` WHERE \`entry\` IN (${placeholders})`,
        values: uniqueMissing,
        limit: uniqueMissing.length + 1,
        internal: true
      })
      for (const row of queryRes.rows) {
        const entry = Number(row[0]) || 0
        if (entry <= 0) continue
        const info: ItemMiniInfo = {
          entry,
          name: String(row[1] ?? '').trim() || `Item #${entry}`,
          quality: String(row[2] ?? '1'),
          displayId: Number(row[3]) || 0
        }
        itemMiniCache.set(`${connectionKey}:${entry}`, info)
        result.set(entry, info)
      }
    } catch {
      // Fallback: show numeric item IDs if DB lookup fails
    }
  }
  return result
}

function summarizeRecord(
  record: ExtendedCostRecord,
  items: Map<number, ItemMiniInfo>,
  currencies: Record<string, CurrencyTypeRecord>,
  labels: {
    honor: (count: number) => string
    arena: (count: number) => string
    rating: (rating: number) => string
  }
): string {
  const parts: string[] = []
  for (const item of record.items) {
    const info = items.get(item.itemId)
    parts.push(`${item.count}× ${info ? info.name : `#${item.itemId}`}`)
  }
  for (const cur of record.currencies) {
    const info = currencies[String(cur.currencyId)]
    parts.push(`${cur.count}× ${info ? info.name : `#${cur.currencyId}`}`)
  }
  if (record.reqHonorPoints > 0) {
    parts.push(labels.honor(record.reqHonorPoints))
  }
  if (record.reqArenaPoints > 0) {
    parts.push(labels.arena(record.reqArenaPoints))
  }
  if (record.reqPersonalArenaRating > 0) {
    parts.push(labels.rating(record.reqPersonalArenaRating))
  }
  return parts.join(' · ')
}

function matchesFilter(rec: ExtendedCostRecord, filter: ExtendedCostFilter): boolean {
  switch (filter) {
    case 'all':
      return true
    case 'items':
      return rec.items.length > 0
    case 'honor':
      return rec.reqHonorPoints > 0
    case 'arena':
      return rec.reqArenaPoints > 0 || rec.reqPersonalArenaRating > 0
    case 'currencies':
      return rec.currencies.length > 0
  }
}

export interface ExtendedCostFieldProps {
  value: string
  onChange: (value: string) => void
  ariaLabel?: string
  className?: string
  disabled?: boolean
}

export function ExtendedCostField({
  value,
  onChange,
  ariaLabel,
  className,
  disabled = false
}: ExtendedCostFieldProps) {
  const { t, i18n } = useTranslation()
  const activeConnection = useActiveConnection()
  const engine = normalizeEngine(activeConnection.engine ?? DEFAULT_ENGINE)
  const build = iconBuildForEngine(engine)
  const lang = i18n.language || 'en-US'
  const connectionKey = activeConnection.name ?? 'default'

  const [open, setOpen] = useState(false)
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState<ExtendedCostFilter>('all')
  const [catalogState, setCatalogState] = useState<{ key: string, data: ExtendedCostCatalog } | null>(null)
  const [itemMap, setItemMap] = useState<Map<number, ItemMiniInfo>>(() => new Map())
  const [iconUrls, setIconUrls] = useState<Record<number, string | null>>({})

  const catalogKey = `${build}:${lang}`
  const catalog = catalogState?.key === catalogKey ? catalogState.data : null

  const numericValue = Number(String(value ?? '').trim())
  const activeId = Number.isInteger(numericValue) && numericValue > 0 ? numericValue : null
  const loading = (open || activeId !== null) && catalog === null

  useEffect(() => {
    if (!open && activeId === null) return undefined
    let cancelled = false
    void getCachedExtendedCostCatalog(build, lang).then((loaded) => {
      if (cancelled) return
      setCatalogState({ key: catalogKey, data: loaded })
    })
    return () => {
      cancelled = true
    }
  }, [open, activeId, build, lang, catalogKey])

  const selectedRecord = useMemo(() => {
    if (!catalog || activeId === null) return null
    return catalog.records.find((r) => r.id === activeId) ?? null
  }, [catalog, activeId])

  const hasAnyCurrencies = useMemo(() => {
    if (!catalog) return false
    return catalog.records.some((r) => r.currencies.length > 0)
  }, [catalog])

  const hasAnyHonor = useMemo(() => {
    if (!catalog) return false
    return catalog.records.some((r) => r.reqHonorPoints > 0)
  }, [catalog])

  const hasAnyArena = useMemo(() => {
    if (!catalog) return false
    return catalog.records.some((r) => r.reqArenaPoints > 0 || r.reqPersonalArenaRating > 0)
  }, [catalog])

  const filterChips = useMemo(() => {
    const chips: Array<{ id: ExtendedCostFilter, label: string }> = [
      { id: 'all', label: t('extendedCost.filters.all') },
      { id: 'items', label: t('extendedCost.filters.items') }
    ]
    if (hasAnyHonor) chips.push({ id: 'honor', label: t('extendedCost.filters.honor') })
    if (hasAnyArena) chips.push({ id: 'arena', label: t('extendedCost.filters.arena') })
    if (hasAnyCurrencies) chips.push({ id: 'currencies', label: t('extendedCost.filters.currencies') })
    return chips
  }, [t, hasAnyHonor, hasAnyArena, hasAnyCurrencies])

  const filteredRecords = useMemo(() => {
    if (!catalog) return []
    const q = search.trim().toLowerCase()
    const out: ExtendedCostRecord[] = []
    for (const rec of catalog.records) {
      if (out.length >= 80) break
      if (!matchesFilter(rec, filter)) continue
      if (!q) {
        out.push(rec)
        continue
      }
      if (String(rec.id).includes(q)) {
        out.push(rec)
        continue
      }
      if (rec.reqHonorPoints > 0 && (String(rec.reqHonorPoints).includes(q) || 'honor'.includes(q) || 'honra'.includes(q))) {
        out.push(rec)
        continue
      }
      if (
        (rec.reqArenaPoints > 0 && (String(rec.reqArenaPoints).includes(q) || 'arena'.includes(q)))
        || (rec.reqPersonalArenaRating > 0 && (String(rec.reqPersonalArenaRating).includes(q) || 'rating'.includes(q)))
      ) {
        out.push(rec)
        continue
      }
      const matchesItem = rec.items.some((it) => {
        if (String(it.itemId).includes(q)) return true
        const info = itemMap.get(it.itemId)
        return info ? info.name.toLowerCase().includes(q) : false
      })
      if (matchesItem) {
        out.push(rec)
        continue
      }
      const matchesCurrency = rec.currencies.some((c) => {
        if (String(c.currencyId).includes(q)) return true
        const cur = catalog.currencies[String(c.currencyId)]
        return cur ? cur.name.toLowerCase().includes(q) : false
      })
      if (matchesCurrency) {
        out.push(rec)
      }
    }
    return out
  }, [catalog, search, filter, itemMap])

  const trimmedSearch = search.trim()
  const customNumericId = /^\d+$/.test(trimmedSearch) ? Number(trimmedSearch) : null
  const canUseCustomId = customNumericId !== null
    && customNumericId > 0
    && !filteredRecords.some((r) => r.id === customNumericId)

  useEffect(() => {
    const ids = new Set<number>()
    if (selectedRecord) {
      for (const it of selectedRecord.items) ids.add(it.itemId)
    }
    if (open) {
      for (const rec of filteredRecords) {
        for (const it of rec.items) ids.add(it.itemId)
      }
    }
    if (ids.size === 0) return undefined
    let cancelled = false
    void resolveItemMiniBatch(connectionKey, Array.from(ids)).then((resolved) => {
      if (cancelled) return
      setItemMap((prev) => {
        let changed = false
        const next = new Map(prev)
        resolved.forEach((info, id) => {
          if (!next.has(id)) {
            next.set(id, info)
            changed = true
          }
        })
        return changed ? next : prev
      })
      const displayIds = Array.from(new Set(
        Array.from(resolved.values())
          .map((info) => info.displayId)
          .filter((d) => d > 0)
      ))
      if (displayIds.length > 0) {
        void loadIcons(build, displayIds).then((urls) => {
          if (!cancelled) {
            setIconUrls((prev) => ({ ...prev, ...urls }))
          }
        })
      }
    })
    return () => {
      cancelled = true
    }
  }, [open, selectedRecord, filteredRecords, connectionKey, build])

  const selectedSummary = selectedRecord && catalog
    ? summarizeRecord(selectedRecord, itemMap, catalog.currencies, {
        honor: (count) => t('extendedCost.honor', { count }),
        arena: (count) => t('extendedCost.arena', { count }),
        rating: (rating) => t('extendedCost.rating', { rating })
      })
    : ''

  const firstSelectedItem = selectedRecord?.items[0]
  const firstSelectedItemInfo = firstSelectedItem ? itemMap.get(firstSelectedItem.itemId) : undefined
  const firstSelectedIconUrl = firstSelectedItemInfo && firstSelectedItemInfo.displayId > 0
    ? iconUrls[firstSelectedItemInfo.displayId] ?? null
    : null

  return (
    <Popover.Root open={open} onOpenChange={setOpen} className="relative inline-block w-full">
      <Tooltip.Root>
        <Tooltip.Trigger asChild>
          <Popover.Trigger asChild>
            <button
              type="button"
              disabled={disabled}
              aria-label={ariaLabel ?? t('extendedCost.openPicker')}
              className={cn(
                SELECT_TRIGGER_CLASS,
                'h-8 w-full cursor-pointer justify-between gap-2 px-2.5 text-left text-label',
                className
              )}
            >
              <span className="flex min-w-0 flex-1 items-center gap-1.5">
                {firstSelectedItem && (
                  <img
                    src={resolveItemIconUrl(firstSelectedIconUrl)}
                    alt=""
                    aria-hidden="true"
                    width={16}
                    height={16}
                    className="size-4 shrink-0 rounded border border-line object-cover"
                  />
                )}
                {activeId === null
                  ? (
                      <span className="truncate text-text-muted">
                        {t('extendedCost.none')}
                      </span>
                    )
                  : selectedSummary
                    ? (
                        <span className="truncate text-(--input-foreground)">
                          {selectedSummary}
                        </span>
                      )
                    : (
                        <span className="truncate font-mono text-(--input-foreground) tabular-nums">
                          #
                          {activeId}
                        </span>
                      )}
              </span>

              <span className="flex shrink-0 items-center gap-1.5">
                {activeId !== null && selectedSummary && (
                  <span className="font-mono text-caption text-text-muted tabular-nums">
                    #
                    {activeId}
                  </span>
                )}
                <ChevronDownIcon className="size-3.5 text-text-muted" aria-hidden="true" />
              </span>
            </button>
          </Popover.Trigger>
        </Tooltip.Trigger>
        <Tooltip.Content side="top" className="max-w-md">
          {selectedSummary
            ? `#${activeId}: ${selectedSummary}`
            : activeId !== null
              ? `#${activeId}`
              : t('extendedCost.openPicker')}
        </Tooltip.Content>
      </Tooltip.Root>

      <Popover.Content
        align="end"
        sideOffset={6}
        className="w-105 max-w-[92vw] p-0"
      >
        <div className="flex flex-col gap-2 border-b border-line p-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-label font-semibold text-(--color-workbench-foreground)">
              {t('extendedCost.pickerTitle', { build })}
            </span>
            {activeId !== null && (
              <button
                type="button"
                onClick={() => {
                  onChange('0')
                  setOpen(false)
                }}
                className="cursor-pointer rounded px-1.5 py-0.5 text-caption text-text-muted transition-colors hover:bg-surface-elevated hover:text-fg"
              >
                {t('extendedCost.clear')}
              </button>
            )}
          </div>

          <SearchField
            value={search}
            onValueChange={setSearch}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && canUseCustomId && customNumericId !== null) {
                e.preventDefault()
                onChange(String(customNumericId))
                setOpen(false)
              }
            }}
            placeholder={t('extendedCost.searchPlaceholder')}
            size="sm"
            autoFocus
          />

          {catalog?.available && filterChips.length > 1 && (
            <div className="flex flex-wrap items-center gap-1">
              {filterChips.map((chip) => {
                const active = filter === chip.id
                return (
                  <button
                    key={chip.id}
                    type="button"
                    onClick={() => setFilter(chip.id)}
                    className={cn(
                      'cursor-pointer rounded-md border px-2 py-0.5 text-caption font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-accent/40',
                      active
                        ? 'border-accent/50 bg-accent/15 text-accent'
                        : 'border-line bg-(--input-background) text-text-muted hover:text-fg'
                    )}
                  >
                    {chip.label}
                  </button>
                )
              })}
            </div>
          )}
        </div>

        <Scrollable orientation="vertical" className="max-h-80">
          <div className="flex flex-col divide-y divide-line/60 p-1">
            {canUseCustomId && customNumericId !== null && (
              <button
                type="button"
                onClick={() => {
                  onChange(String(customNumericId))
                  setOpen(false)
                }}
                className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-md px-2.5 py-2 text-left text-label text-accent transition-colors hover:bg-surface-elevated"
              >
                <span>{t('extendedCost.useCustomId', { id: customNumericId })}</span>
                <span className="font-mono text-caption tabular-nums">
                  #
                  {customNumericId}
                </span>
              </button>
            )}

            {loading && (
              <p className="py-6 text-center text-label text-text-muted">
                {t('extendedCost.loading')}
              </p>
            )}

            {!loading && catalog && !catalog.available && !canUseCustomId && (
              <p className="px-3 py-6 text-center text-label text-text-muted">
                {t('extendedCost.unavailable', { build })}
              </p>
            )}

            {!loading && catalog?.available && filteredRecords.length === 0 && !canUseCustomId && (
              <p className="px-3 py-6 text-center text-label text-text-muted">
                {t('extendedCost.noResults')}
              </p>
            )}

            {!loading && catalog?.available && filteredRecords.map((rec) => {
              const isSelected = activeId === rec.id
              return (
                <button
                  key={rec.id}
                  type="button"
                  onClick={() => {
                    onChange(String(rec.id))
                    setOpen(false)
                  }}
                  className={cn(
                    'flex w-full cursor-pointer flex-col gap-1.5 rounded-md px-2.5 py-2 text-left transition-colors outline-none hover:bg-surface-elevated focus-visible:ring-2 focus-visible:ring-accent/40',
                    isSelected && 'bg-accent/10'
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5 font-mono text-caption font-semibold text-accent tabular-nums">
                      #
                      {rec.id}
                      {isSelected && <CheckIcon className="size-3.5 text-accent" aria-hidden="true" />}
                    </span>
                    <div className="flex flex-wrap items-center gap-1.5 text-caption text-text-muted tabular-nums">
                      {rec.reqHonorPoints > 0 && (
                        <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-amber-400">
                          {t('extendedCost.honor', { count: rec.reqHonorPoints })}
                        </span>
                      )}
                      {rec.reqArenaPoints > 0 && (
                        <span className="rounded bg-purple-500/15 px-1.5 py-0.5 text-purple-400">
                          {t('extendedCost.arena', { count: rec.reqArenaPoints })}
                        </span>
                      )}
                      {rec.reqPersonalArenaRating > 0 && (
                        <span className="rounded bg-sky-500/15 px-1.5 py-0.5 text-sky-400">
                          {t('extendedCost.rating', { rating: rec.reqPersonalArenaRating })}
                        </span>
                      )}
                    </div>
                  </div>

                  {rec.items.length > 0 && (
                    <div className="flex flex-col gap-1">
                      {rec.items.map((it) => {
                        const info = itemMap.get(it.itemId)
                        const iconUrl = info && info.displayId > 0 ? iconUrls[info.displayId] ?? null : null
                        const nameColor = info ? qualityColorFromValue(info.quality) : undefined
                        return (
                          <div key={`${rec.id}-item-${it.itemId}`} className="flex items-center gap-2 text-label">
                            <img
                              src={resolveItemIconUrl(iconUrl)}
                              alt=""
                              aria-hidden="true"
                              width={18}
                              height={18}
                              className="size-[18px] shrink-0 rounded border border-line object-cover"
                            />
                            <span className="font-mono text-caption font-semibold text-fg tabular-nums">
                              {it.count}
                              ×
                            </span>
                            <span className="min-w-0 flex-1 truncate" style={nameColor ? { color: nameColor } : undefined}>
                              {info ? info.name : `Item #${it.itemId}`}
                            </span>
                            <span className="font-mono text-caption text-text-muted tabular-nums">
                              #
                              {it.itemId}
                            </span>
                          </div>
                        )
                      })}
                    </div>
                  )}

                  {rec.currencies.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {rec.currencies.map((cur) => {
                        const info = catalog.currencies[String(cur.currencyId)]
                        return (
                          <span
                            key={`${rec.id}-cur-${cur.currencyId}`}
                            className="inline-flex items-center gap-1 rounded bg-surface-elevated px-1.5 py-0.5 text-caption text-fg tabular-nums"
                          >
                            <span className="font-mono font-semibold text-accent">
                              {cur.count}
                              ×
                            </span>
                            <span>{info ? info.name : `Currency #${cur.currencyId}`}</span>
                          </span>
                        )
                      })}
                    </div>
                  )}
                </button>
              )
            })}
          </div>
        </Scrollable>
      </Popover.Content>
    </Popover.Root>
  )
}
