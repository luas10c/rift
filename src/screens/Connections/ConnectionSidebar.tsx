import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '#/components/Button'
import { FilterChip } from '#/components/FilterChip'
import { ReactComponent as CloseIcon } from '#/assets/x.svg'
import { ReactComponent as CopyIcon } from '#/assets/copy.svg'
import { ReactComponent as ErrorIcon } from '#/assets/warning-circle.svg'
import { ReactComponent as ExportIcon } from '#/assets/export.svg'
import { ReactComponent as FilterIcon } from '#/assets/funnel.svg'
import { ReactComponent as ImportIcon } from '#/assets/import.svg'
import { ReactComponent as MoreHorizontalIcon } from '#/assets/more-horizontal.svg'
import { ReactComponent as PlayIcon } from '#/assets/play.svg'
import { ReactComponent as PlusIcon } from '#/assets/plus.svg'
import { ReactComponent as SearchIcon } from '#/assets/magnifying-glass.svg'
import { ReactComponent as ServerIcon } from '#/assets/server.svg'
import { ReactComponent as TrashIcon } from '#/assets/trash.svg'
import { Scrollable } from '#/components/Scrollable'
import { Dropdown } from '#/components/Dropdown'
import { TableFiltersDrawer } from '#/components/TableFiltersDrawer'
import { TextField } from '#/components/TextField'
import { engineShortLabel } from '#/engines'
import type { EngineSpec } from '#/engines/types'
import type { SavedConnection } from '#/bridge/connection'
import { cn } from '#/utils/cn'

export type ConnectionFilterTab = 'all' | 'ssh' | 'ssl' | 'direct'
export type ConnectionSortKey = 'name' | 'host' | 'engine'

export interface ConnectionSidebarProps {
  connections: SavedConnection[]
  filteredConnections: SavedConnection[]
  loading: boolean
  listError: boolean
  connecting: boolean
  activeConnectionName: string | null
  selectedConnectionName: string | null
  lastUsedConnectionName?: string | null
  engines: EngineSpec[]
  searchInput: string
  onSearchInputChange: (value: string) => void
  onSearchClear: () => void
  sortKey: ConnectionSortKey
  onSortKeyChange: (key: ConnectionSortKey) => void
  filterTab: ConnectionFilterTab
  onFilterTabChange: (tab: ConnectionFilterTab) => void
  filterCounts: Record<ConnectionFilterTab, number>
  isFiltering: boolean
  onClearFilters: () => void
  onRetry: () => void
  onImport: () => void
  onExport: () => void
  onNewConnection: () => void
  onSelectConnection: (connection: SavedConnection) => void
  onConnectSaved: (name: string) => void
  onDuplicate: (connection: SavedConnection) => void
  onRequestDelete: (name: string) => void
}

function SidebarSkeletonRow(index: number) {
  return (
    <div
      key={index}
      className="h-16 animate-pulse rounded-lg border border-primary-dark/30 bg-primary-dark/20"
    />
  )
}

