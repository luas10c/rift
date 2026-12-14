import {
  AnimatePresence,
  domAnimation,
  LazyMotion,
  m,
  useReducedMotion,
  type Transition
} from 'motion/react'
import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { useDebouncedValue } from '@tanstack/react-pacer'
import { useTranslation } from 'react-i18next'
import { useNavigate } from '@tanstack/react-router'

import { ReactComponent as SparklesSvg } from '#/assets/sparkles.svg'
import { ReactComponent as ChevronLeftIcon } from '#/assets/chevron-left.svg'
import { ReactComponent as ChevronRightIcon } from '#/assets/chevron-right.svg'
import { ReactComponent as ChevronsLeftIcon } from '#/assets/chevrons-left.svg'
import { ReactComponent as ChevronsRightIcon } from '#/assets/chevrons-right.svg'
import { executeCountQuery, executeQuery } from '#/bridge/database'
import {
  DEFAULT_ENGINE,
  type EngineId,
  iconBuildForEngine,
  normalizeEngine
} from '#/engines'
import { Scrollable } from '#/components/Scrollable'
import { AlertDialog } from '#/components/AlertDialog'
import { Button } from '#/components/Button'
import { ReactComponent as CloseIcon } from '#/assets/x.svg'
import { ReactComponent as TrashIcon } from '#/assets/trash.svg'
import { ReactComponent as TimelineIcon } from '#/assets/timeline.svg'
import { ItemIcon } from '#/components/ItemIcon'
import { ItemTooltip } from '#/components/ItemTooltip'
import { RefreshButton } from '#/components/RefreshButton'
import { SearchField } from '#/components/SearchField'
import { SelectField } from '#/components/SelectField'
import { toast } from '#/components/Toaster'
import { fetchItemPreview, type FoundItemPreview } from '#/utils/item-preview'
import { qualityColorFromValue } from '#/utils/item-quality'
import { parseWowColorName } from '#/utils/wow-color'
import { formatDraftClock } from '#/hooks/use-entity-draft'
import { useActiveConnection, useConnectionStore } from '#/state/connection'
import { useDatabaseMutationRevision } from '#/state/database-mutations'
import { getEntitySearchState, setEntitySearchState } from '#/state/entity-search-state'
import {
  deleteDraft,
  isNewEntityDraftId,
  listDrafts,
  normalizeDraftEntityType,
  type EditorDraftRecord
} from '#/utils/draft-db'
import {
  requestDraftRestore,
  requestNewEntity
} from '#/state/entity-requests'
import {
  clearRecents,
  recordRecentOpen,
  removeRecent,
  updateRecentMetadata,
  useEntityRecents
} from '#/state/entity-recents'
import {
  EXPLORER_EDITOR_TYPES,
  EXPLORER_ENTITY_TYPES,
  buildExplorerSearchCountQuery,
  buildExplorerSearchQuery,
  editorRouteForType,
  fetchEntityTitle,
  fetchNextFreeId,
  mapExplorerSearchRows,
  type ExplorerEditorType,
  type ExplorerEntityType,
  type ExplorerEntityTypeMeta,
  type ExplorerSearchResult
} from '#/utils/explorer-entity-types'
import type { DraftEntityType } from '#/bridge/drafts'
import { cn } from '#/utils/cn'
import { formatRelative } from '#/utils/format-relative'
import { visiblePageNumbers } from '#/utils/pagination'

const SEARCH_DEBOUNCE_MS = 300
const POPOVER_SPRING: Transition = { type: 'spring', bounce: 0, duration: 0.2 }
const REDUCED_MOTION: Transition = { duration: 0.1, ease: 'linear' }
/**
 * Rows fetched per entity type on each search page. In the "all" scope every
 * type is paged with the same page number/offset (synchronized paging), so a
 * page shows the first rows of each type rather than a single global slice.
 */
const SEARCH_PAGE_SIZE = 25

/**
 * Compact server-side pagination footer for the search popover, following the
 * same pattern as `TemplatePagination` (first/previous/windowed numbers/
 * next/last). Rendered only when the search spans more than one page.
 */
function SearchPagination({
  page,
  totalPages,
  searching,
  onPageChange
}: {
  page: number
  totalPages: number
  searching: boolean
  onPageChange: (nextPage: number) => void
}) {
  const { t } = useTranslation()
  if (totalPages <= 1) return null

  const navBase = 'flex size-7 items-center justify-center rounded-md text-text-muted transition-colors hover:bg-(--button-ghost-hover-background) hover:text-(--color-workbench-foreground) disabled:cursor-not-allowed disabled:opacity-40'
  const goTo = (target: number) => {
    onPageChange(Math.min(totalPages, Math.max(1, target)))
  }

  return (
    <div className="flex items-center justify-between gap-2 border-t border-(--input-border-color) px-3 py-2">
      <span className="text-xs text-text-muted tabular-nums">
        {t('explorer.pagination.pageOf', { page, total: totalPages })}
      </span>
      <div className="flex items-center gap-0.5">
        <button
          type="button"
          aria-label={t('explorer.pagination.firstPage')}
          disabled={page <= 1 || searching}
          onClick={() => goTo(1)}
          className={navBase}
        >
          <ChevronsLeftIcon className="size-3.5" />
        </button>
        <button
          type="button"
          aria-label={t('explorer.pagination.previousPage')}
          disabled={page <= 1 || searching}
          onClick={() => goTo(page - 1)}
          className={navBase}
        >
          <ChevronLeftIcon className="size-3.5" />
        </button>
        {visiblePageNumbers(page, totalPages).map((pageNumber) => {
          const isActive = pageNumber === page
          return (
            <button
              key={pageNumber}
              type="button"
              aria-current={isActive ? 'page' : undefined}
              aria-label={t('explorer.pagination.page', { page: pageNumber })}
              disabled={searching}
              onClick={() => goTo(pageNumber)}
              className={cn(
                'flex h-7 min-w-7 items-center justify-center rounded-md px-1.5 text-xs font-medium tabular-nums transition-colors focus-visible:ring-2 focus-visible:ring-accent/40 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-60',
                isActive
                  ? 'bg-(--button-primary-background) font-semibold text-(--button-primary-foreground)'
                  : 'text-text-muted hover:bg-(--button-ghost-hover-background) hover:text-(--color-workbench-foreground)'
              )}
            >
              {pageNumber}
            </button>
          )
        })}
        <button
          type="button"
          aria-label={t('explorer.pagination.nextPage')}
          disabled={page >= totalPages || searching}
          onClick={() => goTo(page + 1)}
          className={navBase}
        >
          <ChevronRightIcon className="size-3.5" />
        </button>
        <button
          type="button"
          aria-label={t('explorer.pagination.lastPage')}
          disabled={page >= totalPages || searching}
          onClick={() => goTo(totalPages)}
          className={navBase}
        >
          <ChevronsRightIcon className="size-3.5" />
        </button>
      </div>
    </div>
  )
}

