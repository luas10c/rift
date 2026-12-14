import { useTranslation } from 'react-i18next'

import { ReactComponent as FilterIcon } from '#/assets/funnel.svg'
import { Spinner } from '#/components/Spinner'
import { ReactComponent as SearchIcon } from '#/assets/magnifying-glass.svg'
import { TextField } from '#/components/TextField'
import { cn } from '#/utils/cn'

export interface EntitySearchFieldConfig {
  key: string
  id?: string
  value: string
  onChange: (value: string) => void
  placeholder?: string
  ariaLabel?: string
  label?: string
  mono?: boolean
  containerClassName?: string
  showSearchIcon?: boolean
}

export interface EntitySearchBarProps {
  fields: ReadonlyArray<EntitySearchFieldConfig>
  searching: boolean
  onSearch: () => void
  filtersOpen: boolean
  onToggleFilters: () => void
  activeFilters: number
  variant?: 'inline' | 'labeled'
}

export function EntitySearchBar({
  fields,
  searching,
  onSearch,
  filtersOpen,
  onToggleFilters,
  activeFilters,
  variant = 'inline'
}: EntitySearchBarProps) {
  const { t } = useTranslation()
  const labeled = variant === 'labeled'

  return (
    <div
      className={cn(
        'flex rounded-xl border border-(--input-border-color) bg-card p-2',
        labeled ? 'flex-wrap items-end gap-2' : 'items-center gap-2'
      )}
    >
      {fields.map(({
        key,
        id,
        value,
        onChange,
        placeholder,
        ariaLabel,
        label,
        mono,
        containerClassName,
        showSearchIcon
      }) => (
        <div
          key={key}
          className={cn(
            labeled ? 'flex min-w-40 flex-1 flex-col gap-1.5' : 'relative min-w-0 flex-1',
            containerClassName
          )}
        >
          {labeled && label && (
            <label htmlFor={id} className="text-body font-medium text-text-muted">
              {label}
            </label>
          )}
          <TextField
            id={id}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                onSearch()
              }
            }}
            placeholder={placeholder}
            aria-label={ariaLabel}
            mono={mono}
            startSlot={!labeled || showSearchIcon ? <SearchIcon className="size-[18px] text-text-secondary" /> : undefined}
            className={cn(labeled ? 'h-11' : 'h-[46px] w-full')}
          />
        </div>
      ))}

      <button
        type="button"
        onClick={onSearch}
        disabled={searching}
        className={cn(
          'flex shrink-0 items-center gap-2 bg-(--button-primary-background) px-5 font-semibold text-(--button-primary-foreground) transition-colors hover:bg-(--button-primary-hover-background) focus-visible:ring-2 focus-visible:ring-accent/40 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-60',
          labeled ? 'h-11 rounded-md text-[14px]' : 'h-[46px] rounded-lg text-[15px]'
        )}
      >
        {searching
          ? <Spinner className={cn('animate-spin', labeled ? 'size-4' : 'size-[18px]')} />
          : <SearchIcon className={labeled ? 'size-4' : 'size-[18px]'} />}
        <span>{searching ? t('search.searching', 'Searching…') : t('search.button', 'Search')}</span>
      </button>

      <button
        type="button"
        onClick={onToggleFilters}
        aria-pressed={filtersOpen}
        className={cn(
          'flex shrink-0 items-center gap-2 border border-(--input-border-color) bg-(--input-background) px-4 font-medium transition-colors focus-visible:ring-2 focus-visible:ring-accent/40 focus-visible:outline-none',
          labeled
            ? 'h-11 rounded-md text-[14px] text-text-muted hover:bg-(--button-ghost-hover-background) hover:text-(--color-workbench-foreground)'
            : 'h-[46px] rounded-lg text-[15px] text-(--color-workbench-foreground) hover:border-(--input-focus-border-color) hover:bg-(--button-ghost-hover-background)',
          filtersOpen && 'border-accent/50 text-accent'
        )}
      >
        <FilterIcon className={labeled ? 'size-4' : 'size-[18px]'} />
        <span>{t('search.filters', 'Filters')}</span>
        {activeFilters > 0 && (
          <span
            className={cn(
              'flex items-center justify-center rounded-full bg-accent text-caption font-semibold text-(--color-workbench-background)',
              labeled ? 'size-5' : 'h-5 min-w-5 px-1.5'
            )}
          >
            {activeFilters}
          </span>
        )}
      </button>
    </div>
  )
}
