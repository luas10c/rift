/**
 * Engine extension specification (specVersion 1).
 *
 * An engine is described by a declarative JSON payload (`engine.json`) —
 * no executable code. The backend serves the specs of every enabled
 * engine extension (builtin or installed) via `list_engine_specs`, and
 * the frontend registry validates and holds them; the core interprets
 * the spec to build SQL and map form values.
 */

export const ENGINE_SPEC_VERSION = 1 as const

export type EngineId = string

export type VerifiedBuildColumn = string | null

export interface EngineScriptName {
  /** `column`: ScriptName lives on the table (AC/TC); `join`: item_script_names join (SF). */
  mode: 'column' | 'join'
  /** SQL fragment for the join, including the leading space. Required when `mode` is `join`. */
  join?: string
  /** Fully qualified expression aliased as ScriptName, e.g. `i`.`ScriptName`. */
  expression: string
}

export interface EngineItemTemplateProfile {
  verifiedColumn: VerifiedBuildColumn
  scriptName: EngineScriptName
  /** Complete predicate for the `scriptOnly` filter. */
  scriptOnly: string
  selectColumns: string[]
  /** Form keys that are dropped when writing/mapping the item (per engine). */
  writeExcludedKeys: string[]
  /** Optional lowercase form key → SQL column renames applied when writing. */
  writeAliases?: Record<string, string>
  formDropKeys: string[]
  /** Regex source patterns for columns to drop, e.g. "^stat_unk[12]_[0-9]+$". */
  formDropPatterns: string[]
  /** Column → form key renames applied when mapping a row into the form. */
  formAliases: Record<string, string>
}

export interface EngineQuestListing {
  id: string
  logTitle: string
  questLevel: string
  minLevel: string
  questType: string
  sortId: string
  rewardMoney: string
  nextQuest: string
}

export interface EngineQuestTemplateProfile {
  verifiedColumn: VerifiedBuildColumn
  listing: EngineQuestListing
  /** Column → form key renames (quest-specific, e.g. SkyFire aliases). */
  formAliases: Record<string, string>
  /** Columns dropped when mapping a quest row into the form. */
  formDropKeys: string[]
  /** Form keys excluded when generating quest_template UPDATE/INSERT SQL. */
  writeExcludedKeys?: string[]
  /** Lowercase form key → SQL column renames applied when writing. */
  writeAliases?: Record<string, string>
  /** Optional regex of objective-text columns to skip (e.g. "^objectivetext[1-4]$"). */
  formObjectiveTextPattern?: string | null
}

export interface EngineCreatureTemplateProfile {
  verifiedColumn: VerifiedBuildColumn
  /** `dual`: faction stored as faction_A/faction_H (SkyFire); `single`: `faction` (AC/TC). */
  faction: 'single' | 'dual'
  /** Rank column name (`rank` on AC/TC, `npc_rank` on SkyFire). Defaults to `'rank'`. */
  rankColumn?: string
  scriptName: EngineScriptName
  scriptOnly: string
  aiOnly: string
  selectColumns: string[]
  formAliases: Record<string, string>
  /** Form keys excluded when generating creature_template UPDATE/INSERT SQL. */
  writeExcludedKeys?: string[]
  /** Lowercase form key → SQL column renames applied when writing. */
  writeAliases?: Record<string, string>
}

export interface EngineGameObjectListing {
  entry: string
  name: string
  type: string
  displayId: string
  size: string
  aiName: string
  scriptName: string
}

export interface EngineGameObjectTemplateProfile {
  verifiedColumn: VerifiedBuildColumn
  listing: EngineGameObjectListing
  scriptName: EngineScriptName
  scriptOnly: string
  formAliases: Record<string, string>
  /** Form keys excluded when generating gameobject_template UPDATE/INSERT SQL. */
  writeExcludedKeys?: string[]
  /** Lowercase form key → SQL column renames applied when writing. */
  writeAliases?: Record<string, string>
}

