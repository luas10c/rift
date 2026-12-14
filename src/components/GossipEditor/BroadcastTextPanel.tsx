import { useEffect, useEffectEvent, useState } from 'react'
import { useDebouncedValue } from '@tanstack/react-pacer'

import { ReactComponent as PlusIcon } from '#/assets/plus.svg'
import { RefreshButton } from '#/components/RefreshButton'
import { Scrollable } from '#/components/Scrollable'
import { executeQuery } from '#/bridge/database'
import { NumberField } from '#/components/NumberField'
import { QueryViewer } from '#/components/QueryViewer'
import { SearchField } from '#/components/SearchField'
import { cn } from '#/utils/cn'
import { copySqlWithFeedback, executeSqlWithFeedback } from '#/utils/execute-sql'
import {
  broadcastTextNextIdSql,
  broadcastTextSaveStatements,
  broadcastTextSearchQuery,
  createEmptyBroadcastTextRow,
  mapBroadcastTextRow,
  resolveGossipSchema,
  runWithVerifiedFallback,
  type BroadcastTextRow
} from '#/utils/gossip-sql'

export type BroadcastTextPanelProps = {
  engine: string
  initialId?: number | null
  hasConnection: boolean
}

const TEXTAREA_CLASS = 'min-h-[82px] w-full rounded-lg border border-(--input-border-color) bg-(--input-background) px-3 py-2 text-[13px] leading-relaxed text-(--color-workbench-foreground) placeholder:text-(--input-placeholder) focus:border-(--input-focus-border-color) focus:ring-2 focus:ring-accent/25 focus:outline-none'

