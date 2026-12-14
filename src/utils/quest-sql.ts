import { getEngineSpec, type EngineId } from '#/engines'

import {
  buildBatchUpdateStatement,
  buildDeleteInsertStatement,
  changedFormKeys,
  type GeneratedUpdateSql
} from '#/utils/update-sql'

/**
 * Form keys that don't exist on the shared 3.3.5a base and are skipped on
 * every 3.3.5a engine. On SkyFire these may be re-mapped via
 * QUEST_SF_RENAMES below.
 */
export const QUEST_335A_EXCLUDED_KEYS = ['zoneorsort'] as const

/**
 * AzerothCore-only exclusions. AC doesn't carry the quest chain columns
 * (it relies on RewardNextQuest) nor ExclusiveGroup nor SpecialFlags.
 */
export const QUEST_AC_EXCLUDED_KEYS = ['prequestid', 'prevquestid', 'nextquestid', 'exclusivegroup', 'specialflags'] as const

/**
 * ExclusiveGroup is not confirmed on the 3.3.5a base — keep skipped there.
 */
export const QUEST_TC_EXCLUDED_KEYS = ['exclusivegroup'] as const

/**
 * TrinityCore 3.3.5a carries the quest chain columns with different names.
 */
export const QUEST_TC_RENAMES: Record<string, string> = {
  prequestid: 'PrevQuestId',
  prevquestid: 'PrevQuestId',
  nextquestid: 'NextQuestId'
}

/**
 * Form keys that have no equivalent on SkyFire 5.4.8 and are dropped.
 */
export const QUEST_SF_EXCLUDED_KEYS = [
  'questsortid',
  'questinfoid',
  'poicontinent',
  'poix',
  'poiy',
  'poipriority',
  'requiredplayerkills',
  'rewardnextquest',
  'rewardxpdifficulty',
  'rewardmoneydifficulty',
  'rewarddisplayspell',
  'rewardkillhonor',
  'objectivetext1',
  'objectivetext2',
  'objectivetext3',
  'objectivetext4',
  'areadescription',
  'breadcrumbforquestid',
  'provideditemcount',
  'rewardmailsenderentry',
  'requiredfactionid1',
  'requiredfactionid2',
  'requiredfactionvalue1',
  'requiredfactionvalue2',
  'requirednpcorgo1',
  'requirednpcorgo2',
  'requirednpcorgo3',
  'requirednpcorgo4',
  'requirednpcorgocount1',
  'requirednpcorgocount2',
  'requirednpcorgocount3',
  'requirednpcorgocount4',
  'requireditemid5',
  'requireditemid6',
  'unknown0',
  'requireditemcount5',
  'requireditemcount6',
  'itemdrop1',
  'itemdrop2',
  'itemdrop3',
  'itemdrop4',
  'itemdropquantity1',
  'itemdropquantity2',
  'itemdropquantity3',
  'itemdropquantity4'
] as const

/**
 * Form keys that map to differently-named SkyFire 5.4.8 columns.
 */