export interface EngineCreatureSpawnProfile {
  /** Spawn table name (defaults to `'creature'`). */
  table?: string
  /** Column storing the creature_template entry (`'id1'` on AC, `'id'` on TC/SkyFire). */
  entryColumn: string
  /** True when the spawn table carries id1/id2/id3 difficulty slots (AC). */
  hasDifficultySlots?: boolean
}

export interface EngineQuestPoiProfile {
  table?: string
  questIdColumn: string
  idColumn: string
  objectiveIndexColumn: string
  mapIdColumn: string
  worldMapAreaIdColumn: string
  floorColumn: string
  priorityColumn: string
  flagsColumn: string
  verifiedColumn?: string | null
}

export interface EngineQuestPoiPointsProfile {
  table?: string
  questIdColumn: string
  poiIdColumn: string
  pointIndexColumn: string
  xColumn: string
  yColumn: string
  verifiedColumn?: string | null
}

export interface EngineGossipMenuProfile {
  table?: string
  menuIdColumn: string
  textIdColumn: string
  verifiedColumn?: string | null
}

export interface EngineGossipMenuOptionProfile {
  table?: string
  menuIdColumn: string
  optionIdColumn: string
  optionIconColumn: string
  optionTextColumn: string
  optionBroadcastTextIdColumn?: string | null
  optionTypeColumn: string | null
  optionNpcFlagColumn: string
  actionMenuIdColumn: string
  actionPoiIdColumn: string
  boxCodedColumn: string
  boxMoneyColumn: string
  boxTextColumn: string
  boxBroadcastTextIdColumn?: string | null
  verifiedColumn?: string | null
}

export interface EngineNpcTextProfile {
  table?: string
  idColumn: string
  textPrefix?: string
  probabilityPrefix?: string
  broadcastTextIdPrefix?: string | null
  languagePrefix?: string | null
  verifiedColumn?: string | null
  slotCount?: number
}

export interface EngineBroadcastTextProfile {
  table?: string
  idColumn: string
  languageIdColumn: string
  maleTextColumn: string
  femaleTextColumn: string
  emoteId1Column?: string | null
  emoteDelay1Column?: string | null
  emoteId2Column?: string | null
  emoteId3Column?: string | null
  emoteDelay2Column?: string | null
  emoteDelay3Column?: string | null
  emotesIdColumn?: string | null
  soundEntriesIdColumn?: string | null
  flagsColumn?: string | null
  verifiedColumn?: string | null
}

export interface EngineNpcSpellclickProfile {
  table?: string
  npcEntryColumn: string
  spellIdColumn: string
  castFlagsColumn: string
  userTypeColumn: string
  verifiedColumn?: string | null
}

export interface EngineVehicleAccessoryProfile {
  table?: string
  entryColumn: string
  accessoryEntryColumn: string
  seatIdColumn: string
  minionColumn: string
  descriptionColumn: string
  summonTypeColumn: string
  summonTimerColumn: string
  verifiedColumn?: string | null
}

export interface EngineWaypointDataProfile {
  table?: string
  idColumn: string
  pointColumn: string
  xColumn: string
  yColumn: string
  zColumn: string
  orientationColumn: string
  delayColumn: string
  /** Null when the engine's path table has no move-type column (e.g. CMaNGOS `waypoint_path`). */
  moveTypeColumn: string | null
  actionColumn: string
  /** Null when the engine's path table has no action-chance column (e.g. CMaNGOS `waypoint_path`). */
  actionChanceColumn: string | null
  /** Null when the engine's path table has no waypoint-guid column (e.g. CMaNGOS `waypoint_path`). */
  wpguidColumn: string | null
}

export interface EngineSmartWaypointsProfile {
  table?: string
  entryColumn: string
  pointIdColumn: string
  xColumn: string
  yColumn: string
  zColumn: string
  orientationColumn?: string | null
  delayColumn?: string | null
  commentColumn?: string | null
}

export interface EngineConditionsProfile {
  table?: string
  sourceTypeColumn: string
  sourceGroupColumn: string
  sourceEntryColumn: string
  sourceIdColumn: string
  elseGroupColumn: string
  conditionTypeColumn: string
  conditionTargetColumn: string
  value1Column: string
  value2Column: string
  value3Column: string
  negativeConditionColumn: string
  errorTypeColumn: string
  errorTextIdColumn: string
  scriptNameColumn: string
  commentColumn: string
  stringValue1Column?: string | null
}

