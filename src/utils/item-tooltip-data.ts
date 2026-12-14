import { i18n } from '#/i18n'
import { executeQuery } from '#/bridge/database'
import { getItemSetPieces, isTauriRuntime } from '#/bridge/resources'
import {
  acquireEnchantment,
  acquireItemNameDescription,
  acquireItemSet,
  acquireSpell,
  releaseEnchantment,
  releaseItemNameDescription,
  releaseItemSet,
  releaseSpell,
  resetDbcCaches
} from '#/state/dbc-records'
import {
  buildItemAddonRowQuery,
  buildItemFallbackRowQuery,
  buildItemFullRowQuery,
  iconBuildForEngine,
  itemRowToFormValues,
  resolveEngineDefinitions,
  type EngineId
} from '#/engines'
import { getEngineSpec } from '#/engines/registry'
import { subscribeDatabaseMutations } from '#/state/database-mutations'
import { subclassLabelFromValue } from '#/utils/item-subclasses'

export type ItemTooltipWeaponData = {
  minDamage: number
  maxDamage: number
  damageType: string
  speed: string
  dps: string
  secondaryDamage?: {
    min: number
    max: number
    type: string
  }
}

export type ItemTooltipStat = {
  text: string
  isRating?: boolean
}

export type ItemTooltipSocket = {
  type: 'meta' | 'red' | 'yellow' | 'blue' | 'prismatic'
  color: string
  label: string
}

export type ItemTooltipSpell = {
  spellId: number
  trigger: string
  triggerType: number
  charges: number
  cooldown: number
  text: string
  spellName?: string
  resolvedDescription?: string | null
}

export type ItemTooltipSellPrice = {
  gold: number
  silver: number
  copper: number
}

export type ItemTooltipI18nMeta = {
  bondingKey?: string
  uniqueKey?: 'unique' | 'uniqueEquipped'
  containerSlots?: number
  slotId?: number
  classId?: string
  subclassId?: string
  weaponDamageTypeId?: number
  secondaryDamageTypeId?: number
  armor?: number
  block?: number
  primaryStats?: Array<{ statType: number, value: number }>
  secondaryStats?: Array<{ statType: number, value: number }>
  resistances?: Array<{ key: string, value: number }>
  allowableClassMasks?: number[]
  allowableRaceMasks?: number[]
  requiredSkillId?: number
  requiredSkillRank?: number
  itemSetId?: number
}

export type ItemTooltipData = {
  entry: number
  displayId?: number
  name: string
  qualityColor: string
  isHeroic: boolean
  isHeroicWarforged?: boolean
  nameDescription?: string | null
  nameDescriptionColor?: string | null
  itemLevel: number
  bondingText: string | null
  uniqueText: string | null
  slotText: string | null
  subtypeText: string | null
  containerSlotsText: string | null
  weapon: ItemTooltipWeaponData | null
  armorText: string | null
  blockText: string | null
  primaryStats: ItemTooltipStat[]
  secondaryStats: ItemTooltipStat[]
  resistances: string[]
  sockets: ItemTooltipSocket[]
  socketBonusId?: number
  socketBonusText?: string | null
  socketBonus?: string | null
  durability?: number
  durabilityText: string | null
  allowableClasses: string | null
  allowableRaces: string | null
  requiredLevel: number | null
  requiredSkill: string | null
  spells: ItemTooltipSpell[]
  description: string | null
  itemSet: string | null
  itemSetName?: string | null
  itemSetPieces?: Array<{ entry: number, name: string }> | null
  sellPrice: ItemTooltipSellPrice | null
  noSellPrice: boolean
  i18n?: ItemTooltipI18nMeta
}

export const QUALITY_COLORS: Record<string, string> = {
  '0': '#9D9D9D',
  '1': '#FFFFFF',
  '2': '#1EFF00',
  '3': '#0070DD',
  '4': '#A335EE',
  '5': '#FF8000',
  '6': '#E6CC80',
  '7': '#00CCFF'
}

export function getQualityColor(quality?: string): string {
  return quality ? (QUALITY_COLORS[quality] ?? QUALITY_COLORS['1']) : QUALITY_COLORS['1']
}

const WOW_COLOR_RE = /\|[cC](?:[0-9a-fA-F]{2})?([0-9a-fA-F]{6})/
const WOW_COLOR_STRIP_RE = /\|[cC][0-9a-fA-F]{6,8}/gi
const WOW_RESET_RE = /\|r/gi

export function stripWowColor(raw: string): { text: string, color: string | null } {
  if (raw === '') return { text: '', color: null }
  const match = WOW_COLOR_RE.exec(raw)
  const color = match ? `#${match[1]}` : null
  return {
    text: raw.replace(WOW_COLOR_STRIP_RE, '').replace(WOW_RESET_RE, ''),
    color
  }
}

function unwrapSingleColor(text: string): { colorPrefix: string, innerText: string, hasReset: boolean } | null {
  const match = /^(\|c[0-9a-fA-F]{6,8})/i.exec(text)
  if (!match) return null
  const colorPrefix = match[1]
  const rest = text.slice(colorPrefix.length)
  if (/\|c[0-9a-fA-F]{6,8}/i.test(rest)) return null
  const hasReset = /\|r$/i.test(rest)
  const innerText = hasReset ? rest.slice(0, -2) : rest
  if (/\|r/i.test(innerText)) return null
  return { colorPrefix, innerText, hasReset }
}

function formatFlavorDescription(raw?: string): string | null {
  const trimmed = raw?.trim()
  if (!trimmed) return null
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"'))
    || (trimmed.startsWith('“') && trimmed.endsWith('”'))
  ) {
    return trimmed
  }
  const wrapped = unwrapSingleColor(trimmed)
  if (wrapped) {
    const inner = wrapped.innerText.trim()
    if (
      (inner.startsWith('"') && inner.endsWith('"'))
      || (inner.startsWith('“') && inner.endsWith('”'))
    ) {
      return trimmed
    }
    return `${wrapped.colorPrefix}"${inner}"${wrapped.hasReset ? '|r' : ''}`
  }
  return `"${trimmed}"`
}

const SLOT_NAMES: Record<number, string> = {
  1: 'Head',
  2: 'Neck',
  3: 'Shoulder',
  4: 'Shirt',
  5: 'Chest',
  6: 'Waist',
  7: 'Legs',
  8: 'Feet',
  9: 'Wrist',
  10: 'Hands',
  11: 'Finger',
  12: 'Trinket',
  13: 'One-Hand',
  14: 'Shield',
  15: 'Ranged',
  16: 'Back',
  17: 'Two-Hand',
  18: 'Bag',
  19: 'Tabard',
  20: 'Chest',
  21: 'Main Hand',
  22: 'Off Hand',
  23: 'Held In Off-hand',
  24: 'Ammo',
  25: 'Thrown',
  26: 'Ranged',
  27: 'Quiver',
  28: 'Relic'
}

const DAMAGE_SCHOOLS: Record<number, string> = {
  0: 'Physical',
  1: 'Holy',
  2: 'Fire',
  3: 'Nature',
  4: 'Frost',
  5: 'Shadow',
  6: 'Arcane'
}

