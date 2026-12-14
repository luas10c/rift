/**
 * Contextual Data0..Data31 field labels per `gameobject_template.type`.
 * Based on TrinityCore / AzerothCore / SkyFire `GameObjectData.h`.
 */
const GO_DATA_LABELS: Record<number, Record<number, string>> = {
  // 0: DOOR
  0: {
    0: 'startOpen',
    1: 'open (LockId)',
    2: 'autoClose (ms)',
    3: 'noDamageImmune',
    4: 'openTextID',
    5: 'closeTextID',
    6: 'ignoredByPathing'
  },
  // 1: BUTTON
  1: {
    0: 'startOpen',
    1: 'open (LockId)',
    2: 'autoClose (ms)',
    3: 'linkedTrap',
    4: 'noDamageImmune',
    5: 'large',
    6: 'openTextID',
    7: 'closeTextID',
    8: 'losOK'
  },
  // 2: QUESTGIVER
  2: {
    0: 'open (LockId)',
    1: 'questList',
    2: 'pageMaterial',
    3: 'gossipID',
    4: 'customAnim',
    5: 'noDamageImmune',
    6: 'openTextID',
    7: 'losOK',
    8: 'allowMounted',
    9: 'large'
  },
  // 3: CHEST
  3: {
    0: 'open (LockId)',
    1: 'chestLoot',
    2: 'chestRestockTime',
    3: 'consumable',
    4: 'minRestock',
    5: 'maxRestock',
    6: 'lootedEvent',
    7: 'linkedTrap',
    8: 'questID',
    9: 'level',
    10: 'losOK',
    11: 'leaveLoot',
    12: 'notInCombat',
    13: 'logLoot',
    14: 'openTextID',
    15: 'useGroupLootRules',
    16: 'floatingTooltip'
  },
  // 5: GENERIC
  5: {
    0: 'floatingTooltip',
    1: 'highlight',
    2: 'serverOnly',
    3: 'large',
    4: 'floatOnWater',
    5: 'questID'
  },
  // 6: TRAP
  6: {
    0: 'open (LockId)',
    1: 'level',
    2: 'diameter',
    3: 'spell',
    4: 'type (0/1/2)',
    5: 'cooldown',
    6: 'autoClose',
    7: 'startDelay',
    8: 'serverOnly',
    9: 'stealthed',
    10: 'large',
    11: 'stealthAffected',
    12: 'openTextID',
    13: 'closeTextID',
    14: 'ignoreTotems'
  },
  // 7: CHAIR
  7: {
    0: 'chairslots',
    1: 'chairheight',
    2: 'onlyCreatorUse',
    3: 'triggeredEvent'
  },
  // 8: SPELL_FOCUS
  8: {
    0: 'spellFocusType',
    1: 'diameter',
    2: 'linkedTrap',
    3: 'serverOnly',
    4: 'questID',
    5: 'large',
    6: 'floatingTooltip'
  },
  // 9: TEXT
  9: {
    0: 'pageID',
    1: 'language',
    2: 'pageMaterial',
    3: 'allowMounted'
  },
  // 10: GOOBER
  10: {
    0: 'open (LockId)',
    1: 'questID',
    2: 'eventID',
    3: 'autoClose',
    4: 'customAnim',
    5: 'consumable',
    6: 'cooldown',
    7: 'pageID',
    8: 'language',
    9: 'pageMaterial',
    10: 'spell',
    11: 'noDamageImmune',
    12: 'linkedTrap',
    13: 'large',
    14: 'openTextID',
    15: 'closeTextID',
    16: 'losOK',
    17: 'allowMounted',
    18: 'floatingTooltip',
    19: 'gossipID'
  },
  // 11: TRANSPORT
  11: {
    0: 'pauseAtTime',
    1: 'startOpen',
    2: 'autoClose',
    3: 'pause1EventID',
    4: 'pause2EventID'
  },
  // 12: AREADAMAGE
  12: {
    0: 'open (LockId)',
    1: 'radius',
    2: 'damageMin',
    3: 'damageMax',
    4: 'damageSchool',
    5: 'autoClose',
    6: 'openTextID',
    7: 'closeTextID'
  },
  // 13: CAMERA
  13: {
    0: 'open (LockId)',
    1: 'camera (CinematicId)',
    2: 'eventID',
    3: 'openTextID'
  },
  // 15: MO_TRANSPORT
  15: {
    0: 'taxiPathID',
    1: 'moveSpeed',
    2: 'accelRate',
    3: 'startEventID',
    4: 'stopEventID',
    5: 'transportPhysics',
    6: 'mapID',
    7: 'worldState1'
  },
  // 18: SUMMONING_RITUAL
  18: {
    0: 'reqParticipants',
    1: 'spell',
    2: 'animSpell',
    3: 'ritualPersistent',
    4: 'casterTargetSpell',
    5: 'casterTargetSpellTargets',
    6: 'castersGrouped',
    7: 'ritualNoTargetCheck'
  },
  // 22: SPELLCASTER
  22: {
    0: 'spell',
    1: 'charges',
    2: 'partyOnly',
    3: 'allowMounted',
    4: 'large'
  },
  // 23: MEETINGSTONE
  23: {
    0: 'minLevel',
    1: 'maxLevel',
    2: 'areaID'
  },
  // 25: FISHINGHOLE
  25: {
    0: 'radius',
    1: 'chestLoot',
    2: 'minRestock',
    3: 'maxRestock'
  },
  // 29: CAPTURE_POINT
  29: {
    0: 'radius',
    1: 'spell',
    2: 'worldState1',
    3: 'worldState2',
    4: 'winEventID1',
    5: 'winEventID2',
    6: 'contestedEventID1',
    7: 'contestedEventID2',
    8: 'progressEventID1',
    9: 'progressEventID2',
    10: 'neutralEventID1',
    11: 'neutralEventID2',
    12: 'neutralPercent',
    13: 'worldState3',
    14: 'minSuperiority',
    15: 'maxSuperiority',
    16: 'minTime',
    17: 'maxTime',
    18: 'large',
    19: 'highlight'
  },
  // 30: AURA_GENERATOR
  30: {
    0: 'startOpen',
    1: 'radius',
    2: 'auraID1',
    3: 'conditionID1',
    4: 'auraID2',
    5: 'conditionID2',
    6: 'serverOnly'
  },
  // 31: DUNGEON_DIFFICULTY
  31: {
    0: 'mapID',
    1: 'difficulty'
  },
  // 32: BARBER_CHAIR
  32: {
    0: 'chairheight',
    1: 'heightOffset'
  },
  // 33: DESTRUCTIBLE_BUILDING
  33: {
    0: 'intactNumHits',
    1: 'creditProxyCreature',
    2: 'empty1',
    3: 'intactEvent',
    4: 'damagedDisplayId',
    5: 'damagedNumHits',
    6: 'damagedEvent',
    7: 'destroyedDisplayId',
    8: 'destroyedEvent',
    9: 'rebuildingTimeSecs',
    10: 'buildingName',
    11: 'destructibleData'
  }
}

export function getGameObjectDataHint(typeValue: string | number, index: number): string | undefined {
  const typeNum = Number(typeValue)
  return Number.isInteger(typeNum) ? GO_DATA_LABELS[typeNum]?.[index] : undefined
}

export function getGameObjectDataLabel(typeValue: string | number, index: number): string {
  const hint = getGameObjectDataHint(typeValue, index)
  return hint ? `Data${index} (${hint})` : `Data${index}`
}
