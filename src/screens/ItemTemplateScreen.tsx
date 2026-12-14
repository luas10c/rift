import React, { useEffect, useEffectEvent, useRef, useState } from 'react'
import { useDebouncedValue } from '@tanstack/react-pacer'
import { useTranslation } from 'react-i18next'

import { cn } from '#/utils/cn'
import { ReactComponent as ChevronDownIcon } from '#/assets/chevron-down.svg'
import { ReactComponent as ChevronUpIcon } from '#/assets/chevron-up.svg'
import { ReactComponent as FilterIcon } from '#/assets/funnel.svg'
import { ReactComponent as SearchIcon } from '#/assets/magnifying-glass.svg'
import { ReactComponent as SparklesIcon } from '#/assets/sparkles.svg'
import { ReactComponent as WarningIcon } from '#/assets/warning.svg'
import { Scrollable } from '#/components/Scrollable'
import { parseWowColorName } from '#/utils/wow-color'
import { estimateMopArmor, estimateMopWeaponDamage } from '#/utils/item-tooltip-data'
import { qualityColorFromValue, qualityLabelFromValue } from '#/utils/item-quality'
import { buildItemBatchSql, buildItemFullSql } from '#/utils/item-sql'
import { RowActionsMenu } from '#/components/RowActionsMenu'
import { EntityQueryTab } from '#/components/EntityQueryTab'
import * as Dialog from '#/components/Dialog'
import { ReactComponent as CloseIcon } from '#/assets/x.svg'
import { executeSqlWithFeedback } from '#/utils/execute-sql'
import { executeCountQuery, executeQuery } from '#/bridge/database'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { toast } from '#/components/Toaster'
import { useActiveConnection, useConnectionStore } from '#/state/connection'
import {
  getEntitySearchState,
  hasActiveEntitySearch,
  setEntitySearchState
} from '#/state/entity-search-state'
import {
  DEFAULT_ENGINE,
  buildItemAddonRowQuery,
  buildItemCountQuery,
  buildItemFallbackRowQuery,
  buildItemFullRowQuery,
  buildItemSearchQuery,
  engineDefinesFlagField,
  iconBuildForEngine,
  isTemplateFieldVisible,
  itemRowToFormValues,
  normalizeEngine,
  useEngineDefinitions,
  type ItemFlagField,
  type ItemSearchFilters
} from '#/engines'
import { ItemIcon } from '#/components/ItemIcon'
import { loadIcons } from '#/utils/item-icons'
import { NumberField } from '#/components/NumberField'
import { Button } from '#/components/Button'
import { Spinner } from '#/components/Spinner'
import { TableFiltersDrawer } from '#/components/TableFiltersDrawer'
import { FilterChip } from '#/components/FilterChip'
import { TextField } from '#/components/TextField'
import type { BitmaskFlag } from '#/components/BitmaskField'
import * as Checkbox from '#/components/Checkbox'
import { SelectField } from '#/components/SelectField'
import {
  CLASS_OPTIONS,
  GENERIC_SUBCLASS,
  SUBCLASS_BY_CLASS,
  classLabelFromValue,
  getSubclassOptions,
  subclassLabelFromValue
} from '#/utils/item-subclasses'
import { Tabs } from '#/components/Tabs'
import { ItemTooltip } from '#/components/ItemTooltip'
import { MetaList, MetaItem, MetaDivider, metaOptionLabel } from '#/components/MetaList'
import { SpellIdField } from '#/components/SpellIdField'
import { ItemLootTab } from '#/components/ItemTabs/ItemLootTab'
import { EntityAiChatDrawer } from '#/components/EntityAi/EntityAiChatDrawer'
import { LiveItemPreview } from '#/components/ItemTooltip/LiveItemPreview'
import { LocalesItemTab } from '#/components/ItemTabs/LocalesItemTab'
import { EnchantmentTab } from '#/components/ItemTabs/EnchantmentTab'
import { LootedFromTab } from '#/components/ItemTabs/LootedFromTab'
import { SoldByTab } from '#/components/ItemTabs/SoldByTab'
import { InvolvedInTab } from '#/components/ItemTabs/InvolvedInTab'
import { lookupEntryFrom } from '#/utils/entry-lookup'
import { UnsavedChangesAlert } from '#/components/UnsavedChangesAlert'
import { EditorDraftActions } from '#/components/EditorDraftActions'
import { InlineDraftRecoveryBanner } from '#/components/DraftRecoveryDialog'
import { useEntityEditorLifecycle } from '#/hooks/use-entity-editor-lifecycle'
import { EntityFormSkeleton } from '#/components/EntityEditor/EntityFormSkeletonSimple'
import { createEntityFieldHelpers, EntitySection } from '#/components/EntityEditor/EntityFormFields'
import { OpenDocumentTabs } from '#/components/EntityEditor/OpenDocumentTabs'
import { RepeatableGroup } from '#/components/RepeatableGroup'
import { FormField } from '#/components/FormField'
import { IdField } from '#/components/IdField'
import { FactionField } from '#/components/FactionField'
import { MoneyField } from '#/components/MoneyField'
import { ReferenceEntryField } from '#/components/ReferenceEntryField'
import { isAiChatAvailable } from '#/bridge/ai'
import { useAppConfig } from '#/bridge/config'
import { EntityResultsTable } from '#/components/EntityEditor/EntityResultsTable'
import { EntityWorkspaceShell } from '#/components/EntityEditor/EntityWorkspaceShell'
import { EditorActionBar } from '#/components/EntityEditor/EditorActionBar'
import { useHotkeys } from '@tanstack/react-hotkeys'
import { formatShortcut, isMacosPlatform } from '#/utils/format-shortcut'
import {
  SPELL_COLUMNS,
  TOTEM_CATEGORY_OPTIONS,
  type ItemTemplate
} from '#/screens/Editors/Item/item-constants'

const QUALITY_OPTIONS = [
  { value: '0', label: '0 — Poor' },
  { value: '1', label: '1 — Common' },
  { value: '2', label: '2 — Uncommon' },
  { value: '3', label: '3 — Rare' },
  { value: '4', label: '4 — Epic' },
  { value: '5', label: '5 — Legendary' },
  { value: '6', label: '6 — Artifact' },
  { value: '7', label: '7 — Heirloom' }
]

const INVENTORY_TYPE_OPTIONS = [
  { value: '0', label: '0 — None' },
  { value: '1', label: '1 — Head' },
  { value: '2', label: '2 — Neck' },
  { value: '3', label: '3 — Shoulders' },
  { value: '4', label: '4 — Body' },
  { value: '5', label: '5 — Chest' },
  { value: '6', label: '6 — Waist' },
  { value: '7', label: '7 — Legs' },
  { value: '8', label: '8 — Feet' },
  { value: '9', label: '9 — Wrists' },
  { value: '10', label: '10 — Hands' },
  { value: '11', label: '11 — Finger' },
  { value: '12', label: '12 — Trinket' },
  { value: '13', label: '13 — Weapon' },
  { value: '14', label: '14 — Shield' },
  { value: '15', label: '15 — Ranged' },
  { value: '16', label: '16 — Cloak' },
  { value: '17', label: '17 — Two-Hand' },
  { value: '18', label: '18 — Bag' },
  { value: '19', label: '19 — Tabard' },
  { value: '20', label: '20 — Robe' },
  { value: '21', label: '21 — Main Hand' },
  { value: '22', label: '22 — Off Hand' },
  { value: '23', label: '23 — Holdable' },
  { value: '24', label: '24 — Ammo' },
  { value: '25', label: '25 — Thrown' },
  { value: '26', label: '26 — Ranged (Right)' },
  { value: '27', label: '27 — Quiver' },
  { value: '28', label: '28 — Relic' }
]

const EMPTY_FORM: Record<string, string> = (() => {
  const v: Record<string, string> = {}
  const keys = [
    'entry',
    'name',
    'description',
    'scriptname',
    'displayid',
    'class',
    'subclass',
    'soundoverridesubclass',
    'material',
    'sheath',
    'randomproperty',
    'randomsuffix',
    'quality',
    'itemlevel',
    'requiredlevel',
    'inventorytype',
    'totemcategory',
    'buyprice',
    'sellprice',
    'buycount',
    'minmoneyloot',
    'maxmoneyloot',
    'maxcount',
    'stackable',
    'containerslots',
    'bonding',
    'armor',
    'holy_res',
    'fire_res',
    'nature_res',
    'frost_res',
    'shadow_res',
    'arcane_res',
    'delay',
    'ammo_type',
    'rangedmodrange',
    'statscount',
    'dmg_min1',
    'dmg_max1',
    'dmg_type1',
    'dmg_min2',
    'dmg_max2',
    'dmg_type2',
    'scalingstatdistribution',
    'scalingstatvalue',
    'armordamagemodifier',
    'block',
    'itemset',
    'maxdurability',
    'area',
    'map',
    'startquest',
    'lockid',
    'pagetext',
    'languageid',
    'pagematerial',
    'requiredspell',
    'requiredskill',
    'requiredskillrank',
    'requireddisenchantskill',
    'requiredhonorrank',
    'requiredcityrank',
    'requiredreputationfaction',
    'requiredreputationrank',
    'allowableclass',
    'allowablerace',
    'duration',
    'foodtype',
    'disenchantid',
    'bagfamily',
    'gemproperties',
    'socketbonus',
    'socketcolor_1',
    'socketcontent_1',
    'socketcolor_2',
    'socketcontent_2',
    'socketcolor_3',
    'socketcontent_3',
    'verifiedbuild',
    'flags',
    'flagsextra',
    'flags3',
    'flagscustom',
    'statscalingfactor',
    'currencysubstitutionid',
    'currencysubstitutioncount',
    'unk430_1',
    'unk430_2',
    'holidayid',
    'itemlimitcategory'
  ]
  for (const key of keys) v[key] = '0'
  v.entry = ''
  v.name = ''
  v.description = ''
  v.scriptname = ''
  v.displayid = ''
  v.itemlevel = ''
  v.requiredlevel = ''
  v.stackable = '1'
  v.maxcount = '1'
  v.socketcolor_1 = '0'
  v.socketcolor_2 = '0'
  v.socketcolor_3 = '0'
  v.socketcontent_1 = '0'
  v.socketcontent_2 = '0'
  v.socketcontent_3 = '0'
  for (let i = 1; i <= 10; i++) {
    v[`stat_type${i}`] = '0'
    v[`stat_value${i}`] = '0'
    v[`stat_unk1_${i}`] = '0'
    v[`stat_unk2_${i}`] = '0'
  }
  for (let i = 1; i <= 5; i++) {
    v[`spellid_${i}`] = '0'
    v[`spelltrigger_${i}`] = '0'
    v[`spellcharges_${i}`] = '0'
    v[`spellppmrate_${i}`] = '0'
    v[`spellcooldown_${i}`] = '-1'
    v[`spellcategory_${i}`] = '0'
    v[`spellcategorycooldown_${i}`] = '-1'
  }
  return v
})()

type ItemTableColumn = {
  key: keyof ItemTemplate
  label: string
  /** Optional columns can be toggled in the full-table column config. */
  optional?: boolean
  defaultVisible?: boolean
}

const ALL_TABLE_COLUMNS: Array<ItemTableColumn> = [
  { key: 'entry', label: 'Entry' },
  { key: 'name', label: 'Name' },
  { key: 'displayId', label: 'DisplayID', optional: true, defaultVisible: true },
  { key: 'class_', label: 'Class', optional: true, defaultVisible: true },
  { key: 'subclass', label: 'Subclass', optional: true, defaultVisible: true },
  { key: 'quality', label: 'Quality', optional: true, defaultVisible: false },
  { key: 'inventorytype', label: 'InventoryType', optional: true, defaultVisible: false },
  { key: 'itemlevel', label: 'ItemLevel' },
  { key: 'requiredlevel', label: 'RequiredLevel', optional: true, defaultVisible: true }
]

const ITEM_TABLE_COLUMNS_STORAGE_KEY = 'rift:items:table-columns'

