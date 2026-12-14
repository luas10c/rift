import { useEffect, useEffectEvent, useState } from 'react'

import * as Checkbox from '#/components/Checkbox'
import { ReactComponent as CopyIcon } from '#/assets/copy.svg'
import { ReactComponent as PlusIcon } from '#/assets/plus.svg'
import { RefreshButton } from '#/components/RefreshButton'
import { ReactComponent as TrashIcon } from '#/assets/trash.svg'
import { Scrollable } from '#/components/Scrollable'
import { executeQuery } from '#/bridge/database'
import type { DraftEntityType } from '#/bridge/drafts'
import { EntityTabEmptySelection, EntityTabError } from '#/components/CreatureTabs/CreatureTabShell'
import { NumberField } from '#/components/NumberField'
import { QueryViewer } from '#/components/QueryViewer'
import { SelectField, type SelectFieldOption } from '#/components/SelectField'
import { TextField } from '#/components/TextField'
import { useRegisterSubTabDirty } from '#/state/editor-dirty'
import { cn } from '#/utils/cn'
import {
  CONDITION_TYPES,
  getConditionSourceMeta,
  getConditionTypeMeta,
  summarizeConditionExpression
} from '#/utils/conditions-catalog'
import {
  conditionsFullSyncStatements,
  conditionsScopeSelectSql,
  createEmptyConditionRow,
  invalidConditionRows,
  mapConditionRow,
  resolveConditionsSchema,
  type ConditionRow,
  type ConditionScope
} from '#/utils/conditions-sql'
import { copySqlWithFeedback, executeSqlWithFeedback } from '#/utils/execute-sql'

export type ConditionsEditorProps = {
  scope: ConditionScope | null
  engine: string
  dirtyScope?: { editor: DraftEntityType, tabId?: string }
  onSaved?: () => void
  onOpenOwner?: (scope: ConditionScope) => void
}

const CONDITION_OPTIONS: SelectFieldOption[] = CONDITION_TYPES.map((c) => ({
  value: String(c.id),
  label: `${c.id} · ${c.name} — ${c.description}`
}))

const TARGET_OPTIONS: SelectFieldOption[] = [
  { value: '0', label: '0 · Invoker / Player' },
  { value: '1', label: '1 · Object / Target' }
]

function withFallbackOption(base: ReadonlyArray<SelectFieldOption>, rawValue: string, prefix: string): SelectFieldOption[] {
  const val = rawValue.trim() || '0'
  if (base.some((opt) => opt.value === val)) return [...base]
  return [{ value: val, label: `${val} · ${prefix} #${val}` }, ...base]
}

function serializeConditions(rows: ReadonlyArray<ConditionRow>): string {
  return JSON.stringify(rows.map((r) => [
    r.elseGroup,
    r.conditionType,
    r.conditionTarget,
    r.value1,
    r.value2,
    r.value3,
    r.negativeCondition,
    r.errorType,
    r.errorTextId,
    r.scriptName,
    r.comment,
    r.stringValue1
  ]))
}

