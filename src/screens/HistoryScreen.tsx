import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { useDebouncedValue } from '@tanstack/react-pacer'
import { useTranslation } from 'react-i18next'

import { ReactComponent as StarSvg } from '#/assets/star.svg'
import { connectSaved, listConnections } from '#/bridge/connection'
import {
  executeQuery,
  executeTransaction,
  type QueryResult
} from '#/bridge/database'
import {
  historyClear,
  historyDelete,
  historyGet,
  historyList,
  historyToggleFavorite,
  listenHistoryChanged,
  type HistoryRecord
} from '#/bridge/history'
import { AlertDialog } from '#/components/AlertDialog'
import { Button } from '#/components/Button'
import * as Checkbox from '#/components/Checkbox'
import { Dialog } from '#/components/Dialog'
import { ReactComponent as ChevronDownIcon } from '#/assets/chevron-down.svg'
import { ReactComponent as ChevronUpIcon } from '#/assets/chevron-up.svg'
import { ReactComponent as HistoryIcon } from '#/assets/clock-counter-clockwise.svg'
import { ReactComponent as PlayIcon } from '#/assets/play.svg'
import { RefreshButton } from '#/components/RefreshButton'
import { ReactComponent as TimelineIcon } from '#/assets/timeline.svg'
import { ReactComponent as TrashIcon } from '#/assets/trash.svg'
import { Scrollable } from '#/components/Scrollable'
import { Skeleton } from '#/components/Skeleton'
import { SqlPreview } from '#/components/SqlPreview'
import { CopyButton } from '#/components/CopyButton'
import { SearchField } from '#/components/SearchField'
import { SelectField } from '#/components/SelectField'
import { toast } from '#/components/Toaster'
import { setActiveConnection, useActiveConnection, useConnectionStore } from '#/state/connection'
import { cn } from '#/utils/cn'
import { copySqlWithFeedback } from '#/utils/execute-sql'
import {
  detectSqlVerb,
  extractSqlTargetTable,
  extractSqlWhereSignature,
  extractUpdateSetAssignments,
  firstLineSnippet,
  formatRelativeTime,
  formatTimelineClock,
  groupByTimelineDay,
  isWriteSqlQuery,
  splitSqlStatements,
  type SqlVerb
} from '#/utils/sql-classify'

function StarIcon({ filled, className }: { filled: boolean, className?: string }) {
  return <StarSvg fill={filled ? 'currentColor' : 'none'} className={className} aria-hidden="true" />
}

const VERB_BADGE_STYLES: Record<SqlVerb, string> = {
  SELECT: 'bg-(--button-ghost-hover-background) text-text-muted border-(--input-border-color)',
  UPDATE: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  INSERT: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  DELETE: 'bg-red-500/15 text-red-300 border-red-500/30',
  DDL: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
  SQL: 'bg-(--button-ghost-hover-background) text-text-muted border-(--input-border-color)'
}

type PeriodFilter = 'all' | '24h' | '7d' | '30d'

function computeFromDate(period: PeriodFilter): string | undefined {
  if (period === 'all') return undefined
  const hours = period === '24h' ? 24 : period === '7d' ? 24 * 7 : 24 * 30
  return new Date(Date.now() - hours * 3600 * 1000).toISOString()
}