const MOP_2H_EPIC_DPS_ANCHORS: ReadonlyArray<readonly [number, number]> = [
  [1, 1.8],
  [15, 7.6],
  [30, 17.5],
  [45, 29.2],
  [60, 44.5],
  [70, 56.5],
  [100, 81.0],
  [130, 108.0],
  [160, 141.0],
  [200, 189.0],
  [232, 234.0],
  [264, 286.0],
  [284, 315.4],
  [318, 468.0],
  [359, 675.2],
  [378, 804.0],
  [397, 962.0],
  [410, 1100.8],
  [450, 1617.0],
  [463, 1827.0],
  [483, 2201.0],
  [496, 2485.0],
  [522, 3164.0],
  [535, 3574.0],
  [553, 4245.5],
  [566, 4796.2],
  [588, 5894.0],
  [616, 7670.0]
]

const MOP_QUALITY_DPS_SCALE: Record<number, number> = {
  0: 0.45,
  1: 0.6,
  2: 0.76,
  3: 0.88,
  4: 1.0,
  5: 1.091,
  6: 0.88,
  7: 0.88
}

const MOP_TWO_HAND_SUBCLASSES = new Set([1, 5, 6, 8, 10, 20])
const MOP_RANGED_SUBCLASSES = new Set([2, 3, 18])

function interpolateMop2hEpicDps(itemLevel: number): number {
  const first = MOP_2H_EPIC_DPS_ANCHORS[0]
  if (itemLevel <= first[0]) return first[1]
  const last = MOP_2H_EPIC_DPS_ANCHORS[MOP_2H_EPIC_DPS_ANCHORS.length - 1]
  if (itemLevel >= last[0]) {
    return last[1] * 1.00936 ** (itemLevel - last[0])
  }
  for (let i = 1; i < MOP_2H_EPIC_DPS_ANCHORS.length; i += 1) {
    const [x0, y0] = MOP_2H_EPIC_DPS_ANCHORS[i - 1]
    const [x1, y1] = MOP_2H_EPIC_DPS_ANCHORS[i]
    if (itemLevel <= x1) {
      const t = (itemLevel - x0) / (x1 - x0)
      if (x0 >= 100 && y0 > 0 && y1 > 0) {
        return y0 * (y1 / y0) ** t
      }
      return y0 + (y1 - y0) * t
    }
  }
  return last[1]
}

export interface EstimatedMopWeaponDamage {
  minDamage: number
  maxDamage: number
  dps: number
  speed: number
  damageTypeId: number
  damageType: string
}

export function estimateMopWeaponDamage({
  itemLevel,
  quality,
  subclass,
  inventoryType,
  delayMs,
  flagsExtra = 0,
  dmgRange = 0
}: {
  itemLevel: number
  quality: number
  subclass: number
  inventoryType: number
  delayMs: number
  flagsExtra?: number
  dmgRange?: number
}): EstimatedMopWeaponDamage | null {
  if (!Number.isFinite(itemLevel) || itemLevel <= 0) return null
  if (!Number.isFinite(delayMs) || delayMs <= 0) return null

  const delaySec = delayMs / 1000
  const base2hEpicDps = interpolateMop2hEpicDps(itemLevel)
  const qualityScale = MOP_QUALITY_DPS_SCALE[quality] ?? 1.0

  const isCaster = Boolean((flagsExtra >>> 0) & 0x200)
  const isWand = subclass === 19
  const isRanged = MOP_RANGED_SUBCLASSES.has(subclass) || inventoryType === 15 || (inventoryType === 26 && !isWand)
  const isTwoHand = inventoryType === 17 || MOP_TWO_HAND_SUBCLASSES.has(subclass)

  let slotScale: number
  if (isWand) {
    slotScale = 0.256
  } else if (isTwoHand && isCaster) {
    slotScale = 0.333
  } else if (!isTwoHand && !isRanged && isCaster) {
    slotScale = 0.256
  } else if (isTwoHand || isRanged) {
    slotScale = 1.0
  } else {
    slotScale = 1 / 1.3
  }

  const dps = base2hEpicDps * qualityScale * slotScale
  const avg = dps * delaySec
  const variance = Number.isFinite(dmgRange) && dmgRange > 0 && dmgRange < 2
    ? dmgRange
    : (isTwoHand ? 0.4 : 0.3)

  const minDamage = Math.max(1, Math.floor(avg * (1 - variance / 2)))
  const maxDamage = Math.max(minDamage, Math.ceil(avg * (1 + variance / 2)))

  return {
    minDamage,
    maxDamage,
    dps,
    speed: delaySec,
    damageTypeId: 0,
    damageType: DAMAGE_SCHOOLS[0]
  }
}

const MOP_PLATE_TOTAL_ARMOR_ANCHORS: ReadonlyArray<readonly [number, number]> = [
  [1, 350],
  [30, 1800],
  [60, 4200],
  [100, 6800],
  [150, 9600],
  [200, 12800],
  [264, 16500],
  [284, 17900],
  [359, 23200],
  [410, 27600],
  [463, 32600],
  [496, 36100],
  [522, 39200],
  [553, 43400],
  [566, 45300],
  [616, 53500]
]

const MOP_ARMOR_QUALITY_SCALE: Record<number, number> = {
  0: 0.62,
  1: 0.73,
  2: 0.84,
  3: 0.92,
  4: 1.0,
  5: 1.08,
  6: 0.92,
  7: 0.92
}

const MOP_ARMOR_SLOT_SCALE: Record<number, number> = {
  1: 0.13,
  3: 0.12,
  5: 0.16,
  6: 0.09,
  7: 0.14,
  8: 0.11,
  9: 0.07,
  10: 0.1,
  16: 0.08,
  20: 0.16
}

const MOP_ARMOR_SUBCLASS_SCALE: Record<number, number> = {
  1: 0.15,
  2: 0.29,
  3: 0.55,
  4: 1.0
}

function interpolateMopPlateTotalArmor(itemLevel: number): number {
  const first = MOP_PLATE_TOTAL_ARMOR_ANCHORS[0]
  if (itemLevel <= first[0]) return first[1]
  const last = MOP_PLATE_TOTAL_ARMOR_ANCHORS[MOP_PLATE_TOTAL_ARMOR_ANCHORS.length - 1]
  if (itemLevel >= last[0]) {
    return last[1] * 1.0033 ** (itemLevel - last[0])
  }
  for (let i = 1; i < MOP_PLATE_TOTAL_ARMOR_ANCHORS.length; i += 1) {
    const [x0, y0] = MOP_PLATE_TOTAL_ARMOR_ANCHORS[i - 1]
    const [x1, y1] = MOP_PLATE_TOTAL_ARMOR_ANCHORS[i]
    if (itemLevel <= x1) {
      const t = (itemLevel - x0) / (x1 - x0)
      return y0 + (y1 - y0) * t
    }
  }
  return last[1]
}

