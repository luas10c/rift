import { afterEach, describe, expect, it, vi } from 'vitest'

import * as dbBridge from '#/bridge/database'
import * as ressourcesBridge from '#/bridge/resources'
import { i18n } from '#/i18n'

import {
  __clearTooltipCaches,
  estimateMopArmor,
  estimateMopWeaponDamage,
  fetchItemTooltipData,
  formatItemTooltipData,
  resolveTooltipDetails
} from '#/utils/item-tooltip-data'

function makeSpellRecord(
  overrides: Partial<ressourcesBridge.SpellFileRecord> & { id: number }
): ressourcesBridge.SpellFileRecord {
  return {
    source: 'dbc',
    ...overrides
  }
}

const emptyShared: ressourcesBridge.SharedDbcData = {
  castTimes: {},
  ranges: {},
  durations: {},
  radii: {},
  spellIcons: {}
}

describe('item-tooltip-data', () => {
  it('formats weapon with min/max damage, speed and calculated DPS', () => {
    const data = formatItemTooltipData({
      entry: '49623',
      name: 'Shadowmourne',
      quality: '5',
      class: '2',
      subclass: '1', // 2H Axe
      inventorytype: '17', // Two-Hand
      itemlevel: '284',
      dmg_min1: '954',
      dmg_max1: '1592',
      delay: '3700',
      bonding: '1',
      stat_type1: '4', // Strength
      stat_value1: '223',
      stat_type2: '7', // Stamina
      stat_value2: '198',
      stat_type3: '32', // Critical Rating
      stat_value3: '114',
      stat_type4: '44', // Armor Penetration
      stat_value4: '114',
      socketcolor_1: '2', // Red
      socketcolor_2: '2', // Red
      socketcolor_3: '2', // Red
      socketbonus: '2870',
      maxdurability: '145',
      requiredlevel: '80',
      description: 'A thousand souls scream in agony within the blade.',
      sellprice: '274850'
    })

    expect(data.name).toBe('Shadowmourne')
    expect(data.qualityColor).toBe('#FF8000') // Legendary
    expect(data.itemLevel).toBe(284)
    expect(data.bondingText).toBe('Binds when picked up')
    expect(data.slotText).toBe('Two-Hand')
    expect(data.subtypeText).toBe('Axe (Two-Hand)')
    expect(data.weapon).toBeDefined()
    expect(data.weapon?.minDamage).toBe(954)
    expect(data.weapon?.maxDamage).toBe(1592)
    expect(data.weapon?.speed).toBe('3.70')
    // DPS: ((954 + 1592) / 2) / 3.7 = 1273 / 3.7 = 344.054 -> 344.1
    expect(data.weapon?.dps).toBe('344.1')
    expect(data.primaryStats).toEqual([
      { text: '+223 Strength' },
      { text: '+198 Stamina' }
    ])
    expect(data.secondaryStats).toEqual([
      { text: 'Equip: Increases your critical strike rating by 114.', isRating: true },
      { text: 'Equip: Increases your armor penetration rating by 114.', isRating: true }
    ])
    expect(data.sockets).toHaveLength(3)
    expect(data.sockets[0]).toEqual({ type: 'red', color: '#FF4D4D', label: 'Red Socket' })
    expect(data.durabilityText).toBe('Durability 145 / 145')
    expect(data.requiredLevel).toBe(80)
    expect(data.description).toBe('"A thousand souls scream in agony within the blade."')
    expect(data.sellPrice).toEqual({ gold: 27, silver: 48, copper: 50 })
  })

  it('formats armor with armor, resistances, block and class restriction', () => {
    const data = formatItemTooltipData({
      entry: '51211',
      name: 'Sanctified Ymirjar Lord\'s Breastplate',
      quality: '4', // Epic
      class: '4', // Armor
      subclass: '4', // Plate
      inventorytype: '5', // Chest
      itemlevel: '277',
      armor: '2694',
      frost_res: '20',
      shadow_res: '15',
      stat_type1: '4', // Strength
      stat_value1: '198',
      stat_type2: '7', // Stamina
      stat_value2: '230',
      allowableclass: '1', // Warrior only (bit 0 = 1)
      flags: '8', // HEROIC_TOOLTIP
      sellprice: '193420'
    })

    expect(data.isHeroic).toBe(true)
    expect(data.qualityColor).toBe('#A335EE') // Epic
    expect(data.armorText).toBe('2694 Armor')
    expect(data.slotText).toBe('Chest')
    expect(data.subtypeText).toBe('Plate')
    expect(data.resistances).toEqual([
      '+20 Frost Resistance',
      '+15 Shadow Resistance'
    ])
    // Allowable-class flag labels are localized (pt-BR test env): Warrior → Guerreiro
    expect(data.allowableClasses).toBe('Classes: Guerreiro')
  })

  it('formats heirloom items as Binds to account', () => {
    const data = formatItemTooltipData({
      entry: '42944',
      name: 'Bloodied Arcanite Reaper',
      quality: '7',
      class: '2',
      subclass: '1',
      inventorytype: '17',
      bonding: '1'
    })

    expect(data.qualityColor).toBe('#00CCFF')
    expect(data.bondingText).toBe('Binds to account')
  })

  it('formats container slots for bags', () => {
    const data = formatItemTooltipData({
      entry: '41599',
      name: 'Frostweave Bag',
      quality: '2',
      class: '1',
      subclass: '0',
      containerslots: '16',
      bonding: '2',
      sellprice: '5000'
    })

    expect(data.containerSlotsText).toBe('16 Slot Bag')
    expect(data.slotText).toBeNull()
  })

  it('handles unique and unique-equipped items', () => {
    const unique = formatItemTooltipData({
      entry: '1',
      name: 'Ring of Power',
      quality: '3',
      maxcount: '1'
    })
    expect(unique.uniqueText).toBe('Unique')

    const uniqueEquipped = formatItemTooltipData({
      entry: '2',
      name: 'Ashen Band',
      quality: '4',
      flags: '32768' // Unique-Equipped bit
    })
    expect(uniqueEquipped.uniqueText).toBe('Unique-Equipped')
  })

  it('formats spells and effects correctly', () => {
    const data = formatItemTooltipData({
      entry: '33829',
      name: 'Hex Shrunken Head',
      quality: '4',
      spellid_1: '43716',
      spelltrigger_1: '0', // Use
      spellcooldown_1: '120000',
      spellid_2: '33829',
      spelltrigger_2: '1' // Equip
    })

    expect(data.spells).toHaveLength(2)
    expect(data.spells[0].trigger).toBe('Use: ')
    expect(data.spells[0].text).toContain('Use: Spell #43716 (120 sec cooldown)')
    expect(data.spells[1].trigger).toBe('Equip: ')
    expect(data.spells[1].text).toContain('Equip: Spell #33829')
  })

  it('handles item with no sell price', () => {
    const data = formatItemTooltipData({
      entry: '1',
      name: 'No Sell Item',
      sellprice: '0'
    })
    expect(data.sellPrice).toBeNull()
    expect(data.noSellPrice).toBe(true)
  })

  it('filters allowable classes by engine expansion (omits Monk on 3.3.5a, includes Monk on SkyFire 5.4.8)', async () => {
    await i18n.changeLanguage('en-US')
    const wotlkAc = formatItemTooltipData(
      { entry: '1', name: 'Test', allowableclass: String(1 | 512) },
      'azerothcore-335a'
    )
    expect(wotlkAc.allowableClasses).toBe('Classes: Warrior')
    expect(wotlkAc.i18n?.allowableClassMasks).toEqual([1])

    const wotlkTc = formatItemTooltipData(
      { entry: '1', name: 'Test', allowableclass: String(1 | 512) },
      'trinitycore-335a'
    )
    expect(wotlkTc.allowableClasses).toBe('Classes: Warrior')
    expect(wotlkTc.i18n?.allowableClassMasks).toEqual([1])

    const mopSf = formatItemTooltipData(
      { entry: '1', name: 'Test', allowableclass: String(1 | 512) },
      'skyfire-548'
    )
    expect(mopSf.allowableClasses).toBe('Classes: Warrior, Monk')
    expect(mopSf.i18n?.allowableClassMasks).toEqual([1, 512])
  })

  it('leaves socket bonus #3312 and spells unresolved synchronously (text comes from DB/DBC)', () => {
    const data = formatItemTooltipData({
      entry: '49623',
      name: 'Shadowmourne',
      quality: '5',
      socketcolor_1: '2',
      socketbonus: '3312',
      spellid_1: '71903',
      spelltrigger_1: '1',
      spellid_2: '43716',
      spelltrigger_2: '5'
    })

    expect(data.socketBonusId).toBe(3312)
    expect(data.socketBonusText).toBeNull()
    expect(data.socketBonus).toBe('Socket Bonus: (Bonus #3312)')
    expect(data.spells[0].spellName).toBeUndefined()
    expect(data.spells[0].resolvedDescription).toBeNull()
    expect(data.spells[0].text).toContain('Spell #71903')
    expect(data.spells[1].trigger).toBe('Cast: ')
    expect(data.spells[1].resolvedDescription).toBeNull()
  })

  it('keeps socket bonus #3312 and spell #71903 in the source language (no code-side translation)', async () => {
    vi.spyOn(dbBridge, 'executeQuery').mockResolvedValue({
      columns: [],
      rows: [],
      limit: 100,
      hasNext: false,
      nextCursor: null
    })
    vi.spyOn(ressourcesBridge, 'getSpellRecord').mockImplementation(
      async (_engine, _build, _lang, spellId) =>
        spellId === 71903
          ? makeSpellRecord({
              id: 71903,
              name: { enUs: 'Item - Shadowmourne Legendary' },
              description: {
                enUs: 'Your melee attacks have a chance to drain a Soul Fragment granting you 30 Strength.'
              }
            })
          : null
    )
    vi.spyOn(ressourcesBridge, 'getSharedDbcData').mockResolvedValue(emptyShared)
    vi.spyOn(ressourcesBridge, 'getEnchantmentRecord').mockImplementation(
      async (_build, _lang, id) => (id === 3312 ? '+8 Strength' : null)
    )

    try {
      const base = formatItemTooltipData({
        entry: '49623',
        name: 'Shadowmourne',
        socketbonus: '3312',
        spellid_1: '71903',
        spelltrigger_1: '1'
      })

      const { data: resolved, release } = await resolveTooltipDetails('azerothcore-335a', base)
      try {
        expect(resolved.socketBonusText).toBe('+8 Strength')
        expect(resolved.spells[0].resolvedDescription).toContain('drain a Soul Fragment')
      } finally {
        release()
      }
    } finally {
      vi.restoreAllMocks()
      __clearTooltipCaches()
    }
  })

  describe('DB resolution', () => {
    afterEach(() => {
      vi.restoreAllMocks()
      __clearTooltipCaches()
    })

    it('resolves custom spell via record fallback and socket bonus from DB', async () => {
      const spellSpy = vi.spyOn(ressourcesBridge, 'getSpellRecord').mockImplementation(
        async (_engine, _build, _lang, spellId) =>
          spellId === 999001
            ? makeSpellRecord({
                id: 999001,
                name: { enUs: 'Custom Aura' },
                description: { enUs: 'Use: Restores 0 health.' },
                source: 'db'
              })
            : null
      )
      vi.spyOn(ressourcesBridge, 'getSharedDbcData').mockResolvedValue(emptyShared)
      vi.spyOn(ressourcesBridge, 'getEnchantmentRecord').mockResolvedValue(null)
      const querySpy = vi.spyOn(dbBridge, 'executeQuery').mockImplementation(async ({ query }) => {
        if (query.includes('spellitemenchantment_dbc')) {
          return {
            columns: ['ID', 'Name_Lang_enUS'],
            rows: [['9991', '+12 Stamina']],
            elapsedMs: 1,
            limit: 100,
            hasNext: false,
            nextCursor: null
          }
        }
        return { columns: [], rows: [], elapsedMs: 1, limit: 100, hasNext: false, nextCursor: null }
      })

      const base = formatItemTooltipData({
        entry: '90001',
        name: 'Custom Blade',
        socketbonus: '9991',
        spellid_1: '999001',
        spelltrigger_1: '0'
      })

      const { data: resolved, release } = await resolveTooltipDetails('trinitycore-335a', base)
      try {
        expect(spellSpy).toHaveBeenCalledWith('azerothcore-335a', '12340', 'en-US', 999001)
        expect(querySpy).toHaveBeenCalled()
        expect(resolved.socketBonusText).toBe('+12 Stamina')
        expect(resolved.spells[0].spellName).toBe('Custom Aura')
        expect(resolved.spells[0].resolvedDescription).toBe('Use: Restores 0 health.')
      } finally {
        release()
      }
    })

    it('resolves mount spells (55884 + 71810), compound socket bonus, and item set from generated records', async () => {
      vi.spyOn(dbBridge, 'executeQuery').mockResolvedValue({
        columns: [],
        rows: [],
        limit: 100,
        hasNext: false,
        nextCursor: null
      })
      const records: Record<number, ressourcesBridge.SpellFileRecord> = {
        55884: makeSpellRecord({
          id: 55884,
          name: { enUs: 'Learn Spell' },
          description: { enUs: 'Teaches you how to summon this mount.' }
        }),
        71810: makeSpellRecord({
          id: 71810,
          name: { enUs: 'Wrathful Gladiator\'s Frost Wyrm' },
          description: {
            enUs: 'Summons and dismisses a rideable Wrathful Gladiator\'s Frost Wyrm. This is a very fast mount.'
          }
        })
      }
      const spellSpy = vi.spyOn(ressourcesBridge, 'getSpellRecord').mockImplementation(
        async (_engine, _build, _lang, spellId) => records[spellId] ?? null
      )
      vi.spyOn(ressourcesBridge, 'getSharedDbcData').mockResolvedValue(emptyShared)
      const enchantSpy = vi.spyOn(ressourcesBridge, 'getEnchantmentRecord').mockImplementation(
        async (_build, _lang, id) => (id === 4101 ? '+4 Agility and +6 Stamina' : null)
      )
      const itemSetSpy = vi.spyOn(ressourcesBridge, 'getItemSetRecord').mockImplementation(
        async (_build, _lang, id) => (id === 899 ? 'Sanctified Ymirjar Lord\'s Battlegear' : null)
      )

      const base = formatItemTooltipData({
        entry: '50435',
        name: 'Wrathful Gladiator\'s Frost Wyrm',
        class: '15',
        subclass: '5',
        socketbonus: '4101',
        itemset: '899',
        spellid_1: '55884',
        spelltrigger_1: '0',
        spellid_2: '71810',
        spelltrigger_2: '6'
      })

      const { data: resolved, release } = await resolveTooltipDetails('azerothcore-335a', base)
      try {
        expect(spellSpy).toHaveBeenCalled()
        expect(enchantSpy).toHaveBeenCalledWith('12340', 'en-US', 4101)
        expect(itemSetSpy).toHaveBeenCalledWith('12340', 'en-US', 899)
        expect(resolved.socketBonusText).toBe('+4 Agility and +6 Stamina')
        expect(resolved.itemSetName).toBe('Sanctified Ymirjar Lord\'s Battlegear')
        expect(resolved.spells[0].resolvedDescription).toBe('Teaches you how to summon this mount.')
        expect(resolved.spells[1].resolvedDescription).toBe(
          'Summons and dismisses a rideable Wrathful Gladiator\'s Frost Wyrm. This is a very fast mount.'
        )
      } finally {
        release()
      }
    })

    it('passes through localized spell descriptions and socket bonuses verbatim (source language wins)', async () => {
      const records: Record<number, ressourcesBridge.SpellFileRecord> = {
        55884: makeSpellRecord({
          id: 55884,
          name: { enUs: 'Apprentissage' },
          description: { enUs: 'Vous apprend à invoquer cette monture.' }
        }),
        71810: makeSpellRecord({
          id: 71810,
          name: { enUs: 'Destrier de la mort cramoisi' },
          description: { enUs: 'Augmente la vitesse de 100%.' }
        })
      }
      vi.spyOn(ressourcesBridge, 'getSpellRecord').mockImplementation(
        async (_engine, _build, _lang, spellId) => records[spellId] ?? null
      )
      vi.spyOn(ressourcesBridge, 'getSharedDbcData').mockResolvedValue(emptyShared)
      vi.spyOn(ressourcesBridge, 'getEnchantmentRecord').mockImplementation(
        async (_build, _lang, id) => (id === 3875 ? '+4 Agilité et +6 Endurance' : null)
      )

      const base = formatItemTooltipData({
        entry: '52200',
        name: 'Crimson Deathcharger',
        spellid_1: '55884',
        spelltrigger_1: '6',
        spellid_2: '71810',
        spelltrigger_2: '0',
        socketbonus: '3875'
      })

      const { data: resolved, release } = await resolveTooltipDetails('azerothcore-335a', base)
      try {
        expect(resolved.spells[0].resolvedDescription).toBe('Vous apprend à invoquer cette monture.')
        expect(resolved.spells[1].resolvedDescription).toBe('Augmente la vitesse de 100%.')
        expect(resolved.socketBonusText).toBe('+4 Agilité et +6 Endurance')
      } finally {
        release()
      }
    })

    it('lists remaining item set pieces from the database', async () => {
      const querySpy = vi.spyOn(dbBridge, 'executeQuery').mockImplementation(async ({ query }) => {
        if (query.includes('itemset')) {
          return {
            columns: ['entry', 'name'],
            rows: [
              ['50817', 'Sanctified Ymirjar Lord\'s Battlegear Helm'],
              ['50818', 'Sanctified Ymirjar Lord\'s Battlegear Chestpiece']
            ],
            elapsedMs: 1,
            limit: 100,
            hasNext: false,
            nextCursor: null
          }
        }
        return { columns: [], rows: [], elapsedMs: 1, limit: 100, hasNext: false, nextCursor: null }
      })
      vi.spyOn(ressourcesBridge, 'getSpellRecord').mockResolvedValue(null)
      vi.spyOn(ressourcesBridge, 'getSharedDbcData').mockResolvedValue(emptyShared)
      vi.spyOn(ressourcesBridge, 'getItemSetRecord').mockResolvedValue(
        'Sanctified Ymirjar Lord\'s Battlegear'
      )

      const base = formatItemTooltipData({
        entry: '50817',
        name: 'Sanctified Ymirjar Lord\'s Battlegear Helm',
        itemset: '899'
      })

      const { data: resolved, release } = await resolveTooltipDetails('azerothcore-335a', base)
      try {
        expect(resolved.itemSetName).toBe('Sanctified Ymirjar Lord\'s Battlegear')
        expect(resolved.itemSetPieces).toEqual([
          { entry: 50817, name: 'Sanctified Ymirjar Lord\'s Battlegear Helm' },
          { entry: 50818, name: 'Sanctified Ymirjar Lord\'s Battlegear Chestpiece' }
        ])
        const piecesQuery = querySpy.mock.calls.find(
          ([args]) => typeof args?.query === 'string' && (args.query as string).includes('itemset')
        )
        expect(piecesQuery).toBeTruthy()
      } finally {
        release()
      }
    })

    it('loads SkyFire tooltip stats/prices via plain-row fallback when aux joins fail', async () => {
      __clearTooltipCaches()
      const columns = [
        'entry',
        'name',
        'displayid',
        'Quality',
        'Class',
        'SubClass',
        'InventoryType',
        'ItemLevel',
        'RequiredLevel',
        'BuyPrice',
        'SellPrice',
        'Bonding',
        'AllowableClass',
        'AllowableRace',
        'stat_type1',
        'stat_value1',
        'stat_type2',
        'stat_value2',
        'spellid_1',
        'spelltrigger_1',
        'spellcharges_1',
        'spellcooldown_1',
        'description'
      ]
      const row = [
        '19019',
        'Thunderfury, Blessed Blade of the Windseeker',
        '999999',
        '5',
        '2',
        '7',
        '13',
        '80',
        '60',
        '274850',
        '123456',
        '1',
        '-1',
        '-1',
        '4',
        '120',
        '7',
        '150',
        '0',
        '0',
        '0',
        '0',
        ''
      ]
      vi.spyOn(dbBridge, 'executeQuery').mockImplementation(async ({ query }) => {
        const q = String(query)
        if (q.includes('item_template_addon')) {
          return {
            columns: ['flagsCustom', 'FoodType', 'MinMoneyLoot', 'MaxMoneyLoot', 'spellppmRate_1'],
            rows: [['0', '0', '0', '0', '0']],
            limit: 1,
            hasNext: false,
            nextCursor: null
          }
        }
        if (q.includes('item_script_names')) {
          throw new Error('Table does not exist')
        }
        if (q.includes('item_template')) {
          return { columns, rows: [row], limit: 1, hasNext: false, nextCursor: null }
        }
        return { columns: [], rows: [], limit: 1, hasNext: false, nextCursor: null }
      })

      const { data, release } = await fetchItemTooltipData('skyfire-548', 19019)
      try {
        expect(data).not.toBeNull()
        expect(data?.primaryStats).toEqual([
          { text: '+120 Strength' },
          { text: '+150 Stamina' }
        ])
        expect(data?.sellPrice).toEqual({ gold: 12, silver: 34, copper: 56 })
      } finally {
        release()
      }
    })

    it('marks 105644 (Flags & 8 + FlagsExtra & 0x40000000) as Heroic Warforged only on skyfire-548', () => {
      const form = {
        entry: '105644',
        name: 'Xal\'atoh, Desecrated Image of Gorehowl',
        quality: '4',
        itemlevel: '572',
        flags: '8',
        flagsextra: '1073750016'
      }
      const mop = formatItemTooltipData(form, 'skyfire-548')
      expect(mop.isHeroic).toBe(true)
      expect(mop.isHeroicWarforged).toBe(true)

      const wotlk = formatItemTooltipData(form, 'azerothcore-335a')
      expect(wotlk.isHeroic).toBe(true)
      expect(wotlk.isHeroicWarforged).toBe(false)
    })

    it('does not treat FlagsExtra bit 0 (HORDE_ONLY) or flagsCustom bit 0 as Heroic (e.g. Season 14 item 100553)', () => {
      const data = formatItemTooltipData(
        {
          entry: '100553',
          name: 'Grievous Gladiator\'s Plate Chestpiece',
          quality: '4',
          itemlevel: '522',
          flags: '0',
          flagsextra: '1', // HORDE_ONLY
          flagscustom: '1' // DURATION_REAL_TIME
        },
        'skyfire-548'
      )
      expect(data.isHeroic).toBe(false)
      expect(data.isHeroicWarforged).toBe(false)
    })

    it('resolves 18414 ItemNameDescription (e.g. Heroic Warforged) only for skyfire-548', async () => {
      const spy = vi.spyOn(ressourcesBridge, 'getItemNameDescription').mockResolvedValue({
        id: 15,
        text: 'Heroic Warforged',
        color: '#00FF00'
      })

      const base = formatItemTooltipData(
        {
          entry: '105644',
          name: 'Xal\'atoh, Desecrated Image of Gorehowl',
          quality: '4',
          itemlevel: '572',
          flags: '8',
          flagsextra: '1073750016'
        },
        'skyfire-548'
      )

      const wotlkRes = await resolveTooltipDetails('azerothcore-335a', base, 'en-US')
      try {
        expect(wotlkRes.data.nameDescription).toBeNull()
        expect(spy).not.toHaveBeenCalled()
      } finally {
        wotlkRes.release()
      }

      const mopRes = await resolveTooltipDetails('skyfire-548', base, 'en-US')
      try {
        expect(spy).toHaveBeenCalledWith('18414', 'en-US', 105644)
        expect(mopRes.data.nameDescription).toBe('Heroic Warforged')
        expect(mopRes.data.nameDescriptionColor).toBe('#00FF00')
      } finally {
        mopRes.release()
      }
    })

    it('estimates weapon min/max damage and DPS on skyfire-548 when dmg_min1/dmg_max1 are absent', () => {
      const data = formatItemTooltipData(
        {
          entry: '49623',
          name: 'Shadowmourne',
          quality: '5',
          class: '2',
          subclass: '1',
          inventorytype: '17',
          itemlevel: '284',
          delay: '3700'
        },
        'skyfire-548'
      )

      expect(data.weapon).not.toBeNull()
      expect(data.weapon?.speed).toBe('3.70')
      expect(data.weapon?.dps).toBe('344.1')
      expect(data.weapon?.minDamage).toBeGreaterThan(900)
      expect(data.weapon?.maxDamage).toBeGreaterThan(data.weapon!.minDamage)
      expect(data.weapon?.damageType).toBe('Physical')
    })

    it('respects dmg_range variance and caster weapon flag in estimateMopWeaponDamage', () => {
      const shadowmourneWithVariance = estimateMopWeaponDamage({
        itemLevel: 284,
        quality: 5,
        subclass: 1,
        inventoryType: 17,
        delayMs: 3700,
        dmgRange: 0.5
      })
      expect(shadowmourneWithVariance?.minDamage).toBe(954)
      expect(shadowmourneWithVariance?.maxDamage).toBe(1592)

      const melee1h = estimateMopWeaponDamage({
        itemLevel: 553,
        quality: 4,
        subclass: 7,
        inventoryType: 13,
        delayMs: 2600
      })
      const caster1h = estimateMopWeaponDamage({
        itemLevel: 553,
        quality: 4,
        subclass: 7,
        inventoryType: 21,
        delayMs: 2600,
        flagsExtra: 0x200
      })
      expect(melee1h).not.toBeNull()
      expect(caster1h).not.toBeNull()
      expect(caster1h!.dps).toBeLessThan(melee1h!.dps)
    })

    it('estimates armor on skyfire-548 when armor column is absent', () => {
      const plateChest = formatItemTooltipData(
        {
          entry: '99195',
          name: 'Breastplate of the Prehistoric Marauder',
          quality: '4',
          class: '4',
          subclass: '4',
          inventorytype: '5',
          itemlevel: '553'
        },
        'skyfire-548'
      )
      expect(plateChest.armorText).toMatch(/^\d+ Armor$/)
      expect(plateChest.i18n?.armor).toBeGreaterThan(5000)

      const shieldArmor = estimateMopArmor({ itemLevel: 553, quality: 4, subclass: 6, inventoryType: 14 })
      const clothHeadArmor = estimateMopArmor({ itemLevel: 553, quality: 4, subclass: 1, inventoryType: 1 })
      const ringArmor = estimateMopArmor({ itemLevel: 553, quality: 4, subclass: 0, inventoryType: 11 })
      expect(shieldArmor).toBeGreaterThan(15000)
      expect(clothHeadArmor).toBeGreaterThan(500)
      expect(ringArmor).toBeNull()
    })
  })
})