export interface EngineItemEnchantmentProfile {
  table?: string
  tableName?: string
  entryColumn: string
  enchColumn: string
  chanceColumn: string
}

export interface EngineQuestTemplateLocaleProfile {
  table?: string
  titleColumn: string
  detailsColumn: string
  objectivesColumn: string
  endTextColumn: string
  completedTextColumn: string
  verifiedColumn?: string | null
}

export interface EngineTables {
  item_template: EngineItemTemplateProfile
  quest_template: EngineQuestTemplateProfile
  quest_template_locale?: EngineQuestTemplateLocaleProfile
  creature_template: EngineCreatureTemplateProfile
  gameobject_template: EngineGameObjectTemplateProfile
  item_enchantment_template?: EngineItemEnchantmentProfile
  creature?: EngineCreatureSpawnProfile
  quest_poi?: EngineQuestPoiProfile
  quest_poi_points?: EngineQuestPoiPointsProfile
  gossip_menu?: EngineGossipMenuProfile
  gossip_menu_option?: EngineGossipMenuOptionProfile
  npc_text?: EngineNpcTextProfile
  broadcast_text?: EngineBroadcastTextProfile
  npc_spellclick_spells?: EngineNpcSpellclickProfile
  vehicle_template_accessory?: EngineVehicleAccessoryProfile
  waypoint_data?: EngineWaypointDataProfile
  waypoints?: EngineSmartWaypointsProfile
  conditions?: EngineConditionsProfile
}

export interface EngineEnumOption {
  value: string | number
  name?: string
  label: string
  labelKey?: string
  color?: string
}

export interface EngineBitmaskFlag {
  bit: number
  name: string
  label: string
  labelKey?: string
  description?: string
  descriptionKey?: string
}

export interface EngineBitmaskPreset {
  id: string
  label: string
  labelKey?: string
  mask: number
}

export interface EngineBitmaskDefinition {
  flags: EngineBitmaskFlag[]
  presets?: EngineBitmaskPreset[]
  neutralValue?: number
}

export interface EngineHierarchicalEnumDefinition {
  parentKey?: string
  options: Record<string, EngineEnumOption[]>
}

export interface EngineDefinitions {
  enums?: Record<string, EngineEnumOption[]>
  hierarchicalEnums?: Record<string, EngineHierarchicalEnumDefinition | Record<string, EngineEnumOption[]>>
  bitmasks?: Record<string, EngineBitmaskDefinition>
}

