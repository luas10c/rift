import { useEffect, useEffectEvent, useState } from 'react'

import { RefreshButton } from '#/components/RefreshButton'
import { Scrollable } from '#/components/Scrollable'
import { executeQuery } from '#/bridge/database'
import type { DraftEntityType } from '#/bridge/drafts'
import { NumberField } from '#/components/NumberField'
import { QueryViewer } from '#/components/QueryViewer'
import { cn } from '#/utils/cn'
import { copySqlWithFeedback, executeSqlWithFeedback } from '#/utils/execute-sql'
import { useRegisterSubTabDirty } from '#/state/editor-dirty'
import {
  createEmptyNpcTextRecord,
  invalidNpcTextRecord,
  mapNpcTextRow,
  npcTextNextIdSql,
  npcTextSaveStatements,
  npcTextSelectSql,
  resolveGossipSchema,
  runWithVerifiedFallback,
  type NpcTextRecord
} from '#/utils/gossip-sql'

export type NpcTextPanelProps = {
  textId: number | null
  engine: string
  dirtyScope?: { editor: DraftEntityType, tabId?: string }
  compact?: boolean
  onSaved?: (record: NpcTextRecord) => void
  onCreatedId?: (newId: number) => void
}

const TEXTAREA_CLASS = 'min-h-[84px] w-full rounded-lg border border-(--input-border-color) bg-(--input-background) px-3 py-2 text-[13px] leading-relaxed text-(--color-workbench-foreground) placeholder:text-(--input-placeholder) focus:border-(--input-focus-border-color) focus:ring-2 focus:ring-accent/25 focus:outline-none'