export function estimateMopArmor({
  itemLevel,
  quality,
  subclass,
  inventoryType
}: {
  itemLevel: number
  quality: number
  subclass: number
  inventoryType: number
}): number | null {
  if (!Number.isFinite(itemLevel) || itemLevel <= 0) return null
  const qualityScale = MOP_ARMOR_QUALITY_SCALE[quality] ?? 1.0
  const plateTotal = interpolateMopPlateTotalArmor(itemLevel) * qualityScale

  if (subclass === 6 || inventoryType === 14) {
    return Math.max(1, Math.round(plateTotal * 0.42))
  }

  const slotScale = MOP_ARMOR_SLOT_SCALE[inventoryType]
  if (!slotScale) return null

  const materialScale = inventoryType === 16
    ? MOP_ARMOR_SUBCLASS_SCALE[1]
    : MOP_ARMOR_SUBCLASS_SCALE[subclass]
  if (!materialScale) return null

  return Math.max(1, Math.round(plateTotal * materialScale * slotScale))
}

const CLASS_MASKS: Array<{ mask: number, name: string }> = [
  { mask: 1, name: 'Warrior' },
  { mask: 2, name: 'Paladin' },
  { mask: 4, name: 'Hunter' },
  { mask: 8, name: 'Rogue' },
  { mask: 16, name: 'Priest' },
  { mask: 32, name: 'Death Knight' },
  { mask: 64, name: 'Shaman' },
  { mask: 128, name: 'Mage' },
  { mask: 256, name: 'Warlock' },
  { mask: 512, name: 'Monk' },
  { mask: 1024, name: 'Druid' }
]

const RACE_MASKS: Array<{ mask: number, name: string }> = [
  { mask: 1, name: 'Human' },
  { mask: 2, name: 'Orc' },
  { mask: 4, name: 'Dwarf' },
  { mask: 8, name: 'Night Elf' },
  { mask: 16, name: 'Undead' },
  { mask: 32, name: 'Tauren' },
  { mask: 64, name: 'Gnome' },
  { mask: 128, name: 'Troll' },
  { mask: 256, name: 'Goblin' },
  { mask: 512, name: 'Blood Elf' },
  { mask: 1024, name: 'Draenei' },
  { mask: 2097152, name: 'Worgen' },
  { mask: 8388608, name: 'Pandaren' },
  { mask: 16777216, name: 'Pandaren (Alliance)' },
  { mask: 33554432, name: 'Pandaren (Horde)' }
]

const SKILL_NAMES: Record<number, string> = {
  43: 'Swords',
  44: 'Axes',
  45: 'Bows',
  46: 'Guns',
  54: 'Maces',
  55: 'Two-Handed Swords',
  95: 'Defense',
  129: 'First Aid',
  136: 'Staves',
  160: 'Two-Handed Maces',
  162: 'Unarmed',
  164: 'Blacksmithing',
  165: 'Leatherworking',
  171: 'Alchemy',
  172: 'Two-Handed Axes',
  173: 'Daggers',
  176: 'Thrown',
  182: 'Herbalism',
  185: 'Cooking',
  186: 'Mining',
  197: 'Tailoring',
  202: 'Engineering',
  226: 'Crossbows',
  228: 'Wands',
  229: 'Polearms',
  293: 'Plate Mail',
  333: 'Enchanting',
  356: 'Fishing',
  393: 'Skinning',
  413: 'Mail',
  414: 'Leather',
  415: 'Cloth',
  433: 'Shield',
  473: 'Fist Weapons',
  755: 'Jewelcrafting',
  762: 'Riding',
  773: 'Inscription'
}

const BONDING_LABELS: Record<number, string> = {
  1: 'Binds when picked up',
  2: 'Binds when equipped',
  3: 'Binds when used',
  4: 'Quest Item',
  5: 'Quest Item'
}

const RESISTANCE_FIELDS: Array<[string, string]> = [
  ['holy_res', 'Holy'],
  ['fire_res', 'Fire'],
  ['nature_res', 'Nature'],
  ['frost_res', 'Frost'],
  ['shadow_res', 'Shadow'],
  ['arcane_res', 'Arcane']
]

const SOCKET_META: Record<number, ItemTooltipSocket> = {
  1: { type: 'meta', color: '#B0B0B0', label: 'Meta Socket' },
  2: { type: 'red', color: '#FF4D4D', label: 'Red Socket' },
  4: { type: 'yellow', color: '#FFE600', label: 'Yellow Socket' },
  8: { type: 'blue', color: '#3B82F6', label: 'Blue Socket' }
}

const SPELL_TRIGGERS: Record<number, string> = {
  0: 'Use: ',
  1: 'Equip: ',
  2: 'Chance on hit: ',
  4: 'Soulstone: ',
  5: 'Cast: ',
  6: 'Learn: '
}

const PRIMARY_STAT_NAMES: Record<number, string> = {
  0: 'Mana',
  1: 'Health',
  3: 'Agility',
  4: 'Strength',
  5: 'Intellect',
  6: 'Spirit',
  7: 'Stamina'
}

function formatRatingText(statType: number, value: number): string | null {
  switch (statType) {
    case 12:
      return `Equip: Increases defense rating by ${value}.`
    case 13:
      return `Equip: Increases your dodge rating by ${value}.`
    case 14:
      return `Equip: Increases your parry rating by ${value}.`
    case 15:
      return `Equip: Increases your shield block rating by ${value}.`
    case 16:
    case 17:
    case 18:
    case 31:
      return `Equip: Improves hit rating by ${value}.`
    case 19:
    case 20:
    case 21:
    case 32:
      return `Equip: Increases your critical strike rating by ${value}.`
    case 28:
    case 29:
    case 30:
    case 36:
      return `Equip: Increases your haste rating by ${value}.`
    case 33:
      return `Equip: Improves hit rating by ${value}.`
    case 34:
      return `Equip: Increases your critical strike rating by ${value}.`
    case 35:
      return `Equip: Increases your resilience rating by ${value}.`
    case 37:
      return `Equip: Increases your expertise rating by ${value}.`
    case 38:
    case 39:
      return `Equip: Increases attack power by ${value}.`
    case 40:
      return `Equip: Increases attack power by ${value} in Cat, Bear, Dire Bear, and Moonkin forms only.`
    case 41:
    case 42:
    case 45:
      return `Equip: Increases spell power by ${value}.`
    case 43:
      return `Equip: Restores ${value} mana per 5 sec.`
    case 44:
      return `Equip: Increases your armor penetration rating by ${value}.`
    case 46:
      return `Equip: Restores ${value} health per 5 sec.`
    case 47:
      return `Equip: Increases spell penetration by ${value}.`
    case 48:
      return `Equip: Increases the block value of your shield by ${value}.`
    case 49:
      return `Equip: Increases your mastery rating by ${value}.`
    default:
      return null
  }
}

export function copperToCoins(copperValue: number): ItemTooltipSellPrice | null {
  if (!Number.isFinite(copperValue) || copperValue <= 0) return null
  const total = Math.trunc(copperValue)
  return {
    gold: Math.floor(total / 10000),
    silver: Math.floor((total % 10000) / 100),
    copper: total % 100
  }
}

