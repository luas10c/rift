import { describe, expect, it } from 'vitest'

import {
  addonFullSyncStatements,
  addonSelectSql,
  invalidAddonRows,
  mapAddonRow,
  mapTemplateAddonRow,
  templateAddonFullSyncStatements,
  templateAddonSelectSql
} from '#/utils/creature-addon-sql'

describe('creature-addon-sql engine schemas', () => {
  it('uses bytes1/bytes2 on AzerothCore 3.3.5a', () => {
    const select = templateAddonSelectSql('azerothcore-335a')
    expect(select).toContain('`bytes1`, `bytes2`')
    expect(select).toContain('`visibilityDistanceType`')
    expect(select).not.toContain('`StandState`')

    const row = mapTemplateAddonRow([100, 0, 0, 1, 2, 0, 0, '12345'], 'azerothcore-335a')
    expect(row.bytes1).toBe('1')
    expect(row.bytes2).toBe('2')
    expect(invalidAddonRows([row], 'azerothcore-335a')).toEqual([])

    const stmts = templateAddonFullSyncStatements(100, [row], 'azerothcore-335a')
    expect(stmts[1]).toContain('(`entry`, `path_id`, `mount`, `bytes1`, `bytes2`, `emote`, `visibilityDistanceType`, `auras`)')
  })

  it('uses split TrinityCore 3.3.5a columns instead of bytes1/bytes2', () => {
    const templateSql = templateAddonSelectSql('trinitycore-335a')
    expect(templateSql).not.toContain('`bytes1`')
    expect(templateSql).not.toContain('`bytes2`')
    expect(templateSql).toContain('`MountCreatureID`, `StandState`, `AnimTier`, `VisFlags`, `SheathState`, `PvPFlags`')

    const spawnSql = addonSelectSql('trinitycore-335a')
    expect(spawnSql).not.toContain('`bytes1`')
    expect(spawnSql).toContain('`ca`.`StandState`')
    expect(spawnSql).toContain('`c`.`id` = ?')

    const mapped = mapAddonRow([500, 10, 0, 0, 1, 0, 0, 1, 0, 0, 0, ''], 'trinitycore-335a')
    expect(mapped.StandState).toBe('1')
    expect(mapped.SheathState).toBe('1')
    expect(invalidAddonRows([mapped], 'trinitycore-335a')).toEqual([])

    const stmts = addonFullSyncStatements(100, [mapped], 'trinitycore-335a')
    expect(stmts[1]).toContain('(`guid`, `path_id`, `mount`, `MountCreatureID`, `StandState`, `AnimTier`, `VisFlags`, `SheathState`, `PvPFlags`, `emote`, `visibilityDistanceType`, `auras`)')
  })

  it('omits visibilityDistanceType on SkyFire 5.4.8 and uses stand_state/sheath_state on CMaNGOS', () => {
    expect(templateAddonSelectSql('skyfire-548')).toContain('0 AS `visibilityDistanceType`')
    const wotlk = templateAddonSelectSql('cmangos-wotlk')
    expect(wotlk).toContain('`stand_state` AS `bytes1`')
    expect(wotlk).toContain('`sheath_state` AS `bytes2`')
    expect(wotlk).toContain('`moveflags` AS `path_id`')
    expect(wotlk).toContain('`pvp_flags`')
    const classic = templateAddonSelectSql('cmangos-classic')
    expect(classic).toContain('`stand_state` AS `bytes1`')
    expect(classic).toContain('`sheath_state` AS `bytes2`')
    expect(classic).not.toContain('`pvp_flags`')
  })
})
