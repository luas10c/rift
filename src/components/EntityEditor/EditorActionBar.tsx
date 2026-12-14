import { useTranslation } from 'react-i18next'

import { ReactComponent as CheckIcon } from '#/assets/check.svg'
import { Button } from '#/components/Button'
import { cn } from '#/utils/cn'

export type EditorActionBarProps = {
  dirtyCount: number
  onDiscard: () => void
  onReviewSql: () => void
  onExecute: () => void
  canExecute: boolean
  executing?: boolean
  /** Formatted execute shortcut hint (see `formatShortcut`). */
  executeShortcut?: string
  reviewSqlLabel?: string
  /**
   * `'bar'` (default) renders the full bottom bar with status + discard.
   * `'header'` renders only Review SQL + Execute, for the entity header row
   * where `EditorDraftActions` already shows status/discard on the same line.
   */
  variant?: 'bar' | 'header'
  className?: string
}

export function EditorActionBar({
  dirtyCount,
  onDiscard,
  onReviewSql,
  onExecute,
  canExecute,
  executing = false,
  executeShortcut,
  reviewSqlLabel,
  variant = 'bar',
  className
}: EditorActionBarProps) {
  const { t } = useTranslation()
  const isDirty = dirtyCount > 0

  if (variant === 'header') {
    return (
      <div data-testid="editor-action-bar" className={cn('flex shrink-0 items-center gap-2', className)}>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          onClick={onReviewSql}
        >
          {reviewSqlLabel ?? t('itemEditor.reviewSql')}
        </Button>
        <Button
          type="button"
          variant="primary"
          size="sm"
          disabled={!canExecute || executing}
          onClick={onExecute}
          aria-label={executing ? t('itemEditor.executing') : t('itemEditor.execute')}
        >
          <span>{executing ? t('itemEditor.executing') : t('itemEditor.execute')}</span>
          {executeShortcut && <span className="kbd-chip kbd-chip-primary">{executeShortcut}</span>}
        </Button>
      </div>
    )
  }

  return (
    <div
      data-testid="editor-action-bar"
      className={cn('flex h-12 shrink-0 items-center gap-2 border-t border-line bg-surface px-3', className)}
    >
      <span className="flex min-w-0 items-center gap-1.5 text-body" role="status">
        {isDirty
          ? (
              <>
                <span aria-hidden="true" className="size-2 shrink-0 rounded-full bg-changed" />
                <span className="truncate font-medium text-fg">
                  {t('common.unsavedChanges.pendingChanges', { count: dirtyCount })}
                </span>
              </>
            )
          : (
              <>
                <CheckIcon className="size-4 shrink-0 text-success" aria-hidden="true" />
                <span className="truncate text-fg-disabled">{t('itemEditor.noChanges')}</span>
              </>
            )}
      </span>
      <span className="flex-1" />
      <Button
        type="button"
        variant="secondary"
        size="sm"
        disabled={!isDirty}
        onClick={onDiscard}
      >
        {t('common.unsavedChanges.discardChanges')}
      </Button>
      <Button
        type="button"
        variant="secondary"
        size="sm"
        onClick={onReviewSql}
      >
        {reviewSqlLabel ?? t('itemEditor.reviewSql')}
      </Button>
      <Button
        type="button"
        variant="primary"
        size="sm"
        disabled={!canExecute || executing}
        onClick={onExecute}
        aria-label={executing ? t('itemEditor.executing') : t('itemEditor.execute')}
      >
        <span>{executing ? t('itemEditor.executing') : t('itemEditor.execute')}</span>
        {executeShortcut && <span className="kbd-chip kbd-chip-primary">{executeShortcut}</span>}
      </Button>
    </div>
  )
}