function resolveMaskDefinitions(engine?: EngineId): {
  classMasks: Array<{ mask: number, name: string }>
  allClassMask: number
  raceMasks: Array<{ mask: number, name: string }>
  allRaceMask: number
} {
  const defs = resolveEngineDefinitions(engine ?? '')
  const classFlags = defs.bitmaskFlags('allowableClass')
  const raceFlags = defs.bitmaskFlags('allowableRace')
  const classMasks = classFlags.length > 0
    ? classFlags.map((flag) => ({ mask: flag.value, name: flag.label }))
    : CLASS_MASKS
  const raceMasks = raceFlags.length > 0
    ? raceFlags.map((flag) => ({ mask: flag.value, name: flag.label }))
    : RACE_MASKS
  const allClassMask = classMasks.reduce((acc, entry) => acc | entry.mask, 0)
  const allRaceMask = raceMasks.reduce((acc, entry) => acc | entry.mask, 0)
  return { classMasks, allClassMask, raceMasks, allRaceMask }
}

function getMatchedMasks(
  maskValue: number,
  allMask: number,
  entries: Array<{ mask: number, name: string }>
): Array<{ mask: number, name: string }> {
  if (
    maskValue <= 0
    || maskValue === -1
    || (allMask > 0 && (maskValue & allMask) === allMask)
  ) {
    return []
  }
  return entries.filter((entry) => (maskValue & entry.mask) !== 0)
}

function formatMaskList(
  maskValue: number,
  allMask: number,
  entries: Array<{ mask: number, name: string }>,
  prefix: string
): string | null {
  const matched = getMatchedMasks(maskValue, allMask, entries).map((entry) => entry.name)
  return matched.length > 0 ? `${prefix}: ${matched.join(', ')}` : null
}

type SpellMeta = {
  spellId: number
  name: string
  description: string | null
}

const MAX_TOOLTIP_CACHE_ENTRIES = 500
const MAX_SET_PIECES_CACHE_ENTRIES = 200

function setBoundedMap<K, V>(map: Map<K, V>, key: K, value: V, maxSize: number): void {
  if (map.has(key)) {
    map.delete(key)
  } else if (map.size >= maxSize) {
    const oldest = map.keys().next().value
    if (oldest !== undefined) map.delete(oldest)
  }
  map.set(key, value)
}

const itemLocaleCache = new Map<string, { name?: string, description?: string } | 'none'>()
const setPiecesCache = new Map<string, Array<{ entry: number, name: string }>>()

function wowDbLocale(lang?: string): { code: string, acSlot: number } {
  const eff = (lang ?? i18n?.language ?? 'en-US').toLowerCase()
  if (eff.startsWith('pt')) return { code: 'ptBR', acSlot: 0 }
  if (eff.startsWith('es-mx') || eff.startsWith('es-ar')) return { code: 'esMX', acSlot: 7 }
  if (eff.startsWith('es')) return { code: 'esES', acSlot: 6 }
  if (eff.startsWith('ru')) return { code: 'ruRU', acSlot: 8 }
  return { code: 'enUS', acSlot: 0 }
}

async function fetchSocketBonusesFromDb(engine: EngineId, ids: number[], lang?: string): Promise<Map<number, string>> {
  const out = new Map<number, string>()
  const validIds = ids.filter((id) => Number.isInteger(id) && id > 0)
  if (validIds.length === 0) return out
  const feature = getEngineSpec(engine)?.features?.socketBonuses
  const table = feature?.table ?? 'spellitemenchantment_dbc'
  const idColumn = feature?.idColumn ?? 'ID'
  const baseNameCol = feature?.nameColumn ?? 'Name_Lang_enUS'
  const locale = wowDbLocale(lang)
  const nameColumns = locale.code !== 'enUS' && baseNameCol === 'Name_Lang_enUS'
    ? [`Name_Lang_${locale.code}`, baseNameCol]
    : [baseNameCol]

  for (const nameColumn of nameColumns) {
    const sql = `SELECT \`${idColumn}\`, \`${nameColumn}\` FROM \`${table}\` WHERE \`${idColumn}\` IN (${validIds.join(', ')})`
    try {
      const res = await executeQuery({ query: sql, source: 'tooltip' })
      for (const row of res.rows) {
        const id = Number(row[0] || 0)
        const label = String(row[1] ?? '').trim()
        if (id > 0 && label) out.set(id, label)
      }
      if (out.size > 0 || res.rows.length === 0) return out
    } catch {
      // fallback silently when optional DBC tables or locale columns are not populated
    }
  }
  return out
}

async function resolveSocketBonusLabel(
  engine: EngineId,
  bonusId?: number,
  lang?: string,
  releases?: Array<() => void>
): Promise<string | null> {
  if (!bonusId || bonusId <= 0) return null
  const build = iconBuildForEngine(engine)
  const effLang = lang ?? 'en-US'
  const release = () => releaseEnchantment(build, effLang, bonusId)
  releases?.push(release)
  try {
    const text = await acquireEnchantment(build, effLang, bonusId)
    if (text) return text
  } catch {
    // Generated resources unavailable — fall through to the database.
  }
  const dbMap = await fetchSocketBonusesFromDb(engine, [bonusId], lang)
  return dbMap.get(bonusId) ?? null
}

async function resolveItemSetName(
  engine: EngineId,
  setId?: number,
  lang?: string,
  releases?: Array<() => void>
): Promise<string | null> {
  if (!setId || setId <= 0) return null
  const build = iconBuildForEngine(engine)
  const effLang = lang ?? 'en-US'
  const release = () => releaseItemSet(build, effLang, setId)
  releases?.push(release)
  try {
    const text = await acquireItemSet(build, effLang, setId)
    return text?.trim() ? text : null
  } catch {
    return null
  }
}

async function resolveItemNameDescription(
  engine: EngineId,
  itemEntry?: number,
  lang?: string,
  releases?: Array<() => void>
): Promise<{ text: string, color?: string | null } | null> {
  if (!itemEntry || itemEntry <= 0) return null
  const build = iconBuildForEngine(engine)
  if (build !== '18414') return null
  const effLang = lang ?? 'en-US'
  const release = () => releaseItemNameDescription(build, effLang, itemEntry)
  releases?.push(release)
  try {
    const record = await acquireItemNameDescription(build, effLang, itemEntry)
    return record?.text?.trim() ? { text: record.text.trim(), color: record.color ?? null } : null
  } catch {
    return null
  }
}

type RawItemSetPiece = {
  entry: number
  name: string
  inventoryType: number
  itemLevel: number
}

function normalizeSetSlot(inventoryType: number): number {
  return inventoryType === 20 ? 5 : inventoryType
}

function isDualEquipSlot(slot: number): boolean {
  return slot === 11 || slot === 12 || slot === 13
}

function commonWordPrefixLen(a: string, b: string): number {
  const wordsA = a.trim().toLowerCase().split(/\s+/)
  const wordsB = b.trim().toLowerCase().split(/\s+/)
  const limit = Math.min(wordsA.length, wordsB.length)
  let count = 0
  while (count < limit && wordsA[count] === wordsB[count]) count += 1
  return count
}

