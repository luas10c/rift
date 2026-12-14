import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { ReactComponent as CopyIcon } from '#/assets/copy.svg'
import { ReactComponent as TrashIcon } from '#/assets/trash.svg'
import { Scrollable } from '#/components/Scrollable'
import { ItemEntryField } from '#/components/ItemEntryField'
import { MoneyField } from '#/components/MoneyField'
import { NumberField } from '#/components/NumberField'
import { ReferenceEntryField } from '#/components/ReferenceEntryField'
import { SelectField, type SelectFieldOption } from '#/components/SelectField'
import { SpellIdField } from '#/components/SpellIdField'
import { TextField } from '#/components/TextField'
import { cn } from '#/utils/cn'

import type { CreatureRow, UseCreatureRowsResult } from './use-creature-rows'

export interface CreatureColumn {
  key: string
  label: string
  widthClass?: string
  field?: 'number' | 'text' | 'item' | 'reference' | 'select' | 'spell' | 'money'
  options?: ReadonlyArray<SelectFieldOption>
  step?: number | string
  min?: number
  max?: number
  emphasis?: boolean
}

export type CreatureTabShellProps<R extends Record<string, string> & CreatureRow> = {
  title: string
  description: string
  emptyMessage: string
  tableLabel: string
  creatureEntry: number | null
  columns: ReadonlyArray<CreatureColumn>
  rows: Array<R>
  loading: boolean
  saving: boolean
  error: string | null
  dirty: boolean
  sql?: string
  onField: (id: string, key: string, value: string) => void
  onAddRow: () => void
  onDuplicateRow: (id: string) => void
  onDeleteRow: (id: string) => void
  onExecute?: () => void
  onSave?: () => void
  onCopy?: () => void
  onRetry: () => void
  singleRow?: boolean
  nullMessage?: { title: string, description: string }
  minTableWidthClass?: string
}

export function bindCreatureTabShell<R extends Record<string, string>>(
  tab: UseCreatureRowsResult<R>
) {
  return {
    rows: tab.rows,
    loading: tab.loading,
    saving: tab.saving,
    error: tab.error,
    dirty: tab.dirty,
    sql: tab.sql,
    onField: tab.updateField,
    onAddRow: tab.addRow,
    onDuplicateRow: tab.duplicateRow,
    onDeleteRow: tab.deleteRow,
    onExecute: () => void tab.save(),
    onRetry: tab.retry
  }
}

export function EntityTabEmptySelection({
  title,
  description
}: {
  title: string
  description: string
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 p-10 text-center">
      <p className="text-[14px] font-medium text-text-muted">{title}</p>
      <p className="max-w-md text-[12.5px] text-text-secondary">{description}</p>
    </div>
  )
}

export function EntityTabError({
  title,
  error,
  onRetry,
  className
}: {
  title: string
  error: string
  onRetry: () => void
  className?: string
}) {
  const { t } = useTranslation()
  return (
    <div className={cn('rounded-lg border border-red-500/30 bg-red-500/5 p-4', className)}>
      <p className="text-body font-medium text-red-400">
        {t('entityTabs.common.errorLoadingTitle', { title })}
      </p>
      <p className="mt-1 text-label break-all text-text-muted">{error}</p>
      <button
        type="button"
        onClick={onRetry}
        className="mt-2 rounded-md border border-(--input-border-color) bg-(--input-background) px-3 py-1.5 text-label text-text-muted transition-colors hover:text-(--color-workbench-foreground)"
      >
        {t('entityTabs.common.retry')}
      </button>
    </div>
  )
}

const iconButtonClass = 'flex size-8 items-center justify-center rounded-md text-text-muted transition-colors hover:bg-(--button-ghost-hover-background) focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40'

