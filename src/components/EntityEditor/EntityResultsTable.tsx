import { useState, type ReactNode } from 'react'
import { useNavigate } from '@tanstack/react-router'
import {
  rowPaginationFeature,
  rowSortingFeature,
  tableFeatures,
  useTable,
  type ColumnDef,
  type PaginationState,
  type RowData,
  type SortingState
} from '@tanstack/react-table'
import { useTranslation } from 'react-i18next'

import { ReactComponent as ChevronLeftIcon } from '#/assets/chevron-left.svg'
import { ReactComponent as ChevronRightIcon } from '#/assets/chevron-right.svg'
import { ReactComponent as ChevronsLeftIcon } from '#/assets/chevrons-left.svg'
import { ReactComponent as ChevronsRightIcon } from '#/assets/chevrons-right.svg'
import { ReactComponent as InfoIcon } from '#/assets/info.svg'
import { ReactComponent as SearchIcon } from '#/assets/magnifying-glass.svg'
import { ReactComponent as CheckIcon } from '#/assets/check.svg'
import { ReactComponent as PlusIcon } from '#/assets/plus.svg'
import { Popover } from '#/components/Popover'
import { Scrollable } from '#/components/Scrollable'
import { SortIcon } from '#/components/SortIcon'
import { SelectField } from '#/components/SelectField'
import { TableProgressShimmer, TableSkeletonRows, type TableSkeletonColumn } from '#/components/TableSkeleton'
import { cn } from '#/utils/cn'
import { visiblePageNumbers } from '#/utils/pagination'

const entityTableFeatures = tableFeatures({
  rowSortingFeature,
  rowPaginationFeature
})

export const ENTITY_ROWS_PER_PAGE_OPTIONS = ['10', '25', '40'].map((value) => ({
  value,
  label: value
}))

export interface EntityColumnDef<TSortKey extends string> {
  key: TSortKey
  label: string
  labelKey?: string
  headerClassName?: string
}

export interface EntityResultsTableProps<TRow extends RowData, TSortKey extends string> {
  tableAriaLabel: string
  tableClassName?: string
  containerClassName?: string
  footerClassName?: string
  leadingHeader?: ReactNode
  columns: ReadonlyArray<EntityColumnDef<TSortKey>>
  skeletonColumns: Array<TableSkeletonColumn>
  sortKey: TSortKey
  sortDir: 'asc' | 'desc'
  onToggleSort: (key: TSortKey) => void
  /** Enables drag-and-drop reordering of column headers. */
  draggableColumns?: boolean
  /** Reports a header drag: remove at `fromIndex`, insert at `toInsertionIndex` (0..columns.length, original coordinates). */
  onColumnReorder?: (fromIndex: number, toInsertionIndex: number) => void
  /** Optional columns manageable (show/hide) from the "+" header menu at the end of the column row. */
  toggleableColumns?: ReadonlyArray<{ key: TSortKey, label: string, visible: boolean }>
  onToggleColumn?: (key: TSortKey, visible: boolean) => void
  items: ReadonlyArray<TRow>
  searching: boolean
  hasSearched: boolean
  searchError: string | null
  hasConnection: boolean
  page: number
  rowsPerPage: string
  totalCount: number
  onRowsPerPageChange: (value: string) => void
  onPageChange: (page: number) => void
  onRetrySearch: () => void
  initialTitle: string
  initialDescription: string
  noResultsText: string
  renderRow: (item: TRow) => ReactNode
}