export const QUEST_SF_RENAMES: Record<string, string> = {
  maxlevel: 'MaxLevel',
  allowableclasses: 'RequiredClasses',
  sourcespellid: 'SourceSpellId',
  requiredskillid: 'RequiredSkillId',
  requiredskillpoints: 'RequiredSkillPoints',
  requiredminrepfaction: 'RequiredMinRepFaction',
  requiredmaxrepfaction: 'RequiredMaxRepFaction',
  requiredminrepvalue: 'RequiredMinRepValue',
  requiredmaxrepvalue: 'RequiredMaxRepValue',
  rewardmailtemplateid: 'RewardMailTemplateId',
  rewardmaildelay: 'RewardMailDelay',
  logtitle: 'Title',
  questtype: 'Type',
  questlevel: 'Level',
  minlevel: 'MinLevel',
  zoneorsort: 'ZoneOrSort',
  suggestedgroupnum: 'SuggestedPlayers',
  startitem: 'SourceItemId',
  timeallowed: 'LimitTime',
  prequestid: 'PrevQuestId',
  prevquestid: 'PrevQuestId',
  nextquestid: 'NextQuestId',
  exclusivegroup: 'ExclusiveGroup',
  allowableraces: 'RequiredRaces',
  questdescription: 'Details',
  logdescription: 'Objectives',
  questcompletionlog: 'CompletedText',
  requireditemid1: 'RequiredSourceItemId1',
  requireditemid2: 'RequiredSourceItemId2',
  requireditemid3: 'RequiredSourceItemId3',
  requireditemid4: 'RequiredSourceItemId4',
  requireditemcount1: 'RequiredSourceItemCount1',
  requireditemcount2: 'RequiredSourceItemCount2',
  requireditemcount3: 'RequiredSourceItemCount3',
  requireditemcount4: 'RequiredSourceItemCount4',
  rewarditem1: 'RewardItemId1',
  rewarditem2: 'RewardItemId2',
  rewarditem3: 'RewardItemId3',
  rewarditem4: 'RewardItemId4',
  rewardamount1: 'RewardItemCount1',
  rewardamount2: 'RewardItemCount2',
  rewardamount3: 'RewardItemCount3',
  rewardamount4: 'RewardItemCount4',
  rewardchoiceitemid1: 'RewardChoiceItemId1',
  rewardchoiceitemid2: 'RewardChoiceItemId2',
  rewardchoiceitemid3: 'RewardChoiceItemId3',
  rewardchoiceitemid4: 'RewardChoiceItemId4',
  rewardchoiceitemid5: 'RewardChoiceItemId5',
  rewardchoiceitemid6: 'RewardChoiceItemId6',
  rewardchoiceitemquantity1: 'RewardChoiceItemCount1',
  rewardchoiceitemquantity2: 'RewardChoiceItemCount2',
  rewardchoiceitemquantity3: 'RewardChoiceItemCount3',
  rewardchoiceitemquantity4: 'RewardChoiceItemCount4',
  rewardchoiceitemquantity5: 'RewardChoiceItemCount5',
  rewardchoiceitemquantity6: 'RewardChoiceItemCount6',
  rewardtitle: 'RewardTitleId',
  rewardfactionvalue1: 'RewardFactionValueId1',
  rewardfactionvalue2: 'RewardFactionValueId2',
  rewardfactionvalue3: 'RewardFactionValueId3',
  rewardfactionvalue4: 'RewardFactionValueId4',
  rewardfactionvalue5: 'RewardFactionValueId5',
  rewardfactionoverride1: 'RewardFactionValueIdOverride1',
  rewardfactionoverride2: 'RewardFactionValueIdOverride2',
  rewardfactionoverride3: 'RewardFactionValueIdOverride3',
  rewardfactionoverride4: 'RewardFactionValueIdOverride4',
  rewardfactionoverride5: 'RewardFactionValueIdOverride5'
}

const SF_EXCLUDED = new Set<string>(QUEST_SF_EXCLUDED_KEYS)
const BASE_EXCLUDED = new Set<string>(QUEST_335A_EXCLUDED_KEYS)
const AC_EXCLUDED = new Set<string>(QUEST_AC_EXCLUDED_KEYS)
const TC_EXCLUDED = new Set<string>(QUEST_TC_EXCLUDED_KEYS)

const VERIFIED_BUILD_COLUMN: Record<EngineId, string> = {
  'azerothcore-335a': 'VerifiedBuild',
  'trinitycore-335a': 'VerifiedBuild',
  'skyfire-548': 'WDBVerified'
}

function numericId(entry: string | number): number | string {
  const raw = String(entry).trim()
  const asNumber = Number(raw)
  return Number.isFinite(asNumber) && raw !== '' ? asNumber : raw
}

/**
 * Maps a form key to the real column name on `quest_template` for the given
 * engine, or null when the column is not written to `quest_template` on that
 * engine.
 */
