import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import type { DraftEntityType } from '#/bridge/drafts'
import { ReactComponent as CodeBracketsSvg } from '#/assets/code-brackets.svg'
import { ReactComponent as PlayIcon } from '#/assets/play.svg'
import { Scrollable } from '#/components/Scrollable'
import { SqlPreview } from '#/components/SqlPreview'
import * as Switch from '#/components/Switch'
import { CopyButton } from '#/components/CopyButton'
import type { SqlMode } from '#/components/QueryViewer'
import {
  formatUnifiedEntitySql,
  useEntityQuerySections,
  type EntityQuerySection
} from '#/state/entity-query-registry'
import { cn } from '#/utils/cn'
import { copySqlWithFeedback, executeSqlWithFeedback } from '#/utils/execute-sql'

export interface EntityQueryTabProps {
  entityType: DraftEntityType
  mainSection: EntityQuerySection | null
  sqlMode: SqlMode
  onSqlModeChange: (mode: SqlMode) => void
  /** Disables the Full/Batch switch (e.g. forced Full SQL for a brand-new record). */
  modeSwitchDisabled?: boolean
  canExecuteMain?: boolean
  onExecuteMain?: () => Promise<void>
  onAfterExecute?: () => Promise<void> | void
}

const primaryButtonClass = 'flex h-9 items-center gap-2 rounded-md bg-(--button-primary-background) px-3.5 text-[13px] font-semibold text-(--button-primary-foreground) transition-colors hover:bg-(--button-primary-hover-background) focus-visible:ring-2 focus-visible:ring-accent/40 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-40'

export function EntityQueryTab({
  entityType,
  mainSection,
  sqlMode,
  onSqlModeChange,
  modeSwitchDisabled = false,
  canExecuteMain = true,
  onExecuteMain,
  onAfterExecute
}: EntityQueryTabProps) {
  const { t } = useTranslation()
  const subSections = useEntityQuerySections(entityType)
  const [selectedTable, setSelectedTable] = useState<string>('all')
  const [executing, setExecuting] = useState(false)

  const allSections: Array<EntityQuerySection> = [
    ...(mainSection && mainSection.statements.length > 0 ? [mainSection] : []),
    ...subSections
  ]

  const effectiveFilter = selectedTable !== 'all' && !allSections.some((s) => s.tabId === selectedTable)
    ? 'all'
    : selectedTable

  const visibleSections = effectiveFilter === 'all'
    ? allSections
    : allSections.filter((s) => s.tabId === effectiveFilter)

  const { sql, statements } = formatUnifiedEntitySql(visibleSections, sqlMode)
  const hasSql = statements.length > 0

  const includesMain = Boolean(mainSection && visibleSections.some((s) => s.tabId === mainSection.tabId))
  const canRun = hasSql && (!includesMain || canExecuteMain) && !executing

  const handleExecute = async () => {
    if (!canRun) return
    setExecuting(true)
    try {
      // If only the main template is modified and caller provided its own handler (e.g. for new/duplicate entity lifecycle), delegate cleanly.
      if (includesMain && visibleSections.length === 1 && onExecuteMain) {
        await onExecuteMain()
        return
      }

      const label = visibleSections.length === 1
        ? visibleSections[0].table
        : t('sqlQuery.modifiedTables', { count: visibleSections.length })
      const ok = await executeSqlWithFeedback(statements, label)
      if (ok) {
        for (const section of visibleSections) {
          await section.onCommitted?.()
        }
        await onAfterExecute?.()
      }
    } finally {
      setExecuting(false)
    }
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-(--input-border-color) bg-card px-4 py-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-(--input-border-color) bg-(--input-background) text-text-muted">
            <CodeBracketsSvg className="size-4" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h3 className="text-[14px] font-semibold text-(--color-workbench-foreground)">
              {t('sqlQuery.title')}
            </h3>
            <p className="text-label text-text-secondary">
              {allSections.length > 0
                ? `${t('sqlQuery.modifiedTables', { count: allSections.length })} · ${t('sqlQuery.commands', { count: statements.length })}`
                : t('sqlQuery.noPending')}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-2 rounded-md border border-(--input-border-color) bg-(--input-background) px-2.5 py-1.5">
            <span className="text-label font-medium text-text-muted">
              {sqlMode === 'batch' ? t('sqlQuery.modeBatch') : t('sqlQuery.modeFull')}
            </span>
            <Switch.Root
              size="sm"
              checked={sqlMode === 'batch'}
              disabled={modeSwitchDisabled}
              onCheckedChange={(checked) => onSqlModeChange(checked ? 'batch' : 'full')}
              aria-label={t('sqlQuery.modeSwitch')}
            />
          </div>

          <CopyButton
            value={sql}
            variant="outline"
            size="sm"
            disabled={!hasSql}
            copyAction={copySqlWithFeedback}
            className="h-9 gap-2 border-(--input-border-color) bg-(--input-background) px-3 text-body font-medium text-(--input-foreground) hover:bg-(--button-ghost-hover-background) hover:text-(--color-workbench-foreground)"
            iconClassName="size-3.5"
          >
            {t('sqlQuery.copySql')}
          </CopyButton>

          <button
            type="button"
            disabled={!canRun}
            onClick={() => void handleExecute()}
            className={primaryButtonClass}
          >
            <PlayIcon className="size-3.5" aria-hidden="true" />
            <span>{executing ? t('sqlQuery.executing') : visibleSections.length > 1 ? t('sqlQuery.executeAll') : t('sqlQuery.executeSql')}</span>
          </button>
        </div>
      </div>

      {allSections.length > 1 && (
        <div className="flex flex-wrap items-center gap-1.5 border-b border-(--input-border-color) bg-(--color-workbench-background)/40 px-4 py-2">
          <button
            type="button"
            onClick={() => setSelectedTable('all')}
            className={cn(
              'rounded-md border px-2.5 py-1 text-label font-medium transition-colors',
              effectiveFilter === 'all'
                ? 'border-accent/50 bg-accent/10 text-accent'
                : 'border-(--input-border-color) bg-(--input-background) text-text-muted hover:text-(--color-workbench-foreground)'
            )}
          >
            {t('sqlQuery.allTables', { count: allSections.length })}
          </button>
          {allSections.map((section) => (
            <button
              key={section.tabId}
              type="button"
              onClick={() => setSelectedTable(section.tabId)}
              className={cn(
                'rounded-md border px-2.5 py-1 font-mono text-label transition-colors',
                effectiveFilter === section.tabId
                  ? 'border-accent/50 bg-accent/10 text-accent'
                  : 'border-(--input-border-color) bg-(--input-background) text-text-muted hover:text-(--color-workbench-foreground)'
              )}
            >
              {section.table}
            </button>
          ))}
        </div>
      )}

      <div className="min-h-0 flex-1 p-4">
        {hasSql
          ? (
              <Scrollable className="max-h-[60vh] rounded-lg border border-(--input-border-color) bg-(--input-background) p-4">
                <SqlPreview code={sql} wrap />
              </Scrollable>
            )
          : (
              <div className="flex flex-col items-center justify-center gap-1.5 rounded-lg border border-dashed border-(--input-border-color) py-14 text-center">
                <CodeBracketsSvg className="size-7 text-text-muted/50" aria-hidden="true" />
                <p className="text-[13.5px] font-medium text-text-muted">
                  {t('sqlQuery.noQueryTitle')}
                </p>
                <p className="max-w-md text-label text-text-secondary">
                  {t('sqlQuery.noQueryDescription')}
                </p>
              </div>
            )}
      </div>
    </div>
  )
}
