import React, { useEffect, useEffectEvent, useRef, useState } from 'react'
import { useDebouncedValue } from '@tanstack/react-pacer'
import { useTranslation } from 'react-i18next'

import { cn } from '#/utils/cn'
import fallbackItemIcon from '#/assets/icons/inv_misc_questionmark.png'
import { ReactComponent as SearchIcon } from '#/assets/magnifying-glass.svg'
import { ReactComponent as SparklesIcon } from '#/assets/sparkles.svg'
import { ReactComponent as ChevronDownIcon } from '#/assets/chevron-down.svg'
import { ReactComponent as ChevronUpIcon } from '#/assets/chevron-up.svg'
import { ReactComponent as FilterIcon } from '#/assets/funnel.svg'
import { ReactComponent as WarningIcon } from '#/assets/warning.svg'
import { Scrollable } from '#/components/Scrollable'
import { executeCountQuery, executeQuery } from '#/bridge/database'
import { buildGameObjectBatchSql, buildGameObjectFullSql } from '#/utils/gameobject-sql'
import { FactionField } from '#/components/FactionField'
import { GameObjectDataFields } from '#/components/GameObjectDataFields'
import { RowActionsMenu } from '#/components/RowActionsMenu'
import {
  GOInvolvedInTabs,
  GOLocalesTab,
  GOQuestAttachmentsTab,
  GOSpawnTab,
  GOTemplateAddonTab
} from '#/components/GameObjectTabs'
import { ItemLootTab } from '#/components/ItemTabs/ItemLootTab'
import { SmartAiEditor } from '#/components/SmartAiEditor'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { toast } from '#/components/Toaster'
import { useActiveConnection, useConnectionStore } from '#/state/connection'
import {
  getEntitySearchState,
  hasActiveEntitySearch,
  setEntitySearchState
} from '#/state/entity-search-state'
import { EditorDraftActions } from '#/components/EditorDraftActions'
import { InlineDraftRecoveryBanner } from '#/components/DraftRecoveryDialog'
import { UnsavedChangesAlert } from '#/components/UnsavedChangesAlert'
import { EntityAiChatDrawer } from '#/components/EntityAi/EntityAiChatDrawer'
import { useEntityEditorLifecycle } from '#/hooks/use-entity-editor-lifecycle'
import {
  DEFAULT_ENGINE,
  buildGameObjectCountQuery,
  buildGameObjectFullRowQuery,
  buildGameObjectSearchQuery,
  gameObjectRowToFormValues,
  getEngineSpec,
  isTemplateFieldVisible,
  normalizeEngine,
  useEngineDefinitions,
  type GameObjectSearchFilters
} from '#/engines'
import { EntityQueryTab } from '#/components/EntityQueryTab'
import { MetaList, MetaItem, MetaDivider } from '#/components/MetaList'
import * as Dialog from '#/components/Dialog'
import { ReactComponent as CloseIcon } from '#/assets/x.svg'
import { executeSqlWithFeedback } from '#/utils/execute-sql'
import { BitmaskField } from '#/components/BitmaskField'
import { ItemEntryField } from '#/components/ItemEntryField'
import { NumberField } from '#/components/NumberField'
import { FilterChip } from '#/components/FilterChip'
import { TextField } from '#/components/TextField'
import { Button } from '#/components/Button'
import { Spinner } from '#/components/Spinner'
import { TableFiltersDrawer } from '#/components/TableFiltersDrawer'
import * as Checkbox from '#/components/Checkbox'
import { Tabs } from '#/components/Tabs'
import { createEntityFieldHelpers, EntitySection } from '#/components/EntityEditor/EntityFormFields'
import { FormField } from '#/components/FormField'
import { IdField } from '#/components/IdField'
import { isAiChatAvailable } from '#/bridge/ai'
import { useAppConfig } from '#/bridge/config'
import { EntityFormSkeleton } from '#/components/EntityEditor/EntityFormSkeletonSimple'
import { EntityWorkspaceShell } from '#/components/EntityEditor/EntityWorkspaceShell'
import { EditorActionBar } from '#/components/EntityEditor/EditorActionBar'
import { OpenDocumentTabs } from '#/components/EntityEditor/OpenDocumentTabs'
import { EntityResultsTable } from '#/components/EntityEditor/EntityResultsTable'
import { useHotkeys } from '@tanstack/react-hotkeys'
import { formatShortcut, isMacosPlatform } from '#/utils/format-shortcut'

const GAMEOBJECT_TYPE_COLORS: Record<string, string> = {
  '0': '#8B949E', // Door
  '1': '#F59E0B', // Button
  '2': '#FACC15', // Questgiver
  '3': '#D97706', // Chest
  '4': '#A78BFA', // Binder
  '5': '#94A3B8', // Generic
  '6': '#EF4444', // Trap
  '7': '#A16207', // Chair
  '8': '#8B5CF6', // Spell Focus
  '9': '#64748B', // Text
  '10': '#22C55E', // Goober
  '11': '#06B6D4', // Transport
  '12': '#DC2626', // Area Damage
  '13': '#38BDF8', // Camera
  '14': '#64748B', // Map Object
  '15': '#0EA5E9', // Moving Transport
  '16': '#F97316', // Duel Arbiter
  '17': '#14B8A6', // Fishing Node
  '18': '#A855F7', // Ritual
  '19': '#EC4899', // Mailbox
  '21': '#3B82F6', // Guard Post
  '22': '#7C3AED', // Spell Caster
  '23': '#0D9488', // Meeting Stone
  '24': '#E11D48', // Flag Stand
  '25': '#2DD4BF', // Fishing Hole
  '26': '#BE123C', // Flag Drop
  '27': '#84CC16', // Minigame
  '29': '#EF4444', // Capture Point
  '30': '#C084FC', // Aura Generator
  '31': '#6366F1', // Dungeon Difficulty
  '32': '#D946EF', // Barber Chair
  '33': '#B91C1C', // Destructible Building
  '34': '#D4A017'
}

function gameObjectTypeColorFromValue(value: string): string {
  return GAMEOBJECT_TYPE_COLORS[value] ?? GAMEOBJECT_TYPE_COLORS['5']
}

function gameObjectTypeLabelFromValue(value: string): string {
  return GAMEOBJECT_TYPE_OPTIONS.find((o) => o.value === value)?.label.split(' — ')[1] ?? 'Unknown'
}

const GAMEOBJECT_TYPE_OPTIONS = [
  { value: '0', label: '0 — Door' },
  { value: '1', label: '1 — Button' },
  { value: '2', label: '2 — Questgiver' },
  { value: '3', label: '3 — Chest' },
  { value: '4', label: '4 — Binder' },
  { value: '5', label: '5 — Generic' },
  { value: '6', label: '6 — Trap' },
  { value: '7', label: '7 — Chair' },
  { value: '8', label: '8 — Spell Focus' },
  { value: '9', label: '9 — Text' },
  { value: '10', label: '10 — Goober' },
  { value: '11', label: '11 — Transport' },
  { value: '12', label: '12 — Area Damage' },
  { value: '13', label: '13 — Camera' },
  { value: '14', label: '14 — Map Object' },
  { value: '15', label: '15 — Moving Transport' },
  { value: '16', label: '16 — Duel Arbiter' },
  { value: '17', label: '17 — Fishing Node' },
  { value: '18', label: '18 — Ritual' },
  { value: '19', label: '19 — Mailbox' },
  { value: '21', label: '21 — Guard Post' },
  { value: '22', label: '22 — Spell Caster' },
  { value: '23', label: '23 — Meeting Stone' },
  { value: '24', label: '24 — Flag Stand' },
  { value: '25', label: '25 — Fishing Hole' },
  { value: '26', label: '26 — Flag Drop' },
  { value: '27', label: '27 — Minigame' },
  { value: '29', label: '29 — Capture Point' },
  { value: '30', label: '30 — Aura Generator' },
  { value: '31', label: '31 — Dungeon Difficulty' },
  { value: '32', label: '32 — Barber Chair' },
  { value: '33', label: '33 — Destructible Building' },
  { value: '34', label: '34 — Guild Bank' }
]

const DATA_FIELD_COUNT = 32

interface GameObjectRow {
  entry: number
  name: string
  type: number
  displayid: number
  size: number
  ainame: string
  scriptname: string
}

const EMPTY_FORM: Record<string, string> = (() => {
  const v: Record<string, string> = {}
  const keys = [
    'entry',
    'name',
    'type',
    'displayid',
    'iconname',
    'size',
    'ainame',
    'scriptname',
    'castbarcaption',
    'unk1',
    'faction',
    'flags',
    'questitem1',
    'questitem2',
    'questitem3',
    'questitem4',
    'questitem5',
    'questitem6',
    'unkint32',
    'verifiedbuild'
  ]
  for (let i = 0; i < DATA_FIELD_COUNT; i++) keys.push(`data${i}`)
  for (const key of keys) v[key] = '0'
  v.name = ''
  v.type = '0'
  v.iconname = ''
  v.size = '1'
  v.verifiedbuild = '0'
  v.ainame = ''
  v.scriptname = ''
  v.castbarcaption = ''
  v.unk1 = ''
  return v
})()