const EDITOR_ROUTES: Record<DraftEntityType, string> = {
  item: '/items',
  creature: '/creatures',
  quest: '/quests',
  gameobject: '/gameobjects'
}

/** Searchable scopes: every known type + an "all editable types" scope. */
type SearchScope = ExplorerEntityType | 'all'

function SparklesIcon({ className }: { className?: string }) {
  return <SparklesSvg className={className} aria-hidden="true" />
}

function EntityTypeIcon({
  type,
  className
}: {
  type: string
  className?: string
}) {
  const meta = EXPLORER_ENTITY_TYPES.find((m) => m.id === type)
  const Icon = meta?.icon ?? SparklesIcon
  return <Icon className={className} />
}

/** Item icon when a display id is known; otherwise the type glyph. */
function EntityIcon({
  type,
  displayId,
  engine,
  title
}: {
  type: string
  displayId?: number | null
  engine: string
  title?: string
}) {
  if (type === 'item' && displayId) {
    // Callers pass the already-resolved build (e.g. "18414"); only map
    // through iconBuildForEngine when given an engine id.
    const build = /^\d+$/.test(engine.trim()) ? engine.trim() : iconBuildForEngine(engine)
    return (
      <ItemIcon
        displayId={displayId}
        build={build}
        size={28}
        alt={title ?? ''}
        className="size-7 shrink-0 rounded-md border border-(--input-border-color) bg-(--input-background) object-cover"
      />
    )
  }
  return (
    <span
      className="flex size-7 shrink-0 items-center justify-center rounded-md border border-(--input-border-color) bg-(--input-background) text-text-muted"
      aria-hidden="true"
      data-engine={engine}
    >
      <EntityTypeIcon type={type} className="size-4" />
    </span>
  )
}

function resolveItemDisplay(
  rawName: string,
  fallbackId: string | number,
  quality?: string | null
) {
  const parsed = parseWowColorName(rawName)
  const text = parsed.text.trim() || `#${fallbackId}`
  const hasQuality
    = quality !== null && quality !== undefined && quality !== ''
  const color
    = parsed.color ?? (hasQuality ? qualityColorFromValue(quality) : undefined)
  return { text, color }
}

function EntityTitle({
  type,
  rawName,
  fallbackId,
  quality
}: {
  type: string
  rawName: string
  fallbackId: string | number
  quality?: string | null
}) {
  const display
    = type === 'item'
      ? resolveItemDisplay(rawName, fallbackId, quality)
      : { text: rawName || `#${fallbackId}`, color: undefined }

  return (
    <span
      className={cn(
        'block truncate text-sm font-medium',
        !display.color && 'text-(--color-workbench-foreground)'
      )}
      style={display.color ? { color: display.color } : undefined}
    >
      {display.text}
    </span>
  )
}

