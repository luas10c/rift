import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { ReactComponent as CopyIcon } from '#/assets/copy.svg'
import { ReactComponent as PlusIcon } from '#/assets/plus.svg'
import { BitmaskField } from '#/components/BitmaskField'
import { RepeatableGroup } from '#/components/RepeatableGroup'
import { Scrollable } from '#/components/Scrollable'
import { EntityTabEmptySelection, EntityTabError } from '#/components/CreatureTabs/CreatureTabShell'
import { useCreatureRows, type CreatureRow } from '#/components/CreatureTabs/use-creature-rows'
import type { DraftEntityType } from '#/bridge/drafts'
import type { ConditionScope } from '#/utils/conditions-sql'
import { NumberField } from '#/components/NumberField'
import { QueryViewer } from '#/components/QueryViewer'
import { SelectField, type SelectFieldOption } from '#/components/SelectField'
import * as Switch from '#/components/Switch'
import { TextField } from '#/components/TextField'
import { cn } from '#/utils/cn'
import { DEFAULT_ENGINE, normalizeEngine, useEngineDefinitions } from '#/engines'
import { useActiveConnection } from '#/state/connection'
import { copySqlWithFeedback } from '#/utils/execute-sql'
import {
  SMART_ACTIONS,
  SMART_EVENTS,
  SMART_TARGETS,
  generateSmartAiComment,
  getSmartActionMeta,
  getSmartEventMeta,
  getSmartTargetMeta,
  getTimedActionListIds,
  getWaypointPathIds,
  summarizeSmartAiRow
} from '#/utils/smartai-catalog'
import {
  SMART_AI_SOURCE_META,
  createEmptySmartAiRow,
  invalidSmartAiRows,
  mapSmartAiRow,
  nextSmartAiId,
  smartAiFullSyncStatementsForType,
  smartAiSelectSql,
  type SmartAiRow,
  type SmartAiSourceType
} from '#/utils/smartai-sql'

export interface SmartAiEditorProps {
  sourceType: SmartAiSourceType
  entry: number | null
  entityName?: string
  dirtyScope?: { editor: DraftEntityType, tabId?: string }
  onOpenFullEditor?: (sourceType: SmartAiSourceType, entry: number) => void
  onOpenActionList?: (actionListId: number) => void
  onOpenWaypoint?: (pathId: number) => void
  onOpenConditions?: (scope: ConditionScope) => void
  nullMessage?: { title: string, description: string }
}

const EVENT_OPTIONS: SelectFieldOption[] = SMART_EVENTS.map((ev) => ({
  value: String(ev.id),
  label: `${ev.id} · ${ev.name} — ${ev.description}`
}))

const ACTION_OPTIONS: SelectFieldOption[] = SMART_ACTIONS.map((act) => ({
  value: String(act.id),
  label: `${act.id} · ${act.name} — ${act.description}`
}))

const TARGET_OPTIONS: SelectFieldOption[] = SMART_TARGETS.map((tgt) => ({
  value: String(tgt.id),
  label: `${tgt.id} · ${tgt.name} — ${tgt.description}`
}))

function optionsWithFallback(base: SelectFieldOption[], rawValue: string, prefix: string): SelectFieldOption[] {
  const val = rawValue.trim() || '0'
  if (base.some((opt) => opt.value === val)) return base
  return [{ value: val, label: `${val} · ${prefix} #${val}` }, ...base]
}

const FIELD_LABEL_CLASS = 'mb-1 block text-[11.5px] font-medium text-text-muted'

