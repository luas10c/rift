import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { ReactComponent as ChevronDownIcon } from '#/assets/chevron-down.svg'
import { ReactComponent as ChevronLeftIcon } from '#/assets/chevron-left.svg'
import { ReactComponent as ChevronUpIcon } from '#/assets/chevron-up.svg'
import { ReactComponent as FilterIcon } from '#/assets/funnel.svg'
import { ReactComponent as GridIcon } from '#/assets/grid.svg'
import { ReactComponent as ListIcon } from '#/assets/list.svg'
import { ReactComponent as SearchIcon } from '#/assets/magnifying-glass.svg'
import { ReactComponent as CloseIcon } from '#/assets/x.svg'
import { Input } from '#/components/Input'
import { Popover } from '#/components/Popover'
import { Scrollable } from '#/components/Scrollable'
import { Spinner } from '#/components/Spinner'
import { cn } from '#/utils/cn'

export type EntitySearchPanelChip = {
  id: string
  label: string
  onRemove: () => void
}

export type EntitySearchPanelProps = {
  query: string
  onQueryChange: (query: string) => void
  /** Run the search immediately (Enter in the field). */
  onSubmit: () => void
  searching?: boolean
  searchInputId?: string
  searchPlaceholder?: string
  searchAriaLabel?: string
  /** Advanced filters rendered inside a popover anchored to the funnel button. */
  filtersPanel?: ReactNode
  filtersOpen: boolean
  onFiltersOpenChange: (open: boolean) => void
  filtersLabel: string
  activeFilterCount?: number
  chips?: ReadonlyArray<EntitySearchPanelChip>
  onClearFilters?: () => void
  clearFiltersLabel?: string
  /** Optional list/table view toggle rendered in the panel header. */
  viewMode?: 'list' | 'table'
  onViewModeChange?: (mode: 'list' | 'table') => void
  listViewLabel?: string
  tableViewLabel?: string
  /** Collapse (hide) the panel; the workspace shell shows an expand rail. */
  onCollapse?: () => void
  collapseLabel?: string
  /**
   * `'side'` (default) fills a vertical sidebar panel; `'top'` renders a
   * horizontal, collapsible strip above the editor instead.
   */
  layout?: 'side' | 'top'
  /** Top layout only: render the slim expand rail instead of the panel. */
  collapsed?: boolean
  onCollapsedChange?: (collapsed: boolean) => void
  expandLabel?: string
  /** Keyboard handler for list navigation (arrows/Enter) owned by the screen. */
  onListKeyDown?: (event: React.KeyboardEvent<HTMLElement>) => void
  children: ReactNode
  footer?: ReactNode
}

