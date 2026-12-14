import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { ReactComponent as SearchIcon } from '#/assets/magnifying-glass.svg'
import { Spinner } from '#/components/Spinner'
import { NumberField } from '#/components/NumberField'
import { cn } from '#/utils/cn'

export type IdFieldResolutionStatus = 'idle' | 'loading' | 'found' | 'missing' | 'error'

export type IdFieldProps = {
  value: string
  onChange: (value: string) => void
  ariaLabel?: string
  id?: string
  disabled?: boolean
  placeholder?: string
  className?: string
  /** Leading slot (entity icon/avatar). */
  startSlot?: ReactNode
  /** Resolved display name shown next to the input when found. */
  resolvedName?: string | null
  resolvedStatus?: IdFieldResolutionStatus
  /** Optional picker: renders a search button that opens an entity selector. */
  onPick?: () => void
  pickLabel?: string
}

export function IdField({
  value,
  onChange,
  ariaLabel,
  id,
  disabled = false,
  placeholder = '0',
  className,
  startSlot,
  resolvedName = null,
  resolvedStatus = 'idle',
  onPick,
  pickLabel
}: IdFieldProps) {
  const { t } = useTranslation()

  const statusText = resolvedStatus === 'loading'
    ? t('form.idLoading')
    : resolvedStatus === 'missing'
      ? t('form.idNotFound')
      : resolvedStatus === 'error'
        ? t('form.idError')
        : null

  return (
    <div className={cn('flex min-w-0 items-center gap-2', className)}>
      <NumberField
        id={id}
        stepper={false}
        min={0}
        step={1}
        placeholder={placeholder}
        value={value}
        disabled={disabled}
        aria-label={ariaLabel}
        onChange={(event) => onChange(event.target.value)}
        className="min-w-0 flex-1"
        inputClassName="font-mono tabular-nums"
        startSlot={startSlot}
      />
      {onPick && (
        <button
          type="button"
          disabled={disabled}
          onClick={onPick}
          aria-label={pickLabel ?? (ariaLabel ? t('form.pickId', { label: ariaLabel }) : undefined)}
          title={pickLabel}
          className="flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-field border border-line bg-(--input-background) text-text-muted transition-colors outline-none hover:text-fg focus-visible:ring-2 focus-visible:ring-accent/40 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <SearchIcon className="size-4" aria-hidden="true" />
        </button>
      )}
      {(resolvedName || statusText) && (
        <span className="flex min-w-0 items-center gap-1.5" role={resolvedStatus === 'missing' || resolvedStatus === 'error' ? 'status' : undefined}>
          {resolvedStatus === 'loading' && (
            <Spinner className="size-3 shrink-0 animate-spin text-fg-secondary" aria-hidden="true" />
          )}
          <span
            title={resolvedName ?? statusText ?? undefined}
            className={cn(
              'truncate text-xs',
              resolvedStatus === 'found' && resolvedName
                ? 'text-fg-secondary'
                : (resolvedStatus === 'missing' || resolvedStatus === 'error')
                    ? 'font-medium text-error'
                    : 'text-fg-disabled'
            )}
          >
            {resolvedStatus === 'found' && resolvedName ? resolvedName : statusText}
          </span>
        </span>
      )}
    </div>
  )
}
