import { afterEach, describe, expect, it } from 'vitest'

import { clearExtensionEngines, registerExtensionEngine } from '#/engines/registry'
import azerothcoreSpec from '../../src-tauri/src/extension/builtin/engine-azerothcore-335a/engine.json'
import { getWaypointPathIds } from '#/utils/smartai-catalog'
import { createEmptySmartAiRow } from '#/utils/smartai-sql'
import {
  computeWaypointRouteStats,
  createEmptyWaypointRow,
  invalidWaypointRows,
  mapWaypointRow,
  renumberWaypointRows,
  resolveWaypointSchema,
  reverseWaypointRows,
  waypointFullSyncStatements,
  waypointReferencingSql,
  waypointSelectSql
} from '#/utils/waypoint-sql'

afterEach(() => {
  clearExtensionEngines()
})

describe('waypoint-sql', () => {
  it('resolves waypoint_data and waypoints schemas across AC, TC, and SkyFire', () => {
    const ac = resolveWaypointSchema('azerothcore-335a')
    expect(ac.spawn.table).toBe('waypoint_data')
    expect(ac.smart.table).toBe('waypoints')
    expect(ac.creatureEntryColumn).toBe('id1')

    const tc = resolveWaypointSchema('trinitycore-335a')
    expect(tc.creatureEntryColumn).toBe('id')

    const sf = resolveWaypointSchema('skyfire-548')
    // SkyFire 5.4.8 waypoints carries orientation and delay.
    expect(sf.smart.orientationColumn).toBe('orientation')
    expect(sf.smart.delayColumn).toBe('delay')
    expect(sf.smart.commentColumn).toBe('point_comment')
  })

  it('builds SELECT and DELETE + INSERT SQL for spawn and smart waypoints', () => {
    const p1 = createEmptyWaypointRow(400, 1)
    p1.x = '100'
    p1.y = '200'
    p1.z = '10'
    p1.delay = '1500'

    const p2 = createEmptyWaypointRow(400, 2)
    p2.x = '103'
    p2.y = '204'
    p2.z = '10'
    p2.comment = 'Guard\'s turn'

    const spawnSql = waypointFullSyncStatements('spawn', 400, [p1, p2], 'azerothcore-335a')
    expect(spawnSql[0]).toBe('DELETE FROM `waypoint_data` WHERE `id` = 400;')
    expect(spawnSql[1]).toContain('INSERT INTO `waypoint_data`')
    expect(spawnSql[1]).toContain('(400, 1, 100, 200, 10, 0, 1500, 0, 0, 100, 0)')

    const smartSql = waypointFullSyncStatements('smart', 400, [p1, p2], 'azerothcore-335a')
    expect(smartSql[0]).toBe('DELETE FROM `waypoints` WHERE `entry` = 400;')
    expect(smartSql[1]).toBe(
      'INSERT INTO `waypoints` (`entry`, `pointid`, `position_x`, `position_y`, `position_z`, `orientation`, `delay`, `point_comment`) VALUES (400, 1, 100, 200, 10, 0, 1500, \'\'), (400, 2, 103, 204, 10, 0, 0, \'Guard\'\'s turn\');'
    )

    expect(waypointReferencingSql('spawn', 'trinitycore-335a')).toContain('`c`.`id`')
  })

  it('supports runtime custom engine overrides for smart_waypoints', () => {
    const reg = registerExtensionEngine('ext.custom-wp', {
      ...azerothcoreSpec,
      id: 'custom-wp-core',
      label: 'Custom WP Core',
      shortLabel: 'CUSTOM',
      default: false,
      tables: {
        ...azerothcoreSpec.tables,
        waypoints: {
          table: 'smart_waypoints',
          entryColumn: 'path_id',
          pointIdColumn: 'point_idx',
          xColumn: 'x',
          yColumn: 'y',
          zColumn: 'z',
          orientationColumn: 'o',
          delayColumn: 'wait_ms',
          commentColumn: 'note'
        }
      }
    })
    expect(reg.ok).toBe(true)

    expect(waypointSelectSql('smart', 'custom-wp-core')).toBe(
      'SELECT `path_id`, `point_idx`, `x`, `y`, `z`, `o`, `wait_ms`, `note` FROM `smart_waypoints` WHERE `path_id` = ? ORDER BY `point_idx` ASC'
    )

    const mapped = mapWaypointRow('smart', [90, 1, 10, 20, 30, 1.5, 500, 'Turn'])
    expect(mapped.orientation).toBe('1.5')
    expect(mapped.delay).toBe('500')
    expect(mapped.comment).toBe('Turn')
  })

  it('computes route stats, renumbers, reverses, validates, and extracts SmartAI path IDs', () => {
    const a = createEmptyWaypointRow(1, 1)
    a.x = '0'
    a.y = '0'
    a.z = '0'
    const b = createEmptyWaypointRow(1, 2)
    b.x = '3'
    b.y = '4'
    b.z = '0'

    const stats = computeWaypointRouteStats([a, b])
    expect(stats.totalDistance2d).toBeCloseTo(5, 5)
    expect(stats.totalDistance3d).toBeCloseTo(5, 5)

    const rev = reverseWaypointRows([a, b])
    expect(rev.map((r) => [r.point, r.x])).toEqual([['1', '3'], ['2', '0']])
    expect(renumberWaypointRows([b, a], 10).map((r) => r.point)).toEqual(['10', '11'])

    const bad = createEmptyWaypointRow(1, 1)
    bad.x = 'not-a-number'
    expect(invalidWaypointRows('smart', [bad])).toEqual([1])

    const wpStart = createEmptySmartAiRow(0, [])
    wpStart.action_type = '53'
    wpStart.action_param2 = '9001'
    expect(getWaypointPathIds(wpStart)).toEqual([9001])

    const wpClosest = createEmptySmartAiRow(0, [])
    wpClosest.action_type = '113'
    wpClosest.action_param1 = '10'
    wpClosest.action_param2 = '20'
    expect(getWaypointPathIds(wpClosest)).toEqual([10, 20])
  })
})
