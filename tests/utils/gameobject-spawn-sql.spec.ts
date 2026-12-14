import { describe, expect, it } from 'vitest'

import {
  invalidSpawnRows,
  mapSpawnRow,
  nextSpawnGuid,
  spawnFullSyncStatements,
  type GameObjectSpawnRow
} from '#/utils/gameobject-spawn-sql'

const baseRow: GameObjectSpawnRow = {
  guid: '1000',
  id: '32',
  map: '0',
  zoneId: '0',
  areaId: '0',
  spawnMask: '1',
  phaseMask: '1',
  position_x: '100.5',
  position_y: '200.5',
  position_z: '50',
  orientation: '3.14',
  rotation0: '0.1',
  rotation1: '0.2',
  rotation2: '0.3',
  rotation3: '0.9',
  spawntimesecs: '300',
  animprogress: '100',
  state: '0',
  ScriptName: 'go_test',
  VerifiedBuild: '12340'
}

describe('mapSpawnRow', () => {
  it('maps cells into strings', () => {
    const row = mapSpawnRow([1000, 32, 0, 4, 5, 1, 1, 100.5, 200.5, 50, 3.14, 0.1, 0.2, 0.3, 0.9, 300, 100, 0, 'go_test', 12340])
    expect(row.guid).toBe('1000')
    expect(row.rotation3).toBe('0.9')
    expect(row.ScriptName).toBe('go_test')
  })
})

describe('nextSpawnGuid', () => {
  it('takes max guid + 1', () => {
    expect(nextSpawnGuid([{ guid: '100' }, { guid: '42' }])).toBe('101')
    expect(nextSpawnGuid([])).toBe('1')
  })
})

describe('spawnFullSyncStatements', () => {
  it('deletes and re-inserts the spawn rows', () => {
    const statements = spawnFullSyncStatements(32, [baseRow])
    expect(statements).toHaveLength(2)
    expect(statements[0]).toBe('DELETE FROM `gameobject` WHERE `id` = 32;')
    expect(statements[1]).toContain('INSERT INTO `gameobject`')
    expect(statements[1]).toContain('(1000, 32, 0, 0, 0, 1, 1, 100.5, 200.5, 50, 3.14')
  })

  it('emits only the delete when empty', () => {
    expect(spawnFullSyncStatements(32, [])).toEqual(['DELETE FROM `gameobject` WHERE `id` = 32;'])
  })
})

describe('invalidSpawnRows', () => {
  it('accepts a valid row', () => {
    expect(invalidSpawnRows([baseRow])).toEqual([])
  })

  it('flags non-integer maps and bad guids', () => {
    expect(invalidSpawnRows([
      { ...baseRow, guid: '0' },
      { ...baseRow, map: '0.5' },
      { ...baseRow, position_x: 'abc' }
    ])).toEqual([1, 2, 3])
  })
})