export function filterItemSetPieces(
  rawPieces: RawItemSetPiece[],
  current?: { entry?: number, name?: string, itemLevel?: number }
): Array<{ entry: number, name: string }> {
  if (rawPieces.length === 0) return []

  const hasSlotInfo = rawPieces.some((p) => p.inventoryType > 0)
  if (!hasSlotInfo) {
    return [...rawPieces]
      .sort((a, b) => a.entry - b.entry)
      .map(({ entry, name }) => ({ entry, name }))
  }

  const bySlot = new Map<number, RawItemSetPiece[]>()
  for (const piece of rawPieces) {
    const slot = normalizeSetSlot(piece.inventoryType)
    const list = bySlot.get(slot)
    if (list) list.push(piece)
    else bySlot.set(slot, [piece])
  }

  let isMultiTier = false
  for (const [slot, items] of bySlot) {
    if (slot === 0) continue
    const maxAllowed = isDualEquipSlot(slot) ? 2 : 1
    if (items.length > maxAllowed) {
      isMultiTier = true
      break
    }
    if (items.length > 1 && items.some((p) => p.itemLevel !== items[0].itemLevel)) {
      isMultiTier = true
      break
    }
  }

  if (!isMultiTier) {
    return [...rawPieces]
      .sort((a, b) => a.entry - b.entry)
      .map(({ entry, name }) => ({ entry, name }))
  }

  const effEntry = current?.entry ?? 0
  const effName = current?.name?.trim() ?? ''
  const effIlvl = current?.itemLevel ?? 0
  const selected: Array<{ entry: number, name: string }> = []

  for (const [slot, candidates] of bySlot) {
    if (slot === 0) continue
    const exact = effEntry > 0 ? candidates.find((p) => p.entry === effEntry) : undefined
    if (exact) {
      selected.push({ entry: exact.entry, name: exact.name })
      continue
    }

    const best = [...candidates].sort((a, b) => {
      const aExact = effIlvl > 0 && a.itemLevel === effIlvl ? 0 : 1
      const bExact = effIlvl > 0 && b.itemLevel === effIlvl ? 0 : 1
      if (aExact !== bExact) return aExact - bExact

      const aPref = effName ? commonWordPrefixLen(a.name, effName) : 0
      const bPref = effName ? commonWordPrefixLen(b.name, effName) : 0
      if (aPref !== bPref) return bPref - aPref

      const aIlvlDiff = effIlvl > 0 ? Math.abs(a.itemLevel - effIlvl) : 0
      const bIlvlDiff = effIlvl > 0 ? Math.abs(b.itemLevel - effIlvl) : 0
      if (aIlvlDiff !== bIlvlDiff) return aIlvlDiff - bIlvlDiff

      const aEntryDiff = effEntry > 0 ? Math.abs(a.entry - effEntry) : a.entry
      const bEntryDiff = effEntry > 0 ? Math.abs(b.entry - effEntry) : b.entry
      return aEntryDiff - bEntryDiff
    })[0]

    if (best) selected.push({ entry: best.entry, name: best.name })
  }

  return selected.sort((a, b) => a.entry - b.entry)
}

async function resolveItemSetPieces(
  engine: EngineId,
  setId: number | undefined,
  current?: { entry?: number, name?: string, itemLevel?: number, inventoryType?: number }
): Promise<Array<{ entry: number, name: string }> | undefined> {
  if (!setId || setId <= 0) return undefined
  const cacheKey = `${engine}:${setId}:${current?.entry ?? 0}:${current?.itemLevel ?? 0}:${current?.name ?? ''}`
  const cached = setPiecesCache.get(cacheKey)
  if (cached) return cached
  try {
    if (isTauriRuntime()) {
      const pieces = await getItemSetPieces({
        engine,
        itemSetId: setId,
        currentEntry: current?.entry,
        currentName: current?.name,
        currentItemLevel: current?.itemLevel,
        currentInventoryType: current?.inventoryType
      })
      if (pieces.length > 0) setBoundedMap(setPiecesCache, cacheKey, pieces, MAX_SET_PIECES_CACHE_ENTRIES)
      return pieces.length > 0 ? pieces : undefined
    }

    const res = await executeQuery({
      query: `SELECT \`entry\`, \`name\`, \`InventoryType\`, \`ItemLevel\` FROM \`item_template\` WHERE \`itemset\` = ${setId} ORDER BY \`entry\``,
      limit: 200,
      source: 'tooltip'
    })
    const rawPieces: RawItemSetPiece[] = res.rows.flatMap((row) => {
      const entry = Number(row[0] || 0)
      const name = String(row[1] ?? '').trim()
      const inventoryType = Number(row[2] || 0)
      const itemLevel = Number(row[3] || 0)
      return entry > 0 && name ? [{ entry, name, inventoryType, itemLevel }] : []
    })
    const pieces = filterItemSetPieces(rawPieces, current)
    if (pieces.length > 0) setBoundedMap(setPiecesCache, cacheKey, pieces, MAX_SET_PIECES_CACHE_ENTRIES)
    return pieces.length > 0 ? pieces : undefined
  } catch {
    return undefined
  }
}

async function resolveSpellMetas(
  engine: EngineId,
  spellIds: number[],
  lang?: string,
  releases?: Array<() => void>
): Promise<Record<number, SpellMeta>> {
  const validIds = Array.from(new Set(spellIds.filter((id) => Number.isInteger(id) && id > 0)))
  if (validIds.length === 0) return {}

  const build = iconBuildForEngine(engine)
  const effLang = lang ?? 'en-US'
  const entries = await Promise.all(
    validIds.map(async (id) => {
      const release = () => releaseSpell(build, effLang, id)
      releases?.push(release)
      try {
        const resolved = await acquireSpell(build, effLang, id)
        return [id, resolved] as const
      } catch {
        return [id, null] as const
      }
    })
  )

  const result: Record<number, SpellMeta> = {}
  for (const [id, spell] of entries) {
    if (!spell) continue
    const desc = spell.description?.trim() || spell.auraDescription?.trim() || spell.name || null
    result[id] = {
      spellId: spell.spellId,
      name: spell.name,
      description: desc
    }
  }
  return result
}