export function Explorer() {
  const { t, i18n } = useTranslation()
  const prefersReducedMotion = useReducedMotion()
  const navigate = useNavigate()
  const activeConnection = useActiveConnection()
  const { isServerUnavailable } = useConnectionStore()

  const engine = normalizeEngine(activeConnection.engine ?? DEFAULT_ENGINE)
  const connId = activeConnection.name?.trim() || 'default'
  const hasConnection = activeConnection.connected && !isServerUnavailable
  const iconBuild = iconBuildForEngine(engine)
  const mutationRevision = useDatabaseMutationRevision()

  // ---------------------------------------------------------------- search
  const [scope, setScope] = useState<SearchScope>('all')
  // Search text is kept per scope: returning to a type restores its last query.
  const [queryByScope, setQueryByScope] = useState<Partial<Record<SearchScope, string>>>(() => {
    const initial: Partial<Record<SearchScope, string>> = {}
    for (const s of ['all', ...EXPLORER_ENTITY_TYPES.map((m) => m.id)] as Array<SearchScope>) {
      const text = getEntitySearchState(`explorer:${s}`)?.query.text
      if (text) initial[s] = text
    }
    return initial
  })

  useEffect(() => {
    for (const [s, text] of Object.entries(queryByScope)) {
      setEntitySearchState(`explorer:${s}`, { query: { text: text ?? '' }, filters: {} })
    }
  }, [queryByScope])
  const query = queryByScope[scope] ?? ''
  const setQuery = (value: string) => {
    setQueryByScope((prev) => (prev[scope] === value ? prev : { ...prev, [scope]: value }))
  }
  const [results, setResults] = useState<ExplorerSearchResult[]>([])
  const [searching, setSearching] = useState(false)
  const [searchError, setSearchError] = useState<string | null>(null)
  const [hasSearched, setHasSearched] = useState(false)
  const [searchDismissed, setSearchDismissed] = useState(false)
  const [searchPage, setSearchPage] = useState(1)
  // Matching row count per searched type, from `COUNT(*)`; drives the
  // pagination footer (total pages = largest per-type page count).
  const [searchCounts, setSearchCounts] = useState<
    Partial<Record<ExplorerEntityType, number>>
  >({})
  const searchTotalCount = Object.values(searchCounts).reduce(
    (sum, count) => sum + (count ?? 0),
    0
  )
  const searchTotalPages = Math.max(
    1,
    ...Object.values(searchCounts).map((count) =>
      Math.ceil((count ?? 0) / SEARCH_PAGE_SIZE))
  )
  const searchSectionRef = useRef<HTMLElement | null>(null)
  const searchSeqRef = useRef(0)

  // Dismiss the search-results popover with Escape or an outside click;
  // typing or searching again reopens it.
  useEffect(() => {
    if (searchDismissed) return undefined
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setSearchDismissed(true)
    }
    const onPointerDown = (event: MouseEvent) => {
      const section = searchSectionRef.current
      if (section && !section.contains(event.target as Node)) {
        setSearchDismissed(true)
      }
    }
    document.addEventListener('keydown', onKeyDown)
    document.addEventListener('mousedown', onPointerDown)
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      document.removeEventListener('mousedown', onPointerDown)
    }
  }, [searchDismissed])

  let searchableTypes: ExplorerEntityType[]
  if (scope === 'all') {
    searchableTypes = EXPLORER_EDITOR_TYPES.map((m) => m.id)
  } else {
    const meta = EXPLORER_ENTITY_TYPES.find((m) => m.id === scope)
    searchableTypes = meta?.table ? [meta.id] : []
  }

  const runSearch = async (rawQuery: string, page = 1) => {
    setSearchDismissed(false)
    const trimmed = rawQuery.trim()
    const seq = ++searchSeqRef.current

    if (!hasConnection) {
      setResults([])
      setSearchCounts({})
      setSearchPage(1)
      setSearchError(null)
      setHasSearched(trimmed !== '')
      return
    }
    if (trimmed === '' || searchableTypes.length === 0) {
      setResults([])
      setSearchCounts({})
      setSearchPage(1)
      setSearchError(null)
      setHasSearched(false)
      return
    }

    setSearching(true)
    setSearchError(null)
    try {
      // Phase 1: per-type totals, so the requested page can be clamped to the
      // valid range before fetching rows (e.g. after rows were deleted).
      const countOutcomes = await Promise.allSettled(
        searchableTypes.map(async (type) => {
          const built = buildExplorerSearchCountQuery(engine, type, trimmed)
          if (!built) return 0
          return executeCountQuery(built.sql, built.values, {
            source: 'explorer'
          })
        })
      )
      if (seq !== searchSeqRef.current) return

      const counts: Partial<Record<ExplorerEntityType, number>> = {}
      const failures: string[] = []
      searchableTypes.forEach((type, index) => {
        const outcome = countOutcomes[index]
        if (outcome?.status === 'fulfilled') {
          counts[type] = outcome.value
        } else {
          counts[type] = 0
          if (outcome?.status === 'rejected') failures.push(String(outcome.reason))
        }
      })
      const totalPages = Math.max(
        1,
        ...Object.values(counts).map((count) =>
          Math.ceil((count ?? 0) / SEARCH_PAGE_SIZE))
      )
      const safePage = Math.min(Math.max(1, Math.trunc(page) || 1), totalPages)
      const offset = (safePage - 1) * SEARCH_PAGE_SIZE

      // Phase 2: the requested slice of every type (same offset in "all").
      const settled = await Promise.allSettled(
        searchableTypes.map(async (type) => {
          const built = buildExplorerSearchQuery(
            engine,
            type,
            trimmed,
            SEARCH_PAGE_SIZE,
            offset
          )
          if (!built) return [] as ExplorerSearchResult[]
          const res = await executeQuery({
            query: built.sql,
            values: built.values,
            limit: SEARCH_PAGE_SIZE,
            source: 'explorer'
          })
          return mapExplorerSearchRows(type, res.columns, res.rows)
        })
      )
      if (seq !== searchSeqRef.current) return

      const merged: ExplorerSearchResult[] = []
      const rowFailures: string[] = []
      for (const outcome of settled) {
        if (outcome.status === 'fulfilled') merged.push(...outcome.value)
        else rowFailures.push(String(outcome.reason))
      }
      if (
        merged.length === 0
        && rowFailures.length === settled.length
        && rowFailures.length > 0
      ) {
        setSearchError(rowFailures[0] ?? failures[0] ?? null)
        setResults([])
        setSearchCounts({})
        setSearchPage(1)
      } else {
        setResults(merged)
        setSearchCounts(counts)
        setSearchPage(safePage)
      }
      setHasSearched(true)
    } catch (error) {
      if (seq !== searchSeqRef.current) return
      setSearchError(String(error))
      setResults([])
      setSearchCounts({})
      setSearchPage(1)
      setHasSearched(true)
    } finally {
      if (seq === searchSeqRef.current) setSearching(false)
    }
  }

  const goToSearchPage = (nextPage: number) => {
    if (searching || nextPage === searchPage) return
    const clamped = Math.min(
      searchTotalPages,
      Math.max(1, Math.trunc(nextPage) || 1)
    )
    if (clamped === searchPage) return
    setSearchPage(clamped)
    void runSearch(query, clamped)
  }

  const [debouncedQueries] = useDebouncedValue(queryByScope, { wait: SEARCH_DEBOUNCE_MS })
  const debouncedQuery = debouncedQueries[scope] ?? ''
  const runSearchFromEffect = useEffectEvent(runSearch)

  // Debounced live search
  useEffect(() => {
    void runSearchFromEffect(debouncedQuery)
  }, [debouncedQuery, scope, engine, hasConnection])

  // ------------------------------------------------------------ create new
  const [nextFreeIds, setNextFreeIds] = useState<
    Partial<Record<ExplorerEditorType, number | null>>
  >({})
  const [nextFreeLoading, setNextFreeLoading] = useState(false)
  const [creatingType, setCreatingType] = useState<ExplorerEditorType | null>(
    null
  )

  const refreshNextFreeIds = async () => {
    if (!hasConnection) {
      setNextFreeIds({})
      return
    }
    setNextFreeLoading(true)
    const entries = await Promise.allSettled(
      EXPLORER_EDITOR_TYPES.map(async (meta) => {
        const id = await fetchNextFreeId(engine, meta.id)
        return [meta.id, id] as const
      })
    )
    const next: Partial<Record<ExplorerEditorType, number | null>> = {}
    for (const outcome of entries) {
      if (outcome.status === 'fulfilled')
        next[outcome.value[0]] = outcome.value[1]
    }
    setNextFreeIds(next)
    setNextFreeLoading(false)
  }

  const refreshNextFreeIdsFromEffect = useEffectEvent(refreshNextFreeIds)

  useEffect(() => {
    void refreshNextFreeIdsFromEffect()
  }, [hasConnection, engine])

  const createNew = async (type: ExplorerEditorType) => {
    const route = editorRouteForType(type)
    if (!route) return
    setCreatingType(type)
    try {
      let suggestedId: string | undefined
      if (hasConnection) {
        const suggested = await fetchNextFreeId(engine, type).catch(
          () => null
        )
        if (suggested !== null) suggestedId = String(suggested)
      }
      requestNewEntity({
        connectionName: connId,
        entityType: type,
        suggestedId
      })
      void navigate({ to: route })
    } catch (error) {
      toast.error(t('explorer.createNew.errorTitle'), {
        description: String(error)
      })
    } finally {
      setCreatingType(null)
    }
  }

  // -------------------------------------------------------------- recents
  const recents = useEntityRecents()
  const myRecents = (recents.filter((r) => r.connectionName === connId))
  const [clearRecentsOpen, setClearRecentsOpen] = useState(false)

  // --------------------------------------------------------------- drafts
  const [drafts, setDrafts] = useState<EditorDraftRecord[]>([])
  const [loadedDraftsConnId, setLoadedDraftsConnId] = useState<string | null>(null)
  const draftsLoading = loadedDraftsConnId !== connId
  const [draftsRefreshing, setDraftsRefreshing] = useState(false)
  const draftsRequestRef = useRef(0)

  const reloadDrafts = async () => {
    const requestId = ++draftsRequestRef.current
    try {
      const list = await listDrafts(connId)
      if (draftsRequestRef.current !== requestId) return
      setDrafts(list)
    } catch {
      if (draftsRequestRef.current === requestId) setDrafts([])
    } finally {
      if (draftsRequestRef.current === requestId) setLoadedDraftsConnId(connId)
    }
  }

  const handleRefreshDrafts = async () => {
    setDraftsRefreshing(true)
    try {
      await reloadDrafts()
    } finally {
      setDraftsRefreshing(false)
    }
  }

  const reloadDraftsFromEffect = useEffectEvent(reloadDrafts)

  useEffect(() => {
    void reloadDraftsFromEffect()
  }, [connId])

  const prevMutationRef = useRef(mutationRevision)
  useEffect(() => {
    if (prevMutationRef.current === mutationRevision) return
    prevMutationRef.current = mutationRevision
    void reloadDraftsFromEffect()
    void refreshNextFreeIdsFromEffect()
    if (hasSearched && query.trim() !== '') {
      void runSearchFromEffect(query)
    }
  }, [mutationRevision, hasSearched, query])

  const metadataEntries = [...myRecents]
  const metadataEntriesKey = metadataEntries.map((entry) => [
    entry.connectionName,
    entry.entityType,
    entry.entityId,
    entry.title,
    entry.displayId ?? '',
    entry.quality ?? ''
  ].join(':')).join('|')

  const getMetadataEntries = useEffectEvent(() => metadataEntries)
  const syncedMetadataKeysRef = useRef<Set<string>>(new Set())
  useEffect(() => {
    if (!hasConnection) return
    let cancelled = false
    const seen = new Set<string>()
    const targets: Array<{ entityType: DraftEntityType, entityId: string }> = []
    for (const entry of getMetadataEntries()) {
      const scopeKey = `${connId}:${engine}:${mutationRevision}:${entry.entityType}:${entry.entityId}`
      if (seen.has(scopeKey) || syncedMetadataKeysRef.current.has(scopeKey)) {
        continue
      }
      seen.add(scopeKey)
      syncedMetadataKeysRef.current.add(scopeKey)
      targets.push({ entityType: entry.entityType, entityId: entry.entityId })
    }
    if (targets.length === 0) return

    void Promise.allSettled(
      targets.map(async ({ entityType, entityId }) => {
        if (entityType === 'item') {
          const entryNum = Number(entityId)
          if (!Number.isFinite(entryNum) || entryNum <= 0) return
          const preview = await fetchItemPreview(engine, entryNum)
          if (cancelled || preview === 'missing') return
          const patch = {
            connectionName: connId,
            entityType,
            entityId,
            title: preview.name,
            displayId: preview.displayId > 0 ? preview.displayId : null,
            quality: preview.quality !== '' ? preview.quality : null
          }
          updateRecentMetadata(patch)
          return
        }
        const liveTitle = await fetchEntityTitle(engine, entityType, entityId)
        if (cancelled || !liveTitle) return
        const patch = {
          connectionName: connId,
          entityType,
          entityId,
          title: liveTitle
        }
        updateRecentMetadata(patch)
      })
    )

    return () => {
      cancelled = true
    }
  }, [connId, engine, hasConnection, mutationRevision, metadataEntriesKey])

  // ------------------------------------------------------------- open entity
  const openEntity = (params: {
    entityType: DraftEntityType
    entityId: string
    title: string
    displayId?: number | null
    quality?: string | null
    route?: string | null
  }) => {
    const route = params.route ?? editorRouteForType(params.entityType)
    if (!route) return
    recordRecentOpen({
      connectionName: connId,
      entityType: params.entityType,
      entityId: params.entityId,
      title: params.title,
      displayId: params.displayId ?? null,
      quality: params.quality ?? null
    })
    const entryNum = Number(params.entityId)
    const entrySearch = Number.isFinite(entryNum) && entryNum > 0
      ? { entry: Math.trunc(entryNum) }
      : {}
    void navigate({ to: route, search: entrySearch })
  }

  const openResult = (result: ExplorerSearchResult) => {
    const route = editorRouteForType(result.type)
    if (!route || !(result.type in EDITOR_ROUTES)) return
    openEntity({
      entityType: result.type as DraftEntityType,
      entityId: String(result.id),
      title: result.name || `#${result.id}`,
      displayId: result.displayId,
      quality: result.quality ?? null,
      route
    })
  }

  // ----------------------------------------------------------------- drafts
  const restoreDraft = (draft: EditorDraftRecord) => {
    const entityType = normalizeDraftEntityType(
      draft.entityType ?? draft.entityKind ?? 'item'
    )
    const id = String(draft.entityId ?? draft.entry ?? '')
    requestDraftRestore({
      connectionName: draft.connectionName || connId,
      entityType,
      entityId: id
    })
    void navigate({ to: EDITOR_ROUTES[entityType] })
  }

  const discardDraft = async (draft: EditorDraftRecord) => {
    const entityType = normalizeDraftEntityType(
      draft.entityType ?? draft.entityKind ?? 'item'
    )
    const id = String(draft.entityId ?? draft.entry ?? '')
    try {
      await deleteDraft(
        draft.connectionName || connId,
        draft.engine,
        entityType,
        id
      )
    } finally {
      await reloadDrafts()
    }
  }

  // ------------------------------------------------------------------ tabs
  const [activeTab, setActiveTab] = useState<'recents' | 'drafts'>('recents')

  // ------------------------------------------------------------------- UI
  const scopeOptions = [
    { value: 'all', label: t('explorer.search.allTypes') },
    ...EXPLORER_ENTITY_TYPES.map((meta) => ({
      value: meta.id,
      label: t(meta.labelKey)
    }))
  ]

  const scopeMeta
    = scope === 'all'
      ? null
      : (EXPLORER_ENTITY_TYPES.find((m) => m.id === scope) ?? null)
  const scopeSupported = scope === 'all' || Boolean(scopeMeta?.table)

  return (
    <LazyMotion features={domAnimation}>
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-(--color-workbench-background)">
        <Scrollable className="min-h-0 flex-1" orientation="vertical">
          <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-5 pt-10 pb-8">
            <header className="flex flex-col items-center gap-1.5 text-center">
              <h1 className="text-xl font-semibold tracking-tight text-(--color-workbench-foreground)">
                {t('explorer.title')}
              </h1>
              <p className="text-xs text-text-muted">
                {t('explorer.subtitle')}
              </p>
            </header>

            <section
              ref={searchSectionRef}
              aria-label={t('explorer.search.sectionLabel')}
              className="relative flex w-full flex-col gap-2"
            >
              <div className="flex flex-col gap-2 rounded-xl border border-(--input-border-color) bg-card p-1.5 sm:flex-row sm:items-center">
                <div className="w-full shrink-0 sm:w-40">
                  <SelectField
                    id="explorer-type"
                    aria-label={t('explorer.search.typeLabel')}
                    value={scope}
                    onValueChange={(v) => setScope(v as SearchScope)}
                    options={scopeOptions}
                    matchTriggerWidth
                  />
                </div>
                <span aria-hidden="true" className="hidden h-6 w-px shrink-0 bg-(--input-border-color) sm:block" />
                <SearchField
                  id="explorer-search"
                  aria-label={t('explorer.search.placeholder')}
                  size="lg"
                  value={query}
                  onValueChange={(value) => {
                    setQuery(value)
                    setSearchDismissed(false)
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault()
                      void runSearch(query)
                    }
                  }}
                  placeholder={t('explorer.search.placeholder')}
                  disabled={!scopeSupported}
                  clearAriaLabel={t('explorer.search.clear')}
                  rootClassName="min-w-0 flex-1 border-transparent bg-transparent focus-within:border-transparent focus-within:ring-0"
                />
              </div>

              {!scopeSupported && scopeMeta && (
                <p className="mx-auto inline-flex w-fit rounded bg-amber-500/10 px-2 py-0.5 text-caption font-medium text-amber-300">
                  {t('explorer.search.noEditor', {
                    type: t(scopeMeta.labelKey)
                  })}
                </p>
              )}

              <AnimatePresence>
                {scopeSupported && hasConnection && !searchDismissed && (hasSearched || searching || searchError !== null || results.length > 0) && (
                  <m.div
                    key="explorer-search-results"
                    initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -4, scale: 0.99 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -4, scale: 0.99 }}
                    transition={prefersReducedMotion ? REDUCED_MOTION : POPOVER_SPRING}
                    className="absolute inset-x-0 top-full z-30 mt-2 flex max-h-96 origin-top flex-col overflow-hidden rounded-xl border border-(--input-border-color) bg-card shadow-none"
                  >
                    {searching
                      ? (
                          <p className="m-auto px-4 py-8 text-center text-sm text-text-muted">
                            {t('explorer.search.searching')}
                          </p>
                        )
                      : searchError
                        ? (
                            <p
                              role="alert"
                              className="px-4 py-8 text-center text-sm text-red-400"
                            >
                              {t('explorer.search.error')}
                              :
                              {searchError}
                            </p>
                          )
                        : results.length === 0
                          ? (
                              <p className="m-auto px-4 py-8 text-center text-sm text-text-muted">
                                {hasSearched
                                  ? t('explorer.search.noResults')
                                  : t('explorer.search.hint')}
                              </p>
                            )
                          : (
                              <>
                                <div className="border-b border-(--input-border-color)/60 px-4 py-2 text-xs text-text-muted">
                                  {t('explorer.search.resultsCount', {
                                    count: searchTotalCount
                                  })}
                                </div>
                                <Scrollable className="min-h-0 flex-1">
                                  <ul
                                    role="list"
                                    className="divide-y divide-(--input-border-color)/50"
                                  >
                                    {results.map((result) => {
                                      const key = `${result.type}:${result.id}`
                                      return (
                                        <li
                                          key={key}
                                          className="flex items-center gap-2 px-3 py-2 transition-colors hover:bg-(--button-ghost-hover-background)"
                                        >
                                          <button
                                            type="button"
                                            onClick={() => openResult(result)}
                                            className="flex min-w-0 flex-1 items-center gap-3 rounded-md p-1 text-left focus-visible:ring-2 focus-visible:ring-(--input-border-color) focus-visible:outline-none"
                                          >
                                            <EntityIcon
                                              type={result.type}
                                              displayId={result.displayId}
                                              engine={iconBuild}
                                              title={result.name}
                                            />
                                            <span className="min-w-0 flex-1">
                                              <EntityTitle
                                                type={result.type}
                                                rawName={result.name}
                                                fallbackId={result.id}
                                                quality={result.quality}
                                              />
                                              <span className="block truncate text-xs text-text-muted">
                                                <span className="mr-2 inline-flex items-center gap-1">
                                                  <EntityTypeIcon
                                                    type={result.type}
                                                    className="size-3"
                                                  />
                                                  {t(
                                                    EXPLORER_ENTITY_TYPES.find(
                                                      (m) => m.id === result.type
                                                    )?.labelKey ?? result.type
                                                  )}
                                                </span>
                                                <span className="font-mono">
                                                  #
                                                  {result.id}
                                                </span>
                                                {result.detail
                                                  ? (
                                                      <span>
                                                        {' '}
                                                        ·
                                                        {result.detail}
                                                      </span>
                                                    )
                                                  : null}
                                              </span>
                                            </span>
                                          </button>
                                        </li>
                                      )
                                    })}
                                  </ul>
                                </Scrollable>
                                <SearchPagination
                                  page={searchPage}
                                  totalPages={searchTotalPages}
                                  searching={searching}
                                  onPageChange={goToSearchPage}
                                />
                              </>
                            )}
                  </m.div>
                )}
              </AnimatePresence>
            </section>

            <div
              role="group"
              aria-label={t('explorer.createNew.title')}
              className="flex flex-wrap items-center justify-center gap-2"
            >
              {EXPLORER_EDITOR_TYPES.map((meta) => {
                const suggested = nextFreeIds[meta.id]
                const busy = creatingType === meta.id
                return (
                  <button
                    key={meta.id}
                    type="button"
                    disabled={!hasConnection || busy}
                    onClick={() => void createNew(meta.id)}
                    aria-label={t('explorer.createNew.shortcut', {
                      type: t(meta.labelKey)
                    })}
                    title={t('explorer.createNew.nextFreeId')}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-(--input-border-color) bg-card px-3 py-1.5 text-xs font-medium text-(--color-workbench-foreground) transition-colors hover:border-(--color-workbench-foreground)/25 hover:bg-(--button-secondary-hover-background) focus-visible:ring-2 focus-visible:ring-(--input-border-color) focus-visible:outline-none active:scale-98 disabled:cursor-not-allowed disabled:opacity-55"
                  >
                    <span aria-hidden="true" className="text-text-muted">+</span>
                    <span>{t(meta.labelKey)}</span>
                    <span className="font-mono text-caption text-text-muted tabular-nums">
                      {nextFreeLoading
                        ? '…'
                        : suggested !== null && suggested !== undefined
                          ? `#${suggested}`
                          : '—'}
                    </span>
                  </button>
                )
              })}
            </div>

            <div className="flex flex-col gap-3 pt-2">
              <div className="flex items-center justify-between gap-2 border-b border-(--input-border-color)">
                <div role="tablist" className="flex items-center gap-1">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeTab === 'recents'}
                    onClick={() => setActiveTab('recents')}
                    className={cn(
                      'relative flex cursor-pointer items-center gap-2 px-3 py-2 text-xs font-medium transition-colors focus-visible:ring-2 focus-visible:ring-(--input-border-color) focus-visible:outline-none',
                      activeTab === 'recents'
                        ? 'text-(--color-workbench-foreground)'
                        : 'text-text-muted hover:text-(--color-workbench-foreground)'
                    )}
                  >
                    <span>{t('explorer.recents.title')}</span>
                    <span className="rounded-full bg-(--button-ghost-hover-background) px-1.5 py-px text-caption text-text-muted tabular-nums">
                      {myRecents.length}
                    </span>
                    {activeTab === 'recents' && (
                      <m.span
                        layoutId="explorer-active-tab-indicator"
                        transition={prefersReducedMotion ? REDUCED_MOTION : POPOVER_SPRING}
                        className="absolute inset-x-0 -bottom-px h-0.5 bg-accent"
                      />
                    )}
                  </button>

                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeTab === 'drafts'}
                    onClick={() => setActiveTab('drafts')}
                    className={cn(
                      'relative flex cursor-pointer items-center gap-2 px-3 py-2 text-xs font-medium transition-colors focus-visible:ring-2 focus-visible:ring-(--input-border-color) focus-visible:outline-none',
                      activeTab === 'drafts'
                        ? 'text-(--color-workbench-foreground)'
                        : 'text-text-muted hover:text-(--color-workbench-foreground)'
                    )}
                  >
                    {drafts.length > 0 && (
                      <span className="size-1.5 rounded-full bg-amber-400" aria-hidden="true" />
                    )}
                    <span>{t('explorer.drafts.title')}</span>
                    <span className="rounded-full bg-(--button-ghost-hover-background) px-1.5 py-px text-caption text-text-muted tabular-nums">
                      {drafts.length}
                    </span>
                    {activeTab === 'drafts' && (
                      <m.span
                        layoutId="explorer-active-tab-indicator"
                        transition={prefersReducedMotion ? REDUCED_MOTION : POPOVER_SPRING}
                        className="absolute inset-x-0 -bottom-px h-0.5 bg-accent"
                      />
                    )}
                  </button>
                </div>

                {activeTab === 'recents'
                  ? (
                      myRecents.length > 0 && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="mb-1 h-7 gap-1.5 px-2 text-xs text-text-muted hover:text-red-400"
                          onClick={() => setClearRecentsOpen(true)}
                        >
                          <TrashIcon className="size-3.5" aria-hidden="true" />
                          {t('explorer.recents.clearAll')}
                        </Button>
                      )
                    )
                  : (
                      <RefreshButton
                        aria-label={t('explorer.drafts.refresh')}
                        title={t('explorer.drafts.refresh')}
                        refreshing={draftsRefreshing}
                        onRefresh={() => void handleRefreshDrafts()}
                        className="mb-1 size-7 p-0 transition-colors hover:bg-(--button-ghost-hover-background) active:scale-95"
                        iconClassName="size-3.5"
                      />
                    )}
              </div>

              {activeTab === 'recents'
                ? (
                    <section
                      id="explorer-recents"
                      aria-label={t('explorer.recents.title')}
                      className="flex min-w-0 flex-col"
                    >
                      <h2 className="sr-only">{t('explorer.recents.title')}</h2>
                      {myRecents.length === 0
                        ? (
                            <div className="flex flex-col items-center justify-center gap-2 px-4 py-14 text-center">
                              <span className="flex size-10 items-center justify-center rounded-lg bg-(--input-background) text-text-muted/70">
                                <TimelineIcon className="size-5" aria-hidden="true" />
                              </span>
                              <p className="text-sm font-medium text-(--color-workbench-foreground)">
                                {t('explorer.recents.empty')}
                              </p>
                              <p className="max-w-xs text-xs text-text-muted">
                                {t('explorer.recents.emptyDescription')}
                              </p>
                            </div>
                          )
                        : (
                            <ul role="list" className="flex flex-col divide-y divide-(--input-border-color)/45">
                              {myRecents.map((recent) => (
                                <EntityRow
                                  key={`recent-${recent.entityType}-${recent.entityId}`}
                                  type={recent.entityType}
                                  entityId={recent.entityId}
                                  title={recent.title}
                                  displayId={recent.displayId}
                                  quality={recent.quality}
                                  engineId={engine}
                                  hasConnection={hasConnection}
                                  iconBuild={iconBuild}
                                  subtitle={formatRelative(recent.openedAt, i18n.language)}
                                  onOpen={(resolved) =>
                                    openEntity({
                                      entityType: recent.entityType,
                                      entityId: recent.entityId,
                                      title: resolved?.title ?? recent.title,
                                      displayId: resolved?.displayId ?? recent.displayId,
                                      quality: resolved?.quality ?? recent.quality
                                    })}
                                  onRemove={() =>
                                    removeRecent({
                                      connectionName: connId,
                                      entityType: recent.entityType,
                                      entityId: recent.entityId
                                    })}
                                  removeLabel={t('explorer.recents.remove')}
                                />
                              ))}
                            </ul>
                          )}
                    </section>
                  )
                : (
                    <section
                      id="explorer-drafts"
                      aria-label={t('explorer.drafts.title')}
                      className="flex min-w-0 flex-col"
                    >
                      <h2 className="sr-only">{t('explorer.drafts.title')}</h2>
                      {draftsLoading
                        ? (
                            <div
                              className="flex flex-col gap-2 py-2"
                              role="status"
                              aria-busy="true"
                              data-testid="explorer-drafts-loading"
                            >
                              <span className="sr-only">{t('explorer.drafts.loading')}</span>
                              {[0, 1, 2].map((index) => (
                                <div
                                  key={index}
                                  aria-hidden="true"
                                  className="flex items-center gap-3 rounded-md border border-(--input-border-color)/50 px-3 py-2"
                                >
                                  <span className="size-7 shrink-0 animate-pulse rounded bg-(--button-ghost-hover-background)" />
                                  <span className="flex min-w-0 flex-1 flex-col gap-1.5">
                                    <span className="h-3 w-2/5 animate-pulse rounded bg-(--button-ghost-hover-background)" />
                                    <span className="h-2.5 w-1/4 animate-pulse rounded bg-(--button-ghost-hover-background)" />
                                  </span>
                                </div>
                              ))}
                            </div>
                          )
                        : drafts.length === 0
                          ? (
                              <p className="px-4 py-14 text-center text-xs text-text-muted">
                                {t('explorer.drafts.empty')}
                              </p>
                            )
                          : (
                              <ul role="list" className="flex flex-col divide-y divide-(--input-border-color)/45">
                                {drafts.map((draft) => {
                                  const entityType = normalizeDraftEntityType(
                                    draft.entityType ?? draft.entityKind ?? 'item'
                                  )
                                  const id = String(draft.entityId ?? draft.entry ?? '')
                                  return (
                                    <DraftRow
                                      key={`${draft.connectionName}:${entityType}:${id}`}
                                      draft={draft}
                                      engineId={engine}
                                      hasConnection={hasConnection}
                                      iconBuild={iconBuild}
                                      language={i18n.language}
                                      onRestore={() => restoreDraft(draft)}
                                      onDiscard={() => void discardDraft(draft)}
                                    />
                                  )
                                })}
                              </ul>
                            )}
                    </section>
                  )}
            </div>
          </div>
        </Scrollable>

        <AlertDialog.Root
          open={clearRecentsOpen}
          onOpenChange={setClearRecentsOpen}
          status="danger"
          closeOnEscape
          closeOnOverlayClick
        >
          <AlertDialog.Content
            size="md"
            status="danger"
            placement="center"
            className="text-center"
          >
            <AlertDialog.Header className="flex-col items-center px-6 pr-6 text-center">
              <AlertDialog.Icon />
              <div>
                <AlertDialog.Title>
                  {t('explorer.recents.clearConfirmTitle')}
                </AlertDialog.Title>
                <AlertDialog.Description>
                  {t('explorer.recents.clearConfirmDescription')}
                </AlertDialog.Description>
              </div>
            </AlertDialog.Header>
            <AlertDialog.Footer className="justify-center sm:justify-center">
              <AlertDialog.Cancel>{t('common.cancel')}</AlertDialog.Cancel>
              <AlertDialog.Action
                variant="danger"
                onClick={() => clearRecents(connId)}
              >
                {t('explorer.recents.clearConfirmAction')}
              </AlertDialog.Action>
            </AlertDialog.Footer>
            <AlertDialog.Close />
          </AlertDialog.Content>
        </AlertDialog.Root>
      </div>
    </LazyMotion>
  )
}