export function ConnectionSidebar({
  connections,
  filteredConnections,
  loading,
  listError,
  connecting,
  activeConnectionName,
  selectedConnectionName,
  lastUsedConnectionName = null,
  engines,
  searchInput,
  onSearchInputChange,
  onSearchClear,
  sortKey,
  onSortKeyChange,
  filterTab,
  onFilterTabChange,
  filterCounts,
  isFiltering,
  onClearFilters,
  onRetry,
  onImport,
  onExport,
  onNewConnection,
  onSelectConnection,
  onConnectSaved,
  onDuplicate,
  onRequestDelete
}: ConnectionSidebarProps) {
  const { t } = useTranslation()
  const [filtersOpen, setFiltersOpen] = useState(false)

  const filterTabs: Array<{ key: ConnectionFilterTab, label: string }> = [
    { key: 'all', label: t('connections.filters.all') },
    { key: 'ssh', label: t('connections.filters.ssh') },
    { key: 'ssl', label: t('connections.filters.ssl') },
    { key: 'direct', label: t('connections.filters.direct') }
  ]

  const sortOptions: Array<{ key: ConnectionSortKey, label: string }> = [
    { key: 'name', label: t('connections.sort.name') },
    { key: 'host', label: t('connections.sort.host') },
    { key: 'engine', label: t('connections.sort.engine') }
  ]

  const activeFilterCount = (filterTab !== 'all' ? 1 : 0) + (sortKey !== 'name' ? 1 : 0)

  const handleClearDrawerFilters = () => {
    onFilterTabChange('all')
    onSortKeyChange('name')
  }

  return (
    <aside className="flex w-72 shrink-0 flex-col border-r border-primary-dark/30 bg-primary-dark/10 sm:w-80">
      <div className="flex flex-col gap-2.5 border-b border-primary-dark/30 px-3 pt-4 pb-3">
        <div className="flex items-center justify-between gap-1.5 px-1">
          <div className="flex items-center gap-2">
            <h1 className="text-caption font-semibold tracking-wider text-text-muted uppercase">
              {t('connections.title')}
            </h1>
            <span
              data-testid="connection-count-badge"
              className="rounded-full bg-primary-dark/40 px-2 py-0.5 text-caption font-semibold text-text-muted tabular-nums"
            >
              {connections.length}
            </span>
          </div>

          <Dropdown.Root>
            <Dropdown.Trigger asChild>
              <button
                type="button"
                data-testid="connection-actions-button"
                title={t('connections.moreActions')}
                aria-label={t('connections.moreActions')}
                className="flex size-7 items-center justify-center rounded-md text-text-muted transition-colors hover:bg-primary-dark/40 hover:text-(--color-workbench-foreground) focus-visible:ring-2 focus-visible:ring-(--focus-ring-color) focus-visible:outline-none"
              >
                <MoreHorizontalIcon className="size-4" aria-hidden="true" />
              </button>
            </Dropdown.Trigger>
            <Dropdown.Portal>
              <Dropdown.Overlay />
              <Dropdown.Content align="end">
                <Dropdown.Item onSelect={() => onImport()}>
                  <ImportIcon className="size-4 shrink-0" aria-hidden="true" />
                  {t('connections.importAction')}
                </Dropdown.Item>
                <Dropdown.Separator />
                <Dropdown.Item onSelect={() => onExport()}>
                  <ExportIcon className="size-4 shrink-0" aria-hidden="true" />
                  {t('connections.exportAction')}
                </Dropdown.Item>
              </Dropdown.Content>
            </Dropdown.Portal>
          </Dropdown.Root>
        </div>

        <Button
          variant="primary"
          onClick={onNewConnection}
          className="h-9 w-full gap-2 text-body font-medium"
        >
          <PlusIcon className="size-4" />
          {t('connections.newConnection')}
        </Button>

        <div className="flex items-center gap-2">
          <div className="min-w-0 flex-1">
            <TextField
              placeholder={t('connections.searchPlaceholder')}
              aria-label={t('connections.searchLabel')}
              value={searchInput}
              onChange={(event) => onSearchInputChange(event.target.value)}
              size="sm"
              rootClassName="w-full"
              className="w-full"
              startSlot={<SearchIcon className="size-3.5 text-(--input-placeholder)" />}
              endSlot={
                searchInput
                  ? (
                      // accessible name provided by aria-label
                      <button
                        type="button"
                        aria-label={t('common.cancel')}
                        onClick={onSearchClear}
                        className="mr-1.5 flex size-5 items-center justify-center rounded text-text-muted transition-colors hover:text-(--color-workbench-foreground)"
                      >
                        <CloseIcon className="size-3" />
                      </button>
                    )
                  : undefined
              }
            />
          </div>

          <button
            type="button"
            data-testid="connection-filters-button"
            title={t('connections.filtersButton')}
            aria-label={t('connections.filtersButton')}
            aria-haspopup="dialog"
            aria-expanded={filtersOpen}
            onClick={() => setFiltersOpen(true)}
            className={cn(
              'relative flex size-8 shrink-0 items-center justify-center rounded-md border transition-colors focus-visible:ring-2 focus-visible:ring-(--focus-ring-color) focus-visible:outline-none',
              filtersOpen || activeFilterCount > 0
                ? 'border-accent/50 bg-accent/10 text-accent'
                : 'border-(--input-border-color) bg-(--input-background) text-text-muted hover:bg-(--button-ghost-hover-background) hover:text-(--color-workbench-foreground)'
            )}
          >
            <FilterIcon className="size-4" aria-hidden="true" />
            {activeFilterCount > 0 && (
              <span
                data-testid="connection-active-filters-count"
                aria-hidden="true"
                className="absolute -top-1.5 -right-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-accent px-1 text-micro font-semibold text-(--color-workbench-background) tabular-nums"
              >
                {activeFilterCount}
              </span>
            )}
          </button>
        </div>

        {isFiltering && !loading && !listError && (
          <div className="flex items-center justify-between gap-2 px-0.5">
            <p className="text-caption text-text-muted tabular-nums" data-testid="filter-count">
              {t('connections.showing', {
                shown: filteredConnections.length,
                total: connections.length
              })}
            </p>
            <button
              type="button"
              onClick={onClearFilters}
              className="rounded px-1 py-0.5 text-xs text-accent underline-offset-2 transition-colors hover:underline"
            >
              {t('connections.clearFilters')}
            </button>
          </div>
        )}
      </div>

      <Scrollable className="flex flex-1 flex-col gap-1.5 p-2">
        {loading
          ? (
              <div className="flex flex-col gap-2" role="status" aria-label={t('connections.loading')}>
                {[0, 1, 2].map(SidebarSkeletonRow)}
              </div>
            )
          : listError
            ? (
                <div className="flex h-40 flex-col items-center justify-center gap-3 text-center">
                  <span className="flex size-10 items-center justify-center rounded-full border border-red-500/30 bg-red-500/10 text-red-400">
                    <ErrorIcon className="size-5" />
                  </span>
                  <div className="space-y-1">
                    <p className="text-xs font-medium text-(--color-workbench-foreground)">
                      {t('connections.loadErrorTitle')}
                    </p>
                    <p className="text-caption text-text-muted">
                      {t('connections.loadErrorHint')}
                    </p>
                  </div>
                  <Button size="sm" variant="secondary" onClick={onRetry}>
                    {t('connections.retry')}
                  </Button>
                </div>
              )
            : filteredConnections.length === 0
              ? (
                  <div className="flex h-40 flex-col items-center justify-center gap-3 text-center">
                    <span className="flex size-12 items-center justify-center rounded-full border border-primary-dark/40 bg-primary-dark/30 text-text-muted/50">
                      <ServerIcon className="size-6" />
                    </span>
                    <div className="space-y-1">
                      <p className="text-xs font-medium text-(--color-workbench-foreground)">
                        {connections.length === 0
                          ? t('connections.empty.noneTitle')
                          : t('connections.empty.filteredTitle')}
                      </p>
                      <p className="text-caption text-text-muted">
                        {connections.length === 0
                          ? t('connections.empty.noneHint')
                          : t('connections.empty.filteredHint')}
                      </p>
                    </div>
                    {connections.length === 0
                      ? (
                          <Button size="sm" variant="primary" onClick={onNewConnection}>
                            {t('connections.createConnection')}
                          </Button>
                        )
                      : isFiltering
                        ? (
                            <Button size="sm" variant="secondary" onClick={onClearFilters}>
                              {t('connections.clearFilters')}
                            </Button>
                          )
                        : null}
                  </div>
                )
              : (
                  <div
                    role="listbox"
                    aria-label={t('connections.title')}
                    onKeyDown={(event) => {
                      const items = Array.from(
                        event.currentTarget.querySelectorAll<HTMLButtonElement>('[data-testid="connection-list-item"]')
                      )
                      if (items.length === 0) return
                      const idx = items.indexOf(document.activeElement as HTMLButtonElement)
                      if (idx === -1) return

                      if (event.key === 'ArrowDown') {
                        event.preventDefault()
                        items[Math.min(idx + 1, items.length - 1)]?.focus()
                      } else if (event.key === 'ArrowUp') {
                        event.preventDefault()
                        items[Math.max(idx - 1, 0)]?.focus()
                      } else if (event.key === 'Home') {
                        event.preventDefault()
                        items[0]?.focus()
                      } else if (event.key === 'End') {
                        event.preventDefault()
                        items[items.length - 1]?.focus()
                      }
                    }}
                    className="flex flex-col gap-1.5"
                  >
                    {filteredConnections.map((conn) => {
                      const selected = selectedConnectionName === conn.name
                      const isActive = activeConnectionName === conn.name
                      const isLastUsed = !isActive && lastUsedConnectionName === conn.name
                      const color = conn.color || 'var(--color-accent)'
                      const engineLabel = engines.find((e) => e.id === conn.engine)?.label ?? engines[0]?.label ?? 'AzerothCore'

                      return (
                        <div
                          key={conn.name}
                          className={cn(
                            'group relative flex items-stretch rounded-lg border transition-colors',
                            selected
                              ? 'border-accent/50 bg-accent/10'
                              : isLastUsed
                                ? 'border-accent/25 bg-primary-dark/20 hover:border-accent/40'
                                : 'border-transparent hover:border-primary-dark/50 hover:bg-primary-dark/25'
                          )}
                        >
                          <button
                            type="button"
                            data-testid="connection-list-item"
                            aria-pressed={selected}
                            onClick={() => onSelectConnection(conn)}
                            onDoubleClick={() => {
                              if (!connecting) onConnectSaved(conn.name)
                            }}
                            onKeyDown={(event) => {
                              if (event.key === 'Enter' && !connecting) {
                                event.preventDefault()
                                event.stopPropagation()
                                onConnectSaved(conn.name)
                              }
                            }}
                            className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2.5 text-left focus-visible:ring-2 focus-visible:ring-(--focus-ring-color) focus-visible:outline-none"
                          >
                            <span
                              aria-hidden="true"
                              className="flex size-8 shrink-0 items-center justify-center rounded-md transition-colors"
                              style={{ backgroundColor: `color-mix(in srgb, ${color} 12%, transparent)`, color }}
                            >
                              <ServerIcon className="size-4" />
                            </span>
                            <span className="min-w-0 flex-1">
                              <span className="flex items-center gap-1.5">
                                {isActive && (
                                  <span
                                    title={t('connections.connected')}
                                    className="size-1.5 shrink-0 animate-pulse rounded-full bg-emerald-400 shadow-[0_0_6px_rgba(52,211,153,0.8)]"
                                  />
                                )}
                                <span className="truncate text-body font-medium text-(--color-workbench-foreground)">
                                  {conn.name}
                                </span>
                                {isLastUsed && (
                                  <span
                                    data-testid="connection-last-used-badge"
                                    className="shrink-0 rounded border border-accent/30 bg-accent/10 px-1 py-0.5 text-micro font-medium text-accent"
                                  >
                                    {t('connections.lastUsedBadge')}
                                  </span>
                                )}
                                <span
                                  title={engineLabel}
                                  className="shrink-0 rounded border border-primary-dark/40 bg-primary-dark/30 px-1 py-0.5 text-micro font-semibold tracking-wide text-text-muted uppercase"
                                >
                                  {engineShortLabel(conn.engine)}
                                </span>
                                {conn.ssh && (
                                  <span
                                    title={t('connections.saved.sshConfigured')}
                                    className="shrink-0 rounded border border-sky-500/25 bg-sky-500/10 px-1 py-0.5 text-micro font-semibold tracking-wide text-sky-400 uppercase"
                                  >
                                    SSH
                                  </span>
                                )}
                                {conn.ssl && (
                                  <span
                                    title={t('connections.saved.sslEnabled')}
                                    className="shrink-0 rounded border border-amber-500/25 bg-amber-500/10 px-1 py-0.5 text-micro font-semibold tracking-wide text-amber-400 uppercase"
                                  >
                                    SSL
                                  </span>
                                )}
                              </span>
                              <span className="mt-0.5 block truncate font-mono text-caption text-text-muted">
                                {conn.host}
                                :
                                {conn.port}
                                {conn.database ? ` · ${conn.database}` : ''}
                              </span>
                            </span>
                          </button>

                          <span
                            aria-hidden="true"
                            className="pointer-events-none absolute inset-y-0 right-0 w-24 bg-linear-to-l from-(--color-workbench-background) to-transparent transition-opacity group-focus-within:opacity-0 group-hover:opacity-0"
                          />
                          <span className="pointer-events-none absolute top-1/2 right-2 flex -translate-y-1/2 items-center gap-0.5 opacity-0 transition-opacity group-focus-within:pointer-events-auto group-focus-within:opacity-100 group-hover:pointer-events-auto group-hover:opacity-100">
                            {/* accessible name provided by aria-label */}
                            <Button
                              size="sm"
                              variant="ghost"
                              title={t('connections.saved.connect')}
                              aria-label={t('connections.saved.connectAria', { name: conn.name })}
                              disabled={connecting}
                              onClick={() => onConnectSaved(conn.name)}
                              className="pointer-events-auto size-7 p-0 text-text-muted hover:text-accent"
                            >
                              <PlayIcon className="size-3.5" />
                            </Button>
                            {/* accessible name provided by aria-label */}
                            <Button
                              size="sm"
                              variant="ghost"
                              title={t('connections.saved.duplicate')}
                              aria-label={t('connections.saved.duplicate')}
                              onClick={() => onDuplicate(conn)}
                              className="pointer-events-auto size-7 p-0 text-text-muted hover:text-(--color-workbench-foreground)"
                            >
                              <CopyIcon className="size-3.5" />
                            </Button>
                            {/* accessible name provided by aria-label */}
                            <Button
                              size="sm"
                              variant="ghost"
                              title={t('connections.saved.delete')}
                              aria-label={t('connections.saved.delete')}
                              onClick={() => onRequestDelete(conn.name)}
                              className="pointer-events-auto size-7 p-0 text-text-muted hover:text-red-400"
                            >
                              <TrashIcon className="size-3.5" />
                            </Button>
                          </span>
                        </div>
                      )
                    })}
                  </div>
                )}
      </Scrollable>

      <TableFiltersDrawer
        open={filtersOpen}
        onOpenChange={setFiltersOpen}
        title={t('connections.filtersButton')}
        description={t('connections.filtersDrawerDescription')}
        activeCount={activeFilterCount}
        onClear={handleClearDrawerFilters}
        clearLabel={t('connections.clearFilters')}
      >
        <section>
          <h3 className="mb-2 text-[11.5px] font-semibold tracking-wider text-text-muted uppercase">
            {t('connections.connectionTypeLabel')}
          </h3>
          <div role="group" aria-label={t('connections.filterTypeLabel')} className="flex flex-wrap gap-1.5">
            {filterTabs.map((tab) => {
              const active = filterTab === tab.key
              const count = filterCounts[tab.key]
              return (
                <FilterChip
                  key={tab.key}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onFilterTabChange(tab.key)}
                  active={active}
                >
                  <span>{tab.label}</span>
                  <span
                    aria-hidden="true"
                    className={cn(
                      'rounded px-1 text-micro font-semibold tabular-nums',
                      active ? 'bg-accent/20 text-accent' : 'text-text-muted/80'
                    )}
                  >
                    {count}
                  </span>
                </FilterChip>
              )
            })}
          </div>
        </section>

        <section>
          <h3 className="mb-2 text-[11.5px] font-semibold tracking-wider text-text-muted uppercase">
            {t('connections.sortByLabel')}
          </h3>
          <div role="group" aria-label={t('connections.sortLabel')} className="flex flex-wrap gap-1.5">
            {sortOptions.map((option) => {
              const active = sortKey === option.key
              return (
                <FilterChip
                  key={option.key}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onSortKeyChange(option.key)}
                  active={active}
                >
                  {option.label}
                </FilterChip>
              )
            })}
          </div>
        </section>
      </TableFiltersDrawer>
    </aside>
  )
}