function ConditionsEditorInner({
  scope,
  engine,
  dirtyScope,
  onSaved,
  onOpenOwner
}: ConditionsEditorProps & { scope: ConditionScope }) {
  const schema = (resolveConditionsSchema(engine))
  const sourceMeta = (getConditionSourceMeta(scope.sourceType))

  const [rows, setRows] = useState<ConditionRow[]>([])
  const [snapshot, setSnapshot] = useState('')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const loadData = async (
    targetEngine = engine,
    sourceType = scope.sourceType,
    sourceGroup = scope.sourceGroup,
    sourceEntry = scope.sourceEntry,
    sourceId = scope.sourceId
  ) => {
    setLoading(true)
    setError(null)
    try {
      const res = await executeQuery({
        query: conditionsScopeSelectSql(targetEngine),
        values: [sourceType, sourceGroup, sourceEntry, sourceId],
        limit: 200,
        source: 'conditions-load',
        internal: true
      })
      const mapped = res.rows.map((row) => mapConditionRow(row))
      setRows(mapped)
      setSnapshot(serializeConditions(mapped))
      setSelectedId(mapped[0]?._id ?? null)
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setLoading(false)
    }
  }

  const onLoadData = useEffectEvent(loadData)

  useEffect(() => {
    void onLoadData(engine, scope.sourceType, scope.sourceGroup, scope.sourceEntry, scope.sourceId)
  }, [engine, scope.sourceEntry, scope.sourceGroup, scope.sourceId, scope.sourceType])

  const dirty = (snapshot !== '' && serializeConditions(rows) !== snapshot)
  useRegisterSubTabDirty(dirtyScope?.editor, dirtyScope?.tabId ?? 'conditions', dirty)

  const invalid = (invalidConditionRows(rows))
  const statements = invalid.length > 0
    ? []
    : conditionsFullSyncStatements(scope, rows, engine)
  const sql = (statements.join('\n'))

  const selectedRow = (rows.find((r) => r._id === selectedId) ?? rows[0] ?? null)

  const groups = new Map<number, ConditionRow[]>()
  for (const row of rows) {
    const g = Number(row.elseGroup)
    const key = Number.isInteger(g) && g >= 0 ? g : 0
    const list = groups.get(key)
    if (list) list.push(row)
    else groups.set(key, [row])
  }
  const elseGroups = [...groups.entries()].sort((a, b) => a[0] - b[0])

  const handleAddRule = (elseGroup: number) => {
    const next = createEmptyConditionRow(scope, elseGroup)
    setRows((prev) => [...prev, next])
    setSelectedId(next._id)
  }

  const handleAddOrGroup = () => {
    const maxGroup = elseGroups.length > 0 ? elseGroups[elseGroups.length - 1][0] + 1 : 0
    handleAddRule(maxGroup)
  }

  const handleDuplicate = (row: ConditionRow) => {
    const copy: ConditionRow = {
      ...row,
      _id: `${row._id}-copy-${Date.now()}`
    }
    setRows((prev) => [...prev, copy])
    setSelectedId(copy._id)
  }

  const handleDelete = (id: string) => {
    setRows((prev) => {
      const next = prev.filter((r) => r._id !== id)
      if (selectedId === id) setSelectedId(next[0]?._id ?? null)
      return next
    })
  }

  const handleField = (id: string, key: keyof ConditionRow, value: string) => {
    setRows((prev) => prev.map((r) => (r._id === id ? { ...r, [key]: value } : r)))
  }

  const handleSave = async () => {
    if (statements.length === 0) return
    setSaving(true)
    try {
      const ok = await executeSqlWithFeedback(statements, 'Full SQL', 'conditions')
      if (ok) {
        setSnapshot(serializeConditions(rows))
        onSaved?.()
      }
    } finally {
      setSaving(false)
    }
  }

  if (loading) {
    return (
      <div className="p-4 text-body text-text-muted">
        Carregando regras de conditions…
      </div>
    )
  }

  if (error) {
    return <EntityTabError title="Erro ao carregar conditions" error={error} onRetry={() => void loadData()} />
  }

  const selectedMeta = selectedRow ? getConditionTypeMeta(selectedRow.conditionType) : undefined

  return (
    <div className="space-y-4 p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-[14px] font-semibold text-(--color-workbench-foreground)">
              {sourceMeta ? `${sourceMeta.id} · ${sourceMeta.name}` : `SourceType #${scope.sourceType}`}
            </h3>
            <span className="rounded-md border border-(--input-border-color) bg-(--input-background) px-2 py-0.5 font-mono text-caption text-text-muted">
              {`${sourceMeta?.groupLabel ?? 'Group'}=${scope.sourceGroup} · ${sourceMeta?.entryLabel ?? 'Entry'}=${scope.sourceEntry}${scope.sourceId !== 0 ? ` · ${sourceMeta?.idLabel ?? 'Id'}=${scope.sourceId}` : ''}`}
            </span>
          </div>
          {sourceMeta && (
            <p className="mt-0.5 text-label text-text-muted">
              {sourceMeta.description}
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onOpenOwner && (
            <button
              type="button"
              onClick={() => onOpenOwner(scope)}
              className="h-8 rounded-md border border-(--input-border-color) bg-(--input-background) px-2.5 text-label font-medium text-accent transition-colors hover:border-accent/45"
            >
              Abrir entidade origem
            </button>
          )}
          <button
            type="button"
            onClick={handleAddOrGroup}
            className="inline-flex h-8 items-center gap-1 rounded-md border border-(--input-border-color) bg-(--input-background) px-2.5 text-label font-medium text-text-muted transition-colors hover:text-(--color-workbench-foreground)"
          >
            <PlusIcon className="size-3.5" />
            Novo grupo OR
          </button>
          <RefreshButton
            aria-label="Recarregar conditions"
            refreshing={loading}
            onRefresh={() => void loadData()}
            className="flex size-8 items-center justify-center rounded-md border border-(--input-border-color) bg-(--input-background) text-text-muted transition-colors hover:text-(--color-workbench-foreground)"
            iconClassName="size-3.5"
          />
          <QueryViewer
            title={`Query — ${schema.table}`}
            sql={sql}
            dirtyCount={dirty && invalid.length === 0 ? 1 : 0}
            canExecute={dirty && statements.length > 0}
            executingSql={saving}
            onCopy={() => void copySqlWithFeedback(sql)}
            onExecute={() => void handleSave()}
            triggerClassName="h-8"
          />
        </div>
      </div>

      {rows.length === 0
        ? (
            <div className="rounded-xl border border-dashed border-(--input-border-color) p-6 text-center">
              <p className="text-body font-medium text-(--color-workbench-foreground)">
                Nenhuma condição definida para este alvo.
              </p>
              <p className="mt-1 text-label text-text-muted">
                Clique em &quot;Novo grupo OR&quot; para adicionar a primeira condição em
                {' '}
                <code className="font-mono">{schema.table}</code>
                .
              </p>
            </div>
          )
        : (
            <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(360px,1.15fr)]">
              <Scrollable className="max-h-128 space-y-3 pr-1">
                {elseGroups.map(([groupNum, groupRows], groupIndex) => (
                  <div key={groupNum} className="space-y-2">
                    {groupIndex > 0 && (
                      <div className="flex items-center gap-2 px-1">
                        <div className="h-px flex-1 bg-(--input-border-color)" />
                        <span className="rounded border border-amber-500/35 bg-amber-500/10 px-2 py-0.5 font-mono text-[10.5px] font-semibold text-amber-300">
                          OU (OR)
                        </span>
                        <div className="h-px flex-1 bg-(--input-border-color)" />
                      </div>
                    )}

                    <div className="overflow-hidden rounded-xl border border-(--input-border-color) bg-card">
                      <div className="flex items-center justify-between border-b border-(--input-border-color)/70 bg-background/40 px-3 py-1.5">
                        <span className="font-mono text-caption font-semibold text-text-muted uppercase">
                          {`ElseGroup ${groupNum} (AND)`}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleAddRule(groupNum)}
                          className="inline-flex items-center gap-1 text-[11.5px] font-medium text-accent hover:underline"
                        >
                          <PlusIcon className="size-3" />
                          + E (AND)
                        </button>
                      </div>

                      <div className="divide-y divide-[color-mix(in_srgb,var(--input-border-color)_45%,transparent)]">
                        {groupRows.map((row, rowIdx) => {
                          const active = selectedRow?._id === row._id
                          const summary = summarizeConditionExpression({
                            conditionType: row.conditionType,
                            negativeCondition: row.negativeCondition,
                            value1: row.value1,
                            value2: row.value2,
                            value3: row.value3
                          })
                          return (
                            <div
                              key={row._id}
                              className={cn(
                                'flex items-center justify-between gap-2 px-3 py-2 transition-colors',
                                active ? 'bg-accent/10' : 'hover:bg-(--input-background)'
                              )}
                            >
                              <button
                                type="button"
                                onClick={() => setSelectedId(row._id)}
                                className="min-w-0 flex-1 text-left"
                              >
                                <div className="flex items-center gap-1.5">
                                  {rowIdx > 0 && (
                                    <span className="rounded bg-primary-dark/30 px-1 font-mono text-micro font-semibold text-accent">
                                      AND
                                    </span>
                                  )}
                                  <span className="truncate font-mono text-label font-medium text-(--color-workbench-foreground)">
                                    {summary}
                                  </span>
                                </div>
                                {row.comment && (
                                  <p className="mt-0.5 truncate text-caption text-text-muted">
                                    {row.comment}
                                  </p>
                                )}
                              </button>
                              <div className="flex shrink-0 items-center gap-1">
                                <button
                                  type="button"
                                  aria-label="Duplicar condição"
                                  onClick={() => handleDuplicate(row)}
                                  className="flex size-7 items-center justify-center rounded text-text-muted hover:text-(--color-workbench-foreground)"
                                >
                                  <CopyIcon className="size-3.5" />
                                </button>
                                <button
                                  type="button"
                                  aria-label="Remover condição"
                                  onClick={() => handleDelete(row._id)}
                                  className="flex size-7 items-center justify-center rounded text-text-muted hover:text-red-400"
                                >
                                  <TrashIcon className="size-3.5" />
                                </button>
                              </div>
                            </div>
                          )
                        })}
                      </div>
                    </div>
                  </div>
                ))}
              </Scrollable>

              {selectedRow && (
                <div className="space-y-3 rounded-xl border border-(--input-border-color) bg-card p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h4 className="text-caption font-semibold tracking-wider text-text-muted uppercase">
                      Regra Selecionada
                    </h4>
                    <Checkbox.Root
                      checked={selectedRow.negativeCondition === '1'}
                      aria-label={schema.negativeConditionColumn}
                      onCheckedChange={(checked) => handleField(selectedRow._id, 'negativeCondition', checked === true ? '1' : '0')}
                    >
                      <Checkbox.Label className="text-label">
                        Inverter (NOT)
                      </Checkbox.Label>
                    </Checkbox.Root>
                  </div>

                  <div>
                    <label className="mb-1 block text-caption font-medium text-text-muted">
                      {schema.conditionTypeColumn}
                    </label>
                    <SelectField
                      size="sm"
                      value={selectedRow.conditionType}
                      options={withFallbackOption(CONDITION_OPTIONS, selectedRow.conditionType, 'COND')}
                      aria-label={schema.conditionTypeColumn}
                      onValueChange={(val) => handleField(selectedRow._id, 'conditionType', val)}
                    />
                    {selectedMeta && (
                      <p className="mt-1 text-[11.5px] text-text-muted">{selectedMeta.description}</p>
                    )}
                  </div>

                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-caption font-medium text-text-muted">
                        {`${schema.elseGroupColumn} (0, 1, 2…)`}
                      </label>
                      <NumberField
                        value={selectedRow.elseGroup}
                        min={0}
                        aria-label={schema.elseGroupColumn}
                        onChange={(event) => handleField(selectedRow._id, 'elseGroup', event.target.value)}
                        className="h-8"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-caption font-medium text-text-muted">
                        {schema.conditionTargetColumn}
                      </label>
                      <SelectField
                        size="sm"
                        value={selectedRow.conditionTarget}
                        options={withFallbackOption(TARGET_OPTIONS, selectedRow.conditionTarget, 'Target')}
                        aria-label={schema.conditionTargetColumn}
                        onValueChange={(val) => handleField(selectedRow._id, 'conditionTarget', val)}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                    <div>
                      <label className="mb-1 block text-caption font-medium text-text-muted">
                        {selectedMeta?.valueLabels?.[0] ?? schema.value1Column}
                      </label>
                      <NumberField
                        value={selectedRow.value1}
                        aria-label={schema.value1Column}
                        onChange={(event) => handleField(selectedRow._id, 'value1', event.target.value)}
                        className="h-8"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-caption font-medium text-text-muted">
                        {selectedMeta?.valueLabels?.[1] ?? schema.value2Column}
                      </label>
                      <NumberField
                        value={selectedRow.value2}
                        aria-label={schema.value2Column}
                        onChange={(event) => handleField(selectedRow._id, 'value2', event.target.value)}
                        className="h-8"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-caption font-medium text-text-muted">
                        {selectedMeta?.valueLabels?.[2] ?? schema.value3Column}
                      </label>
                      <NumberField
                        value={selectedRow.value3}
                        aria-label={schema.value3Column}
                        onChange={(event) => handleField(selectedRow._id, 'value3', event.target.value)}
                        className="h-8"
                      />
                    </div>
                  </div>

                  {schema.stringValue1Column && (
                    <div>
                      <label className="mb-1 block text-caption font-medium text-text-muted">
                        {schema.stringValue1Column}
                      </label>
                      <TextField
                        value={selectedRow.stringValue1}
                        aria-label={schema.stringValue1Column}
                        onChange={(event) => handleField(selectedRow._id, 'stringValue1', event.target.value)}
                        className="h-8"
                      />
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-2.5 border-t border-(--input-border-color)/60 pt-2.5 sm:grid-cols-3">
                    <div>
                      <label className="mb-1 block text-caption font-medium text-text-muted">
                        {schema.errorTypeColumn}
                      </label>
                      <NumberField
                        value={selectedRow.errorType}
                        min={0}
                        aria-label={schema.errorTypeColumn}
                        onChange={(event) => handleField(selectedRow._id, 'errorType', event.target.value)}
                        className="h-8"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-caption font-medium text-text-muted">
                        {schema.errorTextIdColumn}
                      </label>
                      <NumberField
                        value={selectedRow.errorTextId}
                        min={0}
                        aria-label={schema.errorTextIdColumn}
                        onChange={(event) => handleField(selectedRow._id, 'errorTextId', event.target.value)}
                        className="h-8"
                      />
                    </div>
                    <div className="col-span-2 sm:col-span-1">
                      <label className="mb-1 block text-caption font-medium text-text-muted">
                        {schema.scriptNameColumn}
                      </label>
                      <TextField
                        value={selectedRow.scriptName}
                        aria-label={schema.scriptNameColumn}
                        onChange={(event) => handleField(selectedRow._id, 'scriptName', event.target.value)}
                        className="h-8"
                      />
                    </div>
                    <div className="col-span-full">
                      <label className="mb-1 block text-caption font-medium text-text-muted">
                        {schema.commentColumn}
                      </label>
                      <TextField
                        value={selectedRow.comment}
                        placeholder="Comentário explicando esta condição…"
                        aria-label={schema.commentColumn}
                        onChange={(event) => handleField(selectedRow._id, 'comment', event.target.value)}
                        className="h-8"
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

      {invalid.length > 0 && (
        <p className="text-label text-amber-400">
          {`Corrija os campos numéricos inválidos nas regras: ${invalid.join(', ')}.`}
        </p>
      )}
    </div>
  )
}

export function ConditionsEditor(props: ConditionsEditorProps) {
  if (props.scope === null) {
    return (
      <EntityTabEmptySelection
        title="Selecione um grupo de condições à esquerda ou crie um novo escopo."
        description="As condições combinam ElseGroup (AND/OR) para Loot, Gossip, Quest, SmartAI, Vendor e Spells."
      />
    )
  }

  const { scope } = props
  return (
    <ConditionsEditorInner
      key={`cond-${scope.sourceType}-${scope.sourceGroup}-${scope.sourceEntry}-${scope.sourceId}-${props.engine}`}
      {...props}
      scope={scope}
    />
  )
}