function NpcTextPanelInner({
  textId,
  engine,
  dirtyScope,
  compact = false,
  onSaved,
  onCreatedId
}: NpcTextPanelProps) {
  const [verifiedDisabled, setVerifiedDisabled] = useState(false)
  const overrides = (verifiedDisabled ? { npcTextVerifiedColumn: null } : undefined)
  const schema = (resolveGossipSchema(engine, overrides))
  const initialId = textId !== null && textId > 0 ? textId : 0

  const [record, setRecord] = useState<NpcTextRecord>(() =>
    createEmptyNpcTextRecord(initialId, schema.npcText.slotCount))
  const [snapshot, setSnapshot] = useState<string>(() =>
    JSON.stringify(createEmptyNpcTextRecord(initialId, schema.npcText.slotCount)))
  const [activeSlot, setActiveSlot] = useState(0)
  const [loading, setLoading] = useState(initialId > 0)
  const [saving, setSaving] = useState(false)
  const [creatingId, setCreatingId] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [foundInDb, setFoundInDb] = useState(false)

  const loadRecord = async (targetId: number, targetEngine = engine) => {
    const baseSchema = resolveGossipSchema(targetEngine)
    if (targetId <= 0) {
      const empty = createEmptyNpcTextRecord(0, baseSchema.npcText.slotCount)
      setRecord(empty)
      setSnapshot(JSON.stringify(empty))
      setFoundInDb(false)
      setLoading(false)
      setError(null)
      return
    }

    setLoading(true)
    setError(null)
    try {
      const { result, verifiedDisabled: missingVerified } = await runWithVerifiedFallback(
        baseSchema.npcText.verifiedColumn,
        (col) => executeQuery({
          query: npcTextSelectSql(targetEngine, col === null ? { npcTextVerifiedColumn: null } : undefined),
          values: [targetId],
          limit: 1,
          source: 'gossip-npc-text',
          internal: true
        })
      )
      setVerifiedDisabled(missingVerified)
      if (result.rows.length > 0) {
        const mapped = mapNpcTextRow(
          result.rows[0],
          targetEngine,
          missingVerified ? { npcTextVerifiedColumn: null } : undefined
        )
        setRecord(mapped)
        setSnapshot(JSON.stringify(mapped))
        setFoundInDb(true)
      } else {
        const seed = createEmptyNpcTextRecord(targetId, baseSchema.npcText.slotCount)
        setRecord(seed)
        setSnapshot(JSON.stringify(seed))
        setFoundInDb(false)
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setLoading(false)
    }
  }

  const onLoadRecord = useEffectEvent(loadRecord)

  useEffect(() => {
    void onLoadRecord(initialId, engine)
  }, [engine, initialId])

  const dirty = (JSON.stringify(record) !== snapshot)
  useRegisterSubTabDirty(dirtyScope?.editor, dirtyScope?.tabId ?? 'npc_text', dirty)

  const validationError = (invalidNpcTextRecord(record))

  const statements = validationError !== null
    ? []
    : npcTextSaveStatements(record, engine, overrides)

  const sql = (statements.join('\n'))

  const updateSlotField = (slotIndex: number, key: 'text0' | 'text1' | 'probability' | 'broadcastTextId' | 'language', value: string) => {
    setRecord((prev) => ({
      ...prev,
      slots: prev.slots.map((slot) => (
        slot.index === slotIndex ? { ...slot, [key]: value } : slot
      ))
    }))
  }

  const handleCreateNextId = async () => {
    setCreatingId(true)
    try {
      const result = await executeQuery({
        query: npcTextNextIdSql(engine),
        limit: 1,
        source: 'gossip-npc-text-next',
        internal: true
      })
      const nextId = Math.max(1, Number(result.rows[0]?.[0] ?? 1))
      const seed = createEmptyNpcTextRecord(nextId, schema.npcText.slotCount)
      setRecord(seed)
      setFoundInDb(false)
      setActiveSlot(0)
      onCreatedId?.(nextId)
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setCreatingId(false)
    }
  }

  const handleSave = async () => {
    if (statements.length === 0) return
    setSaving(true)
    try {
      const ok = await executeSqlWithFeedback(statements, 'Full SQL', 'gossip-npc-text')
      if (ok) {
        setSnapshot(JSON.stringify(record))
        setFoundInDb(true)
        onSaved?.(record)
      }
    } finally {
      setSaving(false)
    }
  }

  const currentSlot = record.slots[activeSlot] ?? record.slots[0]

  return (
    <div className={cn('space-y-3', compact ? 'p-3' : 'p-4')}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono text-body font-semibold text-(--color-workbench-foreground)">
            {schema.npcText.table}
          </span>
          {Number(record.id) > 0 && (
            <span
              className={cn(
                'rounded-full border px-2 py-0.5 text-caption font-medium',
                foundInDb
                  ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                  : 'border-amber-500/40 bg-amber-500/10 text-amber-300'
              )}
            >
              {foundInDb ? `ID #${record.id}` : `Novo rascunho #${record.id}`}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={creatingId}
            onClick={() => void handleCreateNextId()}
            className="h-8 rounded-md border border-(--input-border-color) bg-(--input-background) px-2.5 text-label font-medium text-text-muted transition-colors hover:text-(--color-workbench-foreground) disabled:opacity-50"
          >
            {creatingId ? 'Gerando…' : 'Novo ID'}
          </button>
          {initialId > 0 && (
            <RefreshButton
              aria-label="Recarregar npc_text"
              refreshing={loading}
              onRefresh={() => void loadRecord(initialId)}
              className="flex size-8 items-center justify-center rounded-md border border-(--input-border-color) bg-(--input-background) text-text-muted transition-colors hover:text-(--color-workbench-foreground)"
              iconClassName="size-3.5"
            />
          )}
          <QueryViewer
            title={`Query — ${schema.npcText.table}`}
            sql={sql}
            dirtyCount={dirty && validationError === null ? 1 : 0}
            canExecute={statements.length > 0 && (dirty || !foundInDb)}
            executingSql={saving}
            onCopy={() => void copySqlWithFeedback(sql)}
            onExecute={() => void handleSave()}
            triggerClassName="h-8"
          />
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-red-500/35 bg-red-500/10 px-3 py-2 text-[12.5px] text-red-300">
          {error}
        </div>
      )}

      {loading
        ? (
            <p className="py-4 text-[12.5px] text-text-muted">Carregando npc_text…</p>
          )
        : (
            <>
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                <div>
                  <label className="mb-1 block text-caption font-medium text-text-muted">
                    {schema.npcText.idColumn}
                  </label>
                  <NumberField
                    value={record.id}
                    min={1}
                    onChange={(event) => setRecord((prev) => ({ ...prev, id: event.target.value }))}
                    aria-label={schema.npcText.idColumn}
                    className="h-8"
                  />
                </div>
                {schema.npcText.verifiedColumn && (
                  <div>
                    <label className="mb-1 block text-caption font-medium text-text-muted">
                      {schema.npcText.verifiedColumn}
                    </label>
                    <NumberField
                      value={record.verifiedBuild}
                      onChange={(event) => setRecord((prev) => ({ ...prev, verifiedBuild: event.target.value }))}
                      aria-label={schema.npcText.verifiedColumn}
                      className="h-8"
                    />
                  </div>
                )}
              </div>

              <Scrollable orientation="horizontal" className="pb-1">
                <div className="flex items-center gap-1">
                  {record.slots.map((slot) => {
                    const hasContent = slot.text0.trim() !== '' || slot.text1.trim() !== '' || (slot.broadcastTextId !== '0' && slot.broadcastTextId.trim() !== '')
                    const active = slot.index === activeSlot
                    return (
                      <button
                        key={slot.index}
                        type="button"
                        onClick={() => setActiveSlot(slot.index)}
                        className={cn(
                          'flex h-7 shrink-0 items-center gap-1.5 rounded-md border px-2.5 text-label font-medium transition-colors',
                          active
                            ? 'border-accent/55 bg-accent/15 text-accent'
                            : 'border-(--input-border-color) bg-(--input-background) text-text-muted hover:text-(--color-workbench-foreground)'
                        )}
                      >
                        <span>{`Slot ${slot.index}`}</span>
                        {hasContent && (
                          <span className="size-1.5 rounded-full bg-emerald-400" />
                        )}
                      </button>
                    )
                  })}
                </div>
              </Scrollable>

              {currentSlot && (
                <div className="space-y-3 rounded-xl border border-(--input-border-color) bg-card/40 p-3">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div>
                      <label className="mb-1 block text-caption font-medium text-text-muted">
                        {`${schema.npcText.probabilityPrefix}${currentSlot.index}`}
                      </label>
                      <NumberField
                        value={currentSlot.probability}
                        step={0.1}
                        min={0}
                        onChange={(event) => updateSlotField(currentSlot.index, 'probability', event.target.value)}
                        aria-label={`Probability slot ${currentSlot.index}`}
                        className="h-8"
                      />
                    </div>
                    {schema.npcText.broadcastTextIdPrefix && (
                      <div>
                        <label className="mb-1 block text-caption font-medium text-text-muted">
                          {`${schema.npcText.broadcastTextIdPrefix}${currentSlot.index}`}
                        </label>
                        <NumberField
                          value={currentSlot.broadcastTextId}
                          min={0}
                          onChange={(event) => updateSlotField(currentSlot.index, 'broadcastTextId', event.target.value)}
                          aria-label={`BroadcastTextID slot ${currentSlot.index}`}
                          className="h-8"
                        />
                      </div>
                    )}
                    {schema.npcText.languagePrefix && (
                      <div>
                        <label className="mb-1 block text-caption font-medium text-text-muted">
                          {`${schema.npcText.languagePrefix}${currentSlot.index}`}
                        </label>
                        <NumberField
                          value={currentSlot.language}
                          min={0}
                          onChange={(event) => updateSlotField(currentSlot.index, 'language', event.target.value)}
                          aria-label={`Language slot ${currentSlot.index}`}
                          className="h-8"
                        />
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-caption font-medium text-text-muted">
                        {`${schema.npcText.textPrefix}${currentSlot.index}_0 (Masculino / Padrão)`}
                      </label>
                      <textarea
                        value={currentSlot.text0}
                        onChange={(event) => updateSlotField(currentSlot.index, 'text0', event.target.value)}
                        aria-label={`text${currentSlot.index}_0`}
                        placeholder="Texto exibido ao falar com o NPC ($N para nome, $C para classe, $B para quebra de linha)…"
                        className={TEXTAREA_CLASS}
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-caption font-medium text-text-muted">
                        {`${schema.npcText.textPrefix}${currentSlot.index}_1 (Feminino / Alternativo)`}
                      </label>
                      <textarea
                        value={currentSlot.text1}
                        onChange={(event) => updateSlotField(currentSlot.index, 'text1', event.target.value)}
                        aria-label={`text${currentSlot.index}_1`}
                        placeholder="Opcional: variante feminina ou vazia para usar o texto padrão…"
                        className={TEXTAREA_CLASS}
                      />
                    </div>
                  </div>
                </div>
              )}

              {validationError && (
                <p className="text-label text-amber-400">{validationError}</p>
              )}
            </>
          )}
    </div>
  )
}

export function NpcTextPanel(props: NpcTextPanelProps) {
  return (
    <NpcTextPanelInner
      key={`npc-text-${props.textId ?? 'none'}-${props.engine}`}
      {...props}
    />
  )
}
