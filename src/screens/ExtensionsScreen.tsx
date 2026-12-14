import {
  AnimatePresence,
  domAnimation,
  LazyMotion,
  m,
  useReducedMotion,
  type Transition
} from 'motion/react'
import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { AlertDialog } from '#/components/AlertDialog'
import { Skeleton } from '#/components/Skeleton'
import { Button } from '#/components/Button'
import { ReactComponent as CheckIcon } from '#/assets/check.svg'
import { ReactComponent as ExtensionsIcon } from '#/assets/extensions.svg'
import { renderExtensionArtwork } from '#/components/ExtensionCard'
import { CopyButton } from '#/components/CopyButton'
import { ExtensionHeaderActions, ExtensionSidebar } from '#/components/ExtensionSidebar'
import { ExtensionDetail } from '#/components/ExtensionDetail'
import { ScreenHeader } from '#/components/ScreenHeader'
import { toast } from '#/components/Toaster'
import {
  fetchMarketplace,
  getExtensionChangelog,
  getExtensionReadme,
  installMarketplaceExtension,
  searchExtensions,
  setExtensionAutoUpdate,
  setExtensionEnabled,
  uninstallExtension
} from '#/bridge/extension'
import { patchAppConfig, useAppConfig } from '#/bridge/config'
import { syncEngineExtensions } from '#/bridge/extension-engines'
import { getEngineActivationErrors } from '#/engines/registry'
import { applyTheme, getActiveThemeIdentifier } from '#/theme'
import type { ExtensionItem, MarketplaceListing } from '#/bridge/extension'

type FilterTab = 'all' | 'installed' | 'builtin' | 'themes' | 'engines' | 'features' | 'marketplace' | 'updates' | 'enabled' | 'disabled'
type ViewMode = 'list' | 'grid'
type SortKey = string
type SortDir = 'asc' | 'desc'

function compareVersions(a: string, b: string): number {
  const pa = a.split('.').map((part) => Number(part) || 0)
  const pb = b.split('.').map((part) => Number(part) || 0)
  for (let index = 0; index < Math.max(pa.length, pb.length); index += 1) {
    const diff = (pa[index] ?? 0) - (pb[index] ?? 0)
    if (diff !== 0) return diff
  }
  return 0
}

function CheckGlyph({ className }: { className?: string }) {
  return <CheckIcon className={className} />
}

const VIEW_TRANSITION: Transition = { duration: 0.16, ease: [0.16, 1, 0.3, 1] }
const ALERT_SPRING: Transition = { type: 'spring', bounce: 0, duration: 0.22 }
const REDUCED_MOTION: Transition = { duration: 0.1, ease: 'linear' }

