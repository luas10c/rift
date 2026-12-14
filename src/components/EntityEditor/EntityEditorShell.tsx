import type { ComponentProps, ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { ReactComponent as ChevronDownIcon } from '#/assets/chevron-down.svg'
import { ReactComponent as ChevronUpIcon } from '#/assets/chevron-up.svg'
import { ReactComponent as KeyIcon } from '#/assets/key.svg'
import { EditorDraftActions } from '#/components/EditorDraftActions'
import { QueryViewer, type SqlMode } from '#/components/QueryViewer'
import { cn } from '#/utils/cn'

export function filterChipClass(active: boolean): string {
  return cn(
    'inline-flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-[12.5px] font-medium transition-colors focus-visible:ring-2 focus-visible:ring-accent/40 focus-visible:outline-none',
    active
      ? 'border-accent/50 bg-accent/10 text-accent'
      : 'border-(--input-border-color) bg-(--input-background) text-text-muted hover:border-(--input-focus-border-color) hover:text-(--color-workbench-foreground)'
  )
}

export interface EntityEditorHeaderProps {
  portrait: ReactNode
  entryValue: string
  showKeyIcon?: boolean
  title: ReactNode
  subtitle?: ReactNode
  meta: ReactNode
  draftActions: ComponentProps<typeof EditorDraftActions>
  sql: string
  sqlMode: SqlMode
  onSqlModeChange: (mode: SqlMode) => void
  dirtyCount: number
  canSubmitSql: boolean
  executingSql: boolean
  loading?: boolean
  onCopySql: () => void
  onExecuteSql: () => void
  onCollapse: () => void
  collapseAriaLabel?: string
}

export function EntityEditorHeader({
  portrait,
  entryValue,
  showKeyIcon = true,
  title,
  subtitle,
  meta,
  draftActions,
  sql,
  sqlMode,
  onSqlModeChange,
  dirtyCount,
  canSubmitSql,
  executingSql,
  loading = false,
  onCopySql,
  onExecuteSql,
  onCollapse,
  collapseAriaLabel
}: EntityEditorHeaderProps) {
  const { t } = useTranslation()
  const resolvedCollapseAriaLabel = collapseAriaLabel ?? t('form.collapsePanel')
  return (
    <div className="flex items-center justify-between gap-4 border-b border-[color-mix(in_srgb,var(--input-border-color)_55%,transparent)] px-4 py-3">
      <div className="flex min-w-0 items-center gap-4">
        {portrait}
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="text-body font-medium text-text-muted">
              Entry
              {' '}
              {entryValue}
            </span>
            {showKeyIcon && <KeyIcon className="size-3.5 text-text-muted" />}
          </div>
          <div className="mt-0.5 flex flex-wrap items-center gap-2.5">
            {title}
          </div>
          {subtitle}
          {meta}
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-2">
        <EditorDraftActions {...draftActions} />
        <QueryViewer
          sql={sql}
          sqlMode={sqlMode}
          onSqlModeChange={onSqlModeChange}
          dirtyCount={dirtyCount}
          canExecute={canSubmitSql && !loading}
          executingSql={executingSql}
          onCopy={onCopySql}
          onExecute={onExecuteSql}
        />
        {/* accessible name is the dynamic localized collapseAriaLabel */}
        <button
          type="button"
          aria-label={resolvedCollapseAriaLabel}
          onClick={onCollapse}
          className="flex size-10 items-center justify-center rounded-md text-text-muted transition-colors hover:bg-(--button-ghost-hover-background) hover:text-(--color-workbench-foreground) focus-visible:ring-2 focus-visible:ring-accent/40 focus-visible:outline-none"
        >
          <ChevronUpIcon className="size-5" />
        </button>
      </div>
    </div>
  )
}

export function CollapsedEditorBar({
  onExpand,
  draftActions,
  label,
  ariaLabel,
  className = 'mt-3'
}: {
  onExpand: () => void
  draftActions: ComponentProps<typeof EditorDraftActions>
  label?: string
  ariaLabel?: string
  className?: string
}) {
  const { t } = useTranslation()
  const resolvedLabel = label ?? t('form.expandEditorPanel')
  const resolvedAriaLabel = ariaLabel ?? t('form.expandPanel')
  return (
    <div className={cn('flex shrink-0 items-center gap-2', className)}>
      {/* accessible name is the dynamic localized ariaLabel/label */}
      <button
        type="button"
        aria-label={resolvedAriaLabel}
        onClick={onExpand}
        className="flex h-12 flex-1 items-center justify-center gap-2 rounded-xl border border-(--input-border-color) bg-card text-body font-medium text-text-muted transition-colors hover:border-(--input-focus-border-color)/40 hover:text-(--color-workbench-foreground)"
      >
        <ChevronDownIcon className="size-4" />
        {resolvedLabel}
      </button>
      <EditorDraftActions {...draftActions} />
    </div>
  )
}