type ResolvedEntityPayload = {
  title: string
  displayId: number | null
  quality: string | null
}

/** Subscribes a row to live DB metadata and refreshes automatically after SQL mutations. */
function useLiveEntityPreview({
  type,
  entityId,
  engineId,
  hasConnection
}: {
  type: DraftEntityType
  entityId: string
  engineId: EngineId
  hasConnection: boolean
}) {
  const mutationRevision = useDatabaseMutationRevision()
  const [loadedState, setLoadedState] = useState<{
    key: string
    preview: FoundItemPreview | null
    entityTitle: string | null
  } | null>(null)

  const entryNum = Number(entityId)
  const isItem = type === 'item'
  const validNumericId
    = !isNewEntityDraftId(entityId) && Number.isFinite(entryNum) && entryNum > 0
  const previewKey = `${engineId}:${type}:${entityId}:${mutationRevision}`

  useEffect(() => {
    if (!validNumericId || !hasConnection) return
    let cancelled = false
    if (isItem) {
      void fetchItemPreview(engineId, entryNum)
        .then((res) => {
          if (cancelled || res === 'missing') return
          setLoadedState({ key: previewKey, preview: res, entityTitle: res.name })
        })
        .catch(() => {})
    } else {
      void fetchEntityTitle(engineId, type, entityId)
        .then((liveTitle) => {
          if (cancelled || !liveTitle) return
          setLoadedState({ key: previewKey, preview: null, entityTitle: liveTitle })
        })
        .catch(() => {})
    }
    return () => {
      cancelled = true
    }
  }, [engineId, entityId, entryNum, hasConnection, isItem, previewKey, type, validNumericId])

  const active = loadedState?.key === previewKey ? loadedState : null
  return {
    isItem,
    validNumericId,
    activePreview: active?.preview ?? null,
    activeTitle: active?.entityTitle ?? null
  }
}

