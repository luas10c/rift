import {
  AnimatePresence,
  domAnimation,
  LazyMotion,
  m,
  useReducedMotion,
  type Transition
} from 'motion/react'
import { createPortal } from 'react-dom'
import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { ReactComponent as CheckIcon } from '#/assets/check.svg'
import { ReactComponent as ChevronDownIcon } from '#/assets/chevron-down.svg'
import { ReactComponent as ChevronRightIcon } from '#/assets/chevron-right.svg'
import { ReactComponent as FilterIcon } from '#/assets/funnel.svg'
import { ReactComponent as HistoryIcon } from '#/assets/clock-counter-clockwise.svg'
import { ReactComponent as SealCheckFillIcon } from '#/assets/seal-check-fill.svg'
import { Popover } from '#/components/Popover'
import { Scrollable } from '#/components/Scrollable'
import { Separator } from '#/components/Separator'
import { SearchField } from '#/components/SearchField'
import { cn } from '#/utils/cn'

export type ExtensionSidebarItem = {
  id: string
  name: string
  description?: string
  publisher: string
  publisherVerified?: boolean
  icon?: string | null
  loadTimeMs?: number
  hasUpdate?: boolean
  enabled?: boolean
  builtIn?: boolean
  kind?: string
  autoUpdate?: boolean
  link?: string | null
}

export type ExtensionSidebarProps = {
  items: ExtensionSidebarItem[]
  selectedId?: string | null
  onSelect?: (id: string) => void
  onUpdate?: (id: string) => void
  installedCount?: number
  installedVisible?: boolean
  activeFilter?: string
  searchQuery?: string
  onSearchChange?: (value: string) => void
  onFilterChange?: (filter: string) => void
  category?: string | null
  onCategoryChange?: (category: string | null) => void
  sortKey?: string
  sortDir?: 'asc' | 'desc'
  onSortChange?: (key: string, dir: 'asc' | 'desc') => void
  onEnable?: (id: string) => void
  onDisable?: (id: string) => void
  onToggleAutoUpdate?: (id: string) => void
  onToggleAutoUpdateAllPublisher?: (id: string) => void
  autoUpdateAllPublisherActive?: boolean
  onInstallSpecificVersion?: (id: string) => void
  onUninstall?: (id: string) => void
  onCopy?: (id: string) => void
  onCopyExtensionId?: (id: string) => void
  onCopyLink?: (id: string) => void
  onSettings?: (id: string) => void
  onSync?: (id: string) => void
  syncActive?: boolean
  className?: string
}

function formatLoadTime(ms: number): string {
  return `${Math.max(0, Math.round(ms))}ms`
}

const SIDEBAR_SPRING: Transition = { type: 'spring', bounce: 0, duration: 0.22 }
const ACCORDION_TRANSITION: Transition = { duration: 0.18, ease: [0.16, 1, 0.3, 1] }
const MENU_SPRING: Transition = { type: 'spring', bounce: 0, duration: 0.18 }
const MENU_EXIT: Transition = { duration: 0.1, ease: 'easeIn' }
const REDUCED_MOTION: Transition = { duration: 0.1, ease: 'linear' }

function MenuCheck({ checked }: { checked: boolean }) {
  return (
    <span className="mr-1.5 flex size-3.5 shrink-0 items-center justify-center" aria-hidden="true">
      {checked && <CheckIcon className="size-3.5 fill-current" />}
    </span>
  )
}

