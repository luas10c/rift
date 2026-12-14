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
import { RowActionsMenu } from '#/components/RowActionsMenu'
import { ItemEntryField } from '#/components/ItemEntryField'
import { NumberField } from '#/components/NumberField'
import type { BitmaskFlag } from '#/components/BitmaskField'
import { executeCountQuery, executeQuery } from '#/bridge/database'
import { buildCreatureBatchSql, buildCreatureFullSql } from '#/utils/creature-sql'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { toast } from '#/components/Toaster'
import { useActiveConnection, useConnectionStore } from '#/state/connection'
import {
  getEntitySearchState,
  hasActiveEntitySearch,
  setEntitySearchState
} from '#/state/entity-search-state'
import {
  CreatureModelTab,
  EquipTab,
  InvolvedInTab,
  LocalesCreatureTab,
  LootGroupTab,
  ModelInfoTab,
  MovementTab,
  ReputationTab,
  SpawnGroupTab,
  SpellClickVehicleTab,
  TemplateAddonTab,
  TextTab,
  TrainerTab,
  VendorTab
} from '#/components/CreatureTabs'
import { EditorDraftActions } from '#/components/EditorDraftActions'
import { InlineDraftRecoveryBanner } from '#/components/DraftRecoveryDialog'
import { UnsavedChangesAlert } from '#/components/UnsavedChangesAlert'
import { EntityAiChatDrawer } from '#/components/EntityAi/EntityAiChatDrawer'
import { useEntityEditorLifecycle } from '#/hooks/use-entity-editor-lifecycle'
import {
  DEFAULT_ENGINE,
  buildCreatureCountQuery,
  buildCreatureFullRowQuery,
  buildCreatureSearchQuery,
  creatureRowToFormValues,
  getEngineSpec,
  isTemplateFieldVisible,
  normalizeEngine,
  useEngineDefinitions,
  type CreatureSearchFilters
} from '#/engines'
import { EntityQueryTab } from '#/components/EntityQueryTab'
import { MetaList, MetaItem, MetaDivider } from '#/components/MetaList'
import * as Dialog from '#/components/Dialog'
import { ReactComponent as CloseIcon } from '#/assets/x.svg'
import { executeSqlWithFeedback } from '#/utils/execute-sql'
import { Tabs } from '#/components/Tabs'
import { FilterChip } from '#/components/FilterChip'
import { TextField } from '#/components/TextField'
import { Button } from '#/components/Button'
import { Spinner } from '#/components/Spinner'
import { TableFiltersDrawer } from '#/components/TableFiltersDrawer'
import { EntityFormSkeleton } from '#/components/EntityEditor/EntityFormSkeletonSimple'
import { createEntityFieldHelpers, EntitySection } from '#/components/EntityEditor/EntityFormFields'
import { FormField } from '#/components/FormField'
import { IdField } from '#/components/IdField'
import { SpellIdField } from '#/components/SpellIdField'
import { isAiChatAvailable } from '#/bridge/ai'
import { useAppConfig } from '#/bridge/config'
import { EntityWorkspaceShell } from '#/components/EntityEditor/EntityWorkspaceShell'
import { EditorActionBar } from '#/components/EntityEditor/EditorActionBar'
import { OpenDocumentTabs } from '#/components/EntityEditor/OpenDocumentTabs'
import { EntityResultsTable } from '#/components/EntityEditor/EntityResultsTable'
import { FactionField } from '#/components/FactionField'
import { MoneyField } from '#/components/MoneyField'
import { RepeatableGroup } from '#/components/RepeatableGroup'
import { useHotkeys } from '@tanstack/react-hotkeys'
import { formatShortcut, isMacosPlatform } from '#/utils/format-shortcut'
import { FieldHelp } from '#/components/FieldHelp'
import * as Checkbox from '#/components/Checkbox'

interface Creature {
  entry: number
  name: string
  subname: string
  minlevel: number
  maxlevel: number
  ainame: string
  scriptname: string
  faction: number
  type: number
  rank: number
}

const TABS = [
  'Template',
  'Addon',
  'Model',
  'Model Info',
  'Movement',
  'Reputation',
  'Equip',
  'Vendor',
  'Trainer',
  'Loot',
  'Spawn',
  'Involved in',
  'Locales',
  'Text',
  'SpellClick / Vehicle',
  'Query'
]

const RESTORED_TAB_ALIASES: Record<string, string> = {
  'Pickpocket': 'Loot',
  'Skinning': 'Loot',
  'Spawn Addon': 'Spawn',
  'Formations': 'Spawn'
}

const NPC_FLAG_SPELLCLICK_OR_VEHICLE_MASK = (1 << 24) | (1 << 25)

function hasSpellClickOrVehicle(vehicleIdRaw: string | undefined, npcFlagRaw: string | undefined): boolean {
  const vehicleId = Number(vehicleIdRaw) || 0
  const npcflag = Number(npcFlagRaw) || 0
  return vehicleId > 0 || (npcflag & NPC_FLAG_SPELLCLICK_OR_VEHICLE_MASK) !== 0
}

function getVisibleCreatureTabs(
  engine: string,
  vehicleIdRaw: string | undefined,
  npcFlagRaw: string | undefined
): string[] {
  const showSpellClickVehicle = hasSpellClickOrVehicle(vehicleIdRaw, npcFlagRaw)
  const features = getEngineSpec(engine)?.features
  const hasModelTable = (features?.creatureModelMode ?? 'table') === 'table'
  const hasMovementTable = features?.creatureMovementTable ?? true
  return TABS.filter((tab) => {
    if (tab === 'Model' && !hasModelTable) return false
    if (tab === 'Movement' && !hasMovementTable) return false
    if (tab === 'SpellClick / Vehicle' && !showSpellClickVehicle) return false
    return true
  })
}

function resolveRestoredTab(tab: string | undefined, visibleTabs: ReadonlyArray<string>): string | null {
  if (!tab) return null
  const mapped = RESTORED_TAB_ALIASES[tab] ?? tab
  return visibleTabs.includes(mapped) ? mapped : null
}

type CreatureTableColumn = {
  key: keyof Creature
  label: string
  sortable?: boolean
  optional?: boolean
  defaultVisible?: boolean
}

const COLUMNS: CreatureTableColumn[] = [
  { key: 'entry', label: 'Entry', sortable: true },
  { key: 'name', label: 'Name', sortable: true },
  { key: 'subname', label: 'Subname', sortable: true, optional: true, defaultVisible: true },
  { key: 'minlevel', label: 'Min Level', sortable: true, optional: true, defaultVisible: true },
  { key: 'maxlevel', label: 'Max Level', sortable: true, optional: true, defaultVisible: true },
  { key: 'ainame', label: 'AIName', sortable: true, optional: true, defaultVisible: true },
  { key: 'scriptname', label: 'ScriptName', sortable: true, optional: true, defaultVisible: true }
]

const CREATURE_TABLE_COLUMNS_STORAGE_KEY = 'rift:creatures:table-columns'