export function EntitySearchPanel({
  query,
  onQueryChange,
  onSubmit,
  searching = false,
  searchInputId,
  searchPlaceholder,
  searchAriaLabel,
  filtersPanel,
  filtersOpen,
  onFiltersOpenChange,
  filtersLabel,
  activeFilterCount = 0,
  chips = [],
  onClearFilters,
  clearFiltersLabel,
  viewMode,
  onViewModeChange,
  listViewLabel,
  tableViewLabel,
  onCollapse,
  collapseLabel,
  layout = 'side',
  collapsed = false,
  onCollapsedChange,
  expandLabel,
  onListKeyDown,
  children,
  footer
}: EntitySearchPanelProps) {
  const { t } = useTranslation()
  const showViewToggle = viewMode !== undefined && onViewModeChange !== undefined
  const isTop = layout === 'top'

  const headerButtonClass
    = 'flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-field border border-line bg-(--input-background) text-fg-secondary transition-colors outline-none hover:text-fg focus-visible:ring-2 focus-visible:ring-accent/40'

  const handleCollapse = () => {
    onCollapse?.()
    onCollapsedChange?.(true)
  }

  // Collapsed top strip: a slim full-width bar that expands the search again.
  if (isTop && collapsed) {
    return (
      <div className="flex shrink-0 items-center gap-1.5 border-b border-line bg-surface px-2 py-1.5">
        <button
          type="button"
          aria-expanded={false}
          aria-label={expandLabel ?? collapseLabel}
          title={expandLabel ?? collapseLabel}
          onClick={() => onCollapsedChange?.(false)}
          className="flex h-7 min-w-0 flex-1 cursor-pointer items-center gap-1.5 rounded-field px-1.5 text-left text-fg-secondary transition-colors outline-none hover:text-fg focus-visible:ring-2 focus-visible:ring-accent/40"
        >
          <SearchIcon className="size-4 shrink-0" aria-hidden="true" />
          <span className="min-w-0 flex-1 truncate text-label">
            {searchAriaLabel ?? searchPlaceholder}
          </span>
          <ChevronDownIcon className="size-4 shrink-0" aria-hidden="true" />
        </button>
      </div>
    )
  }

  return (
    <div
      data-testid="entity-search-panel"
      data-layout={layout}
      className={isTop
        ? 'flex shrink-0 flex-col border-b border-line bg-surface'
        : 'flex h-full min-h-0 flex-col bg-surface'}
      onKeyDown={onListKeyDown ? (event) => onListKeyDown(event) : undefined}
    >
      <div className="flex items-center gap-1.5 p-2 pb-0">
        <Input
          id={searchInputId}
          value={query}
          onChange={(event) => onQueryChange(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault()
              onSubmit()
            }
          }}
          placeholder={searchPlaceholder}
          aria-label={searchAriaLabel ?? searchPlaceholder}
          startSlot={searching
            ? <Spinner className="size-4 animate-spin" aria-hidden="true" />
            : <SearchIcon className="size-4" aria-hidden="true" />}
          className="min-w-0 flex-1"
        />

        {filtersPanel && (
          <Popover.Root open={filtersOpen} onOpenChange={onFiltersOpenChange}>
            <Popover.Trigger asChild>
              <button
                type="button"
                aria-label={filtersLabel}
                aria-pressed={filtersOpen}
                title={filtersLabel}
                className={cn(headerButtonClass, filtersOpen && 'border-accent/60 text-accent')}
              >
                <FilterIcon className="size-4" aria-hidden="true" />
                {activeFilterCount > 0 && (
                  <span className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-accent px-1 text-micro leading-4 font-bold text-accent-on tabular-nums">
                    {activeFilterCount}
                  </span>
                )}
              </button>
            </Popover.Trigger>
            <Popover.Content
              side="bottom"
              align="start"
              sideOffset={6}
              className="z-50 w-[min(360px,calc(100vw-2rem))] overflow-hidden rounded-panel border border-line bg-surface p-0 shadow-(--shadow-panel) outline-none"
            >
              <div className="flex items-center justify-between border-b border-line px-3 py-2">
                <span className="text-body font-semibold text-fg">{filtersLabel}</span>
                {onClearFilters && (
                  <button
                    type="button"
                    onClick={onClearFilters}
                    disabled={activeFilterCount === 0}
                    className="cursor-pointer text-xs font-medium text-fg-secondary transition-colors outline-none hover:text-fg focus-visible:ring-2 focus-visible:ring-accent/40 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    {clearFiltersLabel ?? t('filtersDrawer.clear')}
                  </button>
                )}
              </div>
              <Scrollable className="max-h-[min(60vh,34rem)]">
                <div className="flex flex-col gap-4 p-3">{filtersPanel}</div>
              </Scrollable>
            </Popover.Content>
          </Popover.Root>
        )}

        {showViewToggle && (
          <button
            type="button"
            aria-label={viewMode === 'table' ? (listViewLabel ?? '') : (tableViewLabel ?? '')}
            aria-pressed={viewMode === 'table'}
            title={viewMode === 'table' ? listViewLabel : tableViewLabel}
            onClick={() => onViewModeChange(viewMode === 'table' ? 'list' : 'table')}
            className={cn(headerButtonClass, viewMode === 'table' && 'border-accent/60 text-accent')}
          >
            {viewMode === 'table'
              ? <ListIcon className="size-4" aria-hidden="true" />
              : <GridIcon className="size-4" aria-hidden="true" />}
          </button>
        )}

        {(onCollapse || onCollapsedChange) && (
          <button
            type="button"
            aria-expanded
            aria-label={collapseLabel}
            title={collapseLabel}
            onClick={handleCollapse}
            className={headerButtonClass}
          >
            {isTop
              ? <ChevronUpIcon className="size-4" aria-hidden="true" />
              : <ChevronLeftIcon className="size-4" aria-hidden="true" />}
          </button>
        )}
      </div>

      {chips.length > 0 && (
        <div className="flex flex-wrap items-center gap-1 px-2 pt-2" aria-label={filtersLabel}>
          {chips.map((chip) => (
            <span
              key={chip.id}
              className="inline-flex max-w-full items-center gap-1 rounded-full border border-accent/40 bg-accent/10 py-0.5 pr-1 pl-2 text-caption font-medium text-accent"
            >
              <span className="max-w-36 truncate">{chip.label}</span>
              <button
                type="button"
                aria-label={`${t('filtersDrawer.clear')}: ${chip.label}`}
                onClick={chip.onRemove}
                className="flex size-3.5 cursor-pointer items-center justify-center rounded-full transition-colors outline-none hover:bg-accent/25 focus-visible:ring-2 focus-visible:ring-accent/50"
              >
                <CloseIcon className="size-2.5" aria-hidden="true" />
              </button>
            </span>
          ))}
        </div>
      )}

      {children
        ? (
            <div className={isTop
              ? 'flex max-h-[36vh] min-h-0 flex-col'
              : 'mt-1 flex min-h-0 flex-1 flex-col'}
            >
              {children}
            </div>
          )
        : null}

      {footer && <div className="shrink-0 border-t border-line px-2 py-1.5">{footer}</div>}
    </div>
  )
}
