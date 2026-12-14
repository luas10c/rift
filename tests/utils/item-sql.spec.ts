import { describe, expect, it } from 'vitest'

import { buildItemBatchSql, buildItemFullSql, mapItemTemplateColumn } from '#/utils/item-sql'

const baseForm: Record<string, string> = {
  entry: '17182',
  name: 'Sulfuras, Hand of Ragnaros',
  description: 'Hand of Ragnaros',
  scriptName: '',
  displayid: '30257',
  class: '2',
  subclass: '6',
  soundOverrideSubclass: '-1',
  material: '0',
  sheath: '1',
  randomProperty: '0',
  randomSuffix: '0',
  quality: '5',
  itemLevel: '80',
  requiredLevel: '80',
  inventoryType: '17',
  totemCategory: '0',
  buyPrice: '0',
  sellPrice: '0',
  buyCount: '1',
  minMoneyLoot: '100',
  maxMoneyLoot: '200',
  maxcount: '1',
  stackable: '1',
  containerSlots: '0',
  bonding: '1',
  armor: '150',
  holy_res: '10',
  fire_res: '20',
  nature_res: '0',
  frost_res: '0',
  shadow_res: '0',
  arcane_res: '0',
  delay: '3800',
  ammo_type: '0',
  rangedModRange: '0',
  statsCount: '1',
  dmg_min1: '200',
  dmg_max1: '300',
  dmg_type1: '2',
  dmg_min2: '0',
  dmg_max2: '0',
  dmg_type2: '0',
  scalingStatDistribution: '0',
  scalingStatValue: '1',
  armorDamageModifier: '0',
  block: '0',
  itemset: '0',
  maxDurability: '120',
  area: '0',
  map: '-1',
  startquest: '0',
  pageText: '0',
  languageId: '0',
  pageMaterial: '0',
  requiredSpell: '0',
  requiredSkill: '0',
  requiredSkillRank: '0',
  requiredDisenchantSkill: '0',
  requiredHonorRank: '0',
  requiredCityRank: '0',
  requiredReputationFaction: '0',
  requiredReputationRank: '0',
  allowableClass: '-1',
  allowableRace: '-1',
  duration: '0',
  foodType: '1',
  disenchantID: '0',
  bagFamily: '0',
  gemProperties: '0',
  socketBonus: '0',
  socketColor_1: '0',
  socketContent_1: '0',
  socketColor_2: '0',
  socketContent_2: '0',
  socketColor_3: '0',
  socketContent_3: '0',
  verifiedBuild: '1',
  flags: '0',
  flagsExtra: '0',
  flagsCustom: '0',
  holidayId: '0',
  itemLimitCategory: '0',
  stat_type1: '0',
  stat_value1: '0',
  stat_type2: '0',
  stat_value2: '0',
  spellid_1: '0',
  spelltrigger_1: '0',
  spellcharges_1: '0',
  spellppmRate_1: '0',
  spellcooldown_1: '0',
  spellcategory_1: '0',
  spellcategorycooldown_1: '0'
}

