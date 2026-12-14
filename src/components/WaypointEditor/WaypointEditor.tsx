import { useEffect, useEffectEvent, useState } from 'react'

import { ReactComponent as ChevronDownIcon } from '#/assets/chevron-down.svg'
import { ReactComponent as ChevronUpIcon } from '#/assets/chevron-up.svg'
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
import { copySqlWithFeedback, executeSqlWithFeedback } from '#/utils/execute-sql'
import {
  WAYPOINT_MOVE_TYPES,
  createEmptyWaypointRow,
  invalidWaypointRows,
  mapWaypointRow,
  renumberWaypointRows,
  resolveWaypointSchema,
  reverseWaypointRows,
  waypointFullSyncStatements,
  waypointReferencingSql,
  waypointSelectSql,
  type WaypointKind,
  type WaypointPointRow,
  type WaypointReference
} from '#/utils/waypoint-sql'

import { WaypointCanvas } from './WaypointCanvas'

export type WaypointEditorProps = {
  kind: WaypointKind
  pathId: number | null
  engine: string
  dirtyScope?: { editor: DraftEntityType, tabId?: string }
  onSaved?: () => void
  onOpenReference?: (ref: WaypointReference) => void
}

const MOVE_TYPE_OPTIONS: SelectFieldOption[] = WAYPOINT_MOVE_TYPES.map((item) => ({
  value: item.value,
  label: item.label
}))

function withFallbackOption(base: ReadonlyArray<SelectFieldOption>, rawValue: string, prefix: string): SelectFieldOption[] {
  const val = rawValue.trim() || '0'
  if (base.some((opt) => opt.value === val)) return [...base]
  return [{ value: val, label: `${val} · ${prefix} #${val}` }, ...base]
}

function serializeRows(rows: ReadonlyArray<WaypointPointRow>): string {
  return JSON.stringify(rows.map((r) => [
    r.point,
    r.x,
    r.y,
    r.z,
    r.orientation,
    r.delay,
    r.moveType,
    r.action,
    r.actionChance,
    r.wpguid,
    r.comment
  ]))
}

