import { useTranslation } from 'react-i18next'

import { ReactComponent as CloseIcon } from '#/assets/x.svg'
import { cn } from '#/utils/cn'

export type OpenDocumentTab = {
  id: string
  label: string
  /** Accent color for the leading dot (e.g. WoW quality color). */
  color?: string
  /** Unsaved changes: dot + screen-reader text (never color-only). */
  dirty?: boolean
}

export type OpenDocumentTabsProps = {
  tabs: ReadonlyArray<OpenDocumentTab>
  activeId: string | null
  onSelect: (id: string) => void
  onClose: (id: string) => void
  ariaLabel: string
  closeLabel?: (tab: OpenDocumentTab) => string
  /** Extra classes merged into the tablist root (e.g. to fit inside a toolbar). */
  className?: string
}

export function OpenDocumentTabs({ tabs, activeId, onSelect, onClose, ariaLabel, closeLabel, className }: OpenDocumentTabsProps) {
  const { t } = useTranslation()

  if (tabs.length === 0) return null

  const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft' && event.key !== 'Home' && event.key !== 'End') return
    const tabButtons = Array.from(
      event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]')
    )
    if (tabButtons.length === 0) return
    const currentIndex = tabButtons.indexOf(document.activeElement as HTMLButtonElement)
    event.preventDefault()
    if (event.key === 'Home') {
      tabButtons[0]?.focus()
    } else if (event.key === 'End') {
      tabButtons[tabButtons.length - 1]?.focus()
    } else {
      const nextIndex = (currentIndex + (event.key === 'ArrowRight' ? 1 : -1) + tabButtons.length) % tabButtons.length
      ;(tabButtons[nextIndex] ?? tabButtons[0])?.focus()
    }
  }

  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      onKeyDown={handleKeyDown}
      className={cn('flex shrink-0 items-end gap-0.5 overflow-x-auto border-b border-line bg-surface px-2 pt-1.5', className)}
    >
      {tabs.map((tab) => {
        const active = tab.id === activeId
        return (
          <div
            key={tab.id}
            className={cn(
              'group flex h-8 shrink-0 items-center rounded-t-md border border-b-0 transition-colors outline-none',
              active
                ? 'border-line bg-(--color-workbench-background) text-fg'
                : 'border-transparent text-fg-secondary focus-within:border-line hover:bg-surface-elevated hover:text-fg'
            )}
          >
            <button
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => onSelect(tab.id)}
              className="flex h-full min-w-0 cursor-pointer items-center gap-1.5 pr-1 pl-2.5 outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
            >
              {tab.color && (
                <span aria-hidden="true" className="size-2 shrink-0 rounded-full" style={{ backgroundColor: tab.color }} />
              )}
              <span className="max-w-44 truncate text-label">{tab.label}</span>
              {tab.dirty && (
                <>
                  <span aria-hidden="true" className="size-1.5 shrink-0 rounded-full bg-changed" />
                  <span className="sr-only">
                    (
                    {t('form.changed')}
                    )
                  </span>
                </>
              )}
            </button>
            <button
              type="button"
              aria-label={closeLabel ? closeLabel(tab) : tab.label}
              title={closeLabel ? closeLabel(tab) : undefined}
              onClick={() => onClose(tab.id)}
              className={cn(
                'mr-1 flex size-5 shrink-0 cursor-pointer items-center justify-center rounded transition-colors outline-none hover:bg-surface-elevated hover:text-error focus-visible:ring-2 focus-visible:ring-accent/40',
                active ? 'text-fg-secondary opacity-100' : 'text-fg-disabled opacity-0 group-hover:opacity-100 focus-visible:opacity-100'
              )}
            >
              <CloseIcon className="size-3" aria-hidden="true" />
            </button>
          </div>
        )
      })}
    </div>
  )
}
