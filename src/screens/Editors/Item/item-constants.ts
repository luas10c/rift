import type { EntityColumnDef } from '#/components/EntityEditor'
import type { TableSkeletonColumn } from '#/components/TableSkeleton'

export const TOTEM_CATEGORY_OPTIONS = [
  { value: '0', label: '0 — None' },
  { value: '2', label: '2 — Earth Totem' },
  { value: '3', label: '3 — Air Totem' },
  { value: '4', label: '4 — Fire Totem' },
  { value: '5', label: '5 — Water Totem' },
  { value: '6', label: '6 — Runed Copper Rod' },
  { value: '7', label: '7 — Runed Silver Rod' },
  { value: '8', label: '8 — Runed Golden Rod' },
  { value: '9', label: '9 — Runed Truesilver Rod' },
  { value: '10', label: '10 — Runed Arcanite Rod' },
  { value: '12', label: '12 — Philosopher\'s Stone' },
  { value: '14', label: '14 — Arclight Spanner' },
  { value: '16', label: '16 — Skewer' },
  { value: '17', label: '17 — Jeweler\'s Kit' },
  { value: '18', label: '18 — Runed Eternium Rod' },
  { value: '19', label: '19 — Runed Eternium Rod' },
  { value: '21', label: '21 — Master Totem' },
  { value: '38', label: '38 — Runed Fel Iron Rod' },
  { value: '39', label: '39 — Runed Adamantite Rod' },
  { value: '40', label: '40 — Runed Titanium Rod' },
  { value: '41', label: '41 — Virtuoso Inking Set' },
  { value: '101', label: '101 — Runed Azurite Rod' },
  { value: '161', label: '161 — Gnomish Army Knife' },
  { value: '162', label: '162 — Blacksmith Hammer' },
  { value: '165', label: '165 — Mining Pick' },
  { value: '166', label: '166 — Skinning Knife' },
  { value: '167', label: '167 — Hammer Pick' },
  { value: '168', label: '168 — Bladed Pickaxe' },
  { value: '169', label: '169 — Flint and Tinder' }
]

export const ITEM_LIMIT_CATEGORY_OPTIONS = [
  { value: '0', label: '0 — None' },
  { value: '3', label: '3 — Healthstone' },
  { value: '10', label: '10 — Mana Gem' }
]

export const SPELL_COLUMNS = Array.from({ length: 5 }, (_, i) => i + 1).map((index) => ({
  index,
  id: `spellid_${index}`,
  trigger: `spelltrigger_${index}`,
  charges: `spellcharges_${index}`,
  ppmRate: `spellppmrate_${index}`,
  cooldown: `spellcooldown_${index}`,
  category: `spellcategory_${index}`,
  categoryCooldown: `spellcategorycooldown_${index}`
}))

export interface ItemTemplate {
  entry: number
  name: string
  description: string
  displayId: number
  class_: string
  subclass: string
  quality: string
  inventorytype: string
  material: string
  scriptname: string
  itemlevel: number
  requiredlevel: number
}

export const EMPTY_ITEM_FORM: Record<string, string> = (() => {
  const v: Record<string, string> = {}
  const zeroKeys = [
    'soundoverridesubclass',
    'material',
    'sheath',
    'randomproperty',
    'randomsuffix',
    'quality',
    'inventorytype',
    'totemcategory',
    'buyprice',
    'sellprice',
    'buycount',
    'minmoneyloot',
    'maxmoneyloot',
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
    'flagscustom',
    'holidayid',
    'itemlimitcategory',
    'class',
    'subclass'
  ]
  for (const key of zeroKeys) v[key] = '0'
  v.entry = ''
  v.name = ''
  v.description = ''
  v.scriptname = ''
  v.displayid = ''
  v.itemlevel = ''
  v.requiredlevel = ''
  v.stackable = '1'
  v.maxcount = '1'
  for (let i = 1; i <= 10; i++) {
    v[`stat_type${i}`] = '0'
    v[`stat_value${i}`] = '0'
  }
  for (let i = 1; i <= 5; i++) {
    v[`spellid_${i}`] = '0'
    v[`spelltrigger_${i}`] = '0'
    v[`spellcharges_${i}`] = '0'
    v[`spellppmrate_${i}`] = '0'
    v[`spellcooldown_${i}`] = '0'
    v[`spellcategory_${i}`] = '0'
    v[`spellcategorycooldown_${i}`] = '0'
  }
  return v
})()

export type ItemSortKey = keyof ItemTemplate

export const ITEM_COLUMNS: Array<EntityColumnDef<ItemSortKey>> = [
  { key: 'entry', label: 'Entry', labelKey: 'search.table.columns.entry' },
  { key: 'name', label: 'Name', labelKey: 'search.table.columns.name' },
  { key: 'displayId', label: 'DisplayID', labelKey: 'search.table.columns.displayId' },
  { key: 'class_', label: 'Class', labelKey: 'search.table.columns.class' },
  { key: 'subclass', label: 'Subclass', labelKey: 'search.table.columns.subclass' },
  { key: 'itemlevel', label: 'ItemLevel', labelKey: 'search.table.columns.itemLevel' },
  { key: 'requiredlevel', label: 'RequiredLevel', labelKey: 'search.table.columns.requiredLevel' }
]

export const ITEM_SKELETON_COLUMNS: Array<TableSkeletonColumn> = [
  { width: 'size-8', height: 'size-8', rounded: 'md', align: 'center', cellClassName: 'p-2 text-center align-middle' },
  { width: 'w-14', cellClassName: 'px-4 py-2.5' },
  { width: ['w-44', 'w-32', 'w-56', 'w-40', 'w-48'], cellClassName: 'px-4 py-2.5' },
  { width: 'w-12', cellClassName: 'px-4 py-2.5' },
  { width: 'w-16', cellClassName: 'px-4 py-2.5' },
  { width: 'w-20', cellClassName: 'px-4 py-2.5' },
  { width: 'w-8', cellClassName: 'px-4 py-2.5' },
  { width: 'w-8', cellClassName: 'px-4 py-2.5' },
  { width: 'size-6', height: 'size-6', rounded: 'md', align: 'center', cellClassName: 'px-3 py-2.5 text-center' }
]

export type ItemTab =
  | 'Item Template'
  | 'Item Loot'
  | 'Disenchant Loot'
  | 'Prospecting Loot'
  | 'Milling Loot'
  | 'Reference Loot'
  | 'Enchantment'
  | 'Looted From'
  | 'Involved in'

export const ITEM_TABS: ReadonlyArray<ItemTab> = [
  'Item Template',
  'Item Loot',
  'Disenchant Loot',
  'Prospecting Loot',
  'Milling Loot',
  'Reference Loot',
  'Enchantment',
  'Looted From',
  'Involved in'
]