export function CreatureTabShell<R extends Record<string, string> & CreatureRow>({
  title,
  description,
  emptyMessage,
  tableLabel,
  creatureEntry,
  columns,
  rows,
  loading,
  error,
  dirty,
  onField,
  onAddRow,
  onDuplicateRow,
  onDeleteRow,
  onRetry,
  singleRow = false,
  nullMessage,
  minTableWidthClass
}: CreatureTabShellProps<R>): ReactNode {
  const { t } = useTranslation()

  if (creatureEntry === null) {
    return (
      <EntityTabEmptySelection
        title={nullMessage?.title ?? t('entityTabs.creature.defaultNullTitle', { title })}
        description={nullMessage?.description ?? t('entityTabs.common.unsavedDuplicatesNoRows')}
      />
    )
  }

  return (
    <div className="p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-[15px] font-semibold text-(--color-workbench-foreground)">{title}</h3>
          <p className="text-label text-text-secondary">
            {description}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {dirty && <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/40 bg-amber-500/10 px-2.5 py-1 text-caption font-medium text-amber-400">{t('entityTabs.common.unsavedChanges')}</span>}
        </div>
      </div>

      {loading && <p className="py-6 text-center text-body text-text-muted">{t('entityTabs.common.loading')}</p>}

      {!loading && error && <EntityTabError title={title} error={error} onRetry={onRetry} />}

      {!loading && !error && (
        <>
          {rows.length === 0
            ? singleRow
              ? (
                  <div className="rounded-lg border border-dashed border-(--input-border-color) p-6 text-center">
                    <button type="button" onClick={onAddRow} className="rounded-md border border-(--input-border-color) bg-(--input-background) px-3 py-1.5 text-body font-medium text-text-muted transition-colors hover:bg-(--button-ghost-hover-background) hover:text-(--color-workbench-foreground)">
                      {t('entityTabs.common.createRecord')}
                    </button>
                  </div>
                )
              : (
                  <p className="rounded-lg border border-dashed border-(--input-border-color) p-6 text-center text-body text-text-secondary">
                    {emptyMessage}
                  </p>
                )
            : (
                <Scrollable
                  orientation="both"
                  className="rounded-lg border border-(--input-border-color)"
                >
                  <table aria-label={tableLabel} className={`w-full table-fixed border-collapse text-body ${minTableWidthClass ?? ''}`}>
                    <colgroup>
                      {columns.map((col) => (
                        <col key={col.key} className={col.widthClass ?? 'w-[10%]'} />
                      ))}
                      {singleRow ? null : <col className="w-24" />}
                    </colgroup>
                    <thead>
                      <tr className="border-b border-(--input-border-color)">
                        {columns.map(({ key, label, widthClass }) => (
                          <th key={key} scope="col" title={label} className={cn('h-10 truncate px-2 text-left text-[12.5px] font-semibold tracking-wide text-text-muted', widthClass)}>
                            {label}
                          </th>
                        ))}
                        {singleRow ? null : <th scope="col" className="h-10 w-24"><span className="sr-only">{t('entityTabs.common.actions')}</span></th>}
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map((row) => (
                        <tr key={row._id} className="border-b border-[color-mix(in_srgb,var(--input-border-color)_55%,transparent)] last:border-0">
                          {columns.map(({ key, widthClass, label, field, options, step, min, max }) => {
                            const rawValue = row[key] ?? ''
                            const selectOptions = field === 'select' && options
                              ? (rawValue !== '' && !options.some((opt) => opt.value === rawValue)
                                  ? [...options, { value: rawValue, label: rawValue }]
                                  : options)
                              : []
                            return (
                              <td key={key} className={cn('px-2 py-1.5', widthClass)}>
                                {field === 'text'
                                  ? (
                                      <TextField
                                        value={rawValue}
                                        onChange={(event) => onField(row._id, key, event.target.value)}
                                        className="h-10 w-full"
                                        aria-label={label}
                                      />
                                    )
                                  : field === 'select'
                                    ? (
                                        <SelectField
                                          value={rawValue}
                                          onValueChange={(next) => onField(row._id, key, next)}
                                          options={[...selectOptions]}
                                          className="h-10 w-full"
                                          matchTriggerWidth
                                          aria-label={label}
                                        />
                                      )
                                    : field === 'item'
                                      ? (
                                          <ItemEntryField
                                            value={rawValue}
                                            onChange={(next) => onField(row._id, key, next)}
                                            className="h-10 w-full"
                                            ariaLabel={label}
                                          />
                                        )
                                      : field === 'reference'
                                        ? (
                                            <ReferenceEntryField
                                              value={rawValue}
                                              onChange={(next) => onField(row._id, key, next)}
                                              className="h-10 w-full"
                                              ariaLabel={label}
                                            />
                                          )
                                        : field === 'spell'
                                          ? (
                                              <SpellIdField
                                                value={rawValue}
                                                onChange={(next) => onField(row._id, key, next)}
                                                className="h-10 w-full"
                                                ariaLabel={label}
                                              />
                                            )
                                          : field === 'money'
                                            ? (
                                                <MoneyField
                                                  value={rawValue}
                                                  onChange={(next) => onField(row._id, key, next)}
                                                  className="h-10 w-full"
                                                  ariaLabel={label}
                                                />
                                              )
                                            : (
                                                <NumberField
                                                  value={rawValue}
                                                  onChange={(event) => onField(row._id, key, event.target.value)}
                                                  min={min}
                                                  max={max}
                                                  step={step ?? 'any'}
                                                  className="h-10 w-full"
                                                  aria-label={label}
                                                />
                                              )}
                              </td>
                            )
                          })}
                          {singleRow
                            ? null
                            : (
                                <td className="px-2 py-1.5 text-center whitespace-nowrap">
                                  <div className="flex items-center justify-center gap-1">
                                    <button type="button" aria-label={t('entityTabs.common.duplicateRow')} onClick={() => onDuplicateRow(row._id)} className={iconButtonClass}>
                                      <CopyIcon className="size-4" />
                                    </button>
                                    <button type="button" aria-label={t('entityTabs.common.removeRow')} onClick={() => onDeleteRow(row._id)} className={cn(iconButtonClass, 'hover:text-red-400')}>
                                      <TrashIcon className="size-4" />
                                    </button>
                                  </div>
                                </td>
                              )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </Scrollable>
              )}

          <div className="mt-4 flex flex-wrap items-center gap-2">
            {singleRow
              ? null
              : (
                  <button type="button" onClick={onAddRow} className="flex h-9 items-center gap-2 rounded-md border border-(--input-border-color) bg-(--input-background) px-3 text-body font-medium text-text-muted transition-colors hover:bg-(--button-ghost-hover-background) hover:text-(--color-workbench-foreground)">
                    {t('entityTabs.common.addRow')}
                  </button>
                )}
            {dirty && (
              <span className="text-label font-medium text-amber-400">
                {t('entityTabs.common.pendingReviewInQuery')}
              </span>
            )}
            {singleRow
              ? null
              : (
                  <span className="text-label text-text-muted">
                    {t('entityTabs.common.rowCount', { count: rows.length })}
                  </span>
                )}
          </div>
        </>
      )}
    </div>
  )
}