export async function resolveTooltipDetails(
  engine: EngineId,
  data: ItemTooltipData,
  lang?: string
): Promise<{ data: ItemTooltipData, release: () => void }> {
  const spellIds = data.spells.map((s) => s.spellId).filter((id): id is number => Boolean(id && id > 0))
  const bonusId = data.socketBonusId ?? 0
  const setId = data.i18n?.itemSetId ?? 0
  const releases: Array<() => void> = []
  let released = false
  const release = () => {
    if (released) return
    released = true
    for (const rel of releases) rel()
  }

  try {
    const [spellMap, socketText, resolvedSetName, setPieces, resolvedNameDesc] = await Promise.all([
      spellIds.length > 0
        ? resolveSpellMetas(engine, spellIds, lang, releases)
        : Promise.resolve({} as Record<number, SpellMeta>),
      bonusId > 0 ? resolveSocketBonusLabel(engine, bonusId, lang, releases) : Promise.resolve(null),
      setId > 0 ? resolveItemSetName(engine, setId, lang, releases) : Promise.resolve(null),
      setId > 0
        ? resolveItemSetPieces(engine, setId, {
            entry: data.entry,
            name: data.name,
            itemLevel: data.itemLevel,
            inventoryType: data.i18n?.slotId
          })
        : Promise.resolve(undefined),
      resolveItemNameDescription(engine, data.entry, lang, releases)
    ])

    return {
      data: {
        ...data,
        nameDescription: resolvedNameDesc?.text ?? data.nameDescription ?? null,
        nameDescriptionColor: resolvedNameDesc?.color ?? data.nameDescriptionColor ?? null,
        socketBonusText: socketText ?? data.socketBonusText,
        itemSetName: resolvedSetName ?? data.itemSetName ?? null,
        itemSetPieces: setPieces ?? data.itemSetPieces ?? null,
        spells: data.spells.map((spell) => {
          const meta = spell.spellId ? spellMap[spell.spellId] : undefined
          if (!meta) return spell
          const resolvedDescription = meta.description ?? meta.name
          return {
            ...spell,
            resolvedDescription,
            spellName: meta.name
          }
        })
      },
      release
    }
  } catch {
    release()
    return { data, release: () => {} }
  }
}