function ParamGrid({
  keys,
  labels,
  row,
  showAll,
  onChange
}: {
  keys: ReadonlyArray<keyof SmartAiRow>
  labels?: ReadonlyArray<string | undefined>
  row: SmartAiRow & CreatureRow
  showAll: boolean
  onChange: (key: string, value: string) => void
}) {
  const visibleEntries = keys
    .map((key, idx) => ({
      key,
      index: idx + 1,
      label: labels?.[idx],
      value: row[key] ?? '0'
    }))
    .filter((item) => showAll || Boolean(item.label) || (item.value.trim() !== '' && item.value.trim() !== '0'))

  if (visibleEntries.length === 0) {
    return (
      <p className="text-label text-text-secondary">
        Nenhum parâmetro adicional exigido para este tipo.
      </p>
    )
  }

  return (
    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
      {visibleEntries.map((item) => {
        const displayLabel = item.label ? `${item.label} (Param${item.index})` : `Param${item.index}`
        return (
          <div key={item.key}>
            <label className={FIELD_LABEL_CLASS}>{displayLabel}</label>
            <NumberField
              value={item.value}
              onChange={(event) => onChange(item.key, event.target.value)}
              aria-label={displayLabel}
              className="h-9"
            />
          </div>
        )
      })}
    </div>
  )
}

function TypeSelectorRow({
  label,
  value,
  options,
  fallbackPrefix,
  description,
  onChange
}: {
  label: string
  value: string
  options: SelectFieldOption[]
  fallbackPrefix: string
  description?: string
  onChange: (nextValue: string) => void
}) {
  const selectOptions = (optionsWithFallback(options, value, fallbackPrefix))

  return (
    <div className="space-y-1.5">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <div className="min-w-0 flex-1">
          <SelectField
            searchable
            size="sm"
            value={value.trim() || '0'}
            options={selectOptions}
            onValueChange={onChange}
            aria-label={label}
            matchTriggerWidth
            className="h-9 w-full"
          />
        </div>
        <div className="w-28 shrink-0">
          <NumberField
            value={value}
            onChange={(event) => onChange(event.target.value)}
            aria-label={`${label} ID`}
            className="h-9"
          />
        </div>
      </div>
      {description && (
        <p className="text-[11.5px] text-text-secondary">{description}</p>
      )}
    </div>
  )
}