function readDraftStringField(
  changes: Record<string, string> | undefined,
  keys: readonly string[]
): string | null {
  if (!changes) return null
  for (const key of keys) {
    const val = changes[key]
    if (typeof val === 'string' && val.trim() !== '') return val
  }
  return null
}

function DraftRow({
  draft,
  engineId,
  hasConnection,
  iconBuild,
  language,
  onRestore,
  onDiscard
}: {
  draft: EditorDraftRecord
  engineId: EngineId
  hasConnection: boolean
  iconBuild: string
  language: string
  onRestore: () => void
  onDiscard: () => void
}) {
  const { t } = useTranslation()
  const entityType = normalizeDraftEntityType(
    draft.entityType ?? draft.entityKind ?? 'item'
  )
  const id = String(draft.entityId ?? draft.entry ?? '')
  const isNew = isNewEntityDraftId(id)
  const { isItem, validNumericId, activePreview, activeTitle }
    = useLiveEntityPreview({
      type: entityType,
      entityId: id,
      engineId,
      hasConnection
    })

  const draftFields = draft.changes ?? draft.formValues ?? draft.form
  const draftTitleOverride = readDraftStringField(draftFields, [
    'name',
    'Name',
    'logtitle',
    'LogTitle'
  ])
  const draftQualityOverride = readDraftStringField(draftFields, [
    'quality',
    'Quality'
  ])
  const draftDisplayIdRaw = readDraftStringField(draftFields, [
    'displayid',
    'displayId'
  ])
  const draftDisplayIdParsed
    = draftDisplayIdRaw !== null && Number.isFinite(Number(draftDisplayIdRaw))
      ? Number(draftDisplayIdRaw)
      : null

  const liveTitle = isItem ? activePreview?.name : activeTitle
  const fallbackTitle
    = draft.title
      || draftTitleOverride
      || (isNew ? t('explorer.drafts.newEntry') : `#${id}`)
  const effectiveTitle = draftTitleOverride
    ? fallbackTitle
    : liveTitle && liveTitle.trim() !== ''
      ? liveTitle
      : fallbackTitle
  const effectiveQuality
    = draftQualityOverride
      ?? (activePreview && activePreview.quality !== '' ? activePreview.quality : null)
  const effectiveDisplayId
    = draftDisplayIdParsed
      ?? (activePreview && activePreview.displayId > 0
        ? activePreview.displayId
        : null)

  const draftIconNode = isItem && effectiveDisplayId
    ? (
        <EntityIcon
          type={entityType}
          displayId={effectiveDisplayId}
          engine={iconBuild}
          title={effectiveTitle}
        />
      )
    : (
        <span
          className="flex size-7 shrink-0 items-center justify-center rounded-md border border-amber-500/40 bg-amber-500/10 text-amber-400"
          aria-hidden="true"
        >
          <EntityTypeIcon type={entityType} className="size-4" />
        </span>
      )

  const content = (
    <div className="flex min-w-0 flex-1 items-center gap-2">
      {isItem && validNumericId
        ? (
            <ItemTooltip entry={id} className="inline-flex shrink-0">
              {draftIconNode}
            </ItemTooltip>
          )
        : draftIconNode}
      <span className="min-w-0 flex-1">
        <EntityTitle
          type={entityType}
          rawName={effectiveTitle}
          fallbackId={id}
          quality={effectiveQuality}
        />
        <span className="block truncate text-xs text-text-muted">
          <span className="mr-2">
            {t(`common.unsavedChanges.entityTypes.${entityType}`)}
          </span>
          {isNew
            ? (
                <span className="font-mono">
                  {t('explorer.drafts.newEntry')}
                </span>
              )
            : (
                <span className="font-mono">
                  #
                  {id}
                </span>
              )}
          {draft.sourceTab
            ? (
                <span>
                  {' '}
                  ·
                  {draft.sourceTab}
                </span>
              )
            : null}
          <span>
            {' '}
            ·
            {' '}
            {formatDraftClock(draft.savedAt, language)}
          </span>
        </span>
      </span>
    </div>
  )

  return (
    <li className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 px-4 py-2.5 transition-colors hover:bg-(--button-ghost-hover-background)">
      {content}
      <div className="flex items-center justify-end gap-1.5">
        <Button
          type="button"
          size="sm"
          variant="primary"
          onClick={onRestore}
        >
          {t('explorer.drafts.restore')}
        </Button>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          className="text-red-400 hover:bg-red-500/10 hover:text-red-300"
          aria-label={t('explorer.drafts.discard')}
          onClick={onDiscard}
        >
          <CloseIcon className="size-3.5" />
        </Button>
      </div>
    </li>
  )
}