export function formatItemTooltipData(
  form: Record<string, string | undefined>,
  engine?: EngineId
): ItemTooltipData {
  const entry = Number(form.entry || 0)
  const rawDisplayId = Number(form.displayid || 0)
  const displayId = Number.isFinite(rawDisplayId) && rawDisplayId > 0 ? Math.trunc(rawDisplayId) : undefined
  const rawName = form.name?.trim() || `Item ${entry}`
  const parsedName = stripWowColor(rawName)
  const quality = form.quality ?? '1'
  const qualityColor = parsedName.color ?? getQualityColor(quality)
  const flags = Number(form.flags || 0)
  const flagsExtra = Number(form.flagsextra || 0)
  const isHeroic = Boolean(flags & 8)
  const isMop548 = engine !== undefined && iconBuildForEngine(engine) === '18414'
  const isHeroicWarforged = isMop548 && isHeroic && Boolean((flagsExtra >>> 0) & 0x40000000)
  const itemLevel = Number(form.itemlevel || 0)
  const bonding = Number(form.bonding || 0)
  const bondingKey = quality === '7' ? 'account' : (BONDING_LABELS[bonding] ? String(bonding) : undefined)
  const bondingText = quality === '7' ? 'Binds to account' : (BONDING_LABELS[bonding] ?? null)
  const maxCount = Number(form.maxcount || 0)
  const uniqueKey: 'unique' | 'uniqueEquipped' | undefined = (flags & 32768) ? 'uniqueEquipped' : maxCount === 1 ? 'unique' : undefined
  const uniqueText = uniqueKey === 'uniqueEquipped' ? 'Unique-Equipped' : uniqueKey === 'unique' ? 'Unique' : null

  const classId = form.class ?? ''
  const subclass = form.subclass ?? ''
  const invType = Number(form.inventorytype || 0)
  const containerSlots = Number(form.containerslots || 0)

  let containerSlotsText: string | null = null
  let slotText: string | null = null
  let subtypeText: string | null = null

  if (classId === '1' && containerSlots > 0) {
    containerSlotsText = `${containerSlots} Slot Bag`
  } else {
    slotText = SLOT_NAMES[invType] ?? null
    const sub = subclassLabelFromValue(classId, subclass)
    if (sub && sub !== '—' && sub !== 'None') {
      subtypeText = sub
    }
  }

  let weapon: ItemTooltipWeaponData | null = null
  let weaponDamageTypeId: number | undefined
  let secondaryDamageTypeId: number | undefined
  if (classId === '2') {
    const dmgMin1 = Number(form.dmg_min1 || 0)
    const dmgMax1 = Number(form.dmg_max1 || 0)
    const dmgType1 = Number(form.dmg_type1 || 0)
    const delayMs = Number(form.delay || 0)
    const delaySec = delayMs / 1000
    if (dmgMax1 > 0 && delaySec > 0) {
      const dmgMin2 = Number(form.dmg_min2 || 0)
      const dmgMax2 = Number(form.dmg_max2 || 0)
      const dmgType2 = Number(form.dmg_type2 || 0)
      const avg = (dmgMin1 + dmgMax1) / 2 + (dmgMin2 + dmgMax2) / 2
      weaponDamageTypeId = dmgType1
      secondaryDamageTypeId = dmgMax2 > 0 ? dmgType2 : undefined
      weapon = {
        minDamage: Math.round(dmgMin1),
        maxDamage: Math.round(dmgMax1),
        damageType: DAMAGE_SCHOOLS[dmgType1] ?? 'Physical',
        speed: delaySec.toFixed(2),
        dps: (avg / delaySec).toFixed(1),
        secondaryDamage: dmgMax2 > 0
          ? {
              min: Math.round(dmgMin2),
              max: Math.round(dmgMax2),
              type: DAMAGE_SCHOOLS[dmgType2] ?? 'Physical'
            }
          : undefined
      }
    } else if (isMop548 && delayMs > 0 && itemLevel > 0) {
      const estimated = estimateMopWeaponDamage({
        itemLevel,
        quality: Number(quality || 0),
        subclass: Number(subclass || 0),
        inventoryType: invType,
        delayMs,
        flagsExtra,
        dmgRange: Number(form.dmg_range || form.damagevariance || 0)
      })
      if (estimated) {
        weaponDamageTypeId = estimated.damageTypeId
        weapon = {
          minDamage: estimated.minDamage,
          maxDamage: estimated.maxDamage,
          damageType: estimated.damageType,
          speed: estimated.speed.toFixed(2),
          dps: estimated.dps.toFixed(1)
        }
      }
    }
  }

  const rawArmor = Number(form.armor || 0)
  const estimatedArmor = rawArmor <= 0 && isMop548 && classId === '4' && itemLevel > 0
    ? estimateMopArmor({
        itemLevel,
        quality: Number(quality || 0),
        subclass: Number(subclass || 0),
        inventoryType: invType
      })
    : null
  const armor = rawArmor > 0 ? rawArmor : (estimatedArmor ?? 0)
  const armorText = armor > 0 ? `${armor} Armor` : null
  const block = Number(form.block || 0)
  const blockText = block > 0 ? `${block} Block` : null

  const primaryStats: ItemTooltipStat[] = []
  const secondaryStats: ItemTooltipStat[] = []
  const primaryStatMeta: Array<{ statType: number, value: number }> = []
  const secondaryStatMeta: Array<{ statType: number, value: number }> = []
  for (let i = 1; i <= 10; i += 1) {
    const statType = Number(form[`stat_type${i}`] ?? -1)
    const statVal = Number(form[`stat_value${i}`] ?? 0)
    if (statVal === 0 || statType < 0) continue
    const ratingText = formatRatingText(statType, statVal)
    if (ratingText) {
      secondaryStats.push({ text: ratingText, isRating: true })
      secondaryStatMeta.push({ statType, value: statVal })
    } else {
      const signed = statVal > 0 ? `+${statVal}` : `${statVal}`
      const statLabel = PRIMARY_STAT_NAMES[statType] ?? `Stat (${statType})`
      primaryStats.push({ text: `${signed} ${statLabel}` })
      primaryStatMeta.push({ statType, value: statVal })
    }
  }

  const resistances: string[] = []
  const resistanceMeta: Array<{ key: string, value: number }> = []
  for (const [col, label] of RESISTANCE_FIELDS) {
    const val = Number(form[col] || 0)
    if (val > 0) {
      resistances.push(`+${val} ${label} Resistance`)
      resistanceMeta.push({ key: col, value: val })
    }
  }

  const sockets: ItemTooltipSocket[] = []
  for (let i = 1; i <= 3; i += 1) {
    const color = Number(form[`socketcolor_${i}`] || 0)
    if (color !== 0) {
      sockets.push(SOCKET_META[color] ?? { type: 'prismatic', color: '#A855F7', label: 'Prismatic Socket' })
    }
  }

  const socketBonusIdRaw = Number(form.socketbonus || 0)
  // Spell/socket text is not hardcoded here: it is resolved asynchronously
  // from the database (`spell_dbc`) or the imported `.dbc` bundle
  // (Spell.dbc / SpellItemEnchantment.dbc) in the loaded locale.
  const socketBonusText: string | null = null
  const socketBonus = socketBonusIdRaw > 0 ? `Socket Bonus: (Bonus #${socketBonusIdRaw})` : null
  const maxDurability = Number(form.maxdurability || 0)
  const durabilityText = maxDurability > 0 ? `Durability ${maxDurability} / ${maxDurability}` : null
  const { classMasks, allClassMask, raceMasks, allRaceMask } = resolveMaskDefinitions(engine)
  const allowableClassMaskRaw = Number(form.allowableclass || 0)
  const allowableRaceMaskRaw = Number(form.allowablerace || 0)
  const allowableClassMasks = getMatchedMasks(allowableClassMaskRaw, allClassMask, classMasks).map((entry) => entry.mask)
  const allowableRaceMasks = getMatchedMasks(allowableRaceMaskRaw, allRaceMask, raceMasks).map((entry) => entry.mask)
  const allowableClasses = formatMaskList(allowableClassMaskRaw, allClassMask, classMasks, 'Classes')
  const allowableRaces = formatMaskList(allowableRaceMaskRaw, allRaceMask, raceMasks, 'Races')
  const reqLevelNum = Number(form.requiredlevel || 0)
  const requiredLevel = reqLevelNum > 0 ? reqLevelNum : null
  const reqSkill = Number(form.requiredskill || 0)
  const reqSkillRank = Number(form.requiredskillrank || 0)
  const requiredSkill = reqSkill > 0
    ? `Requires ${SKILL_NAMES[reqSkill] ?? `Skill #${reqSkill}`}${reqSkillRank > 0 ? ` (${reqSkillRank})` : ''}`
    : null

  const spells: ItemTooltipSpell[] = []
  for (let i = 1; i <= 5; i += 1) {
    const spellId = Number(form[`spellid_${i}`] || 0)
    if (spellId <= 0) continue
    const triggerType = Number(form[`spelltrigger_${i}`] || 0)
    const charges = Number(form[`spellcharges_${i}`] || 0)
    const cooldown = Number(form[`spellcooldown_${i}`] || 0)
    const trigger = SPELL_TRIGGERS[triggerType] ?? 'Use: '
    const chargesSuffix = charges > 0 ? ` (${charges} Charges)` : ''
    const cooldownSuffix = cooldown > 0 ? ` (${Math.round(cooldown / 1000)} sec cooldown)` : ''
    spells.push({
      spellId,
      trigger,
      triggerType,
      charges,
      cooldown,
      text: `${trigger}Spell #${spellId}${chargesSuffix}${cooldownSuffix}`,
      resolvedDescription: null
    })
  }

  const description = formatFlavorDescription(form.description)
  const itemSetNum = Number(form.itemset || 0)
  const itemSet = itemSetNum > 0 ? `Set: Item Set #${itemSetNum}` : null
  const sellNum = Number(form.sellprice)
  const sellPrice = copperToCoins(sellNum)
  const noSellPrice = Number.isFinite(sellNum) && sellNum === 0

  return {
    entry,
    displayId,
    name: parsedName.text.trim() || `Item ${entry}`,
    qualityColor,
    isHeroic,
    isHeroicWarforged,
    itemLevel,
    bondingText,
    uniqueText,
    slotText,
    subtypeText,
    containerSlotsText,
    weapon,
    armorText,
    blockText,
    primaryStats,
    secondaryStats,
    resistances,
    sockets,
    socketBonusId: socketBonusIdRaw > 0 ? socketBonusIdRaw : undefined,
    socketBonusText,
    socketBonus,
    durability: maxDurability > 0 ? maxDurability : undefined,
    durabilityText,
    allowableClasses,
    allowableRaces,
    requiredLevel,
    requiredSkill,
    spells,
    description,
    itemSet,
    sellPrice,
    noSellPrice,
    i18n: {
      bondingKey,
      uniqueKey,
      containerSlots: containerSlots > 0 && classId === '1' ? containerSlots : undefined,
      slotId: SLOT_NAMES[invType] ? invType : undefined,
      classId: classId || undefined,
      subclassId: subclass || undefined,
      weaponDamageTypeId,
      secondaryDamageTypeId,
      armor: armor > 0 ? armor : undefined,
      block: block > 0 ? block : undefined,
      primaryStats: primaryStatMeta,
      secondaryStats: secondaryStatMeta,
      resistances: resistanceMeta,
      allowableClassMasks: allowableClassMasks.length > 0 ? allowableClassMasks : undefined,
      allowableRaceMasks: allowableRaceMasks.length > 0 ? allowableRaceMasks : undefined,
      requiredSkillId: reqSkill > 0 ? reqSkill : undefined,
      requiredSkillRank: reqSkillRank > 0 ? reqSkillRank : undefined,
      itemSetId: itemSetNum > 0 ? itemSetNum : undefined
    }
  }
}

type CachedTooltipRecord = {
  entry: number
  displayId: number
  name: string
  quality: string
  classId: string
  subclass: string
  itemLevel: string
  requiredLevel: string
  sellPrice: string
  raw: Record<string, string>
  tooltipData: ItemTooltipData
}

const tooltipRecordCache = new Map<string, CachedTooltipRecord | 'missing'>()
const inflightTooltipRecords = new Map<string, Promise<CachedTooltipRecord | 'missing'>>()

function tooltipCacheKey(engine: EngineId, entry: number): string {
  return `${engine}:${entry}`
}

export function invalidateTooltipCache(engine: EngineId, entry: number): void {
  tooltipRecordCache.delete(tooltipCacheKey(engine, entry))
}