export function HistoryScreen() {
  const { t, i18n } = useTranslation()
  const activeConn = useActiveConnection()
  const { isServerUnavailable } = useConnectionStore()

  const [items, setItems] = useState<HistoryRecord[]>([])
  const [nextCursor, setNextCursor] = useState<string | null>(null)
  const [hasMore, setHasMore] = useState(false)
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [loadError, setLoadError] = useState<string | null>(null)

  const [searchInput, setSearchInput] = useState('')
  const [debouncedQuery] = useDebouncedValue(searchInput, { wait: 200 })
  const [connectionFilter, setConnectionFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [sourceFilter, setSourceFilter] = useState('')
  const [periodFilter, setPeriodFilter] = useState<PeriodFilter>('all')
  const [favoriteOnly, setFavoriteOnly] = useState(false)
  const [writesOnly, setWritesOnly] = useState(false)
  const [whereFilter, setWhereFilter] = useState('')

  const [savedConnectionNames, setSavedConnectionNames] = useState<string[]>([])
  const [savedConnectionEngines, setSavedConnectionEngines] = useState<Record<string, string | null>>({})
  const [expandedId, setExpandedId] = useState<number | null>(null)
  const [expandedDetail, setExpandedDetail] = useState<HistoryRecord | null>(null)
  const [selectedIds, setSelectedIds] = useState<Set<number>>(() => new Set())

  const [pendingWriteRun, setPendingWriteRun] = useState<{
    sql: string
    targetConnection: string
  } | null>(null)
  const [connectionSwitchPrompt, setConnectionSwitchPrompt] = useState<{
    sql: string
    originalConnection: string
    missing: boolean
    chosenConnection: string
  } | null>(null)
  const [editorDraftSql, setEditorDraftSql] = useState<string | null>(null)
  const [resultPreview, setResultPreview] = useState<{
    sql: string
    result: QueryResult
  } | null>(null)
  const [executingRun, setExecutingRun] = useState(false)
  const [pendingDeleteRecord, setPendingDeleteRecord] = useState<HistoryRecord | null>(null)
  const [clearAllConfirmOpen, setClearAllConfirmOpen] = useState(false)
  const [clearingAll, setClearingAll] = useState(false)

  const sentinelRef = useRef<HTMLDivElement | null>(null)
  const filtersKey = JSON.stringify([
    debouncedQuery.trim(),
    connectionFilter,
    statusFilter,
    sourceFilter,
    periodFilter,
    favoriteOnly,
    writesOnly,
    whereFilter.trim()
  ])

  useEffect(() => {
    void listConnections()
      .then((list) => {
        setSavedConnectionNames(list.map((c) => c.name))
        setSavedConnectionEngines(
          Object.fromEntries(list.map((c) => [c.name, c.engine ?? null]))
        )
      })
      .catch(() => {})
  }, [])

  const buildFilter = (cursor?: string) => ({
    query: debouncedQuery.trim() || undefined,
    connectionId: connectionFilter || undefined,
    status: statusFilter || undefined,
    source: sourceFilter || undefined,
    from: computeFromDate(periodFilter),
    favoriteOnly: favoriteOnly || undefined,
    whereSignature: whereFilter.trim() || undefined,
    writesOnly: writesOnly || undefined,
    cursor,
    limit: 50
  })

  const fetchFirstPage = async () => {
    setLoading(true)
    setLoadError(null)
    try {
      const page = await historyList(buildFilter())
      setItems(page.items)
      setNextCursor(page.nextCursor)
      setHasMore(page.hasMore)
    } catch (error) {
      setLoadError(String(error))
    } finally {
      setLoading(false)
    }
  }

  const fetchFirstPageFromEffect = useEffectEvent(fetchFirstPage)
  const buildFilterFromEffect = useEffectEvent(buildFilter)

  useEffect(() => {
    void fetchFirstPageFromEffect()
  }, [filtersKey])

  // Live update on history://changed without resetting loaded pages or scroll position.
  useEffect(() => {
    let active = true
    let unlisten: (() => void) | undefined
    void listenHistoryChanged(() => {
      if (!active) return
      void historyList(buildFilterFromEffect())
        .then((head) => {
          if (!active) return
          if (head.items.length === 0) {
            setItems([])
            setNextCursor(null)
            setHasMore(false)
            return
          }
          setItems((prev) => {
            if (prev.length === 0) return head.items
            const existingIds = new Set(prev.map((r) => r.id))
            const fresh = head.items.filter((r) => !existingIds.has(r.id))
            const refreshedById = new Map(head.items.map((r) => [r.id, r]))
            const updatedPrev = prev.map((r) => refreshedById.get(r.id) ?? r)
            return fresh.length > 0 ? [...fresh, ...updatedPrev] : updatedPrev
          })
        })
        .catch(() => {})
    }).then((fn) => {
      if (active) unlisten = fn
      else fn()
    })

    return () => {
      active = false
      unlisten?.()
    }
  }, [filtersKey])

  const loadMore = async () => {
    if (!hasMore || !nextCursor || loadingMore || loading) return
    setLoadingMore(true)
    try {
      const page = await historyList(buildFilter(nextCursor))
      setItems((prev) => {
        const seen = new Set(prev.map((r) => r.id))
        const unique = page.items.filter((r) => !seen.has(r.id))
        return [...prev, ...unique]
      })
      setNextCursor(page.nextCursor)
      setHasMore(page.hasMore)
    } catch (error) {
      toast.error(String(error))
    } finally {
      setLoadingMore(false)
    }
  }

  const loadMoreFromEffect = useEffectEvent(loadMore)

  useEffect(() => {
    const node = sentinelRef.current
    if (!node || !hasMore || typeof IntersectionObserver === 'undefined') return
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          void loadMoreFromEffect()
        }
      },
      { rootMargin: '120px' }
    )
    observer.observe(node)
    return () => observer.disconnect()
  }, [hasMore, nextCursor, loadingMore, loading, filtersKey])

  const seen = new Set<string>(savedConnectionNames)
  for (const item of items) {
    if (item.connectionId) seen.add(item.connectionId)
  }
  const connectionOptions = [
    { value: '', label: t('history.filters.allConnections') },
    ...Array.from(seen)
      .sort()
      .map((id) => ({ value: id, label: id }))
  ]

  const timelineBuckets = (groupByTimelineDay(items))

  const executeOnTarget = async (sql: string, targetConnName: string) => {
    setExecutingRun(true)
    try {
      if (targetConnName && activeConn.name !== targetConnName && savedConnectionNames.includes(targetConnName)) {
        await connectSaved(targetConnName)
        setActiveConnection(targetConnName, savedConnectionEngines[targetConnName] ?? null)
      }

      if (isWriteSqlQuery(sql)) {
        const statements = splitSqlStatements(sql)
        const res = await executeTransaction(statements, { source: 'history' })
        toast.success(t('sql.execute.successTitle'), {
          description: t('common.lineAffected', {
            count: res.affected_rows,
            mode: 'SQL'
          })
        })
      } else {
        const cleanQuery = splitSqlStatements(sql)[0] ?? sql
        const res = await executeQuery({
          query: cleanQuery,
          limit: 100,
          source: 'history'
        })
        setResultPreview({ sql: cleanQuery, result: res })
      }
    } catch (error) {
      toast.error(t('sql.execute.errorTitle'), { description: String(error) })
    } finally {
      setExecutingRun(false)
    }
  }

  const handleRerunClick = (sql: string, preferredConnection?: string | null) => {
    const original = preferredConnection?.trim() || ''
    const hasOriginalSaved = original !== '' && savedConnectionNames.includes(original)

    if (original && activeConn.name !== original) {
      setConnectionSwitchPrompt({
        sql,
        originalConnection: original,
        missing: !hasOriginalSaved,
        chosenConnection: hasOriginalSaved
          ? original
          : (activeConn.name ?? savedConnectionNames[0] ?? '')
      })
      return
    }

    const target = activeConn.name ?? ''
    if (!target) {
      toast.error(t('sql.execute.noConnectionTitle'), {
        description: t('sql.execute.noConnectionDescription')
      })
      return
    }

    if (isWriteSqlQuery(sql)) {
      setPendingWriteRun({ sql, targetConnection: target })
      return
    }

    void executeOnTarget(sql, target)
  }

  const handleToggleExpand = async (record: HistoryRecord) => {
    if (expandedId === record.id) {
      setExpandedId(null)
      setExpandedDetail(null)
      return
    }
    setExpandedId(record.id)
    setExpandedDetail(record)
    try {
      const full = await historyGet(record.id)
      if (full) setExpandedDetail(full)
    } catch {
      /* keep summary */
    }
  }

  const handleToggleFavorite = async (id: number) => {
    try {
      const updated = await historyToggleFavorite(id)
      setItems((prev) => prev.map((item) => (item.id === id ? updated : item)))
      if (expandedDetail?.id === id) setExpandedDetail(updated)
    } catch (error) {
      toast.error(String(error))
    }
  }

  const handleDeleteIds = async (ids: number[]) => {
    if (ids.length === 0) return
    try {
      await historyDelete(ids)
      const removed = new Set(ids)
      setItems((prev) => prev.filter((r) => !removed.has(r.id)))
      setSelectedIds((prev) => {
        const next = new Set(prev)
        ids.forEach((id) => next.delete(id))
        return next
      })
      if (expandedId && removed.has(expandedId)) {
        setExpandedId(null)
        setExpandedDetail(null)
      }
    } catch (error) {
      toast.error(String(error))
    }
  }

  const handleClearAllHistory = async () => {
    setClearingAll(true)
    try {
      await historyClear(false)
      setClearAllConfirmOpen(false)
      setItems([])
      setNextCursor(null)
      setHasMore(false)
      setSelectedIds(new Set())
      setExpandedId(null)
      setExpandedDetail(null)
      toast.success(t('history.clearAllSuccess'))
    } catch (error) {
      toast.error(String(error))
    } finally {
      setClearingAll(false)
    }
  }

  const hasActiveFilters = Boolean(
    debouncedQuery.trim()
    || connectionFilter
    || statusFilter
    || sourceFilter
    || periodFilter !== 'all'
    || favoriteOnly
    || writesOnly
    || whereFilter.trim()
  )

  const toggleSelect = (id: number, checked: boolean) => {
    setSelectedIds((prev) => {
      const next = new Set(prev)
      if (checked) next.add(id)
      else next.delete(id)
      return next
    })
  }

  const errorCount = (items.filter((item) => item.status !== 'ok').length)
  const writeCount = (items.filter((item) => isWriteSqlQuery(item.sql)).length)

  const clearAllFilters = () => {
    // `useDebouncedValue` has no setter; clearing the input is enough and the
    // debounced value follows within the debounce window.
    setSearchInput('')
    setConnectionFilter('')
    setStatusFilter('')
    setSourceFilter('')
    setPeriodFilter('all')
    setFavoriteOnly(false)
    setWritesOnly(false)
    setWhereFilter('')
  }

  return (
    <div className="flex min-h-0 flex-1 overflow-hidden bg-(--color-workbench-background) text-(--color-workbench-foreground)">
      <aside className="flex w-80 shrink-0 flex-col border-r border-(--input-border-color) bg-card/40">
        <div className="space-y-2.5 border-b border-(--input-border-color) p-3.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <HistoryIcon className="size-4 text-accent" />
              <h1 className="text-[14px] font-semibold text-(--color-workbench-foreground)">
                {t('history.title')}
              </h1>
            </div>
            <RefreshButton
              aria-label={t('history.refresh')}
              refreshing={loading}
              onRefresh={() => void fetchFirstPage()}
              className="flex size-7 items-center justify-center rounded-md text-text-muted transition-colors hover:bg-(--input-background) hover:text-(--color-workbench-foreground)"
              iconClassName="size-3.5"
            />
          </div>

          <SearchField
            aria-label={t('history.filters.searchPlaceholder')}
            placeholder={t('history.filters.searchPlaceholder')}
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            className="h-8"
          />

          <div className="space-y-2 rounded-lg border border-(--input-border-color) bg-(--input-background)/60 p-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-caption font-semibold tracking-wider text-text-muted uppercase">
                {t('history.filters.title')}
              </span>
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={clearAllFilters}
                  className="text-caption font-medium text-accent hover:underline"
                >
                  {t('history.filters.clear')}
                </button>
              )}
            </div>

            <SelectField
              size="sm"
              aria-label={t('history.filters.connectionLabel')}
              value={connectionFilter}
              matchTriggerWidth
              options={connectionOptions}
              onValueChange={setConnectionFilter}
            />

            <SelectField
              size="sm"
              aria-label={t('history.filters.statusLabel')}
              value={statusFilter}
              matchTriggerWidth
              options={[
                { value: '', label: t('history.filters.allStatuses') },
                { value: 'ok', label: t('history.filters.statusOk') },
                { value: 'error', label: t('history.filters.statusError') }
              ]}
              onValueChange={setStatusFilter}
            />

            <div className="grid grid-cols-2 gap-1.5">
              <SelectField
                size="sm"
                aria-label={t('history.filters.periodLabel')}
                value={periodFilter}
                matchTriggerWidth
                options={[
                  { value: 'all', label: t('history.filters.periodAll') },
                  { value: '24h', label: t('history.filters.period24h') },
                  { value: '7d', label: t('history.filters.period7d') },
                  { value: '30d', label: t('history.filters.period30d') }
                ]}
                onValueChange={(v) => setPeriodFilter(v as PeriodFilter)}
              />
              <SelectField
                size="sm"
                aria-label={t('history.filters.sourceLabel')}
                value={sourceFilter}
                matchTriggerWidth
                options={[
                  { value: '', label: t('history.filters.allSources') },
                  { value: 'editor', label: t('history.sources.editor') },
                  { value: 'items', label: t('history.sources.items') },
                  { value: 'creatures', label: t('history.sources.creatures') },
                  { value: 'quests', label: t('history.sources.quests') },
                  { value: 'gameobjects', label: t('history.sources.gameobjects') },
                  { value: 'smartai', label: t('history.sources.smartai') },
                  { value: 'gossip', label: t('history.sources.gossip') },
                  { value: 'waypoints', label: t('history.sources.waypoints') },
                  { value: 'conditions', label: t('history.sources.conditions') },
                  { value: 'search', label: t('history.sources.search') },
                  { value: 'tooltip', label: t('history.sources.tooltip') },
                  { value: 'history', label: t('history.sources.history') }
                ]}
                onValueChange={setSourceFilter}
              />
            </div>
          </div>
        </div>

        <Scrollable className="min-h-0 flex-1">
          <div className="grid grid-cols-3 gap-1.5 border-b border-(--input-border-color)/70 p-3 text-center">
            <div className="rounded-md border border-(--input-border-color) bg-card/60 px-2 py-1.5">
              <div className="font-mono text-body font-semibold text-(--color-workbench-foreground) tabular-nums">
                {items.length}
              </div>
              <div className="text-[10.5px] text-text-muted">{t('history.stats.queries')}</div>
            </div>
            <div className="rounded-md border border-(--input-border-color) bg-card/60 px-2 py-1.5">
              <div className="font-mono text-body font-semibold text-amber-300 tabular-nums">
                {writeCount}
              </div>
              <div className="text-[10.5px] text-text-muted">{t('history.stats.writes')}</div>
            </div>
            <div className="rounded-md border border-(--input-border-color) bg-card/60 px-2 py-1.5">
              <div className={cn(
                'font-mono text-body font-semibold tabular-nums',
                errorCount > 0 ? 'text-red-400' : 'text-emerald-400'
              )}
              >
                {errorCount}
              </div>
              <div className="text-[10.5px] text-text-muted">{t('history.stats.errors')}</div>
            </div>
          </div>

          {timelineBuckets.length > 0 && (
            <div className="divide-y divide-[color-mix(in_srgb,var(--input-border-color)_50%,transparent)]">
              {timelineBuckets.map((bucket) => {
                const dayHeading
                  = bucket.kind === 'today'
                    ? t('history.timeline.today')
                    : bucket.kind === 'yesterday'
                      ? t('history.timeline.yesterday')
                      : new Intl.DateTimeFormat(i18n.language, {
                          dateStyle: 'medium'
                        }).format(new Date(bucket.dateIso))
                return (
                  <button
                    key={`nav-${bucket.dayKey}`}
                    type="button"
                    onClick={() => {
                      document.getElementById(`history-day-${bucket.dayKey}`)?.scrollIntoView({
                        behavior: 'smooth',
                        block: 'start'
                      })
                    }}
                    className="flex w-full items-center justify-between gap-2 px-3.5 py-2 text-left text-label transition-colors hover:bg-(--input-background)"
                  >
                    <span className="truncate font-medium text-(--color-workbench-foreground)">
                      {dayHeading}
                    </span>
                    <span className="rounded-full border border-(--input-border-color) bg-card px-2 py-0.5 font-mono text-caption text-text-muted tabular-nums">
                      {bucket.items.length}
                    </span>
                  </button>
                )
              })}
            </div>
          )}
        </Scrollable>
      </aside>

      <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-(--input-border-color) bg-card/40 px-4 py-2.5">
          <p className="text-[12.5px] text-text-muted">{t('history.subtitle')}</p>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              aria-pressed={writesOnly}
              onClick={() => setWritesOnly((v) => !v)}
              className={cn(
                'h-8 rounded-md border px-3 text-[12.5px] font-medium transition-colors',
                writesOnly
                  ? 'border-accent/55 bg-accent/15 text-accent'
                  : 'border-(--input-border-color) bg-(--input-background) text-text-muted hover:text-(--color-workbench-foreground)'
              )}
            >
              {t('history.filters.writesOnly')}
            </button>
            <button
              type="button"
              aria-pressed={favoriteOnly}
              onClick={() => setFavoriteOnly((v) => !v)}
              className={cn(
                'inline-flex h-8 items-center gap-1.5 rounded-md border px-3 text-[12.5px] font-medium transition-colors',
                favoriteOnly
                  ? 'border-accent/55 bg-accent/15 text-accent'
                  : 'border-(--input-border-color) bg-(--input-background) text-text-muted hover:text-(--color-workbench-foreground)'
              )}
            >
              <StarIcon filled={favoriteOnly} className="size-3.5" />
              <span>{t('history.filters.favoritesOnly')}</span>
            </button>
            <button
              type="button"
              disabled={loading || clearingAll || (items.length === 0 && !hasActiveFilters)}
              onClick={() => setClearAllConfirmOpen(true)}
              className="inline-flex h-8 items-center gap-1.5 rounded-md border border-(--input-border-color) bg-(--input-background) px-3 text-[12.5px] font-medium text-red-400 transition-colors hover:border-red-500/40 hover:bg-red-500/10 hover:text-red-300 disabled:pointer-events-none disabled:opacity-45"
            >
              <TrashIcon className="size-3.5" />
              <span>{t('history.clearAll')}</span>
            </button>
          </div>
        </div>

        {(whereFilter || selectedIds.size > 0) && (
          <div className="flex flex-col gap-2 border-b border-(--input-border-color) bg-card/25 px-4 py-2">
            {whereFilter && (
              <div
                role="status"
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-accent/40 bg-accent/10 px-3 py-1.5 text-xs"
              >
                <div className="flex min-w-0 flex-wrap items-center gap-2">
                  <TimelineIcon className="size-3.5 shrink-0 text-accent" />
                  <span className="font-semibold text-(--color-workbench-foreground)">
                    {t('history.timeline.scopedTitle')}
                  </span>
                  <code className="truncate rounded bg-(--color-workbench-background)/80 px-2 py-0.5 font-mono text-accent">
                    {t('history.timeline.whereClause', { clause: whereFilter })}
                  </code>
                  <span className="text-text-muted">
                    {t('history.timeline.eventsCount', { count: items.length })}
                  </span>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => setWhereFilter('')}
                >
                  {t('history.timeline.clearScope')}
                </Button>
              </div>
            )}

            {selectedIds.size > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-accent/40 bg-accent/10 px-3 py-1.5 text-xs">
                <span>{t('history.batchSelected', { count: selectedIds.size })}</span>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => setSelectedIds(new Set(items.map((r) => r.id)))}
                  >
                    {t('history.selectAll')}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => setSelectedIds(new Set())}
                  >
                    {t('history.clearSelection')}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="text-red-400 hover:bg-red-500/15"
                    onClick={() => void handleDeleteIds(Array.from(selectedIds))}
                  >
                    {t('history.deleteSelected')}
                  </Button>
                </div>
              </div>
            )}
          </div>
        )}

        <Scrollable className="min-h-0 flex-1 p-4" aria-label={t('history.listLabel')}>
          {loading
            ? (
                <div aria-busy="true" data-testid="history-loading-skeleton" className="flex flex-col gap-3">
                  <span className="sr-only" role="status">{t('history.loading')}</span>
                  {Array.from({ length: 5 }, (_, i) => (
                    <div key={i} className="rounded-lg border border-(--input-border-color) bg-card/60 p-3">
                      <Skeleton className="mb-2 h-3.5 w-1/3" />
                      <Skeleton className="h-4 w-full" />
                      <Skeleton className="mt-2 h-3.5 w-1/2" />
                    </div>
                  ))}
                </div>
              )
            : loadError
              ? (
                  <div
                    role="alert"
                    className="mx-auto max-w-xl rounded-lg border border-red-500/40 bg-red-500/10 p-4 text-sm text-red-300"
                  >
                    {loadError}
                  </div>
                )
              : items.length === 0
                ? (
                    <div className="flex flex-col items-center gap-2 py-14 text-center">
                      <TimelineIcon className="size-9 text-text-muted/60" aria-hidden="true" />
                      <p className="text-sm font-medium text-(--color-workbench-foreground)">
                        {t('history.empty')}
                      </p>
                      <p className="max-w-xs text-xs text-text-muted">
                        {t('history.emptyDescription')}
                      </p>
                    </div>
                  )
                : (
                    <div className="flex flex-col gap-6">
                      {timelineBuckets.map((bucket) => {
                        const dayHeading
                          = bucket.kind === 'today'
                            ? t('history.timeline.today')
                            : bucket.kind === 'yesterday'
                              ? t('history.timeline.yesterday')
                              : new Intl.DateTimeFormat(i18n.language, {
                                  dateStyle: 'medium'
                                }).format(new Date(bucket.dateIso))

                        return (
                          <section
                            id={`history-day-${bucket.dayKey}`}
                            key={bucket.dayKey}
                            aria-label={dayHeading}
                            className="flex flex-col gap-3"
                          >
                            <div className="flex items-center gap-3">
                              <h2 className="text-xs font-semibold tracking-wide text-(--color-workbench-foreground) uppercase">
                                {dayHeading}
                              </h2>
                              <span className="rounded-full border border-(--input-border-color) bg-card px-2 py-0.5 text-caption text-text-muted tabular-nums">
                                {t('history.timeline.eventsCount', { count: bucket.items.length })}
                              </span>
                              <div className="h-px flex-1 bg-(--input-border-color)/70" />
                            </div>

                            <ul
                              role="list"
                              className="relative flex flex-col gap-3 pl-6 before:absolute before:inset-y-2 before:left-[9px] before:w-px before:bg-(--input-border-color)"
                            >
                              {bucket.items.map((record) => {
                                const isExpanded = expandedId === record.id
                                const detail = isExpanded && expandedDetail?.id === record.id
                                  ? expandedDetail
                                  : record
                                const isOk = record.status === 'ok'
                                const absDate = new Date(record.executedAt).toLocaleString(i18n.language)
                                const clockTime = formatTimelineClock(record.executedAt, i18n.language)
                                const verb = detectSqlVerb(record.sql)
                                const targetTable = record.targetTable ?? extractSqlTargetTable(record.sql)
                                const whereSig = record.whereSignature ?? extractSqlWhereSignature(record.sql)
                                const setChanges = verb === 'UPDATE' ? extractUpdateSetAssignments(record.sql, 4) : []
                                const isWhereFocused = Boolean(whereSig && whereFilter === whereSig)

                                return (
                                  <li
                                    key={record.id}
                                    className="relative"
                                  >
                                    <span
                                      aria-hidden="true"
                                      className={cn(
                                        'absolute top-4 -left-6 flex size-[19px] items-center justify-center rounded-full border-2 bg-(--color-workbench-background)',
                                        !isOk
                                          ? 'border-red-400'
                                          : isWhereFocused || record.favorite
                                            ? 'border-accent'
                                            : isWriteSqlQuery(record.sql)
                                              ? 'border-amber-400'
                                              : 'border-emerald-400'
                                      )}
                                    >
                                      <span
                                        className={cn(
                                          'size-2 rounded-full',
                                          !isOk
                                            ? 'bg-red-400'
                                            : isWhereFocused || record.favorite
                                              ? 'bg-accent'
                                              : isWriteSqlQuery(record.sql)
                                                ? 'bg-amber-400'
                                                : 'bg-emerald-400'
                                        )}
                                      />
                                    </span>

                                    <div
                                      className={cn(
                                        'overflow-hidden rounded-xl border bg-card transition-colors',
                                        isWhereFocused
                                          ? 'border-accent/60'
                                          : 'border-(--input-border-color)'
                                      )}
                                    >
                                      <div className="flex items-start gap-3 px-3.5 py-2.5">
                                        <div className="pt-1">
                                          <Checkbox.Root
                                            checked={selectedIds.has(record.id)}
                                            aria-label={t('history.selectItem', { id: record.id })}
                                            onCheckedChange={(c) => toggleSelect(record.id, c === true)}
                                          />
                                        </div>

                                        <button
                                          type="button"
                                          aria-pressed={record.favorite}
                                          aria-label={
                                            record.favorite
                                              ? t('history.unfavoriteAction')
                                              : t('history.favoriteAction')
                                          }
                                          onClick={() => void handleToggleFavorite(record.id)}
                                          className={cn(
                                            'mt-1 shrink-0 rounded p-1 transition-colors hover:bg-(--button-ghost-hover-background)',
                                            record.favorite ? 'text-amber-400' : 'text-text-muted'
                                          )}
                                        >
                                          <StarIcon filled={record.favorite} className="size-4" />
                                        </button>

                                        <div className="min-w-0 flex-1">
                                          <div className="flex flex-wrap items-center gap-2 text-xs text-text-muted">
                                            {clockTime && (
                                              <span
                                                title={absDate}
                                                className="font-mono font-medium text-(--color-workbench-foreground) tabular-nums"
                                              >
                                                {clockTime}
                                              </span>
                                            )}

                                            <span title={absDate}>
                                              {formatRelativeTime(record.executedAt, i18n.language)}
                                            </span>

                                            <span
                                              className={cn(
                                                'inline-flex items-center rounded border px-1.5 py-0.5 font-mono text-caption font-semibold',
                                                VERB_BADGE_STYLES[verb]
                                              )}
                                            >
                                              {verb}
                                            </span>

                                            <span
                                              className={cn(
                                                'inline-flex items-center rounded px-1.5 py-0.5 font-medium uppercase',
                                                isOk
                                                  ? 'bg-emerald-500/15 text-emerald-400'
                                                  : 'bg-red-500/15 text-red-400'
                                              )}
                                            >
                                              {record.status}
                                            </span>

                                            {record.connection && (
                                              <span className="rounded bg-(--button-ghost-hover-background) px-1.5 py-0.5 font-medium text-(--color-workbench-foreground)">
                                                {record.connection}
                                              </span>
                                            )}

                                            {record.database && (
                                              <span className="font-mono text-text-muted">
                                                {record.database}
                                              </span>
                                            )}

                                            {record.source && (
                                              <span className="rounded border border-(--input-border-color) px-1.5 py-0.5 text-caption">
                                                {record.source}
                                              </span>
                                            )}

                                            {record.durationMs !== null && record.durationMs !== undefined && (
                                              <span className="tabular-nums">{`${record.durationMs} ms`}</span>
                                            )}

                                            {record.rows !== null && record.rows !== undefined && (
                                              <span className="tabular-nums">
                                                {t('history.rowsCount', { count: record.rows })}
                                              </span>
                                            )}
                                          </div>

                                          {whereSig && (
                                            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                                              <button
                                                type="button"
                                                aria-pressed={isWhereFocused}
                                                onClick={() => setWhereFilter(isWhereFocused ? '' : whereSig)}
                                                title={t('history.actions.whereTimeline')}
                                                className={cn(
                                                  'inline-flex max-w-full items-center gap-1.5 rounded-md border px-2 py-0.5 font-mono text-xs transition-colors',
                                                  isWhereFocused
                                                    ? 'border-accent/60 bg-accent/15 text-accent'
                                                    : 'border-(--input-border-color) bg-(--input-background)/70 text-text-muted hover:border-accent/40 hover:text-(--color-workbench-foreground)'
                                                )}
                                              >
                                                <TimelineIcon className="size-3 shrink-0" />
                                                {targetTable && (
                                                  <span className="font-semibold text-(--color-workbench-foreground)">
                                                    {`${targetTable} ·`}
                                                  </span>
                                                )}
                                                <span className="truncate">
                                                  {t('history.timeline.whereClause', { clause: whereSig })}
                                                </span>
                                              </button>
                                            </div>
                                          )}

                                          {setChanges.length > 0 && (
                                            <div
                                              aria-label={t('history.timeline.changesLabel')}
                                              className="mt-1.5 flex flex-wrap items-center gap-1.5"
                                            >
                                              {setChanges.map((chg) => (
                                                <span
                                                  key={`${record.id}-${chg.column}`}
                                                  className="inline-flex max-w-xs items-center gap-1 truncate rounded border border-amber-500/25 bg-amber-500/10 px-1.5 py-0.5 font-mono text-caption text-amber-200"
                                                >
                                                  <span className="font-semibold">{chg.column}</span>
                                                  <span className="text-amber-400">=</span>
                                                  <span className="truncate">{chg.value}</span>
                                                </span>
                                              ))}
                                            </div>
                                          )}

                                          <button
                                            type="button"
                                            aria-expanded={isExpanded}
                                            onClick={() => void handleToggleExpand(record)}
                                            className="mt-1.5 block w-full text-left focus-visible:outline-none"
                                          >
                                            <SqlPreview code={firstLineSnippet(record.sql)} wrap={false} />
                                          </button>
                                        </div>

                                        <div className="flex shrink-0 items-center gap-1">
                                          {whereSig && (
                                            <Button
                                              type="button"
                                              size="sm"
                                              variant={isWhereFocused ? 'primary' : 'ghost'}
                                              title={t('history.actions.whereTimeline')}
                                              aria-label={t('history.actions.whereTimeline')}
                                              aria-pressed={isWhereFocused}
                                              onClick={() => setWhereFilter(isWhereFocused ? '' : whereSig)}
                                            >
                                              <TimelineIcon className="size-3.5" />
                                            </Button>
                                          )}

                                          <Button
                                            type="button"
                                            size="sm"
                                            variant="ghost"
                                            title={t('history.actions.rerun')}
                                            aria-label={t('history.actions.rerun')}
                                            disabled={executingRun || isServerUnavailable}
                                            onClick={() => handleRerunClick(record.sql, record.connection)}
                                          >
                                            <PlayIcon className="size-3.5" />
                                          </Button>

                                          <Button
                                            type="button"
                                            size="sm"
                                            variant="ghost"
                                            title={t('history.actions.openEditor')}
                                            onClick={() => setEditorDraftSql(detail.sql)}
                                          >
                                            {t('history.actions.openEditorShort')}
                                          </Button>

                                          <CopyButton
                                            value={detail.sql}
                                            variant="ghost"
                                            size="sm"
                                            title={t('history.actions.copy')}
                                            label={t('history.actions.copy')}
                                            copyAction={copySqlWithFeedback}
                                          />

                                          <Button
                                            type="button"
                                            size="sm"
                                            variant="ghost"
                                            title={t('history.actions.delete')}
                                            aria-label={t('history.actions.delete')}
                                            className="text-red-400 hover:bg-red-500/10"
                                            onClick={() => setPendingDeleteRecord(record)}
                                          >
                                            <TrashIcon className="size-3.5" />
                                          </Button>

                                          <Button
                                            type="button"
                                            size="sm"
                                            variant="ghost"
                                            aria-label={t('history.actions.toggleDetails')}
                                            aria-expanded={isExpanded}
                                            onClick={() => void handleToggleExpand(record)}
                                          >
                                            {isExpanded
                                              ? <ChevronUpIcon className="size-4" />
                                              : <ChevronDownIcon className="size-4" />}
                                          </Button>
                                        </div>
                                      </div>

                                      {isExpanded && (
                                        <div className="flex flex-col gap-3 border-t border-(--input-border-color)/60 bg-(--input-background)/40 px-4 py-3 text-xs">
                                          <div className="flex flex-wrap gap-x-6 gap-y-1 text-text-muted">
                                            <span>
                                              {`${t('history.details.executedAt')}: ${absDate}`}
                                            </span>
                                            {detail.host && (
                                              <span>{`${t('history.details.host')}: ${detail.host}`}</span>
                                            )}
                                            {detail.sqlTruncated && (
                                              <span className="font-medium text-amber-400">
                                                {t('history.details.truncatedNotice')}
                                              </span>
                                            )}
                                          </div>

                                          <div className="rounded-lg border border-(--input-border-color) bg-(--color-workbench-background) p-3">
                                            <SqlPreview code={detail.sql} wrap />
                                          </div>

                                          {detail.error && (
                                            <div
                                              role="alert"
                                              className="rounded-md border border-red-500/40 bg-red-500/10 p-2.5 font-mono text-red-300"
                                            >
                                              {detail.error}
                                            </div>
                                          )}
                                        </div>
                                      )}
                                    </div>
                                  </li>
                                )
                              })}
                            </ul>
                          </section>
                        )
                      })}
                    </div>
                  )}

          <div ref={sentinelRef} className="py-4 text-center">
            {hasMore && (
              <Button
                type="button"
                size="sm"
                variant="secondary"
                disabled={loadingMore}
                onClick={() => void loadMore()}
              >
                {loadingMore ? t('history.loadingMore') : t('history.loadMore')}
              </Button>
            )}
          </div>
        </Scrollable>
      </div>

      <AlertDialog.Root
        open={pendingWriteRun !== null}
        onOpenChange={(open) => {
          if (!open) setPendingWriteRun(null)
        }}
        status="warning"
      >
        <AlertDialog.Content>
          <AlertDialog.Header>
            <AlertDialog.Icon />
            <div>
              <AlertDialog.Title>{t('history.writeConfirm.title')}</AlertDialog.Title>
              <AlertDialog.Description>
                {t('history.writeConfirm.description', {
                  connection: pendingWriteRun?.targetConnection ?? ''
                })}
              </AlertDialog.Description>
            </div>
          </AlertDialog.Header>
          {pendingWriteRun && (
            <Scrollable orientation="both" className="max-h-40 rounded border border-(--input-border-color) bg-(--input-background) p-2.5 text-xs">
              <SqlPreview code={pendingWriteRun.sql} wrap />
            </Scrollable>
          )}
          <AlertDialog.Footer>
            <AlertDialog.Cancel onClick={() => setPendingWriteRun(null)}>
              {t('common.cancel')}
            </AlertDialog.Cancel>
            <AlertDialog.Action
              variant="warning"
              onClick={() => {
                if (pendingWriteRun) {
                  const { sql, targetConnection } = pendingWriteRun
                  setPendingWriteRun(null)
                  void executeOnTarget(sql, targetConnection)
                }
              }}
            >
              {t('history.writeConfirm.confirm')}
            </AlertDialog.Action>
          </AlertDialog.Footer>
        </AlertDialog.Content>
      </AlertDialog.Root>

      <Dialog.Root
        open={connectionSwitchPrompt !== null}
        onOpenChange={(open) => {
          if (!open) setConnectionSwitchPrompt(null)
        }}
      >
        <Dialog.Overlay />
        <Dialog.Content className="max-w-md p-5">
          <Dialog.Title>{t('history.connectionPrompt.title')}</Dialog.Title>
          <Dialog.Description className="mt-1">
            {connectionSwitchPrompt?.missing
              ? t('history.connectionPrompt.missingDescription', {
                  original: connectionSwitchPrompt.originalConnection
                })
              : t('history.connectionPrompt.differentDescription', {
                  original: connectionSwitchPrompt?.originalConnection ?? '',
                  active: activeConn.name ?? t('statusBar.notConnected')
                })}
          </Dialog.Description>

          {connectionSwitchPrompt && (
            <div className="mt-4 flex flex-col gap-3">
              <SelectField
                aria-label={t('history.connectionPrompt.selectTarget')}
                value={connectionSwitchPrompt.chosenConnection}
                matchTriggerWidth
                options={savedConnectionNames.map((n) => ({ value: n, label: n }))}
                onValueChange={(val) =>
                  setConnectionSwitchPrompt((prev) =>
                    prev ? { ...prev, chosenConnection: val } : prev)}
              />
              <div className="flex justify-end gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={() => setConnectionSwitchPrompt(null)}
                >
                  {t('common.cancel')}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="primary"
                  disabled={!connectionSwitchPrompt.chosenConnection}
                  onClick={() => {
                    const next = connectionSwitchPrompt
                    setConnectionSwitchPrompt(null)
                    if (!next) return
                    if (isWriteSqlQuery(next.sql)) {
                      setPendingWriteRun({
                        sql: next.sql,
                        targetConnection: next.chosenConnection
                      })
                    } else {
                      void executeOnTarget(next.sql, next.chosenConnection)
                    }
                  }}
                >
                  {t('history.connectionPrompt.continue')}
                </Button>
              </div>
            </div>
          )}
        </Dialog.Content>
      </Dialog.Root>

      <Dialog.Root
        open={editorDraftSql !== null}
        onOpenChange={(open) => {
          if (!open) setEditorDraftSql(null)
        }}
      >
        <Dialog.Overlay />
        <Dialog.Content className="max-w-2xl p-6">
          <Dialog.Title>{t('history.sqlEditorModal.title')}</Dialog.Title>
          <Dialog.Description className="mt-1">
            {t('history.sqlEditorModal.description')}
          </Dialog.Description>
          <textarea
            aria-label={t('history.sqlEditorModal.sqlLabel')}
            value={editorDraftSql ?? ''}
            onChange={(e) => setEditorDraftSql(e.target.value)}
            rows={10}
            className="mt-4 w-full rounded-lg border border-(--input-border-color) bg-(--input-background) p-3 font-mono text-xs text-(--input-foreground) outline-none focus:border-(--input-focus-border-color)"
          />
          <div className="mt-4 flex justify-end gap-2">
            <CopyButton
              value={editorDraftSql ?? ''}
              disabled={!editorDraftSql}
              size="sm"
              variant="secondary"
              copyAction={copySqlWithFeedback}
            >
              {t('history.actions.copy')}
            </CopyButton>
            <Button
              type="button"
              size="sm"
              variant="primary"
              disabled={!editorDraftSql?.trim() || executingRun}
              onClick={() => {
                if (editorDraftSql) {
                  const sql = editorDraftSql
                  setEditorDraftSql(null)
                  handleRerunClick(sql, activeConn.name)
                }
              }}
            >
              {t('history.actions.rerun')}
            </Button>
          </div>
        </Dialog.Content>
      </Dialog.Root>

      <Dialog.Root
        open={resultPreview !== null}
        onOpenChange={(open) => {
          if (!open) setResultPreview(null)
        }}
      >
        <Dialog.Overlay />
        <Dialog.Content className="max-w-3xl p-6">
          <Dialog.Title>{t('history.resultModal.title')}</Dialog.Title>
          <Dialog.Description className="mt-1">
            {t('history.rowsCount', { count: resultPreview?.result.rows.length ?? 0 })}
          </Dialog.Description>
          {resultPreview && (
            <Scrollable className="mt-4 max-h-80 rounded-lg border border-(--input-border-color)">
              <table className="w-full border-collapse text-left font-mono text-xs">
                <thead className="bg-(--input-background)">
                  <tr>
                    {resultPreview.result.columns.map((col) => (
                      <th
                        key={col}
                        className="border-b border-(--input-border-color) px-3 py-2 font-semibold"
                      >
                        {col}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {resultPreview.result.rows
                    .map((cells, offset) => ({
                      rowKey: `${offset}-${cells.slice(0, 3).map((v) => String(v ?? 'NULL')).join('|')}`,
                      cells: cells.map((value, colOffset) => ({
                        colKey: `${resultPreview.result.columns[colOffset] ?? 'col'}-${colOffset}`,
                        value
                      }))
                    }))
                    .map((row) => (
                      <tr key={row.rowKey} className="border-b border-(--input-border-color)/40">
                        {row.cells.map((cell) => (
                          <td key={`${row.rowKey}-${cell.colKey}`} className="px-3 py-1.5">
                            {cell.value ?? 'NULL'}
                          </td>
                        ))}
                      </tr>
                    ))}
                </tbody>
              </table>
            </Scrollable>
          )}
          <div className="mt-4 flex justify-end">
            <Button type="button" size="sm" variant="primary" onClick={() => setResultPreview(null)}>
              {t('updaterDialog.close')}
            </Button>
          </div>
        </Dialog.Content>
      </Dialog.Root>

      <AlertDialog.Root
        open={pendingDeleteRecord !== null}
        onOpenChange={(open) => {
          if (!open) setPendingDeleteRecord(null)
        }}
        status="danger"
        closeOnEscape
        closeOnOverlayClick
      >
        <AlertDialog.Content size="md" status="danger" placement="center" className="text-center">
          <AlertDialog.Header className="flex-col items-center px-6 pr-6 text-center">
            <AlertDialog.Icon />
            <div>
              <AlertDialog.Title>{t('history.deleteConfirm.title')}</AlertDialog.Title>
              <AlertDialog.Description>{t('history.deleteConfirm.description')}</AlertDialog.Description>
            </div>
          </AlertDialog.Header>
          {pendingDeleteRecord && (
            <Scrollable orientation="both" className="max-h-28 rounded border border-(--input-border-color) bg-(--input-background) p-2.5 text-left text-xs">
              <SqlPreview code={firstLineSnippet(pendingDeleteRecord.sql)} wrap={false} />
            </Scrollable>
          )}
          <AlertDialog.Footer className="justify-center sm:justify-center">
            <AlertDialog.Cancel onClick={() => setPendingDeleteRecord(null)}>
              {t('common.cancel')}
            </AlertDialog.Cancel>
            <AlertDialog.Action
              variant="danger"
              onClick={() => {
                if (!pendingDeleteRecord) return
                const targetId = pendingDeleteRecord.id
                setPendingDeleteRecord(null)
                void handleDeleteIds([targetId])
              }}
            >
              {t('history.deleteConfirm.confirm')}
            </AlertDialog.Action>
          </AlertDialog.Footer>
          <AlertDialog.Close />
        </AlertDialog.Content>
      </AlertDialog.Root>

      <AlertDialog.Root
        open={clearAllConfirmOpen}
        onOpenChange={(open) => {
          if (!open && !clearingAll) setClearAllConfirmOpen(false)
        }}
        status="danger"
        closeOnEscape={!clearingAll}
        closeOnOverlayClick={!clearingAll}
      >
        <AlertDialog.Content size="md" status="danger" placement="center" className="text-center">
          <AlertDialog.Header className="flex-col items-center px-6 pr-6 text-center">
            <AlertDialog.Icon />
            <div>
              <AlertDialog.Title>{t('history.clearAllConfirm.title')}</AlertDialog.Title>
              <AlertDialog.Description>{t('history.clearAllConfirm.description')}</AlertDialog.Description>
            </div>
          </AlertDialog.Header>
          <AlertDialog.Footer className="justify-center sm:justify-center">
            <AlertDialog.Cancel disabled={clearingAll} onClick={() => setClearAllConfirmOpen(false)}>
              {t('common.cancel')}
            </AlertDialog.Cancel>
            <AlertDialog.Action
              variant="danger"
              disabled={clearingAll}
              onClick={(e) => {
                e.preventDefault()
                void handleClearAllHistory()
              }}
            >
              {t('history.clearAllConfirm.confirm')}
            </AlertDialog.Action>
          </AlertDialog.Footer>
          <AlertDialog.Close />
        </AlertDialog.Content>
      </AlertDialog.Root>
    </div>
  )
}
