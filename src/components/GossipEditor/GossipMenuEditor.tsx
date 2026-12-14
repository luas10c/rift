import { useEffect, useEffectEvent, useState } from 'react'

import { ReactComponent as CopyIcon } from '#/assets/copy.svg'
import { ReactComponent as PlusIcon } from '#/assets/plus.svg'
import { RefreshButton } from '#/components/RefreshButton'
import { ReactComponent as TrashIcon } from '#/assets/trash.svg'
import { Scrollable } from '#/components/Scrollable'
import { executeQuery } from '#/bridge/database'
import type { DraftEntityType } from '#/bridge/drafts'
import type { ConditionScope } from '#/utils/conditions-sql'
import { EntityTabEmptySelection, EntityTabError } from '#/components/CreatureTabs/CreatureTabShell'
import { NumberField } from '#/components/NumberField'
import { QueryViewer } from '#/components/QueryViewer'
import { SelectField, type SelectFieldOption } from '#/components/SelectField'
import { TextField } from '#/components/TextField'
import { useRegisterSubTabDirty } from '#/state/editor-dirty'
import { cn } from '#/utils/cn'
import { copySqlWithFeedback, executeSqlWithFeedback } from '#/utils/execute-sql'
import {
  GOSSIP_OPTION_ICONS,
  GOSSIP_OPTION_TYPES,
  createEmptyGossipMenuRow,
  createEmptyGossipOptionRow,
  gossipMenuFullSyncStatements,
  gossipMenuOptionsSelectSql,
  gossipMenuSelectSql,
  gossipNextMenuIdSql,
  gossipReferencingCreaturesSql,
  invalidGossipMenuRows,
  invalidGossipOptionRows,
  mapGossipMenuRow,
  mapGossipOptionRow,
  mapNpcTextRow,
  npcTextSelectSql,
  resolveGossipSchema,
  runWithVerifiedFallback,
  type GossipMenuOptionRow,
  type GossipMenuRow,
  type GossipReferencingCreature,
  type GossipSchemaOverrides
} from '#/utils/gossip-sql'

import { NpcTextPanel } from './NpcTextPanel'

export type GossipCreatureContext = {
  entry: number
  name?: string
  onAssignMenuId: (menuId: number) => void
}

export type GossipMenuEditorProps = {
  menuId: number | null
  engine: string
  compact?: boolean
  dirtyScope?: { editor: DraftEntityType, tabId?: string }
  creatureContext?: GossipCreatureContext
  onOpenFullEditor?: (menuId: number) => void
  onOpenSubMenu?: (targetMenuId: number) => void
  onOpenBroadcastCatalog?: (broadcastTextId?: number) => void
  onOpenCreature?: (entry: number) => void
  onOpenConditions?: (scope: ConditionScope) => void
}

const ICON_OPTIONS: SelectFieldOption[] = GOSSIP_OPTION_ICONS.map((item) => ({
  value: item.value,
  label: item.label
}))

const TYPE_OPTIONS: SelectFieldOption[] = GOSSIP_OPTION_TYPES.map((item) => ({
  value: item.value,
  label: item.label
}))

function withFallbackOption(base: SelectFieldOption[], rawValue: string, prefix: string): SelectFieldOption[] {
  const val = rawValue.trim() || '0'
  if (base.some((opt) => opt.value === val)) return base
  return [{ value: val, label: `${val} · ${prefix} #${val}` }, ...base]
}

function optionIconBadge(rawIcon: string): string {
  switch (rawIcon.trim()) {
    case '1':
      return 'Vendor'
    case '2':
      return 'Taxi'
    case '3':
      return 'Trainer'
    case '4':
    case '5':
      return 'Gear'
    case '6':
      return 'Bank'
    case '8':
      return 'Tabard'
    case '9':
      return 'PvP'
    case '10':
      return 'Auction'
    default:
      return 'Chat'
  }
}

