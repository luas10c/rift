import { useTranslation } from 'react-i18next'

import { ReactComponent as ErrorIcon } from '#/assets/warning-circle.svg'
import { Skeleton } from '#/components/Skeleton'
import { cn } from '#/utils/cn'

export interface EntityFormSkeletonSection {
  id: string
  titleWidth?: string
  fields: number
  gridClassName?: string
}

export interface EntityFormSkeletonProps {
  variant?: 'sections' | 'two-column-cards'
  showHeaderFields?: boolean
  sections?: ReadonlyArray<EntityFormSkeletonSection>
  label?: string
  className?: string
}

const DEFAULT_SECTIONS: ReadonlyArray<EntityFormSkeletonSection> = [
  { id: 'section-1', titleWidth: 'w-20', fields: 10 },
  { id: 'section-2', titleWidth: 'w-28', fields: 8 },
  { id: 'section-3', titleWidth: 'w-36', fields: 10 }
]

const HEADER_FIELD_LAYOUTS: ReadonlyArray<{ id: string, className?: string }> = [
  { id: 'hdr-1' },
  { id: 'hdr-2', className: 'md:col-span-2' },
  { id: 'hdr-3', className: 'md:col-span-2 xl:col-span-3' },
  { id: 'hdr-4' },
  { id: 'hdr-5' }
]

const TWO_COLUMN_LEFT_CARDS = [
  { id: 'left-primary', titleWidth: 'w-24', fields: 12, gridClassName: 'grid-cols-2 sm:grid-cols-4' },
  { id: 'left-secondary', titleWidth: 'w-20', fields: 6, gridClassName: 'grid-cols-2 sm:grid-cols-3' },
  { id: 'left-flags', titleWidth: 'w-16', fields: 4, gridClassName: 'grid-cols-2' }
] as const

const TWO_COLUMN_RIGHT_CARDS = [
  { id: 'right-primary', titleWidth: 'w-24', fields: 12, gridClassName: 'grid-cols-2 sm:grid-cols-4 xl:grid-cols-6' },
  { id: 'right-modifiers', titleWidth: 'w-24', fields: 8, gridClassName: 'grid-cols-2 sm:grid-cols-4' },
  { id: 'right-spells', titleWidth: 'w-20', fields: 8, gridClassName: 'grid-cols-2 sm:grid-cols-4' }
] as const

function fieldIds(prefix: string, count: number): Array<string> {
  return Array.from({ length: count }, (_, i) => `${prefix}-f${i}`)
}

function SkeletonField({ className }: { className?: string }) {
  return (
    <div className={cn('space-y-1.5', className)}>
      <Skeleton className="h-3.5 w-20" />
      <Skeleton className="h-10 w-full" />
    </div>
  )
}

function SkeletonCardColumn({
  cards,
  className
}: {
  cards: ReadonlyArray<EntityFormSkeletonSection>
  className?: string
}) {
  return (
    <div className={cn('flex flex-col gap-3', className)}>
      {cards.map((card) => (
        <section
          key={card.id}
          data-testid="entity-skeleton-section"
          className="rounded-xl border border-(--input-border-color) bg-card p-4 shadow-sm"
        >
          <Skeleton className={cn('mb-3 h-3.5', card.titleWidth ?? 'w-24')} />
          <div className={cn('grid gap-2', card.gridClassName ?? 'grid-cols-2')}>
            {fieldIds(card.id, card.fields).map((fieldId) => (
              <SkeletonField key={fieldId} />
            ))}
          </div>
        </section>
      ))}
    </div>
  )
}

export function EntityFormSkeleton({
  variant = 'sections',
  showHeaderFields = true,
  sections = DEFAULT_SECTIONS,
  label: labelProp,
  className
}: EntityFormSkeletonProps) {
  const { t } = useTranslation()
  const label = labelProp ?? t('form.loadingRecord')
  if (variant === 'two-column-cards') {
    return (
      <div
        role="status"
        aria-busy="true"
        aria-label={label}
        data-testid="entity-form-skeleton"
        className={cn('p-4', className)}
      >
        <span className="sr-only">{label}</span>
        <div className="flex flex-wrap items-start gap-3">
          <SkeletonCardColumn cards={TWO_COLUMN_LEFT_CARDS} className="min-w-95 flex-1" />
          <SkeletonCardColumn cards={TWO_COLUMN_RIGHT_CARDS} className="min-w-120 flex-[1.35]" />
        </div>
      </div>
    )
  }

  return (
    <div
      role="status"
      aria-busy="true"
      aria-label={label}
      data-testid="entity-form-skeleton"
      className={cn('space-y-4 p-3', className)}
    >
      <span className="sr-only">{label}</span>
      {showHeaderFields && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-4 xl:grid-cols-6">
          {HEADER_FIELD_LAYOUTS.map((field) => (
            <SkeletonField key={field.id} className={field.className} />
          ))}
        </div>
      )}

      {sections.map((section) => (
        <section key={section.id} data-testid="entity-skeleton-section" className="space-y-2.5">
          <Skeleton className={cn('h-3.5', section.titleWidth ?? 'w-28')} />
          <div className={cn('grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6', section.gridClassName)}>
            {fieldIds(section.id, section.fields).map((fieldId) => (
              <SkeletonField key={fieldId} />
            ))}
          </div>
        </section>
      ))}
    </div>
  )
}

export function EntityRecordLoadError({
  message,
  onRetry,
  className
}: {
  message: string
  onRetry: () => void
  className?: string
}) {
  return (
    <div
      role="alert"
      className={cn(
        'mx-3 mt-3 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-500/35 bg-amber-500/10 px-3.5 py-2.5 text-[12.5px]',
        className
      )}
    >
      <div className="flex min-w-0 items-center gap-2 text-amber-300">
        <ErrorIcon className="size-4 shrink-0" />
        <span className="truncate">
          Exibindo dados parciais da listagem — falha ao carregar registro completo:
          {' '}
          {message}
        </span>
      </div>
      <button
        type="button"
        onClick={onRetry}
        className="shrink-0 rounded-md border border-(--input-border-color) bg-(--input-background) px-2.5 py-1 text-label font-medium text-(--color-workbench-foreground) transition-colors hover:bg-(--button-ghost-hover-background)"
      >
        Tentar novamente
      </button>
    </div>
  )
}
