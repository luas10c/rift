import { afterEach, describe, expect, it } from 'vitest'

import { clearExtensionEngines, registerExtensionEngine } from '#/engines/registry'
import azerothcoreSpec from '../../src-tauri/src/extension/builtin/engine-azerothcore-335a/engine.json'
import {
  createEmptySpellclickRow,
  createEmptyVehicleAccessoryRow,
  invalidSpellclickRows,
  invalidVehicleAccessoryRows,
  mapSpellclickRow,
  mapVehicleAccessoryRow,
  resolveSpellclickVehicleSchema,
  spellclickFullSyncStatements,
  spellclickSelectSql,
  vehicleAccessoryFullSyncStatements,
  vehicleAccessorySelectSql
} from '#/utils/creature-spellclick-vehicle-sql'

afterEach(() => {
  clearExtensionEngines()
})

describe('creature-spellclick-vehicle-sql', () => {
  it('resolves SpellClick and Vehicle Accessory schemas across AC, TC, and SkyFire', () => {
    const ac = resolveSpellclickVehicleSchema('azerothcore-335a')
    expect(ac.spellclick.verifiedColumn).toBeNull()
    expect(ac.vehicleAccessory.verifiedColumn).toBeNull()

    const tc = resolveSpellclickVehicleSchema('trinitycore-335a')
    expect(tc.spellclick.verifiedColumn).toBeNull()
    // TrinityCore 3.3.5a vehicle_template_accessory has no VerifiedBuild column.
    expect(tc.vehicleAccessory.verifiedColumn).toBeNull()

    const sf = resolveSpellclickVehicleSchema('skyfire-548')
    expect(sf.spellclick.npcEntryColumn).toBe('npc_entry')
    expect(sf.vehicleAccessory.verifiedColumn).toBeNull()
  })

  it('builds DELETE + INSERT statements for npc_spellclick_spells and vehicle_template_accessory', () => {
    const scRow = createEmptySpellclickRow(28000)
    scRow.spell_id = '46598'
    scRow.cast_flags = '1'
    scRow.user_type = '0'

    const scStmts = spellclickFullSyncStatements(28000, [scRow], 'azerothcore-335a')
    expect(scStmts).toEqual([
      'DELETE FROM `npc_spellclick_spells` WHERE `npc_entry` = 28000;',
      'INSERT INTO `npc_spellclick_spells` (`npc_entry`, `spell_id`, `cast_flags`, `user_type`) VALUES (28000, 46598, 1, 0);'
    ])

    const vaRow = createEmptyVehicleAccessoryRow(28000, 0)
    vaRow.accessory_entry = '28001'
    vaRow.description = 'Siege turret\'s gunner'
    vaRow.VerifiedBuild = '12340'

    const acVaStmts = vehicleAccessoryFullSyncStatements(28000, [vaRow], 'azerothcore-335a')
    expect(acVaStmts[0]).toBe('DELETE FROM `vehicle_template_accessory` WHERE `entry` = 28000;')
    expect(acVaStmts[1]).toBe(
      'INSERT INTO `vehicle_template_accessory` (`entry`, `accessory_entry`, `seat_id`, `minion`, `description`, `summontype`, `summontimer`) VALUES (28000, 28001, 0, 1, \'Siege turret\'\'s gunner\', 6, 30000);'
    )

    const tcVaStmts = vehicleAccessoryFullSyncStatements(28000, [vaRow], 'trinitycore-335a')
    expect(tcVaStmts[0]).toBe('DELETE FROM `vehicle_template_accessory` WHERE `entry` = 28000;')
    expect(tcVaStmts[1]).toBe(
      'INSERT INTO `vehicle_template_accessory` (`entry`, `accessory_entry`, `seat_id`, `minion`, `description`, `summontype`, `summontimer`) VALUES (28000, 28001, 0, 1, \'Siege turret\'\'s gunner\', 6, 30000);'
    )
  })

  it('supports runtime-registered custom engine specs and validates inputs', () => {
    const reg = registerExtensionEngine('ext.custom-sc', {
      ...azerothcoreSpec,
      id: 'custom-vehicle-core',
      label: 'Custom Vehicle Core',
      shortLabel: 'CUSTOM',
      default: false,
      tables: {
        ...azerothcoreSpec.tables,
        npc_spellclick_spells: {
          table: 'custom_spellclick',
          npcEntryColumn: 'creature_id',
          spellIdColumn: 'spell_id',
          castFlagsColumn: 'cast_flags',
          userTypeColumn: 'user_type',
          verifiedColumn: 'VerifiedBuild'
        },
        vehicle_template_accessory: {
          ...azerothcoreSpec.tables.vehicle_template_accessory,
          table: 'custom_vehicle_accessories'
        }
      }
    })
    expect(reg.ok).toBe(true)

    expect(spellclickSelectSql('custom-vehicle-core')).toBe(
      'SELECT `creature_id`, `spell_id`, `cast_flags`, `user_type`, `VerifiedBuild` FROM `custom_spellclick` WHERE `creature_id` = ? ORDER BY `spell_id` ASC'
    )
    expect(vehicleAccessorySelectSql('custom-vehicle-core')).toContain('FROM `custom_vehicle_accessories`')

    const mappedSc = mapSpellclickRow([28000, 46598, 1, 0, 12340], true)
    expect(mappedSc.VerifiedBuild).toBe('12340')

    const mappedVa = mapVehicleAccessoryRow([28000, 28001, 1, 0, 'Passenger', 8, 0, 12340], true)
    expect(mappedVa.seat_id).toBe('1')
    expect(mappedVa.minion).toBe('0')
    expect(mappedVa.VerifiedBuild).toBe('12340')

    const badSc = createEmptySpellclickRow(10)
    expect(invalidSpellclickRows([badSc])).toEqual([1])

    const badVa = createEmptyVehicleAccessoryRow(10, 0)
    expect(invalidVehicleAccessoryRows([badVa])).toEqual([1])
  })
})