export function EntityResultsTable<TRow extends RowData, TSortKey extends string>({
  tableAriaLabel,
  tableClassName = 'w-full border-collapse text-[13px]',
  containerClassName = 'mt-2',
  footerClassName = 'bg-(--input-background)',
  leadingHeader,
  columns,
  skeletonColumns,
  sortKey,
  sortDir,
  onToggleSort,
  draggableColumns = false,
  onColumnReorder,
  toggleableColumns,
  onToggleColumn,
  items,
  searching,
  hasSearched,
  searchError,
  hasConnection,
  page,
  rowsPerPage,
  totalCount,
  onRowsPerPageChange,
  onPageChange,
  onRetrySearch,
  initialTitle,
  initialDescription,
  noResultsText,
  renderRow
}: EntityResultsTableProps<TRow, TSortKey>) {
  const { t } = useTranslation()
  const navigate = useNavigate()

  const pageSize = Number(rowsPerPage) || 10

  const [dragIndex, setDragIndex] = useState<number | null>(null)
  const [dropAt, setDropAt] = useState<number | null>(null)
  const [addMenuOpen, setAddMenuOpen] = useState(false)
  const canReorder = draggableColumns && onColumnReorder !== undefined
  const hasToggleMenu = onToggleColumn !== undefined && toggleableColumns !== undefined && toggleableColumns.length > 0

  const insertionIndexFor = (index: number, clientX: number, rect: DOMRect) =>
    clientX > rect.left + rect.width / 2 ? index + 1 : index

  const handleColumnDragStart = (event: React.DragEvent, index: number) => {
    setDragIndex(index)
    if (event.dataTransfer) {
      event.dataTransfer.effectAllowed = 'move'
      event.dataTransfer.setData?.('text/plain', String(index))
    }
  }

  const handleColumnDragOver = (event: React.DragEvent, index: number) => {
    event.preventDefault()
    if (event.dataTransfer) {
      event.dataTransfer.dropEffect = 'move'
    }
    const next = insertionIndexFor(index, event.clientX, event.currentTarget.getBoundingClientRect())
    if (next !== dropAt) setDropAt(next)
  }

  const handleColumnDrop = (event: React.DragEvent, index: number) => {
    event.preventDefault()
    const insertion = insertionIndexFor(index, event.clientX, event.currentTarget.getBoundingClientRect())
    if (dragIndex !== null) onColumnReorder?.(dragIndex, insertion)
    setDragIndex(null)
    setDropAt(null)
  }

  const handleColumnDragEnd = () => {
    setDragIndex(null)
    setDropAt(null)
  }

  const sorting: SortingState = [{ id: sortKey, desc: sortDir === 'desc' }]
  const pagination: PaginationState = { pageIndex: Math.max(0, page - 1), pageSize }

  const columnDefs: Array<ColumnDef<typeof entityTableFeatures, TRow, unknown>> = columns.map((col) => ({
    id: col.key,
    header: () => (col.labelKey ? t(col.labelKey, col.label) : col.label),
    enableSorting: true
  }))

  const columnMetaByKey = new Map(columns.map((col) => [col.key, col]))
  const data = [...items]

  const table = useTable<typeof entityTableFeatures, TRow>({
    features: entityTableFeatures,
    data,
    columns: columnDefs,
    manualSorting: true,
    manualPagination: true,
    rowCount: totalCount,
    state: {
      sorting,
      pagination
    },
    onSortingChange: (updater) => {
      const next = typeof updater === 'function' ? updater(sorting) : updater
      const first = next[0]
      if (first) {
        onToggleSort(first.id as TSortKey)
      }
    },
    onPaginationChange: (updater) => {
      const next = typeof updater === 'function' ? updater(pagination) : updater
      if (next.pageSize !== pageSize) {
        onRowsPerPageChange(String(next.pageSize))
      } else if (next.pageIndex !== pagination.pageIndex) {
        onPageChange(next.pageIndex + 1)
      }
    }
  })

  const totalPages = Math.max(1, table.getPageCount())
  const colSpan = columns.length + (leadingHeader ? 2 : 1)
  const navBase = 'flex size-8 items-center justify-center rounded-md text-text-muted transition-colors hover:bg-(--button-ghost-hover-background) hover:text-(--color-workbench-foreground) disabled:cursor-not-allowed disabled:opacity-40'
  const rowModel = table.getRowModel()

  return (
    <div className={cn('flex flex-1 flex-col overflow-hidden rounded-xl border border-(--input-border-color) bg-card', containerClassName)}>
      <TableProgressShimmer active={searching} />
      <Scrollable orientation="both" className="size-full min-h-0 flex-1" contentClassName="w-full min-w-full">
        <table aria-label={tableAriaLabel} className={cn('w-full', tableClassName)}>
          <thead>
            {table.getHeaderGroups().map((headerGroup) => (
              <tr key={headerGroup.id} className="border-b border-(--input-border-color)">
                {leadingHeader}
                {headerGroup.headers.map((header, headerIndex) => {
                  const colKey = header.column.id as TSortKey
                  const meta = columnMetaByKey.get(colKey)
                  const sorted = header.column.getIsSorted()
                  return (
                    <th
                      key={header.id}
                      scope="col"
                      aria-sort={sorted === 'asc' ? 'ascending' : sorted === 'desc' ? 'descending' : undefined}
                      draggable={canReorder || undefined}
                      onDragStart={canReorder ? (event) => handleColumnDragStart(event, headerIndex) : undefined}
                      onDragOver={canReorder ? (event) => handleColumnDragOver(event, headerIndex) : undefined}
                      onDrop={canReorder ? (event) => handleColumnDrop(event, headerIndex) : undefined}
                      onDragEnd={canReorder ? handleColumnDragEnd : undefined}
                      className={cn(
                        'h-12 px-4 text-center text-body font-semibold tracking-wide whitespace-nowrap text-text-muted uppercase',
                        meta?.headerClassName,
                        canReorder && 'cursor-grab',
                        canReorder && dragIndex === headerIndex && 'opacity-50',
                        canReorder && dropAt === headerIndex && 'shadow-[inset_2px_0_0_var(--color-accent)]',
                        canReorder && dropAt === headerIndex + 1 && 'shadow-[inset_-2px_0_0_var(--color-accent)]'
                      )}
                    >
                      <button
                        type="button"
                        onClick={() => onToggleSort(colKey)}
                        className="inline-flex items-center gap-1.5 rounded-sm transition-colors hover:text-(--color-workbench-foreground)"
                      >
                        <span>
                          <table.FlexRender header={header} />
                        </span>
                        <SortIcon direction={sorted === 'asc' ? 'asc' : sorted === 'desc' ? 'desc' : null} />
                      </button>
                    </th>
                  )
                })}
                <th scope="col" className="h-12 w-14 px-2 text-center">
                  {hasToggleMenu && (
                    <Popover.Root open={addMenuOpen} onOpenChange={setAddMenuOpen}>
                      <Popover.Trigger asChild>
                        <button
                          type="button"
                          aria-label={t('form.addColumn')}
                          title={t('form.addColumn')}
                          className="mx-auto flex size-8 cursor-pointer items-center justify-center rounded-md text-fg-secondary transition-colors outline-none hover:bg-surface-elevated hover:text-fg focus-visible:ring-2 focus-visible:ring-accent/40"
                        >
                          <PlusIcon className="size-4" />
                        </button>
                      </Popover.Trigger>
                      <Popover.Content
                        side="bottom"
                        align="end"
                        sideOffset={4}
                        className="z-50 min-w-44 rounded-panel border border-line bg-surface p-2 shadow-(--shadow-panel) outline-none"
                      >
                        <div className="flex flex-col">
                          {(toggleableColumns ?? []).map((col) => (
                            <button
                              key={col.key}
                              type="button"
                              aria-pressed={col.visible}
                              onClick={() => onToggleColumn?.(col.key, !col.visible)}
                              className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-left text-body text-fg-secondary transition-colors outline-none hover:bg-surface-elevated hover:text-fg focus-visible:ring-2 focus-visible:ring-accent/40"
                            >
                              {col.visible
                                ? <CheckIcon className="size-3.5 shrink-0 text-accent" />
                                : <PlusIcon className="size-3.5 shrink-0 opacity-60" />}
                              <span className="truncate">{col.label}</span>
                            </button>
                          ))}
                        </div>
                      </Popover.Content>
                    </Popover.Root>
                  )}
                </th>
              </tr>
            ))}
          </thead>
          <tbody>
            {searching
              ? (
                  <TableSkeletonRows
                    rowCount={Math.min(pageSize, 10)}
                    columns={skeletonColumns}
                  />
                )
              : rowModel.rows.length === 0
                ? (
                    <tr>
                      <td colSpan={colSpan} className="px-6 text-center align-middle">
                        {!hasSearched
                          ? (
                              <div className="flex flex-col items-center gap-3 py-6 text-text-secondary">
                                <SearchIcon className="size-8 text-(--input-placeholder)" />
                                <div className="space-y-1">
                                  <p className="text-[14px] font-medium text-(--color-workbench-foreground)">
                                    {initialTitle}
                                  </p>
                                  <p className="text-body text-text-muted">
                                    {initialDescription}
                                  </p>
                                  {!hasConnection && (
                                    <button
                                      type="button"
                                      onClick={() => navigate({ to: '/connections/new' })}
                                      className="mt-2 rounded-md border border-(--input-border-color) bg-(--input-background) px-3 py-1.5 text-body text-accent transition-colors hover:bg-(--button-ghost-hover-background)"
                                    >
                                      {t('templateSearch.actions.goToConnections')}
                                    </button>
                                  )}
                                </div>
                              </div>
                            )
                          : searchError
                            ? (
                                <div className="flex flex-col items-center gap-2 py-6">
                                  <p className="text-[14px] font-medium text-red-400">
                                    {t('templateSearch.states.searchError')}
                                  </p>
                                  <p className="max-w-xl text-[12.5px] leading-relaxed text-text-muted">
                                    {searchError}
                                  </p>
                                  <button
                                    type="button"
                                    onClick={onRetrySearch}
                                    className="mt-1 rounded-md border border-(--input-border-color) bg-(--input-background) px-3 py-1.5 text-body text-text-muted transition-colors hover:text-(--color-workbench-foreground)"
                                  >
                                    {t('templateSearch.actions.retry')}
                                  </button>
                                </div>
                              )
                            : (
                                <p className="text-text-secondary">{noResultsText}</p>
                              )}
                      </td>
                    </tr>
                  )
                : (
                    rowModel.rows.map((row) => renderRow(row.original))
                  )}
          </tbody>
        </table>
      </Scrollable>

      <div className={cn('flex h-[54px] shrink-0 items-center justify-between border-t border-(--input-border-color) px-4', footerClassName)}>
        <div className="flex items-center gap-2 text-body text-text-muted">
          <InfoIcon className="size-4 text-text-secondary" />
          <span>
            {items.length > 0
              ? t('templateSearch.states.rangeResults', {
                  from: (page - 1) * pageSize + 1,
                  to: (page - 1) * pageSize + items.length,
                  total: totalCount
                })
              : hasSearched
                ? t('templateSearch.states.zeroResults', { total: totalCount })
                : t('templateSearch.states.searchToSeeResults')}
          </span>
        </div>

        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2 text-body text-text-muted">
            <span>{t('templateSearch.pagination.rowsPerPage')}</span>
            <div className="w-[86px] [&_button]:h-8 [&_button]:text-body">
              <SelectField
                size="sm"
                value={rowsPerPage}
                onValueChange={onRowsPerPageChange}
                options={ENTITY_ROWS_PER_PAGE_OPTIONS}
                aria-label={t('templateSearch.pagination.rowsPerPage')}
                matchTriggerWidth
              />
            </div>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              aria-label={t('templateSearch.pagination.firstPage')}
              onClick={() => table.firstPage()}
              disabled={!table.getCanPreviousPage() || searching}
              className={navBase}
            >
              <ChevronsLeftIcon className="size-4" />
            </button>
            <button
              type="button"
              aria-label={t('templateSearch.pagination.previousPage')}
              onClick={() => table.previousPage()}
              disabled={!table.getCanPreviousPage() || searching}
              className={navBase}
            >
              <ChevronLeftIcon className="size-4" />
            </button>
            {visiblePageNumbers(page, totalPages).map((pageNum) => {
              const isCurrent = pageNum === page
              return (
                <button
                  key={pageNum}
                  type="button"
                  aria-current={isCurrent ? 'page' : undefined}
                  aria-label={t('templateSearch.pagination.page', { page: pageNum })}
                  onClick={() => table.setPageIndex(pageNum - 1)}
                  disabled={searching}
                  className={cn(
                    'flex h-8 min-w-9 items-center justify-center rounded-md px-2 text-body font-medium tabular-nums transition-colors focus-visible:ring-2 focus-visible:ring-accent/40 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-60',
                    isCurrent
                      ? 'bg-(--button-primary-background) font-semibold text-(--button-primary-foreground)'
                      : 'text-text-muted hover:bg-(--button-ghost-hover-background) hover:text-(--color-workbench-foreground)'
                  )}
                >
                  {pageNum}
                </button>
              )
            })}
            <button
              type="button"
              aria-label={t('templateSearch.pagination.nextPage')}
              onClick={() => table.nextPage()}
              disabled={!table.getCanNextPage() || searching}
              className={navBase}
            >
              <ChevronRightIcon className="size-4" />
            </button>
            <button
              type="button"
              aria-label={t('templateSearch.pagination.lastPage')}
              onClick={() => table.lastPage()}
              disabled={!table.getCanNextPage() || searching}
              className={navBase}
            >
              <ChevronsRightIcon className="size-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