function SmartAiEditorInner({
  sourceType,
  entry,
  entityName,
  dirtyScope,
  onOpenFullEditor,
  onOpenActionList,
  onOpenWaypoint,
  onOpenConditions
}: Omit<SmartAiEditorProps, 'entry' | 'nullMessage'> & { entry: number }) {
  const activeConnection = useActiveConnection()
  const engine = normalizeEngine(activeConnection.engine ?? DEFAULT_ENGINE)
  const defs = useEngineDefinitions(engine)
  const [selectedRowId, setSelectedRowId] = useState<string>('')
  const [showAllParams, setShowAllParams] = useState(false)
  const [ensureAiName, setEnsureAiName] = useState(false)

  const { t } = useTranslation()
  const sourceMeta = SMART_AI_SOURCE_META[sourceType]
  const selectSql = (smartAiSelectSql(sourceType, engine))

  const tab = useCreatureRows<SmartAiRow>(entry, {
    query: selectSql,
    mapRow: (row) => mapSmartAiRow(row, engine),
    validate: (rows) => invalidSmartAiRows(rows),
    buildStatements: (targetEntry, rows) =>
      smartAiFullSyncStatementsForType(sourceType, targetEntry, rows, { ensureAiName, engine }),
    feedbackLabel: 'smart_scripts',
    dirtyScope,
    createRow: (rows) => ({
      ...createEmptySmartAiRow(sourceType, rows),
      entryorguid: String(entry),
      id: nextSmartAiId(rows)
    })
  })

  const effectiveSelectedId = tab.rows.length === 0
    ? ''
    : selectedRowId && tab.rows.some((row) => row._id === selectedRowId)
      ? selectedRowId
      : tab.rows[0]._id

  const selectedRow = (tab.rows.find((row) => row._id === effectiveSelectedId) ?? null)

  const previewSql = (smartAiFullSyncStatementsForType(
    sourceType,
    entry,
    tab.rows.map((row) => Object.fromEntries(Object.entries(row).filter(([k]) => k !== '_id')) as SmartAiRow),
    { ensureAiName, engine }
  ).join('\n'))

  const handleAddStep = () => {
    tab.addRow()
  }

  const eventMeta = selectedRow ? getSmartEventMeta(selectedRow.event_type) : undefined
  const actionMeta = selectedRow ? getSmartActionMeta(selectedRow.action_type) : undefined
  const targetMeta = selectedRow ? getSmartTargetMeta(selectedRow.target_type) : undefined
  const actionListIds = selectedRow ? getTimedActionListIds(selectedRow) : []
  const waypointIds = selectedRow ? getWaypointPathIds(selectedRow) : []
  const hasNonZeroCoords = selectedRow
    ? ['target_x', 'target_y', 'target_z', 'target_o'].some((k) => {
        const val = String(selectedRow[k as keyof SmartAiRow]).trim()
        return val !== '' && val !== '0'
      })
    : false
  const showCoordinates = showAllParams || Boolean(targetMeta?.usesCoordinates) || hasNonZeroCoords

  return (
    <div className="space-y-4 p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-[15px] font-semibold text-(--color-workbench-foreground)">
              smart_scripts
            </h3>
            <span className="rounded border border-primary-dark/40 bg-primary-dark/25 px-2 py-0.5 font-mono text-micro font-medium text-accent">
              source_type =
              {' '}
              {sourceType}
              {' '}
              (
              {sourceMeta.label}
              )
            </span>
            <span className="rounded border border-(--input-border-color) bg-(--input-background) px-2 py-0.5 font-mono text-micro text-text-muted">
              {entry < 0 ? `GUID ${entry}` : `Entry ${entry}`}
            </span>
            {tab.dirty && (
              <span className="inline-flex items-center rounded-full border border-amber-500/40 bg-amber-500/10 px-2.5 py-0.5 text-caption font-medium text-amber-400">
                {t('smartAiEditor.unsavedChanges')}
              </span>
            )}
          </div>
          <p className="mt-1 text-label text-text-secondary">
            {t(`smartAiEditor.sources.${sourceType}`)}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {sourceMeta.aiName && entry > 0 && (
            <label className="flex cursor-pointer items-center gap-2 rounded-md border border-(--input-border-color) bg-(--input-background) px-2.5 py-1.5 text-label text-text-muted">
              <Switch.Root
                aria-label={t('smartAiEditor.ensureAiNameAria', { aiName: sourceMeta.aiName })}
                checked={ensureAiName}
                onCheckedChange={(checked) => setEnsureAiName(Boolean(checked))}
              >
                <Switch.Thumb />
              </Switch.Root>
              <span>
                {t('smartAiEditor.setAiName')}
                {' '}
                <code className="font-mono text-accent">{sourceMeta.aiName}</code>
              </span>
            </label>
          )}
          {onOpenFullEditor && (
            <button
              type="button"
              onClick={() => onOpenFullEditor(sourceType, entry)}
              className="flex h-8 items-center gap-1.5 rounded-md border border-(--input-border-color) bg-(--input-background) px-3 text-[12.5px] font-medium text-text-muted transition-colors hover:border-accent/40 hover:text-accent"
            >
              {t('smartAiEditor.openFullEditor')}
            </button>
          )}
        </div>
      </div>

      {tab.loading && (
        <p className="py-6 text-center text-body text-text-muted">{t('smartAiEditor.loading')}</p>
      )}

      {!tab.loading && tab.error && (
        <EntityTabError title="smart_scripts" error={tab.error} onRetry={tab.retry} />
      )}

      {!tab.loading && !tab.error && (
        <>
          {tab.rows.length === 0
            ? (
                <div className="rounded-xl border border-dashed border-(--input-border-color) p-8 text-center">
                  <p className="text-[13.5px] font-medium text-(--color-workbench-foreground)">
                    {t('smartAiEditor.emptyTitle', { type: sourceMeta.shortLabel, entry })}
                  </p>
                  <p className="mt-1 text-label text-text-secondary">
                    {t('smartAiEditor.emptyDesc')}
                  </p>
                  <button
                    type="button"
                    onClick={handleAddStep}
                    className="mt-4 inline-flex h-9 items-center gap-1.5 rounded-md bg-(--button-primary-background) px-3.5 text-body font-medium text-(--button-primary-foreground) transition-colors hover:bg-(--button-primary-hover-background)"
                  >
                    <PlusIcon className="size-4" />
                    {t('smartAiEditor.addFirstStep')}
                  </button>
                </div>
              )
            : (
                <div className="grid grid-cols-1 gap-4 lg:grid-cols-[290px_minmax(0,1fr)]">
                  <div className="flex flex-col overflow-hidden rounded-xl border border-(--input-border-color) bg-card">
                    <div className="flex items-center justify-between border-b border-(--input-border-color) px-3 py-2.5">
                      <span className="text-caption font-semibold tracking-wider text-text-muted uppercase">
                        {t('smartAiEditor.stepsCount', { count: tab.rows.length })}
                      </span>
                    </div>
                    <Scrollable className="max-h-140 p-2">
                      <RepeatableGroup
                        count={tab.rows.length}
                        max={Math.max(tab.rows.length + 1, 50)}
                        addLabel={t('smartAiEditor.newStep')}
                        onAdd={handleAddStep}
                        onReorder={(fromIndex, toIndex) => tab.reorderRows(fromIndex, toIndex, 'id')}
                        onRemove={(index) => {
                          const target = tab.rows[index]
                          if (target) tab.deleteRow(target._id)
                        }}
                        showRemove={() => true}
                        removeLabel={(index) => t('smartAiEditor.removeStepAria', { id: tab.rows[index]?.id ?? index })}
                        renderRow={(index) => {
                          const row = tab.rows[index]
                          if (!row) return null
                          const isSelected = row._id === effectiveSelectedId
                          const summary = summarizeSmartAiRow(row)
                          const linkNum = Number(row.link)
                          return (
                            <div
                              className={cn(
                                'group flex items-start gap-2 rounded-lg border px-3 py-2.5 pr-9 transition-colors',
                                isSelected
                                  ? 'border-accent/40 bg-accent/10'
                                  : 'border-(--input-border-color)/60 hover:bg-(--input-background)'
                              )}
                            >
                              <button
                                type="button"
                                onClick={() => setSelectedRowId(row._id)}
                                className="min-w-0 flex-1 text-left focus-visible:outline-none"
                              >
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span
                                    className={cn(
                                      'rounded px-1.5 py-0.5 font-mono text-caption font-semibold',
                                      isSelected
                                        ? 'bg-accent text-black'
                                        : 'bg-primary-dark/35 text-text-muted'
                                    )}
                                  >
                                    {`#${row.id || '0'}`}
                                  </span>
                                  {Number.isFinite(linkNum) && linkNum > 0 && (
                                    <span className="rounded border border-sky-500/35 bg-sky-500/10 px-1.5 py-0.5 font-mono text-[10.5px] text-sky-400">
                                      {`Link → #${linkNum}`}
                                    </span>
                                  )}
                                  <span className="truncate font-mono text-caption text-text-secondary">
                                    {`${row.event_chance || '100'}%`}
                                  </span>
                                </div>
                                <p className="mt-1 truncate text-label font-medium text-(--color-workbench-foreground)">
                                  {summary.eventLabel}
                                </p>
                                <p className="truncate text-[11.5px] text-accent">
                                  →
                                  {' '}
                                  {summary.actionLabel}
                                </p>
                                <p className="truncate text-caption text-text-muted">
                                  ↳
                                  {' '}
                                  {summary.targetLabel}
                                </p>
                                {row.comment && (
                                  <p className="mt-1 truncate text-caption text-text-secondary italic">
                                    {row.comment}
                                  </p>
                                )}
                              </button>
                              <button
                                type="button"
                                aria-label={t('smartAiEditor.duplicateStepAria', { id: row.id })}
                                onClick={() => tab.duplicateRow(row._id)}
                                className="flex size-6 shrink-0 items-center justify-center rounded text-text-muted opacity-70 transition-all group-hover:opacity-100 hover:bg-(--button-ghost-hover-background) hover:text-(--color-workbench-foreground)"
                              >
                                <CopyIcon className="size-3.5" />
                              </button>
                            </div>
                          )
                        }}
                      />
                    </Scrollable>
                  </div>

                  {selectedRow && (
                    <div className="space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-(--input-border-color) bg-card px-4 py-2.5">
                        <span className="text-[12.5px] font-semibold text-(--color-workbench-foreground)">
                          {t('smartAiEditor.editingStep', { id: selectedRow.id || '0' })}
                        </span>
                        <label className="flex cursor-pointer items-center gap-2 text-label text-text-muted">
                          <Switch.Root
                            aria-label={t('smartAiEditor.showAllParamsAria')}
                            checked={showAllParams}
                            onCheckedChange={(checked) => setShowAllParams(Boolean(checked))}
                          >
                            <Switch.Thumb />
                          </Switch.Root>
                          <span>{t('smartAiEditor.showAllParams')}</span>
                        </label>
                      </div>

                      <section className="rounded-xl border border-(--input-border-color) bg-card p-4">
                        <h4 className="mb-3 text-caption font-semibold tracking-wider text-text-muted uppercase">
                          {t('smartAiEditor.sectionControl')}
                        </h4>
                        <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
                          <div>
                            <label className={FIELD_LABEL_CLASS}>ID</label>
                            <NumberField
                              value={selectedRow.id}
                              min={0}
                              onChange={(event) => tab.updateField(selectedRow._id, 'id', event.target.value)}
                              aria-label="ID"
                              className="h-9"
                            />
                          </div>
                          <div>
                            <label className={FIELD_LABEL_CLASS}>{t('smartAiEditor.linkLabel')}</label>
                            <NumberField
                              value={selectedRow.link}
                              min={0}
                              onChange={(event) => tab.updateField(selectedRow._id, 'link', event.target.value)}
                              aria-label={t('smartAiEditor.linkLabel')}
                              className="h-9"
                            />
                          </div>
                          <div>
                            <label className={FIELD_LABEL_CLASS}>{t('smartAiEditor.phaseMask')}</label>
                            <NumberField
                              value={selectedRow.event_phase_mask}
                              min={0}
                              onChange={(event) => tab.updateField(selectedRow._id, 'event_phase_mask', event.target.value)}
                              aria-label={t('smartAiEditor.phaseMask')}
                              className="h-9"
                            />
                          </div>
                          <div>
                            <label className={FIELD_LABEL_CLASS}>{t('smartAiEditor.chance')}</label>
                            <NumberField
                              value={selectedRow.event_chance}
                              min={0}
                              max={100}
                              onChange={(event) => tab.updateField(selectedRow._id, 'event_chance', event.target.value)}
                              aria-label={t('smartAiEditor.chance')}
                              className="h-9"
                            />
                          </div>
                          <div>
                            <label className={FIELD_LABEL_CLASS}>{t('smartAiEditor.eventFlags')}</label>
                            <BitmaskField
                              flags={defs.bitmaskFlags('smartEventFlags')}
                              value={Number(selectedRow.event_flags) || 0}
                              onValueChange={(value) => tab.updateField(selectedRow._id, 'event_flags', String(value))}
                              dialogTitle={t('smartAiEditor.eventFlags')}
                              format="decimal"
                              aria-label={t('smartAiEditor.eventFlags')}
                            />
                          </div>
                        </div>
                        <div className="mt-3">
                          <label className={FIELD_LABEL_CLASS}>{t('smartAiEditor.comment')}</label>
                          <div className="flex gap-2">
                            <TextField
                              value={selectedRow.comment}
                              placeholder={t('smartAiEditor.commentPlaceholder')}
                              onChange={(event) => tab.updateField(selectedRow._id, 'comment', event.target.value)}
                              aria-label={t('smartAiEditor.comment')}
                              className="h-9 flex-1"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                const generated = generateSmartAiComment(
                                  entityName || `${sourceMeta.shortLabel} #${entry}`,
                                  selectedRow
                                )
                                tab.updateField(selectedRow._id, 'comment', generated)
                              }}
                              className="h-9 shrink-0 rounded-md border border-(--input-border-color) bg-(--input-background) px-3 text-label font-medium text-text-muted transition-colors hover:border-accent/40 hover:text-accent"
                            >
                              {t('smartAiEditor.generateComment')}
                            </button>
                          </div>
                        </div>
                      </section>

                      <section className="rounded-xl border border-(--input-border-color) bg-card p-4">
                        <h4 className="mb-3 text-caption font-semibold tracking-wider text-text-muted uppercase">
                          {t('smartAiEditor.sectionEvent')}
                        </h4>
                        <TypeSelectorRow
                          label={t('smartAiEditor.eventType')}
                          value={selectedRow.event_type}
                          options={EVENT_OPTIONS}
                          fallbackPrefix="EVENT"
                          description={eventMeta?.description}
                          onChange={(nextValue) => tab.updateField(selectedRow._id, 'event_type', nextValue)}
                        />
                        <div className="mt-3">
                          <ParamGrid
                            keys={['event_param1', 'event_param2', 'event_param3', 'event_param4', 'event_param5', 'event_param6']}
                            labels={eventMeta?.paramLabels}
                            row={selectedRow}
                            showAll={showAllParams}
                            onChange={(key, value) => tab.updateField(selectedRow._id, key, value)}
                          />
                        </div>
                      </section>

                      <section className="rounded-xl border border-(--input-border-color) bg-card p-4">
                        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                          <h4 className="text-caption font-semibold tracking-wider text-text-muted uppercase">
                            {t('smartAiEditor.sectionAction')}
                          </h4>
                          {((onOpenActionList && actionListIds.length > 0) || (onOpenWaypoint && waypointIds.length > 0) || onOpenConditions) && (
                            <div className="flex flex-wrap gap-1.5">
                              {onOpenActionList && actionListIds.map((actionListId) => (
                                <button
                                  key={actionListId}
                                  type="button"
                                  onClick={() => onOpenActionList(actionListId)}
                                  className="rounded-md border border-accent/40 bg-accent/10 px-2.5 py-1 text-[11.5px] font-medium text-accent transition-colors hover:bg-accent/20"
                                >
                                  {t('smartAiEditor.editActionList', { id: actionListId })}
                                </button>
                              ))}
                              {onOpenWaypoint && waypointIds.map((waypointId) => (
                                <button
                                  key={`wp-${waypointId}`}
                                  type="button"
                                  onClick={() => onOpenWaypoint(waypointId)}
                                  className="rounded-md border border-accent/40 bg-accent/10 px-2.5 py-1 text-[11.5px] font-medium text-accent transition-colors hover:bg-accent/20"
                                >
                                  {t('smartAiEditor.editWaypoint', { id: waypointId })}
                                </button>
                              ))}
                              {onOpenConditions && (
                                <button
                                  type="button"
                                  onClick={() => onOpenConditions({
                                    sourceType: 22,
                                    sourceGroup: (Number(selectedRow.id) || 0) + 1,
                                    sourceEntry: entry,
                                    sourceId: sourceType
                                  })}
                                  className="rounded-md border border-(--input-border-color) bg-(--input-background) px-2.5 py-1 text-[11.5px] font-medium text-text-muted transition-colors hover:border-accent/45 hover:text-accent"
                                >
                                  {t('smartAiEditor.conditionsStep', { id: selectedRow.id })}
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                        <TypeSelectorRow
                          label={t('smartAiEditor.actionType')}
                          value={selectedRow.action_type}
                          options={ACTION_OPTIONS}
                          fallbackPrefix="ACTION"
                          description={actionMeta?.description}
                          onChange={(nextValue) => tab.updateField(selectedRow._id, 'action_type', nextValue)}
                        />
                        <div className="mt-3">
                          <ParamGrid
                            keys={['action_param1', 'action_param2', 'action_param3', 'action_param4', 'action_param5', 'action_param6']}
                            labels={actionMeta?.paramLabels}
                            row={selectedRow}
                            showAll={showAllParams}
                            onChange={(key, value) => tab.updateField(selectedRow._id, key, value)}
                          />
                        </div>
                      </section>

                      <section className="rounded-xl border border-(--input-border-color) bg-card p-4">
                        <h4 className="mb-3 text-caption font-semibold tracking-wider text-text-muted uppercase">
                          {t('smartAiEditor.sectionTarget')}
                        </h4>
                        <TypeSelectorRow
                          label={t('smartAiEditor.targetType')}
                          value={selectedRow.target_type}
                          options={TARGET_OPTIONS}
                          fallbackPrefix="TARGET"
                          description={targetMeta?.description}
                          onChange={(nextValue) => tab.updateField(selectedRow._id, 'target_type', nextValue)}
                        />
                        <div className="mt-3">
                          <ParamGrid
                            keys={['target_param1', 'target_param2', 'target_param3', 'target_param4']}
                            labels={targetMeta?.paramLabels}
                            row={selectedRow}
                            showAll={showAllParams}
                            onChange={(key, value) => tab.updateField(selectedRow._id, key, value)}
                          />
                        </div>
                        {showCoordinates && (
                          <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                            {(['target_x', 'target_y', 'target_z', 'target_o'] as const).map((coordKey) => (
                              <div key={coordKey}>
                                <label className={FIELD_LABEL_CLASS}>{coordKey.toUpperCase()}</label>
                                <NumberField
                                  value={selectedRow[coordKey]}
                                  step={coordKey === 'target_o' ? 0.01 : 0.1}
                                  onChange={(event) => tab.updateField(selectedRow._id, coordKey, event.target.value)}
                                  aria-label={coordKey}
                                  className="h-9"
                                />
                              </div>
                            ))}
                          </div>
                        )}
                      </section>
                    </div>
                  )}
                </div>
              )}

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleAddStep}
              className="flex h-9 items-center gap-2 rounded-md border border-(--input-border-color) bg-(--input-background) px-3 text-body font-medium text-text-muted transition-colors hover:bg-(--button-ghost-hover-background) hover:text-(--color-workbench-foreground)"
            >
              {t('smartAiEditor.addRow')}
            </button>
            <QueryViewer
              title="Query — smart_scripts"
              sql={previewSql}
              dirtyCount={tab.dirty ? 1 : 0}
              canExecute={tab.dirty && previewSql.trim().length > 0}
              executingSql={tab.saving}
              onCopy={() => void copySqlWithFeedback(previewSql)}
              onExecute={() => void tab.save()}
              triggerClassName="h-9"
            />
            {tab.dirty && (
              <span className="text-label font-medium text-amber-400">
                {t('smartAiEditor.pendingQueryHint')}
              </span>
            )}
            <span className="text-label text-text-muted">
              {tab.rows.length}
              {' '}
              {tab.rows.length === 1 ? t('smartAiEditor.stepSingular') : t('smartAiEditor.stepPlural')}
            </span>
          </div>
        </>
      )}
    </div>
  )
}

export function SmartAiEditor({
  sourceType,
  entry,
  entityName,
  dirtyScope,
  onOpenFullEditor,
  onOpenActionList,
  onOpenWaypoint,
  onOpenConditions,
  nullMessage
}: SmartAiEditorProps) {
  const { t } = useTranslation()
  if (entry === null) {
    const sourceMeta = SMART_AI_SOURCE_META[sourceType]
    return (
      <EntityTabEmptySelection
        title={nullMessage?.title ?? t('smartAiEditor.nullTitle', { type: sourceMeta.shortLabel })}
        description={nullMessage?.description ?? t('smartAiEditor.nullDesc')}
      />
    )
  }

  return (
    <SmartAiEditorInner
      key={`${sourceType}-${entry}`}
      sourceType={sourceType}
      entry={entry}
      entityName={entityName}
      dirtyScope={dirtyScope}
      onOpenFullEditor={onOpenFullEditor}
      onOpenActionList={onOpenActionList}
      onOpenWaypoint={onOpenWaypoint}
      onOpenConditions={onOpenConditions}
    />
  )
}