type GameObjectTableColumn = {
  key: keyof GameObjectRow
  label: string
  sortable?: boolean
  optional?: boolean
  defaultVisible?: boolean
}

const COLUMNS: Array<GameObjectTableColumn> = [
  { key: 'entry', label: 'Entry', sortable: true },
  { key: 'name', label: 'Name', sortable: true },
  { key: 'type', label: 'Type', sortable: true, optional: true, defaultVisible: true },
  { key: 'displayid', label: 'DisplayID', sortable: true, optional: true, defaultVisible: true },
  { key: 'size', label: 'Size', sortable: true, optional: true, defaultVisible: true },
  { key: 'ainame', label: 'AIName', sortable: true, optional: true, defaultVisible: true },
  { key: 'scriptname', label: 'ScriptName', sortable: true, optional: true, defaultVisible: true }
]

const GAMEOBJECT_TABLE_COLUMNS_STORAGE_KEY = 'rift:gameobjects:table-columns'

function readVisibleGameObjectColumns(): Array<GameObjectTableColumn> {
  try {
    const raw = window.localStorage.getItem(GAMEOBJECT_TABLE_COLUMNS_STORAGE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as { hidden?: string[], order?: string[] }
      const hidden = new Set<string>(parsed.hidden ?? [])
      const byKey = new Map<string, GameObjectTableColumn>(COLUMNS.map((col) => [col.key, col]))
      const ordered: Array<GameObjectTableColumn> = []
      const seen = new Set<string>()
      if (Array.isArray(parsed.order)) {
        for (const key of parsed.order) {
          const col = byKey.get(key)
          if (col && !seen.has(key) && (!col.optional || !hidden.has(key))) {
            ordered.push(col)
            seen.add(key)
          }
        }
      }
      for (const col of COLUMNS) {
        if (!seen.has(col.key) && (!col.optional || !hidden.has(col.key))) {
          ordered.push(col)
        }
      }
      if (ordered.some((col) => col.key === 'entry') && ordered.some((col) => col.key === 'name')) {
        return ordered
      }
    }
  } catch {
    /* storage unavailable */
  }
  return COLUMNS.filter((col) => !col.optional || col.defaultVisible)
}

function persistGameObjectTableColumns(columns: Array<GameObjectTableColumn>) {
  try {
    const visibleKeys = new Set<string>(columns.map((col) => col.key))
    const hidden = COLUMNS.filter((col) => col.optional && !visibleKeys.has(col.key)).map((col) => col.key)
    const order = columns.map((col) => col.key)
    window.localStorage.setItem(GAMEOBJECT_TABLE_COLUMNS_STORAGE_KEY, JSON.stringify({ hidden, order }))
  } catch {
    /* storage unavailable */
  }
}

const GAMEOBJECT_TABS = [
  'Template',
  'Template Addon',
  'Locales',
  'Quest Starter',
  'Quest Ender',
  'Loot',
  'Spawn',
  'Involved in',
  'SmartAI',
  'Query'
] as const
type GameObjectTab = typeof GAMEOBJECT_TABS[number]

function isGameObjectTab(value: string | undefined): value is GameObjectTab {
  return GAMEOBJECT_TABS.includes(value as GameObjectTab)
}

type OpenGameObjectTab = {
  id: string
  entry: number | null
  title: string
}

const OPEN_GAMEOBJECT_TABS_STORAGE_KEY = 'rift:gameobject-open-tabs'

function readOpenGameObjectTabs(): OpenGameObjectTab[] {
  try {
    const raw = window.localStorage.getItem(OPEN_GAMEOBJECT_TABS_STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw) as OpenGameObjectTab[]
    if (!Array.isArray(parsed)) return []
    return parsed.filter((tab) => tab && typeof tab.id === 'string' && typeof tab.title === 'string')
  } catch {
    return []
  }
}

const GAMEOBJECT_COLUMN_NAMES: Record<string, string> = {
  displayid: 'DisplayID',
  iconname: 'IconName',
  ainame: 'AIName',
  scriptname: 'ScriptName',
  castbarcaption: 'CastBarCaption',
  unkint32: 'unkInt32'
}

