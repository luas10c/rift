import { useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { ReactComponent as CheckIcon } from '#/assets/check.svg'
import { ReactComponent as ChevronDownIcon } from '#/assets/chevron-down.svg'
import { ReactComponent as CloseIcon } from '#/assets/x.svg'
import { Button } from '#/components/Button'
import { FilterChip } from '#/components/FilterChip'
import { Input, type InputProps } from '#/components/Input'
import { Popover } from '#/components/Popover'
import { Scrollable } from '#/components/Scrollable'
import { SearchField } from '#/components/SearchField'
import { SELECT_TRIGGER_CLASS } from '#/components/SelectField'
import { cn } from '#/utils/cn'

export type BitmaskFlag = {
  label: string
  value: number
  description?: string
  disabled?: boolean
  /** Optional chip/dot color (e.g. WoW class colors for AllowableClass). */
  color?: string
}

export type BitmaskFieldProps = Omit<
  InputProps,
  | 'type'
  | 'inputMode'
  | 'value'
  | 'defaultValue'
  | 'onChange'
  | 'startSlot'
  | 'endSlot'
> & {
  flags: BitmaskFlag[]
  value?: number
  defaultValue?: number
  onValueChange?: (value: number) => void
  onChange?: React.ChangeEventHandler<HTMLInputElement>
  inputFormat?: 'hex' | 'decimal'
  format?: 'hex' | 'decimal'
  /** @deprecated Kept for compatibility; shown as the dialog title. */
  dialogTitle?: React.ReactNode
  /** @deprecated Kept for compatibility; shown as the dialog description when provided. */
  dialogDescription?: React.ReactNode
  contentClassName?: string
}

function toUint32(value: number) {
  return value >>> 0
}

function formatHex(value: number) {
  return `0x${toUint32(value).toString(16).toUpperCase().padStart(8, '0')}`
}

function formatCompactHex(value: number) {
  return `0x${toUint32(value).toString(16).toUpperCase()}`
}

function bitIndexOf(value: number): number | null {
  const u = toUint32(value)
  if (u === 0 || (u & (u - 1)) !== 0) return null
  return Math.round(Math.log2(u))
}

function getFlagKey(flag: BitmaskFlag) {
  return `${flag.label}-${flag.value}`
}

type IndexedBitmaskFlag = {
  flag: BitmaskFlag
  key: string
  uintValue: number
  bitIndex: number | null
  decimalText: string
  hexText: string
  compactHex: string
  labelLower: string
  descriptionLower?: string
}

/**
 * Checks whether a flag's bits are set in `value`.
 * Works with signed values such as `-1` (`0xFFFFFFFF`, "All Classes / All Races")
 * and masks that contain unknown/reserved bits.
 */
function isFlagSelected(flagValue: number, value: number): boolean {
  const mask = toUint32(flagValue)
  if (mask === 0) return false
  const target = toUint32(value)
  return ((target & mask) >>> 0) === mask
}

function combineMask(flags: IndexedBitmaskFlag[]): number {
  return flags.reduce((acc, item) => (acc | item.uintValue) >>> 0, 0)
}

/**
 * Parses free-typed input: decimal, `0x`-prefixed hex, or bare hex letters in
 * hex mode. Returns `null` for incomplete/invalid text (e.g. `-`, `0x`, ``).
 */
function parseBitmaskText(text: string, format: 'hex' | 'decimal'): number | null {
  const trimmed = text.trim()
  if (!trimmed || trimmed === '-') return null

  const negative = trimmed.startsWith('-')
  const body = negative ? trimmed.slice(1) : trimmed
  if (!body || body === '0x' || body === '0X') return null

  let magnitude: number
  if (/^0x[0-9a-fA-F]+$/i.test(body)) {
    magnitude = Number.parseInt(body.slice(2), 16)
  } else if (/^\d+$/.test(body)) {
    magnitude = Number(body)
  } else if (format === 'hex' && /^[0-9a-fA-F]+$/.test(body)) {
    magnitude = Number.parseInt(body, 16)
  } else {
    return null
  }

  if (!Number.isFinite(magnitude)) return null
  const uint = negative ? (-magnitude) >>> 0 : magnitude >>> 0
  return uint === 0xffffffff ? -1 : uint
}

export function BitmaskField(
  {
    'aria-label': ariaLabel,
    'aria-invalid': ariaInvalid,
    id,
    flags,
    value,
    defaultValue = 0,
    onValueChange,
    onChange,
    onBlur,
    onClick,
    onDoubleClick,
    onKeyDown,
    inputFormat,
    format = 'hex',
    dialogTitle,
    dialogDescription,
    contentClassName,
    className,
    rootClassName,
    inputClassName,
    disabled,
    readOnly,
    placeholder,
    size,
    style,
    ref
  }: BitmaskFieldProps
) {
  const { t } = useTranslation()
  const [uncontrolledValue, setUncontrolledValue] = useState(() => defaultValue)
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [filterMode, setFilterMode] = useState<'all' | 'selected'>('all')
  const [draft, setDraft] = useState<string | null>(null)

  const panelRef = useRef<HTMLDivElement | null>(null)
  const searchInputRef = useRef<HTMLInputElement | null>(null)

  const rawValue = Number.isFinite(value ?? uncontrolledValue) ? (value ?? uncontrolledValue) : 0
  // A stored `-1` (0xFFFFFFFF) reads as "all bits set", but UI actions never
  // produce `-1`: marking every flag emits the plain sum of the known bits.
  const isMinusOne = rawValue === -1
  const uintValue = toUint32(rawValue)
  const resolvedFormat = inputFormat ?? format

  const indexedFlags = useMemo<IndexedBitmaskFlag[]>(
    () =>
      flags.map((flag) => ({
        flag,
        key: getFlagKey(flag),
        uintValue: toUint32(flag.value),
        bitIndex: bitIndexOf(flag.value),
        decimalText: String(flag.value),
        hexText: formatHex(flag.value),
        compactHex: formatCompactHex(flag.value),
        labelLower: flag.label.toLowerCase(),
        descriptionLower: flag.description?.toLowerCase()
      })),
    [flags]
  )

  const knownMask = useMemo(() => combineMask(indexedFlags), [indexedFlags])
  const enabledFlags = useMemo(
    () => indexedFlags.filter((item) => !item.flag.disabled),
    [indexedFlags]
  )

  const { selectedItems, selectedKeys } = useMemo(() => {
    const items: IndexedBitmaskFlag[] = []
    const keys = new Set<string>()
    for (const item of indexedFlags) {
      if (isFlagSelected(item.flag.value, rawValue)) {
        keys.add(item.key)
        items.push(item)
      }
    }
    return { selectedItems: items, selectedKeys: keys }
  }, [indexedFlags, rawValue])

  const selectedCount = selectedKeys.size
  const allEnabledSelected
    = enabledFlags.length > 0 && enabledFlags.every((item) => selectedKeys.has(item.key))
  const unknownMask = isMinusOne ? 0 : (uintValue & ~knownMask) >>> 0

  function formatValue(current: number) {
    if (resolvedFormat === 'hex') return formatHex(current)
    return String(current < 0 ? current : toUint32(current))
  }

  const displayValue = draft ?? formatValue(rawValue)

  const visibleSelectedChips = selectedItems.slice(0, 3)
  const overflowChipCount = selectedCount - visibleSelectedChips.length

  const summaryTitle = selectedCount > 0
    ? selectedItems.map((item) => item.flag.label).join(', ')
    : undefined

  const isInteractive = !disabled && !readOnly
  const resolvedDialogTitle = dialogTitle ?? ariaLabel ?? t('bitmask.editTitle')

  const normalizedQuery = query.trim().toLowerCase()
  const visibleFlags = useMemo<IndexedBitmaskFlag[]>(
    () =>
      indexedFlags.filter(
        ({ key, bitIndex, decimalText, descriptionLower, hexText, compactHex, labelLower }) => {
          if (filterMode === 'selected' && !selectedKeys.has(key)) return false
          if (!normalizedQuery) return true
          return (
            labelLower.includes(normalizedQuery)
            || decimalText === normalizedQuery
            || decimalText.includes(normalizedQuery)
            || hexText.toLowerCase().includes(normalizedQuery)
            || compactHex.toLowerCase().includes(normalizedQuery)
            || (bitIndex !== null && `bit ${bitIndex}`.includes(normalizedQuery))
            || normalizedQuery === `bit ${bitIndex}`
            || Boolean(descriptionLower?.includes(normalizedQuery))
          )
        }
      ),
    [indexedFlags, filterMode, selectedKeys, normalizedQuery]
  )

  function emitValue(nextValue: number, clearDraft = true) {
    if (!isInteractive) return
    if (clearDraft) setDraft(null)
    if (value === undefined) setUncontrolledValue(nextValue)
    onValueChange?.(nextValue)
  }

  function handleCheckedChange(flag: BitmaskFlag, checked: boolean) {
    const flagMask = toUint32(flag.value)
    if (flagMask === 0) return

    if (checked) {
      emitValue((uintValue | flagMask) >>> 0)
      return
    }

    const baseMask = isMinusOne ? knownMask : uintValue
    emitValue((baseMask & ~flagMask) >>> 0)
  }

  function handleSelectAll() {
    const enabledMask = combineMask(enabledFlags)
    // Preserve unknown/reserved bits; only known flags are forced on.
    emitValue((uintValue | enabledMask) >>> 0)
  }

  function handleInvert() {
    const enabledMask = combineMask(enabledFlags)
    const baseMask = isMinusOne ? knownMask : uintValue
    emitValue((baseMask ^ enabledMask) >>> 0)
  }

  function handleClearAll() {
    emitValue(0)
  }

  function handleOpenChange(nextOpen: boolean) {
    setOpen(isInteractive ? nextOpen : false)
    if (!nextOpen) {
      setQuery('')
      setFilterMode('all')
      setDraft(null)
    }
  }

  function handleInputChange(event: React.ChangeEvent<HTMLInputElement>) {
    const text = event.currentTarget.value
    setDraft(text)
    const parsed = parseBitmaskText(text, resolvedFormat)
    if (parsed !== null) emitValue(parsed, false)
    onChange?.(event)
  }

  function handleInputBlur(event: React.FocusEvent<HTMLInputElement>) {
    setDraft(null)
    onBlur?.(event)
  }

  function handleInputKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (isInteractive && event.key === 'ArrowDown' && open) {
      event.preventDefault()
      flagRows()[0]?.focus()
    } else if (event.key === 'Enter') {
      event.preventDefault()
      setDraft(null)
      handleOpenChange(false)
    }
    if (!event.defaultPrevented) onKeyDown?.(event)
  }

  function flagRows(): HTMLButtonElement[] {
    return Array.from(
      panelRef.current?.querySelectorAll<HTMLButtonElement>('[data-bitmask-row]:not([disabled])') ?? []
    )
  }

  function handleListKeyDown(event: React.KeyboardEvent<HTMLElement>) {
    const { key } = event
    if (key !== 'ArrowDown' && key !== 'ArrowUp' && key !== 'Home' && key !== 'End') return

    const rows = flagRows()
    if (rows.length === 0) return

    event.preventDefault()
    const currentIndex = rows.indexOf(document.activeElement as HTMLButtonElement)

    if (key === 'Home') {
      rows[0].focus()
      return
    }
    if (key === 'End') {
      rows[rows.length - 1].focus()
      return
    }
    if (key === 'ArrowUp' && currentIndex <= 0) {
      searchInputRef.current?.focus()
      return
    }
    const nextIndex = key === 'ArrowDown'
      ? (currentIndex < 0 ? 0 : Math.min(currentIndex + 1, rows.length - 1))
      : Math.max(currentIndex - 1, 0)
    rows[nextIndex].focus()
  }

  function handleSearchKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      flagRows()[0]?.focus()
    }
  }

  const draftInvalid = draft !== null && draft.trim() !== '' && parseBitmaskText(draft, resolvedFormat) === null

  return (
    <Popover.Root open={open} onOpenChange={handleOpenChange} className="relative inline-block w-full">
      <Popover.Trigger asChild>
        <button
          ref={ref as React.Ref<HTMLButtonElement>}
          id={id}
          type="button"
          aria-label={t('bitmask.openEditor')}
          title={summaryTitle}
          disabled={!isInteractive}
          onClick={onClick as React.MouseEventHandler<HTMLButtonElement> | undefined}
          className={cn(
            SELECT_TRIGGER_CLASS,
            'cursor-pointer text-left',
            size === 'sm' && 'h-7 px-2.5 text-xs',
            size === 'lg' && 'h-11 px-3.5 text-base',
            size !== 'sm' && size !== 'lg' && 'h-8 px-3 text-sm',
            open && 'border-(--input-focus-border-color)',
            rootClassName,
            className
          )}
          style={{
            borderRadius: 'var(--field-border-radius, var(--input-border-radius, 0.5rem))',
            ...style
          }}
        >
          {selectedCount === 0
            ? (
                <span className={cn('min-w-0 flex-1 truncate text-left', placeholder && 'text-(--input-placeholder)')}>
                  {placeholder ?? t('bitmask.none')}
                </span>
              )
            : (
                <span className="flex min-w-0 flex-1 flex-nowrap items-center gap-1 overflow-hidden">
                  {visibleSelectedChips.map((item) => (
                    <span
                      key={item.key}
                      className="inline-flex max-w-40 min-w-0 items-center gap-1 truncate rounded-full border border-line bg-surface-elevated px-1.5 py-0.5 text-caption leading-4 font-medium whitespace-nowrap text-fg-secondary"
                      style={item.flag.color ? { color: item.flag.color, borderColor: item.flag.color } : undefined}
                    >
                      {item.flag.color && (
                        <span aria-hidden="true" className="size-1.5 shrink-0 rounded-full" style={{ backgroundColor: item.flag.color }} />
                      )}
                      <span className="truncate">{item.flag.label}</span>
                    </span>
                  ))}
                  {overflowChipCount > 0 && (
                    <span className="inline-flex shrink-0 items-center rounded-full bg-accent/15 px-1.5 py-0.5 text-caption leading-4 font-medium whitespace-nowrap text-accent tabular-nums">
                      {t('bitmask.more', { count: overflowChipCount })}
                    </span>
                  )}
                </span>
              )}
          <span aria-hidden="true" className="ml-auto flex shrink-0 items-center gap-1">
            <span className="font-mono text-caption text-fg-disabled tabular-nums">
              {formatValue(rawValue)}
            </span>
            <ChevronDownIcon className={cn('size-4 shrink-0 text-(--input-placeholder) transition-transform duration-200 group-hover:text-(--input-foreground)', open && 'rotate-180 text-(--input-foreground)')} />
          </span>
        </button>
      </Popover.Trigger>

      <Popover.Content
        side="bottom"
        align="start"
        sideOffset={4}
        matchTriggerWidth
        className={cn(
          'z-50 w-md max-w-[calc(100vw-2rem)] overflow-hidden rounded-panel border border-line bg-surface p-0 shadow-(--shadow-panel) outline-none',
          contentClassName
        )}
      >
        <div ref={panelRef} className="flex max-h-[min(75dvh,34rem)] flex-col overflow-hidden">
          <header className="flex shrink-0 items-center gap-3 border-b border-line px-4 pt-3 pb-2.5">
            <h2 className="min-w-0 flex-1 truncate text-body font-semibold text-fg">
              {resolvedDialogTitle}
            </h2>
            <button
              type="button"
              aria-label={t('bitmask.closeEditor')}
              onClick={() => handleOpenChange(false)}
              className="flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-md text-text-muted transition-colors outline-none hover:bg-surface-elevated hover:text-fg focus-visible:ring-2 focus-visible:ring-accent/40"
            >
              <CloseIcon className="size-4" />
            </button>
          </header>

          <div className="flex shrink-0 items-center gap-2 border-b border-line bg-(--input-background)/40 px-4 py-2.5">
            <label htmlFor={undefined} className="shrink-0 text-xs font-medium text-fg-secondary">
              {t('bitmask.value')}
            </label>
            <Input
              type="text"
              inputMode="text"
              autoComplete="off"
              spellCheck={false}
              aria-label={ariaLabel ?? t('bitmask.value')}
              aria-invalid={ariaInvalid ?? (draftInvalid || undefined)}
              placeholder={resolvedFormat === 'hex' ? '0x00000000' : '0'}
              value={displayValue}
              disabled={disabled}
              readOnly={readOnly}
              onChange={handleInputChange}
              onBlur={handleInputBlur}
              onDoubleClick={onDoubleClick}
              onKeyDown={handleInputKeyDown}
              className={cn('h-8 min-w-0 flex-1', inputClassName)}
              inputClassName="font-mono tabular-nums"
            />
          </div>

          {dialogDescription && (
            <p className="shrink-0 px-4 pt-3 text-xs text-text-muted">
              {dialogDescription}
            </p>
          )}

          <div className="shrink-0 space-y-2.5 border-b border-(--input-border-color) bg-(--input-background)/30 px-4 py-3">
            <div className="flex items-center gap-2">
              <SearchField
                ref={searchInputRef}
                aria-label={t('bitmask.searchFlags')}
                value={query}
                onChange={(e) => setQuery(e.currentTarget.value)}
                onClear={() => setQuery('')}
                onKeyDown={handleSearchKeyDown}
                placeholder={t('bitmask.searchPlaceholder')}
                className="min-w-0 flex-1"
              />
              <div className="flex shrink-0 items-center gap-1.5">
                <FilterChip
                  active={filterMode === 'all'}
                  onClick={() => setFilterMode('all')}
                >
                  {t('bitmask.all', { count: indexedFlags.length })}
                </FilterChip>
                <FilterChip
                  active={filterMode === 'selected'}
                  onClick={() => setFilterMode('selected')}
                >
                  {t('bitmask.selectedFilter', { count: selectedCount })}
                </FilterChip>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex shrink-0 items-center gap-1">
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  disabled={!isInteractive || allEnabledSelected}
                  onClick={handleSelectAll}
                  className="h-7 px-2 text-xs"
                >
                  {t('bitmask.selectAll')}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  disabled={!isInteractive || indexedFlags.length === 0}
                  onClick={handleInvert}
                  className="h-7 px-2 text-xs"
                >
                  {t('bitmask.invert')}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  disabled={!isInteractive || (uintValue === 0 && selectedCount === 0)}
                  onClick={handleClearAll}
                  className="h-7 px-2 text-xs"
                >
                  {t('bitmask.clear')}
                </Button>
              </div>

              {unknownMask !== 0 && (
                <span
                  className="inline-flex items-center rounded-full border border-warning/40 bg-warning/10 px-2 py-0.5 text-caption font-medium text-warning"
                  title={t('bitmask.unknownBitsTitle')}
                >
                  {t('bitmask.unknownBits', { value: formatCompactHex(unknownMask) })}
                </span>
              )}
            </div>
          </div>

          <Scrollable
            role="group"
            aria-label={t('bitmask.flagsGroup')}
            onKeyDown={handleListKeyDown}
            className="min-h-0 flex-1"
            contentClassName="px-2 py-3 overscroll-contain [scrollbar-gutter:stable]"
          >
            {visibleFlags.length > 0
              ? (
                  <div className="flex flex-col gap-1">
                    {visibleFlags.map(({ flag, bitIndex, compactHex, key }) => {
                      const checked = selectedKeys.has(key)

                      return (
                        <button
                          key={key}
                          type="button"
                          role="checkbox"
                          aria-checked={checked}
                          aria-label={flag.label}
                          data-bitmask-row=""
                          disabled={!isInteractive || flag.disabled}
                          onClick={() => handleCheckedChange(flag, !checked)}
                          title={t('bitmask.flagTitle', { label: flag.label, decimal: flag.value, hex: formatHex(flag.value) })}
                          className={cn(
                            'flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left transition-colors outline-none hover:bg-[color-mix(in_srgb,var(--color-workbench-foreground)_6%,transparent)] focus-visible:ring-2 focus-visible:ring-(--focus-ring-color)',
                            flag.disabled && 'cursor-not-allowed opacity-45 hover:bg-transparent'
                          )}
                        >
                          <span
                            aria-hidden="true"
                            className={cn(
                              'flex size-4 shrink-0 items-center justify-center rounded border transition-colors',
                              checked
                                ? 'border-(--checkbox-checked-border) bg-(--checkbox-checked-background) text-(--checkbox-checked-foreground)'
                                : 'border-(--checkbox-border) bg-(--checkbox-background) text-transparent'
                            )}
                          >
                            {checked && <CheckIcon className="size-3" />}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="flex items-start justify-between gap-2">
                              <span
                                className={cn(
                                  'min-w-0 truncate text-body leading-snug',
                                  checked
                                    ? 'font-semibold text-(--color-workbench-foreground)'
                                    : 'font-medium text-(--input-foreground)'
                                )}
                              >
                                {flag.color && (
                                  <span aria-hidden="true" className="mr-1.5 inline-block size-2 shrink-0 rounded-full align-middle" style={{ backgroundColor: flag.color }} />
                                )}
                                {flag.label}
                              </span>
                              <span className="shrink-0 font-mono text-caption text-text-muted tabular-nums">
                                {bitIndex !== null ? `bit ${bitIndex} · ${compactHex}` : compactHex}
                              </span>
                            </span>
                            {flag.description && (
                              <span className="mt-0.5 line-clamp-1 block text-[11.5px] leading-snug text-text-muted">
                                {flag.description}
                              </span>
                            )}
                          </span>
                        </button>
                      )
                    })}
                  </div>
                )
              : (
                  <div className="flex min-h-40 flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-(--input-border-color) px-4 py-10 text-center">
                    <p className="text-sm font-medium text-text-muted">
                      {filterMode === 'selected' && selectedCount === 0
                        ? t('bitmask.noSelected')
                        : t('bitmask.noFlagsFound')}
                    </p>
                    <p className="text-xs text-text-subtle">
                      {filterMode === 'selected' && selectedCount === 0
                        ? t('bitmask.noSelectedHint')
                        : t('bitmask.noFoundHint')}
                    </p>
                    {normalizedQuery && (
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => setQuery('')}
                        className="mt-2"
                      >
                        {t('bitmask.clearSearch')}
                      </Button>
                    )}
                  </div>
                )}
          </Scrollable>

          <footer className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-(--input-border-color) bg-(--input-background)/40 px-4 py-3">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-xs text-text-muted tabular-nums">
              <span className="inline-flex items-center gap-1.5">
                <span className="font-sans text-text-subtle">Decimal:</span>
                <span className="font-semibold text-(--color-workbench-foreground)">
                  {isMinusOne ? '-1' : uintValue}
                </span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="font-sans text-text-subtle">Hex:</span>
                <span className="font-semibold text-(--color-workbench-foreground)">
                  {formatHex(rawValue)}
                </span>
              </span>
            </div>

            <Button type="button" size="sm" variant="primary" onClick={() => handleOpenChange(false)}>
              {t('bitmask.done')}
            </Button>
          </footer>
        </div>
      </Popover.Content>
    </Popover.Root>
  )
}