export function BroadcastTextPanel({ engine, initialId, hasConnection }: BroadcastTextPanelProps) {
  const [verifiedDisabled, setVerifiedDisabled] = useState(false)
  const overrides = (verifiedDisabled ? { broadcastTextVerifiedColumn: null } : undefined)
  const schema = (resolveGossipSchema(engine, overrides))

  const [searchText, setSearchText] = useState(
    initialId !== undefined && initialId !== null && initialId > 0 ? String(initialId) : ''
  )
  const [debouncedSearchText] = useDebouncedValue(searchText, { wait: 200 })
  const [rows, setRows] = useState<BroadcastTextRow[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [selected, setSelected] = useState<BroadcastTextRow>(() =>
    createEmptyBroadcastTextRow(initialId && initialId > 0 ? initialId : 0))
  const [snapshot, setSnapshot] = useState(() =>
    JSON.stringify(createEmptyBroadcastTextRow(initialId && initialId > 0 ? initialId : 0)))
  const [saving, setSaving] = useState(false)

  const loadList = async (
    queryText: string,
    targetEngine = engine,
    connected = hasConnection,
    targetInitialId = initialId
  ) => {
    const baseSchema = resolveGossipSchema(targetEngine)
    if (!connected || !baseSchema.broadcastText.supported) {
      setRows([])
      return
    }
    setLoading(true)
    setError(null)
    try {
      const { result, verifiedDisabled: missingVerified } = await runWithVerifiedFallback(
        baseSchema.broadcastText.verifiedColumn,
        (col) => {
          const { sql, values } = broadcastTextSearchQuery(
            { query: queryText, limit: 80 },
            targetEngine,
            col === null ? { broadcastTextVerifiedColumn: null } : undefined
          )
          return executeQuery({ query: sql, values, limit: 80, source: 'gossip-broadcast-text', internal: true })
        }
      )
      setVerifiedDisabled(missingVerified)
      const mapped = result.rows.map((row) => mapBroadcastTextRow(row))
      setRows(mapped)
      if (targetInitialId && targetInitialId > 0) {
        const match = mapped.find((item) => Number(item.id) === targetInitialId)
        if (match) {
          setSelected(match)
          setSnapshot(JSON.stringify(match))
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setLoading(false)
    }
  }

  const onLoadList = useEffectEvent(loadList)

  useEffect(() => {
    if (!schema.broadcastText.supported || !hasConnection) return
    void onLoadList(debouncedSearchText, engine, hasConnection, initialId)
  }, [debouncedSearchText, engine, hasConnection, initialId, schema.broadcastText.supported])

  const dirty = (JSON.stringify(selected) !== snapshot)
  const n = Number(selected.id.trim())
  const validId = Number.isInteger(n) && n > 0

  const statements = !schema.broadcastText.supported || !validId
    ? []
    : broadcastTextSaveStatements(selected, engine, overrides)

  const sql = (statements.join('\n'))

  const handleSelectRow = (row: BroadcastTextRow) => {
    setSelected(row)
    setSnapshot(JSON.stringify(row))
  }

  const handleNewRecord = async () => {
    if (!hasConnection) return
    try {
      const result = await executeQuery({
        query: broadcastTextNextIdSql(engine),
        limit: 1,
        source: 'gossip-broadcast-next',
        internal: true
      })
      const nextId = Math.max(1, Number(result.rows[0]?.[0] ?? 1))
      const created = createEmptyBroadcastTextRow(nextId)
      setSelected(created)
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    }
  }

  const handleSave = async () => {
    if (statements.length === 0) return
    setSaving(true)
    try {
      const ok = await executeSqlWithFeedback(statements, 'Full SQL', 'gossip-broadcast-text')
      if (ok) {
        setSnapshot(JSON.stringify(selected))
        void loadList(searchText)
      }
    } finally {
      setSaving(false)
    }
  }

  if (!schema.broadcastText.supported) {
    return (
      <div className="p-4">
        <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 p-4">
          <h3 className="text-[14px] font-semibold text-amber-200">
            broadcast_text não habilitado nesta extensão de engine
          </h3>
          <p className="mt-1 text-[12.5px] leading-relaxed text-text-muted">
            O perfil ativo (
            <code className="font-mono">{engine}</code>
            ) declara
            {' '}
            <code className="font-mono">features.broadcastText.supported = false</code>
            . Neste núcleo os diálogos ficam diretamente em
            {' '}
            <code className="font-mono">{schema.npcText.table}</code>
            {' '}
            e
            {' '}
            <code className="font-mono">{schema.option.table}</code>
            .
          </p>
        </div>
      </div>
    )
  }

  return (
    <div className="grid min-h-0 flex-1 grid-cols-1 gap-4 p-4 lg:grid-cols-[320px_minmax(0,1fr)]">
      <div className="flex min-h-0 flex-col overflow-hidden rounded-xl border border-(--input-border-color) bg-card">
        <div className="space-y-2 border-b border-(--input-border-color) p-3">
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-[12.5px] font-semibold text-(--color-workbench-foreground)">
              {schema.broadcastText.table}
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={!hasConnection}
                onClick={() => void handleNewRecord()}
                className="inline-flex h-7 items-center gap-1 rounded-md border border-(--input-border-color) bg-(--input-background) px-2 text-[11.5px] font-medium text-text-muted transition-colors hover:text-(--color-workbench-foreground) disabled:opacity-50"
              >
                <PlusIcon className="size-3.5" />
                Novo
              </button>
              <RefreshButton
                aria-label="Atualizar broadcast_text"
                refreshing={loading}
                disabled={!hasConnection}
                onRefresh={() => void loadList(searchText)}
                className="flex size-7 items-center justify-center rounded-md border border-(--input-border-color) bg-(--input-background) text-text-muted transition-colors hover:text-(--color-workbench-foreground) disabled:opacity-50"
                iconClassName="size-3.5"
              />
            </div>
          </div>
          <SearchField
            value={searchText}
            onChange={(event) => setSearchText(event.target.value)}
            placeholder="Buscar ID ou texto…"
            aria-label="Buscar broadcast_text"
            className="h-8"
          />
        </div>

        <Scrollable className="max-h-112 min-h-48 flex-1">
          {!hasConnection && (
            <p className="p-4 text-center text-label text-text-secondary">
              Conecte-se ao banco para consultar broadcast_text.
            </p>
          )}
          {hasConnection && loading && (
            <p className="p-4 text-center text-label text-text-muted">Carregando…</p>
          )}
          {hasConnection && !loading && error && (
            <p className="p-3 text-label text-red-400">{error}</p>
          )}
          {hasConnection && !loading && !error && rows.length === 0 && (
            <p className="p-4 text-center text-label text-text-secondary">
              Nenhum registro encontrado.
            </p>
          )}
          {hasConnection && !loading && !error && rows.length > 0 && (
            <div className="divide-y divide-[color-mix(in_srgb,var(--input-border-color)_50%,transparent)]">
              {rows.map((row) => {
                const active = selected.id === row.id
                return (
                  <button
                    key={row.id}
                    type="button"
                    onClick={() => handleSelectRow(row)}
                    className={cn(
                      'flex w-full flex-col gap-0.5 px-3 py-2 text-left transition-colors',
                      active ? 'bg-accent/10' : 'hover:bg-(--input-background)'
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[12.5px] font-semibold text-(--color-workbench-foreground)">
                        {`#${row.id}`}
                      </span>
                      <span className="font-mono text-caption text-text-muted">
                        {`Lang ${row.languageId}`}
                      </span>
                    </div>
                    <p className="truncate text-label text-text-muted">
                      {row.maleText || row.femaleText || '(vazio)'}
                    </p>
                  </button>
                )
              })}
            </div>
          )}
        </Scrollable>
      </div>

      <div className="space-y-3 rounded-xl border border-(--input-border-color) bg-card p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-[14px] font-semibold text-(--color-workbench-foreground)">
              {validId ? `Broadcast Text #${selected.id}` : 'Selecione ou crie um Broadcast Text'}
            </h3>
            <p className="text-label text-text-muted">
              Usado por
              {' '}
              <code className="font-mono">{schema.npcText.table}</code>
              ,
              {' '}
              <code className="font-mono">{schema.option.table}</code>
              {' '}
              e
              {' '}
              <code className="font-mono">creature_text</code>
              .
            </p>
          </div>

          <QueryViewer
            title={`Query — ${schema.broadcastText.table}`}
            sql={sql}
            dirtyCount={dirty && validId ? 1 : 0}
            canExecute={statements.length > 0 && dirty}
            executingSql={saving}
            onCopy={() => void copySqlWithFeedback(sql)}
            onExecute={() => void handleSave()}
            triggerClassName="h-8"
          />
        </div>

        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
          <div>
            <label className="mb-1 block text-caption font-medium text-text-muted">
              {schema.broadcastText.idColumn}
            </label>
            <NumberField
              value={selected.id}
              min={1}
              onChange={(event) => setSelected((prev) => ({ ...prev, id: event.target.value }))}
              aria-label={schema.broadcastText.idColumn}
              className="h-8"
            />
          </div>
          <div>
            <label className="mb-1 block text-caption font-medium text-text-muted">
              {schema.broadcastText.languageIdColumn}
            </label>
            <NumberField
              value={selected.languageId}
              min={0}
              onChange={(event) => setSelected((prev) => ({ ...prev, languageId: event.target.value }))}
              aria-label={schema.broadcastText.languageIdColumn}
              className="h-8"
            />
          </div>
          {schema.broadcastText.verifiedColumn && (
            <div>
              <label className="mb-1 block text-caption font-medium text-text-muted">
                {schema.broadcastText.verifiedColumn}
              </label>
              <NumberField
                value={selected.verifiedBuild}
                onChange={(event) => setSelected((prev) => ({ ...prev, verifiedBuild: event.target.value }))}
                aria-label={schema.broadcastText.verifiedColumn}
                className="h-8"
              />
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          <div>
            <label className="mb-1 block text-caption font-medium text-text-muted">
              {schema.broadcastText.maleTextColumn}
            </label>
            <textarea
              value={selected.maleText}
              onChange={(event) => setSelected((prev) => ({ ...prev, maleText: event.target.value }))}
              aria-label={schema.broadcastText.maleTextColumn}
              placeholder="Texto principal / masculino…"
              className={TEXTAREA_CLASS}
            />
          </div>
          <div>
            <label className="mb-1 block text-caption font-medium text-text-muted">
              {schema.broadcastText.femaleTextColumn}
            </label>
            <textarea
              value={selected.femaleText}
              onChange={(event) => setSelected((prev) => ({ ...prev, femaleText: event.target.value }))}
              aria-label={schema.broadcastText.femaleTextColumn}
              placeholder="Texto feminino (opcional)…"
              className={TEXTAREA_CLASS}
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          {schema.broadcastText.emoteId1Column && (
            <div>
              <label className="mb-1 block text-caption font-medium text-text-muted">
                {schema.broadcastText.emoteId1Column}
              </label>
              <NumberField
                value={selected.emoteId1}
                min={0}
                onChange={(event) => setSelected((prev) => ({ ...prev, emoteId1: event.target.value }))}
                aria-label={schema.broadcastText.emoteId1Column}
                className="h-8"
              />
            </div>
          )}
          {schema.broadcastText.emoteDelay1Column && (
            <div>
              <label className="mb-1 block text-caption font-medium text-text-muted">
                {schema.broadcastText.emoteDelay1Column}
              </label>
              <NumberField
                value={selected.emoteDelay1}
                min={0}
                onChange={(event) => setSelected((prev) => ({ ...prev, emoteDelay1: event.target.value }))}
                aria-label={schema.broadcastText.emoteDelay1Column}
                className="h-8"
              />
            </div>
          )}
          {schema.broadcastText.soundEntriesIdColumn && (
            <div>
              <label className="mb-1 block text-caption font-medium text-text-muted">
                {schema.broadcastText.soundEntriesIdColumn}
              </label>
              <NumberField
                value={selected.soundEntriesId}
                min={0}
                onChange={(event) => setSelected((prev) => ({ ...prev, soundEntriesId: event.target.value }))}
                aria-label={schema.broadcastText.soundEntriesIdColumn}
                className="h-8"
              />
            </div>
          )}
          {schema.broadcastText.flagsColumn && (
            <div>
              <label className="mb-1 block text-caption font-medium text-text-muted">
                {schema.broadcastText.flagsColumn}
              </label>
              <NumberField
                value={selected.flags}
                min={0}
                onChange={(event) => setSelected((prev) => ({ ...prev, flags: event.target.value }))}
                aria-label={schema.broadcastText.flagsColumn}
                className="h-8"
              />
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