export function GameObjectTemplateScreen() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const routeSearch = useSearch({ strict: false }) as { entry?: number }
  const activeConnection = useActiveConnection()
  const { isServerUnavailable } = useConnectionStore()
  const engine = normalizeEngine(activeConnection.engine ?? DEFAULT_ENGINE)
  const engineSpec = getEngineSpec(engine)
  const defs = useEngineDefinitions(engine)
  const hasInlineAddon = engineSpec?.features?.gameobjectInlineAddon ?? false
  const dataFieldCount = engineSpec?.features?.gameobjectDataFieldCount ?? 24
  const visibleDataFields = Array.from({ length: dataFieldCount }, (_, i) => i)
  const visibleGameObjectTabs = GAMEOBJECT_TABS.filter((tab) => tab !== 'Query' && !(tab === 'Template Addon' && hasInlineAddon))
  const hasConnection = activeConnection.connected

  const preservedSearch = getEntitySearchState('gameobject')
  const preservedString = (section: 'query' | 'filters', key: string, fallback = '') => {
    const value = preservedSearch?.[section][key]
    return typeof value === 'string' ? value : fallback
  }
  const preservedBoolean = (section: 'query' | 'filters', key: string) =>
    preservedSearch?.[section][key] === true

  const [searchEntry, setSearchEntry] = useState(() => preservedString('query', 'entry'))
  const [searchName, setSearchName] = useState(() => preservedString('query', 'name'))
  const [searchScript, setSearchScript] = useState(() => preservedString('query', 'script'))
  const [selectedEntry, setSelectedEntry] = useState<number | null>(() => preservedSearch?.selectedEntry ?? null)
  const [activeTab, setActiveTab] = useState<GameObjectTab>(
    () => (preservedSearch?.activeTab as GameObjectTab | undefined) ?? 'Template'
  )
  const [rowsPerPage, setRowsPerPage] = useState('10')
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [typeFilter, setTypeFilter] = useState(() => preservedString('filters', 'type', 'All'))
  const [scriptOnly, setScriptOnly] = useState(() => preservedBoolean('filters', 'scriptOnly'))
  const [displayIdFilter, setDisplayIdFilter] = useState(() => preservedString('filters', 'displayId'))
  const [aiNameFilter, setAiNameFilter] = useState(() => preservedString('filters', 'aiName'))
  const [sizeMinFilter, setSizeMinFilter] = useState(() => preservedString('filters', 'sizeMin'))
  const [sizeMaxFilter, setSizeMaxFilter] = useState(() => preservedString('filters', 'sizeMax'))
  const [hasAi, setHasAi] = useState(() => preservedBoolean('filters', 'hasAi'))
  const [sortKey, setSortKey] = useState<keyof GameObjectRow>('entry')
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc')
  const [items, setItems] = useState<GameObjectRow[]>([])
  const [totalCount, setTotalCount] = useState(0)
  const [page, setPage] = useState(1)
  const [searching, setSearching] = useState(false)
  const [selecting, setSelecting] = useState(false)
  const [searchError, setSearchError] = useState<string | null>(null)
  const [hasSearched, setHasSearched] = useState(false)

  useEffect(() => {
    setEntitySearchState('gameobject', {
      query: {
        entry: searchEntry,
        name: searchName,
        script: searchScript
      },
      filters: {
        type: typeFilter,
        scriptOnly,
        displayId: displayIdFilter,
        aiName: aiNameFilter,
        sizeMin: sizeMinFilter,
        sizeMax: sizeMaxFilter,
        hasAi
      },
      searched: hasSearched,
      selectedEntry,
      activeTab
    })
  }, [
    searchEntry,
    searchName,
    searchScript,
    typeFilter,
    scriptOnly,
    displayIdFilter,
    aiNameFilter,
    sizeMinFilter,
    sizeMaxFilter,
    hasAi,
    hasSearched,
    selectedEntry,
    activeTab
  ])

  const [form, setForm] = useState<Record<string, string>>({ ...EMPTY_FORM })
  const [snapshot, setSnapshot] = useState<Record<string, string>>(() => ({ ...EMPTY_FORM }))

  const [openGameObjectTabs, setOpenGameObjectTabs] = useState<OpenGameObjectTab[]>(readOpenGameObjectTabs)
  const [searchCollapsed, setSearchCollapsed] = useState(false)
  const [sqlReviewOpen, setSqlReviewOpen] = useState(false)
  const [aiChatOpen, setAiChatOpen] = useState(false)
  // Search section: Escape collapses it to the slim toolbar (unless a popover/dialog above it handles Escape first).
  useEffect(() => {
    if (searchCollapsed || filtersOpen || sqlReviewOpen) return undefined
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !event.defaultPrevented && !document.querySelector('[role="alertdialog"], [role="dialog"]')) {
        setSearchCollapsed(true)
      }
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [searchCollapsed, filtersOpen, sqlReviewOpen])

  useEffect(() => {
    try {
      window.localStorage.setItem(OPEN_GAMEOBJECT_TABS_STORAGE_KEY, JSON.stringify(openGameObjectTabs))
    } catch {
      /* storage unavailable */
    }
  }, [openGameObjectTabs])

  const upsertOpenGameObjectTab = (tab: OpenGameObjectTab) => {
    setOpenGameObjectTabs((prev) => {
      const existing = prev.find((t) => t.id === tab.id)
      if (!existing) return [...prev, tab]
      return prev.map((t) => (t.id === tab.id ? { ...t, ...tab } : t))
    })
  }

  const updateField = (key: string, value: string) => {
    setForm((prev) => ({ ...prev, [key]: value }))
  }

  const partialFromRow = (item: GameObjectRow | undefined, clearId = false): Record<string, string> => ({
    entry: clearId ? '' : String(item?.entry ?? ''),
    name: item?.name ?? '',
    type: item ? String(item.type) : '',
    displayid: item ? String(item.displayid) : '',
    size: item ? String(item.size) : '',
    ainame: item?.ainame ?? '',
    scriptname: item?.scriptname ?? ''
  })

  const applyRowToForm = (item: GameObjectRow | undefined, clearId = false) => {
    const next = { ...EMPTY_FORM, ...partialFromRow(item, clearId) }
    setForm(next)
    setSnapshot(next)
  }

  const resetForm = () => {
    setForm({ ...EMPTY_FORM })
    setSnapshot({ ...EMPTY_FORM })
    setLoadedTableColumns(null)
  }

  const loadRequestIdRef = useRef(0)

  const loadObjectByEntry = async (entryId: number, preview?: GameObjectRow) => {
    const requestId = ++loadRequestIdRef.current
    setSelectedEntry(entryId)
    upsertOpenGameObjectTab({ id: String(entryId), entry: entryId, title: preview?.name?.trim() || String(entryId) })
    if (preview) {
      applyRowToForm(preview, false)
    } else {
      const seed = { ...EMPTY_FORM, entry: String(entryId) }
      setForm(seed)
      setSnapshot(seed)
    }
    setSelecting(true)

    try {
      const result = await executeQuery({
        query: buildGameObjectFullRowQuery(entryId).sql,
        values: [entryId],
        limit: 1,
        orderBy: 'entry',
        source: 'gameobjects'
      })
      if (requestId !== loadRequestIdRef.current || result.rows.length !== 1) return
      setLoadedTableColumns(new Set(result.columns.map((c) => c.toLowerCase())))
      const fullRow = gameObjectRowToFormValues(result.columns, result.rows[0], engine)
      const next = { ...EMPTY_FORM, ...fullRow, entry: String(entryId) }
      setForm(next)
      setSnapshot(next)
    } catch {
      // keep the partial row loaded from the listing when the full-row read fails
    } finally {
      if (requestId === loadRequestIdRef.current) {
        setSelecting(false)
      }
    }
  }

  const hasRecord = (selectedEntry !== null
    || Object.entries(EMPTY_FORM).some(
      ([key, value]) => snapshot[key] !== value || form[key] !== value
    ))

  const handleApplyDraftForm = (nextForm: Record<string, string>, restoredTab?: string) => {
    setForm(nextForm)
    if (isGameObjectTab(restoredTab)) {
      setActiveTab(restoredTab)
    }
  }

  const handleRevertToSnapshot = () => {
    setForm({ ...snapshot })
  }

  const handleClearUnsavedNew = () => {
    setSelectedEntry(null)
    resetForm()
  }

  const lifecycle = useEntityEditorLifecycle({
    entityType: 'gameobject',
    connectionName: activeConnection.name ?? 'default',
    engine,
    selectedId: selectedEntry,
    hasRecord,
    title: form.name || snapshot.name || '',
    sourceTab: activeTab,
    form,
    snapshot,
    emptyForm: EMPTY_FORM,
    selecting,
    onApplyDraftForm: handleApplyDraftForm,
    onStartNewDraftFromRecord: (stored, restored) => {
      setSelectedEntry(null)
      setSnapshot({ ...EMPTY_FORM })
      setForm(restored)
      if (isGameObjectTab(stored.sourceTab)) {
        setActiveTab(stored.sourceTab)
      }
    },
    onRevertToSnapshot: handleRevertToSnapshot,
    onClearUnsavedNew: handleClearUnsavedNew,
    onSelectExistingId: async (id) => {
      await loadObjectByEntry(id)
    }
  })

  const duplicateRow = (item: GameObjectRow) => {
    lifecycle.navBlocker.requestDiscard(async () => {
      await lifecycle.flushBeforeEntitySwitch()
      lifecycle.beginDuplicateSession()
      setSelectedEntry(null)
      applyRowToForm(item, true)
      upsertOpenGameObjectTab({ id: 'new', entry: null, title: item.name?.trim() || String(item.entry) })
      setSelecting(true)
      try {
        const result = await executeQuery({
          query: buildGameObjectFullRowQuery(item.entry).sql,
          values: [item.entry],
          limit: 1,
          orderBy: 'entry',
          source: 'gameobjects'
        })
        if (result.rows.length > 0) {
          setLoadedTableColumns(new Set(result.columns.map((c) => c.toLowerCase())))
          const fullRow = gameObjectRowToFormValues(result.columns, result.rows[0], engine)
          const duplicated = { ...EMPTY_FORM, ...fullRow, entry: '' }
          setForm(duplicated)
          setSnapshot(duplicated)
        }
      } catch {
        // fallback to partial row already applied
      } finally {
        setSelecting(false)
      }
    })
  }

  const removeRow = (entry: number) => {
    setItems((prev) => prev.filter((row) => row.entry !== entry))
    setOpenGameObjectTabs((prev) => prev.filter((tab) => tab.id !== String(entry)))
    setTotalCount((count) => Math.max(0, count - 1))
    if (selectedEntry === entry) {
      setSelectedEntry(null)
      resetForm()
    }
  }

  const handleSelectObject = (item: GameObjectRow) => {
    lifecycle.navBlocker.requestDiscard(async () => {
      await lifecycle.flushBeforeEntitySwitch()
      await loadObjectByEntry(item.entry, item)
    })
  }

  const activeOpenTabId = selectedEntry !== null
    ? String(selectedEntry)
    : lifecycle.isUnsavedDuplicate
      ? 'new'
      : null

  const handleSelectOpenTab = (tabId: string) => {
    if (tabId === activeOpenTabId) {
      return
    }
    const tab = openGameObjectTabs.find((t) => t.id === tabId)
    if (!tab || tab.entry === null) return
    const entry = tab.entry
    const row = items.find((c) => c.entry === entry)
    lifecycle.navBlocker.requestDiscard(async () => {
      await lifecycle.flushBeforeEntitySwitch()
      await loadObjectByEntry(entry, row)
    })
  }

  const handleCloseOpenTab = (tabId: string) => {
    const remaining = openGameObjectTabs.filter((t) => t.id !== tabId)
    if (tabId !== activeOpenTabId) {
      setOpenGameObjectTabs(remaining)
      return
    }
    lifecycle.navBlocker.requestDiscard(async () => {
      await lifecycle.flushBeforeEntitySwitch()
      setOpenGameObjectTabs(remaining)
      const next = remaining[remaining.length - 1]
      if (!next || next.entry === null) {
        setSelectedEntry(null)
        resetForm()
        return
      }
      await loadObjectByEntry(next.entry)
    })
  }

  const [loadedTableColumns, setLoadedTableColumns] = useState<ReadonlySet<string> | null>(null)
  const fullSql = (buildGameObjectFullSql(engine, form, loadedTableColumns))
  const batchSql = (buildGameObjectBatchSql(engine, snapshot, form))

  // Default to batch UPDATE for existing records; creating a new one always
  // uses the full SQL (an UPDATE would not insert the missing row).
  const [sqlMode, setSqlMode] = useState<'full' | 'batch'>('batch')
  const [executingSql, setExecutingSql] = useState(false)
  const effectiveSqlMode = lifecycle.isUnsavedDuplicate ? 'full' : sqlMode
  const activeSql = effectiveSqlMode === 'full' ? fullSql : batchSql
  const canSubmitSql = activeSql.statements.length > 0 && !isServerUnavailable

  const handleExecuteSql = async () => {
    if (executingSql || !canSubmitSql) return
    setExecutingSql(true)
    const ok = await executeSqlWithFeedback(activeSql.statements, effectiveSqlMode === 'full' ? 'Full SQL' : 'Batch SQL')
    setExecutingSql(false)
    if (ok) {
      setSnapshot({ ...form })
      const savedNum = Number(form.entry)
      if (Number.isFinite(savedNum) && savedNum > 0) {
        setSelectedEntry(savedNum)
      }
      await lifecycle.handleServerSaved()
    }
  }

  useHotkeys([
    {
      hotkey: 'Mod+S',
      callback: (event) => {
        event.preventDefault()
        if (canSubmitSql && !executingSql) void handleExecuteSql()
      }
    },
    {
      hotkey: 'Mod+W',
      callback: (event) => {
        event.preventDefault()
        if (activeOpenTabId) handleCloseOpenTab(activeOpenTabId)
      }
    },
    {
      hotkey: 'Mod+B',
      callback: (event) => {
        event.preventDefault()
        setSearchCollapsed((collapsed) => !collapsed)
      }
    },
    {
      hotkey: 'Mod+F',
      callback: (event) => {
        event.preventDefault()
        setSearchCollapsed(false)
        window.requestAnimationFrame(() => {
          const input = document.getElementById('search-name') as HTMLInputElement | null
          input?.focus()
          input?.select()
        })
      }
    }
  ])

  const orderByFromSortKey = (key: keyof GameObjectRow): GameObjectSearchFilters['orderBy'] => {
    switch (key) {
      case 'name':
        return 'name'
      case 'type':
        return 'type'
      case 'displayid':
        return 'displayId'
      case 'size':
        return 'size'
      case 'ainame':
        return 'ainame'
      case 'scriptname':
        return 'scriptname'
      default:
        return 'entry'
    }
  }

  const mapResultRows = (columns: Array<string>, rows: Array<Array<string | null>>): GameObjectRow[] =>
    rows.map((row) => {
      const record: Record<string, string> = {}
      for (let index = 0; index < columns.length; index += 1) {
        record[columns[index].toLowerCase()] = row[index] ?? ''
      }
      return {
        entry: Number(record.entry ?? 0),
        name: record.name ?? '',
        type: Number(record.type ?? 0),
        displayid: Number(record.displayid ?? 0),
        size: Number(record.size ?? 0),
        ainame: record.ainame ?? '',
        scriptname: record.scriptname ?? ''
      }
    })

  const buildSearchFilters = (
    sortOverride?: { orderBy: GameObjectSearchFilters['orderBy'], direction: 'asc' | 'desc' }
  ): GameObjectSearchFilters => {
    const asNumber = (value: string): number | undefined => {
      const trimmed = value.trim()
      if (trimmed === '') return undefined
      const parsed = Number(trimmed)
      return Number.isNaN(parsed) ? undefined : parsed
    }
    return {
      entry: searchEntry.trim() || undefined,
      name: searchName.trim() || undefined,
      script: searchScript.trim() || undefined,
      type: typeFilter !== 'All' ? typeFilter : undefined,
      displayId: displayIdFilter.trim() || undefined,
      aiName: aiNameFilter.trim() || undefined,
      minSize: asNumber(sizeMinFilter),
      maxSize: asNumber(sizeMaxFilter),
      scriptOnly: scriptOnly || undefined,
      hasAi: hasAi || undefined,
      orderBy: sortOverride?.orderBy ?? orderByFromSortKey(sortKey),
      direction: sortOverride?.direction ?? sortDir
    }
  }

  const runSearch = async (
    nextPage = 1,
    sortOverride?: { orderBy: GameObjectSearchFilters['orderBy'], direction: 'asc' | 'desc' },
    pageSizeOverride?: string,
    filtersOverride?: Partial<GameObjectSearchFilters>
  ) => {
    if (!hasConnection) {
      toast.error(t('templateSearch.states.noConnectionTitle'), {
        description: t('templateSearch.entities.gameobjects.noConnectionDescription')
      })
      return
    }

    setSearching(true)
    setSearchError(null)
    try {
      const targetPage = Math.max(1, nextPage)
      const limit = Number(pageSizeOverride ?? rowsPerPage) || 10
      const offset = (targetPage - 1) * limit
      const baseFilters = { ...buildSearchFilters(sortOverride), ...filtersOverride }
      const pageFilters: GameObjectSearchFilters = { ...baseFilters, limit, offset }
      const rowsQuery = buildGameObjectSearchQuery(engine, pageFilters)
      const countQuery = buildGameObjectCountQuery(engine, baseFilters)

      const [total, result] = await Promise.all([
        executeCountQuery(countQuery.sql, countQuery.values, { source: 'search' }),
        executeQuery({
          query: rowsQuery.sql,
          values: rowsQuery.values,
          limit,
          orderBy: 'entry',
          orderDir: 'asc',
          source: 'search'
        })
      ])

      setItems(mapResultRows(result.columns, result.rows))
      setTotalCount(total)
      setPage(targetPage)
      setHasSearched(true)
    } catch (error) {
      setSearchError(String(error))
      setItems([])
      setTotalCount(0)
      setHasSearched(true)
    } finally {
      setSearching(false)
    }
  }

  const openGameObjectFromRoute = useEffectEvent(async (entry: number) => {
    const runOpen = async () => {
      await lifecycle.flushBeforeEntitySwitch()
      const entryText = String(entry)
      setSearchEntry(entryText)
      setSearchName('')
      setSearchScript('')
      await runSearch(1, { orderBy: 'entry', direction: 'asc' }, undefined, { entry: entryText })
      await loadObjectByEntry(entry)
    }

    if (hasRecord) {
      lifecycle.navBlocker.requestDiscard(runOpen)
    } else {
      void runOpen()
    }
  })

  const lastRouteEntryRef = useRef<number | null>(null)
  useEffect(() => {
    const routeEntry = typeof routeSearch.entry === 'number' && Number.isFinite(routeSearch.entry) && routeSearch.entry > 0
      ? Math.trunc(routeSearch.entry)
      : null
    if (!routeEntry) {
      lastRouteEntryRef.current = null
      return
    }
    if (!hasConnection || lastRouteEntryRef.current === routeEntry) return
    lastRouteEntryRef.current = routeEntry
    void openGameObjectFromRoute(routeEntry)
    void navigate({ to: '/gameobjects', search: {}, replace: true })
  }, [hasConnection, navigate, routeSearch.entry])

  const runRestoredSearch = useEffectEvent(() => {
    void runSearch(1)
  })
  const restoredSearchRanRef = useRef(false)
  useEffect(() => {
    if (restoredSearchRanRef.current || !hasConnection) return
    const routeEntry = typeof routeSearch.entry === 'number' && Number.isFinite(routeSearch.entry) && routeSearch.entry > 0
      ? Math.trunc(routeSearch.entry)
      : null
    if (routeEntry || !hasActiveEntitySearch(preservedSearch)) return
    restoredSearchRanRef.current = true
    runRestoredSearch()
  }, [hasConnection, preservedSearch, routeSearch.entry])

  const loadRestoredSelection = useEffectEvent((entry: number) => {
    void loadObjectByEntry(entry)
  })
  const restoredSelectionRanRef = useRef(false)
  const selectedEntryRef = useRef(selectedEntry)
  selectedEntryRef.current = selectedEntry
  useEffect(() => {
    if (restoredSelectionRanRef.current || !hasConnection) return
    const routeEntry = typeof routeSearch.entry === 'number' && Number.isFinite(routeSearch.entry) && routeSearch.entry > 0
      ? Math.trunc(routeSearch.entry)
      : null
    if (routeEntry) return
    const entry = preservedSearch?.selectedEntry
    if (typeof entry !== 'number' || entry <= 0) return
    if (entry === selectedEntryRef.current) {
      restoredSelectionRanRef.current = true
      return
    }
    restoredSelectionRanRef.current = true
    loadRestoredSelection(entry)
  }, [hasConnection, preservedSearch, routeSearch.entry])

  let activeFilters = 0
  if (typeFilter !== 'All') activeFilters += 1
  if (scriptOnly) activeFilters += 1
  if (displayIdFilter.trim() !== '') activeFilters += 1
  if (aiNameFilter.trim() !== '') activeFilters += 1
  if (sizeMinFilter.trim() !== '') activeFilters += 1
  if (sizeMaxFilter.trim() !== '') activeFilters += 1
  if (hasAi) activeFilters += 1

  const clearFilters = () => {
    setTypeFilter('All')
    setScriptOnly(false)
    setDisplayIdFilter('')
    setAiNameFilter('')
    setSizeMinFilter('')
    setSizeMaxFilter('')
    setHasAi(false)
  }

  // Re-run the search automatically when a filter changes (debounced),
  // mirroring Items behavior.
  const filtersKey = JSON.stringify([typeFilter, scriptOnly, displayIdFilter, aiNameFilter, sizeMinFilter, sizeMaxFilter, hasAi])
  const [debouncedFiltersKey] = useDebouncedValue(filtersKey, { wait: 300 })
  const onDebouncedFilterChange = useEffectEvent(() => {
    if (!hasSearched) return
    void runSearch(1)
  })
  const firstFilterRenderRef = useRef(true)
  useEffect(() => {
    if (firstFilterRenderRef.current) {
      firstFilterRenderRef.current = false
      return
    }
    onDebouncedFilterChange()
  }, [debouncedFiltersKey])

  const toggleSort = (key: keyof GameObjectRow) => {
    const nextKey = key
    const nextDir = sortKey === key ? (sortDir === 'asc' ? 'desc' : 'asc') : 'asc'
    setSortKey(nextKey)
    setSortDir(nextDir)
    if (hasSearched) {
      void runSearch(1, { orderBy: orderByFromSortKey(nextKey), direction: nextDir })
    }
  }

  const safeRows = items
  const hasField = (key: string) => isTemplateFieldVisible(engine, 'gameobject_template', key)

  const appConfig = useAppConfig()
  const aiEnabled = isAiChatAvailable(appConfig.ai)
  const showColumnNames = Boolean(appConfig.appearance?.showColumnNames)
  const noneHint = t('form.none')

  const fieldHelpers = createEntityFieldHelpers({
    form,
    snapshot,
    updateField,
    showColumnNames,
    defaultValues: EMPTY_FORM,
    defaultHints: {
      faction: noneHint
    },
    clearLabel: t('bitmask.clear'),
    isFieldVisible: hasField,
    columnNameForKey: (key) => GAMEOBJECT_COLUMN_NAMES[key] ?? key
  })

  const isGameObjectIdKey = (key: string) =>
    key === 'entry' || key === 'displayid' || key === 'faction' || key.startsWith('data')

  const idField = (key: string, label: string) => {
    if (!hasField(key)) return null
    const dirty = (form[key] ?? '') !== (snapshot[key] ?? '')
    const isDefaultValue = (form[key] ?? '') === (EMPTY_FORM[key] ?? '')
    return (
      <FormField
        key={key}
        label={label}
        helpId={`gameobject_template.${key}`}
        columnName={GAMEOBJECT_COLUMN_NAMES[key] ?? key}
        showColumnNames={showColumnNames}
        dirty={dirty}
        originalValue={snapshot[key] ?? null}
        onRevert={() => updateField(key, snapshot[key] ?? '')}
        isDefaultValue={isDefaultValue}
        defaultHint={isDefaultValue && key === 'faction' ? noneHint : undefined}
      >
        <IdField
          value={form[key] ?? ''}
          onChange={(next) => updateField(key, next)}
          ariaLabel={label}
          resolvedStatus="idle"
        />
      </FormField>
    )
  }

  const num = (key: string, label: string, cols = 1, lock = false) => {
    void lock
    if (isGameObjectIdKey(key)) {
      const control = idField(key, label)
      return cols === 2 && control ? <div className="col-span-2">{control}</div> : control
    }
    return fieldHelpers.num(key, label, cols, false, `gameobject_template.${key}`, label)
  }

  const txt = (key: string, label: string, cols = 1, mono = false) =>
    fieldHelpers.txt(key, label, cols, mono, `gameobject_template.${key}`, label)

  const sel = (key: string, label: string, options: { value: string, label: string }[]) =>
    fieldHelpers.sel(key, label, options, `gameobject_template.${key}`, undefined, label)

  const filtersPanel = (
    <>
      <section>
        <h3 className="mb-2 text-[11.5px] font-semibold tracking-wider text-text-muted uppercase">
          {t('templateSearch.filters.type')}
        </h3>
        <div className="flex flex-wrap gap-1.5">
          <FilterChip type="button" onClick={() => setTypeFilter('All')} active={typeFilter === 'All'}>
            {t('templateSearch.filters.all')}
          </FilterChip>
          {['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12', '13', '14', '15', '17', '18', '19', '21', '22', '23', '25', '27', '33', '34'].map((t) => {
            const label = GAMEOBJECT_TYPE_OPTIONS.find((o) => o.value === t)?.label.split(' — ')[1] ?? t
            const active = typeFilter === t
            return (
              <FilterChip
                key={t}
                type="button"
                onClick={() => setTypeFilter(active ? 'All' : t)}
                active={active}
              >
                <span
                  className="size-2 rounded-full"
                  style={{ backgroundColor: gameObjectTypeColorFromValue(t) }}
                  aria-hidden="true"
                />
                {label}
              </FilterChip>
            )
          })}
        </div>
      </section>

      <section>
        <h3 className="mb-2 text-[11.5px] font-semibold tracking-wider text-text-muted uppercase">
          {t('templateSearch.fields.scriptName')}
        </h3>
        <Checkbox.Root
          checked={scriptOnly}
          onCheckedChange={(checked) => setScriptOnly(checked === true)}
        >
          <Checkbox.Label className="text-body">{t('templateSearch.filters.scriptOnly')}</Checkbox.Label>
          <Checkbox.Description>{t('templateSearch.filters.scriptOnlyDesc')}</Checkbox.Description>
        </Checkbox.Root>
      </section>

      <section>
        <h3 className="mb-2 text-[11.5px] font-semibold tracking-wider text-text-muted uppercase">
          {t('templateSearch.filters.displayId')}
        </h3>
        <TextField
          value={displayIdFilter}
          onChange={(e) => setDisplayIdFilter(e.target.value)}
          placeholder={t('templateSearch.fields.entryPlaceholder', { example: '2757' })}
          aria-label={t('templateSearch.filters.aria.displayId')}
        />
        <p className="mt-1.5 text-[11.5px] text-text-secondary">
          {t('templateSearch.filters.displayIdHint')}
        </p>
      </section>

      <section>
        <h3 className="mb-2 text-[11.5px] font-semibold tracking-wider text-text-muted uppercase">
          {t('templateSearch.filters.aiName')}
        </h3>
        <TextField
          value={aiNameFilter}
          onChange={(e) => setAiNameFilter(e.target.value)}
          placeholder={t('templateSearch.fields.scriptNamePlaceholder', { example: 'SmartGameObjectAI' })}
          aria-label={t('templateSearch.filters.aria.aiName')}
        />
        <div className="mt-2">
          <Checkbox.Root
            checked={hasAi}
            onCheckedChange={(checked) => setHasAi(checked === true)}
          >
            <Checkbox.Label className="text-body">{t('templateSearch.filters.aiOnly')}</Checkbox.Label>
          </Checkbox.Root>
        </div>
        <p className="mt-1.5 text-[11.5px] text-text-secondary">
          {t('templateSearch.filters.aiNameHint')}
        </p>
      </section>

      <section>
        <h3 className="mb-2 text-[11.5px] font-semibold tracking-wider text-text-muted uppercase">
          {t('templateSearch.filters.size')}
        </h3>
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="mb-1 block text-[11.5px] text-text-muted" htmlFor="gameobject-size-min">
              {t('templateSearch.filters.min')}
            </label>
            <NumberField
              id="gameobject-size-min"
              min={0}
              step={0.1}
              value={sizeMinFilter}
              onChange={(e) => setSizeMinFilter(e.target.value)}
              placeholder={t('templateSearch.fields.entryPlaceholder', { example: '0.5' })}
              aria-label={t('templateSearch.filters.aria.minSize')}
            />
          </div>
          <div>
            <label className="mb-1 block text-[11.5px] text-text-muted" htmlFor="gameobject-size-max">
              {t('templateSearch.filters.max')}
            </label>
            <NumberField
              id="gameobject-size-max"
              min={0}
              step={0.1}
              value={sizeMaxFilter}
              onChange={(e) => setSizeMaxFilter(e.target.value)}
              placeholder={t('templateSearch.fields.entryPlaceholder', { example: '5' })}
              aria-label={t('templateSearch.filters.aria.maxSize')}
            />
          </div>
        </div>
        <p className="mt-1.5 text-[11.5px] text-text-secondary">
          {t('templateSearch.filters.sizeHint')}
        </p>
      </section>
    </>
  )

  const selectGameObjectFromTable = (gameObject: GameObjectRow) => {
    void handleSelectObject(gameObject)
  }

  const renderGameObjectTableCell = (columnKey: keyof GameObjectRow, gameObject: GameObjectRow) => {
    switch (columnKey) {
      case 'entry':
        return <td className="px-3 py-2 text-center font-mono whitespace-nowrap text-accent tabular-nums">{gameObject.entry}</td>
      case 'name':
        return <td className="w-full min-w-48 px-3 py-2 text-left font-medium text-fg" title={gameObject.name}>{gameObject.name}</td>
      case 'type':
        return (
          <td className="px-3 py-2 text-center whitespace-nowrap">
            <span style={{ color: gameObjectTypeColorFromValue(String(gameObject.type)) }} className="font-medium">
              {gameObjectTypeLabelFromValue(String(gameObject.type))}
            </span>
          </td>
        )
      case 'displayid':
        return <td className="px-3 py-2 text-center whitespace-nowrap text-fg-secondary tabular-nums">{gameObject.displayid}</td>
      case 'size':
        return <td className="px-3 py-2 text-center whitespace-nowrap text-fg-secondary tabular-nums">{gameObject.size}</td>
      case 'ainame':
        return <td className="px-3 py-2 text-center font-mono text-label whitespace-nowrap text-fg-secondary">{gameObject.ainame || '—'}</td>
      case 'scriptname':
        return <td className="px-3 py-2 text-center font-mono text-label whitespace-nowrap text-fg-secondary" title={gameObject.scriptname}>{gameObject.scriptname || '—'}</td>
      default:
        return <td className="px-3 py-2 text-center whitespace-nowrap text-fg-secondary tabular-nums">{String(gameObject[columnKey] ?? '')}</td>
    }
  }

  const [visibleTableColumns, setVisibleTableColumns] = useState<Array<GameObjectTableColumn>>(readVisibleGameObjectColumns)

  const addTableColumn = (column: GameObjectTableColumn) => {
    setVisibleTableColumns((prev) => {
      if (prev.some((c) => c.key === column.key)) return prev
      const next = [...prev, column]
      persistGameObjectTableColumns(next)
      return next
    })
  }

  const hideTableColumn = (key: keyof GameObjectRow) => {
    setVisibleTableColumns((prev) => {
      const next = prev.filter((col) => col.key !== key)
      persistGameObjectTableColumns(next)
      return next
    })
  }

  const moveTableColumn = (fromIndex: number, toInsertionIndex: number) => {
    setVisibleTableColumns((prev) => {
      if (fromIndex < 0 || fromIndex >= prev.length) return prev
      const next = [...prev]
      const [moved] = next.splice(fromIndex, 1)
      if (!moved) return prev
      const insertAt = Math.min(
        Math.max(toInsertionIndex > fromIndex ? toInsertionIndex - 1 : toInsertionIndex, 0),
        next.length
      )
      next.splice(insertAt, 0, moved)
      persistGameObjectTableColumns(next)
      return next
    })
  }

  const renderGameObjectTableRow = (gameObject: GameObjectRow) => {
    const isSelected = gameObject.entry === selectedEntry
    return (
      <tr
        key={gameObject.entry}
        onClick={() => selectGameObjectFromTable(gameObject)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault()
            selectGameObjectFromTable(gameObject)
          }
        }}
        tabIndex={0}
        className={cn(
          'cursor-pointer border-b border-[color-mix(in_srgb,var(--input-border-color)_55%,transparent)] transition-colors last:border-0',
          isSelected ? 'bg-[color-mix(in_srgb,var(--color-text-secondary)_14%,transparent)]' : 'hover:bg-(--input-background)'
        )}
      >
        {visibleTableColumns.map((col) => (
          <React.Fragment key={col.key}>{renderGameObjectTableCell(col.key, gameObject)}</React.Fragment>
        ))}
        <td className="px-3 py-2 text-center" onClick={(event) => event.stopPropagation()}>
          <RowActionsMenu
            table="gameobject_template"
            whereColumn="entry"
            id={gameObject.entry}
            onEdit={() => selectGameObjectFromTable(gameObject)}
            onDuplicate={() => duplicateRow(gameObject)}
            onResetForm={resetForm}
            onDeleted={() => removeRow(gameObject.entry)}
          />
        </td>
      </tr>
    )
  }

  const tableView = (
    <div className="flex h-full min-h-0 flex-1 flex-col">
      <EntityResultsTable
        tableAriaLabel={t('templateSearch.entities.gameobjects.tableLabel')}
        containerClassName="flex min-h-0 flex-1 flex-col"
        columns={visibleTableColumns.map((col) => ({
          key: col.key,
          label: col.label,
          headerClassName: col.key === 'name' ? 'w-full min-w-48 text-left' : 'text-center whitespace-nowrap'
        }))}
        onColumnReorder={moveTableColumn}
        toggleableColumns={COLUMNS.filter((col) => col.optional).map((col) => ({
          key: col.key,
          label: col.label,
          visible: visibleTableColumns.some((c) => c.key === col.key)
        }))}
        onToggleColumn={(key, visible) => {
          const column = COLUMNS.find((col) => col.key === key)
          if (!column) return
          if (visible) addTableColumn(column)
          else hideTableColumn(key)
        }}
        skeletonColumns={visibleTableColumns.map((col) => ({ width: col.key === 'name' ? 'w-48' : 'w-24', cellClassName: 'px-3 py-2' }))}
        sortKey={sortKey}
        sortDir={sortDir}
        onToggleSort={toggleSort}
        items={safeRows}
        searching={searching || selecting}
        hasSearched={hasSearched}
        searchError={searchError}
        hasConnection={hasConnection}
        page={page}
        rowsPerPage={rowsPerPage}
        totalCount={totalCount}
        onRowsPerPageChange={(value) => {
          setRowsPerPage(value)
          if (hasSearched) void runSearch(1, undefined, value)
        }}
        onPageChange={(nextPage) => void runSearch(nextPage)}
        onRetrySearch={() => void runSearch(page)}
        initialTitle={t('templateSearch.entities.gameobjects.emptyTitle')}
        initialDescription={t('templateSearch.states.searchToSeeResults')}
        noResultsText={t('templateSearch.entities.gameobjects.noResults')}
        renderRow={renderGameObjectTableRow}
      />
    </div>
  )

  // "Review SQL" opens this dialog (not a side preview): the SQL for the open
  // record is always shown, in the chosen full/batch mode.
  const sqlReviewDialog = (
    <Dialog.Root open={sqlReviewOpen} onOpenChange={setSqlReviewOpen}>
      <Dialog.Overlay />
      <Dialog.Content className="flex max-h-[85vh] w-[min(880px,calc(100vw-2rem))] flex-col overflow-hidden">
        <Dialog.Title className="sr-only">{t('itemEditor.reviewSql')}</Dialog.Title>
        <Dialog.Description className="sr-only">{t('sqlQuery.title')}</Dialog.Description>
        <div className="flex shrink-0 justify-end px-3 pt-3">
          <Dialog.Close
            aria-label={t('sqlQuery.close')}
            className="inline-flex size-9 items-center justify-center rounded-md text-text-muted transition-colors hover:bg-(--button-ghost-hover-background) hover:text-(--color-workbench-foreground) focus-visible:ring-2 focus-visible:ring-accent/40 focus-visible:outline-none"
          >
            <CloseIcon className="size-4" />
          </Dialog.Close>
        </div>
        <div className="min-h-0 flex-1 overflow-hidden">
          <EntityQueryTab
            entityType="gameobject"
            mainSection={{
              tabId: 'gameobject_template',
              table: 'gameobject_template',
              entry: form.entry || selectedEntry || '',
              statements: fullSql.statements,
              batchStatements: batchSql.statements,
              order: 0,
              onCommitted: async () => {
                setSnapshot({ ...form })
                await lifecycle.handleServerSaved()
              }
            }}
            sqlMode={effectiveSqlMode}
            modeSwitchDisabled={lifecycle.isUnsavedDuplicate}
            onSqlModeChange={setSqlMode}
            canExecuteMain={canSubmitSql}
            onExecuteMain={handleExecuteSql}
          />
        </div>
      </Dialog.Content>
    </Dialog.Root>
  )

  const openTabsBar = (
    <OpenDocumentTabs
      className="min-w-0 flex-1 border-b-0 bg-transparent px-0 pt-0"
      ariaLabel={t('itemEditor.openDocuments')}
      activeId={activeOpenTabId}
      onSelect={handleSelectOpenTab}
      onClose={handleCloseOpenTab}
      closeLabel={(tab) => t('itemEditor.closeTab', { label: tab.label })}
      tabs={openGameObjectTabs.map((tab) => {
        const isActiveTab = tab.id === activeOpenTabId
        const liveName = isActiveTab ? (form.name?.trim() || snapshot.name?.trim() || '') : ''
        return {
          id: tab.id,
          label: liveName || tab.title,
          dirty: isActiveTab && (lifecycle.dirtyCount > 0 || lifecycle.isUnsavedDuplicate)
        }
      })}
    />
  )

  const gameObjectHeader = (
    <div className="flex shrink-0 items-center justify-between gap-4 border-b border-line bg-surface px-4 py-3">
      <div className="flex min-w-0 items-center gap-4">
        <img
          src={fallbackItemIcon}
          alt={t('common.portraits.gameobject')}
          style={{ borderColor: '#D8B45C', boxShadow: '0 0 0 1.5px #D8B45C55' }}
          className="size-16 shrink-0 rounded-xl border bg-[#231A0D] object-cover"
        />
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg leading-6 font-semibold wrap-break-word text-(--color-workbench-foreground)" title={form.name || snapshot.name}>
              {form.name || snapshot.name || '—'}
            </h2>
          </div>
          <p className="mt-1 text-sm text-text-muted">
            {gameObjectTypeLabelFromValue(snapshot.type || '0')}
            {' '}
            game object
          </p>
          <MetaList className="mt-0.5">
            <MetaItem label={t('templateSearch.fields.entry')} value={snapshot.entry || form.entry || '–'} valueClassName="font-mono tabular-nums" />
            <MetaDivider />
            <MetaItem
              label={t('gameobjectEditor.meta.type')}
              value={(
                <span style={{ color: gameObjectTypeColorFromValue(snapshot.type || '0') }}>
                  {gameObjectTypeLabelFromValue(snapshot.type || '0')}
                </span>
              )}
            />
            <MetaDivider />
            <MetaItem label={t('gameobjectEditor.meta.displayId')} value={snapshot.displayid || '—'} valueClassName="font-mono tabular-nums" />
            <MetaDivider />
            <MetaItem label={t('gameobjectEditor.meta.size')} value={snapshot.size || '—'} valueClassName="tabular-nums" />
            <MetaDivider />
            <MetaItem label={t('gameobjectEditor.meta.iconName')} value={snapshot.iconname || '—'} valueClassName="font-mono tabular-nums" />
          </MetaList>
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <EditorDraftActions {...lifecycle.draftActions} />
        <EditorActionBar
          variant="header"
          dirtyCount={lifecycle.dirtyCount}
          onDiscard={lifecycle.draftActions.onDiscardChanges}
          onReviewSql={() => setSqlReviewOpen(true)}
          onExecute={() => void handleExecuteSql()}
          canExecute={canSubmitSql}
          executing={executingSql}
          executeShortcut={formatShortcut('Mod+S', isMacosPlatform())}
        />
      </div>
    </div>
  )

  return (
    <Scrollable orientation="vertical" className="h-full flex-1 bg-(--color-workbench-background)" contentClassName="flex min-h-0 flex-col">
      <div className="sticky top-0 z-30 flex h-11 shrink-0 items-center gap-2 border-b border-line bg-surface px-3">
        <button
          type="button"
          aria-expanded={!searchCollapsed}
          aria-label={searchCollapsed ? t('form.expandSearchPanel') : t('form.collapseSearchPanel')}
          title={searchCollapsed ? t('form.expandSearchPanel') : t('form.collapseSearchPanel')}
          onClick={() => setSearchCollapsed((collapsed) => !collapsed)}
          className="flex h-8 cursor-pointer items-center gap-2 rounded-md px-2 text-label font-medium text-fg-secondary transition-colors outline-none hover:bg-surface-elevated hover:text-fg focus-visible:ring-2 focus-visible:ring-accent/40"
        >
          <SearchIcon className="size-4 shrink-0" aria-hidden="true" />
          <span>{t('templateSearch.entities.gameobjects.tableLabel')}</span>
          {searchCollapsed
            ? <ChevronDownIcon className="size-4 shrink-0" aria-hidden="true" />
            : <ChevronUpIcon className="size-4 shrink-0" aria-hidden="true" />}
        </button>
        {activeFilters > 0 && (
          <span
            aria-hidden="true"
            className="flex h-5 min-w-5 items-center justify-center rounded-full bg-accent px-1.5 text-micro leading-4 font-bold text-accent-on tabular-nums"
          >
            {activeFilters}
          </span>
        )}
        {openTabsBar}
        {aiEnabled && (
          <Button
            type="button"
            variant="secondary"
            size="sm"
            className="ml-auto shrink-0"
            onClick={() => setAiChatOpen(true)}
          >
            <SparklesIcon className="size-3.5 text-accent" aria-hidden="true" />
            <span>{t('aiChat.button')}</span>
          </Button>
        )}
      </div>
      {!searchCollapsed && (
        <section aria-label={t('templateSearch.entities.gameobjects.tableLabel')} className="shrink-0 border-b border-line bg-surface px-3 py-2">
          <div className="flex flex-wrap items-end gap-1.5 rounded-xl border border-(--input-border-color) bg-card p-1.5">
            <div className="flex min-w-40 flex-1 flex-col gap-1.5">
              <label htmlFor="search-entry" className="text-body font-medium text-text-muted">{t('templateSearch.fields.entry')}</label>
              <TextField
                id="search-entry"
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    void runSearch(1)
                  }
                }}
                value={searchEntry}
                onChange={(e) => setSearchEntry(e.target.value)}
                placeholder={t('templateSearch.fields.entryPlaceholder', { example: '162057' })}
                className="h-8"
              />
            </div>
            <div className="flex min-w-45 flex-1 flex-col gap-1.5">
              <label htmlFor="search-name" className="text-body font-medium text-text-muted">{t('templateSearch.fields.name')}</label>
              <TextField
                id="search-name"
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    void runSearch(1)
                  }
                }}
                value={searchName}
                onChange={(e) => setSearchName(e.target.value)}
                placeholder={t('templateSearch.entities.gameobjects.namePlaceholder')}
                className="h-8"
              />
            </div>
            <div className="flex min-w-55 flex-[1.4] flex-col gap-1.5">
              <label htmlFor="search-script" className="text-body font-medium text-text-muted">{t('templateSearch.fields.scriptName')}</label>
              <TextField
                id="search-script"
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    void runSearch(1)
                  }
                }}
                value={searchScript}
                onChange={(e) => setSearchScript(e.target.value)}
                placeholder={t('templateSearch.fields.scriptNamePlaceholder', { example: 'go_herbalists_supply_chest' })}
                mono
                className="h-8"
              />
            </div>
            <Button
              variant="primary"
              onClick={() => void runSearch(1)}
              disabled={searching || isServerUnavailable}
              className="h-8 px-4 text-[14px] font-semibold"
            >
              {searching
                ? <Spinner className="size-4 animate-spin" />
                : <SearchIcon className="size-4" />}
              <span>{searching ? t('templateSearch.actions.searching') : t('templateSearch.actions.search')}</span>
            </Button>
            <Button
              variant="secondary"
              onClick={() => setFiltersOpen((v) => !v)}
              aria-pressed={filtersOpen}
              className={cn('h-8 px-3 text-[14px]', filtersOpen && 'border-accent/50 text-accent')}
            >
              <FilterIcon className="size-4" />
              <span>{t('templateSearch.actions.filters')}</span>
              {activeFilters > 0 && (
                <span className="flex size-5 items-center justify-center rounded-full bg-accent text-caption font-semibold text-(--color-workbench-background)">
                  {activeFilters}
                </span>
              )}
            </Button>
          </div>

          <TableFiltersDrawer
            open={filtersOpen}
            onOpenChange={setFiltersOpen}
            description={t('templateSearch.entities.gameobjects.drawerDescription')}
            activeCount={activeFilters}
            onClear={clearFilters}
          >
            {filtersPanel}
          </TableFiltersDrawer>

          <div className="flex w-full flex-col py-3">
            {tableView}
          </div>
        </section>
      )}
      <div className="relative flex min-h-0 flex-1 flex-col">
        <EntityWorkspaceShell className="h-auto flex-none">
          <div className="flex min-h-0 flex-col">
            {hasRecord
              ? (
                  selecting
                    ? (
                        <div className="p-4">
                          <EntityFormSkeleton label={t('form.loadingRecord')} />
                        </div>
                      )
                    : (
                        <>
                          {gameObjectHeader}
                          {isServerUnavailable && (
                            <div role="status" className="flex shrink-0 items-center gap-2 border-b border-warning/40 bg-warning/10 px-3 py-1.5 text-label text-warning">
                              <WarningIcon className="size-3.5 shrink-0" aria-hidden="true" />
                              <span>{t('itemEditor.connectionLostDrafts')}</span>
                            </div>
                          )}
                          <InlineDraftRecoveryBanner
                            availableDraft={lifecycle.availableDraft}
                            onRestore={lifecycle.restoreAvailableDraft}
                            onDiscard={() => void lifecycle.dismissAvailableDraft()}
                          />
                          <Tabs.Root value={activeTab} onValueChange={(v) => setActiveTab(v as typeof activeTab)} className="flex min-h-0 min-w-0 flex-col">

                            <Tabs.List variant="line" className="border-b border-(--input-border-color) bg-card px-3">
                              {visibleGameObjectTabs.map((tab) => (
                                <Tabs.Item key={tab} value={tab} className="h-12 shrink-0 px-4 text-body data-[state=active]:text-accent">
                                  <span className="inline-flex items-center gap-1.5">
                                    <span>{t(`gameobjectEditor.tabs.${tab}`, { defaultValue: tab })}</span>
                                    {tab === 'Query' && lifecycle.dirtyCount > 0 && (
                                      <span className="flex h-4.5 min-w-4.5 items-center justify-center rounded-full bg-[#FFB020] px-1 text-[10.5px] font-bold text-[#1a1408] tabular-nums">
                                        {lifecycle.dirtyCount}
                                      </span>
                                    )}
                                  </span>
                                </Tabs.Item>
                              ))}
                              <Tabs.Indicator variant="bottom" thickness={2} />
                            </Tabs.List>

                            <div data-scrollable data-scrollbar-theme="thin">
                              <Tabs.Panel value="Template" className="mt-0">
                                <div className="flex items-start gap-3 p-3">
                                  <div className="grid min-w-0 flex-1 grid-flow-dense grid-cols-12 content-start gap-3">
                                    <EntitySection id="gameobject-section-basic" title={t('gameobjectEditor.sections.basic')} className="col-span-12 xl:col-span-7">
                                      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                                        {num('entry', t('templateSearch.fields.entry'), 1, true)}
                                        {num('displayid', t('templateFields.displayId'), 1, true)}
                                        <div className="col-span-2">
                                          {txt('name', t('templateSearch.fields.name'))}
                                        </div>
                                        <div className="col-span-2">
                                          {sel('type', t('templateFields.type'), defs.enumOptions('gameobjectType'))}
                                        </div>
                                        {num('size', t('templateFields.size'))}
                                        {txt('iconname', t('templateFields.iconname'))}
                                      </div>
                                    </EntitySection>
                                    <EntitySection id="gameobject-section-cast" title={t('gameobjectEditor.sections.cast')} className="col-span-12 xl:col-span-5">
                                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                                        {txt('ainame', t('templateFields.aiName'))}
                                        {txt('scriptname', t('templateFields.scriptName'), 1, true)}
                                        {txt('castbarcaption', t('templateFields.castbarcaption'))}
                                        {txt('unk1', t('templateFields.unk1'))}
                                      </div>
                                    </EntitySection>
                                    {hasInlineAddon && (
                                      <EntitySection id="gameobject-section-addon" title={t('gameobjectEditor.sections.addon')} className="col-span-12 xl:col-span-12">
                                        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                                          <FormField
                                            label={t('templateFields.faction')}
                                            helpId="gameobject_template.faction"
                                            columnName="faction"
                                            showColumnNames={showColumnNames}
                                            dirty={(form.faction ?? '') !== (snapshot.faction ?? '')}
                                            originalValue={snapshot.faction ?? null}
                                            onRevert={() => updateField('faction', snapshot.faction ?? '')}
                                          >
                                            <FactionField
                                              value={form.faction ?? ''}
                                              onChange={(next) => updateField('faction', next)}
                                              mode="template"
                                              ariaLabel={t('templateFields.faction')}
                                            />
                                          </FormField>
                                          <FormField
                                            label="Flags"
                                            helpId="gameobject_template.flags"
                                            columnName="flags"
                                            showColumnNames={showColumnNames}
                                            dirty={(form.flags ?? '') !== (snapshot.flags ?? '')}
                                            originalValue={snapshot.flags ?? null}
                                            onRevert={() => updateField('flags', snapshot.flags ?? '')}
                                          >
                                            <BitmaskField
                                              id="go-inline-flags"
                                              value={Number(form.flags) || 0}
                                              onValueChange={(next) => updateField('flags', String(next))}
                                              flags={defs.bitmaskFlags('gameobjectFlags')}
                                              dialogTitle="GameObject Flags"
                                              aria-label="Flags"
                                            />
                                          </FormField>
                                          {num('unkint32', t('templateFields.unkint32'))}
                                          {([1, 2, 3, 4, 5, 6] as const).map((n) => {
                                            const qiKey = `questitem${n}` as const
                                            return (
                                              <FormField
                                                key={qiKey}
                                                label={`QuestItem${n}`}
                                                helpId={`gameobject_template.${qiKey}`}
                                                columnName={qiKey}
                                                showColumnNames={showColumnNames}
                                                dirty={(form[qiKey] ?? '') !== (snapshot[qiKey] ?? '')}
                                                originalValue={snapshot[qiKey] ?? null}
                                                onRevert={() => updateField(qiKey, snapshot[qiKey] ?? '')}
                                                isDefaultValue={(form[qiKey] ?? '') === (EMPTY_FORM[qiKey] ?? '')}
                                                defaultHint={(form[qiKey] ?? '') === (EMPTY_FORM[qiKey] ?? '') ? noneHint : undefined}
                                              >
                                                <ItemEntryField
                                                  value={form[qiKey] ?? ''}
                                                  onChange={(next) => updateField(qiKey, next)}
                                                  ariaLabel={`QuestItem${n}`}
                                                />
                                              </FormField>
                                            )
                                          })}
                                        </div>
                                      </EntitySection>
                                    )}
                                    <EntitySection id="gameobject-section-data" title={t('gameobjectEditor.sections.data')} className="col-span-12 xl:col-span-12">
                                      <p className="mb-3 text-label leading-relaxed text-text-muted">
                                        {t('gameObjectEditor.data.description')}
                                      </p>
                                      <GameObjectDataFields
                                        goType={form.type}
                                        visibleDataFields={visibleDataFields}
                                        form={form}
                                        snapshot={snapshot}
                                        showColumnNames={showColumnNames}
                                        onChangeField={updateField}
                                        renderNumberField={(key, label) => num(key, label)}
                                      />
                                    </EntitySection>
                                  </div>
                                </div>

                              </Tabs.Panel>

                              {!hasInlineAddon && (
                                <Tabs.Panel value="Template Addon" keepMounted className="mt-0">
                                  <GOTemplateAddonTab
                                    key={`go-addon-${selectedEntry ?? 'none'}-${lifecycle.discardNonce}`}
                                    gameobjectEntry={selectedEntry}
                                  />
                                </Tabs.Panel>
                              )}

                              <Tabs.Panel value="Locales" keepMounted className="mt-0">
                                <GOLocalesTab
                                  key={`go-locales-${selectedEntry ?? 'none'}-${lifecycle.discardNonce}`}
                                  gameobjectEntry={selectedEntry}
                                />
                              </Tabs.Panel>

                              <Tabs.Panel value="Quest Starter" keepMounted className="mt-0">
                                <GOQuestAttachmentsTab
                                  key={`go-starter-${selectedEntry ?? 'none'}-${lifecycle.discardNonce}`}
                                  gameobjectEntry={selectedEntry}
                                  side="starter"
                                />
                              </Tabs.Panel>

                              <Tabs.Panel value="Quest Ender" keepMounted className="mt-0">
                                <GOQuestAttachmentsTab
                                  key={`go-ender-${selectedEntry ?? 'none'}-${lifecycle.discardNonce}`}
                                  gameobjectEntry={selectedEntry}
                                  side="ender"
                                />
                              </Tabs.Panel>

                              <Tabs.Panel value="Loot" keepMounted className="mt-0">
                                <ItemLootTab
                                  key={`go-loot-${selectedEntry ?? 'none'}-${form.type}-${form.data1}-${lifecycle.discardNonce}`}
                                  entry={{
                                    value: (form.type === '3' || form.type === '25') && Number(form.data1) > 0
                                      ? Number(form.data1)
                                      : selectedEntry,
                                    label: 'Loot ID / Entry'
                                  }}
                                  title={t('gameobjectEditor.loot.title')}
                                  description={t('gameobjectEditor.loot.description')}
                                  feedback="gameobject_loot_template"
                                  editor="gameobject"
                                />
                              </Tabs.Panel>

                              <Tabs.Panel value="Spawn" keepMounted className="mt-0">
                                <GOSpawnTab
                                  key={`go-spawn-${selectedEntry ?? 'none'}-${lifecycle.discardNonce}`}
                                  gameobjectEntry={selectedEntry}
                                />
                              </Tabs.Panel>

                              <Tabs.Panel value="Involved in" keepMounted className="mt-0">
                                <GOInvolvedInTabs
                                  key={`go-involved-${selectedEntry ?? 'none'}-${lifecycle.discardNonce}`}
                                  gameobjectEntry={selectedEntry}
                                />
                              </Tabs.Panel>

                              <Tabs.Panel value="SmartAI" keepMounted className="mt-0">
                                <SmartAiEditor
                                  key={`go-smartai-${lifecycle.discardNonce}`}
                                  sourceType={1}
                                  entry={selectedEntry}
                                  entityName={snapshot.name || form.name}
                                  dirtyScope={{ editor: 'gameobject', tabId: 'smartai' }}
                                  onOpenFullEditor={(sourceType, targetEntry) => {
                                    void navigate({ to: '/smartai', search: { sourceType, entry: targetEntry } })
                                  }}
                                  onOpenActionList={(actionListId) => {
                                    void navigate({ to: '/smartai', search: { sourceType: 9, entry: actionListId } })
                                  }}
                                  onOpenWaypoint={(pathId) => {
                                    void navigate({ to: '/waypoints', search: { kind: 'smart', pathId } })
                                  }}
                                  onOpenConditions={(scope) => {
                                    void navigate({ to: '/conditions', search: scope })
                                  }}
                                />
                              </Tabs.Panel>

                            </div>
                          </Tabs.Root>
                        </>
                      )
                )
              : (
                  <div className="flex min-h-[50vh] flex-1 flex-col items-center justify-center gap-3 py-6 text-center text-text-secondary">
                    <SearchIcon className="size-8 text-fg-disabled" />
                    <p className="max-w-sm text-body text-fg-secondary">
                      {t('templateSearch.states.searchToSeeResults')}
                    </p>
                    {!hasConnection && (
                      <button type="button" onClick={() => navigate({ to: '/connections/new' })} className="mt-2 rounded-md border border-line bg-(--input-background) px-3 py-1.5 text-body text-accent transition-colors hover:bg-(--button-ghost-hover-background)">{t('templateSearch.actions.goToConnections')}</button>
                    )}
                  </div>
                )}
          </div>
        </EntityWorkspaceShell>
      </div>
      {sqlReviewDialog}
      <EntityAiChatDrawer
        open={aiChatOpen}
        onOpenChange={setAiChatOpen}
        entityType="gameobject"
        hasRecord={hasRecord}
        entityId={form.entry}
        entityTitle={form.name}
        engine={engine}
        currentForm={form}
        onApplyPatch={(patch) => setForm((prev) => ({ ...prev, ...patch }))}
        onSelectRecord={async (id) => {
          await loadObjectByEntry(id)
        }}
      />
      <UnsavedChangesAlert
        open={lifecycle.navBlocker.open}
        onOpenChange={lifecycle.navBlocker.setOpen}
        onConfirm={() => void lifecycle.navBlocker.confirmDiscard()}
      />
    </Scrollable>
  )
}
