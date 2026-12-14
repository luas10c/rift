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
import { buildQuestBatchSql, buildQuestFullSql } from '#/utils/quest-sql'
import { RowActionsMenu } from '#/components/RowActionsMenu'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { toast } from '#/components/Toaster'
import { useActiveConnection, useConnectionStore } from '#/state/connection'
import {
  getEntitySearchState,
  hasActiveEntitySearch,
  setEntitySearchState
} from '#/state/entity-search-state'
import { QuestAttachmentsTab } from '#/components/QuestTabs/QuestAttachmentsTab'
import { QuestDialogueAddonTab } from '#/components/QuestTabs/QuestDialogueAddonTab'
import { LocalesQuestTab } from '#/components/QuestTabs/LocalesQuestTab'
import { QuestObjectivesTab } from '#/components/QuestTabs/QuestObjectivesTab'
import { QuestPoiTab } from '#/components/QuestTabs/QuestPoiTab'
import { QuestSmartAiLinksTab } from '#/components/QuestTabs/QuestSmartAiLinksTab'
import { EditorDraftActions } from '#/components/EditorDraftActions'
import { InlineDraftRecoveryBanner } from '#/components/DraftRecoveryDialog'
import { UnsavedChangesAlert } from '#/components/UnsavedChangesAlert'
import { EntityAiChatDrawer } from '#/components/EntityAi/EntityAiChatDrawer'
import { useEntityEditorLifecycle } from '#/hooks/use-entity-editor-lifecycle'
import {
  DEFAULT_ENGINE,
  buildQuestCountQuery,
  buildQuestFullRowQuery,
  buildQuestSearchQuery,
  getEngineSpec,
  isTemplateFieldVisible,
  normalizeEngine,
  questRowToFormValues,
  useEngineDefinitions,
  type QuestSearchFilters
} from '#/engines'
import { EntityQueryTab } from '#/components/EntityQueryTab'
import { MetaList, MetaItem, MetaDivider } from '#/components/MetaList'
import * as Dialog from '#/components/Dialog'
import { ReactComponent as CloseIcon } from '#/assets/x.svg'
import { ItemEntryField } from '#/components/ItemEntryField'
import { executeSqlWithFeedback } from '#/utils/execute-sql'
import { NumberField } from '#/components/NumberField'
import { FilterChip } from '#/components/FilterChip'
import { TextField } from '#/components/TextField'
import { Button } from '#/components/Button'
import { Spinner } from '#/components/Spinner'
import { TableFiltersDrawer } from '#/components/TableFiltersDrawer'
import * as Checkbox from '#/components/Checkbox'
import type { BitmaskFlag } from '#/components/BitmaskField'
import { MoneyDisplay } from '#/components/MoneyDisplay'
import { Tabs } from '#/components/Tabs'
import { createEntityFieldHelpers, EntitySection } from '#/components/EntityEditor/EntityFormFields'
import { FormField } from '#/components/FormField'
import { IdField } from '#/components/IdField'
import { SpellIdField } from '#/components/SpellIdField'
import { isAiChatAvailable } from '#/bridge/ai'
import { useAppConfig } from '#/bridge/config'
import { EntityFormSkeleton } from '#/components/EntityEditor/EntityFormSkeletonSimple'
import { EntityWorkspaceShell } from '#/components/EntityEditor/EntityWorkspaceShell'
import { EditorActionBar } from '#/components/EntityEditor/EditorActionBar'
import { OpenDocumentTabs } from '#/components/EntityEditor/OpenDocumentTabs'
import { EntityResultsTable } from '#/components/EntityEditor/EntityResultsTable'
import { FactionField } from '#/components/FactionField'
import { MoneyField } from '#/components/MoneyField'
import { RepeatableGroup } from '#/components/RepeatableGroup'
import { useHotkeys } from '@tanstack/react-hotkeys'
import { formatShortcut, isMacosPlatform } from '#/utils/format-shortcut'

const QUEST_TYPE_COLORS: Record<string, string> = {
  '0': '#1EFF00', // Normal
  '1': '#0070DD', // Group
  '2': '#FF8000', // Elite
  '3': '#0070DD', // Dungeon
  '4': '#A335EE', // Raid
  '5': '#FF8000'
}

function questTypeColorFromValue(value: string): string {
  return QUEST_TYPE_COLORS[value] ?? QUEST_TYPE_COLORS['0']
}

function questTypeLabelFromValue(value: string): string {
  return QUEST_TYPE_OPTIONS.find((o) => o.value === value)?.label.split(' — ')[1] ?? 'Unknown'
}

const QUEST_TYPE_OPTIONS = [
  { value: '0', label: '0 — Normal' },
  { value: '1', label: '1 — Group' },
  { value: '2', label: '2 — Elite' },
  { value: '3', label: '3 — Dungeon' },
  { value: '4', label: '4 — Raid' },
  { value: '5', label: '5 — Legendary' }
]

interface QuestRow {
  id: number
  logtitle: string
  questlevel: number
  minlevel: number
  questtype: number
  sortid: number
  rewardmoney: number
  nextquestid: number
}

const EMPTY_FORM: Record<string, string> = (() => {
  const v: Record<string, string> = {}
  const keys = [
    'id',
    'logtitle',
    'questtype',
    'questlevel',
    'minlevel',
    'questsortid',
    'suggestedgroupnum',
    'startitem',
    'zoneorsort',
    'flags',
    'specialflags',
    'allowableraces',
    'timeallowed',
    'requiredplayerkills',
    'prevquestid',
    'nextquestid',
    'exclusivegroup',
    'questcompletionlog',
    'questdescription',
    'areadescription',
    'logdescription',
    'objectivetext1',
    'objectivetext2',
    'objectivetext3',
    'objectivetext4',
    'requireditemid1',
    'requireditemid2',
    'requireditemid3',
    'requireditemid4',
    'requireditemid5',
    'requireditemid6',
    'requireditemcount1',
    'requireditemcount2',
    'requireditemcount3',
    'requireditemcount4',
    'requireditemcount5',
    'requireditemcount6',
    'requirednpcorgo1',
    'requirednpcorgo2',
    'requirednpcorgo3',
    'requirednpcorgo4',
    'requirednpcorgocount1',
    'requirednpcorgocount2',
    'requirednpcorgocount3',
    'requirednpcorgocount4',
    'requiredfactionid1',
    'requiredfactionid2',
    'requiredfactionvalue1',
    'requiredfactionvalue2',
    'itemdrop1',
    'itemdrop2',
    'itemdrop3',
    'itemdrop4',
    'itemdropquantity1',
    'itemdropquantity2',
    'itemdropquantity3',
    'itemdropquantity4',
    'rewardtitle',
    'rewardtalents',
    'rewardarenapoints',
    'rewardnextquest',
    'rewardxpdifficulty',
    'rewardmoney',
    'rewardmoneydifficulty',
    'rewardspell',
    'rewardhonor',
    'rewardkillhonor',
    'rewarditem1',
    'rewarditem2',
    'rewarditem3',
    'rewarditem4',
    'rewardamount1',
    'rewardamount2',
    'rewardamount3',
    'rewardamount4',
    'rewardchoiceitemid1',
    'rewardchoiceitemid2',
    'rewardchoiceitemid3',
    'rewardchoiceitemid4',
    'rewardchoiceitemid5',
    'rewardchoiceitemid6',
    'rewardchoiceitemquantity1',
    'rewardchoiceitemquantity2',
    'rewardchoiceitemquantity3',
    'rewardchoiceitemquantity4',
    'rewardchoiceitemquantity5',
    'rewardchoiceitemquantity6',
    'rewardfactionid1',
    'rewardfactionid2',
    'rewardfactionid3',
    'rewardfactionid4',
    'rewardfactionid5',
    'rewardfactionvalue1',
    'rewardfactionvalue2',
    'rewardfactionvalue3',
    'rewardfactionvalue4',
    'rewardfactionvalue5',
    'rewardfactionoverride1',
    'rewardfactionoverride2',
    'rewardfactionoverride3',
    'rewardfactionoverride4',
    'rewardfactionoverride5',
    'verifiedbuild'
  ]
  for (const key of keys) v[key] = '0'
  v.flags = '0'
  v.logtitle = ''
  v.questdescription = ''
  v.areadescription = ''
  v.logdescription = ''
  v.questcompletionlog = ''
  v.objectivetext1 = ''
  v.objectivetext2 = ''
  v.objectivetext3 = ''
  v.objectivetext4 = ''
  v.verifiedbuild = '0'
  return v
})()

type QuestTableColumn = {
  key: keyof QuestRow
  label: string
  sortable?: boolean
  optional?: boolean
  defaultVisible?: boolean
}

const COLUMNS: Array<QuestTableColumn> = [
  { key: 'id', label: 'Entry', sortable: true },
  { key: 'logtitle', label: 'Title', sortable: true },
  { key: 'questlevel', label: 'Level', sortable: true, optional: true, defaultVisible: true },
  { key: 'minlevel', label: 'MinLevel', sortable: true, optional: true, defaultVisible: true },
  { key: 'questtype', label: 'Type', sortable: true, optional: true, defaultVisible: true },
  { key: 'sortid', label: 'QuestSortID', sortable: true, optional: true, defaultVisible: true },
  { key: 'rewardmoney', label: 'RewardMoney', sortable: true, optional: true, defaultVisible: true },
  { key: 'nextquestid', label: 'NextQuestID', sortable: true, optional: true, defaultVisible: true }
]

