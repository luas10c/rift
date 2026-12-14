import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { ReactComponent as GlobeIcon } from '#/assets/globe.svg'
import { ReactComponent as SearchMinusSvg } from '#/assets/search-minus.svg'
import { ReactComponent as CheckIcon } from '#/assets/check.svg'
import { ReactComponent as ChevronDownIcon } from '#/assets/chevron-down.svg'
import { ReactComponent as DeDeFlagIcon } from '#/assets/flags/de-DE.svg'
import { ReactComponent as EnGbFlagIcon } from '#/assets/flags/en-GB.svg'
import { ReactComponent as EnUsFlagIcon } from '#/assets/flags/en-US.svg'
import { ReactComponent as EsArFlagIcon } from '#/assets/flags/es-AR.svg'
import { ReactComponent as EsEsFlagIcon } from '#/assets/flags/es-ES.svg'
import { ReactComponent as EsMxFlagIcon } from '#/assets/flags/es-MX.svg'
import { ReactComponent as FrFrFlagIcon } from '#/assets/flags/fr-FR.svg'
import { ReactComponent as ItItFlagIcon } from '#/assets/flags/it-IT.svg'
import { ReactComponent as KoKrFlagIcon } from '#/assets/flags/ko-KR.svg'
import { ReactComponent as PtBrFlagIcon } from '#/assets/flags/pt-BR.svg'
import { ReactComponent as RuRuFlagIcon } from '#/assets/flags/ru-RU.svg'
import { ReactComponent as ZhCnFlagIcon } from '#/assets/flags/zh-CN.svg'
import { ReactComponent as ZhTwFlagIcon } from '#/assets/flags/zh-TW.svg'
import { Popover } from '#/components/Popover'
import { Scrollable } from '#/components/Scrollable'
import { SearchField } from '#/components/SearchField'
import { SUPPORTED_LANGUAGES, type SupportedLanguageTag } from '#/i18n'
import { cn } from '#/utils/cn'

const ROW_HEIGHT = 44
const VIEWPORT_ROWS = 6
const VIEWPORT_HEIGHT = ROW_HEIGHT * VIEWPORT_ROWS
const OVERSCAN = 2

export type LanguageOption = {
  tag: SupportedLanguageTag
  label: string
  keywords?: string
}

export type LanguagePickerProps = {
  'value': SupportedLanguageTag
  'onValueChange': (tag: SupportedLanguageTag) => void
  'options'?: LanguageOption[]
  'aria-label': string
  'className'?: string
}

function SearchOffIcon({ className }: { className?: string }) {
  return <SearchMinusSvg className={className} aria-hidden="true" />
}

const FLAG_ICONS_BY_TAG = {
  'pt-BR': PtBrFlagIcon,
  'en-US': EnUsFlagIcon,
  'en-GB': EnGbFlagIcon,
  'ru-RU': RuRuFlagIcon,
  'es-ES': EsEsFlagIcon,
  'es-MX': EsMxFlagIcon,
  'es-AR': EsArFlagIcon,
  'de-DE': DeDeFlagIcon,
  'fr-FR': FrFrFlagIcon,
  'it-IT': ItItFlagIcon,
  'ko-KR': KoKrFlagIcon,
  'zh-CN': ZhCnFlagIcon,
  'zh-TW': ZhTwFlagIcon
} as const

function FlagIcon({ tag, className }: { tag: string, className?: string }) {
  const Icon = FLAG_ICONS_BY_TAG[tag as keyof typeof FLAG_ICONS_BY_TAG]
  if (!Icon) {
    return (
      <GlobeIcon
        className={cn('shrink-0 text-(--input-placeholder)', className)}
        aria-hidden="true"
      />
    )
  }
  return (
    <Icon
      className={cn('shrink-0', className)}
      aria-hidden="true"
      data-testid="language-flag"
      data-flag-tag={tag}
    />
  )
}

function highlight(text: string, query: string): ReactNode {
  if (!query) return text
  const index = text.toLowerCase().indexOf(query)
  if (index < 0) return text
  return (
    <>
      {text.slice(0, index)}
      <mark className="bg-transparent font-semibold text-accent">
        {text.slice(index, index + query.length)}
      </mark>
      {text.slice(index + query.length)}
    </>
  )
}

