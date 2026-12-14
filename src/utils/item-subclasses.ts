export type SubclassOption = {
  value: string
  label: string
}

export const CLASS_OPTIONS: Array<SubclassOption> = [
  { value: '0', label: '0 — Consumable' },
  { value: '1', label: '1 — Container' },
  { value: '2', label: '2 — Weapon' },
  { value: '3', label: '3 — Gem' },
  { value: '4', label: '4 — Armor' },
  { value: '5', label: '5 — Reagent' },
  { value: '6', label: '6 — Projectile' },
  { value: '7', label: '7 — Trade Goods' },
  { value: '9', label: '9 — Recipe' },
  { value: '11', label: '11 — Quiver' },
  { value: '12', label: '12 — Quest' },
  { value: '13', label: '13 — Key' },
  { value: '15', label: '15 — Miscellaneous' },
  { value: '16', label: '16 — Glyph' },
  { value: '17', label: '17 — Battle Pet' }
]

export const SUBCLASS_BY_CLASS: Record<string, Array<SubclassOption>> = {
  '0': [
    { value: '0', label: '0 — Consumable' },
    { value: '1', label: '1 — Potion' },
    { value: '2', label: '2 — Elixir' },
    { value: '3', label: '3 — Flask' },
    { value: '4', label: '4 — Scroll' },
    { value: '5', label: '5 — Food & Drink' },
    { value: '6', label: '6 — Item Enhancement' },
    { value: '7', label: '7 — Bandage' },
    { value: '8', label: '8 — Other' }
  ],
  '1': [
    { value: '0', label: '0 — Bag' },
    { value: '1', label: '1 — Soul Bag' },
    { value: '2', label: '2 — Herb Bag' },
    { value: '3', label: '3 — Enchanting Bag' },
    { value: '4', label: '4 — Engineering Bag' },
    { value: '5', label: '5 — Gem Bag' },
    { value: '6', label: '6 — Mining Bag' },
    { value: '7', label: '7 — Leatherworking Bag' },
    { value: '8', label: '8 — Inscription Bag' }
  ],
  '2': [
    { value: '0', label: '0 — Axe (One-Hand)' },
    { value: '1', label: '1 — Axe (Two-Hand)' },
    { value: '2', label: '2 — Bow' },
    { value: '3', label: '3 — Gun' },
    { value: '4', label: '4 — Mace (One-Hand)' },
    { value: '5', label: '5 — Mace (Two-Hand)' },
    { value: '6', label: '6 — Polearm' },
    { value: '7', label: '7 — Sword (One-Hand)' },
    { value: '8', label: '8 — Sword (Two-Hand)' },
    { value: '9', label: '9 — Obsolete' },
    { value: '10', label: '10 — Staff' },
    { value: '11', label: '11 — Exotic (One-Hand)' },
    { value: '12', label: '12 — Exotic (Two-Hand)' },
    { value: '13', label: '13 — Fist Weapon' },
    { value: '14', label: '14 — Miscellaneous' },
    { value: '15', label: '15 — Dagger' },
    { value: '16', label: '16 — Thrown' },
    { value: '17', label: '17 — Spear' },
    { value: '18', label: '18 — Crossbow' },
    { value: '19', label: '19 — Wand' },
    { value: '20', label: '20 — Fishing Pole' }
  ],
  '3': [
    { value: '0', label: '0 — Red' },
    { value: '1', label: '1 — Blue' },
    { value: '2', label: '2 — Yellow' },
    { value: '3', label: '3 — Purple' },
    { value: '4', label: '4 — Green' },
    { value: '5', label: '5 — Orange' },
    { value: '6', label: '6 — Meta' },
    { value: '7', label: '7 — Simple' },
    { value: '8', label: '8 — Prismatic' }
  ],
  '4': [
    { value: '0', label: '0 — Miscellaneous' },
    { value: '1', label: '1 — Cloth' },
    { value: '2', label: '2 — Leather' },
    { value: '3', label: '3 — Mail' },
    { value: '4', label: '4 — Plate' },
    { value: '5', label: '5 — Buckler (OBSOLETE)' },
    { value: '6', label: '6 — Shield' },
    { value: '7', label: '7 — Libram' },
    { value: '8', label: '8 — Idol' },
    { value: '9', label: '9 — Totem' },
    { value: '10', label: '10 — Sigil' }
  ],
  '5': [
    { value: '0', label: '0 — Reagent' }
  ],
  '6': [
    { value: '0', label: '0 — Wand (OBSOLETE)' },
    { value: '1', label: '1 — Bolt (OBSOLETE)' },
    { value: '2', label: '2 — Arrow' },
    { value: '3', label: '3 — Bullet' },
    { value: '4', label: '4 — Thrown (OBSOLETE)' }
  ],
  '7': [
    { value: '0', label: '0 — Trade Goods' },
    { value: '1', label: '1 — Parts' },
    { value: '2', label: '2 — Explosives' },
    { value: '3', label: '3 — Devices' },
    { value: '4', label: '4 — Jewelcrafting' },
    { value: '5', label: '5 — Cloth' },
    { value: '6', label: '6 — Leather' },
    { value: '7', label: '7 — Metal & Stone' },
    { value: '8', label: '8 — Meat' },
    { value: '9', label: '9 — Herb' },
    { value: '10', label: '10 — Elemental' },
    { value: '11', label: '11 — Other' },
    { value: '12', label: '12 — Enchanting' },
    { value: '13', label: '13 — Material' },
    { value: '14', label: '14 — Armor Enchantment' },
    { value: '15', label: '15 — Weapon Enchantment' }
  ],
  '9': [
    { value: '0', label: '0 — Book' },
    { value: '1', label: '1 — Leatherworking' },
    { value: '2', label: '2 — Tailoring' },
    { value: '3', label: '3 — Engineering' },
    { value: '4', label: '4 — Blacksmithing' },
    { value: '5', label: '5 — Cooking' },
    { value: '6', label: '6 — Alchemy' },
    { value: '7', label: '7 — First Aid' },
    { value: '8', label: '8 — Enchanting' },
    { value: '9', label: '9 — Fishing' },
    { value: '10', label: '10 — Jewelcrafting' },
    { value: '11', label: '11 — Inscription' }
  ],
  '11': [
    { value: '2', label: '2 — Quiver' },
    { value: '3', label: '3 — Ammo Pouch' }
  ],
  '12': [
    { value: '0', label: '0 — Quest' }
  ],
  '13': [
    { value: '0', label: '0 — Key' },
    { value: '1', label: '1 — Lockpick' }
  ],
  '14': [
    { value: '0', label: '0 — Permanent' }
  ],
  '15': [
    { value: '0', label: '0 — Junk' },
    { value: '1', label: '1 — Reagent' },
    { value: '2', label: '2 — Pet' },
    { value: '3', label: '3 — Holiday' },
    { value: '4', label: '4 — Other' },
    { value: '5', label: '5 — Mount' }
  ],
  '16': [
    { value: '1', label: '1 — Warrior' },
    { value: '2', label: '2 — Paladin' },
    { value: '3', label: '3 — Hunter' },
    { value: '4', label: '4 — Rogue' },
    { value: '5', label: '5 — Priest' },
    { value: '6', label: '6 — Death Knight' },
    { value: '7', label: '7 — Shaman' },
    { value: '8', label: '8 — Mage' },
    { value: '9', label: '9 — Warlock' },
    { value: '11', label: '11 — Druid' }
  ],
  '17': [
    { value: '0', label: '0 — Battle Pet' }
  ]
}