function EntityRow({
  type,
  entityId,
  title,
  displayId,
  quality,
  engineId,
  hasConnection,
  iconBuild,
  subtitle,
  onOpen,
  onRemove,
  removeLabel
}: {
  type: DraftEntityType
  entityId: string
  title: string
  displayId?: number | null
  quality?: string | null
  engineId: EngineId
  hasConnection: boolean
  iconBuild: string
  subtitle?: string
  onOpen: (resolved?: ResolvedEntityPayload) => void
  onRemove?: () => void
  removeLabel?: string
}) {
  const { t } = useTranslation()
  const { isItem, validNumericId, activePreview, activeTitle }
    = useLiveEntityPreview({
      type,
      entityId,
      engineId,
      hasConnection
    })
  const hasStoredQuality
    = quality !== null && quality !== undefined && quality !== ''

  const effectiveQuality
    = activePreview && activePreview.quality !== ''
      ? activePreview.quality
      : hasStoredQuality
        ? quality
        : null
  const effectiveTitle
    = isItem && activePreview?.name
      ? activePreview.name
      : (!isItem && activeTitle ? activeTitle : title)
  const effectiveDisplayId
    = isItem && activePreview
      ? (activePreview.displayId > 0 ? activePreview.displayId : null)
      : (displayId ?? null)
  const resolvedPayload: ResolvedEntityPayload = {
    title: effectiveTitle,
    displayId: effectiveDisplayId,
    quality: effectiveQuality
  }

  const iconNode = (
    <EntityIcon
      type={type}
      displayId={effectiveDisplayId}
      engine={iconBuild}
      title={effectiveTitle}
    />
  )

  const rowButton = (
    <button
      type="button"
      onClick={() => onOpen(resolvedPayload)}
      className="flex min-w-0 items-center gap-3 rounded-md text-left focus-visible:ring-2 focus-visible:ring-accent/40 focus-visible:outline-none"
    >
      {isItem && validNumericId
        ? (
            <ItemTooltip entry={entityId} className="inline-flex shrink-0">
              {iconNode}
            </ItemTooltip>
          )
        : iconNode}
      <span className="min-w-0 flex-1">
        <EntityTitle
          type={type}
          rawName={effectiveTitle}
          fallbackId={entityId}
          quality={effectiveQuality}
        />
      </span>
    </button>
  )

  return (
    <li
      className={cn(
        'group grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 py-2 transition-colors hover:bg-(--button-ghost-hover-background)/70 lg:grid-cols-[minmax(0,1fr)_5.5rem_4.5rem_5.5rem_2.5rem]'
      )}
    >
      {rowButton}
      <span className="hidden min-w-0 items-center justify-center gap-1 truncate text-xs text-text-muted lg:flex">
        <EntityTypeIcon type={type} className="size-3 shrink-0" />
        <span className="truncate">
          {t(EXPLORER_ENTITY_TYPES.find((m) => m.id === type)?.labelKey ?? type)}
        </span>
      </span>
      <span className="hidden text-center font-mono text-xs text-text-muted tabular-nums lg:block">
        #
        {entityId}
      </span>
      <span className="hidden truncate text-center text-xs text-text-muted lg:block">{subtitle ?? '—'}</span>
      {onRemove && (
        <div className="flex items-center justify-end opacity-0 transition-opacity duration-100 group-focus-within:opacity-100 group-hover:opacity-100">
          <button
            type="button"
            aria-label={removeLabel}
            onClick={onRemove}
            className="flex size-7 shrink-0 items-center justify-center rounded-md text-text-muted hover:bg-(--button-ghost-hover-background) hover:text-(--color-workbench-foreground)"
          >
            <CloseIcon className="size-3.5" />
          </button>
        </div>
      )}
    </li>
  )
}

export type { ExplorerEntityTypeMeta }
