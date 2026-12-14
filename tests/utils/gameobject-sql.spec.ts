import { describe, expect, it } from 'vitest'

import {
  buildGameObjectFullSql,
  buildGameObjectBatchSql,
  mapGameObjectTemplateColumn
} from '#/utils/gameobject-sql'

const baseForm = {
  entry: '17182',
  type: '8',
  displayid: '192',
  name: 'Campfire',
  iconname: '',
  castbarcaption: '',
  unk1: '',
  size: '1',
  data0: '0',
  data1: '1',
  ainame: 'SmartGameObjectAI',
  scriptname: 'go_flames',
  verifiedbuild: '12340'
}

describe('mapGameObjectTemplateColumn', () => {
  it('maps verifiedbuild per engine', () => {
    expect(mapGameObjectTemplateColumn('azerothcore-335a', 'verifiedbuild')).toBe('VerifiedBuild')
    expect(mapGameObjectTemplateColumn('trinitycore-335a', 'verifiedbuild')).toBe('VerifiedBuild')
    expect(mapGameObjectTemplateColumn('skyfire-548', 'verifiedbuild')).toBe('WDBVerified')
  })

  it('skips SkyFire-only columns on 3.3.5a', () => {
    for (const key of [
      'faction',
      'flags',
      'questitem1',
      'questitem6',
      'unkint32',
      'data24',
      'data31'
    ]) {
      expect(mapGameObjectTemplateColumn('azerothcore-335a', key)).toBeNull()
      expect(mapGameObjectTemplateColumn('trinitycore-335a', key)).toBeNull()
    }
  })

  it('keeps SkyFire-only columns on SkyFire 5.4.8', () => {
    for (const key of [
      'faction',
      'flags',
      'questitem1',
      'questitem6',
      'unkint32',
      'data24',
      'data31'
    ]) {
      expect(mapGameObjectTemplateColumn('skyfire-548', key)).toBe(key)
    }
  })
})

describe('buildGameObjectFullSql', () => {
  it('generates DELETE+INSERT for AzerothCore without SkyFire-only columns', () => {
    const { statements } = buildGameObjectFullSql('azerothcore-335a', baseForm)

    expect(statements[0]).toMatch(/^DELETE FROM `gameobject_template` WHERE `entry` = 17182;$/)
    const insert = statements[1]
    expect(insert).toContain('`data0`')
    expect(insert).not.toContain('data24')
    expect(insert).toContain('`VerifiedBuild`')
    expect(statements).toHaveLength(2)
  })

  it('generates DELETE+INSERT for TrinityCore (same 3.3.5a base)', () => {
    const { sql } = buildGameObjectFullSql('trinitycore-335a', baseForm)
    expect(sql).toContain('`VerifiedBuild`')
    expect(sql).not.toContain('data31')
  })

  it('writes WDBVerified and SkyFire-only columns for SkyFire', () => {
    const { sql } = buildGameObjectFullSql('skyfire-548', {
      ...baseForm,
      faction: '35',
      flags: '0',
      unkint32: '1',
      data31: '7'
    } as Record<string, string>)

    expect(sql).toContain('`WDBVerified`')
    expect(sql).not.toContain('`VerifiedBuild`')
    expect(sql).toContain('`faction`')
    expect(sql).toContain('`flags`')
    expect(sql).toContain('`unkint32`')
    expect(sql).toContain('`data31`')
  })
})

describe('buildGameObjectBatchSql', () => {
  it('updates only changed fields', () => {
    const current = { ...baseForm, name: 'Bonfire' }
    const { statements, sql } = buildGameObjectBatchSql('azerothcore-335a', baseForm, current)

    expect(statements).toHaveLength(1)
    expect(sql).toMatch(/^UPDATE `gameobject_template` SET `name` = 'Bonfire' WHERE `entry` = 17182;$/)
  })

  it('produces no statements when nothing changed', () => {
    const { statements } = buildGameObjectBatchSql('azerothcore-335a', baseForm, baseForm)
    expect(statements).toHaveLength(0)
  })
})