export const GENERIC_SUBCLASS: Array<SubclassOption> = [
  { value: '0', label: '0 — Other' }
]

const CLASS_LABELS: Record<string, string> = {
  '0': 'Consumable',
  '1': 'Container',
  '2': 'Weapon',
  '3': 'Gem',
  '4': 'Armor',
  '5': 'Reagent',
  '6': 'Projectile',
  '7': 'Trade Goods',
  '9': 'Recipe',
  '11': 'Quiver',
  '12': 'Quest',
  '13': 'Key',
  '14': 'Permanent',
  '15': 'Miscellaneous',
  '16': 'Glyph',
  '17': 'Battle Pet'
}

export function classLabelFromValue(value: string | undefined): string {
  return value ? (CLASS_LABELS[value] ?? value) : '—'
}

export function getSubclassOptions(
  classId: string | undefined,
  currentSubclass?: string
): Array<SubclassOption> {
  const base = classId !== undefined && SUBCLASS_BY_CLASS[classId]
    ? [...SUBCLASS_BY_CLASS[classId]]
    : [...GENERIC_SUBCLASS]
  if (currentSubclass !== undefined && currentSubclass !== '' && !base.some((o) => o.value === currentSubclass)) {
    base.push({ value: currentSubclass, label: `${currentSubclass} — Unknown` })
  }
  return base
}

export function subclassLabelFromValue(
  classId: string | undefined,
  subclassId: string | undefined
): string {
  if (subclassId == null || subclassId === '') return '—'
  if (!classId) return subclassId
  const list = SUBCLASS_BY_CLASS[classId]
  if (!list) return subclassId
  const found = list.find((o) => o.value === subclassId)
  if (!found) return subclassId
  const parts = found.label.split(' — ')
  return parts.length > 1 ? parts[1] : found.label
}
