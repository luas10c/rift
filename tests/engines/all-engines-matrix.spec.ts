import { describe, expect, it } from 'vitest'

import {
  buildCreatureFullRowQuery,
  buildCreatureSearchQuery,
  buildGameObjectFullRowQuery,
  buildGameObjectSearchQuery,
  buildItemFullRowQuery,
  buildItemSearchQuery,
  buildQuestFullRowQuery,
  buildQuestSearchQuery,
  getEngineSpec,
  iconBuildForEngine,
  type EngineId
} from '#/engines'
import { conditionsScopeSelectSql, resolveConditionsSchema } from '#/utils/conditions-sql'
import { addonSelectSql, templateAddonSelectSql } from '#/utils/creature-addon-sql'
import { equipSelectSql } from '#/utils/creature-equip-sql'
import { formationsSelectSql } from '#/utils/creature-formations-sql'
import { modelInfoSelectSql } from '#/utils/creature-model-info-sql'
import { spawnSelectSql } from '#/utils/creature-spawn-sql'
import { spellclickSelectSql, vehicleAccessorySelectSql } from '#/utils/creature-spellclick-vehicle-sql'
import { textSelectSql } from '#/utils/creature-text-sql'
import { npcTrainerSelectSql } from '#/utils/creature-trainer-sql'
import { goInvolvedInQuery } from '#/utils/gameobject-involved-sql'
import { goSpawnSelectSql } from '#/utils/gameobject-spawn-sql'
import {
  gossipMenuOptionsSelectSql,
  gossipMenuSelectSql,
  npcTextSelectSql,
  resolveGossipSchema
} from '#/utils/gossip-sql'
import { involvedInQuery } from '#/utils/item-involved-sql'
import { lootSelectSql } from '#/utils/item-loot-sql'
import { formatItemTooltipData } from '#/utils/item-tooltip-data'
import { vendorSelectSql } from '#/utils/npc-vendor-sql'
import {
  questPoiPointsSelectSql,
  questPoiSelectSql,
  questSpawnCreatureAttachmentsSql
} from '#/utils/quest-poi-sql'
import { getSmartAiColumnLayout } from '#/utils/smartai-sql'
import { resolveWaypointSchema, waypointSelectSql } from '#/utils/waypoint-sql'

const ALL_TARGET_ENGINES: ReadonlyArray<{ id: EngineId, build: string }> = [
  { id: 'cmangos-classic', build: '5875' },
  { id: 'cmangos-tbc', build: '8606' },
  { id: 'cmangos-wotlk', build: '12340' },
  { id: 'azerothcore-335a', build: '12340' },
  { id: 'trinitycore-335a', build: '12340' },
  { id: 'skyfire-548', build: '18414' }
]

function expectValidSql(sql: string) {
  expect(sql.trim().length).toBeGreaterThan(10)
  expect(sql).not.toContain('undefined')
  expect(sql).not.toContain('null')
  expect(sql).not.toContain('NaN')
}

describe('All builtin engines cross-tab matrix', () => {
  it.each(ALL_TARGET_ENGINES)('exposes valid spec and build for $id ($build)', ({ id, build }) => {
    const spec = getEngineSpec(id)
    expect(spec).toBeDefined()
    expect(spec?.build).toBe(build)
    expect(iconBuildForEngine(id)).toBe(build)
  })

  it.each(ALL_TARGET_ENGINES)('generates valid Item, Creature, Quest, GameObject, Waypoint, Gossip, Conditions and SmartAI queries for $id', ({ id }) => {
    const spec = getEngineSpec(id)
    expect(spec).toBeDefined()
    const features = spec?.features

    expectValidSql(buildItemSearchQuery(id, { search: 'sword', limit: 10, offset: 0 }).sql)
    expectValidSql(buildItemFullRowQuery(id, 49623).sql)
    expectValidSql(lootSelectSql('item_loot_template', 'Entry', features?.lootHasComment ?? true, id))
    expectValidSql(involvedInQuery('reward', 49623, id)!.sql)

    const tooltip = formatItemTooltipData(
      {
        entry: '49623',
        name: 'Shadowmourne',
        quality: '5',
        class: '2',
        subclass: '1',
        inventorytype: '17',
        itemlevel: '284',
        dmg_min1: id === 'skyfire-548' ? '0' : '954',
        dmg_max1: id === 'skyfire-548' ? '0' : '1592',
        delay: '3700'
      },
      id
    )
    expect(tooltip.weapon).not.toBeNull()

    expectValidSql(buildCreatureSearchQuery(id, { name: 'lich', limit: 10, offset: 0 }).sql)
    expectValidSql(buildCreatureFullRowQuery(36597).sql)
    expectValidSql(templateAddonSelectSql(id))
    expectValidSql(addonSelectSql(id))
    expectValidSql(equipSelectSql(id))
    expectValidSql(formationsSelectSql(id))
    expectValidSql(modelInfoSelectSql(id))
    expectValidSql(spawnSelectSql(id))
    expectValidSql(textSelectSql(id))
    expectValidSql(npcTrainerSelectSql(id))
    expectValidSql(vendorSelectSql(features?.vendorHasType ?? false, id))
    expectValidSql(spellclickSelectSql(id))
    expectValidSql(vehicleAccessorySelectSql(id))

    expectValidSql(buildQuestSearchQuery(id, { title: 'defias', limit: 10, offset: 0 }).sql)
    expectValidSql(buildQuestFullRowQuery(100, id).sql)
    expectValidSql(questPoiSelectSql(id))
    expectValidSql(questPoiPointsSelectSql(id))
    expectValidSql(questSpawnCreatureAttachmentsSql(id))

    expectValidSql(buildGameObjectSearchQuery(id, { name: 'chest', limit: 10, offset: 0 }).sql)
    expectValidSql(buildGameObjectFullRowQuery(100).sql)
    expectValidSql(goSpawnSelectSql(id))
    expectValidSql(goInvolvedInQuery('starts', 100, id)!.sql)

    expect(resolveWaypointSchema(id)).toBeDefined()
    expectValidSql(waypointSelectSql('spawn', id))
    expectValidSql(waypointSelectSql('smart', id))

    expect(resolveGossipSchema(id)).toBeDefined()
    expectValidSql(gossipMenuSelectSql(id))
    expectValidSql(gossipMenuOptionsSelectSql(id))
    expectValidSql(npcTextSelectSql(id))

    expect(resolveConditionsSchema(id)).toBeDefined()
    expectValidSql(conditionsScopeSelectSql(id))

    expect(getSmartAiColumnLayout(id)).toBeDefined()
  })
})
