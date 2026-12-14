import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { ReactComponent as CopyIcon } from '#/assets/copy.svg'
import { ReactComponent as PlusIcon } from '#/assets/plus.svg'
import { RepeatableGroup } from '#/components/RepeatableGroup'
import { Tooltip } from '#/components/Tooltip'

import { EntityTabEmptySelection, EntityTabError } from './CreatureTabShell'
import type { CreatureRow } from './use-creature-rows'

export function RepeatableCardHeader({
  label,
  onDuplicate
}: {
  label: string
  onDuplicate?: () => void
}) {
  const { t } = useTranslation()
  return (
    <div className="flex items-center justify-between gap-2">
      <span className="font-mono text-caption font-medium text-text-muted tabular-nums">
        {label}
      </span>
      {onDuplicate && (
        <Tooltip.Root>
          <Tooltip.Trigger asChild>
            <button
              type="button"
              onClick={onDuplicate}
              aria-label={t('entityTabs.creature.repeatable.duplicate')}
              className="flex h-6 cursor-pointer items-center gap-1 rounded px-1.5 text-caption text-fg-secondary transition-colors outline-none hover:bg-surface-elevated hover:text-fg focus-visible:ring-2 focus-visible:ring-accent/40"
            >
              <CopyIcon className="size-3.5" aria-hidden="true" />
              <span>{t('entityTabs.creature.repeatable.duplicate')}</span>
            </button>
          </Tooltip.Trigger>
          <Tooltip.Content side="top">
            {t('entityTabs.creature.repeatable.duplicate')}
          </Tooltip.Content>
        </Tooltip.Root>
      )}
    </div>
  )
}

export function CreatureRepeatableTabShell<R extends Record<string, string> & CreatureRow>({
  title,
  description,
  emptyMessage,
  addLabel,
  creatureEntry,
  nullMessage,
  rows,
  loading,
  error,
  max = 500,
  singleRow = false,
  onAddRow,
  onDeleteRow,
  onReorderRows,
  onRetry,
  renderRow,
  footer
}: {
  title: string
  description: string
  emptyMessage: string
  addLabel: string
  creatureEntry: number | null
  nullMessage?: { title: string, description: string }
  rows: Array<R>
  loading: boolean
  saving?: boolean
  error: string | null
  dirty?: boolean
  max?: number
  singleRow?: boolean
  onAddRow: () => void
  onDeleteRow: (id: string) => void
  onReorderRows?: (fromIndex: number, toIndex: number) => void
  onSave?: () => void
  onRetry: () => void
  renderRow: (row: R, index: number) => ReactNode
  footer?: ReactNode
}) {
  const { t } = useTranslation()

  if (creatureEntry === null) {
    return (
      <EntityTabEmptySelection
        title={nullMessage?.title ?? t('entityTabs.common.selectCreatureTitle')}
        description={nullMessage?.description ?? t('entityTabs.common.selectCreatureDesc')}
      />
    )
  }

  return (
    <div className="flex flex-col gap-3 p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h3 className="text-[15px] font-semibold text-(--color-workbench-foreground)">
              {title}
            </h3>
            {!singleRow && rows.length > 0 && (
              <span className="rounded-full bg-surface-elevated px-2 py-0.5 font-mono text-caption text-text-muted tabular-nums">
                {rows.length}
              </span>
            )}
          </div>
          <p className="mt-0.5 text-label text-text-secondary">{description}</p>
        </div>
      </div>

      {loading && (
        <p className="py-6 text-center text-body text-text-muted">
          {t('entityTabs.common.loadingTable', { title })}
        </p>
      )}

      {!loading && error && (
        <EntityTabError title={title} error={error} onRetry={onRetry} />
      )}

      {!loading && !error && rows.length === 0 && (
        <div className="flex flex-col items-center justify-center gap-3 rounded-lg border border-dashed border-line bg-(--input-background)/40 px-4 py-8 text-center">
          {emptyMessage && (
            <p className="max-w-md text-body text-text-muted">{emptyMessage}</p>
          )}
          <button
            type="button"
            onClick={onAddRow}
            className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-md border border-dashed border-line px-3 text-label font-medium text-fg-secondary transition-colors outline-none hover:border-accent/50 hover:text-accent focus-visible:ring-2 focus-visible:ring-accent/40"
          >
            <PlusIcon className="size-3.5" aria-hidden="true" />
            {addLabel}
          </button>
        </div>
      )}

      {!loading && !error && rows.length > 0 && (
        <RepeatableGroup
          count={rows.length}
          max={singleRow ? 1 : max}
          addLabel={addLabel}
          removeLabel={(index) => t('entityTabs.creature.repeatable.removeItem', { n: index + 1 })}
          reorderLabel={(index) => t('entityTabs.creature.repeatable.reorderItem', { n: index + 1 })}
          onAdd={onAddRow}
          onReorder={singleRow ? undefined : onReorderRows}
          onRemove={(index) => {
            const target = rows[index]
            if (target) onDeleteRow(target._id)
          }}
          showRemove={() => true}
          renderRow={(index) => {
            const row = rows[index]
            if (!row) return null
            return renderRow(row, index)
          }}
        />
      )}

      {footer}
    </div>
  )
}