function GossipMenuEditorInner({
  menuId,
  engine,
  compact = false,
  dirtyScope,
  creatureContext,
  onOpenFullEditor,
  onOpenSubMenu,
  onOpenBroadcastCatalog,
  onOpenCreature,
  onOpenConditions
}: GossipMenuEditorProps & { menuId: number }) {
  const [schemaOverrides, setSchemaOverrides] = useState<GossipSchemaOverrides>({})
  const schema = (resolveGossipSchema(engine, schemaOverrides))

  const [menuRows, setMenuRows] = useState<GossipMenuRow[]>([])
  const [optionRows, setOptionRows] = useState<GossipMenuOptionRow[]>([])
  const [snapshot, setSnapshot] = useState('')
  const [referencingCreatures, setReferencingCreatures] = useState<GossipReferencingCreature[]>([])
  const [greetingPreview, setGreetingPreview] = useState('')
  const [selectedOptionId, setSelectedOptionId] = useState<string | null>(null)
  const [activeNpcTextId, setActiveNpcTextId] = useState<number | null>(null)
  const [showNpcTextEditor, setShowNpcTextEditor] = useState(false)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const serializeState = (menus: GossipMenuRow[], options: GossipMenuOptionRow[]) => JSON.stringify({
    menus: menus.map((row) => [row.menuId, row.textId, row.verifiedBuild]),
    options: options.map((row) => [
      row.menuId,
      row.optionId,
      row.optionIcon,
      row.optionText,
      row.optionBroadcastTextId,
      row.optionType,
      row.optionNpcFlag,
      row.actionMenuId,
      row.actionPoiId,
      row.boxCoded,
      row.boxMoney,
      row.boxText,
      row.boxBroadcastTextId,
      row.verifiedBuild
    ])
  })

  const loadGreetingPreview = async (textId: number) => {
    if (textId <= 0) {
      setGreetingPreview('')
      return
    }
    try {
      const baseSchema = resolveGossipSchema(engine)
      const { result: res, verifiedDisabled } = await runWithVerifiedFallback(
        baseSchema.npcText.verifiedColumn,
        (col) => executeQuery({
          query: npcTextSelectSql(engine, col === null ? { npcTextVerifiedColumn: null } : undefined),
          values: [textId],
          limit: 1,
          source: 'gossip-npc-preview',
          internal: true
        })
      )
      if (res.rows.length > 0) {
        const mapped = mapNpcTextRow(
          res.rows[0],
          engine,
          verifiedDisabled ? { npcTextVerifiedColumn: null } : undefined
        )
        const firstSlot = mapped.slots[0]
        setGreetingPreview(firstSlot?.text0 || firstSlot?.text1 || '')
      } else {
        setGreetingPreview('')
      }
    } catch {
      setGreetingPreview('')
    }
  }

  const loadData = async () => {
    setLoading(true)
    setError(null)
    try {
      const baseSchema = resolveGossipSchema(engine)
      const [menuAttempt, optAttempt, refsRes] = await Promise.all([
        runWithVerifiedFallback(baseSchema.menu.verifiedColumn, (col) => executeQuery({
          query: gossipMenuSelectSql(engine, col === null ? { menuVerifiedColumn: null } : undefined),
          values: [menuId],
          limit: 50,
          source: 'gossip-menu',
          internal: true
        })),
        runWithVerifiedFallback(baseSchema.option.verifiedColumn, (col) => executeQuery({
          query: gossipMenuOptionsSelectSql(engine, col === null ? { optionVerifiedColumn: null } : undefined),
          values: [menuId],
          limit: 100,
          source: 'gossip-menu-option',
          internal: true
        })),
        executeQuery({
          query: gossipReferencingCreaturesSql(engine),
          values: [menuId],
          limit: 50,
          source: 'gossip-refs',
          internal: true
        })
      ])

      const nextOverrides: GossipSchemaOverrides = {}
      if (menuAttempt.verifiedDisabled) nextOverrides.menuVerifiedColumn = null
      if (optAttempt.verifiedDisabled) nextOverrides.optionVerifiedColumn = null
      setSchemaOverrides(nextOverrides)

      const hasVerified = Boolean(baseSchema.menu.verifiedColumn) && !menuAttempt.verifiedDisabled
      const mappedMenus = menuAttempt.result.rows.map((row) => mapGossipMenuRow(row, hasVerified))
      const mappedOptions = optAttempt.result.rows.map((row) => mapGossipOptionRow(row))
      const mappedRefs: GossipReferencingCreature[] = refsRes.rows.map((row) => ({
        entry: Number(row[0] ?? 0),
        name: String(row[1] ?? ''),
        subname: String(row[2] ?? ''),
        npcflag: Number(row[3] ?? 0)
      }))

      setMenuRows(mappedMenus)
      setOptionRows(mappedOptions)
      setReferencingCreatures(mappedRefs)
      setSnapshot(serializeState(mappedMenus, mappedOptions))
      setSelectedOptionId(mappedOptions[0]?._id ?? null)

      const firstTextId = Number(mappedMenus[0]?.textId ?? 0)
      setActiveNpcTextId(firstTextId > 0 ? firstTextId : null)
      void loadGreetingPreview(firstTextId)
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setLoading(false)
    }
  }

  const loadDataOnMount = useEffectEvent(loadData)

  useEffect(() => {
    void loadDataOnMount()
  }, [engine, menuId])

  const dirty = snapshot !== '' && serializeState(menuRows, optionRows) !== snapshot

  useRegisterSubTabDirty(dirtyScope?.editor, dirtyScope?.tabId ?? 'gossip', dirty)

  const invalidMenu = (invalidGossipMenuRows(menuRows))
  const invalidOptions = (invalidGossipOptionRows(optionRows))
  const hasInvalid = invalidMenu.length > 0 || invalidOptions.length > 0

  const statements = hasInvalid
    ? []
    : gossipMenuFullSyncStatements(menuId, menuRows, optionRows, engine, schemaOverrides)

  const sql = (statements.join('\n'))

  const selectedOption = (optionRows.find((row) => row._id === selectedOptionId) ?? optionRows[0] ?? null)

  const handleAddMenuRow = () => {
    const next = createEmptyGossipMenuRow(menuId)
    setMenuRows((prev) => [...prev, next])
  }

  const handleUpdateMenuRow = (id: string, key: 'textId' | 'verifiedBuild', value: string) => {
    setMenuRows((prev) => prev.map((row) => (row._id === id ? { ...row, [key]: value } : row)))
    if (key === 'textId') {
      const parsed = Number(value)
      if (Number.isInteger(parsed) && parsed > 0) {
        setActiveNpcTextId(parsed)
      }
    }
  }

  const handleDeleteMenuRow = (id: string) => {
    setMenuRows((prev) => prev.filter((row) => row._id !== id))
  }

  const handleAddOption = () => {
    const maxOpt = optionRows.reduce((max, row) => {
      const parsed = Number(row.optionId)
      return Number.isFinite(parsed) ? Math.max(max, parsed) : max
    }, -1)
    const next = createEmptyGossipOptionRow(menuId, maxOpt + 1)
    setOptionRows((prev) => [...prev, next])
    setSelectedOptionId(next._id)
  }

  const handleDuplicateOption = (row: GossipMenuOptionRow) => {
    const maxOpt = optionRows.reduce((max, item) => {
      const parsed = Number(item.optionId)
      return Number.isFinite(parsed) ? Math.max(max, parsed) : max
    }, 0)
    const copy: GossipMenuOptionRow = {
      ...row,
      _id: `${row._id}-copy-${Date.now()}`,
      optionId: String(maxOpt + 1)
    }
    setOptionRows((prev) => [...prev, copy])
    setSelectedOptionId(copy._id)
  }

  const handleDeleteOption = (id: string) => {
    setOptionRows((prev) => {
      const next = prev.filter((row) => row._id !== id)
      if (selectedOptionId === id) {
        setSelectedOptionId(next[0]?._id ?? null)
      }
      return next
    })
  }

  const handleUpdateOption = (id: string, key: keyof GossipMenuOptionRow, value: string) => {
    setOptionRows((prev) => prev.map((row) => (row._id === id ? { ...row, [key]: value } : row)))
  }

  const handleSave = async () => {
    if (statements.length === 0) return
    setSaving(true)
    try {
      const ok = await executeSqlWithFeedback(statements, 'Full SQL', 'gossip')
      if (ok) {
        setSnapshot(serializeState(menuRows, optionRows))
        const firstTextId = Number(menuRows[0]?.textId ?? 0)
        void loadGreetingPreview(firstTextId)
      }
    } finally {
      setSaving(false)
    }
  }

  if (loading) {
    return (
      <div className="p-4 text-body text-text-muted">
        {`Carregando menu #${menuId}…`}
      </div>
    )
  }

  if (error) {
    return <EntityTabError title="Erro ao carregar gossip menu" error={error} onRetry={() => void loadData()} />
  }

  const otherReferencing = creatureContext
    ? referencingCreatures.filter((c) => c.entry !== creatureContext.entry)
    : referencingCreatures

  const parsedActionMenu = selectedOption ? Number(selectedOption.actionMenuId) : 0
  const hasSubMenu = schema.supportsSubMenus && Number.isInteger(parsedActionMenu) && parsedActionMenu > 0

  return (
    <div className="space-y-4 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-[14px] font-semibold text-(--color-workbench-foreground)">
              {`Gossip Menu #${menuId}`}
            </h3>
            <span className="rounded-md border border-(--input-border-color) bg-(--input-background) px-2 py-0.5 font-mono text-caption text-text-muted">
              {`${schema.menu.table} · ${schema.option.table}`}
            </span>
            {referencingCreatures.length > 0 && (
              <span
                className={cn(
                  'rounded-full border px-2 py-0.5 text-caption font-medium',
                  otherReferencing.length > 0
                    ? 'border-amber-500/40 bg-amber-500/10 text-amber-300'
                    : 'border-accent/40 bg-accent/10 text-accent'
                )}
              >
                {`${referencingCreatures.length} ${referencingCreatures.length === 1 ? 'criatura usa' : 'criaturas usam'} este MenuID`}
              </span>
            )}
          </div>
          <p className="mt-0.5 text-label text-text-muted">
            Edite textos vinculados em
            {' '}
            <code className="font-mono">{schema.menu.table}</code>
            {' '}
            e opções interativas em
            {' '}
            <code className="font-mono">{schema.option.table}</code>
            .
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {compact && onOpenFullEditor && (
            <button
              type="button"
              onClick={() => onOpenFullEditor(menuId)}
              className="h-8 rounded-md border border-accent/45 bg-accent/10 px-2.5 text-label font-medium text-accent transition-colors hover:bg-accent/20"
            >
              Abrir editor completo
            </button>
          )}
          <RefreshButton
            aria-label="Recarregar Gossip Menu"
            refreshing={loading}
            onRefresh={() => void loadData()}
            className="flex size-8 items-center justify-center rounded-md border border-(--input-border-color) bg-(--input-background) text-text-muted transition-colors hover:text-(--color-workbench-foreground)"
            iconClassName="size-3.5"
          />
          <QueryViewer
            title={`Query — ${schema.menu.table} & ${schema.option.table}`}
            sql={sql}
            dirtyCount={dirty && !hasInvalid ? 1 : 0}
            canExecute={dirty && statements.length > 0}
            executingSql={saving}
            onCopy={() => void copySqlWithFeedback(sql)}
            onExecute={() => void handleSave()}
            triggerClassName="h-8"
          />
        </div>
      </div>

      {otherReferencing.length > 0 && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/8 px-3.5 py-2.5">
          <p className="text-label font-medium text-amber-200">
            Menu compartilhado: alterações neste MenuID também afetam outras criaturas.
          </p>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {otherReferencing.slice(0, 8).map((c) => (
              <button
                key={c.entry}
                type="button"
                disabled={!onOpenCreature}
                onClick={() => onOpenCreature?.(c.entry)}
                className="rounded border border-(--input-border-color) bg-(--input-background) px-2 py-0.5 text-[11.5px] text-text-muted transition-colors hover:text-(--color-workbench-foreground) disabled:cursor-default"
              >
                <span className="font-mono text-accent">{`#${c.entry}`}</span>
                {' '}
                <span>{c.name || 'Sem nome'}</span>
              </button>
            ))}
            {otherReferencing.length > 8 && (
              <span className="self-center text-caption text-text-muted">
                {`+${otherReferencing.length - 8} mais`}
              </span>
            )}
          </div>
        </div>
      )}

      <div className="rounded-xl border border-(--input-border-color) bg-[color-mix(in_srgb,var(--input-background)_75%,transparent)] p-3.5">
        <div className="mb-2 flex items-center justify-between gap-2">
          <span className="text-caption font-semibold tracking-wider text-text-muted uppercase">
            Preview in-game do Gossip
          </span>
          {activeNpcTextId !== null && activeNpcTextId > 0 && (
            <button
              type="button"
              onClick={() => setShowNpcTextEditor((prev) => !prev)}
              className="text-label font-medium text-accent hover:underline"
            >
              {showNpcTextEditor
                ? `Ocultar editor de ${schema.npcText.table} #${activeNpcTextId}`
                : `Editar ${schema.npcText.table} #${activeNpcTextId}`}
            </button>
          )}
        </div>
        <p className="text-body leading-relaxed whitespace-pre-wrap text-(--color-workbench-foreground)">
          {greetingPreview.trim() !== ''
            ? greetingPreview
            : activeNpcTextId
              ? `(Sem texto preenchido para ${schema.npcText.table} #${activeNpcTextId})`
              : `(Nenhum TextID definido em ${schema.menu.table})`}
        </p>
        {optionRows.length > 0 && (
          <div className="mt-3 space-y-1 border-t border-(--input-border-color)/60 pt-2.5">
            {optionRows.map((opt) => {
              const targetSub = Number(opt.actionMenuId)
              const hasTargetSub = schema.supportsSubMenus && Number.isInteger(targetSub) && targetSub > 0
              return (
                <div key={opt._id} className="flex flex-wrap items-center justify-between gap-2 text-[12.5px]">
                  <button
                    type="button"
                    onClick={() => setSelectedOptionId(opt._id)}
                    className={cn(
                      'flex items-center gap-2 rounded px-1.5 py-0.5 text-left transition-colors',
                      selectedOption?._id === opt._id
                        ? 'bg-accent/15 text-accent'
                        : 'text-(--color-workbench-foreground) hover:bg-(--input-background)'
                    )}
                  >
                    <span className="rounded border border-(--input-border-color) px-1 py-0.5 font-mono text-micro text-text-muted">
                      {optionIconBadge(opt.optionIcon)}
                    </span>
                    <span>{opt.optionText || `(Opção #${opt.optionId} sem texto)`}</span>
                  </button>
                  {hasTargetSub && onOpenSubMenu && (
                    <button
                      type="button"
                      onClick={() => onOpenSubMenu(targetSub)}
                      className="rounded border border-accent/40 bg-accent/10 px-2 py-0.5 font-mono text-caption text-accent transition-colors hover:bg-accent/20"
                    >
                      {`Submenu #${targetSub} →`}
                    </button>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </div>

      <section className="rounded-xl border border-(--input-border-color) bg-card p-3.5">
        <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
          <h4 className="text-caption font-semibold tracking-wider text-text-muted uppercase">
            {`${schema.menu.table} (Textos do menu)`}
          </h4>
          <button
            type="button"
            onClick={handleAddMenuRow}
            className="inline-flex h-7 items-center gap-1 rounded-md border border-(--input-border-color) bg-(--input-background) px-2.5 text-label font-medium text-text-muted transition-colors hover:text-(--color-workbench-foreground)"
          >
            <PlusIcon className="size-3.5" />
            Adicionar TextID
          </button>
        </div>

        {menuRows.length === 0
          ? (
              <p className="text-[12.5px] text-text-secondary">
                {`Nenhuma linha em ${schema.menu.table} para MenuID #${menuId}. Clique em "Adicionar TextID" para vincular um ${schema.npcText.table}.`}
              </p>
            )
          : (
              <div className="space-y-2">
                {menuRows.map((row) => {
                  const parsedTextId = Number(row.textId)
                  const validTextId = Number.isInteger(parsedTextId) && parsedTextId > 0
                  return (
                    <div key={row._id} className="flex flex-wrap items-end gap-2">
                      <div className="w-40">
                        <label className="mb-1 block text-caption font-medium text-text-muted">
                          {schema.menu.textIdColumn}
                        </label>
                        <NumberField
                          value={row.textId}
                          min={0}
                          onChange={(event) => handleUpdateMenuRow(row._id, 'textId', event.target.value)}
                          aria-label={schema.menu.textIdColumn}
                          className="h-8"
                        />
                      </div>
                      {schema.menu.verifiedColumn && (
                        <div className="w-36">
                          <label className="mb-1 block text-caption font-medium text-text-muted">
                            {schema.menu.verifiedColumn}
                          </label>
                          <NumberField
                            value={row.verifiedBuild}
                            onChange={(event) => handleUpdateMenuRow(row._id, 'verifiedBuild', event.target.value)}
                            aria-label={schema.menu.verifiedColumn}
                            className="h-8"
                          />
                        </div>
                      )}
                      {validTextId && (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              setActiveNpcTextId(parsedTextId)
                              setShowNpcTextEditor(true)
                            }}
                            className="h-8 rounded-md border border-(--input-border-color) bg-(--input-background) px-2.5 text-label font-medium text-accent transition-colors hover:border-accent/45"
                          >
                            {`Editar ${schema.npcText.table} #${parsedTextId}`}
                          </button>
                          {onOpenConditions && (
                            <button
                              type="button"
                              onClick={() => onOpenConditions({
                                sourceType: 14,
                                sourceGroup: menuId,
                                sourceEntry: parsedTextId,
                                sourceId: 0
                              })}
                              className="h-8 rounded-md border border-(--input-border-color) bg-(--input-background) px-2.5 text-label font-medium text-text-muted transition-colors hover:border-accent/45 hover:text-accent"
                            >
                              Condições (14)
                            </button>
                          )}
                        </>
                      )}
                      <button
                        type="button"
                        onClick={() => handleDeleteMenuRow(row._id)}
                        aria-label="Remover vínculo de texto"
                        className="flex size-8 items-center justify-center rounded-md border border-(--input-border-color) bg-(--input-background) text-text-muted transition-colors hover:border-red-500/40 hover:text-red-400"
                      >
                        <TrashIcon className="size-3.5" />
                      </button>
                    </div>
                  )
                })}
              </div>
            )}

        {showNpcTextEditor && (
          <div className="mt-3 rounded-xl border border-(--input-border-color) bg-background/60">
            <NpcTextPanel
              textId={activeNpcTextId}
              engine={engine}
              compact
              dirtyScope={dirtyScope
                ? { editor: dirtyScope.editor, tabId: `${dirtyScope.tabId ?? 'gossip'}-npctext` }
                : undefined}
              onCreatedId={(newId) => {
                if (menuRows.length === 0) {
                  const row = createEmptyGossipMenuRow(menuId)
                  row.textId = String(newId)
                  setMenuRows([row])
                } else {
                  setMenuRows((prev) => prev.map((r, i) => (i === 0 ? { ...r, textId: String(newId) } : r)))
                }
                setActiveNpcTextId(newId)
              }}
              onSaved={(saved) => {
                setGreetingPreview(saved.slots[0]?.text0 || saved.slots[0]?.text1 || '')
              }}
            />
          </div>
        )}
      </section>

      <section className="space-y-3 rounded-xl border border-(--input-border-color) bg-card p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="text-caption font-semibold tracking-wider text-text-muted uppercase">
            {`${schema.option.table} (${optionRows.length})`}
          </h4>
          <button
            type="button"
            onClick={handleAddOption}
            className="inline-flex h-7 items-center gap-1 rounded-md border border-(--input-border-color) bg-(--input-background) px-2.5 text-label font-medium text-text-muted transition-colors hover:text-(--color-workbench-foreground)"
          >
            <PlusIcon className="size-3.5" />
            Adicionar opção
          </button>
        </div>

        {optionRows.length === 0
          ? (
              <p className="text-[12.5px] text-text-secondary">
                {`Nenhuma opção em ${schema.option.table} para MenuID #${menuId}.`}
              </p>
            )
          : (
              <div className="grid grid-cols-1 gap-3 xl:grid-cols-[minmax(0,1fr)_minmax(340px,1.15fr)]">
                <Scrollable className="max-h-96 rounded-lg border border-(--input-border-color)">
                  <div className="divide-y divide-[color-mix(in_srgb,var(--input-border-color)_50%,transparent)]">
                    {optionRows.map((row) => {
                      const active = selectedOption?._id === row._id
                      const subId = Number(row.actionMenuId)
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
                            onClick={() => setSelectedOptionId(row._id)}
                            className="min-w-0 flex-1 text-left"
                          >
                            <div className="flex items-center gap-1.5">
                              <span className="font-mono text-[11.5px] font-semibold text-accent">
                                {`#${row.optionId}`}
                              </span>
                              <span className="rounded border border-(--input-border-color) px-1 text-micro text-text-muted">
                                {optionIconBadge(row.optionIcon)}
                              </span>
                              {Number.isInteger(subId) && subId > 0 && (
                                <span className="rounded bg-accent/15 px-1 font-mono text-micro text-accent">
                                  {`→ #${subId}`}
                                </span>
                              )}
                            </div>
                            <p className="mt-0.5 truncate text-[12.5px] text-(--color-workbench-foreground)">
                              {row.optionText || '(sem texto)'}
                            </p>
                          </button>
                          <div className="flex shrink-0 items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleDuplicateOption(row)}
                              aria-label={`Duplicar opção ${row.optionId}`}
                              className="flex size-7 items-center justify-center rounded border border-transparent text-text-muted transition-colors hover:border-(--input-border-color) hover:text-(--color-workbench-foreground)"
                            >
                              <CopyIcon className="size-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteOption(row._id)}
                              aria-label={`Remover opção ${row.optionId}`}
                              className="flex size-7 items-center justify-center rounded border border-transparent text-text-muted transition-colors hover:border-red-500/40 hover:text-red-400"
                            >
                              <TrashIcon className="size-3.5" />
                            </button>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                </Scrollable>

                {selectedOption && (
                  <div className="space-y-3 rounded-lg border border-(--input-border-color) bg-background/40 p-3">
                    {onOpenConditions && (
                      <div className="flex items-center justify-between gap-2 border-b border-(--input-border-color)/60 pb-2">
                        <span className="font-mono text-[11.5px] font-semibold text-text-muted">
                          {`Opção #${selectedOption.optionId}`}
                        </span>
                        <button
                          type="button"
                          onClick={() => onOpenConditions({
                            sourceType: 15,
                            sourceGroup: menuId,
                            sourceEntry: Math.trunc(Number(selectedOption.optionId) || 0),
                            sourceId: 0
                          })}
                          className="rounded-md border border-(--input-border-color) bg-(--input-background) px-2.5 py-1 text-[11.5px] font-medium text-text-muted transition-colors hover:border-accent/45 hover:text-accent"
                        >
                          Condições da opção (15)
                        </button>
                      </div>
                    )}
                    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                      <div>
                        <label className="mb-1 block text-caption font-medium text-text-muted">
                          {schema.option.optionIdColumn}
                        </label>
                        <NumberField
                          value={selectedOption.optionId}
                          min={0}
                          onChange={(event) => handleUpdateOption(selectedOption._id, 'optionId', event.target.value)}
                          aria-label={schema.option.optionIdColumn}
                          className="h-8"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="mb-1 block text-caption font-medium text-text-muted">
                          {schema.option.optionIconColumn}
                        </label>
                        <SelectField
                          size="sm"
                          value={selectedOption.optionIcon}
                          onValueChange={(value) => handleUpdateOption(selectedOption._id, 'optionIcon', value)}
                          options={withFallbackOption(ICON_OPTIONS, selectedOption.optionIcon, 'Icon')}
                          aria-label={schema.option.optionIconColumn}
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-caption font-medium text-text-muted">
                          {schema.option.optionNpcFlagColumn}
                        </label>
                        <NumberField
                          value={selectedOption.optionNpcFlag}
                          min={0}
                          onChange={(event) => handleUpdateOption(selectedOption._id, 'optionNpcFlag', event.target.value)}
                          aria-label={schema.option.optionNpcFlagColumn}
                          className="h-8"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      {schema.option.optionTypeColumn && (
                        <div>
                          <label className="mb-1 block text-caption font-medium text-text-muted">
                            {schema.option.optionTypeColumn}
                          </label>
                          <SelectField
                            size="sm"
                            value={selectedOption.optionType}
                            onValueChange={(value) => handleUpdateOption(selectedOption._id, 'optionType', value)}
                            options={withFallbackOption(TYPE_OPTIONS, selectedOption.optionType, 'OptionType')}
                            aria-label={schema.option.optionTypeColumn}
                          />
                        </div>
                      )}
                      {schema.option.optionBroadcastTextIdColumn && (
                        <div>
                          <div className="mb-1 flex items-center justify-between gap-2">
                            <label className="text-caption font-medium text-text-muted">
                              {schema.option.optionBroadcastTextIdColumn}
                            </label>
                            {schema.broadcastText.supported && onOpenBroadcastCatalog && (
                              <button
                                type="button"
                                onClick={() => onOpenBroadcastCatalog(Number(selectedOption.optionBroadcastTextId) || undefined)}
                                className="text-caption text-accent hover:underline"
                              >
                                Catálogo
                              </button>
                            )}
                          </div>
                          <NumberField
                            value={selectedOption.optionBroadcastTextId}
                            min={0}
                            onChange={(event) => handleUpdateOption(selectedOption._id, 'optionBroadcastTextId', event.target.value)}
                            aria-label={schema.option.optionBroadcastTextIdColumn}
                            className="h-8"
                          />
                        </div>
                      )}
                    </div>

                    <div>
                      <label className="mb-1 block text-caption font-medium text-text-muted">
                        {schema.option.optionTextColumn}
                      </label>
                      <TextField
                        value={selectedOption.optionText}
                        onChange={(event) => handleUpdateOption(selectedOption._id, 'optionText', event.target.value)}
                        aria-label={schema.option.optionTextColumn}
                        placeholder="Texto clicável exibido ao jogador…"
                        className="h-8"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                      <div>
                        <div className="mb-1 flex items-center justify-between gap-1">
                          <label className="text-caption font-medium text-text-muted">
                            {schema.option.actionMenuIdColumn}
                          </label>
                          {hasSubMenu && onOpenSubMenu && (
                            <button
                              type="button"
                              onClick={() => onOpenSubMenu(parsedActionMenu)}
                              className="text-caption font-medium text-accent hover:underline"
                            >
                              Abrir
                            </button>
                          )}
                        </div>
                        <NumberField
                          value={selectedOption.actionMenuId}
                          min={0}
                          onChange={(event) => handleUpdateOption(selectedOption._id, 'actionMenuId', event.target.value)}
                          aria-label={schema.option.actionMenuIdColumn}
                          className="h-8"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-caption font-medium text-text-muted">
                          {schema.option.actionPoiIdColumn}
                        </label>
                        <NumberField
                          value={selectedOption.actionPoiId}
                          min={0}
                          onChange={(event) => handleUpdateOption(selectedOption._id, 'actionPoiId', event.target.value)}
                          aria-label={schema.option.actionPoiIdColumn}
                          className="h-8"
                        />
                      </div>
                      {schema.option.verifiedColumn && (
                        <div>
                          <label className="mb-1 block text-caption font-medium text-text-muted">
                            {schema.option.verifiedColumn}
                          </label>
                          <NumberField
                            value={selectedOption.verifiedBuild}
                            onChange={(event) => handleUpdateOption(selectedOption._id, 'verifiedBuild', event.target.value)}
                            aria-label={schema.option.verifiedColumn}
                            className="h-8"
                          />
                        </div>
                      )}
                    </div>

                    <div className="grid grid-cols-2 gap-2.5 border-t border-(--input-border-color)/60 pt-2.5 sm:grid-cols-3">
                      <div>
                        <label className="mb-1 block text-caption font-medium text-text-muted">
                          {schema.option.boxCodedColumn}
                        </label>
                        <NumberField
                          value={selectedOption.boxCoded}
                          min={0}
                          max={1}
                          onChange={(event) => handleUpdateOption(selectedOption._id, 'boxCoded', event.target.value)}
                          aria-label={schema.option.boxCodedColumn}
                          className="h-8"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-caption font-medium text-text-muted">
                          {`${schema.option.boxMoneyColumn} (copper)`}
                        </label>
                        <NumberField
                          value={selectedOption.boxMoney}
                          min={0}
                          onChange={(event) => handleUpdateOption(selectedOption._id, 'boxMoney', event.target.value)}
                          aria-label={schema.option.boxMoneyColumn}
                          className="h-8"
                        />
                      </div>
                      {schema.option.boxBroadcastTextIdColumn && (
                        <div>
                          <label className="mb-1 block text-caption font-medium text-text-muted">
                            {schema.option.boxBroadcastTextIdColumn}
                          </label>
                          <NumberField
                            value={selectedOption.boxBroadcastTextId}
                            min={0}
                            onChange={(event) => handleUpdateOption(selectedOption._id, 'boxBroadcastTextId', event.target.value)}
                            aria-label={schema.option.boxBroadcastTextIdColumn}
                            className="h-8"
                          />
                        </div>
                      )}
                      <div className="col-span-full">
                        <label className="mb-1 block text-caption font-medium text-text-muted">
                          {schema.option.boxTextColumn}
                        </label>
                        <TextField
                          value={selectedOption.boxText}
                          onChange={(event) => handleUpdateOption(selectedOption._id, 'boxText', event.target.value)}
                          aria-label={schema.option.boxTextColumn}
                          placeholder="Texto da caixa de confirmação (opcional)…"
                          className="h-8"
                        />
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}
      </section>

      {hasInvalid && (
        <p className="text-label text-amber-400">
          Corrija os campos numéricos inválidos em
          {' '}
          {invalidMenu.length > 0 ? schema.menu.table : schema.option.table}
          {' '}
          antes de executar a query.
        </p>
      )}
    </div>
  )
}

export function GossipMenuEditor(props: GossipMenuEditorProps) {
  const { menuId, engine, creatureContext, onOpenFullEditor } = props
  const [linkInput, setLinkInput] = useState('')
  const [creating, setCreating] = useState(false)
  const [createError, setCreateError] = useState<string | null>(null)

  const handleGenerateAndAssign = async () => {
    if (!creatureContext) return
    setCreating(true)
    setCreateError(null)
    try {
      const result = await executeQuery({
        query: gossipNextMenuIdSql(engine),
        limit: 1,
        source: 'gossip-next-menu',
        internal: true
      })
      const nextId = Math.max(1, Number(result.rows[0]?.[0] ?? 1))
      creatureContext.onAssignMenuId(nextId)
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : String(err))
    } finally {
      setCreating(false)
    }
  }

  if (menuId === null || menuId <= 0) {
    if (creatureContext) {
      const parsedLink = Number(linkInput.trim())
      const canLink = Number.isInteger(parsedLink) && parsedLink > 0
      return (
        <div className="p-4">
          <div className="rounded-xl border border-(--input-border-color) bg-card p-5">
            <h3 className="text-[14px] font-semibold text-(--color-workbench-foreground)">
              Nenhum gossip_menu_id vinculado a esta criatura
            </h3>
            <p className="mt-1 text-[12.5px] leading-relaxed text-text-muted">
              Para exibir opções de diálogo no NPC, defina um
              {' '}
              <code className="font-mono">gossip_menu_id</code>
              {' '}
              (lembre-se também de habilitar a flag
              {' '}
              <code className="font-mono">UNIT_NPC_FLAG_GOSSIP (1)</code>
              {' '}
              em
              {' '}
              <code className="font-mono">npcflag</code>
              ).
            </p>
            <div className="mt-4 flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                disabled={creating}
                onClick={() => void handleGenerateAndAssign()}
                className="h-9 rounded-md bg-(--button-primary-background) px-3.5 text-body font-medium text-(--button-primary-foreground) transition-colors hover:bg-(--button-primary-hover-background) disabled:opacity-50"
              >
                {creating ? 'Buscando livre…' : 'Gerar próximo MenuID livre'}
              </button>
              <div className="flex items-center gap-1.5">
                <NumberField
                  value={linkInput}
                  min={1}
                  placeholder="MenuID existente"
                  aria-label="Vincular MenuID existente"
                  onChange={(event) => setLinkInput(event.target.value)}
                  className="h-9 w-36"
                />
                <button
                  type="button"
                  disabled={!canLink}
                  onClick={() => {
                    if (canLink) creatureContext.onAssignMenuId(parsedLink)
                  }}
                  className="h-9 rounded-md border border-(--input-border-color) bg-(--input-background) px-3 text-[12.5px] font-medium text-text-muted transition-colors hover:text-(--color-workbench-foreground) disabled:opacity-50"
                >
                  Vincular ID
                </button>
              </div>
              {onOpenFullEditor && (
                <button
                  type="button"
                  onClick={() => onOpenFullEditor(0)}
                  className="h-9 rounded-md border border-(--input-border-color) bg-(--input-background) px-3 text-[12.5px] font-medium text-accent transition-colors hover:border-accent/45"
                >
                  Explorar catálogo em /gossip
                </button>
              )}
            </div>
            {createError && (
              <p className="mt-2 text-label text-red-400">{createError}</p>
            )}
          </div>
        </div>
      )
    }

    return (
      <EntityTabEmptySelection
        title="Selecione um menu à esquerda ou informe um MenuID."
        description="Você pode editar gossip_menu, gossip_menu_option, npc_text e broadcast_text no mesmo lugar."
      />
    )
  }

  return (
    <GossipMenuEditorInner
      key={`gossip-menu-${menuId}-${engine}`}
      {...props}
      menuId={menuId}
    />
  )
}