function readVisibleItemColumns(): Array<ItemTableColumn> {
  try {
    const raw = window.localStorage.getItem(ITEM_TABLE_COLUMNS_STORAGE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as { hidden?: string[], order?: string[] } | string[]
      // Legacy format was a bare array of hidden keys; current format also
      // persists the visible column order (drag-reordered headers).
      const hidden = new Set<string>(Array.isArray(parsed) ? parsed : (parsed.hidden ?? []))
      const byKey = new Map<string, ItemTableColumn>(ALL_TABLE_COLUMNS.map((col) => [col.key, col]))
      const ordered: Array<ItemTableColumn> = []
      const seen = new Set<string>()
      if (!Array.isArray(parsed) && Array.isArray(parsed.order)) {
        for (const key of parsed.order) {
          const col = byKey.get(key)
          if (col && !seen.has(key) && (!col.optional || !hidden.has(key))) {
            ordered.push(col)
            seen.add(key)
          }
        }
      }
      for (const col of ALL_TABLE_COLUMNS) {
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
  return ALL_TABLE_COLUMNS.filter((col) => !col.optional || col.defaultVisible)
}

type ItemTab =
  | 'Template'
  | 'Item Loot'
  | 'Disenchant Loot'
  | 'Prospecting Loot'
  | 'Milling Loot'
  | 'Reference Loot'
  | 'Enchantment'
  | 'Looted From'
  | 'Sold By'
  | 'Involved in'
  | 'Locales'

const ITEM_TABS: ReadonlyArray<ItemTab> = [
  'Template',
  'Item Loot',
  'Disenchant Loot',
  'Prospecting Loot',
  'Milling Loot',
  'Reference Loot',
  'Enchantment',
  'Looted From',
  'Sold By',
  'Involved in',
  'Locales'
]

type OpenItemTab = {
  id: string
  entry: number | null
  title: string
  quality?: string
  displayId?: number | null
}

const OPEN_ITEM_TABS_STORAGE_KEY = 'rift:item-open-tabs'

function readOpenItemTabs(): OpenItemTab[] {
  try {
    const raw = window.localStorage.getItem(OPEN_ITEM_TABS_STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw) as OpenItemTab[]
    if (!Array.isArray(parsed)) return []
    return parsed.filter((tab) => tab && typeof tab.id === 'string' && typeof tab.title === 'string')
  } catch {
    return []
  }
}

const ITEM_COLUMN_NAMES: Record<string, string> = {
  displayid: 'DisplayID',
  itemlevel: 'ItemLevel',
  requiredlevel: 'RequiredLevel',
  statscount: 'StatsCount',
  buyprice: 'BuyPrice',
  sellprice: 'SellPrice',
  buycount: 'BuyCount',
  maxcount: 'maxcount',
  mindmoneyloot: 'MinMoneyLoot',
  minmoneyloot: 'MinMoneyLoot',
  maxmoneyloot: 'MaxMoneyLoot',
  stackable: 'stackable',
  containerslots: 'ContainerSlots',
  soundoverridesubclass: 'SoundOverrideSubclass',
  rangedmodrange: 'RangedModRange',
  armordamagemodifier: 'ArmorDamageModifier',
  scalingstatdistribution: 'ScalingStatDistribution',
  scalingstatvalue: 'ScalingStatValue',
  statscalingfactor: 'StatScalingFactor',
  flags3: 'Flags3',
  currencysubstitutionid: 'CurrencySubstitutionId',
  currencysubstitutioncount: 'CurrencySubstitutionCount',
  maxdurability: 'MaxDurability',
  requiredskillrank: 'RequiredSkillRank',
  requireddisenchantskill: 'RequiredDisenchantSkill',
  requiredhonorrank: 'RequiredHonorRank',
  requiredreputationfaction: 'RequiredReputationFaction',
  requiredreputationrank: 'RequiredReputationRank',
  requiredcityrank: 'RequiredCityRank',
  allowableclass: 'AllowableClass',
  allowablerace: 'AllowableRace',
  gemproperties: 'GemProperties',
  socketbonus: 'SocketBonus',
  itemlimitcategory: 'ItemLimitCategory',
  verifiedbuild: 'VerifiedBuild'
}

function countActiveStats(values: Record<string, string>): number {
  let highest = 0
  for (let n = 1; n <= 10; n += 1) {
    if (
      (values[`stat_type${n}`] ?? '0') !== '0'
      || (values[`stat_value${n}`] ?? '0') !== '0'
      || (values[`stat_unk1_${n}`] ?? '0') !== '0'
      || (values[`stat_unk2_${n}`] ?? '0') !== '0'
    ) {
      highest = n
    }
  }
  return Math.max(1, highest)
}

function countActiveSpells(values: Record<string, string>): number {
  let highest = 0
  SPELL_COLUMNS.forEach((col, index) => {
    const keys = [col.id, col.trigger, col.charges, col.ppmRate, col.cooldown, col.category, col.categoryCooldown]
    if (keys.some((key) => (values[key] ?? EMPTY_FORM[key] ?? '0') !== (EMPTY_FORM[key] ?? '0'))) {
      highest = index + 1
    }
  })
  return Math.max(1, highest)
}

function countActiveSockets(values: Record<string, string>): number {
  let highest = 0
  for (let n = 1; n <= 3; n += 1) {
    if ((values[`socketcolor_${n}`] ?? '0') !== '0' || (values[`socketcontent_${n}`] ?? '0') !== '0') highest = n
  }
  return Math.max(1, highest)
}

function countActiveDamages(values: Record<string, string>): number {
  let highest = 0
  for (let n = 1; n <= 2; n += 1) {
    if (
      (values[`dmg_type${n}`] ?? '0') !== '0'
      || (values[`dmg_min${n}`] ?? '0') !== '0'
      || (values[`dmg_max${n}`] ?? '0') !== '0'
    ) {
      highest = n
    }
  }
  return Math.max(1, highest)
}

export function ItemTemplateScreen() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const routeSearch = useSearch({ strict: false }) as { entry?: number }
  const preservedSearch = getEntitySearchState('item')
  const preservedString = (section: 'query' | 'filters', key: string, fallback = '') => {
    const value = preservedSearch?.[section][key]
    return typeof value === 'string' ? value : fallback
  }
  const preservedBoolean = (section: 'query' | 'filters', key: string) =>
    preservedSearch?.[section][key] === true

  const [searchEntry, setSearchEntry] = useState(() => preservedString('query', 'entry'))
  const [searchName, setSearchName] = useState(() => preservedString('query', 'name'))
  const [searchDescription, setSearchDescription] = useState(() => preservedString('query', 'description'))
  const [searchScript, setSearchScript] = useState(() => preservedString('query', 'script'))
  const [items, setItems] = useState<ItemTemplate[]>([])
  const [totalCount, setTotalCount] = useState(0)
  const [page, setPage] = useState(1)
  const [searching, setSearching] = useState(false)
  const [selecting, setSelecting] = useState(false)
  const [searchError, setSearchError] = useState<string | null>(null)
  const [hasSearched, setHasSearched] = useState(false)
  const [selectedEntry, setSelectedEntry] = useState<number | null>(() => preservedSearch?.selectedEntry ?? null)
  const [activeTab, setActiveTab] = useState<ItemTab>(
    () => {
      const preserved = preservedSearch?.activeTab
      const normalized = preserved === 'Item Template' ? 'Template' : preserved
      return (ITEM_TABS as ReadonlyArray<string>).includes(normalized ?? '') ? normalized as ItemTab : 'Template'
    }
  )
  const [rowsPerPage, setRowsPerPage] = useState('10')
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [searchCollapsed, setSearchCollapsed] = useState(false)

  const [visibleTableColumns, setVisibleTableColumns] = useState<Array<ItemTableColumn>>(readVisibleItemColumns)
  const [qualityFilter, setQualityFilter] = useState(() => preservedString('filters', 'quality', 'All'))
  const [classFilter, setClassFilter] = useState(() => preservedString('filters', 'class', 'All'))
  const [minItemLevel, setMinItemLevel] = useState(() => preservedString('filters', 'minItemLevel'))
  const [maxItemLevel, setMaxItemLevel] = useState(() => preservedString('filters', 'maxItemLevel'))
  const [minRequiredLevel, setMinRequiredLevel] = useState(() => preservedString('filters', 'minRequiredLevel'))
  const [inventoryTypeFilter, setInventoryTypeFilter] = useState(() => preservedString('filters', 'inventoryType', 'All'))
  const [subclassFilter, setSubclassFilter] = useState(() => preservedString('filters', 'subclass', 'All'))
  const [displayIdFilter, setDisplayIdFilter] = useState(() => preservedString('filters', 'displayId'))
  const [hasScript, setHasScript] = useState(() => preservedBoolean('filters', 'hasScript'))
  const [hasDescription, setHasDescription] = useState(() => preservedBoolean('filters', 'hasDescription'))

  useEffect(() => {
    setEntitySearchState('item', {
      query: {
        entry: searchEntry,
        name: searchName,
        description: searchDescription,
        script: searchScript
      },
      filters: {
        quality: qualityFilter,
        class: classFilter,
        minItemLevel,
        maxItemLevel,
        minRequiredLevel,
        inventoryType: inventoryTypeFilter,
        subclass: subclassFilter,
        displayId: displayIdFilter,
        hasScript,
        hasDescription
      },
      searched: hasSearched,
      selectedEntry,
      activeTab
    })
  }, [
    searchEntry,
    searchName,
    searchDescription,
    searchScript,
    qualityFilter,
    classFilter,
    minItemLevel,
    maxItemLevel,
    minRequiredLevel,
    inventoryTypeFilter,
    subclassFilter,
    displayIdFilter,
    hasScript,
    hasDescription,
    hasSearched,
    selectedEntry,
    activeTab
  ])
  const [sortKey, setSortKey] = useState<keyof ItemTemplate>('entry')
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc')
  const [iconUrls, setIconUrls] = useState<Record<number, string>>({})

  const activeConnection = useActiveConnection()
  const { isServerUnavailable } = useConnectionStore()
  const engine = normalizeEngine(activeConnection.engine ?? DEFAULT_ENGINE)
  const defs = useEngineDefinitions(engine)
  const [form, setForm] = useState<Record<string, string>>({ ...EMPTY_FORM })
  const [snapshot, setSnapshot] = useState<Record<string, string>>(() => ({ ...EMPTY_FORM }))

  const [openItemTabs, setOpenItemTabs] = useState<OpenItemTab[]>(readOpenItemTabs)
  const [visibleStatRows, setVisibleStatRows] = useState(1)
  const [visibleSpellRows, setVisibleSpellRows] = useState(1)
  const [visibleSocketRows, setVisibleSocketRows] = useState(1)
  const [visibleDamageRows, setVisibleDamageRows] = useState(1)
  const [sqlReviewOpen, setSqlReviewOpen] = useState(false)
  const [aiEditOpen, setAiEditOpen] = useState(false)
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
      window.localStorage.setItem(OPEN_ITEM_TABS_STORAGE_KEY, JSON.stringify(openItemTabs))
    } catch {
      /* storage unavailable */
    }
  }, [openItemTabs])

  const upsertOpenItemTab = (tab: OpenItemTab) => {
    setOpenItemTabs((prev) => {
      const existing = prev.find((t) => t.id === tab.id)
      if (!existing) return [...prev, tab]
      return prev.map((t) => (t.id === tab.id ? { ...t, ...tab } : t))
    })
  }

  useEffect(() => {
    if (selecting) return
    // eslint-disable-next-line @eslint-react/set-state-in-effect -- visible repeatable rows re-derive from each loaded/saved snapshot
    setVisibleStatRows(countActiveStats(snapshot))
    // eslint-disable-next-line @eslint-react/set-state-in-effect -- visible repeatable rows re-derive from each loaded/saved snapshot
    setVisibleSpellRows(countActiveSpells(snapshot))
    // eslint-disable-next-line @eslint-react/set-state-in-effect -- visible repeatable rows re-derive from each loaded/saved snapshot
    setVisibleSocketRows(countActiveSockets(snapshot))
    // eslint-disable-next-line @eslint-react/set-state-in-effect -- visible repeatable rows re-derive from each loaded/saved snapshot
    setVisibleDamageRows(countActiveDamages(snapshot))
  }, [snapshot, selecting])

  const updateField = (key: string, value: string) => {
    setForm((prev) => {
      const next = { ...prev, [key]: value }
      if (key === 'class' && prev.class !== value) {
        const allowed = SUBCLASS_BY_CLASS[value] ?? GENERIC_SUBCLASS
        if (!allowed.some((opt) => opt.value === prev.subclass)) {
          next.subclass = allowed[0]?.value ?? '0'
        }
      }
      return next
    })
  }

  const partialFromRow = (item: ItemTemplate | undefined, clearId = false): Record<string, string> => ({
    entry: clearId ? '' : String(item?.entry ?? ''),
    name: item?.name ?? '',
    description: item?.description ?? '',
    scriptname: item?.scriptname ?? '',
    displayid: item ? String(item.displayId) : '',
    class: item?.class_ ?? '',
    subclass: item?.subclass ?? '',
    quality: item?.quality ?? '',
    inventorytype: item?.inventorytype ?? '',
    material: item?.material ?? '',
    itemlevel: item ? String(item.itemlevel) : '',
    requiredlevel: item ? String(item.requiredlevel) : ''
  })

  const applyRowToForm = (item: ItemTemplate | undefined, clearId = false) => {
    const next = { ...EMPTY_FORM, ...partialFromRow(item, clearId) }
    setForm(next)
    setSnapshot(next)
  }

  const resetForm = () => {
    setForm({ ...EMPTY_FORM })
    setSnapshot({ ...EMPTY_FORM })
    setLoadedTableColumns(null)
  }

  // Best-effort: SkyFire keeps money loot/food/flags-custom/spell PPM chance
  // on item_template_addon; merge it when present so those fields (and the
  // header tooltip) see real values, without failing the load when the
  // auxiliary table/columns are unavailable on this DB.
  const mergeItemAddonRow = async (entryId: number, base: Record<string, string>) => {
    const addonQuery = buildItemAddonRowQuery(engine, entryId)
    if (!addonQuery) return base
    try {
      const addonRes = await executeQuery({
        query: addonQuery.sql,
        values: addonQuery.values,
        limit: 1,
        source: 'items'
      })
      if (addonRes.rows.length === 0) return base
      return { ...base, ...itemRowToFormValues(addonRes.columns, addonRes.rows[0], engine) }
    } catch {
      return base
    }
  }

  const loadRequestIdRef = useRef(0)

  const loadItemByEntry = async (entryId: number, previewRow?: ItemTemplate) => {
    const requestId = ++loadRequestIdRef.current
    setSelectedEntry(entryId)
    upsertOpenItemTab({
      id: String(entryId),
      entry: entryId,
      title: previewRow?.name?.trim() || String(entryId),
      quality: previewRow?.quality,
      displayId: previewRow?.displayId ?? null
    })
    if (previewRow) {
      applyRowToForm(previewRow, false)
    } else {
      const seed = { ...EMPTY_FORM, entry: String(entryId) }
      setForm(seed)
      setSnapshot(seed)
    }
    setSelecting(true)

    try {
      const fullQuery = buildItemFullRowQuery(engine, entryId)
      const result = await executeQuery({
        query: fullQuery.sql,
        values: fullQuery.values,
        limit: 1,
        orderBy: 'entry',
        source: 'items'
      })
      if (requestId !== loadRequestIdRef.current || result.rows.length !== 1) return
      setLoadedTableColumns(new Set(result.columns.map((c) => c.toLowerCase())))
      const fullRow = itemRowToFormValues(result.columns, result.rows[0], engine)
      const next = { ...EMPTY_FORM, ...fullRow, entry: String(entryId) }
      setForm(next)
      setSnapshot(next)
      upsertOpenItemTab({
        id: String(entryId),
        entry: entryId,
        title: fullRow.name?.trim() || String(entryId),
        quality: fullRow.quality,
        displayId: Number(fullRow.displayid) || null
      })
      const withAddon = await mergeItemAddonRow(entryId, next)
      if (requestId !== loadRequestIdRef.current) return
      if (withAddon !== next) {
        setForm(withAddon)
        setSnapshot(withAddon)
      }
    } catch {
      if (requestId !== loadRequestIdRef.current) return
      // The join-based full-row query can fail on DBs missing the auxiliary
      // tables (item_script_names/item_template_addon); retry with the plain
      // template row so stats/prices still load, else keep the partial row.
      try {
        const fallback = buildItemFallbackRowQuery(entryId)
        const res = await executeQuery({
          query: fallback.sql,
          values: fallback.values,
          limit: 1,
          source: 'items'
        })
        if (requestId !== loadRequestIdRef.current) return
        if (res.rows.length === 1) {
          setLoadedTableColumns(new Set(res.columns.map((c) => c.toLowerCase())))
          const fullRow = itemRowToFormValues(res.columns, res.rows[0], engine)
          const next = { ...EMPTY_FORM, ...fullRow, entry: String(entryId) }
          setForm(next)
          setSnapshot(next)
          upsertOpenItemTab({
            id: String(entryId),
            entry: entryId,
            title: fullRow.name?.trim() || String(entryId),
            quality: fullRow.quality,
            displayId: Number(fullRow.displayid) || null
          })
          const withAddon = await mergeItemAddonRow(entryId, next)
          if (requestId !== loadRequestIdRef.current) return
          if (withAddon !== next) {
            setForm(withAddon)
            setSnapshot(withAddon)
          }
        }
      } catch {
        // keep the partial row loaded from the listing when the full-row read fails
      }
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
    setVisibleStatRows((c) => Math.max(c, countActiveStats(nextForm)))
    setVisibleSpellRows((c) => Math.max(c, countActiveSpells(nextForm)))
    setVisibleSocketRows((c) => Math.max(c, countActiveSockets(nextForm)))
    setVisibleDamageRows((c) => Math.max(c, countActiveDamages(nextForm)))
    const normalizedTab = restoredTab === 'Item Template' ? 'Template' : restoredTab
    if (normalizedTab && (ITEM_TABS as ReadonlyArray<string>).includes(normalizedTab)) {
      setActiveTab(normalizedTab as ItemTab)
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
    entityType: 'item',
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
      setVisibleStatRows(countActiveStats(restored))
      setVisibleSpellRows(countActiveSpells(restored))
      setVisibleSocketRows(countActiveSockets(restored))
      setVisibleDamageRows(countActiveDamages(restored))
      upsertOpenItemTab({
        id: 'new',
        entry: null,
        title: restored.name?.trim() || t('itemEditor.newItem'),
        quality: restored.quality,
        displayId: Number(restored.displayid) || null
      })
      const restoredTab = stored.sourceTab === 'Item Template' ? 'Template' : stored.sourceTab
      if (restoredTab && (ITEM_TABS as ReadonlyArray<string>).includes(restoredTab)) {
        setActiveTab(restoredTab as ItemTab)
      }
    },
    onRevertToSnapshot: handleRevertToSnapshot,
    onClearUnsavedNew: handleClearUnsavedNew,
    onSelectExistingId: async (id) => {
      await loadItemByEntry(id)
    }
  })

  const duplicateRow = (item: ItemTemplate) => {
    lifecycle.navBlocker.requestDiscard(async () => {
      await lifecycle.flushBeforeEntitySwitch()
      lifecycle.beginDuplicateSession()
      setSelectedEntry(null)
      applyRowToForm(item, true)
      upsertOpenItemTab({
        id: 'new',
        entry: null,
        title: item.name?.trim() || t('itemEditor.newItem'),
        quality: item.quality,
        displayId: item.displayId ?? null
      })
      setSelecting(true)
      try {
        const result = await executeQuery({
          query: buildItemFullRowQuery(engine, item.entry).sql,
          values: [item.entry],
          limit: 1,
          orderBy: 'entry',
          source: 'items'
        })
        if (result.rows.length > 0) {
          setLoadedTableColumns(new Set(result.columns.map((c) => c.toLowerCase())))
          const mapped = itemRowToFormValues(result.columns, result.rows[0], engine)
          const merged = await mergeItemAddonRow(item.entry, { ...EMPTY_FORM, ...mapped })
          const duplicated = { ...merged, entry: '' }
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
    setOpenItemTabs((prev) => prev.filter((tab) => tab.id !== String(entry)))
    setTotalCount((count) => Math.max(0, count - 1))
    if (selectedEntry === entry) {
      setSelectedEntry(null)
      resetForm()
    }
  }

  const handleSelectItem = (item: ItemTemplate) => {
    lifecycle.navBlocker.requestDiscard(async () => {
      await lifecycle.flushBeforeEntitySwitch()
      await loadItemByEntry(item.entry, item)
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
    const tab = openItemTabs.find((t) => t.id === tabId)
    if (!tab || tab.entry === null) return
    const entry = tab.entry
    lifecycle.navBlocker.requestDiscard(async () => {
      await lifecycle.flushBeforeEntitySwitch()
      await loadItemByEntry(entry)
    })
  }

  const handleCloseOpenTab = (tabId: string) => {
    const remaining = openItemTabs.filter((t) => t.id !== tabId)
    if (tabId !== activeOpenTabId) {
      setOpenItemTabs(remaining)
      return
    }
    lifecycle.navBlocker.requestDiscard(async () => {
      await lifecycle.flushBeforeEntitySwitch()
      setOpenItemTabs(remaining)
      const next = remaining[remaining.length - 1]
      if (!next || next.entry === null) {
        setSelectedEntry(null)
        resetForm()
        return
      }
      await loadItemByEntry(next.entry)
    })
  }

  // Lookup entries for the auxiliary tabs, mirroring Truice (which reads the form fields):
  // Item/Prospecting/Milling loot & Looted From & Involved in default to the item entry;
  // Disenchant Loot defaults to the item's DisenchantID; Enchantment defaults to RandomProperty/RandomSuffix.
  const itemEntry = lookupEntryFrom(form.entry)
  const itemLookupEntry = itemEntry !== null && itemEntry > 0 ? itemEntry : selectedEntry
  const disenchantEntry = lookupEntryFrom(form.disenchantid)
  const disenchantLookupEntry = disenchantEntry !== null && disenchantEntry > 0 ? disenchantEntry : null
  const randomPropertyEntry = lookupEntryFrom(form.randomproperty)
  const randomSuffixEntry = lookupEntryFrom(form.randomsuffix)
  const enchantLookupEntry
    = randomPropertyEntry !== null && randomPropertyEntry > 0
      ? randomPropertyEntry
      : randomSuffixEntry !== null && randomSuffixEntry > 0
        ? randomSuffixEntry
        : null

  const [loadedTableColumns, setLoadedTableColumns] = useState<ReadonlySet<string> | null>(null)
  const fullSql = (buildItemFullSql(engine, form, loadedTableColumns))
  const batchSql = (buildItemBatchSql(engine, snapshot, form))

  // Default to batch UPDATE for existing records; creating a new one always
  // uses the full SQL (an UPDATE would not insert the missing row).
  const [sqlMode, setSqlMode] = useState<'full' | 'batch'>('batch')
  const [executingSql, setExecutingSql] = useState(false)
  const effectiveSqlMode = lifecycle.isUnsavedDuplicate ? 'full' : sqlMode
  const activeSql = effectiveSqlMode === 'full' ? fullSql : batchSql
  const namePreview = parseWowColorName(form.name)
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

  const hasConnection = activeConnection.connected

  useEffect(() => {
    let cancelled = false
    const build = iconBuildForEngine(engine)
    const formDisplayId = Number(form.displayid)
    const ids = [
      ...items.map((item) => Number(item.displayId)),
      ...(Number.isFinite(formDisplayId) && formDisplayId > 0 ? [formDisplayId] : [])
    ].filter((id) => Number.isFinite(id) && id > 0)

    if (ids.length === 0) {
      // No display ids on screen — leave any previously fetched icons cached.
      return undefined
    }

    void loadIcons(build, ids).then((urls) => {
      if (!cancelled) setIconUrls(urls)
    })

    return () => {
      cancelled = true
    }
  }, [items, engine, form.displayid])

  const orderByFromSortKey = (key: keyof ItemTemplate): ItemSearchFilters['orderBy'] => {
    switch (key) {
      case 'name':
        return 'name'
      case 'itemlevel':
        return 'ItemLevel'
      case 'requiredlevel':
        return 'RequiredLevel'
      case 'displayId':
        return 'displayid'
      default:
        return 'entry'
    }
  }

  const mapResultRows = (columns: Array<string>, rows: Array<Array<string | null>>): ItemTemplate[] =>
    rows.map((row) => {
      const record: Record<string, string> = {}
      for (let index = 0; index < columns.length; index += 1) {
        const cell = row[index]
        const val = cell === null || cell === undefined ? '' : String(cell)
        record[columns[index]] = val
        record[columns[index].toLowerCase()] = val
      }
      return {
        entry: Number(record.entry ?? 0),
        name: record.name ?? '',
        description: record.description ?? '',
        displayId: Number(record.displayid ?? 0),
        class_: record.class ?? '',
        subclass: record.subclass ?? '',
        quality: record.quality ?? record.Quality ?? '',
        inventorytype: record.inventorytype ?? record.InventoryType ?? '',
        material: record.material ?? record.Material ?? '',
        scriptname: record.scriptname ?? record.ScriptName ?? '',
        itemlevel: Number(record.itemlevel ?? record.ItemLevel ?? 0),
        requiredlevel: Number(record.requiredlevel ?? record.RequiredLevel ?? 0)
      }
    })

  const buildSearchFilters = (
    sortOverride?: { orderBy: ItemSearchFilters['orderBy'], direction: 'asc' | 'desc' }
  ): ItemSearchFilters => {
    const asNumber = (value: string): number | undefined => {
      const trimmed = value.trim()
      if (trimmed === '') return undefined
      const parsed = Number(trimmed)
      return Number.isNaN(parsed) ? undefined : parsed
    }
    return {
      entry: searchEntry.trim() || undefined,
      name: searchName.trim() || undefined,
      description: searchDescription.trim() || undefined,
      script: searchScript.trim() || undefined,
      classId: classFilter,
      subclass: subclassFilter,
      quality: qualityFilter,
      inventorytype: inventoryTypeFilter,
      displayid: displayIdFilter.trim() || undefined,
      itemLevelMin: asNumber(minItemLevel),
      itemLevelMax: asNumber(maxItemLevel),
      requiredLevelMin: asNumber(minRequiredLevel),
      scriptOnly: hasScript || undefined,
      hasDescription: hasDescription || undefined,
      orderBy: sortOverride?.orderBy ?? orderByFromSortKey(sortKey),
      direction: sortOverride?.direction ?? sortDir
    }
  }

  const runSearch = async (
    nextPage = 1,
    sortOverride?: { orderBy: ItemSearchFilters['orderBy'], direction: 'asc' | 'desc' },
    pageSizeOverride?: string,
    filtersOverride?: Partial<ItemSearchFilters>
  ) => {
    if (!hasConnection) {
      toast.error(t('templateSearch.states.noConnectionTitle'), {
        description: t('templateSearch.entities.items.noConnectionDescription')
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
      const pageFilters: ItemSearchFilters = { ...baseFilters, limit, offset }
      const rowsQuery = buildItemSearchQuery(engine, pageFilters)
      const countQuery = buildItemCountQuery(engine, baseFilters)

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

  const openItemFromRoute = useEffectEvent(async (entry: number) => {
    const runOpen = async () => {
      await lifecycle.flushBeforeEntitySwitch()
      const entryText = String(entry)
      setSearchEntry(entryText)
      setSearchName('')
      setSearchDescription('')
      setSearchScript('')
      await runSearch(1, { orderBy: 'entry', direction: 'asc' }, undefined, { entry: entryText })
      await loadItemByEntry(entry)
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
    void openItemFromRoute(routeEntry)
    void navigate({ to: '/items', search: {}, replace: true })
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
    void loadItemByEntry(entry)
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
    // The preserved-state write after a user selection re-triggers this
    // effect; don't reload the item that is already open.
    if (entry === selectedEntryRef.current) {
      restoredSelectionRanRef.current = true
      return
    }
    restoredSelectionRanRef.current = true
    loadRestoredSelection(entry)
  }, [hasConnection, preservedSearch, routeSearch.entry])

  let activeFilters = 0
  if (qualityFilter !== 'All') activeFilters += 1
  if (classFilter !== 'All') activeFilters += 1
  if (subclassFilter !== 'All') activeFilters += 1
  if (inventoryTypeFilter !== 'All') activeFilters += 1
  if (minItemLevel.trim() !== '') activeFilters += 1
  if (maxItemLevel.trim() !== '') activeFilters += 1
  if (minRequiredLevel.trim() !== '') activeFilters += 1
  if (displayIdFilter.trim() !== '') activeFilters += 1
  if (hasScript) activeFilters += 1
  if (hasDescription) activeFilters += 1

  const clearFilters = () => {
    setQualityFilter('All')
    setClassFilter('All')
    setSubclassFilter('All')
    setInventoryTypeFilter('All')
    setMinItemLevel('')
    setMaxItemLevel('')
    setMinRequiredLevel('')
    setDisplayIdFilter('')
    setHasScript(false)
    setHasDescription(false)
  }

  const splitOptionLabel = (label: string) => label.split(' — ')[1] ?? label

  // Re-run the search automatically when a filter changes (debounced),
  // mirroring the existing behavior of sort and page-size.
  const filtersKey = JSON.stringify([qualityFilter, classFilter, minItemLevel, maxItemLevel, minRequiredLevel, inventoryTypeFilter, subclassFilter, displayIdFilter, hasScript, hasDescription])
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

  const persistItemTableColumns = (visible: Array<ItemTableColumn>) => {
    try {
      const hidden = ALL_TABLE_COLUMNS.filter((col) => col.optional && !visible.some((c) => c.key === col.key)).map((col) => col.key)
      window.localStorage.setItem(
        ITEM_TABLE_COLUMNS_STORAGE_KEY,
        JSON.stringify({ hidden, order: visible.map((col) => col.key) })
      )
    } catch {
      /* storage unavailable */
    }
  }

  const addTableColumn = (column: ItemTableColumn) => {
    setVisibleTableColumns((prev) => {
      if (prev.some((c) => c.key === column.key)) return prev
      const next = [...prev, column]
      persistItemTableColumns(next)
      return next
    })
  }

  const hideTableColumn = (key: keyof ItemTemplate) => {
    setVisibleTableColumns((prev) => {
      const next = prev.filter((col) => col.key !== key)
      persistItemTableColumns(next)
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
      persistItemTableColumns(next)
      return next
    })
  }

  const toggleSort = (key: keyof ItemTemplate) => {
    const nextKey = key
    const nextDir = sortKey === key ? (sortDir === 'asc' ? 'desc' : 'asc') : 'asc'
    setSortKey(nextKey)
    setSortDir(nextDir)
    if (hasSearched) {
      void runSearch(1, { orderBy: orderByFromSortKey(nextKey), direction: nextDir })
    }
  }

  const hasField = (key: string) => isTemplateFieldVisible(engine, 'item_template', key)

  const handleApplyAiPatch = (patch: Record<string, string>) => {
    setForm((prev) => {
      const next = { ...prev, ...patch }
      setVisibleStatRows((rows) => Math.max(rows, countActiveStats(next)))
      setVisibleSpellRows((rows) => Math.max(rows, countActiveSpells(next)))
      setVisibleSocketRows((rows) => Math.max(rows, countActiveSockets(next)))
      setVisibleDamageRows((rows) => Math.max(rows, countActiveDamages(next)))
      return next
    })
  }

  const appConfig = useAppConfig()
  const showColumnNames = Boolean(appConfig.appearance?.showColumnNames)
  const aiEnabled = isAiChatAvailable(appConfig.ai)

  const noneHint = t('form.none')
  const fieldHelpers = createEntityFieldHelpers({
    form,
    snapshot,
    updateField,
    showColumnNames,
    defaultValues: EMPTY_FORM,
    defaultHints: {
      requiredspell: noneHint,
      disenchantid: noneHint,
      randomproperty: noneHint,
      randomsuffix: noneHint,
      socketbonus: noneHint,
      gemproperties: noneHint,
      itemset: noneHint,
      startquest: noneHint,
      pagetext: noneHint,
      area: noneHint,
      map: noneHint,
      holidayid: noneHint,
      requiredskill: noneHint,
      requiredreputationfaction: noneHint
    },
    clearLabel: t('bitmask.clear'),
    isFieldVisible: hasField,
    columnNameForKey: (key) => ITEM_COLUMN_NAMES[key] ?? key
  })

  const num = (
    key: string,
    label: string,
    cols = 1,
    allowFloat = false,
    help?: string,
    opts?: { stepper?: boolean }
  ) => fieldHelpers.num(key, label, cols, allowFloat, help ?? `item_template.${key}`, label, opts)

  const txt = (key: string, label: string, cols = 1, mono = false, help?: string) =>
    fieldHelpers.txt(key, label, cols, mono, help ?? `item_template.${key}`)

  const sel = (key: string, label: string, options: Array<{ value: string, label: string }>, help?: string) =>
    fieldHelpers.sel(key, label, options, help ?? `item_template.${key}`)

  const WOW_CLASS_COLORS_BY_BIT: Record<number, string> = {
    0: '#C79C6E',
    1: '#F58CBA',
    2: '#ABD473',
    3: '#FFF569',
    4: '#FFFFFF',
    5: '#C41F3B',
    6: '#0070DE',
    7: '#69CCF0',
    8: '#9482C9',
    9: '#00FF96',
    10: '#FF7D0A',
    11: '#A330C9',
    12: '#33937F'
  }

  const mask = (key: string, label: string, flags: BitmaskFlag[], title: string, cols = 2, help?: string) => {
    if (!hasField(key)) return null
    const entry = t(`fieldHelp.item_template.${key}`, { returnObjects: true }) as { flags?: Record<string, string> } | undefined
    const flagTexts = engineDefinesFlagField(engine, key as ItemFlagField)
      ? entry?.flags
      : undefined
    const enrichedFlags = flags.map((flag) => {
      const bit = flag.value > 0 ? Math.round(Math.log2(flag.value)) : -1
      return {
        ...flag,
        description: flagTexts?.[String(bit)] ?? flag.description,
        color: key === 'allowableclass' ? (WOW_CLASS_COLORS_BY_BIT[bit] ?? flag.color) : flag.color
      }
    })
    return fieldHelpers.mask(key, label, enrichedFlags, title, cols, help ?? `item_template.${key}`)
  }

  const idField = (key: string, label: string, opts?: { help?: string }) => {
    if (!hasField(key)) return null
    const dirty = (form[key] ?? '') !== (snapshot[key] ?? '')
    const isDefaultValue = (form[key] ?? '') === (EMPTY_FORM[key] ?? '')
    const control = key === 'requiredspell' || key.startsWith('spellid_')
      ? (
          <SpellIdField
            value={form[key] ?? ''}
            onChange={(next) => updateField(key, next)}
            ariaLabel={label}
            compact
          />
        )
      : key === 'disenchantid'
        ? (
            <ReferenceEntryField
              value={form[key] ?? ''}
              onChange={(next) => updateField(key, next)}
              ariaLabel={label}
            />
          )
        : key === 'requiredreputationfaction'
          ? (
              <FactionField
                value={form[key] ?? ''}
                onChange={(next) => updateField(key, next)}
                mode="reputation"
                ariaLabel={label}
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
        helpId={opts?.help ?? `item_template.${key}`}
        columnName={ITEM_COLUMN_NAMES[key] ?? key}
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

  const moneyField = (key: string, label: string, help?: string) => {
    const dirty = (form[key] ?? '') !== (snapshot[key] ?? '')
    return (
      <FormField
        key={key}
        label={label}
        helpId={help ?? `item_template.${key}`}
        columnName={ITEM_COLUMN_NAMES[key] ?? key}
        showColumnNames={showColumnNames}
        dirty={dirty}
        originalValue={snapshot[key] ?? null}
        onRevert={() => updateField(key, snapshot[key] ?? '')}
      >
        <MoneyField
          value={form[key] ?? '0'}
          onChange={(next) => updateField(key, next)}
          ariaLabel={label}
        />
      </FormField>
    )
  }

  const openTabsBar = (
    <OpenDocumentTabs
      className="min-w-0 flex-1 border-b-0 bg-transparent px-0 pt-0"
      ariaLabel={t('itemEditor.openDocuments')}
      activeId={activeOpenTabId}
      onSelect={handleSelectOpenTab}
      onClose={handleCloseOpenTab}
      closeLabel={(tab) => t('itemEditor.closeTab', { label: tab.label })}
      tabs={openItemTabs.map((tab) => {
        const isActiveTab = tab.id === activeOpenTabId
        const liveName = isActiveTab ? (form.name?.trim() || snapshot.name?.trim() || '') : ''
        const quality = isActiveTab ? form.quality : tab.quality
        return {
          id: tab.id,
          label: parseWowColorName(liveName || tab.title).text || tab.title,
          color: quality !== undefined && quality !== '' ? qualityColorFromValue(quality) : undefined,
          dirty: isActiveTab && (lifecycle.dirtyCount > 0 || lifecycle.isUnsavedDuplicate)
        }
      })}
    />
  )

  const itemHeader = (
    <div className="flex shrink-0 items-center justify-between gap-4 border-b border-line bg-surface px-4 py-3">
      <div className="flex min-w-0 items-center gap-4">
        <ItemTooltip itemData={form}>
          <ItemIcon
            displayId={form.displayid}
            build={iconBuildForEngine(engine)}
            fallbackUrl={form.displayid ? iconUrls[Number(form.displayid)] : undefined}
            size={80}
            draggable={false}
            style={{ borderColor: qualityColorFromValue(form.quality), boxShadow: `0 0 0 1.5px ${qualityColorFromValue(form.quality)}55` }}
            className="size-16 shrink-0 rounded-xl border bg-[#1E1030] object-cover"
          />
        </ItemTooltip>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2
              style={{ color: namePreview.color ?? qualityColorFromValue(form.quality) }}
              className="text-lg leading-6 font-semibold wrap-break-word"
              title={form.name}
            >
              {namePreview.text}
            </h2>
          </div>
          <MetaList className="mt-1">
            <MetaItem label={t('templateSearch.fields.entry')} value={form.entry} valueClassName="font-mono tabular-nums" />
            <MetaDivider />
            <MetaItem label={t('itemEditor.meta.class')} value={metaOptionLabel(defs.enumOptions('itemClass').length > 0 ? defs.enumOptions('itemClass') : CLASS_OPTIONS, form.class)} />
            <MetaDivider />
            <MetaItem label={t('itemEditor.meta.inventoryType')} value={metaOptionLabel(defs.enumOptions('itemInventoryType').length > 0 ? defs.enumOptions('itemInventoryType') : INVENTORY_TYPE_OPTIONS, form.inventorytype)} />
            <MetaDivider />
            <MetaItem label={t('itemEditor.meta.itemLevel')} value={form.itemlevel} valueClassName="tabular-nums" />
            <MetaDivider />
            <MetaItem label={t('itemEditor.meta.requiredLevel')} value={form.requiredlevel} valueClassName="tabular-nums" />
            <MetaDivider />
            <MetaItem
              label={t('itemEditor.meta.quality')}
              value={(
                <span style={{ color: qualityColorFromValue(form.quality) }}>
                  {defs.enumOptions('itemQuality').length > 0
                    ? metaOptionLabel(defs.enumOptions('itemQuality'), form.quality)
                    : qualityLabelFromValue(form.quality)}
                </span>
              )}
            />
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

  const damageTypeOptions = defs.enumOptions('damageType').length > 0
    ? defs.enumOptions('damageType')
    : defs.enumOptions('damageSchool')

  const isMop548 = iconBuildForEngine(engine) === '18414'
  const estimatedMopWeapon = !hasField('dmg_min1') && isMop548 && form.class === '2'
    ? estimateMopWeaponDamage({
        itemLevel: Number(form.itemlevel || 0),
        quality: Number(form.quality || 0),
        subclass: Number(form.subclass || 0),
        inventoryType: Number(form.inventorytype || 0),
        delayMs: Number(form.delay || 0),
        flagsExtra: Number(form.flagsextra || 0),
        dmgRange: Number(form.dmg_range || form.damagevariance || 0)
      })
    : null

  const estimatedMopArmor = !hasField('armor') && isMop548 && form.class === '4'
    ? estimateMopArmor({
        itemLevel: Number(form.itemlevel || 0),
        quality: Number(form.quality || 0),
        subclass: Number(form.subclass || 0),
        inventoryType: Number(form.inventorytype || 0)
      })
    : null

  const templatePanel = (
    <div className="flex items-start gap-3 p-3">
      <div className="grid min-w-0 flex-1 grid-cols-12 content-start gap-3">
        <EntitySection id="item-section-basic" title={t('itemEditor.sections.basic')} className="col-span-12">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {idField('entry', t('templateSearch.fields.entry'))}
            {idField('displayid', t('templateFields.displayId'))}
            <div className="col-span-2">{txt('name', t('templateSearch.fields.name'))}</div>
            <div className="col-span-2 sm:col-span-4">{txt('description', t('templateSearch.fields.description'))}</div>
            {sel('class', t('templateFields.class'), defs.enumOptions('itemClass'), 'item_template.class')}
            {sel('subclass', t('templateFields.subclass'), defs.hierarchicalOptions('itemSubclass', form.class).length > 0 ? defs.hierarchicalOptions('itemSubclass', form.class) : getSubclassOptions(form.class, form.subclass), 'item_template.subclass')}
            {sel('inventorytype', t('templateFields.inventoryType'), defs.enumOptions('itemInventoryType'), 'item_template.inventorytype')}
            {sel('quality', t('templateFields.quality'), defs.enumOptions('itemQuality'), 'item_template.quality')}
            {num('itemlevel', t('templateFields.itemLevel'), 1, false, 'item_template.itemlevel')}
            {sel('bonding', t('templateFields.bonding'), defs.enumOptions('itemBonding'), 'item_template.bonding')}
            {sel('material', t('templateFields.material'), defs.enumOptions('itemMaterial'))}
            {sel('sheath', t('templateFields.sheathType'), defs.enumOptions('itemSheath'))}
            {sel('totemcategory', t('templateFields.totemCategory'), TOTEM_CATEGORY_OPTIONS)}
            {idField('soundoverridesubclass', t('templateFields.soundOverrideSubclass'))}
            {num('buycount', t('templateFields.buyCount'))}
            {moneyField('buyprice', t('templateFields.buyPrice'))}
            {moneyField('sellprice', t('templateFields.sellPrice'), 'item_template.sellprice')}
            {num('maxcount', t('templateFields.maxCount'), 1, false, 'item_template.maxcount')}
            {num('stackable', t('templateFields.stackable'), 1, false, 'item_template.stackable')}
            {num('containerslots', t('templateFields.containerSlots'), 1, false, 'item_template.containerslots')}
            {moneyField('minmoneyloot', t('templateFields.minMoneyLoot'))}
            {moneyField('maxmoneyloot', t('templateFields.maxMoneyLoot'))}
            {isMop548 && idField('currencysubstitutionid', t('templateFields.currencySubstitutionId'))}
            {isMop548 && num('currencysubstitutioncount', t('templateFields.currencySubstitutionCount'))}
          </div>
        </EntitySection>

        <EntitySection id="item-section-requirements" title={t('itemEditor.sections.requirements')} className="col-span-12 2xl:col-span-6">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {num('requiredlevel', t('templateFields.requiredLevel'), 1, false, 'item_template.requiredlevel')}
            {idField('requiredskill', t('templateFields.requiredSkill'))}
            {num('requiredskillrank', t('templateFields.requiredSkillRank'))}
            {idField('requiredspell', t('templateFields.requiredSpell'))}
            {idField('requireddisenchantskill', t('templateFields.requiredDisenchantSkill'))}
            {idField('requiredhonorrank', t('templateFields.requiredHonorRank'))}
            {idField('requiredreputationfaction', t('templateFields.requiredReputationFaction'))}
            {num('requiredreputationrank', t('templateFields.requiredReputationRank'))}
            {idField('requiredcityrank', t('templateFields.requiredCityRank'))}
            {mask('allowableclass', t('templateFields.allowableClasses'), defs.bitmaskFlags('allowableClass'), 'Allowable Class')}
            {mask('allowablerace', t('templateFields.allowableRaces'), defs.bitmaskFlags('allowableRace'), 'Allowable Race')}
          </div>
        </EntitySection>

        <EntitySection id="item-section-misc" title={t('itemEditor.sections.misc')} className="col-span-12 2xl:col-span-6">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {idField('pagetext', t('templateFields.pageText'))}
            {sel('languageid', t('templateFields.language'), defs.enumOptions('itemLanguage'))}
            {sel('pagematerial', t('templateFields.pageMaterial'), defs.enumOptions('itemPageMaterial'))}
            {idField('disenchantid', t('templateFields.disenchantId'))}
            {num('duration', t('templateFields.duration'))}
            {sel('foodtype', t('templateFields.foodType'), defs.enumOptions('itemFoodType'))}
            {idField('area', t('templateFields.area'))}
            {idField('map', t('templateFields.map'))}
            {idField('bagfamily', t('templateFields.bagFamily'))}
            {idField('lockid', t('templateFields.lockId'))}
            {idField('startquest', t('templateFields.startQuest'))}
            {idField('verifiedbuild', t('templateFields.verifiedBuild'))}
            {idField('randomproperty', t('templateFields.randomProperty'))}
            {idField('randomsuffix', t('templateFields.randomSuffix'))}
            {txt('scriptname', t('templateFields.scriptName'), 2, true)}
            {mask('flags', t('templateFields.flags'), defs.bitmaskFlags('itemFlags'), 'Item Flags', 1, 'item_template.flags')}
            {mask('flagsextra', t('templateFields.flagsExtra'), defs.bitmaskFlags('itemFlagsExtra'), 'Item Flags Extra', 1, 'item_template.flagsextra')}
            {isMop548 && mask('flags3', t('templateFields.flags3'), defs.bitmaskFlags('itemFlags3'), t('templateFields.flags3'), 1, 'item_template.flags3')}
            {mask('flagscustom', t('templateFields.flagsCustom'), defs.bitmaskFlags('itemFlagsCustom'), 'Flags Custom', 1, 'item_template.flagscustom')}
            {idField('holidayid', t('templateFields.holidayId'))}
            {sel('itemlimitcategory', t('templateFields.itemLimitCategory'), defs.enumOptions('itemLimitCategory'))}
          </div>
        </EntitySection>

        {hasField('holy_res') && (
          <EntitySection id="item-section-resistances" title={t('itemEditor.sections.resistances')} className="col-span-12 xl:col-span-5">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {num('holy_res', t('templateFields.holyResistance'))}
              {num('fire_res', t('templateFields.fireResistance'))}
              {num('nature_res', t('templateFields.natureResistance'))}
              {num('frost_res', t('templateFields.frostResistance'))}
              {num('shadow_res', t('templateFields.shadowResistance'))}
              {num('arcane_res', t('templateFields.arcaneResistance'))}
            </div>
          </EntitySection>
        )}

        <EntitySection
          id="item-section-damage"
          title={t('itemEditor.sections.damage')}
          className={hasField('holy_res') ? 'col-span-12 xl:col-span-7' : 'col-span-12'}
        >
          <div className="flex flex-col gap-3">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {num('armor', t('templateFields.armor'))}
              {!hasField('armor') && estimatedMopArmor !== null && (
                <FormField label={t('templateFields.armor')} helpId="item_template.armor">
                  <TextField
                    size="sm"
                    readOnly
                    disabled
                    value={String(estimatedMopArmor)}
                    className="tabular-nums"
                  />
                </FormField>
              )}
              {num('block', t('templateFields.block'))}
              {num('delay', t('templateFields.delay'))}
              {num('rangedmodrange', t('templateFields.rangedModRange'))}
              {idField('ammo_type', t('templateFields.ammoType'))}
              {num('maxdurability', t('templateFields.maxDurability'))}
              {num('armordamagemodifier', t('templateFields.armorDamageModifier'))}
              {idField('scalingstatdistribution', t('templateFields.scalingStatDistribution'))}
              {num('scalingstatvalue', t('templateFields.scalingStatValue'))}
              {isMop548 && num('statscalingfactor', t('templateFields.statScalingFactor'), 1, true)}
              {isMop548 && num('unk430_1', t('templateFields.unk430_1'), 1, true)}
              {isMop548 && num('unk430_2', t('templateFields.unk430_2'), 1, true)}
              {num('statscount', t('templateFields.statsCount'))}
              {idField('itemset', t('templateFields.itemSet'))}
            </div>

            {hasField('dmg_min1') && (
              <RepeatableGroup
                count={visibleDamageRows}
                max={2}
                addLabel={t('itemEditor.addDamage', { defaultValue: 'Add damage' })}
                onAdd={() => setVisibleDamageRows((c) => Math.min(2, c + 1))}
                onReorder={(fromIndex, toIndex) => {
                  setForm((prev) => {
                    const slots = Array.from({ length: visibleDamageRows }, (_, i) => ({
                      type: prev[`dmg_type${i + 1}`] ?? '0',
                      min: prev[`dmg_min${i + 1}`] ?? '0',
                      max: prev[`dmg_max${i + 1}`] ?? '0'
                    }))
                    const [moved] = slots.splice(fromIndex, 1)
                    slots.splice(toIndex, 0, moved)
                    const next = { ...prev }
                    slots.forEach((slot, i) => {
                      next[`dmg_type${i + 1}`] = slot.type
                      next[`dmg_min${i + 1}`] = slot.min
                      next[`dmg_max${i + 1}`] = slot.max
                    })
                    return next
                  })
                }}
                onRemove={(index) => {
                  setForm((prev) => {
                    const next = { ...prev }
                    for (let i = index; i < visibleDamageRows - 1; i += 1) {
                      next[`dmg_type${i + 1}`] = prev[`dmg_type${i + 2}`] ?? '0'
                      next[`dmg_min${i + 1}`] = prev[`dmg_min${i + 2}`] ?? '0'
                      next[`dmg_max${i + 1}`] = prev[`dmg_max${i + 2}`] ?? '0'
                    }
                    next[`dmg_type${visibleDamageRows}`] = '0'
                    next[`dmg_min${visibleDamageRows}`] = '0'
                    next[`dmg_max${visibleDamageRows}`] = '0'
                    return next
                  })
                  setVisibleDamageRows((c) => Math.max(1, c - 1))
                }}
                showRemove={(index) =>
                  visibleDamageRows > 1
                  || (form[`dmg_type${index + 1}`] ?? '0') !== '0'
                  || (form[`dmg_min${index + 1}`] ?? '0') !== '0'
                  || (form[`dmg_max${index + 1}`] ?? '0') !== '0'}
                renderRow={(index) => {
                  const n = index + 1
                  return (
                    <div className="flex flex-wrap items-start gap-2 rounded-lg border border-line bg-(--input-background) p-2 pr-9">
                      <div className="min-w-40 flex-1">
                        {sel(
                          `dmg_type${n}`,
                          n === 1 ? t('templateFields.damageType1') : t('templateFields.damageType2'),
                          damageTypeOptions
                        )}
                      </div>
                      <div className="w-28">
                        {num(
                          `dmg_min${n}`,
                          n === 1 ? t('templateFields.minDamage1') : t('templateFields.minDamage2'),
                          1,
                          true
                        )}
                      </div>
                      <div className="w-28">
                        {num(
                          `dmg_max${n}`,
                          n === 1 ? t('templateFields.maxDamage1') : t('templateFields.maxDamage2'),
                          1,
                          true
                        )}
                      </div>
                    </div>
                  )
                }}
              />
            )}

            {!hasField('dmg_min1') && estimatedMopWeapon && (
              <div className="flex flex-col gap-1.5 rounded-lg border border-line bg-(--input-background) p-2.5">
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  <FormField label={t('templateFields.minDamage1')} helpId="item_template.dmg_min1">
                    <TextField
                      size="sm"
                      readOnly
                      disabled
                      value={String(estimatedMopWeapon.minDamage)}
                      className="tabular-nums"
                    />
                  </FormField>
                  <FormField label={t('templateFields.maxDamage1')} helpId="item_template.dmg_max1">
                    <TextField
                      size="sm"
                      readOnly
                      disabled
                      value={String(estimatedMopWeapon.maxDamage)}
                      className="tabular-nums"
                    />
                  </FormField>
                  <FormField label={t('itemEditor.weaponDpsLabel')}>
                    <TextField
                      size="sm"
                      readOnly
                      disabled
                      value={estimatedMopWeapon.dps.toFixed(1)}
                      className="tabular-nums"
                    />
                  </FormField>
                  <FormField label={t('itemEditor.weaponSpeedLabel')}>
                    <TextField
                      size="sm"
                      readOnly
                      disabled
                      value={estimatedMopWeapon.speed.toFixed(2)}
                      className="tabular-nums"
                    />
                  </FormField>
                </div>
                <p className="text-caption text-text-muted">
                  {t('itemEditor.derivedWeaponDamageHint')}
                </p>
              </div>
            )}
          </div>
        </EntitySection>

        <EntitySection id="item-section-sockets" title={t('itemEditor.sections.sockets')} className="col-span-12 xl:col-span-5">
          <div className="flex flex-col gap-2">
            <RepeatableGroup
              count={visibleSocketRows}
              max={3}
              addLabel={t('itemEditor.addSocket')}
              onAdd={() => setVisibleSocketRows((c) => Math.min(3, c + 1))}
              onReorder={(fromIndex, toIndex) => {
                setForm((prev) => {
                  const slots = Array.from({ length: visibleSocketRows }, (_, i) => ({
                    color: prev[`socketcolor_${i + 1}`] ?? '0',
                    content: prev[`socketcontent_${i + 1}`] ?? '0'
                  }))
                  const [moved] = slots.splice(fromIndex, 1)
                  slots.splice(toIndex, 0, moved)
                  const next = { ...prev }
                  slots.forEach((slot, i) => {
                    next[`socketcolor_${i + 1}`] = slot.color
                    next[`socketcontent_${i + 1}`] = slot.content
                  })
                  return next
                })
              }}
              onRemove={(index) => {
                setForm((prev) => {
                  const next = { ...prev }
                  for (let i = index; i < visibleSocketRows - 1; i += 1) {
                    next[`socketcolor_${i + 1}`] = prev[`socketcolor_${i + 2}`] ?? '0'
                    next[`socketcontent_${i + 1}`] = prev[`socketcontent_${i + 2}`] ?? '0'
                  }
                  next[`socketcolor_${visibleSocketRows}`] = '0'
                  next[`socketcontent_${visibleSocketRows}`] = '0'
                  return next
                })
                setVisibleSocketRows((c) => Math.max(1, c - 1))
              }}
              showRemove={(index) => visibleSocketRows > 1 || (form[`socketcolor_${index + 1}`] ?? '0') !== '0' || (form[`socketcontent_${index + 1}`] ?? '0') !== '0'}
              renderRow={(index) => {
                const n = index + 1
                return (
                  <div className="flex flex-wrap items-start gap-2 rounded-lg border border-line bg-(--input-background) p-2 pr-9">
                    <div className="min-w-40 flex-1">{sel(`socketcolor_${n}`, t('templateFields.socketNColor', { n }), defs.enumOptions('itemSocketColor'))}</div>
                    <div className="w-36">{num(`socketcontent_${n}`, t('templateFields.socketNContent', { n }))}</div>
                  </div>
                )
              }}
            />
            <div className="grid grid-cols-2 gap-2">
              {idField('socketbonus', t('templateFields.socketBonus'))}
              {idField('gemproperties', t('templateFields.gemProperties'))}
            </div>
          </div>
        </EntitySection>

        <EntitySection id="item-section-stats" title={t('itemEditor.sections.stats')} className="col-span-12 xl:col-span-7">
          <RepeatableGroup
            count={visibleStatRows}
            max={10}
            addLabel={t('itemEditor.addStat')}
            onAdd={() => setVisibleStatRows((c) => Math.min(10, c + 1))}
            onReorder={(fromIndex, toIndex) => {
              setForm((prev) => {
                const slots = Array.from({ length: visibleStatRows }, (_, i) => ({
                  type: prev[`stat_type${i + 1}`] ?? '0',
                  value: prev[`stat_value${i + 1}`] ?? '0',
                  unk1: prev[`stat_unk1_${i + 1}`] ?? '0',
                  unk2: prev[`stat_unk2_${i + 1}`] ?? '0'
                }))
                const [moved] = slots.splice(fromIndex, 1)
                slots.splice(toIndex, 0, moved)
                const next = { ...prev }
                slots.forEach((slot, i) => {
                  next[`stat_type${i + 1}`] = slot.type
                  next[`stat_value${i + 1}`] = slot.value
                  next[`stat_unk1_${i + 1}`] = slot.unk1
                  next[`stat_unk2_${i + 1}`] = slot.unk2
                })
                return next
              })
            }}
            onRemove={(index) => {
              setForm((prev) => {
                const next = { ...prev }
                for (let i = index; i < visibleStatRows - 1; i += 1) {
                  next[`stat_type${i + 1}`] = prev[`stat_type${i + 2}`] ?? '0'
                  next[`stat_value${i + 1}`] = prev[`stat_value${i + 2}`] ?? '0'
                  next[`stat_unk1_${i + 1}`] = prev[`stat_unk1_${i + 2}`] ?? '0'
                  next[`stat_unk2_${i + 1}`] = prev[`stat_unk2_${i + 2}`] ?? '0'
                }
                next[`stat_type${visibleStatRows}`] = '0'
                next[`stat_value${visibleStatRows}`] = '0'
                next[`stat_unk1_${visibleStatRows}`] = '0'
                next[`stat_unk2_${visibleStatRows}`] = '0'
                return next
              })
              setVisibleStatRows((c) => Math.max(1, c - 1))
            }}
            showRemove={(index) =>
              visibleStatRows > 1
              || (form[`stat_type${index + 1}`] ?? '0') !== '0'
              || (form[`stat_value${index + 1}`] ?? '0') !== '0'
              || (form[`stat_unk1_${index + 1}`] ?? '0') !== '0'
              || (form[`stat_unk2_${index + 1}`] ?? '0') !== '0'}
            renderRow={(index) => {
              const n = index + 1
              return (
                <div className="flex flex-wrap items-start gap-2 rounded-lg border border-line bg-(--input-background) p-2 pr-9">
                  <div className="min-w-44 flex-1">{sel(`stat_type${n}`, t('templateFields.statNType', { n }), defs.enumOptions('itemStatType'))}</div>
                  <div className="w-32">{num(`stat_value${n}`, t('templateFields.statNValue', { n }))}</div>
                  {isMop548 && (
                    <div className="w-28">{num(`stat_unk1_${n}`, t('templateFields.statAllocation'), 1, false, 'item_template.stat_unk1')}</div>
                  )}
                  {isMop548 && (
                    <div className="w-32">{num(`stat_unk2_${n}`, t('templateFields.statSocketCostMultiplier'), 1, true, 'item_template.stat_unk2')}</div>
                  )}
                </div>
              )
            }}
          />
        </EntitySection>

        <EntitySection id="item-section-spells" title={t('itemEditor.sections.spells')} className="col-span-12">
          <RepeatableGroup
            count={visibleSpellRows}
            max={5}
            addLabel={t('itemEditor.addSpell')}
            onAdd={() => setVisibleSpellRows((c) => Math.min(5, c + 1))}
            onReorder={(fromIndex, toIndex) => {
              setForm((prev) => {
                const slots = Array.from({ length: visibleSpellRows }, (_, i) => {
                  const col = SPELL_COLUMNS[i]
                  return {
                    id: prev[col.id] ?? '0',
                    trigger: prev[col.trigger] ?? '0',
                    charges: prev[col.charges] ?? '0',
                    ppmRate: prev[col.ppmRate] ?? '0',
                    cooldown: prev[col.cooldown] ?? '-1',
                    category: prev[col.category] ?? '0',
                    categoryCooldown: prev[col.categoryCooldown] ?? '-1'
                  }
                })
                const [moved] = slots.splice(fromIndex, 1)
                slots.splice(toIndex, 0, moved)
                const next = { ...prev }
                slots.forEach((slot, i) => {
                  const col = SPELL_COLUMNS[i]
                  next[col.id] = slot.id
                  next[col.trigger] = slot.trigger
                  next[col.charges] = slot.charges
                  next[col.ppmRate] = slot.ppmRate
                  next[col.cooldown] = slot.cooldown
                  next[col.category] = slot.category
                  next[col.categoryCooldown] = slot.categoryCooldown
                })
                return next
              })
            }}
            onRemove={(index) => {
              setForm((prev) => {
                const next = { ...prev }
                for (let i = index; i < visibleSpellRows - 1; i += 1) {
                  const dst = SPELL_COLUMNS[i]
                  const src = SPELL_COLUMNS[i + 1]
                  next[dst.id] = prev[src.id] ?? EMPTY_FORM[dst.id] ?? '0'
                  next[dst.trigger] = prev[src.trigger] ?? EMPTY_FORM[dst.trigger] ?? '0'
                  next[dst.charges] = prev[src.charges] ?? EMPTY_FORM[dst.charges] ?? '0'
                  next[dst.ppmRate] = prev[src.ppmRate] ?? EMPTY_FORM[dst.ppmRate] ?? '0'
                  next[dst.cooldown] = prev[src.cooldown] ?? EMPTY_FORM[dst.cooldown] ?? '0'
                  next[dst.category] = prev[src.category] ?? EMPTY_FORM[dst.category] ?? '0'
                  next[dst.categoryCooldown] = prev[src.categoryCooldown] ?? EMPTY_FORM[dst.categoryCooldown] ?? '0'
                }
                const last = SPELL_COLUMNS[visibleSpellRows - 1]
                next[last.id] = EMPTY_FORM[last.id] ?? '0'
                next[last.trigger] = EMPTY_FORM[last.trigger] ?? '0'
                next[last.charges] = EMPTY_FORM[last.charges] ?? '0'
                next[last.ppmRate] = EMPTY_FORM[last.ppmRate] ?? '0'
                next[last.cooldown] = EMPTY_FORM[last.cooldown] ?? '0'
                next[last.category] = EMPTY_FORM[last.category] ?? '0'
                next[last.categoryCooldown] = EMPTY_FORM[last.categoryCooldown] ?? '0'
                return next
              })
              setVisibleSpellRows((c) => Math.max(1, c - 1))
            }}
            showRemove={(index) => {
              const col = SPELL_COLUMNS[index]
              const keys = [col.id, col.trigger, col.charges, col.ppmRate, col.cooldown, col.category, col.categoryCooldown]
              return visibleSpellRows > 1 || keys.some((key) => (form[key] ?? EMPTY_FORM[key] ?? '0') !== (EMPTY_FORM[key] ?? '0'))
            }}
            renderRow={(index) => {
              const col = SPELL_COLUMNS[index]
              const n = index + 1
              return (
                <div className="flex flex-wrap items-start gap-2 rounded-lg border border-line bg-(--input-background) p-2 pr-9">
                  <div className="w-fit min-w-36 shrink-0">{idField(col.id, t('templateFields.spellNId', { n }))}</div>
                  <div className="w-52 shrink-0">{sel(col.trigger, t('templateFields.trigger'), defs.enumOptions('itemSpellTrigger'))}</div>
                  <div className="min-w-24 flex-1">{num(col.charges, t('templateFields.charges'))}</div>
                  <div className="min-w-24 flex-1">{num(col.ppmRate, t('templateFields.ppmRate'))}</div>
                  <div className="min-w-24 flex-1">{num(col.cooldown, t('templateFields.cooldown'))}</div>
                  <div className="min-w-24 flex-1">{num(col.category, t('templateFields.category'))}</div>
                  <div className="max-w-44 min-w-32 flex-1">{num(col.categoryCooldown, t('templateFields.categoryCooldown'))}</div>
                </div>
              )
            }}
          />
        </EntitySection>

      </div>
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
            entityType="item"
            mainSection={{
              tabId: 'item_template',
              table: 'item_template',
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

  const filtersPanel = (
    <>
      <section>
        <h3 className="mb-2 text-[11.5px] font-semibold tracking-wider text-text-muted uppercase">
          {t('templateSearch.filters.quality')}
        </h3>
        <div className="flex flex-wrap gap-1.5">
          <FilterChip type="button" onClick={() => setQualityFilter('All')} active={qualityFilter === 'All'}>
            {t('templateSearch.filters.all')}
          </FilterChip>
          {QUALITY_OPTIONS.map((q) => {
            const label = q.label.split(' — ')[1]
            const active = qualityFilter === q.value
            return (
              <FilterChip
                key={q.value}
                type="button"
                onClick={() => setQualityFilter(active ? 'All' : q.value)}
                active={active}
              >
                <span
                  className="size-2 rounded-full"
                  style={{ backgroundColor: qualityColorFromValue(q.value) }}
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
          {t('templateSearch.filters.class')}
        </h3>
        <div className="flex flex-wrap gap-1.5">
          <FilterChip
            type="button"
            onClick={() => {
              setClassFilter('All')
              setSubclassFilter('All')
            }}
            active={classFilter === 'All'}
          >
            {t('templateSearch.filters.all')}
          </FilterChip>
          {CLASS_OPTIONS.map((c) => {
            const label = c.label.split(' — ')[1]
            const active = classFilter === c.value
            return (
              <FilterChip
                key={c.value}
                type="button"
                onClick={() => {
                  const next = active ? 'All' : c.value
                  setClassFilter(next)
                  setSubclassFilter('All')
                }}
                active={active}
              >
                {label}
              </FilterChip>
            )
          })}
        </div>
      </section>

      <section>
        <h3 className="mb-2 text-[11.5px] font-semibold tracking-wider text-text-muted uppercase">
          {t('templateSearch.filters.subclass')}
        </h3>
        <SelectField
          value={subclassFilter}
          onValueChange={setSubclassFilter}
          options={[
            { value: 'All', label: t('templateSearch.filters.allSubclasses') },
            ...(classFilter !== 'All' ? (SUBCLASS_BY_CLASS[classFilter] ?? GENERIC_SUBCLASS) : [])
          ]}
          aria-label={t('templateSearch.filters.subclass')}
          matchTriggerWidth
          disabled={classFilter === 'All'}
        />
        <p className="mt-1.5 text-[11.5px] text-text-secondary">
          {classFilter === 'All'
            ? t('templateSearch.filters.subclassSelectClassHint')
            : t('templateSearch.filters.subclassSelectedHint')}
        </p>
      </section>

      <section>
        <h3 className="mb-2 text-[11.5px] font-semibold tracking-wider text-text-muted uppercase">
          {t('templateSearch.filters.inventoryType')}
        </h3>
        <div className="flex flex-wrap gap-1.5">
          <FilterChip type="button" onClick={() => setInventoryTypeFilter('All')} active={inventoryTypeFilter === 'All'}>
            {t('templateSearch.filters.all')}
          </FilterChip>
          {INVENTORY_TYPE_OPTIONS.map((slot) => {
            const label = slot.label.split(' — ')[1]
            const active = inventoryTypeFilter === slot.value
            return (
              <FilterChip
                key={slot.value}
                type="button"
                onClick={() => setInventoryTypeFilter(active ? 'All' : slot.value)}
                active={active}
              >
                {label}
              </FilterChip>
            )
          })}
        </div>
      </section>

      <section>
        <h3 className="mb-2 text-[11.5px] font-semibold tracking-wider text-text-muted uppercase">
          {t('templateSearch.filters.itemLevel')}
        </h3>
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="mb-1 block text-[11.5px] text-text-muted" htmlFor="item-ilvl-min">
              {t('templateSearch.filters.min')}
            </label>
            <NumberField
              id="item-ilvl-min"
              min={0}
              value={minItemLevel}
              onChange={(e) => setMinItemLevel(e.target.value)}
              placeholder={t('templateSearch.fields.entryPlaceholder', { example: '50' })}
              aria-label={t('templateSearch.filters.aria.minItemLevel')}
            />
          </div>
          <div>
            <label className="mb-1 block text-[11.5px] text-text-muted" htmlFor="item-ilvl-max">
              {t('templateSearch.filters.max')}
            </label>
            <NumberField
              id="item-ilvl-max"
              min={0}
              value={maxItemLevel}
              onChange={(e) => setMaxItemLevel(e.target.value)}
              placeholder={t('templateSearch.fields.entryPlaceholder', { example: '200' })}
              aria-label={t('templateSearch.filters.aria.maxItemLevel')}
            />
          </div>
        </div>
        <p className="mt-1.5 text-[11.5px] text-text-secondary">
          {t('templateSearch.filters.itemLevelHint')}
        </p>
      </section>

      <section>
        <h3 className="mb-2 text-[11.5px] font-semibold tracking-wider text-text-muted uppercase">
          {t('templateSearch.filters.minRequiredLevel')}
        </h3>
        <NumberField
          min={0}
          value={minRequiredLevel}
          onChange={(e) => setMinRequiredLevel(e.target.value)}
          placeholder={t('templateSearch.fields.entryPlaceholder', { example: '70' })}
          aria-label={t('templateSearch.filters.aria.minRequiredLevel')}
        />
        <p className="mt-1.5 text-[11.5px] text-text-secondary">
          {t('templateSearch.filters.minRequiredLevelHint')}
        </p>
      </section>

      <section>
        <h3 className="mb-2 text-[11.5px] font-semibold tracking-wider text-text-muted uppercase">
          {t('templateSearch.filters.displayId')}
        </h3>
        <TextField
          value={displayIdFilter}
          onChange={(e) => setDisplayIdFilter(e.target.value)}
          placeholder={t('templateSearch.fields.entryPlaceholder', { example: '4970' })}
          aria-label={t('templateSearch.filters.aria.displayId')}
        />
        <p className="mt-1.5 text-[11.5px] text-text-secondary">
          {t('templateSearch.filters.displayIdHint')}
        </p>
      </section>

      <section>
        <h3 className="mb-2 text-[11.5px] font-semibold tracking-wider text-text-muted uppercase">
          {t('templateSearch.filters.presence')}
        </h3>
        <div className="flex flex-col gap-2">
          <Checkbox.Root
            checked={hasScript}
            onCheckedChange={(checked) => setHasScript(checked === true)}
          >
            <Checkbox.Label className="text-body">{t('templateSearch.filters.scriptOnly')}</Checkbox.Label>
          </Checkbox.Root>
          <Checkbox.Root
            checked={hasDescription}
            onCheckedChange={(checked) => setHasDescription(checked === true)}
          >
            <Checkbox.Label className="text-body">{t('templateSearch.filters.hasDescription')}</Checkbox.Label>
          </Checkbox.Root>
        </div>
        <p className="mt-1.5 text-[11.5px] text-text-secondary">
          {t('templateSearch.filters.scriptOrDescHint')}
        </p>
      </section>
    </>
  )

  const selectItemFromTable = (item: ItemTemplate) => {
    void handleSelectItem(item)
  }

  const renderItemTableCell = (columnKey: keyof ItemTemplate, item: ItemTemplate) => {
    const { text: displayName, color: escapeColor } = parseWowColorName(item.name)
    const nameColor = escapeColor ?? qualityColorFromValue(item.quality)
    switch (columnKey) {
      case 'entry':
        return <td className="px-3 py-2 text-center font-mono whitespace-nowrap text-accent tabular-nums">{item.entry}</td>
      case 'name':
        return (
          <td className="w-full min-w-48 px-3 py-2 text-left font-medium" style={{ color: nameColor }} title={escapeColor ? displayName : `${displayName} (${qualityLabelFromValue(item.quality)})`}>
            {displayName}
          </td>
        )
      case 'displayId':
        return <td className="px-3 py-2 text-center whitespace-nowrap text-fg-secondary tabular-nums">{item.displayId}</td>
      case 'class_':
        return (
          <td className="px-3 py-2 text-center whitespace-nowrap text-fg-secondary">
            {defs.enumOptions('itemClass').length > 0
              ? metaOptionLabel(defs.enumOptions('itemClass'), item.class_)
              : classLabelFromValue(item.class_)}
          </td>
        )
      case 'subclass':
        return (
          <td className="px-3 py-2 text-center whitespace-nowrap text-fg-secondary" title={`${item.class_} / ${item.subclass}`}>
            {defs.hierarchicalOptions('itemSubclass', item.class_).length > 0
              ? metaOptionLabel(defs.hierarchicalOptions('itemSubclass', item.class_), item.subclass)
              : subclassLabelFromValue(item.class_, item.subclass)}
          </td>
        )
      case 'quality':
        return (
          <td className="px-3 py-2 text-center whitespace-nowrap" style={{ color: qualityColorFromValue(item.quality) }}>
            {defs.enumOptions('itemQuality').length > 0
              ? metaOptionLabel(defs.enumOptions('itemQuality'), item.quality)
              : qualityLabelFromValue(item.quality)}
          </td>
        )
      case 'inventorytype':
        return (
          <td className="px-3 py-2 text-center whitespace-nowrap text-fg-secondary">
            {defs.enumOptions('itemInventoryType').length > 0
              ? metaOptionLabel(defs.enumOptions('itemInventoryType'), item.inventorytype)
              : splitOptionLabel(INVENTORY_TYPE_OPTIONS.find((o) => o.value === item.inventorytype)?.label ?? item.inventorytype)}
          </td>
        )
      case 'itemlevel':
        return <td className="px-3 py-2 text-center whitespace-nowrap text-fg-secondary tabular-nums">{item.itemlevel}</td>
      case 'requiredlevel':
        return <td className="px-3 py-2 text-center whitespace-nowrap text-fg-secondary tabular-nums">{item.requiredlevel}</td>
      default:
        return <td className="px-3 py-2 text-center whitespace-nowrap text-fg-secondary tabular-nums">{String(item[columnKey] ?? '')}</td>
    }
  }

  const renderItemTableRow = (item: ItemTemplate) => {
    const isSelected = item.entry === selectedEntry
    return (
      <tr
        key={item.entry}
        onClick={() => selectItemFromTable(item)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault()
            selectItemFromTable(item)
          }
        }}
        tabIndex={0}
        className={cn(
          'cursor-pointer border-b border-[color-mix(in_srgb,var(--input-border-color)_55%,transparent)] transition-colors last:border-0',
          isSelected ? 'bg-[color-mix(in_srgb,var(--color-text-secondary)_14%,transparent)]' : 'hover:bg-(--input-background)'
        )}
      >
        <td className="p-2 text-center align-middle">
          <ItemTooltip entry={item.entry}>
            <ItemIcon displayId={item.displayId} build={iconBuildForEngine(engine)} fallbackUrl={iconUrls[item.displayId]} />
          </ItemTooltip>
        </td>
        {visibleTableColumns.map((col) => (
          <React.Fragment key={col.key}>{renderItemTableCell(col.key, item)}</React.Fragment>
        ))}
        <td className="px-3 py-2 text-center" onClick={(event) => event.stopPropagation()}>
          <RowActionsMenu
            table="item_template"
            whereColumn="entry"
            id={item.entry}
            onEdit={() => selectItemFromTable(item)}
            onDuplicate={() => duplicateRow(item)}
            onResetForm={resetForm}
            onDeleted={() => removeRow(item.entry)}
          />
        </td>
      </tr>
    )
  }

  const tableView = (
    <div className="flex h-full min-h-0 flex-1 flex-col">
      <EntityResultsTable
        tableAriaLabel={t('templateSearch.entities.items.tableLabel')}
        containerClassName="flex min-h-0 flex-1 flex-col"
        leadingHeader={(
          <th scope="col" className="w-14 px-2">
            <span className="sr-only">Icon</span>
          </th>
        )}
        columns={visibleTableColumns.map((col) => ({
          key: col.key,
          label: col.label,
          headerClassName: col.key === 'name' ? 'w-full min-w-48 text-left' : 'text-center whitespace-nowrap'
        }))}
        draggableColumns
        onColumnReorder={moveTableColumn}
        toggleableColumns={ALL_TABLE_COLUMNS.filter((col) => col.optional).map((col) => ({
          key: col.key,
          label: col.label,
          visible: visibleTableColumns.some((c) => c.key === col.key)
        }))}
        onToggleColumn={(key, visible) => {
          const column = ALL_TABLE_COLUMNS.find((col) => col.key === key)
          if (!column) return
          if (visible) addTableColumn(column)
          else hideTableColumn(key)
        }}
        skeletonColumns={[{ width: 'size-9', cellClassName: 'p-2 text-center align-middle' }, ...visibleTableColumns.map((col) => ({ width: col.key === 'name' ? 'w-48' : 'w-24', cellClassName: 'px-3 py-2' }))]}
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
        initialTitle={t('templateSearch.entities.items.emptyTitle')}
        initialDescription={t('templateSearch.states.searchToSeeResults')}
        noResultsText={t('templateSearch.entities.items.noResults')}
        renderRow={renderItemTableRow}
      />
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
          <span>{t('templateSearch.entities.items.tableLabel')}</span>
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
            onClick={() => setAiEditOpen(true)}
          >
            <SparklesIcon className="size-3.5 text-accent" aria-hidden="true" />
            <span>{t('aiChat.button')}</span>
          </Button>
        )}
      </div>
      {!searchCollapsed && (
        <section aria-label={t('templateSearch.entities.items.tableLabel')} className="shrink-0 border-b border-line bg-surface px-3 py-2">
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
                placeholder={t('templateSearch.fields.entryPlaceholder', { example: '24556' })}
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
                placeholder={t('templateSearch.entities.items.namePlaceholder')}
                className="h-8"
              />
            </div>
            <div className="flex min-w-45 flex-[1.2] flex-col gap-1.5">
              <label htmlFor="search-description" className="text-body font-medium text-text-muted">{t('templateSearch.fields.description')}</label>
              <TextField
                id="search-description"
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    void runSearch(1)
                  }
                }}
                value={searchDescription}
                onChange={(e) => setSearchDescription(e.target.value)}
                placeholder={t('templateSearch.entities.items.descriptionPlaceholder')}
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
                placeholder={t('templateSearch.fields.scriptNamePlaceholder', { example: 'item_gloves_dreadweave' })}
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
            description={t('templateSearch.entities.items.drawerDescription')}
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
                          {itemHeader}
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
                          <Tabs.Root value={activeTab} onValueChange={(v) => setActiveTab(v as ItemTab)} className="flex min-h-0 min-w-0 flex-col">
                            <Tabs.List variant="line" className="border-b border-line bg-surface px-3">
                              {ITEM_TABS.map((tab) => (
                                <React.Fragment key={tab}>
                                  {(tab === 'Enchantment' || tab === 'Looted From' || tab === 'Locales') && (
                                    <span aria-hidden="true" className="mx-1.5 h-5 w-px shrink-0 self-center bg-line" />
                                  )}
                                  <Tabs.Item value={tab} className="h-10 shrink-0 px-3 text-body data-[state=active]:text-accent">
                                    <span className="inline-flex items-center gap-1.5">
                                      <span>{t(`itemEditor.tabs.${tab}`, { defaultValue: tab })}</span>

                                    </span>
                                  </Tabs.Item>
                                </React.Fragment>
                              ))}
                              <Tabs.Indicator variant="bottom" thickness={2} />
                            </Tabs.List>
                            <div data-scrollable data-scrollbar-theme="thin">
                              <Tabs.Panel value="Template" className="mt-0">
                                {templatePanel}
                              </Tabs.Panel>
                              <Tabs.Panel value="Item Loot" keepMounted className="mt-0">
                                <ItemLootTab
                                  key={`item-loot-${itemLookupEntry ?? 'none'}-${lifecycle.discardNonce}`}
                                  entry={{ value: itemLookupEntry, label: 'Item Entry' }}
                                  title={t('itemEditor.lootTitles.item')}
                                  description={t('itemEditor.lootDescriptions.item')}
                                  feedback="item_loot_template"
                                />
                              </Tabs.Panel>

                              <Tabs.Panel value="Disenchant Loot" keepMounted className="mt-0">
                                <ItemLootTab
                                  key={`disenchant-loot-${disenchantLookupEntry ?? 'none'}-${lifecycle.discardNonce}`}
                                  entry={{ value: disenchantLookupEntry, label: 'Disenchant ID' }}
                                  title={t('itemEditor.lootTitles.disenchant')}
                                  description={t('itemEditor.lootDescriptions.disenchant')}
                                  feedback="disenchant_loot_template"
                                />
                              </Tabs.Panel>

                              <Tabs.Panel value="Prospecting Loot" keepMounted className="mt-0">
                                <ItemLootTab
                                  key={`prospecting-loot-${itemLookupEntry ?? 'none'}-${lifecycle.discardNonce}`}
                                  entry={{ value: itemLookupEntry, label: 'Item Entry (ore)' }}
                                  title={t('itemEditor.lootTitles.prospecting')}
                                  description={t('itemEditor.lootDescriptions.prospecting')}
                                  feedback="prospecting_loot_template"
                                />
                              </Tabs.Panel>

                              <Tabs.Panel value="Milling Loot" keepMounted className="mt-0">
                                <ItemLootTab
                                  key={`milling-loot-${itemLookupEntry ?? 'none'}-${lifecycle.discardNonce}`}
                                  entry={{ value: itemLookupEntry, label: 'Item Entry (herb)' }}
                                  title={t('itemEditor.lootTitles.milling')}
                                  description={t('itemEditor.lootDescriptions.milling')}
                                  feedback="milling_loot_template"
                                />
                              </Tabs.Panel>

                              <Tabs.Panel value="Reference Loot" keepMounted className="mt-0">
                                <ItemLootTab
                                  key={`reference-loot-${lifecycle.discardNonce}`}
                                  entry={{ value: null, label: 'Reference ID' }}
                                  title={t('itemEditor.lootTitles.reference')}
                                  description={t('itemEditor.lootDescriptions.reference')}
                                  feedback="reference_loot_template"
                                  editableEntry
                                />
                              </Tabs.Panel>

                              <Tabs.Panel value="Enchantment" className="mt-0">
                                <EnchantmentTab defaultEntry={enchantLookupEntry} />
                              </Tabs.Panel>

                              <Tabs.Panel value="Looted From" className="mt-0">
                                <LootedFromTab itemEntry={itemLookupEntry} />
                              </Tabs.Panel>

                              <Tabs.Panel value="Sold By" className="mt-0">
                                <SoldByTab itemEntry={itemLookupEntry} />
                              </Tabs.Panel>

                              <Tabs.Panel value="Involved in" className="mt-0">
                                <InvolvedInTab itemEntry={itemLookupEntry} />
                              </Tabs.Panel>

                              <Tabs.Panel value="Locales" keepMounted className="mt-0">
                                <LocalesItemTab
                                  key={`item-locales-${itemLookupEntry ?? 'none'}-${lifecycle.discardNonce}`}
                                  itemEntry={itemLookupEntry}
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
        open={aiEditOpen}
        onOpenChange={setAiEditOpen}
        entityType="item"
        hasRecord={hasRecord}
        entityId={form.entry}
        entityTitle={form.name}
        engine={engine}
        currentForm={form}
        onApplyPatch={handleApplyAiPatch}
        onSelectRecord={async (id) => {
          await loadItemByEntry(id)
        }}
        renderPreview={(beforeForm, afterForm) => (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <span className="text-xs font-medium text-text-muted">{t('aiChat.beforePreview')}</span>
              <div className="rounded-lg border border-line bg-(--input-background)/40 p-2.5">
                <LiveItemPreview itemData={beforeForm} />
              </div>
            </div>
            <div className="flex flex-col gap-1.5">
              <span className="text-xs font-medium text-accent">{t('aiChat.afterPreview')}</span>
              <div className="rounded-lg border border-accent/40 bg-(--input-background)/40 p-2.5">
                <LiveItemPreview itemData={afterForm} />
              </div>
            </div>
          </div>
        )}
      />
      <UnsavedChangesAlert
        open={lifecycle.navBlocker.open}
        onOpenChange={lifecycle.navBlocker.setOpen}
        onConfirm={() => void lifecycle.navBlocker.confirmDiscard()}
      />
    </Scrollable>
  )
}