function WaypointEditorInner({
  kind,
  pathId,
  engine,
  dirtyScope,
  onSaved,
  onOpenReference
}: WaypointEditorProps & { pathId: number }) {
  const schema = (resolveWaypointSchema(engine))
  const tableName = kind === 'spawn' ? schema.spawn.table : schema.smart.table

  const [rows, setRows] = useState<WaypointPointRow[]>([])
  const [snapshot, setSnapshot] = useState('')
  const [refs, setRefs] = useState<WaypointReference[]>([])
  const [selectedRowId, setSelectedRowId] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const loadData = async (
    targetKind = kind,
    targetPathId = pathId,
    targetEngine = engine
  ) => {
    setLoading(true)
    setError(null)
    try {
      const [pointsRes, refsRes] = await Promise.all([
        executeQuery({
          query: waypointSelectSql(targetKind, targetEngine),
          values: [targetPathId],
          limit: 500,
          source: 'waypoints-load',
          internal: true
        }),
        executeQuery({
          query: waypointReferencingSql(targetKind, targetEngine),
          values: [targetPathId, targetPathId],
          limit: 40,
          source: 'waypoints-refs',
          internal: true
        })
      ])

      const mapped = pointsRes.rows.map((row) => mapWaypointRow(targetKind, row))
      const mappedRefs: WaypointReference[] = refsRes.rows.map((row) => {
        if (targetKind === 'spawn') {
          const refKind = String(row[0] ?? 'template')
          const refId = Number(row[1] ?? 0)
          const refName = String(row[2] ?? '')
          const creatureEntry = Number(row[3] ?? 0)
          return {
            label: refKind === 'template' ? `Template #${refId}` : `GUID #${refId}`,
            detail: refName || (creatureEntry > 0 ? `Criatura #${creatureEntry}` : 'Spawn'),
            targetKind: 'creature',
            entry: refKind === 'template' ? refId : creatureEntry
          }
        }
        const entryOrGuid = Number(row[0] ?? 0)
        const sourceType = Number(row[1] ?? 0)
        const sampleComment = String(row[2] ?? '')
        return {
          label: `SmartAI (${sourceType}) #${entryOrGuid}`,
          detail: sampleComment || 'smart_scripts',
          targetKind: 'smartai',
          sourceType,
          entry: entryOrGuid
        }
      })

      setRows(mapped)
      setSnapshot(serializeRows(mapped))
      setRefs(mappedRefs)
      setSelectedRowId(mapped[0]?._id ?? null)
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setLoading(false)
    }
  }

  const onLoadData = useEffectEvent(loadData)

  useEffect(() => {
    void onLoadData(kind, pathId, engine)
  }, [engine, kind, pathId])

  const dirty = (snapshot !== '' && serializeRows(rows) !== snapshot)
  useRegisterSubTabDirty(dirtyScope?.editor, dirtyScope?.tabId ?? 'waypoints', dirty)

  const invalid = (invalidWaypointRows(kind, rows))
  const statements = invalid.length > 0
    ? []
    : waypointFullSyncStatements(kind, pathId, rows, engine)
  const sql = (statements.join('\n'))

  const selectedRow = (rows.find((row) => row._id === selectedRowId) ?? rows[0] ?? null)

  const handleAddPoint = () => {
    const last = rows[rows.length - 1]
    const nextPointNum = rows.reduce((max, row) => {
      const n = Number(row.point)
      return Number.isFinite(n) ? Math.max(max, n) : max
    }, 0) + 1
    const next = createEmptyWaypointRow(pathId, nextPointNum)
    if (last) {
      const lx = Number(last.x)
      const ly = Number(last.y)
      const lz = Number(last.z)
      next.x = Number.isFinite(lx) ? String(Number((lx + 4).toFixed(3))) : '0'
      next.y = Number.isFinite(ly) ? String(ly) : '0'
      next.z = Number.isFinite(lz) ? String(lz) : '0'
      next.orientation = last.orientation
      next.moveType = last.moveType
    }
    setRows((prev) => [...prev, next])
    setSelectedRowId(next._id)
  }

  const handleDuplicatePoint = (row: WaypointPointRow) => {
    const nextPointNum = rows.reduce((max, item) => {
      const n = Number(item.point)
      return Number.isFinite(n) ? Math.max(max, n) : max
    }, 0) + 1
    const nx = Number(row.x)
    const copy: WaypointPointRow = {
      ...row,
      _id: `${row._id}-copy-${Date.now()}`,
      point: String(nextPointNum),
      x: Number.isFinite(nx) ? String(Number((nx + 3).toFixed(3))) : row.x
    }
    setRows((prev) => [...prev, copy])
    setSelectedRowId(copy._id)
  }

  const handleDeletePoint = (id: string) => {
    setRows((prev) => {
      const next = prev.filter((row) => row._id !== id)
      if (selectedRowId === id) {
        setSelectedRowId(next[0]?._id ?? null)
      }
      return next
    })
  }

  const handleMovePoint = (index: number, delta: -1 | 1) => {
    const target = index + delta
    if (target < 0 || target >= rows.length) return
    setRows((prev) => {
      const next = [...prev]
      const [item] = next.splice(index, 1)
      next.splice(target, 0, item)
      return renumberWaypointRows(next, Number(prev[0]?.point) || 1)
    })
  }

  const handleUpdateField = (id: string, key: keyof WaypointPointRow, value: string) => {
    setRows((prev) => prev.map((row) => (row._id === id ? { ...row, [key]: value } : row)))
  }

  const handleSave = async () => {
    if (statements.length === 0) return
    setSaving(true)
    try {
      const ok = await executeSqlWithFeedback(statements, 'Full SQL', 'waypoints')
      if (ok) {
        setSnapshot(serializeRows(rows))
        onSaved?.()
      }
    } finally {
      setSaving(false)
    }
  }

  if (loading) {
    return (
      <div className="p-4 text-body text-text-muted">
        {`Carregando rota #${pathId} em ${tableName}…`}
      </div>
    )
  }

  if (error) {
    return <EntityTabError title="Erro ao carregar waypoints" error={error} onRetry={() => void loadData()} />
  }

  const showOrientation = kind === 'spawn' || schema.smart.orientationColumn !== null
  const showDelay = kind === 'spawn' || schema.smart.delayColumn !== null
  const showComment = kind === 'smart' && schema.smart.commentColumn !== null

  return (
    <div className="space-y-4 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-[14px] font-semibold text-(--color-workbench-foreground)">
              {`Path #${pathId}`}
            </h3>
            <span className="rounded-md border border-(--input-border-color) bg-(--input-background) px-2 py-0.5 font-mono text-caption text-text-muted">
              {tableName}
            </span>
          </div>
          <p className="mt-0.5 text-label text-text-muted">
            {kind === 'spawn'
              ? 'Rota de patrulha usada por creature_template_addon / creature_addon (path_id).'
              : 'Rota executada via SmartAI (WP_START / START_CLOSEST_WAYPOINT).'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={rows.length === 0}
            onClick={() => setRows((prev) => renumberWaypointRows(prev, 1))}
            className="h-8 rounded-md border border-(--input-border-color) bg-(--input-background) px-2.5 text-label font-medium text-text-muted transition-colors hover:text-(--color-workbench-foreground) disabled:opacity-50"
          >
            Renumerar 1..N
          </button>
          <button
            type="button"
            disabled={rows.length < 2}
            onClick={() => setRows((prev) => reverseWaypointRows(prev))}
            className="h-8 rounded-md border border-(--input-border-color) bg-(--input-background) px-2.5 text-label font-medium text-text-muted transition-colors hover:text-(--color-workbench-foreground) disabled:opacity-50"
          >
            Inverter sentido
          </button>
          <RefreshButton
            aria-label="Recarregar waypoints"
            refreshing={loading}
            onRefresh={() => void loadData()}
            className="flex size-8 items-center justify-center rounded-md border border-(--input-border-color) bg-(--input-background) text-text-muted transition-colors hover:text-(--color-workbench-foreground)"
            iconClassName="size-3.5"
          />
          <QueryViewer
            title={`Query — ${tableName}`}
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

      {refs.length > 0 && (
        <div className="rounded-xl border border-(--input-border-color) bg-card/50 px-3.5 py-2.5">
          <p className="text-[11.5px] font-medium text-text-muted">
            {`Referenciado por (${refs.length}):`}
          </p>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {refs.map((ref) => (
              <button
                key={`${ref.label}-${ref.entry}`}
                type="button"
                disabled={!onOpenReference || ref.entry === 0}
                onClick={() => onOpenReference?.(ref)}
                className="rounded border border-(--input-border-color) bg-(--input-background) px-2 py-0.5 text-[11.5px] text-text-muted transition-colors hover:text-(--color-workbench-foreground) disabled:cursor-default"
              >
                <span className="font-mono text-accent">{ref.label}</span>
                {' · '}
                <span>{ref.detail}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      <WaypointCanvas
        rows={rows}
        selectedRowId={selectedRow?._id ?? null}
        onSelectRow={setSelectedRowId}
      />

      <section className="space-y-3 rounded-xl border border-(--input-border-color) bg-card p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="text-caption font-semibold tracking-wider text-text-muted uppercase">
            {`Pontos da Rota (${rows.length})`}
          </h4>
          <button
            type="button"
            onClick={handleAddPoint}
            className="inline-flex h-7 items-center gap-1 rounded-md border border-(--input-border-color) bg-(--input-background) px-2.5 text-label font-medium text-text-muted transition-colors hover:text-(--color-workbench-foreground)"
          >
            <PlusIcon className="size-3.5" />
            Adicionar ponto
          </button>
        </div>

        {rows.length === 0
          ? (
              <p className="text-[12.5px] text-text-secondary">
                {`Nenhum ponto em ${tableName} para Path #${pathId}. Clique em "Adicionar ponto".`}
              </p>
            )
          : (
              <div className="grid grid-cols-1 gap-3 xl:grid-cols-[minmax(0,1fr)_minmax(340px,1.1fr)]">
                <Scrollable className="max-h-96 rounded-lg border border-(--input-border-color)">
                  <div className="divide-y divide-[color-mix(in_srgb,var(--input-border-color)_50%,transparent)]">
                    {rows.map((row, index) => {
                      const active = selectedRow?._id === row._id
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
                            onClick={() => setSelectedRowId(row._id)}
                            className="min-w-0 flex-1 text-left"
                          >
                            <div className="flex items-center gap-2">
                              <span className="font-mono text-label font-semibold text-accent">
                                {`#${row.point}`}
                              </span>
                              <span className="truncate font-mono text-[11.5px] text-(--color-workbench-foreground) tabular-nums">
                                {`${row.x}, ${row.y}, ${row.z}`}
                              </span>
                            </div>
                            {(row.comment || (Number(row.delay) > 0)) && (
                              <p className="mt-0.5 truncate text-caption text-text-muted">
                                {row.comment || `Delay ${row.delay}ms`}
                              </p>
                            )}
                          </button>
                          <div className="flex shrink-0 items-center gap-0.5">
                            <button
                              type="button"
                              disabled={index === 0}
                              onClick={() => handleMovePoint(index, -1)}
                              aria-label={`Mover ponto ${row.point} para cima`}
                              className="flex size-7 items-center justify-center rounded text-text-muted hover:text-(--color-workbench-foreground) disabled:opacity-30"
                            >
                              <ChevronUpIcon className="size-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={index === rows.length - 1}
                              onClick={() => handleMovePoint(index, 1)}
                              aria-label={`Mover ponto ${row.point} para baixo`}
                              className="flex size-7 items-center justify-center rounded text-text-muted hover:text-(--color-workbench-foreground) disabled:opacity-30"
                            >
                              <ChevronDownIcon className="size-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDuplicatePoint(row)}
                              aria-label={`Duplicar ponto ${row.point}`}
                              className="flex size-7 items-center justify-center rounded text-text-muted hover:text-(--color-workbench-foreground)"
                            >
                              <CopyIcon className="size-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeletePoint(row._id)}
                              aria-label={`Remover ponto ${row.point}`}
                              className="flex size-7 items-center justify-center rounded text-text-muted hover:text-red-400"
                            >
                              <TrashIcon className="size-3.5" />
                            </button>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                </Scrollable>

                {selectedRow && (
                  <div className="space-y-3 rounded-lg border border-(--input-border-color) bg-background/40 p-3">
                    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                      <div>
                        <label className="mb-1 block text-caption font-medium text-text-muted">
                          {kind === 'spawn' ? schema.spawn.pointColumn : schema.smart.pointIdColumn}
                        </label>
                        <NumberField
                          value={selectedRow.point}
                          min={0}
                          onChange={(event) => handleUpdateField(selectedRow._id, 'point', event.target.value)}
                          aria-label="Número do ponto"
                          className="h-8"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-caption font-medium text-text-muted">
                          {kind === 'spawn' ? schema.spawn.xColumn : schema.smart.xColumn}
                        </label>
                        <NumberField
                          value={selectedRow.x}
                          step={0.1}
                          onChange={(event) => handleUpdateField(selectedRow._id, 'x', event.target.value)}
                          aria-label="Posição X"
                          className="h-8"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-caption font-medium text-text-muted">
                          {kind === 'spawn' ? schema.spawn.yColumn : schema.smart.yColumn}
                        </label>
                        <NumberField
                          value={selectedRow.y}
                          step={0.1}
                          onChange={(event) => handleUpdateField(selectedRow._id, 'y', event.target.value)}
                          aria-label="Posição Y"
                          className="h-8"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-caption font-medium text-text-muted">
                          {kind === 'spawn' ? schema.spawn.zColumn : schema.smart.zColumn}
                        </label>
                        <NumberField
                          value={selectedRow.z}
                          step={0.1}
                          onChange={(event) => handleUpdateField(selectedRow._id, 'z', event.target.value)}
                          aria-label="Posição Z"
                          className="h-8"
                        />
                      </div>
                    </div>

                    {(showOrientation || showDelay) && (
                      <div className="grid grid-cols-2 gap-2.5">
                        {showOrientation && (
                          <div>
                            <label className="mb-1 block text-caption font-medium text-text-muted">
                              {kind === 'spawn' ? schema.spawn.orientationColumn : (schema.smart.orientationColumn ?? 'orientation')}
                            </label>
                            <NumberField
                              value={selectedRow.orientation}
                              step={0.01}
                              onChange={(event) => handleUpdateField(selectedRow._id, 'orientation', event.target.value)}
                              aria-label="Orientação (rad)"
                              className="h-8"
                            />
                          </div>
                        )}
                        {showDelay && (
                          <div>
                            <label className="mb-1 block text-caption font-medium text-text-muted">
                              {`${kind === 'spawn' ? schema.spawn.delayColumn : (schema.smart.delayColumn ?? 'delay')} (ms)`}
                            </label>
                            <NumberField
                              value={selectedRow.delay}
                              min={0}
                              onChange={(event) => handleUpdateField(selectedRow._id, 'delay', event.target.value)}
                              aria-label="Delay em ms"
                              className="h-8"
                            />
                          </div>
                        )}
                      </div>
                    )}

                    {kind === 'spawn' && (
                      <div className="grid grid-cols-2 gap-2.5 border-t border-(--input-border-color)/60 pt-2.5 sm:grid-cols-4">
                        {schema.spawn.moveTypeColumn && (
                          <div className="col-span-2">
                            <label className="mb-1 block text-caption font-medium text-text-muted">
                              {schema.spawn.moveTypeColumn}
                            </label>
                            <SelectField
                              size="sm"
                              value={selectedRow.moveType}
                              options={withFallbackOption(MOVE_TYPE_OPTIONS, selectedRow.moveType, 'MoveType')}
                              aria-label={schema.spawn.moveTypeColumn}
                              onValueChange={(val) => handleUpdateField(selectedRow._id, 'moveType', val)}
                            />
                          </div>
                        )}
                        <div>
                          <label className="mb-1 block text-caption font-medium text-text-muted">
                            {schema.spawn.actionColumn}
                          </label>
                          <NumberField
                            value={selectedRow.action}
                            min={0}
                            onChange={(event) => handleUpdateField(selectedRow._id, 'action', event.target.value)}
                            aria-label={schema.spawn.actionColumn}
                            className="h-8"
                          />
                        </div>
                        {schema.spawn.actionChanceColumn && (
                          <div>
                            <label className="mb-1 block text-caption font-medium text-text-muted">
                              {`${schema.spawn.actionChanceColumn} (%)`}
                            </label>
                            <NumberField
                              value={selectedRow.actionChance}
                              min={0}
                              max={100}
                              onChange={(event) => handleUpdateField(selectedRow._id, 'actionChance', event.target.value)}
                              aria-label={schema.spawn.actionChanceColumn}
                              className="h-8"
                            />
                          </div>
                        )}
                        {schema.spawn.wpguidColumn && (
                          <div>
                            <label className="mb-1 block text-caption font-medium text-text-muted">
                              {schema.spawn.wpguidColumn}
                            </label>
                            <NumberField
                              value={selectedRow.wpguid}
                              min={0}
                              onChange={(event) => handleUpdateField(selectedRow._id, 'wpguid', event.target.value)}
                              aria-label={schema.spawn.wpguidColumn}
                              className="h-8"
                            />
                          </div>
                        )}
                      </div>
                    )}

                    {showComment && (
                      <div>
                        <label className="mb-1 block text-caption font-medium text-text-muted">
                          {schema.smart.commentColumn}
                        </label>
                        <TextField
                          value={selectedRow.comment}
                          placeholder="Comentário do ponto (ex.: Patrol gate, Wait 5s)…"
                          aria-label={schema.smart.commentColumn ?? 'point_comment'}
                          onChange={(event) => handleUpdateField(selectedRow._id, 'comment', event.target.value)}
                          className="h-8"
                        />
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
      </section>

      {invalid.length > 0 && (
        <p className="text-label text-amber-400">
          {`Corrija os campos numéricos inválidos nas linhas: ${invalid.join(', ')}.`}
        </p>
      )}
    </div>
  )
}

export function WaypointEditor(props: WaypointEditorProps) {
  if (props.pathId === null || props.pathId <= 0) {
    return (
      <EntityTabEmptySelection
        title="Selecione um caminho à esquerda ou informe um PathID."
        description="Você pode editar rotas de patrulha (waypoint_data) e rotas de SmartAI (waypoints) com visualização 2D."
      />
    )
  }

  return (
    <WaypointEditorInner
      key={`wp-${props.kind}-${props.pathId}-${props.engine}`}
      {...props}
      pathId={props.pathId}
    />
  )
}