export interface EngineFeatures {
  spells?: {
    table: string
    idColumn: string
    nameColumn: string
    descriptionColumn: string
  }
  socketBonuses?: {
    table: string
    idColumn: string
    nameColumn: string
  }
  trainer?: {
    mode: 'default_trainer' | 'npc_trainer'
    table?: string
  }
  questPoi?: {
    supportsObjectiveSpawns?: boolean
  }
  broadcastText?: {
    supported: boolean
    table?: string
  }
  gossip?: {
    supportsSubMenus?: boolean
    supportsBroadcastText?: boolean
  }
  /** `'row'` = `*_template_locale` (AC/TC); `'column'` = `locales_*` (SkyFire/legacy). */
  localesMode?: 'row' | 'column'
  /** Whether `*_loot_template` tables have a `Comment` column (AC/TC = true, SkyFire = false). */
  lootHasComment?: boolean
  /** Whether `npc_vendor` has a `type` column (SkyFire 5.4.8 = true; AC/TC 3.3.5a/CMaNGOS = false). */
  vendorHasType?: boolean
  /** Whether `quest_request_items` & `quest_offer_reward` live inline on `quest_template` (SkyFire = true). */
  questDialogueInline?: boolean
  /** Whether `quest_objective` table is used instead of `RequiredNpcOrGo1..4` (SkyFire 5.4.8 = true). */
  questObjectivesTable?: boolean
  /** Whether `quest_template` has `RewardBonusMoney` (TC = true, AC = false). */
  questHasRewardBonusMoney?: boolean
  /** `'table'` = `creature_template_model` (AC/TC); `'inline'` = `modelid1..4` on `creature_template` (SkyFire). */
  creatureModelMode?: 'table' | 'inline'
  /** `'modern'` = `CreatureID/ID/ItemID1..3` (AC/TC); `'legacy'` = `entry/id/itemEntry1..3` (SkyFire). */
  creatureEquipFormat?: 'modern' | 'legacy'
  /** Whether `creature_template_addon` / `creature_addon` have `visibilityDistanceType` (AC/TC = true, SkyFire = false). */
  creatureAddonHasVisibility?: boolean
  /** Whether `creature_template_movement` table exists (AC/TC = true, SkyFire = false). */
  creatureMovementTable?: boolean
  /** Whether `gameobject_template` stores `faction`/`flags`/`questItem1..6` inline (SkyFire = true) vs `gameobject_template_addon`. */
  gameobjectInlineAddon?: boolean
  /** Number of `Data0..DataN-1` fields on `gameobject_template` (24 on 3.3.5a, 32 on 5.4.8). */
  gameobjectDataFieldCount?: number
  /** Whether `item_template_addon` table is used for `MinMoneyLoot`/`MaxMoneyLoot`/`FoodType` (SkyFire = true). */
  itemAddonTable?: boolean
  /** Schema capabilities for the `gameobject` spawn table. */
  gameobjectSpawn?: {
    hasZoneArea?: boolean
    hasPhaseMask?: boolean
    /** MoP-lineage spawns carry `phaseid` instead of the `phaseMask` bitmask (SkyFire). */
    hasPhaseId?: boolean
    /** `animprogress` + `state` columns (absent on CMaNGOS spawns). Defaults to true. */
    hasAnimState?: boolean
    hasScriptName?: boolean
    hasVerifiedBuild?: boolean
    respawnMode?: 'single' | 'minmax'
  }
  /** Schema capabilities for the `creature` spawn table. */
  creatureSpawn?: {
    hasZoneArea?: boolean
    hasScriptName?: boolean
    respawnMode?: 'single' | 'minmax'
    /** `equipment_id` column (absent on CMaNGOS spawns). Defaults to true. */
    hasEquipmentId?: boolean
    /** `currentwaypoint` + `curhealth` + `curmana` columns (absent on CMaNGOS spawns). Defaults to true. */
    hasSpawnState?: boolean
    /** `spawnMask` column (preserved round-trip when present). */
    hasSpawnMask?: boolean
    /** `phaseMask` bitmask column (preserved round-trip when present). */
    hasPhaseMask?: boolean
    /** `phaseid` column instead of `phaseMask` (SkyFire/MoP lineage). */
    hasPhaseId?: boolean
    /** `spawndist` column (MaNGOS-lineage spawns; preserved round-trip when present). */
    hasSpawnDist?: boolean
    /** `wander_distance` column (AC/TC spawns; preserved round-trip when present). */
    hasWanderDistance?: boolean
    /** `npcflag`/`unit_flags`/`dynamicflags` spawn override columns (preserved when present). */
    hasNpcFlags?: boolean
    /** `modelid` spawn override column (preserved when present). */
    hasModelId?: boolean
  }
}

export interface EngineSpec {
  specVersion: typeof ENGINE_SPEC_VERSION
  id: EngineId
  label: string
  shortLabel: string
  description: string
  /** Client build string, used by the resources panel and icon packs. */
  build: string
  /** Exactly one engine should declare `default = true`. */
  default?: boolean
  /** SkyFire/TrinityCore quest chains (PrevQuestId) — AC has no chain columns. */
  hasPreQuest?: boolean
  tables: EngineTables
  features?: EngineFeatures
  definitions?: EngineDefinitions
  /** Optional per-language translation overrides scoped to this engine (`engine:<id>` namespace). */
  translations?: Record<string, Record<string, unknown>>
}