describe('mapItemTemplateColumn', () => {
  it('maps the script column per engine', () => {
    expect(mapItemTemplateColumn('trinitycore-335a', 'scriptName')).toBe('ScriptName')
    expect(mapItemTemplateColumn('azerothcore-335a', 'scriptName')).toBe('ScriptName')
    expect(mapItemTemplateColumn('skyfire-548', 'scriptName')).toBeNull()
  })

  it('maps verifiedBuild per engine', () => {
    expect(mapItemTemplateColumn('azerothcore-335a', 'verifiedBuild')).toBe('VerifiedBuild')
    expect(mapItemTemplateColumn('trinitycore-335a', 'verifiedBuild')).toBe('VerifiedBuild')
    expect(mapItemTemplateColumn('skyfire-548', 'verifiedBuild')).toBe('WDBVerified')
  })

  it('drops skyfire-incompatible column families', () => {
    for (const key of ['armor', 'holy_res', 'dmg_min1', 'ammo_type', 'statsCount', 'block', 'spellppmRate_1', 'minMoneyLoot', 'maxMoneyLoot', 'foodType', 'disenchantID']) {
      expect(mapItemTemplateColumn('skyfire-548', key)).toBeNull()
    }
  })

  it('drops StatsCount on AzerothCore (kept on TrinityCore)', () => {
    expect(mapItemTemplateColumn('azerothcore-335a', 'statsCount')).toBeNull()
    expect(mapItemTemplateColumn('trinitycore-335a', 'statsCount')).toBe('statsCount')
  })

  it('maps MoP 5.4.8 item fields only on skyfire-548', () => {
    expect(mapItemTemplateColumn('skyfire-548', 'flags3')).toBe('Flags3')
    expect(mapItemTemplateColumn('skyfire-548', 'statscalingfactor')).toBe('StatScalingFactor')
    expect(mapItemTemplateColumn('skyfire-548', 'currencysubstitutionid')).toBe('CurrencySubstitutionId')
    expect(mapItemTemplateColumn('skyfire-548', 'currencysubstitutioncount')).toBe('CurrencySubstitutionCount')
    expect(mapItemTemplateColumn('skyfire-548', 'unk430_1')).toBe('unk430_1')
    expect(mapItemTemplateColumn('skyfire-548', 'unk430_2')).toBe('unk430_2')
    expect(mapItemTemplateColumn('skyfire-548', 'stat_unk1_1')).toBe('stat_unk1_1')
    expect(mapItemTemplateColumn('skyfire-548', 'stat_unk2_1')).toBe('stat_unk2_1')
    for (const key of [
      'flags3',
      'statscalingfactor',
      'currencysubstitutionid',
      'currencysubstitutioncount',
      'unk430_1',
      'unk430_2',
      'stat_unk1_1',
      'stat_unk2_1'
    ]) {
      expect(mapItemTemplateColumn('azerothcore-335a', key)).toBeNull()
      expect(mapItemTemplateColumn('trinitycore-335a', key)).toBeNull()
    }
  })
})

describe('buildItemFullSql', () => {
  it('generates DELETE+INSERT for TrinityCore with inline ScriptName and WDBVerified', () => {
    const { sql, statements } = buildItemFullSql('trinitycore-335a', {
      ...baseForm,
      scriptName: 'item_sulfuras'
    })

    expect(statements[0]).toMatch(/^DELETE FROM `item_template` WHERE `entry` = 17182;$/)
    // Full-sync emits DELETE + INSERT with a column list (no UPDATE assignments).
    expect(sql).toContain('`ScriptName`,')
    expect(sql).toContain('\'item_sulfuras\', 30257')
    expect(sql).toContain('`VerifiedBuild`,')
    expect(sql).toContain('`dmg_min1`,')
    expect(sql).toContain('`holy_res`,')
    expect(sql).toContain('`dmg_type1`,')
    expect(sql).toContain('`ammo_type`,')
    expect(sql).toContain('`socketColor_1`,')
    expect(sql).not.toContain('`WDBVerified`')
    expect(sql).not.toContain('item_script_names')
    expect(sql).not.toContain('item_template_addon')
  })

  it('generates DELETE+INSERT for AzerothCore without StatsCount and with inline ScriptName', () => {
    const { sql, statements } = buildItemFullSql('azerothcore-335a', {
      ...baseForm,
      scriptName: 'item_sulfuras'
    })

    expect(statements[0]).toMatch(/^DELETE FROM `item_template`/)
    expect(sql).toContain('`VerifiedBuild`,')
    expect(sql).toContain('`dmg_min1`,')
    expect(sql).toContain('`ScriptName`,')
    expect(sql).toContain('\'item_sulfuras\', 30257')
    expect(sql).not.toContain('`StatsCount`')
    expect(sql).not.toContain('`statsCount`')
    expect(sql).not.toContain('item_script_names')
  })

  it('generates a delete from item_script_names when the script is cleared on SkyFire', () => {
    const { sql } = buildItemFullSql('skyfire-548', baseForm)
    expect(sql).toContain('DELETE FROM `item_script_names` WHERE `Id` = 17182;')
  })

  it('excludes 3.3.5a-only columns from SkyFire and routes money/food to item_template_addon', () => {
    const { sql } = buildItemFullSql('skyfire-548', {
      ...baseForm,
      scriptName: 'item_sulfuras'
    })

    expect(sql).not.toContain('`dmg_min1`')
    expect(sql).not.toContain('`armor`')
    expect(sql).not.toContain('`holy_res`')
    expect(sql).not.toContain('`ammo_type`')
    expect(sql).not.toContain('`spellppmRate_1`')
    expect(sql).not.toContain('`block`')
    expect(sql).not.toContain('`statsCount`')
    expect(sql).not.toContain('`scalingStatValue`')
    expect(sql).not.toContain('`minMoneyLoot`')
    expect(sql).not.toContain('`maxMoneyLoot`')
    expect(sql).not.toContain('`foodType`')
    expect(sql).not.toContain('`RequiredDisenchantSkill`')
    expect(sql).not.toContain('`DisenchantID`')
    expect(sql).toContain('`WDBVerified`,')
    expect(sql).toContain('INSERT INTO `item_script_names`')
    expect(sql).not.toContain('`flagsCustom`')
    expect(sql).not.toContain('`maxDurability`')
    expect(sql).toContain('INSERT INTO `item_template_addon` (`Id`, `FlagsCu`, `FoodType`, `MinMoneyLoot`, `MaxMoneyLoot`, `SpellPPMChance`) VALUES (17182, 0, 1, 100, 200, 0)')
  })

  it('escapes single quotes in the script name', () => {
    const { sql } = buildItemFullSql('skyfire-548', {
      ...baseForm,
      scriptName: 'item_o\'clock'
    })
    expect(sql).toContain('VALUES (17182, \'item_o\'\'clock\')')
  })
})

