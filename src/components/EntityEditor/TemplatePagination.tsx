import { useTranslation } from 'react-i18next'

import { ReactComponent as ChevronLeftIcon } from '#/assets/chevron-left.svg'
import { ReactComponent as ChevronRightIcon } from '#/assets/chevron-right.svg'
import { ReactComponent as ChevronsLeftIcon } from '#/assets/chevrons-left.svg'
import { ReactComponent as ChevronsRightIcon } from '#/assets/chevrons-right.svg'
import { ReactComponent as InfoIcon } from '#/assets/info.svg'
import { SelectField } from '#/components/SelectField'
import { cn } from '#/utils/cn'
import { visiblePageNumbers } from '#/utils/pagination'

const ROW_PER_PAGE_OPTIONS = ['10', '25', '40'].map((v) => ({ value: v, label: v }))

export interface TemplatePaginationProps {
  page: number
  rowsPerPage: string
  itemCount: number
  totalCount: number
  hasSearched: boolean
  searching: boolean
  onPageChange: (page: number) => void
  onRowsPerPageChange: (rowsPerPage: string) => void
}

export function TemplatePagination({
  page,
  rowsPerPage,
  itemCount,
  totalCount,
  hasSearched,
  searching,
  onPageChange,
  onRowsPerPageChange
}: TemplatePaginationProps) {
  const { t } = useTranslation()
  const pageSize = Number(rowsPerPage) || 10
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize))
  const navBase = 'flex size-8 items-center justify-center rounded-md text-text-muted transition-colors hover:bg-(--button-ghost-hover-background) hover:text-(--color-workbench-foreground) disabled:cursor-not-allowed disabled:opacity-40'

  return (
    <div className="flex h-[54px] shrink-0 items-center justify-between border-t border-(--input-border-color) bg-(--input-background) px-4">
      <div className="flex items-center gap-2 text-body text-text-muted">
        <InfoIcon className="size-4" />
        <span>
          {itemCount > 0
            ? t('templateSearch.states.rangeResults', {
                from: (page - 1) * pageSize + 1,
                to: (page - 1) * pageSize + itemCount,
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
          <div className="w-20">
            <SelectField
              size="sm"
              value={rowsPerPage}
              onValueChange={onRowsPerPageChange}
              options={ROW_PER_PAGE_OPTIONS}
              aria-label={t('templateSearch.pagination.rowsPerPage')}
              matchTriggerWidth
            />
          </div>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            aria-label={t('templateSearch.pagination.firstPage')}
            onClick={() => onPageChange(1)}
            disabled={page <= 1 || searching}
            className={navBase}
          >
            <ChevronsLeftIcon className="size-4" />
          </button>
          <button
            type="button"
            aria-label={t('templateSearch.pagination.previousPage')}
            onClick={() => onPageChange(Math.max(1, page - 1))}
            disabled={page <= 1 || searching}
            className={navBase}
          >
            <ChevronLeftIcon className="size-4" />
          </button>
          {visiblePageNumbers(page, totalPages).map((pageNumber) => {
            const isActive = pageNumber === page
            return (
              <button
                key={pageNumber}
                type="button"
                aria-current={isActive ? 'page' : undefined}
                aria-label={t('templateSearch.pagination.page', { page: pageNumber })}
                onClick={() => onPageChange(pageNumber)}
                disabled={searching}
                className={cn(
                  'flex h-8 min-w-9 items-center justify-center rounded-md px-2 text-body font-medium tabular-nums transition-colors focus-visible:ring-2 focus-visible:ring-accent/40 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-60',
                  isActive
                    ? 'bg-(--button-primary-background) font-semibold text-(--button-primary-foreground)'
                    : 'text-text-muted hover:bg-(--button-ghost-hover-background) hover:text-(--color-workbench-foreground)'
                )}
              >
                {pageNumber}
              </button>
            )
          })}
          <button
            type="button"
            aria-label={t('templateSearch.pagination.nextPage')}
            onClick={() => onPageChange(Math.min(totalPages, page + 1))}
            disabled={page >= totalPages || searching}
            className={navBase}
          >
            <ChevronRightIcon className="size-4" />
          </button>
          <button
            type="button"
            aria-label={t('templateSearch.pagination.lastPage')}
            onClick={() => onPageChange(totalPages)}
            disabled={page >= totalPages || searching}
            className={navBase}
          >
            <ChevronsRightIcon className="size-4" />
          </button>
        </div>
      </div>
    </div>
  )
}
