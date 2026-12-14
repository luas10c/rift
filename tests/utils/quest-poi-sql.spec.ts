import { afterEach, describe, expect, it } from 'vitest'

import { clearExtensionEngines, registerExtensionEngine } from '#/engines/registry'
import azerothcoreSpec from '../../src-tauri/src/extension/builtin/engine-azerothcore-335a/engine.json'
import {
  buildPolygonAroundSpawns,
  mapQuestPoiPointRow,
  mapQuestPoiRow,
  questObjectiveSpawnsSql,
  questPoiFullSyncStatements,
  questPoiPointsSelectSql,
  questPoiSelectSql,
  questSpawnCreatureAttachmentsSql,
  validateQuestPoiData
} from '#/utils/quest-poi-sql'

afterEach(() => {
  clearExtensionEngines()
})

describe('quest-poi-sql', () => {
  it('maps quest_poi and quest_poi_points rows', () => {
    const poi = mapQuestPoiRow([0, -1, 0, 12, 0, 0, 1, 12340])
    expect(poi.id).toBe('0')
    expect(poi.objectiveIndex).toBe('-1')
    expect(poi.worldMapAreaId).toBe('12')

    const pt = mapQuestPoiPointRow([0, 2, -8942, -132, 12340])
    expect(pt.idx1).toBe('0')
    expect(pt.idx2).toBe('2')
    expect(pt.x).toBe('-8942')
    expect(pt.y).toBe('-132')
  })

  it('validates duplicate POI ids, missing parent Idx1, and duplicate points', () => {
    const poiA = mapQuestPoiRow([0, 0, 0, 12, 0, 0, 1, 0])
    const ptValid = mapQuestPoiPointRow([0, 0, -8900, -100, 0])
    expect(validateQuestPoiData([poiA], [ptValid])).toEqual([])

    const orphanPt = mapQuestPoiPointRow([9, 0, -8900, -100, 0])
    expect(validateQuestPoiData([poiA], [orphanPt]).length).toBeGreaterThan(0)
    expect(validateQuestPoiData([poiA, poiA], []).length).toBeGreaterThan(0)
    expect(validateQuestPoiData([poiA], [ptValid, ptValid]).length).toBeGreaterThan(0)
  })

  it('builds full transactional DELETE + INSERT SQL for quest_poi and quest_poi_points', () => {
    const poi = mapQuestPoiRow([0, 0, 1, 14, 0, 0, 1, 0])
    const pt0 = mapQuestPoiPointRow([0, 0, 100, -200, 0])
    const pt1 = mapQuestPoiPointRow([0, 1, 150, -250, 0])

    const stmts = questPoiFullSyncStatements(42, [poi], [pt0, pt1])
    expect(stmts).toEqual([
      'DELETE FROM `quest_poi_points` WHERE `QuestID` = 42;',
      'DELETE FROM `quest_poi` WHERE `QuestID` = 42;',
      'INSERT INTO `quest_poi` (`QuestID`, `id`, `ObjectiveIndex`, `MapID`, `WorldMapAreaId`, `Floor`, `Priority`, `Flags`, `VerifiedBuild`) VALUES (42, 0, 0, 1, 14, 0, 0, 1, 0);',
      'INSERT INTO `quest_poi_points` (`QuestID`, `Idx1`, `Idx2`, `X`, `Y`, `VerifiedBuild`) VALUES (42, 0, 0, 100, -200, 0), (42, 0, 1, 150, -250, 0);'
    ])
  })

  it('builds objective spawn SQL separating positive creature IDs and negative GO IDs', () => {
    expect(questObjectiveSpawnsSql([])).toBeNull()
    const q = questObjectiveSpawnsSql([294, -1756, 294])
    expect(q?.values).toEqual([294, 1756])
    expect(q?.sql).toContain('`creature`')
    expect(q?.sql).toContain('`gameobject`')
  })

  it('builds bounding polygon around spawn points', () => {
    const poly = buildPolygonAroundSpawns([{ x: 100, y: 200 }], 40)
    expect(poly).toEqual([
      { x: 140, y: 240 },
      { x: 140, y: 160 },
      { x: 60, y: 160 },
      { x: 60, y: 240 }
    ])
  })

  it('adapts queries and sync statements per engine extension spec', () => {
    // TrinityCore uses creature.id instead of creature.id1
    expect(questSpawnCreatureAttachmentsSql('trinitycore-335a')).toContain('`c`.`id` = `qs`.`id`')
    expect(questObjectiveSpawnsSql([294], 'trinitycore-335a')?.sql).toContain('`c`.`id` IN (?)')

    // SkyFire 5.4.8 uses legacy quest_poi / quest_poi_points columns without VerifiedBuild
    expect(questPoiSelectSql('skyfire-548')).toBe(
      'SELECT `id`, `objIndex`, `mapid`, `WorldMapAreaId`, `floorId`, `unk3`, `unk4` FROM `quest_poi` WHERE `questId` = ? ORDER BY `id`'
    )
    expect(questPoiPointsSelectSql('skyfire-548')).toBe(
      'SELECT `id`, `idx`, `x`, `y` FROM `quest_poi_points` WHERE `questId` = ? ORDER BY `id`, `idx`'
    )
    expect(questObjectiveSpawnsSql([294], 'skyfire-548')).toBeNull()

    const poi = mapQuestPoiRow([0, -1, 870, 811, 0, 0, 1], false)
    const pt = mapQuestPoiPointRow([0, 0, 1200, -450], false)
    expect(questPoiFullSyncStatements(30001, [poi], [pt], 'skyfire-548')).toEqual([
      'DELETE FROM `quest_poi_points` WHERE `questId` = 30001;',
      'DELETE FROM `quest_poi` WHERE `questId` = 30001;',
      'INSERT INTO `quest_poi` (`questId`, `id`, `objIndex`, `mapid`, `WorldMapAreaId`, `floorId`, `unk3`, `unk4`) VALUES (30001, 0, -1, 870, 811, 0, 0, 1);',
      'INSERT INTO `quest_poi_points` (`questId`, `id`, `idx`, `x`, `y`) VALUES (30001, 0, 0, 1200, -450);'
    ])

    // Custom extension registered at runtime overrides table/column definitions declaratively
    const custom = {
      ...azerothcoreSpec,
      id: 'custom-poi-engine',
      label: 'Custom POI Engine',
      shortLabel: 'Custom',
      default: false,
      tables: {
        ...azerothcoreSpec.tables,
        creature: { table: 'world_creature', entryColumn: 'template_id', hasDifficultySlots: false },
        quest_poi: {
          ...azerothcoreSpec.tables.quest_poi,
          table: 'custom_quest_poi'
        }
      }
    }
    const reg = registerExtensionEngine('ext.custom-poi', custom)
    expect(reg.ok).toBe(true)
    expect(questPoiSelectSql('custom-poi-engine')).toContain('FROM `custom_quest_poi`')
    expect(questSpawnCreatureAttachmentsSql('custom-poi-engine')).toContain('INNER JOIN `world_creature` `c` ON `c`.`template_id` = `qs`.`id`')
  })
})
