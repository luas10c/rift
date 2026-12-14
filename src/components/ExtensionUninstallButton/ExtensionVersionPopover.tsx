import {
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent,
  type RefObject
} from 'react'
import { useTranslation } from 'react-i18next'

import { Popover } from '#/components/Popover'
import type { MarketplaceListing } from '#/bridge/extension'
import { cn } from '#/utils/cn'
import { formatRelative } from '#/utils/format-relative'

export type ExtensionVersionPopoverProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  versions: MarketplaceListing[]
  currentVersion?: string | null
  loading?: boolean
  error?: string | null
  onRetry?: () => void
  onSelectVersion: (listing: MarketplaceListing) => void | Promise<void>
  restoreFocusRef?: RefObject<HTMLElement | null>
}

export function sortVersionsDesc(listings: MarketplaceListing[]): MarketplaceListing[] {
  const unique = new Map<string, MarketplaceListing>()
  for (const item of listings) {
    if (!item.version) continue
    if (!unique.has(item.version)) {
      unique.set(item.version, item)
    }
  }
  return Array.from(unique.values()).sort((a, b) => {
    const pa = a.version.split('.').map((n) => Number.parseInt(n, 10) || 0)
    const pb = b.version.split('.').map((n) => Number.parseInt(n, 10) || 0)
    for (let i = 0; i < Math.max(pa.length, pb.length); i += 1) {
      const diff = (pb[i] ?? 0) - (pa[i] ?? 0)
      if (diff !== 0) return diff
    }
    return Number(b.releasedAt ?? 0) - Number(a.releasedAt ?? 0)
  })
}

function formatReleasedAtRelative(
  releasedAt: MarketplaceListing['releasedAt'],
  locale: string
): string {
  if (releasedAt === null || releasedAt === undefined || releasedAt === '') return ''
  const ms = typeof releasedAt === 'number'
    ? releasedAt
    : /^\d+$/.test(releasedAt)
      ? Number(releasedAt)
      : Date.parse(releasedAt)
  if (!Number.isFinite(ms) || ms <= 0) return ''
  return formatRelative(ms, locale)
}

