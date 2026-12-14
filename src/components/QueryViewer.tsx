import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { ReactComponent as CodeBracketsSvg } from '#/assets/code-brackets.svg'
import { Dialog } from '#/components/Dialog'
import { ReactComponent as CloseIcon } from '#/assets/x.svg'
import { ReactComponent as PlayIcon } from '#/assets/play.svg'
import { Scrollable } from '#/components/Scrollable'
import { SqlPreview } from '#/components/SqlPreview'
import * as Switch from '#/components/Switch'
import { CopyButton } from '#/components/CopyButton'
import { cn } from '#/utils/cn'

export type SqlMode = 'full' | 'batch'

export interface QueryViewerProps {
  sql: string
  sqlMode?: SqlMode
  onSqlModeChange?: (mode: SqlMode) => void
  dirtyCount: number
  canExecute: boolean
  executingSql: boolean
  onCopy: () => void
  onExecute: () => void
  title?: string
  triggerClassName?: string
  footerStart?: ReactNode
}

function QueryIcon({ className }: { className?: string }) {
  return <CodeBracketsSvg className={className} aria-hidden="true" />
}

const primaryButtonClass = 'flex h-9 items-center gap-2 rounded-md bg-(--button-primary-background) px-3.5 text-[13px] font-semibold text-(--button-primary-foreground) transition-colors hover:bg-(--button-primary-hover-background) focus-visible:ring-2 focus-visible:ring-accent/40 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-40'

export function QueryViewer({
  sql,
  sqlMode = 'full',
  onSqlModeChange,
  dirtyCount,
  canExecute,
  executingSql,
  onCopy,
  onExecute,
  title,
  triggerClassName,
  footerStart
}: QueryViewerProps) {
  const { t } = useTranslation()
  const hasPending = dirtyCount > 0
  const resolvedTitle = title ?? t('sqlQuery.viewerTitle')

  return (
    <Dialog.Root>
      <Dialog.Trigger asChild>
        <button
          type="button"
          aria-label={hasPending ? `${resolvedTitle} (${t('common.unsavedChanges.pendingChanges', { count: dirtyCount })})` : resolvedTitle}
          className={cn(
            'flex h-10 items-center gap-2 rounded-md border px-3 text-body font-medium transition-colors focus-visible:ring-2 focus-visible:ring-accent/40 focus-visible:outline-none',
            triggerClassName,
            hasPending
              ? 'border-[#FFB020]/50 bg-[#FFB020]/10 text-[#FFB020] hover:bg-[#FFB020]/20'
              : 'border-(--input-border-color) bg-(--input-background) text-text-muted hover:bg-(--button-ghost-hover-background) hover:text-(--color-workbench-foreground)'
          )}
        >
          <QueryIcon className="size-4" />
          <span>{resolvedTitle}</span>
          {hasPending
            ? (
                <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-[#FFB020] px-1.5 text-caption font-bold text-[#1a1408] tabular-nums">
                  {dirtyCount}
                </span>
              )
            : null}
        </button>
      </Dialog.Trigger>

      <Dialog.Overlay />

      <Dialog.Content className="max-w-3xl">
        <div className="flex items-center justify-between gap-4 border-b border-(--input-border-color) px-5 py-4">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-(--input-border-color) bg-(--input-background) text-text-muted">
              <QueryIcon className="size-4" />
            </span>
            <div className="min-w-0">
              <Dialog.Title className="text-[15px] leading-5 font-semibold text-(--color-workbench-foreground)">
                {resolvedTitle}
              </Dialog.Title>
              {hasPending
                ? (
                    <p className="mt-0.5 text-[11.5px] leading-4 font-medium text-warning">
                      {t('common.unsavedChanges.pendingChanges', { count: dirtyCount })}
                    </p>
                  )
                : (
                    <p className="mt-0.5 text-[11.5px] leading-4 text-text-muted">
                      {t('sqlQuery.viewerDescription')}
                    </p>
                  )}
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {onSqlModeChange && (
              <>
                <span className="hidden text-[12.5px] font-medium text-text-muted sm:inline">{t('sqlQuery.fullSql')}</span>
                <Switch.Root
                  id="full-sql"
                  checked={sqlMode === 'full'}
                  onCheckedChange={(checked) => onSqlModeChange(checked ? 'full' : 'batch')}
                  aria-label={t('sqlQuery.fullSql')}
                >
                  <Switch.Thumb />
                </Switch.Root>
              </>
            )}
            <Dialog.Close
              aria-label={t('sqlQuery.close')}
              className="inline-flex size-9 items-center justify-center rounded-md text-text-muted transition-colors hover:bg-(--button-ghost-hover-background) hover:text-(--color-workbench-foreground) focus-visible:ring-2 focus-visible:ring-accent/40 focus-visible:outline-none"
            >
              <CloseIcon className="size-4" />
            </Dialog.Close>
          </div>
        </div>

        <Scrollable className="max-h-[55vh] px-5 py-4">
          <SqlPreview code={sql} wrap data-testid="query-builder-statement" />
        </Scrollable>

        <div className="flex items-center justify-between gap-3 border-t border-(--input-border-color) px-5 py-3">
          <div className="flex min-w-0 items-center gap-2 text-[11.5px] text-text-muted">
            {footerStart}
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <CopyButton
              value={sql}
              variant="outline"
              size="sm"
              label={t('sqlQuery.copySql')}
              copiedAriaLabel={t('sqlQuery.copySql')}
              disabled={!canExecute}
              copyAction={async () => {
                onCopy()
              }}
              className="h-9 gap-2 border-(--input-border-color) bg-(--input-background) px-3 text-body font-medium text-(--input-foreground) hover:bg-(--button-ghost-hover-background) hover:text-(--color-workbench-foreground)"
              iconClassName="size-4"
            >
              {t('sqlQuery.copySql')}
            </CopyButton>
            <button
              type="button"
              onClick={onExecute}
              disabled={!canExecute || executingSql}
              aria-label={t('sqlQuery.executeAria')}
              className={primaryButtonClass}
            >
              <PlayIcon className="size-4" />
              <span>{executingSql ? t('sqlQuery.executing') : t('itemEditor.execute')}</span>
            </button>
          </div>
        </div>
      </Dialog.Content>
    </Dialog.Root>
  )
}

export const QueryViewerPanel = QueryViewer

export default QueryViewer

export { useState as _useState }