export function LanguagePicker({
  value,
  onValueChange,
  options = SUPPORTED_LANGUAGES,
  'aria-label': ariaLabel,
  className
}: LanguagePickerProps) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [scrollTop, setScrollTop] = useState(0)
  const [activeIndex, setActiveIndex] = useState(0)
  const wrapRef = useRef<HTMLDivElement | null>(null)
  const listboxRef = useRef<HTMLDivElement | null>(null)
  const searchRef = useRef<HTMLInputElement | null>(null)
  const activeOptionRef = useRef<HTMLDivElement | null>(null)
  const listboxId = useId()

  const normalizedQuery = query.trim().toLowerCase()

  const filtered = normalizedQuery
    ? options.filter((option) =>
        [option.label, option.tag, option.keywords ?? '']
          .join(' ')
          .toLowerCase()
          .includes(normalizedQuery))
    : options

  const selectedIndex
    = filtered.findIndex((option) => option.tag === value)

  const currentLabel
    = options.find((option) => option.tag === value)?.label ?? value

  useEffect(() => {
    const wrapper = wrapRef.current
    if (!wrapper || !open) return undefined
    const handler = (event: Event) => {
      const target = event.target as HTMLElement | null
      if (target && typeof target.scrollTop === 'number') {
        setScrollTop(target.scrollTop)
      }
    }
    wrapper.addEventListener('scroll', handler, true)
    return () => wrapper.removeEventListener('scroll', handler, true)
  }, [open])

  const resetKey = `${open}:${normalizedQuery}:${selectedIndex}`
  const [prevResetKey, setPrevResetKey] = useState(resetKey)
  if (prevResetKey !== resetKey) {
    setPrevResetKey(resetKey)
    setActiveIndex(selectedIndex >= 0 ? selectedIndex : 0)
    setScrollTop(0)
  }

  useEffect(() => {
    const viewport = wrapRef.current?.querySelector<HTMLElement>('.os-viewport')
    if (viewport) viewport.scrollTop = 0
  }, [open, normalizedQuery, selectedIndex])

  useEffect(() => {
    if (open) searchRef.current?.focus()
  }, [open])

  useEffect(() => {
    if (
      open
      && activeOptionRef.current
      && listboxRef.current?.contains(document.activeElement)
    ) {
      activeOptionRef.current.focus()
    }
  }, [activeIndex, open])

  const startIndex = Math.max(0, Math.floor(scrollTop / ROW_HEIGHT) - OVERSCAN)
  const endIndex = Math.min(filtered.length, startIndex + Math.ceil(VIEWPORT_HEIGHT / ROW_HEIGHT) + OVERSCAN * 2)
  const visible = filtered.slice(startIndex, endIndex)

  function select(tag: SupportedLanguageTag) {
    onValueChange(tag)
    setOpen(false)
    setQuery('')
  }

  function handleKeyDown(event: React.KeyboardEvent) {
    const isSearchFocused = document.activeElement === searchRef.current
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      setActiveIndex((index) => Math.min(filtered.length - 1, index + 1))
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      setActiveIndex((index) => Math.max(0, index - 1))
    } else if (event.key === 'Home' && !isSearchFocused) {
      event.preventDefault()
      setActiveIndex(0)
    } else if (event.key === 'End' && !isSearchFocused) {
      event.preventDefault()
      setActiveIndex(filtered.length - 1)
    } else if (event.key === 'Enter' || (event.key === ' ' && !isSearchFocused)) {
      if (filtered[activeIndex]) {
        event.preventDefault()
        select(filtered[activeIndex].tag)
      }
    } else if (event.key === 'Escape') {
      setOpen(false)
    }
  }

  return (
    <Popover.Root open={open} onOpenChange={setOpen} className="block w-full">
      <Popover.Trigger asChild>
        <button
          type="button"
          aria-label={ariaLabel}
          aria-haspopup="listbox"
          aria-expanded={open}
          className={cn(
            'group relative flex h-11 w-full max-w-full min-w-48 cursor-pointer items-center justify-between gap-2 overflow-hidden rounded-field border border-(--input-border-color) bg-(--input-background) px-3.5 text-base whitespace-nowrap text-(--input-foreground) shadow-xs transition-colors outline-none',
            'focus:border-(--input-focus-border-color)',
            open && 'border-(--input-focus-border-color)',
            className
          )}
          style={{
            borderRadius: 'var(--field-border-radius, var(--input-border-radius, 0.5rem))'
          }}
        >
          <span className="flex min-w-0 items-center gap-2.5">
            <FlagIcon tag={value} className="size-5" />
            <span className="min-w-0 truncate text-left">{currentLabel}</span>
          </span>
          <ChevronDownIcon
            className={cn(
              'size-4 shrink-0 text-(--input-placeholder) transition-transform duration-200 group-hover:text-(--input-foreground)',
              open && 'rotate-180 text-(--input-foreground)'
            )}
          />
        </button>
      </Popover.Trigger>

      <Popover.Content
        align="start"
        sideOffset={4}
        matchTriggerWidth
        aria-label={ariaLabel}
        className="z-50 max-h-60 overflow-hidden rounded-field border border-(--input-border-color) bg-(--input-background) p-1 text-(--input-foreground) shadow-md outline-none"
        style={{
          width: 'auto',
          maxHeight: 'none'
        }}
      >
        <div ref={wrapRef} onKeyDown={handleKeyDown}>
          <SearchField
            ref={searchRef}
            value={query}
            onValueChange={(next) => setQuery(next)}
            onClear={() => setQuery('')}
            placeholder={t('settings.sections.language.picker.searchPlaceholder')}
            aria-label={t('settings.sections.language.picker.searchLabel')}
            rootClassName="h-9 text-[13px]"
          />
          {filtered.length === 0
            ? (
                <div className="flex flex-col items-center gap-2 px-3 py-8 text-center">
                  <span className="flex size-9 items-center justify-center rounded-full bg-card text-text-muted">
                    <SearchOffIcon className="size-5" />
                  </span>
                  <p className="text-[12.5px] font-medium text-(--color-workbench-foreground)">
                    {t('settings.sections.language.picker.empty')}
                  </p>
                </div>
              )
            : (
                <div
                  ref={listboxRef}
                  id={listboxId}
                  role="listbox"
                  aria-label={ariaLabel}
                  tabIndex={-1}
                  className="mt-1"
                >
                  <Scrollable
                    orientation="vertical"
                    className="p-0.5"
                    style={{ height: Math.min(filtered.length * ROW_HEIGHT + 4, VIEWPORT_HEIGHT) }}
                    aria-label={ariaLabel}
                  >
                    <div
                      className="relative"
                      style={{ height: filtered.length * ROW_HEIGHT }}
                    >
                      {visible.map((option, offset) => {
                        const index = startIndex + offset
                        const selected = option.tag === value
                        const active = index === activeIndex
                        return (
                          <div
                            key={`${option.tag}:${index}`}
                            ref={active ? activeOptionRef : undefined}
                            role="option"
                            aria-selected={selected}
                            aria-label={option.label}
                            tabIndex={active ? 0 : -1}
                            data-index={index}
                            onClick={() => select(option.tag)}
                            onMouseEnter={() => setActiveIndex(index)}
                            style={{
                              height: ROW_HEIGHT,
                              width: 'calc(100% - 0.75rem)',
                              transform: `translateY(${index * ROW_HEIGHT}px)`,
                              borderRadius: 'calc(var(--field-border-radius, 0.5rem) - 3px)'
                            }}
                            className={cn(
                              'absolute left-0 flex cursor-pointer items-center justify-between gap-2 text-left text-sm whitespace-nowrap transition-colors outline-none select-none',
                              'px-2.5',
                              selected
                                ? 'bg-(--selection-background) font-medium text-(--selection-foreground)'
                                : active
                                  ? 'bg-(--selection-background) text-(--selection-foreground)'
                                  : 'text-(--input-foreground) hover:bg-(--selection-background) hover:text-(--selection-foreground)'
                            )}
                          >
                            <FlagIcon tag={option.tag} className="size-5" />
                            <span className="min-w-0 flex-1">
                              <span className="block truncate leading-tight">
                                {highlight(option.label, normalizedQuery)}
                              </span>
                              <span className={cn(
                                'mt-0.5 block font-mono text-micro leading-none',
                                selected || active
                                  ? 'text-(--selection-foreground) opacity-70'
                                  : 'text-text-muted'
                              )}
                              >
                                {option.tag}
                              </span>
                            </span>
                            <CheckIcon
                              className={cn(
                                'size-4 shrink-0 transition-opacity',
                                selected
                                  ? 'text-(--input-focus-border-color) opacity-100 group-hover:text-current'
                                  : 'opacity-0'
                              )}
                            />
                          </div>
                        )
                      })}
                    </div>
                  </Scrollable>
                </div>
              )}
        </div>
      </Popover.Content>
    </Popover.Root>
  )
}