export function ExtensionVersionPopover({
  open,
  onOpenChange,
  versions,
  currentVersion,
  loading = false,
  error = null,
  onRetry,
  onSelectVersion,
  restoreFocusRef
}: ExtensionVersionPopoverProps) {
  const { t, i18n } = useTranslation()
  const listboxId = useId()
  const inputRef = useRef<HTMLInputElement | null>(null)
  const optionElementsRef = useRef<Array<HTMLButtonElement | null>>([])
  const openPrevRef = useRef(false)
  const openerTriggerRef = useRef<HTMLElement | null>(null)

  const [query, setQuery] = useState('')
  const [selectionState, setSelectionState] = useState<{
    session: number
    index: number | null
  }>({ session: 0, index: null })
  const [openSession, setOpenSession] = useState(0)
  const [prevOpenProp, setPrevOpenProp] = useState(open)

  if (open !== prevOpenProp) {
    setPrevOpenProp(open)
    if (open) {
      setQuery('')
      setOpenSession((prev) => prev + 1)
      setSelectionState((prev) => ({ session: prev.session + 1, index: null }))
    }
  }

  const sortedVersions = (sortVersionsDesc(versions))

  const q = query.trim().toLowerCase()
  const filteredVersions = !q
    ? sortedVersions
    : sortedVersions.filter((item) => item.version.toLowerCase().includes(q))

  let initialIndex = 0
  if (currentVersion) {
    const idx = sortedVersions.findIndex((item) => item.version === currentVersion)
    if (idx >= 0) initialIndex = idx
  }

  let activeIndex = -1
  if (filteredVersions.length > 0) {
    const baseIndex = selectionState.session === openSession && selectionState.index !== null
      ? selectionState.index
      : query.trim() === ''
        ? initialIndex
        : 0
    activeIndex = Math.max(0, Math.min(baseIndex, filteredVersions.length - 1))
  }

  const setActiveIndex = (updater: number | ((prev: number) => number)) => {
    setSelectionState((prev) => {
      const current = prev.session === openSession && prev.index !== null
        ? prev.index
        : query.trim() === ''
          ? initialIndex
          : 0
      const next = typeof updater === 'function' ? updater(current) : updater
      return { session: openSession, index: next }
    })
  }

  useEffect(() => {
    if (open && !openPrevRef.current) {
      const activeEl = typeof document !== 'undefined' ? document.activeElement : null
      openerTriggerRef.current = activeEl instanceof HTMLElement ? activeEl : null
      inputRef.current?.focus()
    } else if (!open && openPrevRef.current) {
      const target = restoreFocusRef?.current?.isConnected
        ? restoreFocusRef.current
        : openerTriggerRef.current?.isConnected
          ? openerTriggerRef.current
          : null
      target?.focus()
      openerTriggerRef.current = null
    }
    openPrevRef.current = open
  }, [open, restoreFocusRef])

  useEffect(() => {
    if (!open || activeIndex < 0) return
    const optionEl = optionElementsRef.current[activeIndex]
    if (optionEl && typeof optionEl.scrollIntoView === 'function') {
      optionEl.scrollIntoView({ block: 'nearest' })
    }
  }, [open, activeIndex, filteredVersions.length])

  const handleSelect = (listing: MarketplaceListing) => {
    onOpenChange(false)
    if (listing.version === currentVersion) return
    void onSelectVersion(listing)
  }

  const handleInputKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    const count = filteredVersions.length
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      if (count > 0) {
        setActiveIndex((prev) => (prev < 0 ? 0 : Math.min(prev + 1, count - 1)))
      }
      return
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault()
      if (count > 0) {
        setActiveIndex((prev) => (prev < 0 ? 0 : Math.max(prev - 1, 0)))
      }
      return
    }
    if (event.key === 'Home') {
      if (count > 0) {
        event.preventDefault()
        setActiveIndex(0)
      }
      return
    }
    if (event.key === 'End') {
      if (count > 0) {
        event.preventDefault()
        setActiveIndex(count - 1)
      }
      return
    }
    if (event.key === 'Enter') {
      if (!loading && !error && activeIndex >= 0 && activeIndex < count) {
        event.preventDefault()
        handleSelect(filteredVersions[activeIndex])
      }
      return
    }
    if (event.key === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
      onOpenChange(false)
    }
  }

  const placeholder = t('extensions.installSpecificVersion.searchPlaceholder', {
    defaultValue: 'Select Version to Install'
  })
  const currentTag = t('extensions.installSpecificVersion.currentTag', {
    defaultValue: '(current)'
  })
  const activeOptionId = !loading && !error && activeIndex >= 0 && activeIndex < filteredVersions.length
    ? `${listboxId}-option-${activeIndex}`
    : undefined

  return (
    <Popover.Root open={open} onOpenChange={onOpenChange}>
      <Popover.Content
        aria-label={placeholder}
        maxHeightCap={460}
        className="flex max-h-[min(460px,calc(100vh-16px))] w-[min(600px,calc(100vw-16px))] flex-col rounded-lg border border-(--input-border-color) bg-card p-0 text-body text-(--color-workbench-foreground) shadow-(--shadow-panel) backdrop-blur-md"
      >
        <div className="shrink-0 p-1.5">
          <input
            ref={inputRef}
            type="text"
            role="combobox"
            aria-autocomplete="list"
            aria-expanded={open}
            aria-controls={listboxId}
            aria-activedescendant={activeOptionId}
            aria-label={placeholder}
            value={query}
            onChange={(event) => {
              setQuery(event.target.value)
              setActiveIndex(0)
            }}
            onKeyDown={handleInputKeyDown}
            placeholder={placeholder}
            className="w-full rounded-sm border border-(--input-border-color) bg-(--input-background) px-2 py-1 text-body leading-tight text-(--input-foreground) transition-colors outline-none placeholder:text-(--input-placeholder) focus:border-accent"
          />
        </div>

        <div
          id={listboxId}
          role="listbox"
          aria-label={t('extensions.installSpecificVersion.listLabel', {
            defaultValue: 'Available versions'
          })}
          className="min-h-0 flex-1 scrollbar-thin overflow-y-auto px-1.5 pb-1.5"
        >
          {loading
            ? (
                <div className="px-2 py-1 text-body text-text-secondary">
                  {t('extensions.installSpecificVersion.loading', {
                    defaultValue: 'Loading versions…'
                  })}
                </div>
              )
            : error
              ? (
                  <div className="flex items-center justify-between gap-2 px-2 py-1 text-body text-text-secondary">
                    <span>
                      {t('extensions.installSpecificVersion.loadError', {
                        defaultValue: 'Could not load versions.'
                      })}
                    </span>
                    {onRetry && (
                      <button
                        type="button"
                        onClick={onRetry}
                        className="shrink-0 cursor-pointer rounded-sm px-1.5 py-0.5 text-xs font-medium text-accent underline-offset-2 hover:underline focus-visible:outline-1 focus-visible:outline-accent"
                      >
                        {t('extensions.installSpecificVersion.retry', {
                          defaultValue: 'Try again'
                        })}
                      </button>
                    )}
                  </div>
                )
              : filteredVersions.length === 0
                ? (
                    <div className="px-2 py-1 text-body text-text-secondary">
                      {t('extensions.installSpecificVersion.empty', {
                        defaultValue: 'No version found'
                      })}
                    </div>
                  )
                : filteredVersions.map((listing, index) => {
                    const isCurrent = Boolean(currentVersion && listing.version === currentVersion)
                    const isActive = index === activeIndex
                    const relativeDate = formatReleasedAtRelative(listing.releasedAt, i18n.language)

                    return (
                      <button
                        key={listing.version}
                        ref={(el) => {
                          optionElementsRef.current[index] = el
                        }}
                        id={`${listboxId}-option-${index}`}
                        type="button"
                        role="option"
                        tabIndex={-1}
                        aria-selected={isActive}
                        aria-current={isCurrent ? 'true' : undefined}
                        onMouseDown={(event) => event.preventDefault()}
                        onMouseEnter={() => setActiveIndex(index)}
                        onClick={() => handleSelect(listing)}
                        className={cn(
                          'flex h-[22px] w-full cursor-pointer items-center gap-1.5 rounded-sm px-2 text-left text-body leading-[22px] whitespace-nowrap transition-colors outline-none select-none',
                          isActive
                            ? 'bg-(--selection-background) text-(--selection-foreground)'
                            : isCurrent
                              ? 'font-medium text-text-prominent'
                              : 'text-(--color-workbench-foreground)',
                          isCurrent && 'font-medium'
                        )}
                      >
                        <span className="truncate">{listing.version}</span>
                        {relativeDate && (
                          <span
                            className={cn(
                              'shrink-0 text-xs',
                              isActive
                                ? 'text-(--selection-foreground)/75'
                                : isCurrent
                                  ? 'text-text-prominent/80'
                                  : 'text-text-secondary'
                            )}
                          >
                            {relativeDate}
                          </span>
                        )}
                        {isCurrent && (
                          <span
                            className={cn(
                              'shrink-0 text-xs',
                              isActive
                                ? 'text-(--selection-foreground)/90'
                                : 'text-text-prominent'
                            )}
                          >
                            {currentTag}
                          </span>
                        )}
                      </button>
                    )
                  })}
        </div>
      </Popover.Content>
    </Popover.Root>
  )
}
