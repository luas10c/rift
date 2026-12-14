import {
  AnimatePresence,
  domAnimation,
  LazyMotion,
  m,
  useReducedMotion,
  type Transition
} from 'motion/react'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '#/components/Button'
import * as Checkbox from '#/components/Checkbox'
import { ReactComponent as CheckIcon } from '#/assets/check.svg'
import { ReactComponent as ChevronDownIcon } from '#/assets/chevron-down.svg'
import { ReactComponent as GearIconAsset } from '#/assets/gear.svg'
import { ReactComponent as HistoryIcon } from '#/assets/clock-counter-clockwise.svg'
import { ReactComponent as SealCheckFillIcon } from '#/assets/seal-check-fill.svg'
import { ReactComponent as StarSvg } from '#/assets/star.svg'
import { Markdown } from '#/components/Markdown'
import { Skeleton } from '#/components/Skeleton'
import { Popover } from '#/components/Popover'
import { Scrollable } from '#/components/Scrollable'
import { Separator } from '#/components/Separator'
import { Tabs } from '#/components/Tabs'
import { setExtensionAutoUpdate, setExtensionEnabled } from '#/bridge/extension'
import { CopyButton } from '#/components/CopyButton'
import { ExtensionUninstallButton } from '#/components/ExtensionUninstallButton'
import type { ExtensionItem, ExtensionThemeItem, MarketplaceListing } from '#/bridge/extension'
import { formatRelative } from '#/utils/format-relative'
import { cn } from '#/utils/cn'

export type ExtensionDetailProps = {
  extension: ExtensionItem
  readme?: string | null
  readmeLoading?: boolean
  changelog?: string | null
  features?: string[]
  themes?: ExtensionThemeItem[]
  marketplaceListings?: MarketplaceListing[]
  onApplyTheme?: (identifier: string, label: string) => void | Promise<void>
  readmeUrl?: string | null
  repositoryUrl?: string | null
  issuesUrl?: string | null
  licenseUrl?: string | null
  homepageUrl?: string | null
  marketplaceUrl?: string | null
  publisherUrl?: string | null
  publisherDomain?: string | null
  downloadCount?: number | null
  rating?: number | null
  reviewCount?: number | null
  size?: number | null
  lastUpdated?: string | number | null
  published?: string | number | null
  lastReleased?: string | number | null
  categories?: string[]
  hasUpdate?: boolean
  installed?: boolean
  installing?: boolean
  updating?: boolean
  uninstalling?: boolean
  onUpdate?: () => void | Promise<void>
  onInstall?: () => void | Promise<void>
  loadTimeMs?: number | null
  onUninstall?: () => void
  onAfterInstallVersion?: () => void | Promise<void>
  onInstallVersion?: (version: string, isLatest: boolean) => void | Promise<void>
  onToggleEnabled?: (enabled: boolean) => void | Promise<void>
  className?: string
}

function formatCount(n: number): string {
  return new Intl.NumberFormat(undefined, { notation: 'compact', maximumFractionDigits: 1 }).format(n)
}

function formatBytes(bytes: number): string {
  const units = ['B', 'KB', 'MB', 'GB']
  let val = bytes
  let idx = 0
  while (val >= 1024 && idx < units.length - 1) {
    val /= 1024
    idx += 1
  }
  return `${val >= 10 || idx === 0 ? Math.round(val) : val.toFixed(1)} ${units[idx]}`
}

function Star({ filled }: { filled: boolean }) {
  return <StarSvg className="size-3.5" aria-hidden="true" fill={filled ? 'currentColor' : 'none'} />
}

const DETAIL_SPRING: Transition = { type: 'spring', bounce: 0, duration: 0.22 }
const PANEL_TRANSITION: Transition = { duration: 0.16, ease: [0.16, 1, 0.3, 1] }
const REDUCED_MOTION: Transition = { duration: 0.1, ease: 'linear' }