const QUEST_TABLE_COLUMNS_STORAGE_KEY = 'rift:quests:table-columns'

function readVisibleQuestColumns(): Array<QuestTableColumn> {
  try {
    const raw = window.localStorage.getItem(QUEST_TABLE_COLUMNS_STORAGE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as { hidden?: string[], order?: string[] }
      const hidden = new Set<string>(parsed.hidden ?? [])
      const byKey = new Map<string, QuestTableColumn>(COLUMNS.map((col) => [col.key, col]))
      const ordered: Array<QuestTableColumn> = []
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
      if (ordered.some((col) => col.key === 'id') && ordered.some((col) => col.key === 'logtitle')) {
        return ordered
      }
    }
  } catch {
    /* storage unavailable */
  }
  return COLUMNS.filter((col) => !col.optional || col.defaultVisible)
}

function persistQuestTableColumns(columns: Array<QuestTableColumn>) {
  try {
    const visibleKeys = new Set<string>(columns.map((col) => col.key))
    const hidden = COLUMNS.filter((col) => col.optional && !visibleKeys.has(col.key)).map((col) => col.key)
    const order = columns.map((col) => col.key)
    window.localStorage.setItem(QUEST_TABLE_COLUMNS_STORAGE_KEY, JSON.stringify({ hidden, order }))
  } catch {
    /* storage unavailable */
  }
}

const QUEST_TABS = ['Template', 'Objectives', 'Dialogue & Addon', 'Locales Quest', 'Starters & Enders', 'POI', 'SmartAI', 'Query'] as const
type QuestTab = typeof QUEST_TABS[number]

function isQuestTab(value: string | undefined): value is QuestTab {
  return QUEST_TABS.includes(value as QuestTab)
}

type OpenQuestTab = {
  id: string
  entry: number | null
  title: string
}

const OPEN_QUEST_TABS_STORAGE_KEY = 'rift:quest-open-tabs'

function readOpenQuestTabs(): OpenQuestTab[] {
  try {
    const raw = window.localStorage.getItem(OPEN_QUEST_TABS_STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw) as OpenQuestTab[]
    if (!Array.isArray(parsed)) return []
    return parsed.filter((tab) => tab && typeof tab.id === 'string' && typeof tab.title === 'string')
  } catch {
    return []
  }
}

const QUEST_COLUMN_NAMES: Record<string, string> = {
  id: 'ID',
  logtitle: 'LogTitle',
  questlevel: 'QuestLevel',
  minlevel: 'MinLevel',
  questtype: 'QuestType',
  questsortid: 'QuestSortID',
  zoneorsort: 'ZoneOrSort',
  suggestedgroupnum: 'SuggestedGroupNum',
  startitem: 'StartItem',
  timeallowed: 'TimeAllowed',
  requiredplayerkills: 'RequiredPlayerKills',
  prevquestid: 'PrevQuestId',
  nextquestid: 'NextQuestId',
  exclusivegroup: 'ExclusiveGroup',
  rewardmoney: 'RewardMoney',
  rewardxpdifficulty: 'RewardXPDifficulty',
  rewardnextquest: 'RewardNextQuest',
  rewardspell: 'RewardSpell',
  rewardhonor: 'RewardHonor',
  rewardkillhonor: 'RewardKillHonor',
  rewardtitle: 'RewardTitle',
  rewardtalents: 'RewardTalents',
  rewardarenapoints: 'RewardArenaPoints'
}

function countActivePairedSlots(
  values: Record<string, string>,
  itemPrefix: string,
  qtyPrefix: string,
  max: number
): number {
  let highest = 0
  for (let n = 1; n <= max; n += 1) {
    const itemVal = (values[`${itemPrefix}${n}`] ?? '0').trim()
    const qtyVal = (values[`${qtyPrefix}${n}`] ?? '0').trim()
    if ((itemVal !== '' && itemVal !== '0') || (qtyVal !== '' && qtyVal !== '0')) {
      highest = n
    }
  }
  return Math.max(1, highest)
}

function countActiveRewardFactions(values: Record<string, string>): number {
  let highest = 0
  for (let n = 1; n <= 5; n += 1) {
    const idVal = (values[`rewardfactionid${n}`] ?? '0').trim()
    const valVal = (values[`rewardfactionvalue${n}`] ?? '0').trim()
    const ovVal = (values[`rewardfactionoverride${n}`] ?? '0').trim()
    if ((idVal !== '' && idVal !== '0') || (valVal !== '' && valVal !== '0') || (ovVal !== '' && ovVal !== '0')) {
      highest = n
    }
  }
  return Math.max(1, highest)
}