export function mapQuestTemplateColumn(engine: EngineId, key: string): string | null {
  const spec = getEngineSpec(engine)
  const profile = spec?.tables.quest_template
  const lower = key.toLowerCase()

  if (lower === 'verifiedbuild') {
    // An explicit `verifiedColumn: null` in the spec means the engine has no
    // such column (e.g. CMaNGOS templates) — never fall back to a name.
    if (profile && 'verifiedColumn' in profile) return profile.verifiedColumn ?? null
    return VERIFIED_BUILD_COLUMN[engine] ?? 'VerifiedBuild'
  }
  if (profile?.writeExcludedKeys?.some((k) => k.toLowerCase() === lower)) {
    return null
  }
  if (profile?.writeAliases) {
    const alias = profile.writeAliases[key] ?? profile.writeAliases[lower]
    if (alias) return alias
  }
  // CMaNGOS quest_template is fully spec-driven (writeAliases/writeExcludedKeys
  // in engine.json); the hardcoded 3.3.5a/SkyFire sets below must not apply.
  if (engine.startsWith('cmangos-')) {
    return key
  }
  if (engine.startsWith('skyfire')) {
    if (SF_EXCLUDED.has(lower)) {
      return null
    }
    return QUEST_SF_RENAMES[lower] ?? key
  }
  if (BASE_EXCLUDED.has(lower)) {
    return null
  }
  if (spec && !spec.hasPreQuest && AC_EXCLUDED.has(lower)) {
    return null
  }
  if (spec?.hasPreQuest) {
    if (TC_EXCLUDED.has(lower)) {
      return null
    }
    return QUEST_TC_RENAMES[lower] ?? key
  }
  return key
}

const QUEST_TEXT_COLUMNS = new Set<string>([
  'logtitle',
  'title',
  'logdescription',
  'objectives',
  'questdescription',
  'details',
  'areadescription',
  'questcompletionlog',
  'completedtext',
  'objectivetext1',
  'objectivetext2',
  'objectivetext3',
  'objectivetext4',
  'offerrewardtext',
  'requestitemstext',
  'endtext'
])

function renameFormForEngine(engine: EngineId, form: Record<string, string>): Record<string, string> {
  const deduped = new Map<string, { column: string, value: string }>()
  for (const [key, value] of Object.entries(form)) {
    const column = mapQuestTemplateColumn(engine, key)
    if (column === null) continue
    deduped.set(column.toLowerCase(), { column, value })
  }
  const renamed: Record<string, string> = {}
  for (const { column, value } of deduped.values()) {
    renamed[column] = value
  }
  return renamed
}

/** Full sync (DELETE + INSERT) of a quest_template row, engine-aware. */
export function buildQuestFullSql(
  engine: EngineId,
  form: Record<string, string>,
  allowedColumns?: ReadonlySet<string> | null
): GeneratedUpdateSql {
  const current = renameFormForEngine(engine, form)
  const id = numericId(form.id)
  const whereColumn = getEngineSpec(engine)?.tables.quest_template.listing.id ?? 'ID'

  return buildDeleteInsertStatement({
    table: 'quest_template',
    whereColumn,
    whereValue: id,
    current,
    textColumns: QUEST_TEXT_COLUMNS,
    allowedColumns
  })
}

/** Incremental UPDATE (only changed fields), engine-aware. */
export function buildQuestBatchSql(
  engine: EngineId,
  baseline: Record<string, string>,
  current: Record<string, string>
): GeneratedUpdateSql {
  const mappedBaseline = renameFormForEngine(engine, baseline)
  const mappedCurrent = renameFormForEngine(engine, current)
  const whereColumn = getEngineSpec(engine)?.tables.quest_template.listing.id ?? 'ID'

  return buildBatchUpdateStatement({
    table: 'quest_template',
    whereColumn,
    whereValue: numericId(baseline.id) ?? numericId(current.id),
    baseline: mappedBaseline,
    current: mappedCurrent
  })
}

export { changedFormKeys }