/** Clears all cached item, spell, socket bonus, item set, and locale entries. */
export function __clearTooltipCaches(): void {
  tooltipRecordCache.clear()
  inflightTooltipRecords.clear()
  itemLocaleCache.clear()
  setPiecesCache.clear()
  resetDbcCaches()
}

subscribeDatabaseMutations(() => {
  __clearTooltipCaches()
})

async function fetchItemLocaleOverlay(
  engine: EngineId,
  entry: number,
  lang?: string
): Promise<{ name?: string, description?: string } | null> {
  const locale = wowDbLocale(lang)
  if (locale.code === 'enUS') return null
  const cacheKey = `${engine}:${locale.code}:${entry}`
  const hit = itemLocaleCache.get(cacheKey)
  if (hit !== undefined) return hit === 'none' ? null : hit

  // Try TC/SkyFire `item_template_locale` first, then AC 3.3.5a `locales_item`
  try {
    const tcRes = await executeQuery({
      query: 'SELECT `Name`, `Description` FROM `item_template_locale` WHERE `ID` = ? AND `locale` = ?',
      values: [entry, locale.code],
      limit: 1,
      source: 'tooltip'
    })
    if (tcRes.rows.length > 0 && tcRes.columns.length > 0) {
      const nameIdx = tcRes.columns.findIndex((c) => c.toLowerCase() === 'name')
      const descIdx = tcRes.columns.findIndex((c) => c.toLowerCase() === 'description')
      const name = nameIdx >= 0 ? String(tcRes.rows[0][nameIdx] ?? '').trim() || undefined : undefined
      const description = descIdx >= 0 ? String(tcRes.rows[0][descIdx] ?? '').trim() || undefined : undefined
      if (name || description) {
        const val = { name, description }
        setBoundedMap(itemLocaleCache, cacheKey, val, MAX_TOOLTIP_CACHE_ENTRIES)
        return val
      }
    }
  } catch {
    // Table might not exist (e.g. AzerothCore uses locales_item)
  }

  if (locale.acSlot > 0) {
    try {
      const acNameCol = `name_loc${locale.acSlot}`
      const acDescCol = `description_loc${locale.acSlot}`
      const acRes = await executeQuery({
        query: `SELECT \`${acNameCol}\`, \`${acDescCol}\` FROM \`locales_item\` WHERE \`entry\` = ?`,
        values: [entry],
        limit: 1,
        source: 'tooltip'
      })
      if (acRes.rows.length > 0 && acRes.columns.length > 0) {
        const nameIdx = acRes.columns.findIndex((c) => c.toLowerCase() === acNameCol)
        const descIdx = acRes.columns.findIndex((c) => c.toLowerCase() === acDescCol)
        const name = nameIdx >= 0 ? String(acRes.rows[0][nameIdx] ?? '').trim() || undefined : undefined
        const description = descIdx >= 0 ? String(acRes.rows[0][descIdx] ?? '').trim() || undefined : undefined
        if (name || description) {
          const val = { name, description }
          setBoundedMap(itemLocaleCache, cacheKey, val, MAX_TOOLTIP_CACHE_ENTRIES)
          return val
        }
      }
    } catch {
      // Optional table
    }
  }

  setBoundedMap(itemLocaleCache, cacheKey, 'none', MAX_TOOLTIP_CACHE_ENTRIES)
  return null
}

export function buildItemPreviewSummary(
  entry: number,
  raw: Record<string, string>,
  engine?: EngineId
): CachedTooltipRecord {
  const displayId = Number(raw.displayid)
  const sellPrice = Number(raw.sellprice)
  return {
    entry,
    displayId: Number.isFinite(displayId) ? displayId : 0,
    name: raw.name ?? '',
    quality: raw.quality ?? '',
    classId: raw.class ?? '',
    subclass: raw.subclass ?? '',
    itemLevel: raw.itemlevel ?? '',
    requiredLevel: raw.requiredlevel ?? '',
    sellPrice: Number.isFinite(sellPrice) ? String(Math.max(0, Math.trunc(sellPrice))) : '0',
    raw,
    tooltipData: formatItemTooltipData(raw, engine)
  }
}

async function fetchTooltipRecord(engine: EngineId, entry: number): Promise<CachedTooltipRecord | 'missing'> {
  const key = tooltipCacheKey(engine, entry)
  const hit = tooltipRecordCache.get(key)
  if (hit !== undefined) return hit
  const pending = inflightTooltipRecords.get(key)
  if (pending) return pending

  const req = (async (): Promise<CachedTooltipRecord | 'missing'> => {
    const { sql, values } = buildItemFullRowQuery(engine, entry)
    let result
    try {
      result = await executeQuery({ query: sql, values, limit: 1, source: 'tooltip' })
    } catch {
      // Join-based queries can fail on DBs missing the auxiliary tables
      // (e.g. `item_script_names` on SkyFire); fall back to the plain
      // template row so stats/prices still load.
      const fallback = buildItemFallbackRowQuery(entry)
      result = await executeQuery({ query: fallback.sql, values: fallback.values, limit: 1, source: 'tooltip' })
    }
    if (result.rows.length === 0) {
      setBoundedMap(tooltipRecordCache, key, 'missing', MAX_TOOLTIP_CACHE_ENTRIES)
      return 'missing'
    }
    const form = itemRowToFormValues(result.columns, result.rows[0], engine)
    const addonQuery = buildItemAddonRowQuery(engine, entry)
    if (addonQuery) {
      try {
        const addonRes = await executeQuery({ query: addonQuery.sql, values: addonQuery.values, limit: 1, source: 'tooltip' })
        if (addonRes.rows.length > 0) {
          Object.assign(form, itemRowToFormValues(addonRes.columns, addonRes.rows[0], engine))
        }
      } catch {
        // Addon table/columns unavailable on this DB — main row still applies.
      }
    }
    const summary = buildItemPreviewSummary(entry, form, engine)
    setBoundedMap(tooltipRecordCache, key, summary, MAX_TOOLTIP_CACHE_ENTRIES)
    return summary
  })()

  inflightTooltipRecords.set(key, req)
  try {
    return await req
  } finally {
    inflightTooltipRecords.delete(key)
  }
}

export async function fetchItemTooltipData(
  engine: EngineId,
  entry: number,
  lang?: string
): Promise<{ data: ItemTooltipData | null, release: () => void }> {
  const [record, locOverlay] = await Promise.all([
    fetchTooltipRecord(engine, entry),
    fetchItemLocaleOverlay(engine, entry, lang)
  ])
  if (record === 'missing') return { data: null, release: () => {} }
  const localizedRaw = locOverlay
    ? {
        ...record.raw,
        ...(locOverlay.name ? { name: locOverlay.name } : {}),
        ...(locOverlay.description ? { description: locOverlay.description } : {})
      }
    : record.raw
  const baseData = locOverlay
    ? formatItemTooltipData(localizedRaw, engine)
    : (record.tooltipData ?? formatItemTooltipData(record.raw ?? {}, engine))
  return resolveTooltipDetails(engine, baseData, lang)
}