export function ExtensionDetail({
  extension,
  readme,
  readmeLoading,
  changelog,
  features,
  themes,
  marketplaceListings = [],
  onApplyTheme,
  repositoryUrl,
  issuesUrl,
  licenseUrl,
  homepageUrl,
  marketplaceUrl,
  publisherUrl,
  publisherDomain,
  downloadCount,
  rating,
  reviewCount,
  size,
  lastUpdated,
  published,
  lastReleased,
  categories,
  hasUpdate,
  installed = true,
  installing,
  updating,
  uninstalling,
  onUpdate,
  onInstall,
  onUninstall,
  onAfterInstallVersion,
  onInstallVersion,
  onToggleEnabled,
  className
}: ExtensionDetailProps) {
  const { t, i18n } = useTranslation()
  const prefersReducedMotion = useReducedMotion()
  const scrollViewportRef = useRef<HTMLDivElement | null>(null)
  const [showBackToTop, setShowBackToTop] = useState(false)
  const [tab, setTab] = useState('details')
  const [enabledOverride, setEnabledOverride] = useState<boolean | null>(null)
  const [autoUpdate, setAutoUpdate] = useState(() => extension.autoUpdate !== false)

  const [menuOpen, setMenuOpen] = useState(false)
  const [toggleMenuOpen, setToggleMenuOpen] = useState(false)

  useEffect(() => {
    const node = scrollViewportRef.current
    if (!node) return
    const onScroll = () => setShowBackToTop(node.scrollTop > 240)
    onScroll()
    node.addEventListener('scroll', onScroll, { passive: true })
    return () => node.removeEventListener('scroll', onScroll)
  }, [])

  const scrollToTop = () => {
    scrollViewportRef.current?.scrollTo({
      top: 0,
      behavior: prefersReducedMotion ? 'auto' : 'smooth'
    })
  }

  const enabled = enabledOverride ?? (extension.enabled !== false)

  const hasChangelog = changelog !== null && changelog !== undefined
  const activeTab = tab === 'changelog' && !hasChangelog ? 'details' : tab

  const toggleEnabled = async (next: boolean) => {
    setEnabledOverride(next)
    if (onToggleEnabled) {
      await onToggleEnabled(next)
      return
    }
    if (!extension.builtin) {
      const ok = await setExtensionEnabled(extension.id, next).catch(() => false)
      if (ok === false) setEnabledOverride(!next)
    }
  }

  const setAutoUpdatePersisted = async (next: boolean) => {
    setAutoUpdate(next)
    const ok = await setExtensionAutoUpdate(extension.id, next)
    if (!ok) setAutoUpdate(!next)
  }

  const copyExtension = () => {
    const text = `${extension.name}\nID: ${extension.identifier || extension.id}\n${extension.description ?? ''}\nVersion: ${extension.version}\nPublisher: ${extension.publisher}`
    void navigator.clipboard.writeText(text).catch(() => {})
  }

  const copyId = () => {
    void navigator.clipboard.writeText(extension.id).catch(() => {})
  }
  const copyLink = () => {
    if (marketplaceUrl) void navigator.clipboard.writeText(marketplaceUrl).catch(() => {})
  }

  const displayId = extension.id

  return (
    <LazyMotion features={domAnimation}>
      <m.div
        initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={prefersReducedMotion ? REDUCED_MOTION : DETAIL_SPRING}
        className={cn('flex h-full min-h-0 flex-col bg-(--color-workbench-background) text-(--color-workbench-foreground)', className)}
      >
        <header className="flex shrink-0 gap-4 border-b border-(--input-border-color) p-4">
          {extension.icon
            ? <img src={extension.icon} alt="" className="size-32 shrink-0 rounded-lg" />
            : <span className="flex size-32 shrink-0 items-center justify-center rounded-lg bg-card text-3xl text-text-muted">{extension.name.slice(0, 2)}</span>}

          <div className="flex min-w-0 flex-1 flex-col gap-2">
            <h1 className="truncate text-[26px] font-bold">{extension.name}</h1>

            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-body text-text-muted">
              <span
                className="flex items-center gap-1"
                title={extension.verified ? t('extensions.verifiedPublisher') : undefined}
              >
                {extension.publisher}
                {extension.verified && (
                  <SealCheckFillIcon
                    data-testid="verified-check"
                    className="size-3.5 shrink-0 text-accent"
                  />
                )}
              </span>
              {publisherDomain && (
                <>
                  <Separator orientation="vertical" className="h-3" />
                  {publisherUrl
                    ? <a href={publisherUrl} className="text-accent hover:underline">{publisherDomain}</a>
                    : <span>{publisherDomain}</span>}
                </>
              )}
              {installed && downloadCount != null && (
                <>
                  <Separator orientation="vertical" className="h-3" />
                  <span className="flex items-center gap-1">
                    <HistoryIcon className="size-3.5" />
                    {formatCount(downloadCount)}
                  </span>
                </>
              )}
              {installed && rating != null && (
                <>
                  <Separator orientation="vertical" className="h-3" />
                  <span className="flex items-center gap-0.5 text-accent" aria-label={t('extensions.detail.rating', { rating })}>
                    {[1, 2, 3, 4, 5].map((n) => <Star key={n} filled={n <= Math.round(rating)} />)}
                    <span className="ml-1 text-text-muted">
                      (
                      {reviewCount ?? 0}
                      )
                    </span>
                  </span>
                </>
              )}
            </div>

            {extension.description && <p className="text-body text-text-muted">{extension.description}</p>}

            <div className="flex flex-wrap items-center gap-2">
              {!installed && (
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  className="h-6 px-3 text-label"
                  disabled={installing}
                  onClick={() => void onInstall?.()}
                >
                  {installing ? t('extensions.installing') : t('extensions.install')}
                </Button>
              )}

              {installed && (
                <div className="inline-flex h-6 items-stretch">
                  <Button type="button" variant="secondary" size="sm" className="h-6 rounded-r-none border-r-0 px-2 text-label" disabled={updating || uninstalling} onClick={() => void toggleEnabled(!enabled)}>
                    {enabled ? t('extensions.detail.disable') : t('extensions.detail.enable')}
                  </Button>
                  <Popover.Root open={toggleMenuOpen} onOpenChange={setToggleMenuOpen}>
                    <Popover.Trigger asChild>
                      <button
                        type="button"
                        aria-label={t('extensions.detail.moreOptions')}
                        aria-haspopup="menu"
                        aria-expanded={toggleMenuOpen}
                        disabled={updating || uninstalling}
                        className="inline-flex size-6 items-center justify-center rounded-r-md border border-(--button-secondary-border-color) bg-(--button-secondary-background) transition-colors hover:bg-(--button-secondary-hover-background) disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        <ChevronDownIcon className="size-3.5" />
                      </button>
                    </Popover.Trigger>
                    <Popover.Content align="start" sideOffset={6} showOverlay={false} className="z-50 w-44 rounded-lg border border-(--input-border-color) bg-(--input-background)/95 p-1 shadow-(--shadow-menu) backdrop-blur-md outline-none">
                      <div role="menu" className="flex flex-col">
                        <button
                          type="button"
                          role="menuitemradio"
                          aria-checked={enabled}
                          disabled={enabled}
                          className={cn(
                            'flex h-7 w-full items-center gap-2 rounded-md px-2.5 text-left text-body hover:bg-(--button-ghost-hover-background)',
                            enabled && 'cursor-not-allowed opacity-45 hover:bg-transparent'
                          )}
                          onClick={() => {
                            setToggleMenuOpen(false)
                            void toggleEnabled(true)
                          }}
                        >
                          <span className="flex size-3.5 shrink-0 items-center justify-center" aria-hidden="true">
                            {enabled && <CheckIcon className="size-3.5 fill-current" />}
                          </span>
                          {t('extensions.detail.enable')}
                        </button>
                        <button
                          type="button"
                          role="menuitemradio"
                          aria-checked={!enabled}
                          disabled={!enabled}
                          className={cn(
                            'flex h-7 w-full items-center gap-2 rounded-md px-2.5 text-left text-body hover:bg-(--button-ghost-hover-background)',
                            !enabled && 'cursor-not-allowed opacity-45 hover:bg-transparent'
                          )}
                          onClick={() => {
                            setToggleMenuOpen(false)
                            void toggleEnabled(false)
                          }}
                        >
                          <span className="flex size-3.5 shrink-0 items-center justify-center" aria-hidden="true">
                            {!enabled && <CheckIcon className="size-3.5 fill-current" />}
                          </span>
                          {t('extensions.detail.disable')}
                        </button>
                      </div>
                    </Popover.Content>
                  </Popover.Root>
                </div>
              )}

              {hasUpdate && (
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  className="h-6 px-2 text-label"
                  disabled={updating || uninstalling}
                  onClick={() => void onUpdate?.()}
                >
                  {updating ? t('extensions.installing') : t('extensions.detail.update')}
                </Button>
              )}

              {installed && !extension.builtin && (
                <ExtensionUninstallButton
                  extensionId={extension.id}
                  extensionName={extension.name}
                  currentVersion={extension.version}
                  marketplaceListings={marketplaceListings}
                  busy={uninstalling || updating}
                  onUninstall={() => onUninstall?.()}
                  onAfterInstallVersion={onAfterInstallVersion}
                  onInstallVersion={(version, isLatest) => {
                    if (!isLatest) setAutoUpdatePersisted(false)
                    void onInstallVersion?.(version, isLatest)
                  }}
                />
              )}

              {installed && (
                <Checkbox.Root checked={autoUpdate} onCheckedChange={(c) => setAutoUpdatePersisted(c === true)} aria-label={t('extensions.detail.autoUpdate')}>
                  <Checkbox.Label>{t('extensions.detail.autoUpdate')}</Checkbox.Label>
                </Checkbox.Root>
              )}

              <Popover.Root open={menuOpen} onOpenChange={setMenuOpen}>
                <Popover.Trigger asChild>
                  <button type="button" aria-label={t('extensions.detail.gearMenu')} aria-haspopup="menu" aria-expanded={menuOpen} className="inline-flex h-6 w-7 items-center justify-center rounded-md text-text-muted hover:bg-(--button-ghost-hover-background) hover:text-(--color-workbench-foreground)">
                    <GearIconAsset className="size-4" />
                  </button>
                </Popover.Trigger>
                <Popover.Content align="start" sideOffset={6} showOverlay={false} className="z-50 w-[345px] rounded-lg border border-(--input-border-color) bg-(--input-background)/95 p-1 shadow-(--shadow-menu) backdrop-blur-md outline-none">
                  <div role="menu" className="flex flex-col">
                    <button type="button" role="menuitemcheckbox" aria-checked={true} disabled className="flex w-full items-center gap-2 rounded-md px-3 py-1.5 text-left text-body opacity-50">
                      <span className="flex size-3.5 shrink-0 items-center justify-center" aria-hidden="true">
                        <CheckIcon className="size-3.5 fill-current" />
                      </span>
                      {t('extensions.detail.autoUpdateAllFromPublisher')}
                    </button>
                    <Separator className="my-1" />
                    <button
                      type="button"
                      role="menuitem"
                      className="flex w-full items-center gap-2 rounded-md px-3 py-1.5 text-left text-body hover:bg-(--button-ghost-hover-background)"
                      onClick={() => {
                        copyExtension()
                        setMenuOpen(false)
                      }}
                    >
                      <span className="w-4" />
                      {t('extensions.detail.copy')}
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      className="flex w-full items-center gap-2 rounded-md px-3 py-1.5 text-left text-body hover:bg-(--button-ghost-hover-background)"
                      onClick={() => {
                        copyId()
                        setMenuOpen(false)
                      }}
                    >
                      <span className="w-4" />
                      {t('extensions.detail.copyExtensionId')}
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      className="flex w-full items-center gap-2 rounded-md px-3 py-1.5 text-left text-body hover:bg-(--button-ghost-hover-background)"
                      onClick={() => {
                        copyLink()
                        setMenuOpen(false)
                      }}
                    >
                      <span className="w-4" />
                      {t('extensions.detail.copyLink')}
                    </button>
                    <Separator className="my-1" />
                    <button type="button" role="menuitem" className="flex w-full items-center gap-2 rounded-md px-3 py-1.5 text-left text-body hover:bg-(--button-ghost-hover-background)" onClick={() => setMenuOpen(false)}>
                      <span className="w-4" />
                      {t('extensions.detail.settings')}
                    </button>
                  </div>
                </Popover.Content>
              </Popover.Root>
            </div>
          </div>
        </header>

        <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
          <Tabs.Root value={activeTab} onValueChange={setTab} size="sm" className="flex min-h-0 min-w-0 flex-1 flex-col">
            <Tabs.List variant="line" className="shrink-0 border-b border-(--input-border-color) px-4">
              <Tabs.Item value="details">{t('extensions.detail.tabDetails')}</Tabs.Item>
              <Tabs.Item value="features">{t('extensions.detail.tabFeatures')}</Tabs.Item>
              {hasChangelog && (
                <Tabs.Item value="changelog">{t('extensions.detail.tabChangelog')}</Tabs.Item>
              )}
              <Tabs.Indicator variant="bottom" thickness={2} />
            </Tabs.List>

            <div className="relative flex min-h-0 flex-1 flex-col">
              <Scrollable className="min-h-0 flex-1" orientation="vertical" scrollRef={scrollViewportRef}>
                <div className="relative flex gap-6 p-4">
                  <div className="min-w-0 flex-1">
                    <Tabs.Panel value="details">
                      <m.div
                        key="tab-details"
                        initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 4 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={prefersReducedMotion ? REDUCED_MOTION : PANEL_TRANSITION}
                      >
                        <AnimatePresence mode="wait" initial={false}>
                          {readmeLoading
                            ? (
                                <m.div
                                  key="readme-skeleton"
                                  aria-busy="true"
                                  data-testid="readme-skeleton"
                                  className="space-y-2"
                                  initial={{ opacity: 0 }}
                                  animate={{ opacity: 1 }}
                                  exit={{ opacity: 0 }}
                                  transition={REDUCED_MOTION}
                                >
                                  <Skeleton className="h-5 w-1/3" />
                                  <Skeleton className="h-4 w-full" />
                                  <Skeleton className="h-4 w-5/6" />
                                  <Skeleton className="h-4 w-2/3" />
                                </m.div>
                              )
                            : (
                                <m.div
                                  key="readme-content"
                                  initial={{ opacity: 0 }}
                                  animate={{ opacity: 1 }}
                                  exit={{ opacity: 0 }}
                                  transition={prefersReducedMotion ? REDUCED_MOTION : PANEL_TRANSITION}
                                >
                                  {readme
                                    ? <Markdown content={readme} className="max-w-none" />
                                    : <p className="text-sm text-text-muted">{t('extensions.detail.noReadme')}</p>}
                                </m.div>
                              )}
                        </AnimatePresence>

                        {themes && themes.length > 0 && (
                          <div className="mt-4 space-y-3">
                            <h3 className="text-caption type-eyebrow text-text-muted uppercase">
                              {t('extensions.themes.contributed', { count: themes.length })}
                            </h3>
                            {extension.enabled === false && (
                              <p className="rounded-md border border-amber-500/30 bg-amber-500/10 p-2.5 text-xs text-amber-300">
                                {t('extensions.themes.extensionDisabledNotice')}
                              </p>
                            )}
                            <div className="flex flex-col gap-2">
                              {themes.map((theme) => (
                                <div key={theme.identifier} className="flex items-center justify-between gap-3 rounded-lg border border-primary-dark/30 bg-card p-3 transition-colors hover:border-primary-dark/60">
                                  <div className="min-w-0 space-y-0.5">
                                    <p className="truncate text-sm font-medium text-(--color-workbench-foreground)">
                                      {theme.label || theme.identifier}
                                    </p>
                                    <p className="truncate font-mono text-caption text-text-muted">
                                      {theme.identifier}
                                    </p>
                                  </div>
                                  <Button
                                    variant="secondary"
                                    size="sm"
                                    className="shrink-0"
                                    disabled={extension.enabled === false}
                                    onClick={() => void onApplyTheme?.(theme.identifier, theme.label || theme.identifier)}
                                  >
                                    {t('extensions.themes.apply')}
                                  </Button>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                      </m.div>
                    </Tabs.Panel>

                    <Tabs.Panel value="features">
                      <m.div
                        key="tab-features"
                        initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 4 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={prefersReducedMotion ? REDUCED_MOTION : PANEL_TRANSITION}
                      >
                        {features && features.length > 0
                          ? <ul className="list-disc space-y-1 pl-5 text-body">{features.map((f) => <li key={f}>{f}</li>)}</ul>
                          : <p className="text-sm text-text-muted">{t('extensions.detail.noFeatures')}</p>}
                      </m.div>
                    </Tabs.Panel>

                    {hasChangelog && (
                      <Tabs.Panel value="changelog">
                        <m.div
                          key="tab-changelog"
                          initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 4 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={prefersReducedMotion ? REDUCED_MOTION : PANEL_TRANSITION}
                        >
                          {changelog
                            ? <Markdown content={changelog} className="max-w-none" />
                            : <p className="text-sm text-text-muted">{t('extensions.detail.noChangelog')}</p>}
                        </m.div>
                      </Tabs.Panel>
                    )}
                  </div>

                  {tab === 'details' && (
                    <aside className="flex w-full shrink-0 flex-col gap-4 border-t border-(--input-border-color) pt-4 lg:w-[350px] lg:border-t-0 lg:border-l lg:pt-0 lg:pl-4">
                      <DetailSection title={t('extensions.detail.installation')}>
                        <DetailTable rows={[
                          { label: t('extensions.detail.identifier'), value: displayId, mono: true, copy: true },
                          { label: t('extensions.detail.version'), value: extension.version, mono: true },
                          lastUpdated != null ? { label: t('extensions.detail.lastUpdated'), value: relativeTime(lastUpdated, i18n.language) } : null,
                          size != null ? { label: t('extensions.detail.size'), value: formatBytes(size), link: true } : null
                        ]}
                        />
                      </DetailSection>

                      {(published != null || lastReleased != null) && (
                        <DetailSection title={t('extensions.detail.marketplace')}>
                          <DetailTable rows={[
                            published != null ? { label: t('extensions.detail.published'), value: relativeTime(published, i18n.language) } : null,
                            lastReleased != null ? { label: t('extensions.detail.lastReleased'), value: relativeTime(lastReleased, i18n.language) } : null
                          ]}
                          />
                        </DetailSection>
                      )}

                      {categories && categories.length > 0 && (
                        <DetailSection title={t('extensions.detail.categories')}>
                          <div className="flex flex-wrap gap-1.5">
                            {categories.map((c) => <span key={c} className="rounded border border-(--input-border-color) px-1.5 py-0.5 text-caption text-text-muted">{c}</span>)}
                          </div>
                        </DetailSection>
                      )}

                      {(repositoryUrl || issuesUrl || licenseUrl || homepageUrl || marketplaceUrl) && (
                        <DetailSection title={t('extensions.detail.resources')}>
                          <ul className="flex flex-col gap-1 text-label">
                            {repositoryUrl && <ResourceLink href={repositoryUrl} label={t('extensions.detail.repository')} />}
                            {issuesUrl && <ResourceLink href={issuesUrl} label={t('extensions.detail.issues')} />}
                            {licenseUrl && <ResourceLink href={licenseUrl} label={t('extensions.detail.license')} />}
                            {homepageUrl && <ResourceLink href={homepageUrl} label={extension.publisher} />}
                            {marketplaceUrl && <ResourceLink href={marketplaceUrl} label={t('extensions.detail.marketplace')} />}
                          </ul>
                        </DetailSection>
                      )}
                    </aside>
                  )}
                </div>
              </Scrollable>

              <AnimatePresence>
                {showBackToTop && (
                  <m.button
                    key="back-to-top"
                    type="button"
                    aria-label={t('extensions.detail.backToTop')}
                    initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.9, y: 6 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.9, y: 6 }}
                    transition={prefersReducedMotion ? REDUCED_MOTION : DETAIL_SPRING}
                    className="absolute right-4 bottom-4 z-10 flex size-8 items-center justify-center rounded-full border border-(--input-border-color) bg-card text-text-muted shadow-(--shadow-panel) transition-colors hover:text-(--color-workbench-foreground) active:scale-95"
                    onClick={scrollToTop}
                  >
                    ↑
                  </m.button>
                )}
              </AnimatePresence>
            </div>
          </Tabs.Root>
        </div>
      </m.div>
    </LazyMotion>
  )
}

function relativeTime(value: string | number, locale: string): string {
  const ms = typeof value === 'number' ? value : Date.parse(value)
  if (!Number.isFinite(ms)) return String(value)
  return formatRelative(ms, locale)
}

type DetailRow = { label: string, value: string, mono?: boolean, copy?: boolean, link?: boolean }

function DetailSection({ title, children }: { title: string, children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-2 border-t border-(--input-border-color) pt-3 first:border-t-0 first:pt-0">
      <h2 className="text-title-sm font-semibold">{title}</h2>
      {children}
    </section>
  )
}

function DetailTable({ rows }: { rows: Array<DetailRow | null> }) {
  const items = rows.filter((r): r is DetailRow => r !== null)
  return (
    <div className="overflow-hidden rounded-md border border-(--input-border-color) text-label">
      {items.map((row, i) => (
        <div key={row.label} className={cn('flex items-center justify-between gap-2 px-2.5 py-1.5', i % 2 === 1 && 'bg-(--input-background)/40')}>
          <span className="text-text-muted">{row.label}</span>
          <span className={cn('inline-flex min-w-0 items-center gap-1 text-(--color-workbench-foreground)', row.mono && 'font-mono')}>
            <span className="truncate">
              {row.link ? <a href="#" className="text-accent hover:underline">{row.value}</a> : row.value}
            </span>
            {row.copy && <CopyButton value={row.value} label={row.label} />}
          </span>
        </div>
      ))}
    </div>
  )
}

function ResourceLink({ href, label }: { href: string, label: string }) {
  return <li><a href={href} target="_blank" rel="noreferrer" className="text-accent hover:underline">{label}</a></li>
}