export function QuestTemplateScreen() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const routeSearch = useSearch({ strict: false }) as { entry?: number }
  const activeConnection = useActiveConnection()
  const { isServerUnavailable } = useConnectionStore()
  const engine = normalizeEngine(activeConnection.engine ?? DEFAULT_ENGINE)
  const defs = useEngineDefinitions(engine)
  const engineSpec = getEngineSpec(engine)
  const usesZoneOrSort = engineSpec?.tables.quest_template.listing.sortId === 'ZoneOrSort'
  const hasChainColumns = engineSpec?.hasPreQuest ?? false
  const hasObjectivesTable = engineSpec?.features?.questObjectivesTable ?? false
  const visibleQuestTabs = QUEST_TABS.filter((tab) => tab !== 'Query' && (tab !== 'Objectives' || hasObjectivesTable))
  const hasConnection = activeConnection.connected
  const sortIdLabel = usesZoneOrSort ? 'ZoneOrSort' : 'QuestSortID'

  const preservedSearch = getEntitySearchState('quest')
  const preservedString = (section: 'query' | 'filters', key: string, fallback = '') => {
    const value = preservedSearch?.[section][key]
    return typeof value === 'string' ? value : fallback
  }
  const preservedBoolean = (section: 'query' | 'filters', key: string) =>
    preservedSearch?.[section][key] === true

  const [searchEntry, setSearchEntry] = useState(() => preservedString('query', 'entry'))
  const [searchTitle, setSearchTitle] = useState(() => preservedString('query', 'title'))
  const [searchSort, setSearchSort] = useState(() => preservedString('query', 'sort'))
  const [selectedId, setSelectedId] = useState<number | null>(() => preservedSearch?.selectedEntry ?? null)
  const [activeTab, setActiveTab] = useState<QuestTab>(
    () => (preservedSearch?.activeTab as QuestTab | undefined) ?? 'Template'
  )
  const [rowsPerPage, setRowsPerPage] = useState('10')
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [typeFilter, setTypeFilter] = useState(() => preservedString('filters', 'type', 'All'))
  const [minLevel, setMinLevel] = useState(() => preservedString('filters', 'minLevel'))
  const [maxLevel, setMaxLevel] = useState(() => preservedString('filters', 'maxLevel'))
  const [hasNextQuest, setHasNextQuest] = useState(() => preservedBoolean('filters', 'hasNextQuest'))
  const [hasPreQuest, setHasPreQuest] = useState(() => preservedBoolean('filters', 'hasPreQuest'))
  const [minRewardMoney, setMinRewardMoney] = useState(() => preservedString('filters', 'minRewardMoney'))
  const [sortKey, setSortKey] = useState<keyof QuestRow>('id')
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc')
  const [items, setItems] = useState<QuestRow[]>([])
  const [totalCount, setTotalCount] = useState(0)
  const [page, setPage] = useState(1)
  const [searching, setSearching] = useState(false)
  const [selecting, setSelecting] = useState(false)
  const [searchError, setSearchError] = useState<string | null>(null)
  const [hasSearched, setHasSearched] = useState(false)

  useEffect(() => {
    setEntitySearchState('quest', {
      query: {
        entry: searchEntry,
        title: searchTitle,
        sort: searchSort
      },
      filters: {
        type: typeFilter,
        minLevel,
        maxLevel,
        hasNextQuest,
        hasPreQuest,
        minRewardMoney
      },
      searched: hasSearched,
      selectedEntry: selectedId,
      activeTab
    })
  }, [
    searchEntry,
    searchTitle,
    searchSort,
    typeFilter,
    minLevel,
    maxLevel,
    hasNextQuest,
    hasPreQuest,
    minRewardMoney,
    hasSearched,
    selectedId,
    activeTab
  ])

  const [form, setForm] = useState<Record<string, string>>({ ...EMPTY_FORM })
  const [snapshot, setSnapshot] = useState<Record<string, string>>(() => ({ ...EMPTY_FORM }))
  const [visibleRequiredNpcOrGoRows, setVisibleRequiredNpcOrGoRows] = useState(1)
  const [visibleRequiredItemRows, setVisibleRequiredItemRows] = useState(1)
  const [visibleItemDropRows, setVisibleItemDropRows] = useState(1)
  const [visibleRewardItemRows, setVisibleRewardItemRows] = useState(1)
  const [visibleRewardChoiceItemRows, setVisibleRewardChoiceItemRows] = useState(1)
  const [visibleRewardFactionRows, setVisibleRewardFactionRows] = useState(1)

  const [openQuestTabs, setOpenQuestTabs] = useState<OpenQuestTab[]>(readOpenQuestTabs)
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
      window.localStorage.setItem(OPEN_QUEST_TABS_STORAGE_KEY, JSON.stringify(openQuestTabs))
    } catch {
      /* storage unavailable */
    }
  }, [openQuestTabs])

  const upsertOpenQuestTab = (tab: OpenQuestTab) => {
    setOpenQuestTabs((prev) => {
      const existing = prev.find((t) => t.id === tab.id)
      if (!existing) return [...prev, tab]
      return prev.map((t) => (t.id === tab.id ? { ...t, ...tab } : t))
    })
  }

  const updateField = (key: string, value: string) => {
    setForm((prev) => ({ ...prev, [key]: value }))
  }

  const partialFromRow = (item: QuestRow | undefined, clearId = false): Record<string, string> => ({
    id: clearId ? '' : String(item?.id ?? ''),
    logtitle: item?.logtitle ?? '',
    questtype: item ? String(item.questtype) : '',
    questlevel: item ? String(item.questlevel) : '',
    minlevel: item ? String(item.minlevel) : '',
    questsortid: item ? String(item.sortid) : '',
    rewardmoney: item ? String(item.rewardmoney) : '',
    nextquestid: item ? String(item.nextquestid) : ''
  })

  const applyRowToForm = (item: QuestRow | undefined, clearId = false) => {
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

  const loadQuestById = async (questId: number, preview?: QuestRow) => {
    const requestId = ++loadRequestIdRef.current
    setSelectedId(questId)
    upsertOpenQuestTab({ id: String(questId), entry: questId, title: preview?.logtitle?.trim() || String(questId) })
    if (preview) {
      applyRowToForm(preview, false)
    } else {
      const seed = { ...EMPTY_FORM, id: String(questId) }
      setForm(seed)
      setSnapshot(seed)
    }
    setSelecting(true)

    try {
      const idCol = getEngineSpec(engine)?.tables.quest_template.listing?.id ?? 'ID'
      const result = await executeQuery({
        query: buildQuestFullRowQuery(questId, engine).sql,
        values: [questId],
        limit: 1,
        orderBy: idCol,
        source: 'quests'
      })
      if (requestId !== loadRequestIdRef.current || result.rows.length !== 1) return
      setLoadedTableColumns(new Set(result.columns.map((c) => c.toLowerCase())))
      const fullRow = questRowToFormValues(engine, result.columns, result.rows[0])
      const next = { ...EMPTY_FORM, ...fullRow, id: String(questId) }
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

  const hasRecord = (selectedId !== null
    || Object.entries(EMPTY_FORM).some(
      ([key, value]) => snapshot[key] !== value || form[key] !== value
    ))

  const syncVisibleItemSlots = (values: Record<string, string>) => {
    setVisibleRequiredNpcOrGoRows(countActivePairedSlots(values, 'requirednpcorgo', 'requirednpcorgocount', 4))
    setVisibleRequiredItemRows(countActivePairedSlots(values, 'requireditemid', 'requireditemcount', 6))
    setVisibleItemDropRows(countActivePairedSlots(values, 'itemdrop', 'itemdropquantity', 4))
    setVisibleRewardItemRows(countActivePairedSlots(values, 'rewarditem', 'rewardamount', 4))
    setVisibleRewardChoiceItemRows(countActivePairedSlots(values, 'rewardchoiceitemid', 'rewardchoiceitemquantity', 6))
    setVisibleRewardFactionRows(countActiveRewardFactions(values))
  }

  useEffect(() => {
    if (selecting) return
    // eslint-disable-next-line @eslint-react/set-state-in-effect -- visible repeatable rows re-derive from each loaded/saved snapshot
    setVisibleRequiredNpcOrGoRows(countActivePairedSlots(snapshot, 'requirednpcorgo', 'requirednpcorgocount', 4))
    // eslint-disable-next-line @eslint-react/set-state-in-effect -- visible repeatable rows re-derive from each loaded/saved snapshot
    setVisibleRequiredItemRows(countActivePairedSlots(snapshot, 'requireditemid', 'requireditemcount', 6))
    // eslint-disable-next-line @eslint-react/set-state-in-effect -- visible repeatable rows re-derive from each loaded/saved snapshot
    setVisibleItemDropRows(countActivePairedSlots(snapshot, 'itemdrop', 'itemdropquantity', 4))
    // eslint-disable-next-line @eslint-react/set-state-in-effect -- visible repeatable rows re-derive from each loaded/saved snapshot
    setVisibleRewardItemRows(countActivePairedSlots(snapshot, 'rewarditem', 'rewardamount', 4))
    // eslint-disable-next-line @eslint-react/set-state-in-effect -- visible repeatable rows re-derive from each loaded/saved snapshot
    setVisibleRewardChoiceItemRows(countActivePairedSlots(snapshot, 'rewardchoiceitemid', 'rewardchoiceitemquantity', 6))
    // eslint-disable-next-line @eslint-react/set-state-in-effect -- visible repeatable rows re-derive from each loaded/saved snapshot
    setVisibleRewardFactionRows(countActiveRewardFactions(snapshot))
  }, [snapshot, selecting])

  const reorderPairedSlots = (
    itemPrefix: string,
    qtyPrefix: string,
    visibleCount: number,
    fromIndex: number,
    toIndex: number
  ) => {
    setForm((prev) => {
      const slots = Array.from({ length: visibleCount }, (_, i) => {
        const n = i + 1
        return {
          item: prev[`${itemPrefix}${n}`] ?? '0',
          qty: prev[`${qtyPrefix}${n}`] ?? '0'
        }
      })
      const [moved] = slots.splice(fromIndex, 1)
      slots.splice(toIndex, 0, moved)
      const next = { ...prev }
      slots.forEach((slot, i) => {
        const n = i + 1
        next[`${itemPrefix}${n}`] = slot.item
        next[`${qtyPrefix}${n}`] = slot.qty
      })
      return next
    })
  }

  const removePairedSlot = (
    itemPrefix: string,
    qtyPrefix: string,
    visibleCount: number,
    setVisibleCount: (updater: (c: number) => number) => void,
    index: number
  ) => {
    setForm((prev) => {
      const next = { ...prev }
      for (let i = index; i < visibleCount - 1; i += 1) {
        const dst = i + 1
        const src = i + 2
        next[`${itemPrefix}${dst}`] = prev[`${itemPrefix}${src}`] ?? '0'
        next[`${qtyPrefix}${dst}`] = prev[`${qtyPrefix}${src}`] ?? '0'
      }
      next[`${itemPrefix}${visibleCount}`] = '0'
      next[`${qtyPrefix}${visibleCount}`] = '0'
      return next
    })
    setVisibleCount((c) => Math.max(1, c - 1))
  }

  const handleApplyDraftForm = (nextForm: Record<string, string>, restoredTab?: string) => {
    setForm(nextForm)
    syncVisibleItemSlots(nextForm)
    if (isQuestTab(restoredTab)) {
      setActiveTab(restoredTab)
    }
  }

  const handleRevertToSnapshot = () => {
    setForm({ ...snapshot })
    syncVisibleItemSlots(snapshot)
  }

  const handleClearUnsavedNew = () => {
    setSelectedId(null)
    resetForm()
  }

  const lifecycle = useEntityEditorLifecycle({
    entityType: 'quest',
    connectionName: activeConnection.name ?? 'default',
    engine,
    selectedId,
    hasRecord,
    title: form.logtitle || snapshot.logtitle || '',
    sourceTab: activeTab,
    form,
    snapshot,
    emptyForm: EMPTY_FORM,
    selecting,
    onApplyDraftForm: handleApplyDraftForm,
    onStartNewDraftFromRecord: (stored, restored) => {
      setSelectedId(null)
      setSnapshot({ ...EMPTY_FORM })
      setForm(restored)
      syncVisibleItemSlots(restored)
      if (isQuestTab(stored.sourceTab)) {
        setActiveTab(stored.sourceTab)
      }
    },
    onRevertToSnapshot: handleRevertToSnapshot,
    onClearUnsavedNew: handleClearUnsavedNew,
    onSelectExistingId: async (id) => {
      await loadQuestById(id)
    }
  })

  const duplicateRow = (item: QuestRow) => {
    lifecycle.navBlocker.requestDiscard(async () => {
      await lifecycle.flushBeforeEntitySwitch()
      lifecycle.beginDuplicateSession()
      setSelectedId(null)
      applyRowToForm(item, true)
      upsertOpenQuestTab({ id: 'new', entry: null, title: item.logtitle?.trim() || String(item.id) })
      setSelecting(true)
      try {
        const idCol = getEngineSpec(engine)?.tables.quest_template.listing?.id ?? 'ID'
        const result = await executeQuery({
          query: buildQuestFullRowQuery(item.id, engine).sql,
          values: [item.id],
          limit: 1,
          orderBy: idCol,
          source: 'quests'
        })
        if (result.rows.length > 0) {
          setLoadedTableColumns(new Set(result.columns.map((c) => c.toLowerCase())))
          const fullRow = questRowToFormValues(engine, result.columns, result.rows[0])
          const duplicated = { ...EMPTY_FORM, ...fullRow, id: '' }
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

  const removeRow = (id: number) => {
    setItems((prev) => prev.filter((row) => row.id !== id))
    setOpenQuestTabs((prev) => prev.filter((tab) => tab.id !== String(id)))
    setTotalCount((count) => Math.max(0, count - 1))
    if (selectedId === id) {
      setSelectedId(null)
      resetForm()
    }
  }

  const handleSelectItem = (item: QuestRow) => {
    lifecycle.navBlocker.requestDiscard(async () => {
      await lifecycle.flushBeforeEntitySwitch()
      await loadQuestById(item.id, item)
    })
  }

  const activeOpenTabId = selectedId !== null
    ? String(selectedId)
    : lifecycle.isUnsavedDuplicate
      ? 'new'
      : null

  const handleSelectOpenTab = (tabId: string) => {
    if (tabId === activeOpenTabId) {
      return
    }
    const tab = openQuestTabs.find((t) => t.id === tabId)
    if (!tab || tab.entry === null) return
    const entry = tab.entry
    const row = items.find((c) => c.id === entry)
    lifecycle.navBlocker.requestDiscard(async () => {
      await lifecycle.flushBeforeEntitySwitch()
      await loadQuestById(entry, row)
    })
  }

  const handleCloseOpenTab = (tabId: string) => {
    const remaining = openQuestTabs.filter((t) => t.id !== tabId)
    if (tabId !== activeOpenTabId) {
      setOpenQuestTabs(remaining)
      return
    }
    lifecycle.navBlocker.requestDiscard(async () => {
      await lifecycle.flushBeforeEntitySwitch()
      setOpenQuestTabs(remaining)
      const next = remaining[remaining.length - 1]
      if (!next || next.entry === null) {
        setSelectedId(null)
        resetForm()
        return
      }
      await loadQuestById(next.entry)
    })
  }

  const [loadedTableColumns, setLoadedTableColumns] = useState<ReadonlySet<string> | null>(null)
  const fullSql = (buildQuestFullSql(engine, form, loadedTableColumns))
  const batchSql = (buildQuestBatchSql(engine, snapshot, form))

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
      const savedId = Number(form.id)
      if (Number.isFinite(savedId) && savedId > 0) {
        setSelectedId(savedId)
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
          const input = document.getElementById('search-title') as HTMLInputElement | null
          input?.focus()
          input?.select()
        })
      }
    }
  ])

  const orderByFromSortKey = (key: keyof QuestRow): QuestSearchFilters['orderBy'] => {
    switch (key) {
      case 'logtitle':
        return 'logtitle'
      case 'questlevel':
        return 'questlevel'
      case 'minlevel':
        return 'minlevel'
      case 'questtype':
        return 'questtype'
      case 'sortid':
        return 'sortid'
      case 'rewardmoney':
        return 'rewardmoney'
      case 'nextquestid':
        return 'nextquestid'
      default:
        return 'id'
    }
  }

  const mapResultRows = (columns: Array<string>, rows: Array<Array<string | null>>): QuestRow[] =>
    rows.map((row) => {
      const record: Record<string, string> = {}
      for (let index = 0; index < columns.length; index += 1) {
        record[columns[index].toLowerCase()] = row[index] ?? ''
      }
      return {
        id: Number(record.id ?? 0),
        logtitle: record.logtitle ?? '',
        questlevel: Number(record.questlevel ?? 0),
        minlevel: Number(record.minlevel ?? 0),
        questtype: Number(record.questtype ?? 0),
        sortid: Number(record.sortid ?? 0),
        rewardmoney: Number(record.rewardmoney ?? 0),
        nextquestid: Number(record.nextquestid ?? 0)
      }
    })

  const buildSearchFilters = (
    sortOverride?: { orderBy: QuestSearchFilters['orderBy'], direction: 'asc' | 'desc' }
  ): QuestSearchFilters => {
    const asNumber = (value: string): number | undefined => {
      const trimmed = value.trim()
      if (trimmed === '') return undefined
      const parsed = Number(trimmed)
      return Number.isNaN(parsed) ? undefined : parsed
    }
    return {
      entry: searchEntry.trim() || undefined,
      title: searchTitle.trim() || undefined,
      sort: searchSort.trim() || undefined,
      type: typeFilter !== 'All' ? typeFilter : undefined,
      minLevel: asNumber(minLevel),
      maxLevel: asNumber(maxLevel),
      minRewardMoney: asNumber(minRewardMoney),
      hasNextQuest: hasNextQuest || undefined,
      hasPreQuest: hasChainColumns && hasPreQuest ? true : undefined,
      orderBy: sortOverride?.orderBy ?? orderByFromSortKey(sortKey),
      direction: sortOverride?.direction ?? sortDir
    }
  }

  const runSearch = async (
    nextPage = 1,
    sortOverride?: { orderBy: QuestSearchFilters['orderBy'], direction: 'asc' | 'desc' },
    pageSizeOverride?: string,
    filtersOverride?: Partial<QuestSearchFilters>
  ) => {
    if (!hasConnection) {
      toast.error(t('templateSearch.states.noConnectionTitle'), {
        description: t('templateSearch.entities.quests.noConnectionDescription')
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
      const pageFilters: QuestSearchFilters = { ...baseFilters, limit, offset }
      const rowsQuery = buildQuestSearchQuery(engine, pageFilters)
      const countQuery = buildQuestCountQuery(engine, baseFilters)

      const [total, result] = await Promise.all([
        executeCountQuery(countQuery.sql, countQuery.values, { source: 'search' }),
        executeQuery({
          query: rowsQuery.sql,
          values: rowsQuery.values,
          limit,
          orderBy: 'id',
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

  const openQuestFromRoute = useEffectEvent(async (entry: number) => {
    const runOpen = async () => {
      await lifecycle.flushBeforeEntitySwitch()
      const entryText = String(entry)
      setSearchEntry(entryText)
      setSearchTitle('')
      setSearchSort('')
      await runSearch(1, { orderBy: 'id', direction: 'asc' }, undefined, { entry: entryText })
      await loadQuestById(entry)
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
    void openQuestFromRoute(routeEntry)
    void navigate({ to: '/quests', search: {}, replace: true })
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
    void loadQuestById(entry)
  })
  const restoredSelectionRanRef = useRef(false)
  const selectedEntryRef = useRef(selectedId)
  selectedEntryRef.current = selectedId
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
  if (minLevel.trim() !== '') activeFilters += 1
  if (maxLevel.trim() !== '') activeFilters += 1
  if (hasNextQuest) activeFilters += 1
  if (hasChainColumns && hasPreQuest) activeFilters += 1
  if (minRewardMoney.trim() !== '') activeFilters += 1

  const clearFilters = () => {
    setTypeFilter('All')
    setMinLevel('')
    setMaxLevel('')
    setHasNextQuest(false)
    setHasPreQuest(false)
    setMinRewardMoney('')
  }

  // Re-run the search automatically when a filter changes (debounced),
  // mirroring Items behavior.
  const filtersKey = JSON.stringify([typeFilter, minLevel, maxLevel, hasNextQuest, hasPreQuest, minRewardMoney])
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

  const toggleSort = (key: keyof QuestRow) => {
    const nextKey = key
    const nextDir = sortKey === key ? (sortDir === 'asc' ? 'desc' : 'asc') : 'asc'
    setSortKey(nextKey)
    setSortDir(nextDir)
    if (hasSearched) {
      void runSearch(1, { orderBy: orderByFromSortKey(nextKey), direction: nextDir })
    }
  }

  const dynamicColumns = (COLUMNS.map((col) => (col.key === 'sortid' ? { ...col, label: sortIdLabel } : col)))

  const safeRows = items
  const hasField = (key: string) => isTemplateFieldVisible(engine, 'quest_template', key)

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
      prevquestid: noneHint,
      nextquestid: noneHint,
      exclusivegroup: noneHint,
      rewardnextquest: noneHint,
      rewardspell: noneHint,
      startitem: noneHint
    },
    clearLabel: t('bitmask.clear'),
    isFieldVisible: hasField,
    columnNameForKey: (key) => QUEST_COLUMN_NAMES[key] ?? key
  })

  const QUEST_ID_KEYS = new Set([
    'id',
    'zoneorsort',
    'questsortid',
    'prevquestid',
    'nextquestid',
    'exclusivegroup',
    'rewardnextquest',
    'requiredfactionid1',
    'requiredfactionid2',
    'rewardfactionid1',
    'rewardfactionid2',
    'rewardfactionid3',
    'rewardfactionid4',
    'rewardfactionid5'
  ])

  const isQuestIdKey = (key: string) =>
    QUEST_ID_KEYS.has(key) || /^requirednpcorgo\d+$/.test(key)

  const idField = (key: string, label: string) => {
    if (!hasField(key)) return null
    const dirty = (form[key] ?? '') !== (snapshot[key] ?? '')
    const isDefaultValue = (form[key] ?? '') === (EMPTY_FORM[key] ?? '')
    const control = key === 'rewardspell'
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
        key={key}
        label={label}
        helpId={`quest_template.${key}`}
        columnName={QUEST_COLUMN_NAMES[key] ?? key}
        showColumnNames={showColumnNames}
        dirty={dirty}
        originalValue={snapshot[key] ?? null}
        onRevert={() => updateField(key, snapshot[key] ?? '')}
        isDefaultValue={isDefaultValue}
        defaultHint={isDefaultValue && QUEST_ID_KEYS.has(key) ? noneHint : undefined}
      >
        {control}
      </FormField>
    )
  }

  const num = (key: string, label: string, cols = 1, lock = false) => {
    void lock
    if (isQuestIdKey(key)) return idField(key, label)
    return fieldHelpers.num(key, label, cols, false, `quest_template.${key}`, label)
  }

  const txt = (key: string, label: string, cols = 1, mono = false) =>
    fieldHelpers.txt(key, label, cols, mono, `quest_template.${key}`, label)

  const areaText = (key: string, label: string, span: 'full' | 'half' = 'half') => {
    if (!hasField(key)) return null
    const dirty = (form[key] ?? '') !== (snapshot[key] ?? '')
    return (
      <FormField
        key={key}
        label={label}
        helpId={`quest_template.${key}`}
        columnName={QUEST_COLUMN_NAMES[key] ?? key}
        showColumnNames={showColumnNames}
        dirty={dirty}
        originalValue={snapshot[key] ?? null}
        onRevert={() => updateField(key, snapshot[key] ?? '')}
        className={cn('min-w-0', span === 'full' && 'col-span-full', span === 'half' && 'md:col-span-2')}
      >
        <textarea
          value={form[key] ?? ''}
          onChange={(e) => updateField(key, e.target.value)}
          rows={3}
          className="h-24 w-full resize-y rounded-field border border-line bg-(--input-background) px-3 py-2 text-body leading-relaxed text-(--input-foreground) outline-none placeholder:text-(--input-placeholder) focus:border-(--input-focus-border-color)"
          aria-label={label}
        />
      </FormField>
    )
  }

  const itemField = (key: string, label: string) => {
    if (!hasField(key)) return null
    const dirty = (form[key] ?? '') !== (snapshot[key] ?? '')
    const isDefaultValue = (form[key] ?? '') === (EMPTY_FORM[key] ?? '')
    return (
      <FormField
        key={key}
        label={label}
        helpId={`quest_template.${key}`}
        columnName={QUEST_COLUMN_NAMES[key] ?? key}
        showColumnNames={showColumnNames}
        dirty={dirty}
        originalValue={snapshot[key] ?? null}
        onRevert={() => updateField(key, snapshot[key] ?? '')}
        isDefaultValue={isDefaultValue}
        defaultHint={isDefaultValue ? noneHint : undefined}
      >
        <ItemEntryField
          value={form[key] ?? ''}
          onChange={(next) => updateField(key, next)}
          ariaLabel={label}
        />
      </FormField>
    )
  }

  const sel = (key: string, label: string, options: { value: string, label: string }[]) =>
    fieldHelpers.sel(key, label, options, `quest_template.${key}`, undefined, label)

  const mask = (key: string, label: string, flags: BitmaskFlag[], title: string, cols = 2) =>
    fieldHelpers.mask(key, label, flags, title, cols, `quest_template.${key}`)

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
          {QUEST_TYPE_OPTIONS.map((t) => {
            const label = t.label.split(' — ')[1]
            const active = typeFilter === t.value
            return (
              <FilterChip
                key={t.value}
                type="button"
                onClick={() => setTypeFilter(active ? 'All' : t.value)}
                active={active}
              >
                <span
                  className="size-2 rounded-full"
                  style={{ backgroundColor: questTypeColorFromValue(t.value) }}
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
          {t('templateSearch.filters.level')}
        </h3>
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="mb-1 block text-[11.5px] text-text-muted" htmlFor="quest-level-min">
              {t('templateSearch.filters.min')}
            </label>
            <NumberField
              id="quest-level-min"
              min={0}
              value={minLevel}
              onChange={(e) => setMinLevel(e.target.value)}
              placeholder={t('templateSearch.fields.entryPlaceholder', { example: '10' })}
              aria-label={t('templateSearch.filters.aria.minQuestLevel')}
            />
          </div>
          <div>
            <label className="mb-1 block text-[11.5px] text-text-muted" htmlFor="quest-level-max">
              {t('templateSearch.filters.max')}
            </label>
            <NumberField
              id="quest-level-max"
              min={0}
              value={maxLevel}
              onChange={(e) => setMaxLevel(e.target.value)}
              placeholder={t('templateSearch.fields.entryPlaceholder', { example: '80' })}
              aria-label={t('templateSearch.filters.aria.maxQuestLevel')}
            />
          </div>
        </div>
        <p className="mt-1.5 text-[11.5px] text-text-secondary">
          {t('templateSearch.filters.questLevelHint')}
        </p>
      </section>

      <section>
        <h3 className="mb-2 text-[11.5px] font-semibold tracking-wider text-text-muted uppercase">
          {t('templateSearch.filters.questChain')}
        </h3>
        <div className="flex flex-col gap-2">
          <Checkbox.Root
            checked={hasNextQuest}
            onCheckedChange={(checked) => setHasNextQuest(checked === true)}
          >
            <Checkbox.Label className="text-body">{t('templateSearch.filters.hasNextQuest')}</Checkbox.Label>
          </Checkbox.Root>
          {hasChainColumns
            ? (
                <Checkbox.Root
                  checked={hasPreQuest}
                  onCheckedChange={(checked) => setHasPreQuest(checked === true)}
                >
                  <Checkbox.Label className="text-body">{t('templateSearch.filters.hasPreQuest')}</Checkbox.Label>
                </Checkbox.Root>
              )
            : null}
        </div>
        <p className="mt-1.5 text-[11.5px] text-text-secondary">
          {t('templateSearch.filters.questChainHint')}
        </p>
      </section>

      <section>
        <h3 className="mb-2 text-[11.5px] font-semibold tracking-wider text-text-muted uppercase">
          {t('templateSearch.filters.minReward')}
        </h3>
        <NumberField
          min={0}
          value={minRewardMoney}
          onChange={(e) => setMinRewardMoney(e.target.value)}
          placeholder={t('templateSearch.fields.entryPlaceholder', { example: '25' })}
          aria-label={t('templateSearch.filters.aria.minRewardMoney')}
        />
        <p className="mt-1.5 text-[11.5px] text-text-secondary">
          {t('templateSearch.filters.minRewardHint')}
        </p>
      </section>
    </>
  )

  const selectQuestFromTable = (quest: QuestRow) => {
    void handleSelectItem(quest)
  }

  const renderQuestTableCell = (columnKey: keyof QuestRow, quest: QuestRow) => {
    switch (columnKey) {
      case 'id':
        return <td className="px-3 py-2 text-center font-mono whitespace-nowrap text-accent tabular-nums">{quest.id}</td>
      case 'logtitle':
        return <td className="w-full min-w-48 px-3 py-2 text-left font-medium text-fg">{quest.logtitle}</td>
      case 'questlevel':
        return <td className="px-3 py-2 text-center whitespace-nowrap text-fg-secondary tabular-nums">{quest.questlevel}</td>
      case 'minlevel':
        return <td className="px-3 py-2 text-center whitespace-nowrap text-fg-secondary tabular-nums">{quest.minlevel}</td>
      case 'questtype':
        return (
          <td className="px-3 py-2 text-center whitespace-nowrap">
            <span style={{ color: questTypeColorFromValue(String(quest.questtype)) }} className="font-medium">
              {questTypeLabelFromValue(String(quest.questtype))}
            </span>
          </td>
        )
      case 'sortid':
        return <td className="px-3 py-2 text-center font-mono whitespace-nowrap text-fg-secondary tabular-nums">{quest.sortid}</td>
      case 'rewardmoney':
        return (
          <td className="px-3 py-2 text-center whitespace-nowrap text-fg-secondary">
            <MoneyDisplay amount={quest.rewardmoney} />
          </td>
        )
      case 'nextquestid':
        return <td className="px-3 py-2 text-center font-mono whitespace-nowrap text-fg-secondary tabular-nums">{quest.nextquestid}</td>
      default:
        return <td className="px-3 py-2 text-center whitespace-nowrap text-fg-secondary tabular-nums">{String(quest[columnKey] ?? '')}</td>
    }
  }

  const [visibleTableColumns, setVisibleTableColumns] = useState<Array<QuestTableColumn>>(readVisibleQuestColumns)

  const addTableColumn = (column: QuestTableColumn) => {
    setVisibleTableColumns((prev) => {
      if (prev.some((c) => c.key === column.key)) return prev
      const next = [...prev, column]
      persistQuestTableColumns(next)
      return next
    })
  }

  const hideTableColumn = (key: keyof QuestRow) => {
    setVisibleTableColumns((prev) => {
      const next = prev.filter((col) => col.key !== key)
      persistQuestTableColumns(next)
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
      persistQuestTableColumns(next)
      return next
    })
  }

  const visibleDynamicColumns = visibleTableColumns.map((col) => (col.key === 'sortid' ? { ...col, label: sortIdLabel } : col))

  const renderQuestTableRow = (quest: QuestRow) => {
    const isSelected = quest.id === selectedId
    return (
      <tr
        key={quest.id}
        onClick={() => selectQuestFromTable(quest)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault()
            selectQuestFromTable(quest)
          }
        }}
        tabIndex={0}
        className={cn(
          'cursor-pointer border-b border-[color-mix(in_srgb,var(--input-border-color)_55%,transparent)] transition-colors last:border-0',
          isSelected ? 'bg-[color-mix(in_srgb,var(--color-text-secondary)_14%,transparent)]' : 'hover:bg-(--input-background)'
        )}
      >
        {visibleDynamicColumns.map((col) => (
          <React.Fragment key={col.key}>{renderQuestTableCell(col.key, quest)}</React.Fragment>
        ))}
        <td className="px-3 py-2 text-center" onClick={(event) => event.stopPropagation()}>
          <RowActionsMenu
            table="quest_template"
            whereColumn="ID"
            id={quest.id}
            onEdit={() => selectQuestFromTable(quest)}
            onDuplicate={() => duplicateRow(quest)}
            onResetForm={resetForm}
            onDeleted={() => removeRow(quest.id)}
          />
        </td>
      </tr>
    )
  }

  const tableView = (
    <div className="flex h-full min-h-0 flex-1 flex-col">
      <EntityResultsTable
        tableAriaLabel={t('templateSearch.entities.quests.tableLabel')}
        containerClassName="flex min-h-0 flex-1 flex-col"
        columns={visibleDynamicColumns.map((col) => ({
          key: col.key,
          label: col.label,
          headerClassName: col.key === 'logtitle' ? 'w-full min-w-48 text-left' : 'text-center whitespace-nowrap'
        }))}
        onColumnReorder={moveTableColumn}
        toggleableColumns={dynamicColumns.filter((col) => col.optional).map((col) => ({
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
        skeletonColumns={visibleDynamicColumns.map((col) => ({ width: col.key === 'logtitle' ? 'w-48' : 'w-24', cellClassName: 'px-3 py-2' }))}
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
        initialTitle={t('templateSearch.entities.quests.emptyTitle')}
        initialDescription={t('templateSearch.states.searchToSeeResults')}
        noResultsText={t('templateSearch.entities.quests.noResults')}
        renderRow={renderQuestTableRow}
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
            entityType="quest"
            mainSection={{
              tabId: 'quest_template',
              table: 'quest_template',
              entry: form.id || selectedId || '',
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
      tabs={openQuestTabs.map((tab) => {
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

  const questHeader = (
    <div className="flex shrink-0 items-center justify-between gap-4 border-b border-line bg-surface px-4 py-3">
      <div className="flex min-w-0 items-center gap-4">
        <img
          src={fallbackItemIcon}
          alt={t('common.portraits.quest')}
          style={{ borderColor: '#D8B45C', boxShadow: '0 0 0 1.5px #D8B45C55' }}
          className="size-16 shrink-0 rounded-xl border bg-[#241A0C] object-cover"
        />
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg leading-6 font-semibold wrap-break-word text-(--color-workbench-foreground)" title={form.logtitle || snapshot.logtitle}>
              {form.logtitle || snapshot.logtitle || '—'}
            </h2>
          </div>
          <MetaList className="mt-1">
            <MetaItem label={t('templateSearch.fields.entry')} value={snapshot.id || form.id || '–'} valueClassName="font-mono tabular-nums" />
            <MetaDivider />
            <MetaItem label={sortIdLabel} value={snapshot.questsortid || '—'} valueClassName="font-mono tabular-nums" />
            <MetaDivider />
            <MetaItem
              label={t('questEditor.meta.type')}
              value={(
                <span style={{ color: questTypeColorFromValue(snapshot.questtype || '0') }}>
                  {questTypeLabelFromValue(snapshot.questtype || '0')}
                </span>
              )}
            />
            <MetaDivider />
            <MetaItem label={t('questEditor.meta.minLevel')} value={snapshot.minlevel || '—'} valueClassName="tabular-nums" />
            <MetaDivider />
            <MetaItem
              label={t('questEditor.meta.rewardMoney')}
              value={<MoneyDisplay amount={snapshot.rewardmoney} />}
            />
          </MetaList>
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        {selectedId !== null && selectedId > 0 && (
          <button
            type="button"
            onClick={() => {
              void navigate({
                to: '/conditions',
                search: { sourceType: 19, sourceGroup: 0, sourceEntry: selectedId, sourceId: 0 }
              })
            }}
            className="h-8 shrink-0 rounded-md border border-line bg-(--input-background) px-2.5 text-label font-medium text-fg-secondary transition-colors outline-none hover:border-accent/45 hover:text-accent focus-visible:ring-2 focus-visible:ring-accent/40"
          >
            {t('questEditor.conditions')}
          </button>
        )}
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
          <span>{t('templateSearch.entities.quests.tableLabel')}</span>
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
        <section aria-label={t('templateSearch.entities.quests.tableLabel')} className="shrink-0 border-b border-line bg-surface px-3 py-2">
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
                placeholder={t('templateSearch.fields.entryPlaceholder', { example: '10211' })}
                className="h-8"
              />
            </div>
            <div className="flex min-w-45 flex-1 flex-col gap-1.5">
              <label htmlFor="search-title" className="text-body font-medium text-text-muted">{t('templateSearch.fields.title')}</label>
              <TextField
                id="search-title"
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    void runSearch(1)
                  }
                }}
                value={searchTitle}
                onChange={(e) => setSearchTitle(e.target.value)}
                placeholder={t('templateSearch.entities.quests.titlePlaceholder')}
                className="h-8"
              />
            </div>
            <div className="flex min-w-55 flex-[1.4] flex-col gap-1.5">
              <label htmlFor="search-sort" className="text-body font-medium text-text-muted">{sortIdLabel}</label>
              <TextField
                id="search-sort"
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    void runSearch(1)
                  }
                }}
                value={searchSort}
                onChange={(e) => setSearchSort(e.target.value)}
                placeholder={t('templateSearch.fields.entryPlaceholder', { example: '10211' })}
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
            description={t('templateSearch.entities.quests.drawerDescription')}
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
                          {questHeader}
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
                              {visibleQuestTabs.map((tab) => (
                                <Tabs.Item key={tab} value={tab} className="h-12 shrink-0 px-4 text-body data-[state=active]:text-accent">
                                  <span className="inline-flex items-center gap-1.5">
                                    <span>{t(`questEditor.tabs.${tab}`, { defaultValue: tab })}</span>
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
                              {hasObjectivesTable && (
                                <Tabs.Panel value="Objectives" keepMounted className="mt-0">
                                  <QuestObjectivesTab
                                    key={`quest-objectives-${selectedId ?? 'none'}-${lifecycle.discardNonce}`}
                                    questId={selectedId}
                                  />
                                </Tabs.Panel>
                              )}
                              <Tabs.Panel value="Dialogue & Addon" keepMounted className="mt-0">
                                <QuestDialogueAddonTab
                                  key={`quest-dialogue-${selectedId ?? 'none'}-${lifecycle.discardNonce}`}
                                  questId={selectedId}
                                />
                              </Tabs.Panel>
                              <Tabs.Panel value="Locales Quest" keepMounted className="mt-0">
                                <LocalesQuestTab
                                  key={`quest-locales-${selectedId ?? 'none'}-${lifecycle.discardNonce}`}
                                  questId={selectedId}
                                />
                              </Tabs.Panel>
                              <Tabs.Panel value="Template" className="mt-0">
                                <div className="flex items-start gap-3 p-3">
                                  <div className="grid min-w-0 flex-1 grid-flow-dense grid-cols-12 content-start gap-3">
                                    <EntitySection id="quest-section-basic" title={t('questEditor.sections.basic')} className="col-span-12 xl:col-span-7">
                                      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                                        {num('id', t('templateFields.id'), 1, true)}
                                        <div className="col-span-2 sm:col-span-3">
                                          {txt('logtitle', t('templateFields.logtitle'))}
                                        </div>
                                        {num('questlevel', t('templateFields.questlevel'))}
                                        {num('minlevel', t('templateFields.minlevel'))}
                                        {usesZoneOrSort ? num('zoneorsort', t('templateFields.zoneorsort')) : num('questsortid', t('templateFields.questsortid'))}
                                        {sel('questtype', t('templateFields.questtype'), defs.enumOptions('questType'))}
                                        {!usesZoneOrSort && sel('questinfoid', t('templateFields.questinfoid'), defs.enumOptions('questInfo'))}
                                        {num('suggestedgroupnum', t('templateFields.suggestedgroupnum'))}
                                        {itemField('startitem', t('templateFields.startitem'))}
                                        {num('timeallowed', t('templateFields.timeallowed'))}
                                        {num('requiredplayerkills', t('templateFields.requiredplayerkills'))}
                                      </div>
                                    </EntitySection>
                                    <EntitySection id="quest-section-flags" title={t('questEditor.sections.flags')} className="col-span-12 xl:col-span-5">
                                      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                                        {mask('flags', t('templateFields.flags'), defs.bitmaskFlags('questFlags'), t('templateFields.flags'), 2)}
                                        {mask('specialflags', t('templateFields.specialflags'), defs.bitmaskFlags('questSpecialFlags'), t('templateFields.specialflags'), 2)}
                                        {mask('allowableraces', t('templateFields.allowableRaces'), defs.bitmaskFlags('allowableRace'), t('templateFields.allowableRaces'), 2)}
                                        {num('prevquestid', t('templateFields.prequestid'))}
                                        {num('nextquestid', t('templateFields.nextquestid'))}
                                        {num('exclusivegroup', t('templateFields.exclusivegroup'))}
                                      </div>
                                    </EntitySection>
                                    <EntitySection id="quest-section-texts" title={t('questEditor.sections.texts')} className="col-span-12 xl:col-span-12">
                                      <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
                                        {areaText('logdescription', t('templateFields.logdescription'), 'half')}
                                        {areaText('questdescription', t('templateFields.questdescription'), 'half')}
                                        {areaText('areadescription', t('templateFields.areadescription'), 'half')}
                                        {areaText('questcompletionlog', t('templateFields.questcompletionlog'), 'half')}
                                      </div>
                                    </EntitySection>
                                    {!hasObjectivesTable && (
                                      <EntitySection id="quest-section-objectives" title={t('questEditor.sections.objectives')} className="col-span-12 xl:col-span-12">
                                        <div className="space-y-3">
                                          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                                            {[1, 2, 3, 4].map((n) => (
                                              <div key={n}>{txt(`objectivetext${n}`, t('templateFields.objectivetextn', { n }))}</div>
                                            ))}
                                          </div>

                                          <div>
                                            <p className="mb-1.5 text-caption font-semibold tracking-wider text-text-muted uppercase">
                                              {t('questEditor.repeatable.requiredNpcOrGo.title')}
                                            </p>
                                            <RepeatableGroup
                                              count={visibleRequiredNpcOrGoRows}
                                              max={4}
                                              addLabel={t('questEditor.repeatable.requiredNpcOrGo.add')}
                                              onAdd={() => setVisibleRequiredNpcOrGoRows((c) => Math.min(4, c + 1))}
                                              onReorder={(from, to) => reorderPairedSlots('requirednpcorgo', 'requirednpcorgocount', visibleRequiredNpcOrGoRows, from, to)}
                                              onRemove={(index) => removePairedSlot('requirednpcorgo', 'requirednpcorgocount', visibleRequiredNpcOrGoRows, setVisibleRequiredNpcOrGoRows, index)}
                                              renderRow={(index) => {
                                                const n = index + 1
                                                return (
                                                  <div className="grid grid-cols-1 gap-2 rounded-lg border border-(--input-border-color) bg-(--input-background) p-2.5 pr-9 sm:grid-cols-12">
                                                    <div className="sm:col-span-8">
                                                      {num(`requirednpcorgo${n}`, t('templateFields.requirednpcorgon', { n }))}
                                                    </div>
                                                    <div className="sm:col-span-4">
                                                      {num(`requirednpcorgocount${n}`, t('templateFields.requirednpcorgocountn', { n }))}
                                                    </div>
                                                  </div>
                                                )
                                              }}
                                            />
                                          </div>

                                          <div>
                                            <p className="mb-1.5 text-caption font-semibold tracking-wider text-text-muted uppercase">
                                              {t('questEditor.repeatable.requiredItems.title')}
                                            </p>
                                            <RepeatableGroup
                                              count={visibleRequiredItemRows}
                                              max={6}
                                              addLabel={t('questEditor.repeatable.requiredItems.add')}
                                              onAdd={() => setVisibleRequiredItemRows((c) => Math.min(6, c + 1))}
                                              onReorder={(from, to) => reorderPairedSlots('requireditemid', 'requireditemcount', visibleRequiredItemRows, from, to)}
                                              onRemove={(index) => removePairedSlot('requireditemid', 'requireditemcount', visibleRequiredItemRows, setVisibleRequiredItemRows, index)}
                                              renderRow={(index) => {
                                                const n = index + 1
                                                return (
                                                  <div className="grid grid-cols-1 gap-2 rounded-lg border border-(--input-border-color) bg-(--input-background) p-2.5 pr-9 sm:grid-cols-12">
                                                    <div className="sm:col-span-8">
                                                      {itemField(`requireditemid${n}`, t('templateFields.requireditemidn', { n }))}
                                                    </div>
                                                    <div className="sm:col-span-4">
                                                      {num(`requireditemcount${n}`, t('templateFields.requireditemcountn', { n }))}
                                                    </div>
                                                  </div>
                                                )
                                              }}
                                            />
                                          </div>

                                          <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
                                            <div>
                                              <p className="mb-1.5 text-caption font-semibold tracking-wider text-text-muted uppercase">
                                                {t('templateFields.requiredFactions')}
                                              </p>
                                              <div className="grid grid-cols-2 gap-2">
                                                {[1, 2].map((n) => {
                                                  const factionKey = `requiredfactionid${n}`
                                                  const factionLabel = t('templateFields.requiredfactionidn', { n })
                                                  return (
                                                    <div key={n} className="grid gap-1.5 rounded-lg border border-(--input-border-color) bg-(--input-background) p-2">
                                                      <FormField
                                                        label={factionLabel}
                                                        helpId={`quest_template.${factionKey}`}
                                                        columnName={factionKey}
                                                        showColumnNames={showColumnNames}
                                                        dirty={(form[factionKey] ?? '') !== (snapshot[factionKey] ?? '')}
                                                        originalValue={snapshot[factionKey] ?? null}
                                                        onRevert={() => updateField(factionKey, snapshot[factionKey] ?? '')}
                                                      >
                                                        <FactionField
                                                          value={form[factionKey] ?? '0'}
                                                          onChange={(next) => updateField(factionKey, next)}
                                                          mode="reputation"
                                                          ariaLabel={factionLabel}
                                                        />
                                                      </FormField>
                                                      {num(`requiredfactionvalue${n}`, t('templateFields.requiredfactionvaluen', { n }))}
                                                    </div>
                                                  )
                                                })}
                                              </div>
                                            </div>
                                            <div>
                                              <p className="mb-1.5 text-caption font-semibold tracking-wider text-text-muted uppercase">
                                                {t('questEditor.repeatable.itemDrops.title')}
                                              </p>
                                              <RepeatableGroup
                                                count={visibleItemDropRows}
                                                max={4}
                                                addLabel={t('questEditor.repeatable.itemDrops.add')}
                                                onAdd={() => setVisibleItemDropRows((c) => Math.min(4, c + 1))}
                                                onReorder={(from, to) => reorderPairedSlots('itemdrop', 'itemdropquantity', visibleItemDropRows, from, to)}
                                                onRemove={(index) => removePairedSlot('itemdrop', 'itemdropquantity', visibleItemDropRows, setVisibleItemDropRows, index)}
                                                renderRow={(index) => {
                                                  const n = index + 1
                                                  return (
                                                    <div className="grid grid-cols-1 gap-2 rounded-lg border border-(--input-border-color) bg-(--input-background) p-2.5 pr-9 sm:grid-cols-12">
                                                      <div className="sm:col-span-8">
                                                        {itemField(`itemdrop${n}`, t('templateFields.itemdropn', { n }))}
                                                      </div>
                                                      <div className="sm:col-span-4">
                                                        {num(`itemdropquantity${n}`, t('templateFields.itemdropquantityn', { n }))}
                                                      </div>
                                                    </div>
                                                  )
                                                }}
                                              />
                                            </div>
                                          </div>
                                        </div>
                                      </EntitySection>
                                    )}
                                    <EntitySection id="quest-section-rewards" title={t('questEditor.sections.rewards')} className="col-span-12 xl:col-span-12">
                                      <div className="space-y-3">
                                        <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
                                          <FormField
                                            label={t('templateFields.rewardmoney')}
                                            helpId="quest_template.rewardmoney"
                                            columnName="RewardMoney"
                                            showColumnNames={showColumnNames}
                                            dirty={(form.rewardmoney ?? '') !== (snapshot.rewardmoney ?? '')}
                                            originalValue={snapshot.rewardmoney ?? null}
                                            onRevert={() => updateField('rewardmoney', snapshot.rewardmoney ?? '')}
                                          >
                                            <MoneyField
                                              value={form.rewardmoney ?? '0'}
                                              onChange={(next) => updateField('rewardmoney', next)}
                                              allowNegative
                                              ariaLabel={t('templateFields.rewardmoney')}
                                            />
                                          </FormField>
                                          {num('rewardxpdifficulty', t('templateFields.rewardxpdifficulty'))}
                                          {num('rewardmoneydifficulty', t('templateFields.rewardmoneydifficulty'))}
                                          {num('rewardnextquest', t('templateFields.rewardnextquest'))}
                                          <FormField
                                            label={t('templateFields.rewardspell')}
                                            helpId="quest_template.rewardspell"
                                            columnName={QUEST_COLUMN_NAMES.rewardspell ?? 'RewardSpell'}
                                            showColumnNames={showColumnNames}
                                            dirty={(form.rewardspell ?? '') !== (snapshot.rewardspell ?? '')}
                                            originalValue={snapshot.rewardspell ?? null}
                                            onRevert={() => updateField('rewardspell', snapshot.rewardspell ?? '')}
                                          >
                                            <SpellIdField
                                              value={form.rewardspell ?? ''}
                                              onChange={(next) => updateField('rewardspell', next)}
                                              ariaLabel={t('templateFields.rewardspell')}
                                            />
                                          </FormField>
                                          {num('rewardhonor', t('templateFields.rewardhonor'))}
                                          {num('rewardkillhonor', t('templateFields.rewardkillhonor'))}
                                          {num('rewardtitle', t('templateFields.rewardtitle'))}
                                          {num('rewardtalents', t('templateFields.rewardtalents'))}
                                          {num('rewardarenapoints', t('templateFields.rewardarenapoints'))}
                                        </div>

                                        <div>
                                          <p className="mb-1.5 text-caption font-semibold tracking-wider text-text-muted uppercase">
                                            {t('questEditor.repeatable.rewardItems.title')}
                                          </p>
                                          <RepeatableGroup
                                            count={visibleRewardItemRows}
                                            max={4}
                                            addLabel={t('questEditor.repeatable.rewardItems.add')}
                                            onAdd={() => setVisibleRewardItemRows((c) => Math.min(4, c + 1))}
                                            onReorder={(from, to) => reorderPairedSlots('rewarditem', 'rewardamount', visibleRewardItemRows, from, to)}
                                            onRemove={(index) => removePairedSlot('rewarditem', 'rewardamount', visibleRewardItemRows, setVisibleRewardItemRows, index)}
                                            renderRow={(index) => {
                                              const n = index + 1
                                              return (
                                                <div className="grid grid-cols-1 gap-2 rounded-lg border border-(--input-border-color) bg-(--input-background) p-2.5 pr-9 sm:grid-cols-12">
                                                  <div className="sm:col-span-8">
                                                    {itemField(`rewarditem${n}`, t('templateFields.rewarditemn', { n }))}
                                                  </div>
                                                  <div className="sm:col-span-4">
                                                    {num(`rewardamount${n}`, t('templateFields.rewardamountn', { n }))}
                                                  </div>
                                                </div>
                                              )
                                            }}
                                          />
                                        </div>

                                        <div>
                                          <p className="mb-1.5 text-caption font-semibold tracking-wider text-text-muted uppercase">
                                            {t('questEditor.repeatable.rewardChoiceItems.title')}
                                          </p>
                                          <RepeatableGroup
                                            count={visibleRewardChoiceItemRows}
                                            max={6}
                                            addLabel={t('questEditor.repeatable.rewardChoiceItems.add')}
                                            onAdd={() => setVisibleRewardChoiceItemRows((c) => Math.min(6, c + 1))}
                                            onReorder={(from, to) => reorderPairedSlots('rewardchoiceitemid', 'rewardchoiceitemquantity', visibleRewardChoiceItemRows, from, to)}
                                            onRemove={(index) => removePairedSlot('rewardchoiceitemid', 'rewardchoiceitemquantity', visibleRewardChoiceItemRows, setVisibleRewardChoiceItemRows, index)}
                                            renderRow={(index) => {
                                              const n = index + 1
                                              return (
                                                <div className="grid grid-cols-1 gap-2 rounded-lg border border-(--input-border-color) bg-(--input-background) p-2.5 pr-9 sm:grid-cols-12">
                                                  <div className="sm:col-span-8">
                                                    {itemField(`rewardchoiceitemid${n}`, t('templateFields.rewardchoiceitemidn', { n }))}
                                                  </div>
                                                  <div className="sm:col-span-4">
                                                    {num(`rewardchoiceitemquantity${n}`, t('templateFields.rewardchoiceitemquantityn', { n }))}
                                                  </div>
                                                </div>
                                              )
                                            }}
                                          />
                                        </div>

                                        <div>
                                          <p className="mb-1.5 text-caption font-semibold tracking-wider text-text-muted uppercase">
                                            {t('questEditor.repeatable.rewardFactions.title')}
                                          </p>
                                          <RepeatableGroup
                                            count={visibleRewardFactionRows}
                                            max={5}
                                            addLabel={t('questEditor.repeatable.rewardFactions.add')}
                                            onAdd={() => setVisibleRewardFactionRows((c) => Math.min(5, c + 1))}
                                            onReorder={(fromIndex, toIndex) => {
                                              setForm((prev) => {
                                                const slots = Array.from({ length: visibleRewardFactionRows }, (_, i) => {
                                                  const n = i + 1
                                                  return {
                                                    id: prev[`rewardfactionid${n}`] ?? '0',
                                                    value: prev[`rewardfactionvalue${n}`] ?? '0',
                                                    override: prev[`rewardfactionoverride${n}`] ?? '0'
                                                  }
                                                })
                                                const [moved] = slots.splice(fromIndex, 1)
                                                slots.splice(toIndex, 0, moved)
                                                const next = { ...prev }
                                                slots.forEach((slot, i) => {
                                                  const n = i + 1
                                                  next[`rewardfactionid${n}`] = slot.id
                                                  next[`rewardfactionvalue${n}`] = slot.value
                                                  next[`rewardfactionoverride${n}`] = slot.override
                                                })
                                                return next
                                              })
                                            }}
                                            onRemove={(index) => {
                                              setForm((prev) => {
                                                const next = { ...prev }
                                                for (let i = index; i < visibleRewardFactionRows - 1; i += 1) {
                                                  const dst = i + 1
                                                  const src = i + 2
                                                  next[`rewardfactionid${dst}`] = prev[`rewardfactionid${src}`] ?? '0'
                                                  next[`rewardfactionvalue${dst}`] = prev[`rewardfactionvalue${src}`] ?? '0'
                                                  next[`rewardfactionoverride${dst}`] = prev[`rewardfactionoverride${src}`] ?? '0'
                                                }
                                                next[`rewardfactionid${visibleRewardFactionRows}`] = '0'
                                                next[`rewardfactionvalue${visibleRewardFactionRows}`] = '0'
                                                next[`rewardfactionoverride${visibleRewardFactionRows}`] = '0'
                                                return next
                                              })
                                              setVisibleRewardFactionRows((c) => Math.max(1, c - 1))
                                            }}
                                            renderRow={(index) => {
                                              const n = index + 1
                                              const factionKey = `rewardfactionid${n}`
                                              const factionLabel = t('templateFields.rewardfactionid')
                                              return (
                                                <div className="grid grid-cols-1 gap-2 rounded-lg border border-(--input-border-color) bg-(--input-background) p-2.5 pr-9 sm:grid-cols-12">
                                                  <div className="sm:col-span-6">
                                                    <FormField
                                                      label={factionLabel}
                                                      helpId={`quest_template.${factionKey}`}
                                                      columnName={factionKey}
                                                      showColumnNames={showColumnNames}
                                                      dirty={(form[factionKey] ?? '') !== (snapshot[factionKey] ?? '')}
                                                      originalValue={snapshot[factionKey] ?? null}
                                                      onRevert={() => updateField(factionKey, snapshot[factionKey] ?? '')}
                                                    >
                                                      <FactionField
                                                        value={form[factionKey] ?? '0'}
                                                        onChange={(next) => updateField(factionKey, next)}
                                                        mode="reputation"
                                                        ariaLabel={`${factionLabel} ${n}`}
                                                      />
                                                    </FormField>
                                                  </div>
                                                  <div className="sm:col-span-3">
                                                    {num(`rewardfactionvalue${n}`, t('templateFields.rewardfactionvalue'))}
                                                  </div>
                                                  <div className="sm:col-span-3">
                                                    {num(`rewardfactionoverride${n}`, t('templateFields.rewardfactionoverride'))}
                                                  </div>
                                                </div>
                                              )
                                            }}
                                          />
                                        </div>
                                      </div>
                                    </EntitySection>
                                  </div>
                                </div>

                              </Tabs.Panel>

                              <Tabs.Panel value="Starters & Enders" keepMounted className="mt-0">
                                <div className="space-y-4 p-4">
                                  <div className="overflow-hidden rounded-xl border border-(--input-border-color) bg-card">
                                    <QuestAttachmentsTab
                                      key={`quest-starters-${selectedId ?? 'none'}-${lifecycle.discardNonce}`}
                                      questId={selectedId}
                                      side="starters"
                                    />
                                  </div>
                                  <div className="overflow-hidden rounded-xl border border-(--input-border-color) bg-card">
                                    <QuestAttachmentsTab
                                      key={`quest-enders-${selectedId ?? 'none'}-${lifecycle.discardNonce}`}
                                      questId={selectedId}
                                      side="enders"
                                    />
                                  </div>
                                </div>
                              </Tabs.Panel>

                              <Tabs.Panel value="POI" keepMounted className="mt-0">
                                <QuestPoiTab
                                  key={`quest-poi-${selectedId ?? 'none'}-${engine}-${lifecycle.discardNonce}`}
                                  questId={selectedId}
                                  engine={engine}
                                  objectiveNpcOrGoIds={[
                                    Number(form.requirednpcorgo1),
                                    Number(form.requirednpcorgo2),
                                    Number(form.requirednpcorgo3),
                                    Number(form.requirednpcorgo4)
                                  ].filter((n) => Number.isInteger(n) && n !== 0)}
                                />
                              </Tabs.Panel>

                              <Tabs.Panel value="SmartAI" className="mt-0">
                                <QuestSmartAiLinksTab
                                  key={`quest-smartai-${selectedId ?? 'none'}`}
                                  questId={selectedId}
                                  onOpenSmartAi={(sourceType, entry) => {
                                    void navigate({ to: '/smartai', search: { sourceType, entry } })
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
        entityType="quest"
        hasRecord={hasRecord}
        entityId={form.id}
        entityTitle={form.logtitle}
        engine={engine}
        currentForm={form}
        onApplyPatch={(patch) => setForm((prev) => ({ ...prev, ...patch }))}
        onSelectRecord={async (id) => {
          await loadQuestById(id)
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