function readVisibleCreatureColumns(): Array<CreatureTableColumn> {
  try {
    const raw = window.localStorage.getItem(CREATURE_TABLE_COLUMNS_STORAGE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as { hidden?: string[], order?: string[] }
      const hidden = new Set<string>(parsed.hidden ?? [])
      const byKey = new Map<string, CreatureTableColumn>(COLUMNS.map((col) => [col.key, col]))
      const ordered: Array<CreatureTableColumn> = []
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

function persistCreatureTableColumns(columns: Array<CreatureTableColumn>) {
  try {
    const visibleKeys = new Set<string>(columns.map((col) => col.key))
    const hidden = COLUMNS.filter((col) => col.optional && !visibleKeys.has(col.key)).map((col) => col.key)
    const order = columns.map((col) => col.key)
    window.localStorage.setItem(CREATURE_TABLE_COLUMNS_STORAGE_KEY, JSON.stringify({ hidden, order }))
  } catch {
    /* storage unavailable */
  }
}

const CREATURE_TYPE_OPTIONS = [
  { value: '0', label: '0 — None' },
  { value: '1', label: '1 — Beast' },
  { value: '2', label: '2 — Dragonkin' },
  { value: '3', label: '3 — Demon' },
  { value: '4', label: '4 — Elemental' },
  { value: '5', label: '5 — Giant' },
  { value: '6', label: '6 — Undead' },
  { value: '7', label: '7 — Humanoid' },
  { value: '8', label: '8 — Critter' },
  { value: '9', label: '9 — Mechanical' },
  { value: '10', label: '10 — Not specified' },
  { value: '11', label: '11 — Totem' },
  { value: '12', label: '12 — Non-Combat Pet' },
  { value: '13', label: '13 — Gas Cloud' }
]

const TRAINER_TYPE_OPTIONS = [
  { value: '0', label: '0 — None' },
  { value: '1', label: '1 — Class Trainer' },
  { value: '2', label: '2 — Pet Trainer' },
  { value: '4', label: '4 — Profession Trainer' }
]
const INHABIT_TYPE_OPTIONS = [
  { value: '0', label: '0 — Anywhere' },
  { value: '1', label: '1 — Ground' },
  { value: '2', label: '2 — Water' },
  { value: '3', label: '3 — Air' }
]

const EMPTY_FORM: Record<string, string> = {
  entry: '',
  name: '',
  subname: '',
  minlevel: '',
  maxlevel: '',
  ainame: '',
  scriptname: '',
  faction: '0',
  type: '0',
  rank: '0',
  iconname: 'inv_misc_head_dragon_bronze',
  gossip_menu_id: '0',
  npcflag: '0',
  unit_class: '0',
  unit_flags: '0',
  exp: '1',
  family: '0',
  type_flags: '0',
  unit_flags2: '0',
  dynamicflags: '0',
  regenhealth: '1',
  creatureimmunitiesid: '0',
  flags_extra: '0',
  vehicleid: '0',
  racialleader: '0',
  petspelldataid: '0',
  killcredit1: '0',
  killcredit2: '0',
  mingold: '0',
  maxgold: '0',
  lootid: '0',
  pickpocketloot: '0',
  skinloot: '0',
  difficulty_entry_1: '0',
  difficulty_entry_2: '0',
  difficulty_entry_3: '0',
  basevariance: '0',
  rangevariance: '0',
  dmgschool: '0',
  baseattacktime: '2000',
  rangeattacktime: '0',
  movementtype: '0',
  movementid: '0',
  hoverheight: '0',
  damagemodifier: '0',
  healthmodifier: '0',
  manamodifier: '0',
  armormodifier: '0',
  experiencemodifier: '0',
  speed_walk: '1',
  speed_run: '1',
  speed_swim: '1',
  speed_flight: '1',
  detection_range: '0',
  verifiedbuild: '0',
  modelid1: '0',
  modelid2: '0',
  modelid3: '0',
  modelid4: '0',
  scale: '1',
  inhabit_type: '0',
  trainer_type: '0',
  trainer_race: '0',
  trainer_class: '0',
  resistance1: '0',
  resistance2: '0',
  resistance3: '0',
  resistance4: '0',
  resistance5: '0',
  resistance6: '0',
  spell1: '0',
  spell2: '0',
  spell3: '0',
  spell4: '0',
  spell5: '0',
  spell6: '0',
  spell7: '0',
  spell8: '0',
  mechanic_immune_mask: '0',
  questitem1: '0',
  questitem2: '0',
  questitem3: '0',
  questitem4: '0',
  questitem5: '0',
  questitem6: '0'
}

const CREATURE_RANK_OPTIONS = [
  { value: '0', label: '0 — Normal' },
  { value: '1', label: '1 — Elite' },
  { value: '2', label: '2 — Rare Elite' },
  { value: '3', label: '3 — Boss' },
  { value: '4', label: '4 — Rare' },
  { value: '5', label: '5 — Trivial' }
]

type OpenCreatureTab = {
  id: string
  entry: number | null
  title: string
}

const OPEN_CREATURE_TABS_STORAGE_KEY = 'rift:creature-open-tabs'

function readOpenCreatureTabs(): OpenCreatureTab[] {
  try {
    const raw = window.localStorage.getItem(OPEN_CREATURE_TABS_STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw) as OpenCreatureTab[]
    if (!Array.isArray(parsed)) return []
    return parsed.filter((tab) => tab && typeof tab.id === 'string' && typeof tab.title === 'string')
  } catch {
    return []
  }
}

function countActiveQuestItems(values: Record<string, string>): number {
  let highest = 0
  for (let n = 1; n <= 6; n += 1) {
    const val = (values[`questitem${n}`] ?? '0').trim()
    if (val !== '' && val !== '0') highest = n
  }
  return Math.max(1, highest)
}

export function CreatureTemplateScreen() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const routeSearch = useSearch({ strict: false }) as { entry?: number }
  const activeConnection = useActiveConnection()
  const { isServerUnavailable } = useConnectionStore()
  const engine = normalizeEngine(activeConnection.engine ?? DEFAULT_ENGINE)
  const defs = useEngineDefinitions(engine)
  const hasConnection = activeConnection.connected

  const preservedSearch = getEntitySearchState('creature')
  const preservedString = (section: 'query' | 'filters', key: string, fallback = '') => {
    const value = preservedSearch?.[section][key]
    return typeof value === 'string' ? value : fallback
  }
  const preservedBoolean = (section: 'query' | 'filters', key: string) =>
    preservedSearch?.[section][key] === true

  const [selectedEntry, setSelectedEntry] = useState<number | null>(() => preservedSearch?.selectedEntry ?? null)
  const [searchEntry, setSearchEntry] = useState(() => preservedString('query', 'entry'))
  const [searchName, setSearchName] = useState(() => preservedString('query', 'name'))
  const [searchSubname, setSearchSubname] = useState(() => preservedString('query', 'subname'))
  const [searchScript, setSearchScript] = useState(() => preservedString('query', 'script'))
  const [activeTab, setActiveTab] = useState(() => preservedSearch?.activeTab ?? 'Template')
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [typeFilter, setTypeFilter] = useState(() => preservedString('filters', 'type', 'All'))
  const [rankFilter, setRankFilter] = useState(() => preservedString('filters', 'rank', 'All'))
  const [levelMinFilter, setLevelMinFilter] = useState(() => preservedString('filters', 'levelMin'))
  const [levelMaxFilter, setLevelMaxFilter] = useState(() => preservedString('filters', 'levelMax'))
  const [factionFilter, setFactionFilter] = useState(() => preservedString('filters', 'faction'))
  const [scriptOnly, setScriptOnly] = useState(() => preservedBoolean('filters', 'scriptOnly'))
  const [aiOnly, setAiOnly] = useState(() => preservedBoolean('filters', 'aiOnly'))
  const [sortKey, setSortKey] = useState<keyof Creature>('entry')
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc')
  const [rowsPerPage, setRowsPerPage] = useState('10')
  const [items, setItems] = useState<Creature[]>([])
  const [totalCount, setTotalCount] = useState(0)
  const [page, setPage] = useState(1)
  const [searching, setSearching] = useState(false)
  const [selecting, setSelecting] = useState(false)
  const [searchError, setSearchError] = useState<string | null>(null)
  const [hasSearched, setHasSearched] = useState(false)

  useEffect(() => {
    setEntitySearchState('creature', {
      query: {
        entry: searchEntry,
        name: searchName,
        subname: searchSubname,
        script: searchScript
      },
      filters: {
        type: typeFilter,
        rank: rankFilter,
        levelMin: levelMinFilter,
        levelMax: levelMaxFilter,
        faction: factionFilter,
        scriptOnly,
        aiOnly
      },
      searched: hasSearched,
      selectedEntry,
      activeTab
    })
  }, [
    searchEntry,
    searchName,
    searchSubname,
    searchScript,
    typeFilter,
    rankFilter,
    levelMinFilter,
    levelMaxFilter,
    factionFilter,
    scriptOnly,
    aiOnly,
    hasSearched,
    selectedEntry,
    activeTab
  ])

  const [form, setForm] = useState<Record<string, string>>(() => ({ ...EMPTY_FORM }))
  const [snapshot, setSnapshot] = useState<Record<string, string>>(() => ({ ...EMPTY_FORM }))
  const [visibleQuestItemRows, setVisibleQuestItemRows] = useState(1)

  useEffect(() => {
    if (selecting) return
    // eslint-disable-next-line @eslint-react/set-state-in-effect -- visible repeatable rows re-derive from each loaded/saved snapshot
    setVisibleQuestItemRows(countActiveQuestItems(snapshot))
  }, [snapshot, selecting])

  const [openCreatureTabs, setOpenCreatureTabs] = useState<OpenCreatureTab[]>(readOpenCreatureTabs)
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
      window.localStorage.setItem(OPEN_CREATURE_TABS_STORAGE_KEY, JSON.stringify(openCreatureTabs))
    } catch {
      /* storage unavailable */
    }
  }, [openCreatureTabs])

  const upsertOpenCreatureTab = (tab: OpenCreatureTab) => {
    setOpenCreatureTabs((prev) => {
      const existing = prev.find((t) => t.id === tab.id)
      if (!existing) return [...prev, tab]
      return prev.map((t) => (t.id === tab.id ? { ...t, ...tab } : t))
    })
  }
  const visibleTabs = getVisibleCreatureTabs(engine, form.vehicleid, form.npcflag).filter((tab) => tab !== 'Query')
  const effectiveTab = visibleTabs.includes(activeTab) ? activeTab : 'Template'

  const partialFromRow = (row: Creature | undefined, clearId = false): Record<string, string> => ({
    entry: clearId ? '' : String(row?.entry ?? ''),
    name: row?.name ?? '',
    subname: row?.subname ?? '',
    minlevel: row ? String(row.minlevel) : '',
    maxlevel: row ? String(row.maxlevel) : '',
    ainame: row?.ainame ?? '',
    scriptname: row?.scriptname ?? '',
    faction: row ? String(row.faction) : '',
    type: row ? String(row.type) : '',
    rank: row ? String(row.rank) : ''
  })

  const applyRowToForm = (row: Creature | undefined, clearId = false) => {
    const next = { ...EMPTY_FORM, ...partialFromRow(row, clearId) }
    setForm(next)
    setSnapshot(next)
  }

  const resetForm = () => {
    setForm({ ...EMPTY_FORM })
    setSnapshot({ ...EMPTY_FORM })
    setLoadedTableColumns(null)
  }

  const loadRequestIdRef = useRef(0)

  const loadCreatureByEntry = async (entry: number, preview?: Creature) => {
    const requestId = ++loadRequestIdRef.current
    setSelectedEntry(entry)
    upsertOpenCreatureTab({ id: String(entry), entry, title: preview?.name?.trim() || String(entry) })
    if (preview) {
      applyRowToForm(preview, false)
    } else {
      const seed = { ...EMPTY_FORM, entry: String(entry) }
      setForm(seed)
      setSnapshot(seed)
    }
    setSelecting(true)

    try {
      const result = await executeQuery({
        query: buildCreatureFullRowQuery(entry).sql,
        values: [entry],
        limit: 1,
        orderBy: 'entry',
        source: 'creatures'
      })
      if (requestId !== loadRequestIdRef.current || result.rows.length !== 1) return
      setLoadedTableColumns(new Set(result.columns.map((c) => c.toLowerCase())))
      const fullRow = creatureRowToFormValues(result.columns, result.rows[0], engine)
      const next = { ...EMPTY_FORM, ...fullRow, entry: String(entry) }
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
    setVisibleQuestItemRows(countActiveQuestItems(nextForm))
    const targetTab = resolveRestoredTab(
      restoredTab,
      getVisibleCreatureTabs(engine, nextForm.vehicleid, nextForm.npcflag)
    )
    if (targetTab) {
      setActiveTab(targetTab)
    }
  }

  const handleRevertToSnapshot = () => {
    setForm({ ...snapshot })
    setVisibleQuestItemRows(countActiveQuestItems(snapshot))
  }

  const handleClearUnsavedNew = () => {
    setSelectedEntry(null)
    resetForm()
  }

  const lifecycle = useEntityEditorLifecycle({
    entityType: 'creature',
    connectionName: activeConnection.name ?? 'default',
    engine,
    selectedId: selectedEntry,
    hasRecord,
    title: form.name || snapshot.name || '',
    sourceTab: effectiveTab,
    form,
    snapshot,
    emptyForm: EMPTY_FORM,
    selecting,
    onApplyDraftForm: handleApplyDraftForm,
    onStartNewDraftFromRecord: (stored, restored) => {
      setSelectedEntry(null)
      setSnapshot({ ...EMPTY_FORM })
      setForm(restored)
      setVisibleQuestItemRows(countActiveQuestItems(restored))
      const targetTab = resolveRestoredTab(
        stored.sourceTab,
        getVisibleCreatureTabs(engine, restored.vehicleid, restored.npcflag)
      )
      if (targetTab) {
        setActiveTab(targetTab)
      }
    },
    onRevertToSnapshot: handleRevertToSnapshot,
    onClearUnsavedNew: handleClearUnsavedNew,
    onSelectExistingId: async (id) => {
      await loadCreatureByEntry(id)
    }
  })

  const duplicateRow = (row: Creature) => {
    lifecycle.navBlocker.requestDiscard(async () => {
      await lifecycle.flushBeforeEntitySwitch()
      lifecycle.beginDuplicateSession()
      setSelectedEntry(null)
      applyRowToForm(row, true)
      upsertOpenCreatureTab({ id: 'new', entry: null, title: row.name?.trim() || String(row.entry) })
      setSelecting(true)
      try {
        const result = await executeQuery({
          query: buildCreatureFullRowQuery(row.entry).sql,
          values: [row.entry],
          limit: 1,
          orderBy: 'entry',
          source: 'creatures'
        })
        if (result.rows.length > 0) {
          setLoadedTableColumns(new Set(result.columns.map((c) => c.toLowerCase())))
          const fullRow = creatureRowToFormValues(result.columns, result.rows[0], engine)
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
    setOpenCreatureTabs((prev) => prev.filter((tab) => tab.id !== String(entry)))
    setTotalCount((count) => Math.max(0, count - 1))
    if (selectedEntry === entry) {
      setSelectedEntry(null)
      resetForm()
    }
  }

  const handleSelect = (entry: number) => {
    const row = items.find((c) => c.entry === entry)
    lifecycle.navBlocker.requestDiscard(async () => {
      await lifecycle.flushBeforeEntitySwitch()
      await loadCreatureByEntry(entry, row)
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
    const tab = openCreatureTabs.find((t) => t.id === tabId)
    if (!tab || tab.entry === null) return
    const entry = tab.entry
    const row = items.find((c) => c.entry === entry)
    lifecycle.navBlocker.requestDiscard(async () => {
      await lifecycle.flushBeforeEntitySwitch()
      await loadCreatureByEntry(entry, row)
    })
  }

  const handleCloseOpenTab = (tabId: string) => {
    const remaining = openCreatureTabs.filter((t) => t.id !== tabId)
    if (tabId !== activeOpenTabId) {
      setOpenCreatureTabs(remaining)
      return
    }
    lifecycle.navBlocker.requestDiscard(async () => {
      await lifecycle.flushBeforeEntitySwitch()
      setOpenCreatureTabs(remaining)
      const next = remaining[remaining.length - 1]
      if (!next || next.entry === null) {
        setSelectedEntry(null)
        resetForm()
        return
      }
      await loadCreatureByEntry(next.entry)
    })
  }

  const [loadedTableColumns, setLoadedTableColumns] = useState<ReadonlySet<string> | null>(null)
  const fullSql = (buildCreatureFullSql(engine, form, loadedTableColumns))
  const batchSql = (buildCreatureBatchSql(engine, snapshot, form))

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

  const updateField = (key: keyof typeof form, value: string) => {
    setForm((prev) => ({ ...prev, [key]: value }))
  }

  const hasField = (key: keyof typeof form) => isTemplateFieldVisible(engine, 'creature_template', String(key))

  const appConfig = useAppConfig()
  const aiEnabled = isAiChatAvailable(appConfig.ai)
  const showColumnNames = Boolean(appConfig.appearance?.showColumnNames)
  const noneHint = t('form.none')

  const fieldHelpers = createEntityFieldHelpers({
    form,
    snapshot,
    updateField: (key, value) => updateField(key as keyof typeof form, value),
    showColumnNames,
    defaultValues: EMPTY_FORM,
    defaultHints: {
      entry: noneHint,
      difficulty_entry_1: noneHint,
      difficulty_entry_2: noneHint,
      difficulty_entry_3: noneHint,
      killcredit1: noneHint,
      killcredit2: noneHint,
      vehicleid: noneHint,
      petspelldataid: noneHint,
      lootid: noneHint,
      pickpocketloot: noneHint,
      skinloot: noneHint,
      creatureimmunitiesid: noneHint,
      gossip_menu_id: noneHint,
      movementid: noneHint
    },
    clearLabel: t('bitmask.clear'),
    isFieldVisible: (key) => hasField(key as keyof typeof form)
  })

  const CREATURE_ID_KEYS = new Set([
    'entry',
    'difficulty_entry_1',
    'difficulty_entry_2',
    'difficulty_entry_3',
    'killcredit1',
    'killcredit2',
    'modelid1',
    'modelid2',
    'modelid3',
    'modelid4',
    'vehicleid',
    'petspelldataid',
    'verifiedbuild',
    'lootid',
    'pickpocketloot',
    'skinloot',
    'creatureimmunitiesid',
    'gossip_menu_id',
    'movementid',
    'trainer_race',
    'trainer_class'
  ])

  const idField = (label: string, key: keyof typeof form) => {
    if (!hasField(key)) return null
    const formKey = String(key)
    const dirty = (form[key] ?? '') !== (snapshot[key] ?? '')
    const isDefaultValue = (form[key] ?? '') === (EMPTY_FORM[formKey] ?? '')
    const control = formKey.startsWith('spell')
      ? (
          <SpellIdField
            value={form[key] ?? ''}
            onChange={(next) => updateField(key, next)}
            ariaLabel={label}
            compact
          />
        )
      : (
          <IdField
            value={form[key] ?? ''}
            onChange={(next) => updateField(key, next)}
            ariaLabel={label}
            resolvedStatus="idle"
          />
        )
    return (
      <FormField
        key={formKey}
        label={label}
        helpId={`creature_template.${formKey}`}
        columnName={formKey}
        showColumnNames={showColumnNames}
        dirty={dirty}
        originalValue={snapshot[key] ?? null}
        onRevert={() => updateField(key, snapshot[key] ?? '')}
        isDefaultValue={isDefaultValue}
        defaultHint={isDefaultValue ? noneHint : undefined}
      >
        {control}
      </FormField>
    )
  }

  const num = (label: string, key: keyof typeof form) => {
    if (CREATURE_ID_KEYS.has(String(key)) || String(key).startsWith('spell')) {
      return idField(label, key)
    }
    return fieldHelpers.num(String(key), label, 1, false, `creature_template.${String(key)}`, label)
  }

  const mask = (label: string, key: keyof typeof form, flags: BitmaskFlag[], dialogTitle: string) =>
    fieldHelpers.mask(String(key), label, flags, dialogTitle, 2, `creature_template.${String(key)}`)

  const sel = (label: string, key: keyof typeof form, options: { value: string, label: string }[], searchable = false) =>
    fieldHelpers.sel(String(key), label, options, `creature_template.${String(key)}`, searchable, label)

  const txt = (label: string, key: keyof typeof form, mono = false, className = '') => {
    const control = fieldHelpers.txt(String(key), label, 1, mono, `creature_template.${String(key)}`, label)
    return className ? <div className={className}>{control}</div> : control
  }

  const orderByFromSortKey = (key: keyof Creature): CreatureSearchFilters['orderBy'] => {
    switch (key) {
      case 'name':
        return 'name'
      case 'subname':
        return 'subname'
      case 'minlevel':
        return 'minlevel'
      case 'maxlevel':
        return 'maxlevel'
      case 'ainame':
        return 'AIName'
      case 'scriptname':
        return 'ScriptName'
      case 'type':
        return 'type'
      case 'rank':
        return 'rank'
      default:
        return 'entry'
    }
  }

  const mapResultRows = (columns: Array<string>, rows: Array<Array<string | null>>): Creature[] =>
    rows.map((row) => {
      const record: Record<string, string> = {}
      for (let index = 0; index < columns.length; index += 1) {
        record[columns[index].toLowerCase()] = row[index] ?? ''
      }
      return {
        entry: Number(record.entry ?? 0),
        name: record.name ?? '',
        subname: record.subname ?? '',
        minlevel: Number(record.minlevel ?? 0),
        maxlevel: Number(record.maxlevel ?? 0),
        ainame: record.ainame ?? '',
        scriptname: record.scriptname ?? '',
        faction: Number(record.faction ?? 0),
        type: Number(record.type ?? 0),
        rank: Number(record.rank ?? 0)
      }
    })

  const buildSearchFilters = (
    sortOverride?: { orderBy: CreatureSearchFilters['orderBy'], direction: 'asc' | 'desc' }
  ): CreatureSearchFilters => {
    const asNumber = (value: string): number | undefined => {
      const trimmed = value.trim()
      if (trimmed === '') return undefined
      const parsed = Number(trimmed)
      return Number.isNaN(parsed) ? undefined : parsed
    }
    return {
      entry: searchEntry.trim() || undefined,
      name: searchName.trim() || undefined,
      subname: searchSubname.trim() || undefined,
      script: searchScript.trim() || undefined,
      type: typeFilter !== 'All' ? typeFilter : undefined,
      rank: rankFilter !== 'All' ? rankFilter : undefined,
      faction: factionFilter.trim() || undefined,
      minLevel: asNumber(levelMinFilter),
      maxLevel: asNumber(levelMaxFilter),
      scriptOnly: scriptOnly || undefined,
      aiOnly: aiOnly || undefined,
      orderBy: sortOverride?.orderBy ?? orderByFromSortKey(sortKey),
      direction: sortOverride?.direction ?? sortDir
    }
  }

  const runSearch = async (
    nextPage = 1,
    sortOverride?: { orderBy: CreatureSearchFilters['orderBy'], direction: 'asc' | 'desc' },
    pageSizeOverride?: string,
    filtersOverride?: CreatureSearchFilters
  ): Promise<Creature[]> => {
    if (!hasConnection) {
      toast.error(t('templateSearch.states.noConnectionTitle'), {
        description: t('templateSearch.entities.creatures.noConnectionDescription')
      })
      return []
    }

    setSearching(true)
    setSearchError(null)
    try {
      const targetPage = Math.max(1, nextPage)
      const limit = Number(pageSizeOverride ?? rowsPerPage) || 10
      const offset = (targetPage - 1) * limit
      const baseFilters = filtersOverride ?? buildSearchFilters(sortOverride)
      const pageFilters: CreatureSearchFilters = { ...baseFilters, limit, offset }
      const rowsQuery = buildCreatureSearchQuery(engine, pageFilters)
      const countQuery = buildCreatureCountQuery(engine, baseFilters)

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

      const mapped = mapResultRows(result.columns, result.rows)
      setItems(mapped)
      setTotalCount(total)
      setPage(targetPage)
      setHasSearched(true)
      return mapped
    } catch (error) {
      setSearchError(String(error))
      setItems([])
      setTotalCount(0)
      setHasSearched(true)
      return []
    } finally {
      setSearching(false)
    }
  }

  const { flushBeforeEntitySwitch, navBlocker } = lifecycle

  const openCreatureByEntry = (targetEntry: number) => {
    const entry = Math.trunc(targetEntry)
    if (!Number.isFinite(entry) || entry <= 0) return

    const runOpen = async () => {
      await flushBeforeEntitySwitch()
      const entryText = String(entry)
      setSearchEntry(entryText)
      setSearchName('')
      setSearchSubname('')
      setSearchScript('')
      setTypeFilter('All')
      setRankFilter('All')
      setLevelMinFilter('')
      setLevelMaxFilter('')
      setFactionFilter('')
      setScriptOnly(false)
      setAiOnly(false)
      setSortKey('entry')
      setSortDir('asc')

      const rows = await runSearch(
        1,
        { orderBy: 'entry', direction: 'asc' },
        undefined,
        { entry: entryText, orderBy: 'entry', direction: 'asc' }
      )
      const matched = rows.find((row) => row.entry === entry)
      await loadCreatureByEntry(entry, matched)
    }

    if (hasRecord) {
      navBlocker.requestDiscard(runOpen)
    } else {
      void runOpen()
    }
  }

  const openCreatureFromRoute = useEffectEvent(openCreatureByEntry)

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
    openCreatureFromRoute(routeEntry)
    void navigate({ to: '/creatures', search: {}, replace: true })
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
    void loadCreatureByEntry(entry)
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
  if (rankFilter !== 'All') activeFilters += 1
  if (levelMinFilter.trim() !== '') activeFilters += 1
  if (levelMaxFilter.trim() !== '') activeFilters += 1
  if (factionFilter.trim() !== '') activeFilters += 1
  if (scriptOnly) activeFilters += 1
  if (aiOnly) activeFilters += 1

  const clearFilters = () => {
    setTypeFilter('All')
    setRankFilter('All')
    setLevelMinFilter('')
    setLevelMaxFilter('')
    setFactionFilter('')
    setScriptOnly(false)
    setAiOnly(false)
  }

  // Re-run the search automatically when a filter changes (debounced),
  // mirroring Items behavior.
  const filtersKey = JSON.stringify([typeFilter, rankFilter, levelMinFilter, levelMaxFilter, factionFilter, scriptOnly, aiOnly])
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

  const toggleSort = (key: keyof Creature) => {
    const nextKey = key
    const nextDir = sortKey === key ? (sortDir === 'asc' ? 'desc' : 'asc') : 'asc'
    setSortKey(nextKey)
    setSortDir(nextDir)
    if (hasSearched) {
      void runSearch(1, { orderBy: orderByFromSortKey(nextKey), direction: nextDir })
    }
  }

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
          {CREATURE_TYPE_OPTIONS.filter((t) => [1, 2, 3, 4, 5, 6, 7, 8, 9, 11, 13].includes(Number(t.value))).map((t) => {
            const active = typeFilter === t.value
            return (
              <FilterChip
                key={t.value}
                type="button"
                onClick={() => setTypeFilter(active ? 'All' : t.value)}
                active={active}
              >
                {t.label.split(' — ')[1]}
              </FilterChip>
            )
          })}
        </div>
      </section>

      <section>
        <h3 className="mb-2 text-[11.5px] font-semibold tracking-wider text-text-muted uppercase">
          {t('templateSearch.filters.rank')}
        </h3>
        <div className="flex flex-wrap gap-1.5">
          <FilterChip type="button" onClick={() => setRankFilter('All')} active={rankFilter === 'All'}>
            {t('templateSearch.filters.all')}
          </FilterChip>
          {CREATURE_RANK_OPTIONS.map((rank) => {
            const active = rankFilter === rank.value
            return (
              <FilterChip
                key={rank.value}
                type="button"
                onClick={() => setRankFilter(active ? 'All' : rank.value)}
                active={active}
              >
                {rank.label}
              </FilterChip>
            )
          })}
        </div>
      </section>

      <section>
        <h3 className="mb-2 text-[11.5px] font-semibold tracking-wider text-text-muted uppercase">
          {t('templateSearch.filters.level')}
        </h3>
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="mb-1 block text-[11.5px] text-text-muted" htmlFor="creature-level-min">
              {t('templateSearch.filters.min')}
            </label>
            <NumberField
              id="creature-level-min"
              min={0}
              value={levelMinFilter}
              onChange={(e) => setLevelMinFilter(e.target.value)}
              placeholder={t('templateSearch.fields.entryPlaceholder', { example: '10' })}
              aria-label={t('templateSearch.filters.aria.minCreatureLevel')}
            />
          </div>
          <div>
            <label className="mb-1 block text-[11.5px] text-text-muted" htmlFor="creature-level-max">
              {t('templateSearch.filters.max')}
            </label>
            <NumberField
              id="creature-level-max"
              min={0}
              value={levelMaxFilter}
              onChange={(e) => setLevelMaxFilter(e.target.value)}
              placeholder={t('templateSearch.fields.entryPlaceholder', { example: '80' })}
              aria-label={t('templateSearch.filters.aria.maxCreatureLevel')}
            />
          </div>
        </div>
        <p className="mt-1.5 text-[11.5px] text-text-secondary">
          {t('templateSearch.filters.creatureLevelHint')}
        </p>
      </section>

      <section>
        <h3 className="mb-2 text-[11.5px] font-semibold tracking-wider text-text-muted uppercase">
          {t('templateSearch.filters.faction')}
        </h3>
        <NumberField
          min={0}
          value={factionFilter}
          onChange={(e) => setFactionFilter(e.target.value)}
          placeholder={t('templateSearch.fields.entryPlaceholder', { example: '35' })}
          aria-label={t('templateSearch.filters.aria.factionId')}
        />
        <p className="mt-1.5 text-[11.5px] text-text-secondary">
          {t('templateSearch.filters.factionHint')}
        </p>
      </section>

      <section>
        <h3 className="mb-2 text-[11.5px] font-semibold tracking-wider text-text-muted uppercase">
          {t('templateSearch.filters.presence')}
        </h3>
        <div className="flex flex-col gap-2">
          <Checkbox.Root
            checked={scriptOnly}
            onCheckedChange={(checked) => setScriptOnly(checked === true)}
          >
            <Checkbox.Label className="text-body">{t('templateSearch.filters.scriptOnly')}</Checkbox.Label>
          </Checkbox.Root>
          <Checkbox.Root
            checked={aiOnly}
            onCheckedChange={(checked) => setAiOnly(checked === true)}
          >
            <Checkbox.Label className="text-body">{t('templateSearch.filters.aiOnly')}</Checkbox.Label>
          </Checkbox.Root>
        </div>
        <p className="mt-1.5 text-[11.5px] text-text-secondary">
          {t('templateSearch.filters.scriptOrAiHint')}
        </p>
      </section>
    </>
  )

  const selectCreatureFromTable = (entry: number) => {
    void handleSelect(entry)
  }

  const renderCreatureTableCell = (columnKey: keyof Creature, creature: Creature) => {
    switch (columnKey) {
      case 'entry':
        return <td className="px-3 py-2 text-center font-mono whitespace-nowrap text-accent tabular-nums">{creature.entry}</td>
      case 'name':
        return <td className="w-full min-w-48 px-3 py-2 text-left font-medium text-fg">{creature.name}</td>
      case 'subname':
        return <td className="px-3 py-2 text-center whitespace-nowrap text-fg-secondary">{creature.subname || '—'}</td>
      case 'minlevel':
        return <td className="px-3 py-2 text-center whitespace-nowrap text-fg-secondary tabular-nums">{creature.minlevel}</td>
      case 'maxlevel':
        return <td className="px-3 py-2 text-center whitespace-nowrap text-fg-secondary tabular-nums">{creature.maxlevel}</td>
      case 'ainame':
        return <td className="px-3 py-2 text-center whitespace-nowrap text-fg-secondary">{creature.ainame}</td>
      case 'scriptname':
        return <td className="px-3 py-2 text-center font-mono text-label whitespace-nowrap text-fg-secondary">{creature.scriptname}</td>
      default:
        return <td className="px-3 py-2 text-center whitespace-nowrap text-fg-secondary tabular-nums">{String(creature[columnKey] ?? '')}</td>
    }
  }

  const [visibleTableColumns, setVisibleTableColumns] = useState<Array<CreatureTableColumn>>(readVisibleCreatureColumns)

  const addTableColumn = (column: CreatureTableColumn) => {
    setVisibleTableColumns((prev) => {
      if (prev.some((c) => c.key === column.key)) return prev
      const next = [...prev, column]
      persistCreatureTableColumns(next)
      return next
    })
  }

  const hideTableColumn = (key: keyof Creature) => {
    setVisibleTableColumns((prev) => {
      const next = prev.filter((col) => col.key !== key)
      persistCreatureTableColumns(next)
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
      persistCreatureTableColumns(next)
      return next
    })
  }

  const renderCreatureTableRow = (creature: Creature) => {
    const isSelected = creature.entry === selectedEntry
    return (
      <tr
        key={creature.entry}
        onClick={() => selectCreatureFromTable(creature.entry)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault()
            selectCreatureFromTable(creature.entry)
          }
        }}
        tabIndex={0}
        className={cn(
          'cursor-pointer border-b border-[color-mix(in_srgb,var(--input-border-color)_55%,transparent)] transition-colors last:border-0',
          isSelected ? 'bg-[color-mix(in_srgb,var(--color-text-secondary)_14%,transparent)]' : 'hover:bg-(--input-background)'
        )}
      >
        {visibleTableColumns.map((col) => (
          <React.Fragment key={col.key}>{renderCreatureTableCell(col.key, creature)}</React.Fragment>
        ))}
        <td className="px-3 py-2 text-center" onClick={(event) => event.stopPropagation()}>
          <RowActionsMenu
            table="creature_template"
            whereColumn="entry"
            id={creature.entry}
            onEdit={() => selectCreatureFromTable(creature.entry)}
            onDuplicate={() => duplicateRow(creature)}
            onResetForm={resetForm}
            onDeleted={() => removeRow(creature.entry)}
          />
        </td>
      </tr>
    )
  }

  const tableView = (
    <div className="flex h-full min-h-0 flex-1 flex-col">
      <EntityResultsTable
        tableAriaLabel={t('templateSearch.entities.creatures.tableLabel')}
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
        items={items}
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
        initialTitle={t('templateSearch.entities.creatures.emptyTitle')}
        initialDescription={t('templateSearch.states.searchToSeeResults')}
        noResultsText={t('templateSearch.entities.creatures.noResults')}
        renderRow={renderCreatureTableRow}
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
            entityType="creature"
            mainSection={{
              tabId: 'creature_template',
              table: 'creature_template',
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
      tabs={openCreatureTabs.map((tab) => {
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

  const creatureHeader = (
    <div className="flex shrink-0 items-center justify-between gap-4 border-b border-line bg-surface px-4 py-3">
      <div className="flex min-w-0 items-center gap-4">
        <img
          src={fallbackItemIcon}
          alt={t('common.portraits.creature')}
          className="size-16 shrink-0 object-cover"
        />
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg leading-6 font-semibold wrap-break-word text-(--color-workbench-foreground)" title={form.name || snapshot.name}>
              {form.name || snapshot.name || '—'}
            </h2>
          </div>
          <MetaList className="mt-1">
            <MetaItem label={t('templateSearch.fields.entry')} value={snapshot.entry || form.entry || '–'} valueClassName="font-mono tabular-nums" />
            <MetaDivider />
            <MetaItem
              label={t('creatureEditor.meta.subname')}
              value={(
                <span className="inline-block max-w-72 truncate align-bottom">
                  {snapshot.subname || '—'}
                </span>
              )}
            />
            <MetaDivider />
            <MetaItem
              label={t('creatureEditor.meta.level')}
              value={snapshot.minlevel === snapshot.maxlevel
                ? snapshot.minlevel || '—'
                : `${snapshot.minlevel}–${snapshot.maxlevel}`}
              valueClassName="tabular-nums"
            />
            <MetaDivider />
            <MetaItem label={t('creatureEditor.meta.aiName')} value={snapshot.ainame || '—'} valueClassName="font-mono" />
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
          <span>{t('templateSearch.entities.creatures.tableLabel')}</span>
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
        <section aria-label={t('templateSearch.entities.creatures.tableLabel')} className="shrink-0 border-b border-line bg-surface px-3 py-2">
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
                placeholder={t('templateSearch.fields.entryPlaceholder', { example: '1234' })}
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
                placeholder={t('templateSearch.entities.creatures.namePlaceholder')}
                className="h-8"
              />
            </div>
            <div className="flex min-w-45 flex-[1.2] flex-col gap-1.5">
              <label htmlFor="search-subname" className="text-body font-medium text-text-muted">{t('templateSearch.fields.subname')}</label>
              <TextField
                id="search-subname"
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    void runSearch(1)
                  }
                }}
                value={searchSubname}
                onChange={(e) => setSearchSubname(e.target.value)}
                placeholder={t('templateSearch.fields.subnamePlaceholder')}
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
                placeholder={t('templateSearch.fields.scriptNamePlaceholder', { example: 'npc_innkeeper' })}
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
            description={t('templateSearch.entities.creatures.drawerDescription')}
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
                          {creatureHeader}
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
                          <Tabs.Root value={effectiveTab} onValueChange={(v) => setActiveTab(v as typeof activeTab)} className="flex min-h-0 min-w-0 flex-col">

                            <Tabs.List variant="line" className="border-b border-(--input-border-color) bg-card px-3">
                              {visibleTabs.map((tab) => (
                                <Tabs.Item key={tab} value={tab} className="h-12 shrink-0 px-4 text-body data-[state=active]:text-accent">
                                  <span className="inline-flex items-center gap-1.5">
                                    <span>{t(`creatureEditor.tabs.${tab}`, { defaultValue: tab })}</span>
                                    {tab === 'Query' && lifecycle.dirtyCount > 0 && (
                                      <span className="flex h-4.5 min-w-4.5 items-center justify-center rounded-full bg-[#FFB020] px-1 text-[10.5px] font-bold text-[#1a1408] tabular-nums">
                                        {lifecycle.dirtyCount}
                                      </span>
                                    )}
                                  </span>
                                </Tabs.Item>
                              ))}
                              <Tabs.Indicator variant="bottom" thickness={3} className="overflow-hidden rounded-t-full" />
                            </Tabs.List>

                            <Tabs.Panel value="Template" className="mt-0">
                              <div className="flex items-start gap-3 p-3">
                                <div className="grid min-w-0 flex-1 grid-flow-dense grid-cols-12 content-start gap-3">
                                  <EntitySection id="creature-section-basic" title={t('creatureEditor.sections.basic')} className="col-span-12 xl:col-span-7">

                                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                                      {num(t('templateSearch.fields.entry'), 'entry')}
                                      {num(t('templateFields.difficultyEntry1'), 'difficulty_entry_1')}
                                      {num(t('templateFields.difficultyEntry2'), 'difficulty_entry_2')}
                                      {num(t('templateFields.difficultyEntry3'), 'difficulty_entry_3')}

                                      <div className="col-span-2 sm:col-span-4">
                                        {txt(t('templateFields.name'), 'name')}
                                      </div>
                                      <div className="col-span-2">
                                        {txt(t('templateSearch.fields.subname'), 'subname')}
                                      </div>
                                      <div className="col-span-2">
                                        {txt(t('templateFields.iconname'), 'iconname')}
                                      </div>

                                      <div className="col-span-2">
                                        {num(t('templateFields.killcredit1'), 'killcredit1')}
                                      </div>
                                      <div className="col-span-2">
                                        {num(t('templateFields.killcredit2'), 'killcredit2')}
                                      </div>

                                      {num(t('templateFields.modelid1'), 'modelid1')}
                                      {num(t('templateFields.modelid2'), 'modelid2')}
                                      {num(t('templateFields.modelid3'), 'modelid3')}
                                      {num(t('templateFields.modelid4'), 'modelid4')}

                                      {num(t('templateFields.minlevel'), 'minlevel')}
                                      {num(t('templateFields.maxlevel'), 'maxlevel')}
                                      {sel(t('templateFields.exp'), 'exp', defs.enumOptions('creatureExpansion'))}
                                      {num(t('templateFields.vehicleid'), 'vehicleid')}

                                      <FormField
                                        label={t('templateFields.mingold')}
                                        helpId="creature_template.mingold"
                                        columnName="mingold"
                                        showColumnNames={showColumnNames}
                                        dirty={(form.mingold ?? '') !== (snapshot.mingold ?? '')}
                                        originalValue={snapshot.mingold ?? null}
                                        onRevert={() => updateField('mingold', snapshot.mingold ?? '')}
                                      >
                                        <MoneyField
                                          value={form.mingold ?? '0'}
                                          onChange={(next) => updateField('mingold', next)}
                                          ariaLabel={t('templateFields.mingold')}
                                        />
                                      </FormField>
                                      <FormField
                                        label={t('templateFields.maxgold')}
                                        helpId="creature_template.maxgold"
                                        columnName="maxgold"
                                        showColumnNames={showColumnNames}
                                        dirty={(form.maxgold ?? '') !== (snapshot.maxgold ?? '')}
                                        originalValue={snapshot.maxgold ?? null}
                                        onRevert={() => updateField('maxgold', snapshot.maxgold ?? '')}
                                      >
                                        <MoneyField
                                          value={form.maxgold ?? '0'}
                                          onChange={(next) => updateField('maxgold', next)}
                                          ariaLabel={t('templateFields.maxgold')}
                                        />
                                      </FormField>
                                      {num(t('templateFields.petspelldataid'), 'petspelldataid')}
                                      {num(t('templateFields.verifiedBuild'), 'verifiedbuild')}
                                    </div>

                                  </EntitySection>
                                  <EntitySection id="creature-section-classification" title={t('creatureEditor.sections.classification')} className="col-span-12 xl:col-span-5">

                                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                                      <div className="col-span-2">
                                        <FormField
                                          label={t('templateFields.faction')}
                                          helpId="creature_template.faction"
                                          columnName="faction"
                                          showColumnNames={showColumnNames}
                                          dirty={(form.faction ?? '') !== (snapshot.faction ?? '')}
                                          originalValue={snapshot.faction ?? null}
                                          onRevert={() => updateField('faction', snapshot.faction ?? '')}
                                        >
                                          <FactionField
                                            value={form.faction ?? '0'}
                                            onChange={(next) => updateField('faction', next)}
                                            mode="template"
                                            ariaLabel={t('templateFields.faction')}
                                          />
                                        </FormField>
                                      </div>
                                      {sel(t('templateFields.type'), 'type', defs.enumOptions('creatureType'))}
                                      {sel(t('templateFields.family'), 'family', defs.enumOptions('creatureFamily'))}

                                      {sel(t('templateFields.rank'), 'rank', defs.enumOptions('creatureRank'))}
                                      {sel(t('templateFields.unitClass'), 'unit_class', defs.enumOptions('creatureUnitClass'))}
                                      {sel(t('templateFields.dmgschool'), 'dmgschool', defs.enumOptions('damageSchool'))}
                                      {num(t('templateFields.regenhealth'), 'regenhealth')}

                                      <div className="col-span-2">
                                        {num(t('templateFields.baseattacktime'), 'baseattacktime')}
                                      </div>
                                      <div className="col-span-2">
                                        {num(t('templateFields.rangeattacktime'), 'rangeattacktime')}
                                      </div>
                                    </div>

                                  </EntitySection>
                                  <EntitySection id="creature-section-loot" title={t('creatureEditor.sections.loot')} className="col-span-12 xl:col-span-4">

                                    <div className={hasField('resistance1') ? 'grid grid-cols-1 gap-2' : 'grid grid-cols-1 gap-2 sm:grid-cols-3'}>
                                      {num(t('templateFields.lootid'), 'lootid')}
                                      {num(t('templateFields.pickpocketloot'), 'pickpocketloot')}
                                      {num(t('templateFields.skinloot'), 'skinloot')}
                                    </div>

                                  </EntitySection>
                                  {hasField('resistance1') && (
                                    <EntitySection id="creature-section-resistance" title={t('creatureEditor.sections.resistance')} className="col-span-12 xl:col-span-4">

                                      <div className="grid grid-cols-2 gap-2">
                                        {num(t('templateFields.resistance1'), 'resistance1')}
                                        {num(t('templateFields.resistance4'), 'resistance4')}
                                        {num(t('templateFields.resistance2'), 'resistance2')}
                                        {num(t('templateFields.resistance5'), 'resistance5')}
                                        {num(t('templateFields.resistance3'), 'resistance3')}
                                        {num(t('templateFields.resistance6'), 'resistance6')}
                                      </div>

                                    </EntitySection>
                                  )}
                                  {hasField('questitem1') && (
                                    <EntitySection id="creature-section-questitems" title={t('creatureEditor.sections.questItems')} className="col-span-12 xl:col-span-4">
                                      <RepeatableGroup
                                        count={visibleQuestItemRows}
                                        max={6}
                                        addLabel={t('creatureEditor.repeatable.questItems.add')}
                                        onAdd={() => setVisibleQuestItemRows((c) => Math.min(6, c + 1))}
                                        onReorder={(fromIndex, toIndex) => {
                                          setForm((prev) => {
                                            const slots = Array.from({ length: visibleQuestItemRows }, (_, i) => prev[`questitem${i + 1}`] ?? '0')
                                            const [moved] = slots.splice(fromIndex, 1)
                                            slots.splice(toIndex, 0, moved)
                                            const next = { ...prev }
                                            slots.forEach((val, i) => {
                                              next[`questitem${i + 1}`] = val
                                            })
                                            return next
                                          })
                                        }}
                                        onRemove={(index) => {
                                          setForm((prev) => {
                                            const next = { ...prev }
                                            for (let i = index; i < visibleQuestItemRows - 1; i += 1) {
                                              next[`questitem${i + 1}`] = prev[`questitem${i + 2}`] ?? '0'
                                            }
                                            next[`questitem${visibleQuestItemRows}`] = '0'
                                            return next
                                          })
                                          setVisibleQuestItemRows((c) => Math.max(1, c - 1))
                                        }}
                                        renderRow={(index) => {
                                          const n = index + 1
                                          const qiKey = `questitem${n}` as const
                                          return (
                                            <div className="rounded-lg border border-(--input-border-color) bg-(--input-background) p-2.5 pr-9">
                                              <FormField
                                                label={qiKey}
                                                helpId={`creature_template.${qiKey}`}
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
                                                  ariaLabel={qiKey}
                                                />
                                              </FormField>
                                            </div>
                                          )
                                        }}
                                      />
                                    </EntitySection>
                                  )}
                                  <EntitySection id="creature-section-flags" title={t('creatureEditor.sections.flags')} className="col-span-12 xl:col-span-12">

                                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                                      {mask(t('templateFields.npcflag'), 'npcflag', defs.bitmaskFlags('creatureNpcFlags'), t('templateFields.npcflag'))}
                                      {mask(t('templateFields.unitFlags'), 'unit_flags', defs.bitmaskFlags('creatureUnitFlags'), t('templateFields.unitFlags'))}
                                      {mask(t('templateFields.unitFlags2'), 'unit_flags2', defs.bitmaskFlags('creatureUnitFlags2'), t('templateFields.unitFlags2'))}
                                      {mask(t('templateFields.typeFlags'), 'type_flags', defs.bitmaskFlags('creatureTypeFlags'), t('templateFields.typeFlags'))}
                                      {mask(t('templateFields.dynamicflags'), 'dynamicflags', defs.bitmaskFlags('creatureDynamicFlags'), t('templateFields.dynamicflags'))}
                                      {mask(t('templateFields.flagsExtra'), 'flags_extra', defs.bitmaskFlags('creatureFlagsExtra'), t('templateFields.flagsExtra'))}
                                      {mask(t('templateFields.mechanicImmuneMask'), 'mechanic_immune_mask', defs.bitmaskFlags('creatureMechanicImmuneMask'), t('templateFields.mechanicImmuneMask'))}
                                      {num(t('templateFields.creatureimmunitiesid'), 'creatureimmunitiesid')}
                                      <div className="col-span-2 flex items-center gap-1.5 pt-2">
                                        <Checkbox.Root
                                          checked={form.racialleader === '1'}
                                          onCheckedChange={(checked) =>
                                            updateField('racialleader', checked === true ? '1' : '0')}
                                        >
                                          <Checkbox.Label>{t('templateFields.racialleader')}</Checkbox.Label>
                                        </Checkbox.Root>
                                        <FieldHelp id="creature_template.racialleader" />
                                      </div>
                                    </div>

                                  </EntitySection>
                                  <EntitySection id="creature-section-modifiers" title={t('creatureEditor.sections.modifiers')} className="col-span-12 xl:col-span-7">

                                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                                      {num(t('templateFields.healthmodifier'), 'healthmodifier')}
                                      {num(t('templateFields.manamodifier'), 'manamodifier')}
                                      {num(t('templateFields.armormodifier'), 'armormodifier')}
                                      {num(t('templateFields.damagemodifier'), 'damagemodifier')}
                                      {num(t('templateFields.experiencemodifier'), 'experiencemodifier')}
                                      {num(t('templateFields.scale'), 'scale')}
                                      {num(t('templateFields.basevariance'), 'basevariance')}
                                      {num(t('templateFields.rangevariance'), 'rangevariance')}
                                      {num(t('templateFields.speedWalk'), 'speed_walk')}
                                      {num(t('templateFields.speedRun'), 'speed_run')}
                                      {num(t('templateFields.speedSwim'), 'speed_swim')}
                                      {num(t('templateFields.speedFlight'), 'speed_flight')}
                                      {num(t('templateFields.detectionRange'), 'detection_range')}
                                    </div>

                                  </EntitySection>
                                  <EntitySection id="creature-section-behaviour" title={t('creatureEditor.sections.behaviour')} className="col-span-12 xl:col-span-5">

                                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                                      <div className="space-y-1">
                                        {txt(t('templateFields.aiName'), 'ainame')}
                                        {selectedEntry !== null && (
                                          <div className="flex items-center justify-end">
                                            <button
                                              type="button"
                                              onClick={() => {
                                                void navigate({
                                                  to: '/smartai',
                                                  search: { sourceType: 0, entry: selectedEntry }
                                                })
                                              }}
                                              className="text-caption font-medium text-accent hover:underline"
                                            >
                                              Abrir /smartai
                                            </button>
                                          </div>
                                        )}
                                      </div>
                                      {txt(t('templateFields.scriptName'), 'scriptname', true)}
                                      <div className="space-y-1">
                                        {num(t('templateFields.gossipMenuId'), 'gossip_menu_id')}
                                        <div className="flex items-center justify-end">
                                          <button
                                            type="button"
                                            onClick={() => {
                                              const menuId = Number(form.gossip_menu_id)
                                              void navigate({
                                                to: '/gossip',
                                                search: menuId > 0 ? { tab: 'menus', menuId } : { tab: 'menus' }
                                              })
                                            }}
                                            className="text-caption font-medium text-accent hover:underline"
                                          >
                                            {Number(form.gossip_menu_id) > 0 ? 'Editar em /gossip' : 'Abrir /gossip'}
                                          </button>
                                        </div>
                                      </div>
                                      {sel(t('templateFields.movementtype'), 'movementtype', defs.enumOptions('creatureMovementType'))}
                                      {num(t('templateFields.movementid'), 'movementid')}
                                      {num(t('templateFields.hoverheight'), 'hoverheight')}
                                      {sel(t('templateFields.inhabitType'), 'inhabit_type', INHABIT_TYPE_OPTIONS)}
                                    </div>

                                  </EntitySection>
                                  {hasField('trainer_type') && (
                                    <EntitySection id="creature-section-trainer" title={t('creatureEditor.sections.trainer')} className="col-span-12 xl:col-span-6">

                                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                                        {sel(t('templateFields.trainerType'), 'trainer_type', TRAINER_TYPE_OPTIONS)}
                                        {num(t('templateFields.trainerRace'), 'trainer_race')}
                                        {num(t('templateFields.trainerClass'), 'trainer_class')}
                                      </div>

                                    </EntitySection>
                                  )}
                                  {hasField('spell1') && (
                                    <EntitySection id="creature-section-spells" title={t('creatureEditor.sections.spells')} className="col-span-12 xl:col-span-6">

                                      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                                        {([1, 2, 3, 4, 5, 6, 7, 8] as const).map((n) => {
                                          const spellKey = `spell${n}` as const
                                          const spellLabel = t(`templateFields.spell${n}`)
                                          return (
                                            <FormField
                                              key={spellKey}
                                              label={spellLabel}
                                              helpId={`creature_template.${spellKey}`}
                                              columnName={spellKey}
                                              showColumnNames={showColumnNames}
                                              dirty={(form[spellKey] ?? '') !== (snapshot[spellKey] ?? '')}
                                              originalValue={snapshot[spellKey] ?? null}
                                              onRevert={() => updateField(spellKey, snapshot[spellKey] ?? '')}
                                            >
                                              <SpellIdField
                                                value={form[spellKey] ?? ''}
                                                onChange={(next) => updateField(spellKey, next)}
                                                ariaLabel={spellLabel}
                                              />
                                            </FormField>
                                          )
                                        })}
                                      </div>

                                    </EntitySection>
                                  )}
                                </div>
                              </div>

                            </Tabs.Panel>

                            <Tabs.Panel value="Addon" keepMounted className="mt-0">
                              <TemplateAddonTab
                                key={`creature-addon-${selectedEntry ?? 'none'}-${lifecycle.discardNonce}`}
                                creatureEntry={selectedEntry}
                                onOpenWaypointPath={(pathId) => {
                                  void navigate({ to: '/waypoints', search: { kind: 'spawn', pathId } })
                                }}
                              />
                            </Tabs.Panel>
                            {(getEngineSpec(engine)?.features?.creatureModelMode ?? 'table') === 'table' && (
                              <Tabs.Panel value="Model" keepMounted className="mt-0">
                                <CreatureModelTab key={`creature-model-${selectedEntry ?? 'none'}-${lifecycle.discardNonce}`} creatureEntry={selectedEntry} />
                              </Tabs.Panel>
                            )}
                            <Tabs.Panel value="Model Info" keepMounted className="mt-0">
                              <ModelInfoTab key={`creature-model-info-${selectedEntry ?? 'none'}-${lifecycle.discardNonce}`} creatureEntry={selectedEntry} />
                            </Tabs.Panel>
                            {(getEngineSpec(engine)?.features?.creatureMovementTable ?? true) && (
                              <Tabs.Panel value="Movement" keepMounted className="mt-0">
                                <MovementTab key={`creature-movement-${selectedEntry ?? 'none'}-${lifecycle.discardNonce}`} creatureEntry={selectedEntry} />
                              </Tabs.Panel>
                            )}
                            <Tabs.Panel value="Reputation" keepMounted className="mt-0">
                              <ReputationTab key={`creature-reputation-${selectedEntry ?? 'none'}-${lifecycle.discardNonce}`} creatureEntry={selectedEntry} />
                            </Tabs.Panel>
                            <Tabs.Panel value="Equip" keepMounted className="mt-0">
                              <EquipTab key={`creature-equip-${selectedEntry ?? 'none'}-${lifecycle.discardNonce}`} creatureEntry={selectedEntry} />
                            </Tabs.Panel>
                            <Tabs.Panel value="Vendor" keepMounted className="mt-0">
                              <VendorTab
                                key={`creature-vendor-${selectedEntry ?? 'none'}-${lifecycle.discardNonce}`}
                                creatureEntry={selectedEntry}
                                onOpenConditions={(scope) => {
                                  void navigate({ to: '/conditions', search: scope })
                                }}
                              />
                            </Tabs.Panel>
                            <Tabs.Panel value="Trainer" keepMounted className="mt-0">
                              <TrainerTab key={`creature-trainer-${selectedEntry ?? 'none'}-${lifecycle.discardNonce}`} creatureEntry={selectedEntry} engine={engine} />
                            </Tabs.Panel>
                            <Tabs.Panel value="Loot" keepMounted className="mt-0">
                              <LootGroupTab
                                creatureEntry={selectedEntry}
                                lootId={Number(form.lootid) || 0}
                                pickpocketLootId={Number(form.pickpocketloot) || 0}
                                skinLootId={Number(form.skinloot) || 0}
                                discardNonce={lifecycle.discardNonce}
                              />
                            </Tabs.Panel>
                            <Tabs.Panel value="Spawn" keepMounted className="mt-0">
                              <SpawnGroupTab
                                creatureEntry={selectedEntry}
                                engine={engine}
                                discardNonce={lifecycle.discardNonce}
                                onOpenWaypointPath={(pathId) => {
                                  void navigate({ to: '/waypoints', search: { kind: 'spawn', pathId } })
                                }}
                              />
                            </Tabs.Panel>
                            <Tabs.Panel value="Involved in" keepMounted className="mt-0">
                              <InvolvedInTab key={`creature-involved-in-${selectedEntry ?? 'none'}-${engine}-${lifecycle.discardNonce}`} creatureEntry={selectedEntry} engine={engine} />
                            </Tabs.Panel>
                            <Tabs.Panel value="Locales" keepMounted className="mt-0">
                              <LocalesCreatureTab key={`creature-locales-${selectedEntry ?? 'none'}-${lifecycle.discardNonce}`} creatureEntry={selectedEntry} />
                            </Tabs.Panel>
                            <Tabs.Panel value="Text" keepMounted className="mt-0">
                              <TextTab key={`creature-text-${selectedEntry ?? 'none'}-${lifecycle.discardNonce}`} creatureEntry={selectedEntry} />
                            </Tabs.Panel>
                            {visibleTabs.includes('SpellClick / Vehicle') && (
                              <Tabs.Panel value="SpellClick / Vehicle" keepMounted className="mt-0">
                                <SpellClickVehicleTab
                                  key={`creature-spellclick-vehicle-${selectedEntry ?? 'none'}-${engine}-${lifecycle.discardNonce}`}
                                  creatureEntry={selectedEntry}
                                  engine={engine}
                                  npcflag={Number(form.npcflag) || 0}
                                  vehicleId={Number(form.vehicleid) || 0}
                                  onOpenConditions={(scope) => {
                                    void navigate({ to: '/conditions', search: scope })
                                  }}
                                />
                              </Tabs.Panel>
                            )}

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
        entityType="creature"
        hasRecord={hasRecord}
        entityId={form.entry}
        entityTitle={form.name}
        engine={engine}
        currentForm={form}
        onApplyPatch={(patch) => setForm((prev) => ({ ...prev, ...patch }))}
        onSelectRecord={async (id) => {
          await loadCreatureByEntry(id)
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