export function ExtensionsScreen() {
  const { t } = useTranslation()
  const prefersReducedMotion = useReducedMotion()
  const appConfig = useAppConfig()
  const rootRef = useRef<HTMLDivElement | null>(null)

  const [extensions, setExtensions] = useState<ExtensionItem[]>([])
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [searchQuery, setSearchQuery] = useState('')
  const [activeTab, setActiveTab] = useState<FilterTab>('all')
  const [categoryFilter, setCategoryFilter] = useState<string | null>(null)
  const [installedVisible, setInstalledVisible] = useState(true)
  const [loadingState, setLoadingState] = useState(true)
  const [refreshingState, setRefreshingState] = useState(false)
  const [viewMode, setViewMode] = useState<ViewMode>(() =>
    appConfig.extensions?.view === 'grid' ? 'grid' : 'list')
  const [sortKey, setSortKey] = useState<SortKey>(() =>
    ['name', 'publisher', 'version'].includes(appConfig.extensions?.sort ?? '')
      ? (appConfig.extensions?.sort as SortKey)
      : 'name')
  const [sortDir, setSortDir] = useState<SortDir>(() =>
    appConfig.extensions?.sortDir === 'desc' ? 'desc' : 'asc')
  const [uninstallTarget, setUninstallTarget] = useState<ExtensionItem | null>(null)
  const [uninstalling, setUninstalling] = useState(false)
  const [autoUpdateAllDisabled, setAutoUpdateAllDisabled] = useState(
    () => appConfig.extensions?.autoUpdateAllDisabled ?? false
  )

  const persistedViewRef = useRef(viewMode)
  const persistedSortRef = useRef(sortKey)
  const persistedSortDirRef = useRef(sortDir)

  useEffect(() => {
    if (persistedViewRef.current === viewMode) return
    persistedViewRef.current = viewMode
    void patchAppConfig([{ key: 'extensions.view', value: viewMode }]).catch(() => {})
  }, [viewMode])
  useEffect(() => {
    if (persistedSortRef.current === sortKey) return
    persistedSortRef.current = sortKey
    void patchAppConfig([{ key: 'extensions.sort', value: sortKey }]).catch(() => {})
  }, [sortKey])
  useEffect(() => {
    if (persistedSortDirRef.current === sortDir) return
    persistedSortDirRef.current = sortDir
    void patchAppConfig([{ key: 'extensions.sortDir', value: sortDir }]).catch(() => {})
  }, [sortDir])

  const [actionLoading, setActionLoading] = useState(false)
  const [marketplaceState, setMarketplaceState] = useState<{
    listings: MarketplaceListing[]
    loading: boolean
    installingId: string | null
  }>({
    listings: [],
    loading: false,
    installingId: null
  })
  const [readmeState, setReadmeState] = useState<{
    id: string | null
    content: string
    loading: boolean
  }>({
    id: null,
    content: '',
    loading: false
  })

  const fetchExtensions = async () => {
    setLoadingState(true)
    try {
      const results = await searchExtensions()
      setExtensions(results)
    } finally {
      setLoadingState(false)
    }
  }

  const onInitialFetchExtensions = useEffectEvent(fetchExtensions)

  useEffect(() => {
    void onInitialFetchExtensions()
  }, [])

  const [prevActiveTab, setPrevActiveTab] = useState(activeTab)
  if (prevActiveTab !== activeTab) {
    setPrevActiveTab(activeTab)
    if (activeTab === 'marketplace') {
      setMarketplaceState((prev) => ({ ...prev, loading: true }))
    }
  }

  useEffect(() => {
    let cancelled = false
    fetchMarketplace()
      .then((listings) => {
        if (!cancelled) {
          setMarketplaceState((prev) => ({ ...prev, listings, loading: false }))
        }
      })
      .catch(() => {
        if (!cancelled) {
          setMarketplaceState((prev) => ({ ...prev, listings: [], loading: false }))
        }
      })

    return () => {
      cancelled = true
    }
  }, [activeTab])

  const installedIds = (new Set(extensions.filter((e) => e.installed || e.builtin).map((e) => e.id)))

  const handleRefresh = async () => {
    setRefreshingState(true)
    try {
      await fetchExtensions()
    } finally {
      setRefreshingState(false)
    }
  }

  const filters = { tab: null as string | null, category: null as string | null, sort: null as string | null }
  const text = searchQuery.replace(/@(\w+):"([^"]*)"/g, (_match, key, value) => {
    if (key === 'filter') filters.tab = value
    else if (key === 'category') filters.category = value
    else if (key === 'sort') filters.sort = value
    return ''
  }).trim()
  const parsedQuery = { text, filters }

  let marketplaceList = marketplaceState.listings

  if (parsedQuery.text.trim()) {
    const q = parsedQuery.text.toLowerCase().trim()
    marketplaceList = marketplaceList.filter(
      (item) =>
        item.name.toLowerCase().includes(q)
        || item.id.toLowerCase().includes(q)
        || item.publisher.toLowerCase().includes(q)
        || (item.description && item.description.toLowerCase().includes(q))
    )
  }

  const marketplaceSortDir = sortDir === 'asc' ? 1 : -1
  const marketplaceListings = [...marketplaceList].sort((a, b) => {
    if (sortKey === 'publisher') return a.publisher.localeCompare(b.publisher) * marketplaceSortDir
    if (sortKey === 'version') return compareVersions(a.version, b.version) * marketplaceSortDir
    return a.name.localeCompare(b.name) * marketplaceSortDir
  })

  const selectedListing = (
    marketplaceListings.find((listing) => listing.id === selectedId)
    ?? marketplaceListings[0]
    ?? null
  )

  const handleInstallListing = async (listing: MarketplaceListing) => {
    setMarketplaceState((prev) => ({ ...prev, installingId: listing.id }))
    const success = await installMarketplaceExtension(listing)
    setMarketplaceState((prev) => ({ ...prev, installingId: null }))

    if (success) {
      toast(t('extensions.toasts.installed'), {
        description: t('extensions.marketplace.installedDescription', { name: listing.name })
      })
      await fetchExtensions()
      if (listing.kind === 'engine') {
        await syncEngineExtensions()
      }
    } else {
      toast.error(t('extensions.toasts.installFailed'), {
        description: t('extensions.marketplace.installFailedDescription', { name: listing.name })
      })
    }
  }

  const tabCounts = ({
    all: extensions.length,
    installed: extensions.filter((e) => e.installed).length,
    builtin: extensions.filter((e) => e.builtin).length,
    themes: extensions.filter((e) => e.kind === 'theme').length,
    engines: extensions.filter((e) => e.kind === 'engine').length,
    features: extensions.filter((e) => e.kind !== 'theme' && e.kind !== 'engine').length
  })

  const effectiveActiveTab = parsedQuery.filters.tab ?? activeTab
  const effectiveCategory = parsedQuery.filters.category ?? categoryFilter
  const effectiveSortKey = parsedQuery.filters.sort ?? sortKey
  const defaultDir = (key: string) => (key === 'name' ? 'asc' : 'desc')
  const effectiveSortDir = parsedQuery.filters.sort ? defaultDir(parsedQuery.filters.sort) : sortDir

  const hasUpdateById: Record<string, boolean> = {}
  for (const ext of extensions) {
    const candidates = marketplaceState.listings.filter((listing) => listing.id === ext.id)
    hasUpdateById[ext.id] = candidates.some((listing) => compareVersions(listing.version, ext.version) > 0)
  }

  let extensionList = extensions

  if (effectiveActiveTab === 'installed') {
    extensionList = extensionList.filter((e) => e.installed)
  } else if (effectiveActiveTab === 'builtin') {
    extensionList = extensionList.filter((e) => e.builtin)
  } else if (effectiveActiveTab === 'themes') {
    extensionList = extensionList.filter((e) => e.kind === 'theme')
  } else if (effectiveActiveTab === 'engines') {
    extensionList = extensionList.filter((e) => e.kind === 'engine')
  } else if (effectiveActiveTab === 'features') {
    extensionList = extensionList.filter((e) => e.kind !== 'theme' && e.kind !== 'engine')
  } else if (effectiveActiveTab === 'updates') {
    extensionList = extensionList.filter((e) => hasUpdateById[e.id])
  } else if (effectiveActiveTab === 'enabled') {
    extensionList = extensionList.filter((e) => e.enabled !== false)
  } else if (effectiveActiveTab === 'disabled') {
    extensionList = extensionList.filter((e) => e.enabled === false)
  }

  if (effectiveCategory) {
    extensionList = extensionList.filter((e) => e.kind === effectiveCategory || e.kind === effectiveCategory.replace(/s$/, ''))
  }

  if (parsedQuery.text.trim()) {
    const q = parsedQuery.text.toLowerCase().trim()
    extensionList = extensionList.filter(
      (e) =>
        e.name.toLowerCase().includes(q)
        || e.id.toLowerCase().includes(q)
        || e.publisher.toLowerCase().includes(q)
        || (e.description && e.description.toLowerCase().includes(q))
    )
  }

  const extensionSortDir = effectiveSortDir === 'asc' ? 1 : -1
  const toMs = (value: string | number | null | undefined) => {
    if (value == null) return null
    const ms = typeof value === 'number' ? value : Date.parse(value)
    return Number.isFinite(ms) ? ms : null
  }
  const filteredExtensions = [...extensionList].sort((a, b) => {
    let cmp: number
    if (effectiveSortKey === 'installCount') {
      const av = a.downloadCount ?? null
      const bv = b.downloadCount ?? null
      if (av == null && bv == null) cmp = 0
      else if (av == null) cmp = 1
      else if (bv == null) cmp = -1
      else cmp = av - bv
    } else if (effectiveSortKey === 'rating') {
      const av = a.rating ?? null
      const bv = b.rating ?? null
      if (av == null && bv == null) cmp = 0
      else if (av == null) cmp = 1
      else if (bv == null) cmp = -1
      else cmp = av - bv
    } else if (effectiveSortKey === 'publishedDate') {
      const av = toMs(a.published)
      const bv = toMs(b.published)
      if (av == null && bv == null) cmp = 0
      else if (av == null) cmp = 1
      else if (bv == null) cmp = -1
      else cmp = av - bv
    } else if (effectiveSortKey === 'updatedDate') {
      const av = toMs(a.lastUpdated)
      const bv = toMs(b.lastUpdated)
      if (av == null && bv == null) cmp = 0
      else if (av == null) cmp = 1
      else if (bv == null) cmp = -1
      else cmp = av - bv
    } else if (effectiveSortKey === 'publisher') {
      cmp = a.publisher.localeCompare(b.publisher)
    } else if (effectiveSortKey === 'version') {
      cmp = compareVersions(a.version, b.version)
    } else {
      cmp = a.name.localeCompare(b.name)
    }
    return cmp * extensionSortDir
  })

  let effectiveSelectedId: string | null = null
  if (activeTab !== 'marketplace' && filteredExtensions.length > 0) {
    effectiveSelectedId = selectedId && filteredExtensions.some((e) => e.id === selectedId)
      ? selectedId
      : filteredExtensions[0].id
  }

  const selectedExtension = effectiveSelectedId
    ? extensions.find((e) => e.id === effectiveSelectedId) ?? null
    : null

  const selectedExtensionId = selectedExtension?.id ?? null
  const engineActivationError = selectedExtension && selectedExtension.kind === 'engine'
    ? getEngineActivationErrors().find((err) => err.extensionId === selectedExtension.id) ?? null
    : null

  if (selectedExtensionId !== readmeState.id) {
    setReadmeState({
      id: selectedExtensionId,
      content: '',
      loading: selectedExtensionId !== null
    })
  }

  useEffect(() => {
    if (!selectedExtensionId) return undefined

    let cancelled = false

    getExtensionReadme(selectedExtensionId)
      .then((content) => {
        if (!cancelled) {
          setReadmeState({
            id: selectedExtensionId,
            content,
            loading: false
          })
        }
      })
      .catch(() => {
        if (!cancelled) {
          setReadmeState({
            id: selectedExtensionId,
            content: '',
            loading: false
          })
        }
      })

    return () => {
      cancelled = true
    }
  }, [selectedExtensionId])

  useEffect(() => {
    if (!selectedExtensionId) return undefined
    let cancelled = false
    getExtensionChangelog(selectedExtensionId)
      .then((content) => {
        if (!cancelled) setExtensionChangelogState({ id: selectedExtensionId, content })
      })
      .catch(() => {
        if (!cancelled) setExtensionChangelogState({ id: selectedExtensionId, content: null })
      })
    return () => {
      cancelled = true
    }
  }, [selectedExtensionId])

  const [extensionChangelogState, setExtensionChangelogState] = useState<{ id: string | null, content: string | null }>({ id: null, content: null })
  const extensionChangelog = extensionChangelogState.id === selectedExtensionId ? extensionChangelogState.content : null
  const readme = readmeState.content
  const readmeLoading = readmeState.loading

  const handleToggleEnabled = async (ext: ExtensionItem, requestedState?: boolean) => {
    setActionLoading(true)
    const nextState = requestedState ?? (ext.enabled === false)
    const success = await setExtensionEnabled(ext.id, nextState)
    if (success) {
      setExtensions((prev) =>
        prev.map((item) => (item.id === ext.id ? { ...item, enabled: nextState } : item)))
      toast(nextState ? t('extensions.toasts.enabled') : t('extensions.toasts.disabled'), {
        description: t(nextState ? 'extensions.toasts.enabledDescription' : 'extensions.toasts.disabledDescription', { name: ext.name })
      })

      if (ext.kind === 'engine') {
        await syncEngineExtensions()
      }

      if (!nextState && ext.themes && ext.themes.length > 0) {
        try {
          const activeTheme = getActiveThemeIdentifier()
          if (ext.themes.some((t) => t.identifier === activeTheme)) {
            await applyTheme('dark')
            toast(t('extensions.toasts.themeReverted'), {
              description: t('extensions.toasts.themeRevertedDescription', { name: ext.name })
            })
          }
        } catch {
          // ignore fallback error
        }
      }
    } else {
      toast.error(t('extensions.toasts.actionFailed'), {
        description: t('extensions.toasts.actionFailedDescription', { name: ext.name })
      })
    }
    setActionLoading(false)
  }

  const handleApplyTheme = async (themeIdentifier: string, themeLabel: string) => {
    if (selectedExtension?.enabled === false) {
      toast.error(t('extensions.toasts.applyThemeFailed'), {
        description: t('extensions.toasts.disabledThemeDescription', { label: themeLabel, name: selectedExtension.name })
      })
      return
    }

    try {
      await applyTheme(themeIdentifier)
      toast(t('extensions.toasts.themeApplied'), {
        description: t('extensions.toasts.themeAppliedDescription', { name: themeLabel })
      })
    } catch {
      toast.error(t('extensions.toasts.applyThemeError'), {
        description: t('extensions.toasts.applyThemeErrorDescription', { name: themeLabel })
      })
    }
  }

  const handleAfterInstallVersion = async () => {
    await fetchExtensions()
    if (selectedExtensionId) {
      try {
        const content = await getExtensionChangelog(selectedExtensionId)
        setExtensionChangelogState({ id: selectedExtensionId, content })
      } catch {
        setExtensionChangelogState({ id: selectedExtensionId, content: null })
      }
    }
  }

  const handleInstallSelected = async () => {
    if (!selectedExtension) return
    const candidates = marketplaceState.listings
      .filter((listing) => listing.id === selectedExtension.id)
      .sort((a, b) => compareVersions(b.version, a.version))
    const latest = candidates[0]
    if (!latest) return
    await handleInstallListing(latest)
  }

  const handleUpdateExtension = async () => {
    if (!selectedExtension) return
    const candidates = marketplaceState.listings
      .filter((listing) => listing.id === selectedExtension.id)
      .sort((a, b) => compareVersions(b.version, a.version))
    const latest = candidates[0]
    if (!latest) return
    setActionLoading(true)
    const success = await installMarketplaceExtension(latest)
    setActionLoading(false)
    if (success) {
      toast(t('extensions.toasts.installed'), {
        description: t('extensions.marketplace.installedDescription', { name: latest.name })
      })
      await handleAfterInstallVersion()
      if (selectedExtension.kind === 'engine') {
        await syncEngineExtensions()
      }
    } else {
      toast.error(t('extensions.toasts.installFailed'), {
        description: t('extensions.marketplace.installFailedDescription', { name: latest.name })
      })
    }
  }

  const handleUpdateAllExtensions = async () => {
    const targets = extensions.filter((ext) => hasUpdateById[ext.id])
    for (const ext of targets) {
      const latest = marketplaceState.listings
        .filter((listing) => listing.id === ext.id)
        .sort((a, b) => compareVersions(b.version, a.version))[0]
      if (latest) await installMarketplaceExtension(latest)
    }
    await fetchExtensions()
  }

  const handleEnableAllExtensions = async () => {
    for (const ext of extensions.filter((e) => e.installed && !e.builtin)) {
      await setExtensionEnabled(ext.id, true)
    }
    await fetchExtensions()
  }

  const handleDisableAllInstalledExtensions = async () => {
    for (const ext of extensions.filter((e) => e.installed && !e.builtin)) {
      await setExtensionEnabled(ext.id, false)
    }
    await fetchExtensions()
  }

  const handleToggleAutoUpdateAll = async () => {
    const next = !autoUpdateAllDisabled
    setAutoUpdateAllDisabled(next)
    void patchAppConfig([{ key: 'extensions.autoUpdateAllDisabled', value: next }]).catch(() => {})
    for (const ext of extensions.filter((e) => e.installed || e.builtin)) {
      await setExtensionAutoUpdate(ext.id, !next)
    }
    await fetchExtensions()
  }

  const handleToggleAutoUpdate = async (id: string) => {
    const ext = extensions.find((e) => e.id === id)
    if (!ext) return
    await setExtensionAutoUpdate(id, ext.autoUpdate === false)
    await fetchExtensions()
  }

  const handleUninstall = async () => {
    if (!uninstallTarget) return
    setUninstalling(true)
    const success = await uninstallExtension(uninstallTarget.id)
    setUninstalling(false)

    if (success) {
      const removedId = uninstallTarget.id
      setExtensions((prev) => prev.filter((ext) => ext.id !== removedId))
      if (selectedId === removedId) {
        setSelectedId(null)
      }
      if (uninstallTarget.kind === 'engine') {
        await syncEngineExtensions()
      }
      toast(t('extensions.uninstalled'), {
        description: t('extensions.uninstalledDescription', { name: uninstallTarget.name })
      })
    } else {
      toast.error(t('extensions.uninstallFailed'), {
        description: t('extensions.toasts.actionFailedDescription', { name: uninstallTarget.name })
      })
    }
    setUninstallTarget(null)
  }

  const count = activeTab === 'marketplace' ? marketplaceListings.length : filteredExtensions.length
  const sortOptions = [
    { value: 'name', label: t('extensions.sort.name') },
    { value: 'publisher', label: t('extensions.sort.publisher') },
    { value: 'version', label: t('extensions.sort.version') }
  ] as const

  const isMarketplace = activeTab === 'marketplace'

  const installedCurrent = selectedExtension?.enabled !== false

  void setViewMode
  void setSortDir
  void tabCounts
  void count
  void sortOptions
  void installedCurrent

  return (
    <div ref={rootRef} className="flex size-full flex-1 flex-col overflow-hidden bg-(--color-workbench-background) text-(--color-workbench-foreground)">
      <ScreenHeader
        icon={<ExtensionsIcon className="size-4 text-accent" />}
        title={t('titlebar.screens.extensions')}
        className="flex-nowrap"
        actions={(
          <ExtensionHeaderActions
            refreshing={refreshingState}
            onRefresh={() => void handleRefresh()}
            installedVisible={installedVisible}
            onToggleInstalledVisible={() => setInstalledVisible((v) => !v)}
            onCheckUpdates={() => void handleRefresh()}
            onUpdateAll={() => void handleUpdateAllExtensions()}
            onToggleAutoUpdateAll={handleToggleAutoUpdateAll}
            autoUpdateAllDisabled={autoUpdateAllDisabled}
            onEnableAll={() => void handleEnableAllExtensions()}
            onDisableAll={() => void handleDisableAllInstalledExtensions()}
          />
        )}
      />

      <LazyMotion features={domAnimation}>
        <div className="flex min-h-0 flex-1 overflow-hidden">
          <aside className="flex h-full w-[310px] shrink-0 flex-col border-r border-(--input-border-color) bg-(--color-workbench-background)">
            <AnimatePresence mode="wait" initial={false}>
              {loadingState && extensions.length === 0
                ? (
                    <m.div
                      key="sidebar-skeleton"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      transition={prefersReducedMotion ? REDUCED_MOTION : VIEW_TRANSITION}
                      className="flex flex-col gap-2 p-3"
                      aria-busy="true"
                      data-testid="extensions-loading-skeleton"
                    >
                      <Skeleton className="h-8 w-full" />
                      {Array.from({ length: 6 }, (_, i) => (
                        <div key={i} className="flex items-center gap-3 rounded-lg border border-(--input-border-color) p-2.5">
                          <Skeleton className="size-9 shrink-0 rounded-md" />
                          <div className="min-w-0 flex-1 space-y-1.5">
                            <Skeleton className="h-3.5 w-2/3" />
                            <Skeleton className="h-3 w-1/2" />
                          </div>
                        </div>
                      ))}
                    </m.div>
                  )
                : (
                    <m.div
                      key="sidebar-content"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      transition={prefersReducedMotion ? REDUCED_MOTION : VIEW_TRANSITION}
                      className="flex min-h-0 flex-1 flex-col"
                    >
                      <ExtensionSidebar
                        installedVisible={installedVisible}
                        activeFilter={activeTab}
                        searchQuery={searchQuery}
                        onSearchChange={setSearchQuery}
                        onFilterChange={(filter) => setActiveTab(filter as FilterTab)}
                        category={categoryFilter}
                        onCategoryChange={setCategoryFilter}
                        sortKey={sortKey}
                        sortDir={sortDir}
                        onSortChange={(key, dir) => {
                          setSortKey(key as SortKey)
                          setSortDir(dir)
                        }}
                        items={activeTab === 'marketplace'
                          ? Array.from(new Map(marketplaceListings.map((listing) => [listing.id, listing])).values()).map((listing) => ({
                              id: listing.id,
                              name: listing.name,
                              description: listing.description,
                              publisher: listing.publisher,
                              publisherVerified: false,
                              icon: undefined,
                              loadTimeMs: undefined,
                              hasUpdate: hasUpdateById[listing.id] ?? false,
                              enabled: installedIds.has(listing.id),
                              autoUpdate: false,
                              builtIn: false,
                              kind: listing.kind
                            }))
                          : filteredExtensions.map((ext) => ({
                              id: ext.id,
                              name: ext.name,
                              description: ext.description,
                              publisher: ext.publisher,
                              publisherVerified: ext.verified,
                              icon: ext.icon,
                              loadTimeMs: ext.loadTimeMs ?? undefined,
                              hasUpdate: hasUpdateById[ext.id] ?? false,
                              enabled: ext.enabled,
                              autoUpdate: ext.autoUpdate,
                              builtIn: ext.builtin,
                              kind: ext.kind
                            }))}
                        selectedId={effectiveSelectedId}
                        onSelect={(id) => setSelectedId(id)}
                        onToggleAutoUpdate={(id) => void handleToggleAutoUpdate(id)}
                        installedCount={extensions.filter((e) => e.installed || e.builtin).length}
                      />
                    </m.div>
                  )}
            </AnimatePresence>
          </aside>

          <section className="flex min-w-0 flex-1 flex-col bg-(--color-workbench-background)">
            <AnimatePresence mode="wait" initial={false}>
              {isMarketplace
                ? (
                    selectedListing
                      ? (
                          <m.div
                            key={`marketplace-${selectedListing.id}`}
                            initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 4 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0 }}
                            transition={prefersReducedMotion ? REDUCED_MOTION : VIEW_TRANSITION}
                            className="border-b border-primary-dark/20 px-6 pt-6 pb-5"
                          >
                            <div className="flex items-start gap-5">
                              {renderExtensionArtwork(
                                {
                                  id: selectedListing.id,
                                  name: selectedListing.name,
                                  kind: selectedListing.kind,
                                  icon: null
                                },
                                'size-24 shrink-0 rounded-2xl shadow-(--shadow-panel) ring-1 ring-(--input-border-color)',
                                'extension-artwork'
                              )}
                              <div className="min-w-0 flex-1 space-y-2 pt-0.5">
                                <div className="flex flex-wrap items-center gap-2">
                                  <h2 className="text-lg type-title font-semibold text-(--color-workbench-foreground)">
                                    {selectedListing.name}
                                  </h2>
                                  <span className="rounded border border-primary-dark/50 bg-primary-dark/40 px-1.5 py-0.5 text-micro font-semibold tracking-wide text-text-muted uppercase">
                                    {t('extensions.marketplace.eyebrow')}
                                  </span>
                                </div>
                                {selectedListing.verified
                                  ? (
                                      <p className="flex items-center gap-1.5 text-body" title={t('extensions.verifiedPublisher')}>
                                        <span
                                          data-testid="verified-check"
                                          className="flex size-4 shrink-0 items-center justify-center rounded-full bg-accent text-(--color-button-primary-foreground)"
                                        >
                                          <CheckGlyph className="size-2.5" />
                                        </span>
                                        <span className="font-medium text-(--color-workbench-foreground)">
                                          {selectedListing.publisher}
                                        </span>
                                      </p>
                                    )
                                  : (
                                      <p className="text-body font-medium text-text-muted">
                                        {selectedListing.publisher}
                                      </p>
                                    )}
                                <p className="text-caption text-text-muted">
                                  <span className="font-medium text-(--color-workbench-foreground)">
                                    {selectedListing.id}
                                  </span>
                                  {' · v'}
                                  {selectedListing.version}
                                </p>
                              </div>
                            </div>

                            <div className="mt-4 flex items-center gap-2">
                              <Button
                                variant={installedIds.has(selectedListing.id) ? 'outline' : 'primary'}
                                size="md"
                                className="h-10 flex-1 text-body font-medium"
                                disabled={marketplaceState.installingId !== null}
                                onClick={() => void handleInstallListing(selectedListing)}
                              >
                                {installedIds.has(selectedListing.id) ? t('extensions.reinstall') : t('extensions.install')}
                              </Button>
                              <CopyButton
                                value={selectedListing.id}
                                variant="secondary"
                                size="md"
                                className="h-10 gap-1.5 px-3 text-body"
                                iconClassName="size-4"
                                onCopied={() => toast(t('extensions.copied'), { description: selectedListing.id })}
                                onCopyError={() => toast.error(t('extensions.toasts.actionFailed'), { description: selectedListing.id })}
                              >
                                {t('extensions.copyId')}
                              </CopyButton>
                            </div>
                          </m.div>
                        )
                      : (
                          <m.div
                            key="marketplace-empty"
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            transition={REDUCED_MOTION}
                            className="flex h-full flex-col items-center justify-center gap-2 text-center text-sm text-text-muted"
                          >
                            <p className="font-medium text-(--color-workbench-foreground)">
                              {t('extensions.marketplace.eyebrow')}
                            </p>
                            <p className="max-w-xs text-xs">
                              {t('extensions.empty.marketplaceDescription')}
                            </p>
                          </m.div>
                        )
                  )
                : selectedExtension
                  ? (
                      <m.div
                        key={`extension-${selectedExtension.id}`}
                        initial={{ opacity: 1 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        transition={prefersReducedMotion ? REDUCED_MOTION : VIEW_TRANSITION}
                        className="flex min-h-0 flex-1 flex-col"
                      >
                        <AnimatePresence>
                          {engineActivationError && (
                            <m.div
                              key="engine-activation-error"
                              role="alert"
                              initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -6 }}
                              animate={{ opacity: 1, y: 0 }}
                              exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -6 }}
                              transition={prefersReducedMotion ? REDUCED_MOTION : ALERT_SPRING}
                              className="mx-4 mt-4 flex items-start gap-2 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2.5 text-xs text-red-300"
                            >
                              <span className="font-semibold">{engineActivationError.extensionId}</span>
                              <span>{engineActivationError.message}</span>
                            </m.div>
                          )}
                        </AnimatePresence>
                        <ExtensionDetail
                          key={selectedExtension.id}
                          extension={selectedExtension}
                          readme={readme}
                          readmeLoading={readmeLoading}
                          changelog={extensionChangelog}
                          features={selectedExtension.capabilities}
                          themes={selectedExtension.themes}
                          marketplaceListings={marketplaceState.listings}
                          publisherDomain={selectedExtension.publisherDomain}
                          publisherUrl={selectedExtension.publisherUrl}
                          homepageUrl={selectedExtension.homepageUrl}
                          repositoryUrl={selectedExtension.repositoryUrl}
                          issuesUrl={selectedExtension.issuesUrl}
                          licenseUrl={selectedExtension.licenseUrl}
                          marketplaceUrl={selectedExtension.marketplaceUrl}
                          downloadCount={selectedExtension.downloadCount}
                          rating={selectedExtension.rating}
                          reviewCount={selectedExtension.reviewCount}
                          size={selectedExtension.size}
                          lastUpdated={selectedExtension.lastUpdated}
                          published={selectedExtension.published}
                          lastReleased={selectedExtension.lastReleased}
                          categories={selectedExtension.categories}
                          hasUpdate={selectedExtension.hasUpdate ?? hasUpdateById[selectedExtension.id] ?? false}
                          installed={selectedExtension.installed}
                          installing={marketplaceState.installingId === selectedExtension.id}
                          updating={actionLoading}
                          uninstalling={uninstalling}
                          onToggleEnabled={(next: boolean) => void handleToggleEnabled(selectedExtension, next)}
                          onInstall={() => void handleInstallSelected()}
                          onUninstall={() => setUninstallTarget(selectedExtension)}
                          onAfterInstallVersion={() => void handleAfterInstallVersion()}
                          onInstallVersion={() => { /* auto-update handled in detail */ }}
                          onUpdate={() => void handleUpdateExtension()}
                          onApplyTheme={(identifier: string, label: string) => void handleApplyTheme(identifier, label)}
                        />
                      </m.div>
                    )
                  : (
                      <m.div
                        key="extensions-empty"
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        transition={REDUCED_MOTION}
                        className="flex h-full flex-col items-center justify-center gap-2 text-center text-sm text-text-muted"
                      >
                        <p className="font-medium text-(--color-workbench-foreground)">
                          {t('extensions.info.emptyTitle')}
                        </p>
                        <p className="max-w-xs text-xs">
                          {t('extensions.info.emptyDescription')}
                        </p>
                      </m.div>
                    )}
            </AnimatePresence>
          </section>
        </div>
      </LazyMotion>

      <AlertDialog.Root
        open={Boolean(uninstallTarget)}
        status="danger"
        onOpenChange={(openState) => {
          if (!openState) setUninstallTarget(null)
        }}
      >
        <AlertDialog.Content>
          <AlertDialog.Header>
            <AlertDialog.Icon />
            <div>
              <AlertDialog.Title>{t('extensions.uninstall')}</AlertDialog.Title>
              <AlertDialog.Description>
                {t('extensions.uninstallDescription', { name: uninstallTarget?.name ?? '' })}
              </AlertDialog.Description>
            </div>
          </AlertDialog.Header>
          <AlertDialog.Footer>
            <AlertDialog.Cancel onClick={() => setUninstallTarget(null)}>
              {t('common.cancel')}
            </AlertDialog.Cancel>
            <AlertDialog.Action variant="danger" disabled={uninstalling} onClick={() => void handleUninstall()}>
              {uninstalling ? t('extensions.uninstalling') : t('extensions.uninstall')}
            </AlertDialog.Action>
          </AlertDialog.Footer>
        </AlertDialog.Content>
      </AlertDialog.Root>
    </div>
  )
}