describe('buildItemBatchSql', () => {
  const changed = { ...baseForm, name: 'Sulfuras, Hand of Ragnaros (Heroic)' }

  it('only includes changed columns for TrinityCore', () => {
    const { sql } = buildItemBatchSql('trinitycore-335a', baseForm, changed)
    expect(sql).toContain('`name` = \'Sulfuras, Hand of Ragnaros (Heroic)\'')
    expect(sql).not.toContain('`armor`')
    expect(sql).toContain('WHERE `entry` = 17182;')
  })

  it('emits only an item_script_names statement when only the script changed on SkyFire', () => {
    const scripted = { ...baseForm, scriptName: 'item_sulfuras' }
    const { statements, sql } = buildItemBatchSql('skyfire-548', baseForm, scripted)

    expect(statements).toEqual([
      'INSERT INTO `item_script_names` (`Id`, `ScriptName`) VALUES (17182, \'item_sulfuras\') ON DUPLICATE KEY UPDATE `ScriptName` = VALUES(`ScriptName`);'
    ])
    expect(sql).not.toContain('UPDATE `item_template`')
  })

  it('emits only a template update for AzerothCore script changes', () => {
    const scripted = { ...baseForm, scriptName: 'item_sulfuras' }
    const { statements } = buildItemBatchSql('azerothcore-335a', baseForm, scripted)

    expect(statements).toHaveLength(1)
    expect(statements[0]).toContain('UPDATE `item_template` SET `ScriptName` = \'item_sulfuras\' WHERE `entry` = 17182;')
  })

  it('emits only a template update for TrinityCore script changes', () => {
    const scripted = { ...baseForm, scriptName: 'item_sulfuras' }
    const { statements } = buildItemBatchSql('trinitycore-335a', baseForm, scripted)

    expect(statements).toHaveLength(1)
    expect(statements[0]).toContain('UPDATE `item_template` SET `ScriptName` = \'item_sulfuras\' WHERE `entry` = 17182;')
  })

  it('emits only an addon statement for SkyFire money/food changes', () => {
    const money = { ...baseForm, minMoneyLoot: '500' }
    const { statements } = buildItemBatchSql('skyfire-548', baseForm, money)

    expect(statements).toEqual([
      'INSERT INTO `item_template_addon` (`Id`, `FlagsCu`, `FoodType`, `MinMoneyLoot`, `MaxMoneyLoot`, `SpellPPMChance`) VALUES (17182, 0, 1, 500, 200, 0) ON DUPLICATE KEY UPDATE `FlagsCu` = VALUES(`FlagsCu`), `FoodType` = VALUES(`FoodType`), `MinMoneyLoot` = VALUES(`MinMoneyLoot`), `MaxMoneyLoot` = VALUES(`MaxMoneyLoot`), `SpellPPMChance` = VALUES(`SpellPPMChance`);'
    ])
  })

  it('generates nothing when nothing changed for an empty script on AzerothCore', () => {
    const { statements } = buildItemBatchSql('azerothcore-335a', baseForm, baseForm)
    expect(statements).toEqual([])
  })

  it('uses the baseline entry in WHERE when the primary key is changed', () => {
    const renamed = { ...baseForm, entry: '17183', name: 'Sulfuras II' }
    const { statements } = buildItemBatchSql('trinitycore-335a', baseForm, renamed)

    expect(statements).toHaveLength(1)
    expect(statements[0]).toContain('`entry` = 17183')
    expect(statements[0]).toContain('WHERE `entry` = 17182;')
  })
})
