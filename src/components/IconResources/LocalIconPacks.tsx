import {
  domAnimation,
  LazyMotion,
  m,
  useReducedMotion,
  type Transition
} from 'motion/react'
import { useEffect, useEffectEvent, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { ReactComponent as CheckCircleIcon } from '#/assets/check-circle.svg'
import { ReactComponent as ClockIcon } from '#/assets/clock-counter-clockwise.svg'
import { ReactComponent as ImportIcon } from '#/assets/import.svg'
import { ReactComponent as RefreshIcon } from '#/assets/refresh.svg'
import { ReactComponent as TrashIcon } from '#/assets/trash.svg'
import { ReactComponent as WarningCircleIcon } from '#/assets/warning-circle.svg'
import { ReactComponent as XIcon } from '#/assets/x.svg'
import {
  clearIconPackCache,
  deleteIconPack,
  getTooltipDbcStatus,
  listIconPacks,
  type IconPackStatus,
  type TooltipDbcStatus
} from '#/bridge/resources'
import { AlertDialog } from '#/components/AlertDialog'
import { Button } from '#/components/Button'
import { __clearResolvedItemIconCache } from '#/components/ItemIcon'
import { SettingsNotice, StatusPill, type StatusPillTone } from '#/components/SettingsPrimitives'
import { toast } from '#/components/Toaster'
import { Tooltip } from '#/components/Tooltip'
import { iconBuildForEngine } from '#/engines'
import { useEngines } from '#/engines/use-engines'
import { useActiveConnection } from '#/state/connection'
import { cn } from '#/utils/cn'
import { __clearIconCache } from '#/utils/item-icons'
import { __clearTooltipCaches } from '#/utils/item-tooltip-data'

import { formatBytes } from './format-bytes'

type ResourceBuildId = string

export type PackageDisplayState =
  | 'installed'
  | 'update_available'
  | 'partial'
  | 'not_installed'
  | 'downloading'
  | 'error'

export interface BuildOperationState {
  status: 'idle' | 'downloading' | 'checking' | 'error'
  progressPercent?: number
  downloadedItems?: number
  totalItems?: number
  bytesPerSecond?: number
  etaSeconds?: number
  errorMessage?: string
  updateAvailableVersion?: string
}

export interface LocalIconPacksProps {
  initialOperations?: Partial<Record<ResourceBuildId, BuildOperationState>>
  onDownloadBuild?: (build: ResourceBuildId) => Promise<void> | void
  onCheckUpdates?: (build: ResourceBuildId) => Promise<void> | void
  onCancelDownload?: (build: ResourceBuildId) => Promise<void> | void
}

interface PackageDefinition {
  build: ResourceBuildId
  title: string
}

interface IconCountStats {
  distinctIcons: number
  matchedIcons: number
  extraIcons: number
  percent: number
}

const DEFAULT_PACKAGE_DEFINITIONS: readonly PackageDefinition[] = [
  { build: '5875', title: 'Classic 1.12.1' },
  { build: '8606', title: 'TBC 2.4.3' },
  { build: '12340', title: 'WotLK 3.3.5a' },
  { build: '18414', title: 'MoP 5.4.8' }
]

const TOOLTIP_CONTENT_CLASS
  = 'max-w-64 rounded-lg border border-(--input-border-color) bg-(--input-background) px-2.5 py-1.5 text-left text-caption leading-snug text-(--color-workbench-foreground) shadow-(--shadow-menu) outline-hidden'

const CARD_SPRING: Transition = { type: 'spring', bounce: 0, duration: 0.24 }
const REDUCED_MOTION: Transition = { duration: 0.1, ease: 'linear' }

function hasCompatibleDbcLocale(detectedLocales: string[], lang: string): boolean {
  if (detectedLocales.length === 0) return true
  const lower = lang.toLowerCase()
  const set = new Set(detectedLocales)
  if (lower.startsWith('pt')) return set.has('ptBR') || set.has('enUS')
  if (lower.startsWith('es')) return set.has('esES') || set.has('esMX') || set.has('enUS')
  if (lower.startsWith('ru')) return set.has('ruRU') || set.has('enUS')
  return set.has('enUS')
}

function formatEngineDisplayLabel(label: string, build: string): string {
  const trimmed = label.trim()
  const suffix = `(${build})`
  if (trimmed.endsWith(suffix)) {
    return trimmed.slice(0, -suffix.length).trim()
  }
  return trimmed
}

export function computeIconStats(pack?: IconPackStatus): IconCountStats {
  const distinctIcons = Math.max(0, pack?.distinctIcons ?? 0)
  const rawDownloaded = Math.max(0, pack?.downloaded ?? 0)
  const matchedIcons = distinctIcons > 0 ? Math.min(rawDownloaded, distinctIcons) : 0
  const extraIcons = Math.max(
    0,
    pack?.extraIcons ?? (distinctIcons > 0 ? Math.max(0, rawDownloaded - distinctIcons) : rawDownloaded)
  )
  const percent = distinctIcons > 0
    ? Math.min(100, Math.max(0, Math.round((matchedIcons / distinctIcons) * 100)))
    : 0
  return { distinctIcons, matchedIcons, extraIcons, percent }
}

function getPackageDiskBytes(pack?: IconPackStatus): number {
  if (!pack) return 0
  return Math.max(0, pack.bytes ?? 0) + Math.max(0, pack.dbcBytes ?? 0)
}

function formatEta(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '0s'
  const rounded = Math.ceil(seconds)
  if (rounded < 60) return `${rounded}s`
  const mins = Math.floor(rounded / 60)
  const secs = rounded % 60
  return secs > 0 ? `${mins}m ${secs}s` : `${mins}m`
}

function formatUpdatedDate(timestampMs: number, locale: string): string {
  try {
    return new Intl.DateTimeFormat(locale, { dateStyle: 'medium' }).format(new Date(timestampMs))
  } catch {
    return new Date(timestampMs).toLocaleDateString()
  }
}

function PackageStatusIcon({ state, className }: { state: PackageDisplayState, className?: string }) {
  switch (state) {
    case 'installed':
      return <CheckCircleIcon aria-hidden="true" className={cn('size-4 shrink-0 text-success', className)} />
    case 'update_available':
      return <RefreshIcon aria-hidden="true" className={cn('size-4 shrink-0 text-changed', className)} />
    case 'partial':
      return <ClockIcon aria-hidden="true" className={cn('size-4 shrink-0 text-warning', className)} />
    case 'downloading':
      return (
        <RefreshIcon
          aria-hidden="true"
          className={cn('size-4 shrink-0 text-changed motion-safe:animate-spin', className)}
        />
      )
    case 'error':
      return <WarningCircleIcon aria-hidden="true" className={cn('size-4 shrink-0 text-error', className)} />
    case 'not_installed':
      return (
        <span
          aria-hidden="true"
          className={cn(
            'inline-block size-3.5 shrink-0 rounded-full border border-dashed border-fg-secondary',
            className
          )}
        />
      )
  }
}

function statusPillToneForState(state: PackageDisplayState): StatusPillTone {
  switch (state) {
    case 'installed':
      return 'success'
    case 'update_available':
    case 'downloading':
      return 'info'
    case 'partial':
      return 'warning'
    case 'error':
      return 'danger'
    case 'not_installed':
      return 'muted'
  }
}

export function LocalIconPacks({
  initialOperations,
  onDownloadBuild,
  onCheckUpdates,
  onCancelDownload
}: LocalIconPacksProps = {}) {
  const { t, i18n } = useTranslation()
  const prefersReducedMotion = useReducedMotion()
  const activeConnection = useActiveConnection()
  const { engines: registeredEngines } = useEngines()
  const activeBuild = activeConnection?.engine ? iconBuildForEngine(activeConnection.engine) : null
  const [packsByBuild, setPacksByBuild] = useState<Partial<Record<string, IconPackStatus>>>({})
  const [tooltipDbcByBuild, setTooltipDbcByBuild] = useState<Partial<Record<string, TooltipDbcStatus>>>({})
  const [operationsByBuild, setOperationsByBuild] = useState<Partial<Record<string, BuildOperationState>>>(
    () => initialOperations ?? {}
  )
  const [busy, setBusy] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [confirmAction, setConfirmAction] = useState<
    | { kind: 'cache-all', bytes: number }
    | { kind: 'cache', build: ResourceBuildId, label: string, bytes: number }
    | { kind: 'delete', build: ResourceBuildId, label: string, bytes: number }
    | null
  >(null)

  const packageDefinitions: readonly PackageDefinition[] = (() => {
    const byBuild = new Map<string, PackageDefinition>(
      DEFAULT_PACKAGE_DEFINITIONS.map((pkg) => [pkg.build, pkg])
    )
    for (const eng of registeredEngines) {
      const build = eng.build?.trim()
      if (build && /^\d+$/.test(build) && !byBuild.has(build)) {
        byBuild.set(build, { build, title: `Build ${build}` })
      }
    }
    return [...byBuild.values()].sort((a, b) => Number(a.build) - Number(b.build))
  })()

  const enginesByBuild = new Map<string, string[]>()
  for (const eng of registeredEngines) {
    const build = eng.build?.trim()
    if (!build) continue
    const list = enginesByBuild.get(build) ?? []
    const fullLabel = formatEngineDisplayLabel(eng.label || eng.shortLabel, build)
    if (fullLabel && !list.includes(fullLabel)) list.push(fullLabel)
    enginesByBuild.set(build, list)
  }

  const loadPacks = async () => {
    try {
      const [packsResult, dbcEntries] = await Promise.all([
        listIconPacks().catch(() => [] as IconPackStatus[]),
        Promise.all(
          packageDefinitions.map(async ({ build }) => {
            try {
              return [build, await getTooltipDbcStatus(build, i18n.language)] as const
            } catch {
              return null
            }
          })
        )
      ])

      const nextPacks: Partial<Record<string, IconPackStatus>> = {}
      for (const pack of packsResult) {
        nextPacks[pack.build] = pack
      }
      setPacksByBuild(nextPacks)

      const nextDbc: Partial<Record<string, TooltipDbcStatus>> = {}
      for (const entry of dbcEntries) {
        if (entry) nextDbc[entry[0]] = entry[1]
      }
      setTooltipDbcByBuild(nextDbc)
    } catch {
      // Ignore outside Tauri runtime
    }
  }

  const loadPacksFromEffect = useEffectEvent(loadPacks)

  useEffect(() => {
    void loadPacksFromEffect()
  }, [i18n.language, registeredEngines.length])

  const getPackageDisplayState = (build: ResourceBuildId): PackageDisplayState => {
    const op = operationsByBuild[build]
    if (op?.status === 'downloading') return 'downloading'
    if (op?.status === 'error') return 'error'
    if (op?.updateAvailableVersion) return 'update_available'

    const pack = packsByBuild[build]
    const dbcStatus = tooltipDbcByBuild[build]
    const hasPack = Boolean(pack?.state === 'ready' || pack?.imported)
    const hasDbc = Boolean(dbcStatus?.imported)

    if (!hasPack && !hasDbc) return 'not_installed'

    if (pack?.imported && pack.distinctIcons > 0) {
      const { matchedIcons, distinctIcons } = computeIconStats(pack)
      if (matchedIcons < distinctIcons) return 'partial'
    }

    return 'installed'
  }

  const isBuildInstalled = (build: ResourceBuildId) => {
    const state = getPackageDisplayState(build)
    return state === 'installed' || state === 'update_available' || state === 'partial'
  }

  const statusLabelForState = (state: PackageDisplayState): string => {
    switch (state) {
      case 'installed':
        return t('settings.sections.resources.buildInstalled')
      case 'update_available':
        return t('settings.sections.resources.buildStatusUpdateAvailable')
      case 'partial':
        return t('settings.sections.resources.buildStatusPartial')
      case 'downloading':
        return t('settings.sections.resources.buildStatusDownloading')
      case 'error':
        return t('settings.sections.resources.buildStatusError')
      case 'not_installed':
        return t('settings.sections.resources.buildNotDownloaded')
    }
  }

  const cachedBuilds = packageDefinitions
    .map((pkg) => pkg.build)
    .filter((build) => {
      const pack = packsByBuild[build]
      const stats = computeIconStats(pack)
      return stats.matchedIcons > 0 || stats.extraIcons > 0 || (pack?.bytes ?? 0) > 0
    })

  const totalCacheBytes = cachedBuilds.reduce(
    (sum, build) => sum + Math.max(0, packsByBuild[build]?.bytes ?? 0),
    0
  )

  const totalDiskBytes = packageDefinitions.reduce(
    (sum, pkg) => sum + getPackageDiskBytes(packsByBuild[pkg.build]),
    0
  )

  const installedCount = packageDefinitions.filter((pkg) => isBuildInstalled(pkg.build)).length

  const handleDownloadBuild = async (build: ResourceBuildId) => {
    if (busy || operationsByBuild[build]?.status === 'downloading') return
    setOperationsByBuild((prev) => ({
      ...prev,
      [build]: { ...prev[build], status: 'idle', errorMessage: undefined }
    }))

    if (onDownloadBuild) {
      setBusy(true)
      try {
        await onDownloadBuild(build)
        await loadPacks()
      } catch (error) {
        const msg = error instanceof Error ? error.message : String(error)
        setOperationsByBuild((prev) => ({
          ...prev,
          [build]: { ...prev[build], status: 'error', errorMessage: msg }
        }))
        toast.error(msg)
      } finally {
        setBusy(false)
      }
      return
    }

    toast.info(
      t('settings.sections.resources.downloadSelectionSummary', {
        builds: build
      })
    )
  }

  const handleCheckUpdates = async (build: ResourceBuildId) => {
    if (busy || operationsByBuild[build]?.status === 'checking') return
    setOperationsByBuild((prev) => ({
      ...prev,
      [build]: { ...prev[build], status: 'checking', errorMessage: undefined }
    }))
    try {
      if (onCheckUpdates) {
        await onCheckUpdates(build)
      } else {
        toast.info(t('settings.sections.resources.upToDate'))
      }
      setOperationsByBuild((prev) => ({
        ...prev,
        [build]: { ...prev[build], status: 'idle' }
      }))
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error)
      setOperationsByBuild((prev) => ({
        ...prev,
        [build]: { ...prev[build], status: 'error', errorMessage: msg }
      }))
      toast.error(msg)
    }
  }

  const handleCancelDownload = async (build: ResourceBuildId) => {
    if (onCancelDownload) {
      await onCancelDownload(build)
    }
    setOperationsByBuild((prev) => ({
      ...prev,
      [build]: { ...prev[build], status: 'idle' }
    }))
  }

  const handleConfirmAction = async () => {
    const pending = confirmAction
    if (!pending) return
    setConfirmAction(null)
    setBusy(true)
    setErrorMsg(null)
    try {
      if (pending.kind === 'cache-all') {
        await Promise.all(cachedBuilds.map((build) => clearIconPackCache(build)))
        toast.success(t('settings.sections.resources.cacheCleared'))
      } else if (pending.kind === 'cache') {
        await clearIconPackCache(pending.build)
        toast.success(t('settings.sections.resources.cacheCleared'), {
          action: {
            label: t('settings.sections.resources.downloadAgain'),
            onClick: () => {
              void handleDownloadBuild(pending.build)
            }
          }
        })
      } else {
        await deleteIconPack(pending.build)
        toast.success(t('settings.sections.resources.packDeleted'))
      }
      __clearIconCache()
      __clearResolvedItemIconCache()
      __clearTooltipCaches()
      await loadPacks()
    } catch (error) {
      const msg = String(error)
      setErrorMsg(msg)
      toast.error(msg)
    } finally {
      setBusy(false)
    }
  }

  const headerSummaryText = installedCount === 0
    ? t('settings.sections.resources.noneInstalled')
    : totalDiskBytes > 0
      ? t('settings.sections.resources.installedSummaryWithSize', {
          installed: installedCount,
          total: packageDefinitions.length,
          size: formatBytes(totalDiskBytes, i18n.language)
        })
      : t('settings.sections.resources.installedSummary', {
          installed: installedCount,
          total: packageDefinitions.length
        })

  return (
    <LazyMotion features={domAnimation}>
      <div className="flex flex-col">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line/60 bg-(--input-background)/20 px-5 py-3">
          <div className="flex items-center gap-2.5">
            <span
              className={cn(
                'size-2 shrink-0 rounded-full',
                installedCount > 0 ? 'bg-success' : 'bg-fg-secondary/40'
              )}
              aria-hidden="true"
            />
            <p className="text-xs font-medium text-(--color-workbench-foreground) tabular-nums">
              {headerSummaryText}
            </p>
          </div>
          {cachedBuilds.length > 0 && (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={busy}
              onClick={() => setConfirmAction({ kind: 'cache-all', bytes: totalCacheBytes })}
            >
              <TrashIcon className="size-3.5" aria-hidden="true" />
              {t('settings.sections.resources.clearAllCacheLabel')}
            </Button>
          )}
        </div>

        <div className="grid grid-cols-1 gap-3 p-4 lg:grid-cols-2">
          {packageDefinitions.map((pkg, index) => {
            const pack = packsByBuild[pkg.build]
            const dbc = tooltipDbcByBuild[pkg.build]
            const op = operationsByBuild[pkg.build]
            const state = getPackageDisplayState(pkg.build)
            const isActive = pkg.build === activeBuild
            const isDownloading = state === 'downloading'
            const isChecking = op?.status === 'checking'
            const engines = enginesByBuild.get(pkg.build) ?? []
            const iconStats = computeIconStats(pack)
            const cacheBytes = Math.max(0, pack?.bytes ?? 0)
            const dbcBytes = Math.max(0, pack?.dbcBytes ?? 0)
            const totalBytes = cacheBytes + dbcBytes
            const hasCache = iconStats.matchedIcons > 0 || iconStats.extraIcons > 0 || cacheBytes > 0
            const canDelete = Boolean(pack?.imported || dbc?.imported || hasCache)
            const locales = dbc?.detectedLocales ?? []
            const localeMismatch = locales.length > 0 && !hasCompatibleDbcLocale(locales, i18n.language)
            const dbcTotal = (dbc?.spellCount ?? 0) + (dbc?.itemSetCount ?? 0) + (dbc?.enchantmentCount ?? 0)
            const downloadPercent = Math.min(100, Math.max(0, Math.round(op?.progressPercent ?? 0)))
            const label = `${pkg.title} (${pkg.build})`
            const iconBarColor = iconStats.percent >= 100
              ? 'bg-success'
              : iconStats.percent > 0
                ? 'bg-warning'
                : 'bg-fg-secondary/40'

            const contentTiles: Array<{ label: string, value: string }> = []
            if (dbc && dbc.spellCount > 0) {
              contentTiles.push({
                label: t('settings.sections.resources.resourceItems.spells'),
                value: dbc.spellCount.toLocaleString(i18n.language)
              })
            }
            if (dbc && dbc.itemSetCount > 0) {
              contentTiles.push({
                label: t('settings.sections.resources.resourceItems.itemSets'),
                value: dbc.itemSetCount.toLocaleString(i18n.language)
              })
            }
            if (dbc && dbc.enchantmentCount > 0) {
              contentTiles.push({
                label: t('settings.sections.resources.resourceItems.itemEnchantments'),
                value: dbc.enchantmentCount.toLocaleString(i18n.language)
              })
            }

            const hasContent = Boolean(pack?.imported || dbc?.imported || contentTiles.length > 0 || totalBytes > 0 || locales.length > 0)

            return (
              <m.article
                key={pkg.build}
                aria-label={pkg.title}
                initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={
                  prefersReducedMotion
                    ? REDUCED_MOTION
                    : { ...CARD_SPRING, delay: Math.min(index * 0.03, 0.12) }
                }
                className={cn(
                  'flex min-w-0 flex-col gap-3 rounded-xl border p-4 transition-colors',
                  isActive
                    ? 'border-accent/40 bg-accent/5'
                    : 'border-line/70 bg-(--input-background)/25'
                )}
              >
                <div className="flex items-start justify-between gap-2.5">
                  <div className="flex min-w-0 items-start gap-2.5">
                    <div className="mt-0.5">
                      <PackageStatusIcon state={state} />
                    </div>
                    <div className="flex min-w-0 flex-col gap-0.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <h3 className="truncate text-sm font-semibold text-(--color-workbench-foreground)">
                          {pkg.title}
                        </h3>
                        <span className="rounded border border-line/80 bg-(--input-background)/70 px-1.5 py-px font-mono text-micro text-fg-secondary tabular-nums">
                          {pkg.build}
                        </span>
                        {isActive && (
                          <StatusPill tone="accent">
                            {t('settings.sections.resources.activeBuildBadge')}
                          </StatusPill>
                        )}
                      </div>
                      {engines.length > 0 && (
                        <p className="truncate text-caption text-fg-secondary">
                          {engines.join(' · ')}
                        </p>
                      )}
                    </div>
                  </div>

                  {(!isActive || state !== 'installed') && (
                    <StatusPill tone={statusPillToneForState(state)}>
                      {statusLabelForState(state)}
                    </StatusPill>
                  )}
                </div>

                {isDownloading && (
                  <div className="flex flex-col gap-1.5 rounded-lg border border-changed/35 bg-changed/8 px-3 py-2.5">
                    <div className="flex items-baseline justify-between gap-2 text-caption">
                      <span className="font-medium text-(--color-workbench-foreground)">
                        {t('settings.sections.resources.progressDownloading')}
                      </span>
                      <span className="font-mono text-fg-secondary tabular-nums">
                        {op?.totalItems && op.totalItems > 0
                          ? `${(op.downloadedItems ?? 0).toLocaleString(i18n.language)} / ${op.totalItems.toLocaleString(i18n.language)} (${downloadPercent}%)`
                          : `${downloadPercent}%`}
                      </span>
                    </div>
                    <div
                      role="progressbar"
                      aria-label={t('settings.sections.resources.progressDownloading')}
                      aria-valuenow={downloadPercent}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuetext={`${downloadPercent}%`}
                      className="h-1.5 w-full overflow-hidden rounded-full bg-line/80"
                    >
                      <m.div
                        className="h-full rounded-full bg-changed"
                        initial={false}
                        animate={{ width: `${downloadPercent}%` }}
                        transition={prefersReducedMotion ? REDUCED_MOTION : { duration: 0.25, ease: 'easeOut' }}
                      />
                    </div>
                    {op?.bytesPerSecond && op.bytesPerSecond > 0 && (
                      <p className="font-mono text-caption text-fg-secondary tabular-nums">
                        {op.etaSeconds && op.etaSeconds > 0
                          ? t('settings.sections.resources.downloadSpeedEta', {
                              speed: formatBytes(op.bytesPerSecond, i18n.language),
                              eta: formatEta(op.etaSeconds)
                            })
                          : t('settings.sections.resources.downloadSpeedOnly', {
                              speed: formatBytes(op.bytesPerSecond, i18n.language)
                            })}
                      </p>
                    )}
                  </div>
                )}

                {state === 'error' && op?.errorMessage && (
                  <SettingsNotice tone="danger" role="alert">
                    {op.errorMessage}
                  </SettingsNotice>
                )}

                {hasContent && (
                  <div className="flex flex-col gap-2.5 border-t border-line/50 pt-3">
                    {pack?.imported && (
                      <div className="flex flex-col gap-1.5">
                        <div className="flex flex-wrap items-center justify-between gap-1.5 text-caption">
                          <span className="font-medium text-(--color-workbench-foreground)">
                            {t('settings.sections.resources.resourceItems.icons')}
                          </span>
                          <span className="inline-flex flex-wrap items-center gap-1.5 font-mono text-text-muted tabular-nums">
                            {t('settings.sections.resources.iconsProgress', {
                              done: iconStats.matchedIcons.toLocaleString(i18n.language),
                              total: iconStats.distinctIcons.toLocaleString(i18n.language),
                              percent: iconStats.percent
                            })}
                            {iconStats.extraIcons > 0 && (
                              <Tooltip.Root delayDuration={150}>
                                <Tooltip.Trigger asChild>
                                  <span
                                    tabIndex={0}
                                    className="cursor-default rounded-full border border-line bg-(--input-background)/80 px-1.5 py-px font-mono text-micro text-fg-secondary tabular-nums outline-none focus-visible:ring-2 focus-visible:ring-accent"
                                  >
                                    {t('settings.sections.resources.iconsExtraBadge', {
                                      count: iconStats.extraIcons.toLocaleString(i18n.language)
                                    })}
                                  </span>
                                </Tooltip.Trigger>
                                <Tooltip.Content side="top" sideOffset={6} className={TOOLTIP_CONTENT_CLASS}>
                                  {t('settings.sections.resources.iconsExtraTooltip')}
                                  <Tooltip.Arrow />
                                </Tooltip.Content>
                              </Tooltip.Root>
                            )}
                          </span>
                        </div>
                        <div
                          role="progressbar"
                          aria-label={t('settings.sections.resources.resourceItems.icons')}
                          aria-valuenow={iconStats.percent}
                          aria-valuemin={0}
                          aria-valuemax={100}
                          aria-valuetext={t('settings.sections.resources.iconsProgress', {
                            done: iconStats.matchedIcons.toLocaleString(i18n.language),
                            total: iconStats.distinctIcons.toLocaleString(i18n.language),
                            percent: iconStats.percent
                          })}
                          className="h-1.5 w-full overflow-hidden rounded-full bg-line/80"
                        >
                          <m.div
                            className={cn('h-full rounded-full', iconBarColor)}
                            initial={false}
                            animate={{ width: `${iconStats.percent}%` }}
                            transition={prefersReducedMotion ? REDUCED_MOTION : { duration: 0.25, ease: 'easeOut' }}
                          />
                        </div>
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2 text-caption">
                      <span className="text-fg-secondary">
                        {t('settings.sections.resources.resourceDbcData')}
                      </span>
                      <span className="inline-flex items-center gap-1.5 font-mono text-fg-secondary tabular-nums">
                        {dbc?.imported
                          ? (
                              <>
                                <CheckCircleIcon aria-hidden="true" className="size-3.5 text-success" />
                                <span>
                                  {t('settings.sections.resources.resourceDbcReady', {
                                    count: dbcTotal.toLocaleString(i18n.language)
                                  })}
                                </span>
                              </>
                            )
                          : (
                              <span>{t('settings.sections.resources.resourceDbcMissing')}</span>
                            )}
                      </span>
                    </div>

                    {contentTiles.length > 0 && (
                      <div className="grid grid-cols-3 gap-2 pt-0.5">
                        {contentTiles.map((tile) => (
                          <div key={tile.label} className="min-w-0 border-l-2 border-line/70 pl-2">
                            <p className="truncate text-xs font-semibold text-(--color-workbench-foreground) tabular-nums">
                              {tile.value}
                            </p>
                            <p className="truncate text-micro text-fg-secondary">
                              {tile.label}
                            </p>
                          </div>
                        ))}
                      </div>
                    )}

                    {(totalBytes > 0 || pack?.updatedAt || locales.length > 0) && (
                      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-caption text-fg-secondary">
                        {totalBytes > 0 && (
                          <span className="font-mono font-medium text-(--color-workbench-foreground) tabular-nums">
                            {formatBytes(totalBytes, i18n.language)}
                          </span>
                        )}
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5">
                          {pack?.updatedAt && (
                            <span>
                              {t('settings.sections.resources.updatedAtLabel', {
                                date: formatUpdatedDate(pack.updatedAt, i18n.language)
                              })}
                            </span>
                          )}
                          {locales.length > 0 && (
                            <span className="font-mono">
                              {t('settings.sections.resources.dbcLocalesDetected', {
                                locales: locales.join(', ')
                              })}
                            </span>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {!hasContent && state === 'not_installed' && (
                  <p className="text-xs leading-relaxed text-fg-secondary">
                    {t('settings.sections.resources.emptyVersionHint')}
                  </p>
                )}

                {localeMismatch && (
                  <SettingsNotice tone="warning" role="status">
                    {t('settings.sections.resources.dbcLocaleMismatchWarning', {
                      locales: locales.join(', ')
                    })}
                  </SettingsNotice>
                )}

                <div className="mt-auto flex flex-wrap items-center gap-2 border-t border-line/50 pt-3">
                  {isDownloading
                    ? (
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          disabled={busy}
                          onClick={() => void handleCancelDownload(pkg.build)}
                        >
                          <XIcon className="size-3.5" aria-hidden="true" />
                          {t('settings.sections.resources.cancel')}
                        </Button>
                      )
                    : state === 'installed'
                      ? (
                          <Button
                            type="button"
                            size="sm"
                            variant="secondary"
                            disabled={busy || isChecking}
                            onClick={() => void handleCheckUpdates(pkg.build)}
                          >
                            <RefreshIcon
                              className={cn('size-3.5', isChecking && 'motion-safe:animate-spin')}
                              aria-hidden="true"
                            />
                            {isChecking
                              ? t('settings.sections.resources.checkingUpdates')
                              : t('settings.sections.resources.checkUpdates')}
                          </Button>
                        )
                      : state === 'update_available'
                        ? (
                            <Button
                              type="button"
                              size="sm"
                              variant="primary"
                              disabled={busy}
                              onClick={() => void handleDownloadBuild(pkg.build)}
                            >
                              <RefreshIcon className="size-3.5" aria-hidden="true" />
                              {op?.updateAvailableVersion
                                ? t('settings.sections.resources.updateNow', {
                                    version: op.updateAvailableVersion
                                  })
                                : t('settings.sections.resources.updateResources')}
                            </Button>
                          )
                        : state === 'error'
                          ? (
                              <Button
                                type="button"
                                size="sm"
                                variant="primary"
                                disabled={busy}
                                onClick={() => void handleDownloadBuild(pkg.build)}
                              >
                                <RefreshIcon className="size-3.5" aria-hidden="true" />
                                {t('settings.sections.resources.retryDownload')}
                              </Button>
                            )
                          : (
                              <Button
                                type="button"
                                size="sm"
                                variant="primary"
                                disabled={busy}
                                onClick={() => void handleDownloadBuild(pkg.build)}
                              >
                                <ImportIcon className="size-3.5" aria-hidden="true" />
                                {t('settings.sections.resources.downloadResources')}
                              </Button>
                            )}

                  {hasCache && (
                    <Tooltip.Root delayDuration={200}>
                      <Tooltip.Trigger asChild>
                        <span className="inline-flex">
                          <Button
                            type="button"
                            size="sm"
                            variant="secondary"
                            disabled={busy || isDownloading}
                            onClick={() => setConfirmAction({
                              kind: 'cache',
                              build: pkg.build,
                              label,
                              bytes: cacheBytes
                            })}
                          >
                            {cacheBytes > 0
                              ? t('settings.sections.resources.clearCacheWithSize', {
                                  size: formatBytes(cacheBytes, i18n.language)
                                })
                              : t('settings.sections.resources.clearCache')}
                          </Button>
                        </span>
                      </Tooltip.Trigger>
                      <Tooltip.Content side="top" sideOffset={6} className={TOOLTIP_CONTENT_CLASS}>
                        {t('settings.sections.resources.clearCacheTooltip')}
                        <Tooltip.Arrow />
                      </Tooltip.Content>
                    </Tooltip.Root>
                  )}

                  {canDelete && (
                    <div className="ml-auto">
                      <Tooltip.Root delayDuration={200}>
                        <Tooltip.Trigger asChild>
                          <span className="inline-flex">
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              disabled={busy || isDownloading}
                              className="text-red-400 hover:bg-red-500/10 hover:text-red-300"
                              onClick={() => setConfirmAction({
                                kind: 'delete',
                                build: pkg.build,
                                label,
                                bytes: totalBytes
                              })}
                            >
                              <TrashIcon className="size-3.5" aria-hidden="true" />
                              {t('settings.sections.resources.deletePack')}
                            </Button>
                          </span>
                        </Tooltip.Trigger>
                        <Tooltip.Content side="top" sideOffset={6} className={TOOLTIP_CONTENT_CLASS}>
                          {t('settings.sections.resources.deletePackTooltip')}
                          <Tooltip.Arrow />
                        </Tooltip.Content>
                      </Tooltip.Root>
                    </div>
                  )}
                </div>
              </m.article>
            )
          })}
        </div>

        {errorMsg && (
          <div className="px-4 pb-4">
            <SettingsNotice tone="danger" role="alert">
              {errorMsg}
            </SettingsNotice>
          </div>
        )}

        <AlertDialog.Root
          open={confirmAction !== null}
          onOpenChange={(open) => {
            if (!open) setConfirmAction(null)
          }}
          status="danger"
        >
          <AlertDialog.Content>
            <AlertDialog.Header>
              <AlertDialog.Icon />
              <div>
                <AlertDialog.Title>
                  {confirmAction?.kind === 'delete'
                    ? t('settings.sections.resources.confirmDeletePackTitle')
                    : t('settings.sections.resources.confirmClearCacheTitle')}
                </AlertDialog.Title>
                <AlertDialog.Description>
                  {confirmAction?.kind === 'cache-all'
                    ? confirmAction.bytes > 0
                      ? t('settings.sections.resources.confirmClearAllCacheDescriptionWithSize', {
                          size: formatBytes(confirmAction.bytes, i18n.language)
                        })
                      : t('settings.sections.resources.confirmClearAllCacheDescription')
                    : confirmAction?.kind === 'cache'
                      ? confirmAction.bytes > 0
                        ? t('settings.sections.resources.confirmClearCacheDescriptionWithSize', {
                            label: confirmAction.label,
                            size: formatBytes(confirmAction.bytes, i18n.language)
                          })
                        : t('settings.sections.resources.confirmClearCacheDescription', {
                            label: confirmAction.label
                          })
                      : confirmAction && confirmAction.bytes > 0
                        ? t('settings.sections.resources.confirmDeletePackDescriptionWithSize', {
                            label: confirmAction.label,
                            size: formatBytes(confirmAction.bytes, i18n.language)
                          })
                        : t('settings.sections.resources.confirmDeletePackDescription', {
                            label: confirmAction?.label ?? ''
                          })}
                </AlertDialog.Description>
              </div>
            </AlertDialog.Header>
            <AlertDialog.Footer>
              <AlertDialog.Cancel onClick={() => setConfirmAction(null)}>
                {t('settings.sections.resources.cancel')}
              </AlertDialog.Cancel>
              <AlertDialog.Action variant="danger" onClick={handleConfirmAction}>
                {confirmAction?.kind === 'delete'
                  ? t('settings.sections.resources.delete')
                  : t('settings.sections.resources.confirmClearCacheAction')}
              </AlertDialog.Action>
            </AlertDialog.Footer>
          </AlertDialog.Content>
        </AlertDialog.Root>
      </div>
    </LazyMotion>
  )
}
