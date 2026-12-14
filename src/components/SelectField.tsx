import { useLayoutEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { ReactComponent as ChevronDownIcon } from '#/assets/chevron-down.svg'
import { ReactComponent as CheckIcon } from '#/assets/check.svg'
import { Popover } from '#/components/Popover'
import { Scrollable } from '#/components/Scrollable'
import { TextField } from '#/components/TextField'
import { cn } from '#/utils/cn'

export type SelectFieldOption = {
  value: string
  label: string
  disabled?: boolean
  /** Discreet mono id shown next to the label; derived from `label` when omitted. */
  idLabel?: string
}

/**
 * Engine option labels are shipped as `"1 — Two-Handed Axe"`, which truncates
 * badly in a closed trigger. Splits the leading short id (digits/letters)
 * from the human-readable text so the trigger can show the text prominently
 * and the id discreetly.
 */
export function splitSelectOptionLabel(label: string): { id: string | null, text: string } {
  const match = label.match(/^([0-9A-Za-z]{1,8})\s+(?:—|-)\s+(.+)$/)
  if (!match) return { id: null, text: label }
  return { id: match[1], text: match[2] }
}

export function selectOptionDisplay(option: SelectFieldOption): { id: string | null, text: string } {
  if (option.idLabel !== undefined) return { id: option.idLabel || null, text: option.label }
  return splitSelectOptionLabel(option.label)
}

export type SelectFieldProps = Omit<React.ComponentProps<'button'>, 'size' | 'onChange'> & {
  value?: string
  defaultValue?: string
  options?: SelectFieldOption[]
  searchable?: boolean
  placeholder?: string
  onValueChange?: (value: string) => void
  onChange?: (event: { target: { value: string } }) => void
  className?: string
  rootClassName?: string
  contentClassName?: string
  size?: 'sm' | 'md' | 'lg'
  matchTriggerWidth?: boolean
  side?: 'top' | 'bottom' | 'left' | 'right'
}

const selectSizes = {
  sm: 'h-8 px-2.5 text-xs',
  md: 'h-10 px-3 text-sm',
  lg: 'h-11 px-3.5 text-base'
} as const

/** Shared trigger styling for popover-backed fields (SelectField, BitmaskField). */
export const SELECT_TRIGGER_CLASS = 'group relative inline-flex w-full min-w-0 items-center justify-between overflow-hidden rounded-field border border-(--input-border-color) bg-(--input-background) text-(--input-foreground) shadow-xs transition-colors outline-none focus:border-(--input-focus-border-color) disabled:cursor-not-allowed disabled:opacity-60'

const optionSizes = {
  sm: 'px-2 py-1.5 text-xs',
  md: 'px-2.5 py-2 text-sm',
  lg: 'px-3 py-2.5 text-base'
} as const

export function SelectField({
  className,
  rootClassName,
  contentClassName,
  options = [],
  searchable = false,
  placeholder,
  value,
  defaultValue,
  onChange,
  onValueChange,
  children,
  size = 'md',
  disabled = false,
  matchTriggerWidth = false,
  side = 'bottom',
  style,
  ref,
  ...rest
}: SelectFieldProps) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const [highlightedIndex, setHighlightedIndex] = useState(-1)
  const [searchQuery, setSearchQuery] = useState('')
  const triggerRef = useRef<HTMLButtonElement | null>(null)
  const optionsRef = useRef<Array<HTMLButtonElement | null>>([])
  const mouseLockUntilRef = useRef(0)
  const isControlled = value !== undefined

  const [uncontrolledValue, setUncontrolledValue] = useState(() => {
    if (defaultValue !== undefined) return defaultValue
    return placeholder ? '' : (options.find((o) => !o.disabled)?.value ?? '')
  })

  const currentValue = isControlled ? (value ?? '') : uncontrolledValue
  const selectedOption = options.find((o) => o.value === currentValue)

  const q = searchQuery.trim().toLowerCase()
  const filteredOptions = q
    ? options.filter(
        (o) => o.label.toLowerCase().includes(q) || o.value.toLowerCase().includes(q)
      )
    : options

  const scrollToOption = (index: number) => {
    const el = optionsRef.current[index]
    if (el) {
      mouseLockUntilRef.current = performance.now() + 150
      el.scrollIntoView({ block: 'nearest' })
    }
  }

  const moveHighlight = (dir: 'up' | 'down') => {
    const enabled = filteredOptions
      .map((opt, idx) => (opt.disabled ? -1 : idx))
      .filter((idx) => idx !== -1)
    if (enabled.length === 0) return

    const currentIdx = highlightedIndex === -1
      ? (() => {
          const found = filteredOptions.findIndex((o) => o.value === currentValue && !o.disabled)
          return found >= 0 ? found : enabled[0]
        })()
      : highlightedIndex

    const pos = enabled.indexOf(currentIdx)
    const nextIdx = dir === 'down'
      ? enabled[pos + 1 >= enabled.length ? 0 : pos + 1]
      : enabled[pos <= 0 ? enabled.length - 1 : pos - 1]
    setHighlightedIndex(nextIdx)
    scrollToOption(nextIdx)
  }

  const handleOpenChange = (nextOpen: boolean) => {
    if (disabled) return
    setOpen(nextOpen)
    if (!nextOpen) {
      setHighlightedIndex(-1)
      setSearchQuery('')
    }
  }

  const handleSelect = (nextValue: string) => {
    if (!isControlled) setUncontrolledValue(nextValue)
    handleOpenChange(false)
    onValueChange?.(nextValue)
    onChange?.({ target: { value: nextValue } })
    triggerRef.current?.focus()
  }

  const handleKeyDown = (event: React.KeyboardEvent) => {
    if (disabled) return
    const enabled = filteredOptions
      .map((opt, idx) => (opt.disabled ? -1 : idx))
      .filter((idx) => idx !== -1)
    if (enabled.length === 0) return

    const findInitial = () => {
      const found = filteredOptions.findIndex((o) => o.value === currentValue && !o.disabled)
      return found >= 0 ? found : enabled[0]
    }

    if (!open) {
      if (
        event.key === 'ArrowDown'
        || event.key === 'ArrowUp'
        || event.key === ' '
        || event.key === 'Enter'
      ) {
        event.preventDefault()
        setHighlightedIndex(findInitial())
        setOpen(true)
      }
      return
    }

    if (event.key === 'ArrowDown') {
      event.preventDefault()
      moveHighlight('down')
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      moveHighlight('up')
    } else if (event.key === 'Home') {
      event.preventDefault()
      setHighlightedIndex(enabled[0])
      scrollToOption(enabled[0])
    } else if (event.key === 'End') {
      event.preventDefault()
      const last = enabled[enabled.length - 1]
      setHighlightedIndex(last)
      scrollToOption(last)
    } else if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      const idx = highlightedIndex === -1 ? findInitial() : highlightedIndex
      if (idx >= 0 && filteredOptions[idx] && !filteredOptions[idx].disabled) {
        handleSelect(filteredOptions[idx].value)
      }
    } else if (event.key === 'Tab') {
      handleOpenChange(false)
    }
  }

  useLayoutEffect(() => {
    if (!open) {
      optionsRef.current = []
    }
  }, [open])

  const assignTriggerRef = (node: HTMLButtonElement | null) => {
    triggerRef.current = node
    if (typeof ref === 'function') ref(node)
    else if (ref) ref.current = node
  }

  const selectedDisplay = selectedOption ? selectOptionDisplay(selectedOption) : null

  return (
    <Popover.Root open={open} onOpenChange={handleOpenChange} className={cn('relative inline-block w-full', rootClassName)}>
      <Popover.Trigger asChild>
        <button
          ref={assignTriggerRef}
          type="button"
          data-select-field-trigger
          disabled={disabled}
          aria-haspopup="listbox"
          aria-expanded={open}
          onKeyDown={handleKeyDown}
          className={cn(
            SELECT_TRIGGER_CLASS,
            open && 'border-(--input-focus-border-color)',
            selectSizes[size],
            className
          )}
          style={{
            borderRadius: 'var(--field-border-radius, var(--input-border-radius, 0.5rem))',
            ...style
          }}
          {...rest}
        >
          {selectedOption && selectedDisplay
            ? (
                <span className="flex min-w-0 items-baseline gap-1.5 text-left">
                  <span className="truncate">
                    {selectedDisplay.text}
                  </span>
                  {selectedDisplay.id && (
                    <span className="shrink-0 font-mono text-caption text-fg-disabled tabular-nums">
                      {selectedDisplay.id}
                    </span>
                  )}
                </span>
              )
            : (
                <span className="truncate text-left text-(--input-placeholder)">
                  {placeholder ?? t('form.selectOption')}
                </span>
              )}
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
        side={side}
        matchTriggerWidth={matchTriggerWidth}
        sideOffset={4}
        maxHeightCap={320}
        data-select-field-menu
        onKeyDown={handleKeyDown}
        aria-label={placeholder ?? t('form.options')}
        className={cn(
          'z-50 flex flex-col overflow-hidden rounded-field border border-(--input-border-color) bg-(--input-background) text-(--input-foreground) shadow-md outline-none',
          contentClassName
        )}
        style={{
          width: 'max-content',
          minWidth: '17.5rem',
          borderRadius: 'var(--field-border-radius, var(--input-border-radius, 0.5rem))'
        }}
      >
        {searchable && (
          <div className="relative z-10 shrink-0 border-b border-[color-mix(in_srgb,var(--input-border-color)_55%,transparent)] bg-(--input-background) p-1.5 pb-2">
            <TextField
              size="sm"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value)
                setHighlightedIndex(-1)
              }}
              placeholder={t('form.searchOptions')}
              aria-label={placeholder ?? 'Filter options'}
              ref={(node) => node?.focus()}
              className="h-9 w-full bg-(--workbench-background)"
            />
          </div>
        )}

        {placeholder && !currentValue && (
          <div className="shrink-0 px-2.5 py-1.5 text-xs text-(--input-placeholder)">
            {placeholder}
          </div>
        )}

        <Scrollable
          role="listbox"
          aria-label={placeholder ?? t('form.options')}
          aria-activedescendant={highlightedIndex >= 0 ? `option-${highlightedIndex}` : undefined}
          className="min-h-0 flex-1 outline-none"
          contentClassName="p-1 pr-3"
        >
          {filteredOptions.length > 0
            ? filteredOptions.map((opt, idx) => {
                const selected = opt.value === currentValue
                const highlighted = idx === highlightedIndex
                return (
                  <button
                    key={opt.value}
                    id={`option-${idx}`}
                    type="button"
                    role="option"
                    disabled={opt.disabled}
                    aria-selected={selected}
                    data-highlighted={highlighted}
                    ref={(node) => {
                      optionsRef.current[idx] = node
                    }}
                    onMouseEnter={() => {
                      if (performance.now() < mouseLockUntilRef.current || opt.disabled) return
                      setHighlightedIndex(idx)
                    }}
                    onClick={() => !opt.disabled && handleSelect(opt.value)}
                    style={{
                      borderRadius: 'calc(var(--field-border-radius, 0.5rem) - 3px)'
                    }}
                    className={cn(
                      'group relative flex w-full cursor-pointer items-center justify-between gap-2 rounded-field-inner text-left whitespace-nowrap outline-none select-none',
                      optionSizes[size],
                      opt.disabled && 'cursor-not-allowed opacity-40',
                      highlighted
                        ? 'bg-[color-mix(in_srgb,var(--color-accent)_14%,transparent)] font-medium text-(--color-workbench-foreground)'
                        : 'text-(--input-foreground)',
                      selected && 'font-medium'
                    )}
                  >
                    <span className="flex min-w-0 flex-1 items-baseline gap-1.5 whitespace-nowrap">
                      <span className="truncate">{selectOptionDisplay(opt).text}</span>
                      {selectOptionDisplay(opt).id && (
                        <span className="shrink-0 font-mono text-caption text-fg-disabled tabular-nums">
                          {selectOptionDisplay(opt).id}
                        </span>
                      )}
                    </span>
                    <CheckIcon
                      className={cn(
                        'size-4 shrink-0 transition-opacity',
                        selected ? 'text-accent opacity-100' : 'opacity-0'
                      )}
                    />
                  </button>
                )
              })
            : searchable
              ? <div className="px-3 py-2.5 text-xs text-(--input-placeholder)">{t('form.noResults')}</div>
              : children}
        </Scrollable>
      </Popover.Content>
    </Popover.Root>
  )
}
