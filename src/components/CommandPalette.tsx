import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { ReactComponent as SearchIcon } from '#/assets/magnifying-glass.svg'
import { cn } from '#/utils/cn'

export type CommandPaletteCommand = {
  id: string
  label: string
  group?: string
  /** Formatted shortcut hint (see `formatShortcut`). */
  shortcut?: string
  keywords?: string
  disabled?: boolean
  onSelect: () => void | Promise<void>
}

export type CommandPaletteProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  commands: ReadonlyArray<CommandPaletteCommand>
  placeholder?: string
}

export function CommandPalette({ open, onOpenChange, commands, placeholder }: CommandPaletteProps) {
  const { t } = useTranslation()
  const [query, setQuery] = useState('')
  const [activeIndex, setActiveIndex] = useState(0)
  const inputRef = useRef<HTMLInputElement | null>(null)
  const restoreFocusRef = useRef<Element | null>(null)
  const listId = useId()

  useEffect(() => {
    if (!open) return
    restoreFocusRef.current = document.activeElement
    // eslint-disable-next-line @eslint-react/set-state-in-effect -- palette resets its transient query/active state on each open
    setQuery('')
    // eslint-disable-next-line @eslint-react/set-state-in-effect -- palette resets its transient query/active state on each open
    setActiveIndex(0)
    // Focus after mount so the dialog is interactive immediately.
    const frame = window.requestAnimationFrame(() => {
      inputRef.current?.focus()
      inputRef.current?.select()
    })
    return () => {
      window.cancelAnimationFrame(frame)
      const restore = restoreFocusRef.current as HTMLElement | null
      if (restore && typeof restore.focus === 'function' && restore.isConnected) {
        restore.focus()
      }
    }
  }, [open])

  const filtered = useMemo(() => {
    const normalized = query.trim().toLowerCase()
    const enabled = commands.filter((command) => !command.disabled)
    if (!normalized) return enabled
    return enabled.filter((command) =>
      `${command.label} ${command.group ?? ''} ${command.keywords ?? ''}`.toLowerCase().includes(normalized))
  }, [commands, query])

  if (!open) return null

  const safeActiveIndex = filtered.length === 0 ? 0 : Math.min(activeIndex, filtered.length - 1)
  const activeCommand = filtered[safeActiveIndex]

  const close = () => onOpenChange(false)

  const selectCommand = (command: CommandPaletteCommand) => {
    close()
    void command.onSelect()
  }

  const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      if (filtered.length > 0) setActiveIndex((current) => (current + 1) % filtered.length)
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      if (filtered.length > 0) {
        setActiveIndex((current) => (current - 1 + filtered.length) % filtered.length)
      }
    } else if (event.key === 'Enter') {
      event.preventDefault()
      if (activeCommand) selectCommand(activeCommand)
    } else if (event.key === 'Escape') {
      event.preventDefault()
      close()
    }
  }

  const resolvedPlaceholder = placeholder ?? t('commandPalette.placeholder')

  return (
    <div
      className="palette-overlay"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) close()
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={resolvedPlaceholder}
        className="mx-auto mt-[12vh] flex max-h-[70vh] w-[min(560px,92vw)] palette-panel flex-col overflow-hidden rounded-panel border border-line bg-surface shadow-(--shadow-panel) outline-none"
      >
        <div className="flex shrink-0 items-center gap-2 border-b border-line px-3">
          <SearchIcon className="size-4 shrink-0 text-fg-disabled" aria-hidden="true" />
          <input
            ref={inputRef}
            role="combobox"
            aria-expanded="true"
            aria-controls={listId}
            aria-activedescendant={activeCommand ? `command-${activeCommand.id}` : undefined}
            aria-label={resolvedPlaceholder}
            value={query}
            onChange={(event) => {
              setQuery(event.target.value)
              setActiveIndex(0)
            }}
            onKeyDown={handleKeyDown}
            placeholder={resolvedPlaceholder}
            className="h-11 min-w-0 flex-1 bg-transparent text-body text-fg outline-none placeholder:text-fg-disabled"
          />
        </div>

        <div id={listId} role="listbox" aria-label={resolvedPlaceholder} className="min-h-0 flex-1 overflow-y-auto p-1.5">
          {filtered.length === 0
            ? (
                <p className="px-3 py-6 text-center text-body text-fg-secondary">
                  {t('commandPalette.noResults')}
                </p>
              )
            : filtered.map((command, index) => {
                const showGroup = command.group !== undefined
                  && (index === 0 || filtered[index - 1]?.group !== command.group)
                const active = index === safeActiveIndex
                return (
                  <div key={command.id}>
                    {showGroup && (
                      <p className="px-2 pt-2 pb-1 text-caption font-semibold tracking-wider text-fg-disabled uppercase">
                        {command.group}
                      </p>
                    )}
                    <button
                      type="button"
                      role="option"
                      id={`command-${command.id}`}
                      aria-selected={active}
                      data-active={active || undefined}
                      onMouseEnter={() => setActiveIndex(index)}
                      onClick={() => selectCommand(command)}
                      className={cn(
                        'flex w-full cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-left text-body outline-none',
                        active ? 'bg-accent/15 text-fg' : 'text-fg-secondary'
                      )}
                    >
                      <span className="min-w-0 flex-1 truncate">{command.label}</span>
                      {command.shortcut && <span className="kbd-chip shrink-0">{command.shortcut}</span>}
                    </button>
                  </div>
                )
              })}
        </div>
      </div>
    </div>
  )
}