export function ExtensionSidebar({
  items,
  selectedId,
  onSelect,
  onUpdate,
  installedCount,
  installedVisible = true,
  activeFilter = 'all',
  searchQuery = '',
  onSearchChange,
  onFilterChange,
  category = null,
  onCategoryChange,
  sortKey = 'name',
  sortDir = 'asc',
  onSortChange,
  onEnable,
  onDisable,
  onToggleAutoUpdate,
  onToggleAutoUpdateAllPublisher,
  autoUpdateAllPublisherActive = false,
  onInstallSpecificVersion,
  onUninstall,
  onCopy,
  onCopyExtensionId,
  onCopyLink,
  onSettings,
  onSync,
  syncActive = false,
  className
}: ExtensionSidebarProps) {
  void sortDir
  const { t } = useTranslation()
  const prefersReducedMotion = useReducedMotion()
  const query = searchQuery
  const [open, setOpen] = useState(true)
  const [filterOpen, setFilterOpen] = useState(false)
  const [categoryOpen, setCategoryOpen] = useState(false)
  const [sortOpen, setSortOpen] = useState(false)
  const [contextMenu, setContextMenu] = useState<{ x: number, y: number, item: ExtensionSidebarItem } | null>(null)
  const menuRef = useRef<HTMLDivElement | null>(null)

  const q = query.trim().toLowerCase()
  let filtered = items
  if (q) {
    filtered = items.filter((item) =>
      [item.name, item.description ?? '', item.publisher, item.id].some((v) => v.toLowerCase().includes(q)))
  }

  const count = installedCount ?? items.length

  const closeContextMenu = () => setContextMenu(null)
  const onCloseContextMenu = useEffectEvent(closeContextMenu)

  useEffect(() => {
    if (!contextMenu) return
    const handlePointerDown = (event: PointerEvent) => {
      if (!menuRef.current?.contains(event.target as Node)) onCloseContextMenu()
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onCloseContextMenu()
    }
    const handleScroll = () => onCloseContextMenu()
    const handleBlur = () => onCloseContextMenu()
    document.addEventListener('pointerdown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)
    window.addEventListener('scroll', handleScroll, true)
    window.addEventListener('blur', handleBlur)
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
      window.removeEventListener('scroll', handleScroll, true)
      window.removeEventListener('blur', handleBlur)
    }
  }, [contextMenu])

  useLayoutEffect(() => {
    if (!contextMenu || !menuRef.current) return
    const rect = menuRef.current.getBoundingClientRect()
    let x = contextMenu.x
    let y = contextMenu.y
    if (x + rect.width > window.innerWidth - 8) x = window.innerWidth - rect.width - 8
    if (y + rect.height > window.innerHeight - 8) y = window.innerHeight - rect.height - 8
    if (x < 8) x = 8
    if (y < 8) y = 8
    menuRef.current.style.left = `${x}px`
    menuRef.current.style.top = `${y}px`
  }, [contextMenu])

  const openContextMenuAt = (x: number, y: number, item: ExtensionSidebarItem) => {
    onSelect?.(item.id)
    setContextMenu({ x, y, item })
  }

  const runAndClose = (action?: () => void) => {
    action?.()
    closeContextMenu()
  }

  const contextItems = contextMenu
    ? [
        { type: 'item', label: 'Enable', disabled: contextMenu.item.enabled !== false, onClick: () => runAndClose(() => onEnable?.(contextMenu.item.id)) },
        { type: 'item', label: 'Disable', disabled: contextMenu.item.enabled === false, onClick: () => runAndClose(() => onDisable?.(contextMenu.item.id)) },
        { type: 'separator' },
        { type: 'item', label: 'Auto Update', checked: contextMenu.item.autoUpdate, onClick: () => runAndClose(() => onToggleAutoUpdate?.(contextMenu.item.id)) },
        { type: 'item', label: 'Auto Update All (From Publisher)', checked: autoUpdateAllPublisherActive, onClick: () => runAndClose(() => onToggleAutoUpdateAllPublisher?.(contextMenu.item.id)) },
        { type: 'separator' },
        { type: 'item', label: 'Install Specific Version...', onClick: () => runAndClose(() => onInstallSpecificVersion?.(contextMenu.item.id)) },
        ...(!contextMenu.item.builtIn ? [{ type: 'item', label: 'Uninstall', onClick: () => runAndClose(() => onUninstall?.(contextMenu.item.id)) }] : []),
        { type: 'separator' },
        { type: 'item', label: 'Copy', onClick: () => runAndClose(() => onCopy?.(contextMenu.item.id)) },
        { type: 'item', label: 'Copy Extension ID', onClick: () => runAndClose(() => onCopyExtensionId?.(contextMenu.item.id)) },
        { type: 'item', label: 'Copy Link', disabled: !contextMenu.item.link, onClick: () => runAndClose(() => onCopyLink?.(contextMenu.item.id)) },
        { type: 'separator' },
        { type: 'item', label: 'Settings', onClick: () => runAndClose(() => onSettings?.(contextMenu.item.id)) },
        { type: 'item', label: 'Sync This Extension', checked: syncActive, onClick: () => runAndClose(() => onSync?.(contextMenu.item.id)) }
      ].filter((entry, index, array) => {
        if (entry.type !== 'separator') return true
        if (index === 0 || index === array.length - 1) return false
        return array[index - 1].type !== 'separator'
      })
    : []

  return (
    <LazyMotion features={domAnimation}>
      <div className={cn('flex h-full min-h-0 w-[310px] flex-col bg-card text-body text-(--color-workbench-foreground)', className)}>
        <div className="flex items-center gap-1.5 border-b border-(--input-border-color) p-2">
          <SearchField
            value={searchQuery}
            onValueChange={(next) => onSearchChange?.(next)}
            onClear={() => onSearchChange?.('')}
            placeholder={t('extensions.sidebar.searchPlaceholder')}
            aria-label={t('extensions.sidebar.searchPlaceholder')}
            clearAriaLabel={t('extensions.sidebar.clearSearch')}
            size="sm"
            rootClassName="min-w-0 flex-1"
          />
          <Popover.Root
            open={filterOpen}
            onOpenChange={(open) => {
              setFilterOpen(open)
              if (open) {
                setCategoryOpen(false)
                setSortOpen(false)
              }
            }}
          >
            <Popover.Trigger asChild>
              <button
                type="button"
                aria-label={t('extensions.sidebar.filter')}
                aria-expanded={filterOpen}
                className={cn('shrink-0 rounded-md p-1.5 text-text-muted hover:text-(--color-workbench-foreground)', filterOpen && 'bg-(--button-ghost-hover-background) text-(--color-workbench-foreground)')}
              >
                <FilterIcon className="size-4" />
              </button>
            </Popover.Trigger>
            <Popover.Content align="start" side="bottom" sideOffset={4} showOverlay={false} className="z-50 w-60 rounded-lg border border-(--input-border-color) bg-(--input-background)/95 p-1 shadow-(--shadow-menu) backdrop-blur-md outline-none">
              <div role="menu" className="flex flex-col">
                {(['all', 'installed', 'builtin', 'themes', 'features', 'engines', 'marketplace'] as const).map((k) => (
                  <button
                    key={k}
                    type="button"
                    role="menuitem"
                    aria-checked={activeFilter === k}
                    className="flex min-h-6 w-full items-center rounded-md px-2 py-1 text-left text-body hover:bg-(--button-ghost-hover-background)"
                    onClick={() => {
                      onFilterChange?.(k)
                      setFilterOpen(false)
                    }}
                  >
                    <MenuCheck checked={activeFilter === k} />
                    {t(`extensions.tabs.${k}`, { defaultValue: k })}
                  </button>
                ))}
                <Separator className="my-1" />
                {(['updates', 'enabled', 'disabled'] as const).map((k) => (
                  <button
                    key={k}
                    type="button"
                    role="menuitem"
                    aria-checked={activeFilter === k}
                    className="flex min-h-6 w-full items-center rounded-md px-2 py-1 text-left text-body hover:bg-(--button-ghost-hover-background)"
                    onClick={() => {
                      onFilterChange?.(k)
                      setFilterOpen(false)
                    }}
                  >
                    <MenuCheck checked={activeFilter === k} />
                    {t(`extensions.sidebar.filterMenu.${k}`)}
                  </button>
                ))}
                <Separator className="my-1" />
                <Popover.Root
                  open={categoryOpen}
                  onOpenChange={(open) => {
                    setCategoryOpen(open)
                    if (open) {
                      setSortOpen(false)
                    }
                  }}
                  nested
                >
                  <Popover.Trigger asChild>
                    <button type="button" role="menuitem" aria-haspopup="menu" aria-expanded={categoryOpen} className="flex min-h-6 w-full items-center justify-between rounded-md px-2 py-1 pl-5 text-left text-body hover:bg-(--button-ghost-hover-background)">
                      {t('extensions.sidebar.filterMenu.category')}
                      <ChevronRightIcon className="size-3.5" />
                    </button>
                  </Popover.Trigger>
                  <Popover.Content data-submenu-panel align="start" side="right" sideOffset={4} showOverlay={false} className="z-50 w-45 rounded-lg border border-(--input-border-color) bg-(--input-background)/95 p-1 shadow-(--shadow-menu) backdrop-blur-md outline-none">
                    <div role="menu" className="flex flex-col py-1">
                      {[
                        { key: 'engine', label: 'Engine' },
                        { key: 'theme', label: 'Themes' }
                      ].map((item) => (
                        <button
                          key={item.key}
                          type="button"
                          role="menuitemradio"
                          aria-checked={category === item.key}
                          className="flex h-6 w-full items-center rounded-md px-3 text-left text-body hover:bg-(--button-ghost-hover-background)"
                          onClick={() => {
                            onCategoryChange?.(item.key)
                            setCategoryOpen(false)
                            setFilterOpen(false)
                          }}
                        >
                          <MenuCheck checked={category === item.key} />
                          {item.label}
                        </button>
                      ))}
                    </div>
                  </Popover.Content>
                </Popover.Root>
                <Separator className="my-1" />
                <Popover.Root
                  open={sortOpen}
                  onOpenChange={(open) => {
                    setSortOpen(open)
                    if (open) {
                      setCategoryOpen(false)
                    }
                  }}
                  nested
                >
                  <Popover.Trigger asChild>
                    <button type="button" role="menuitem" aria-haspopup="menu" aria-expanded={sortOpen} className="flex min-h-6 w-full items-center justify-between rounded-md px-2 py-1 pl-5 text-left text-body hover:bg-(--button-ghost-hover-background)">
                      {t('extensions.sidebar.filterMenu.sortBy')}
                      <ChevronRightIcon className="size-3.5" />
                    </button>
                  </Popover.Trigger>
                  <Popover.Content data-submenu-panel align="start" side="right" sideOffset={4} showOverlay={false} className="z-50 w-45 rounded-lg border border-(--input-border-color) bg-(--input-background)/95 p-1 shadow-(--shadow-menu) backdrop-blur-md outline-none">
                    <div role="menu" className="flex flex-col py-1">
                      {[
                        { key: 'installCount', label: 'Install Count', dir: 'desc' as const },
                        { key: 'rating', label: 'Rating', dir: 'desc' as const },
                        { key: 'name', label: 'Name', dir: 'asc' as const },
                        { key: 'publishedDate', label: 'Published Date', dir: 'desc' as const },
                        { key: 'updatedDate', label: 'Updated Date', dir: 'desc' as const }
                      ].map((item) => (
                        <button
                          key={item.key}
                          type="button"
                          role="menuitemradio"
                          aria-checked={sortKey === item.key}
                          className="flex h-6 w-full items-center rounded-md px-3 text-left text-body hover:bg-(--button-ghost-hover-background)"
                          onClick={() => {
                            onSortChange?.(item.key, item.dir)
                            setSortOpen(false)
                            setFilterOpen(false)
                          }}
                        >
                          <MenuCheck checked={sortKey === item.key} />
                          {item.label}
                        </button>
                      ))}
                    </div>
                  </Popover.Content>
                </Popover.Root>
              </div>
            </Popover.Content>
          </Popover.Root>
        </div>

        {installedVisible && (
          <button
            type="button"
            aria-expanded={open}
            className="flex h-7 w-full items-center gap-1 px-2 text-left text-body font-bold hover:bg-(--button-ghost-hover-background)"
            onClick={() => setOpen((o) => !o)}
          >
            <m.span
              className="flex shrink-0 items-center justify-center"
              animate={{ rotate: open ? 0 : -90 }}
              transition={prefersReducedMotion ? REDUCED_MOTION : SIDEBAR_SPRING}
            >
              <ChevronDownIcon className="size-4" />
            </m.span>
            <span className="min-w-0 flex-1 truncate">{t('extensions.sidebar.installed')}</span>
            <span className="shrink-0 rounded-full bg-(--input-background) px-1.5 py-0.5 text-caption text-text-muted tabular-nums">{count}</span>
          </button>
        )}

        <AnimatePresence initial={false}>
          {open && installedVisible && (
            <m.div
              key="installed-list"
              className="flex min-h-0 flex-1 flex-col overflow-hidden"
              initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -4 }}
              transition={prefersReducedMotion ? REDUCED_MOTION : ACCORDION_TRANSITION}
            >
              <Scrollable className="min-h-0 flex-1" orientation="vertical">
                <AnimatePresence initial={false}>
                  {filtered.length === 0 && (
                    <m.p
                      key="empty"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      transition={REDUCED_MOTION}
                      className="px-3 py-6 text-center text-sm text-text-muted"
                    >
                      {t('extensions.sidebar.empty')}
                    </m.p>
                  )}
                </AnimatePresence>
                <ul role="list" className="flex flex-col p-1">
                  {filtered.map((item) => {
                    const selected = item.id === selectedId
                    return (
                      <li key={item.id}>
                        <div
                          role="button"
                          tabIndex={0}
                          aria-label={t('extensions.selectExtension', { name: item.name })}
                          onContextMenu={(event) => {
                            event.preventDefault()
                            openContextMenuAt(event.clientX, event.clientY, item)
                          }}
                          onClick={() => onSelect?.(item.id)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault()
                              onSelect?.(item.id)
                            }
                            if (e.key === 'ContextMenu' || (e.shiftKey && e.key === 'F10')) {
                              e.preventDefault()
                              const rect = (e.currentTarget as HTMLElement).getBoundingClientRect()
                              openContextMenuAt(rect.left, rect.bottom, item)
                            }
                          }}
                          className={cn(
                            'relative flex min-h-18 w-full cursor-pointer items-center gap-2 rounded-md border border-transparent p-2 text-left transition-transform duration-100 hover:bg-(--button-ghost-hover-background) active:scale-99'
                          )}
                        >
                          {selected && (
                            <m.span
                              layoutId={prefersReducedMotion ? undefined : 'extensions-sidebar-selection'}
                              aria-hidden="true"
                              className="pointer-events-none absolute inset-0 rounded-md border border-accent bg-(--button-ghost-hover-background)"
                              transition={prefersReducedMotion ? REDUCED_MOTION : SIDEBAR_SPRING}
                            />
                          )}
                          <span className="relative z-10 flex min-w-0 flex-1 items-center gap-2">
                            {item.icon
                              ? <img src={item.icon} alt="" className="size-9 shrink-0 rounded" />
                              : <span className="flex size-9 shrink-0 items-center justify-center rounded bg-(--input-background) text-text-muted"><span className="truncate px-0.5 text-[9px]">{item.name.slice(0, 2)}</span></span>}
                            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                              <span className="flex items-center gap-1">
                                <span className="min-w-0 flex-1 truncate font-bold">{item.name}</span>
                                {item.loadTimeMs != null && (
                                  <span className="flex shrink-0 items-center gap-0.5 text-label text-text-muted">
                                    <HistoryIcon className="size-3" />
                                    {formatLoadTime(item.loadTimeMs)}
                                  </span>
                                )}
                              </span>
                              <span className="truncate text-label text-text-muted">{item.description}</span>
                              <span className="flex items-center gap-1">
                                <span
                                  className="flex min-w-0 flex-1 items-center gap-1 truncate text-label font-semibold text-text-muted"
                                  title={item.publisherVerified ? t('extensions.verifiedPublisher') : undefined}
                                >
                                  {item.publisherVerified && (
                                    <SealCheckFillIcon
                                      data-testid="verified-check"
                                      className="size-3.5 shrink-0 text-accent"
                                    />
                                  )}
                                  <span className="truncate">{item.publisher}</span>
                                </span>
                                {item.hasUpdate && (
                                  <button
                                    type="button"
                                    className="shrink-0 rounded border border-(--input-border-color) px-1.5 py-0.5 text-caption text-accent transition-colors hover:border-accent"
                                    onClick={(e) => {
                                      e.stopPropagation()
                                      onUpdate?.(item.id)
                                    }}
                                  >
                                    {t('extensions.sidebar.update')}
                                  </button>
                                )}
                              </span>
                            </span>
                          </span>
                        </div>
                      </li>
                    )
                  })}
                </ul>
              </Scrollable>
            </m.div>
          )}
        </AnimatePresence>

        {createPortal(
          <LazyMotion features={domAnimation}>
            <AnimatePresence>
              {contextMenu && (
                <div
                  key="ext-context-menu-backdrop"
                  className="fixed inset-0 z-50"
                  onContextMenu={(event) => event.preventDefault()}
                >
                  <m.div
                    ref={menuRef}
                    role="menu"
                    tabIndex={-1}
                    initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.98 }}
                    transition={prefersReducedMotion ? REDUCED_MOTION : { default: MENU_SPRING, opacity: MENU_EXIT }}
                    className="fixed z-50 w-[345px] origin-top-left rounded-lg border border-(--input-border-color) bg-(--input-background)/95 p-1 shadow-(--shadow-menu) backdrop-blur-md outline-none"
                    style={{ left: contextMenu.x, top: contextMenu.y }}
                    onKeyDown={(event) => {
                      const items = Array.from(menuRef.current?.querySelectorAll('button[role="menuitem"], button[role="menuitemcheckbox"], button[role="menuitemradio"]') ?? []) as HTMLButtonElement[]
                      const enabled = items.filter((el) => !el.disabled)
                      const current = enabled.findIndex((el) => el === document.activeElement)
                      if (event.key === 'ArrowDown') {
                        event.preventDefault()
                        const next = enabled[(current + 1) % enabled.length]
                        next?.focus()
                      } else if (event.key === 'ArrowUp') {
                        event.preventDefault()
                        const prev = enabled[(current - 1 + enabled.length) % enabled.length]
                        prev?.focus()
                      } else if (event.key === 'Escape') {
                        event.preventDefault()
                        closeContextMenu()
                      } else if (event.key === 'Enter') {
                        event.preventDefault()
                        ;(document.activeElement as HTMLButtonElement | null)?.click()
                      }
                    }}
                  >
                    {contextItems.map((entry, index) => {
                      if (entry.type === 'separator') {
                      // eslint-disable-next-line @eslint-react/no-array-index-key -- menu separators are positional
                        return <Separator key={`sep-${index}`} className="my-1" />
                      }
                      return (
                        <button
                          key={entry.label}
                          type="button"
                          role="menuitem"
                          disabled={entry.disabled}
                          aria-checked={entry.checked}
                          className={cn(
                            'flex h-6 w-full items-center rounded-md px-3 text-left text-body hover:bg-(--button-ghost-hover-background)',
                            entry.disabled && 'cursor-not-allowed opacity-40 hover:bg-transparent',
                            entry.checked && 'bg-(--button-ghost-hover-background)'
                          )}
                          onClick={entry.onClick}
                        >
                          <MenuCheck checked={Boolean(entry.checked)} />
                          {entry.label}
                        </button>
                      )
                    })}
                  </m.div>
                </div>
              )}
            </AnimatePresence>
          </LazyMotion>,
          document.body
        )}
      </div>
    </LazyMotion>
  )
}
