import { describe, expect, it } from 'vitest'

import {
  buildQuestFullSql,
  buildQuestBatchSql,
  mapQuestTemplateColumn
} from '#/utils/quest-sql'

const baseForm = {
  id: '17182',
  logtitle: 'Investigate Echo Ridge',
  questlevel: '3',
  minlevel: '1',
  questsortid: '9',
  questtype: '2',
  flags: '524296',
  specialflags: '0',
  allowableraces: '1101',
  timeallowed: '0',
  requiredplayerkills: '0',
  prequestid: '0',
  nextquestid: '0',
  exclusivegroup: '0',
  rewardmoney: '40',
  rewardnextquest: '21',
  verifiedbuild: '12340',
  objectivetext1: 'Kill 8 Kobold workers, then report back.'
}

describe('mapQuestTemplateColumn', () => {
  it('maps verifiedbuild per engine', () => {
    expect(mapQuestTemplateColumn('azerothcore-335a', 'verifiedbuild')).toBe('VerifiedBuild')
    expect(mapQuestTemplateColumn('trinitycore-335a', 'verifiedbuild')).toBe('VerifiedBuild')
    expect(mapQuestTemplateColumn('skyfire-548', 'verifiedbuild')).toBe('WDBVerified')
  })

  it('skips chain/zone columns on AzerothCore (AC uses RewardNextQuest only)', () => {
    for (const key of ['zoneorsort', 'prequestid', 'nextquestid', 'exclusivegroup', 'specialflags']) {
      expect(mapQuestTemplateColumn('azerothcore-335a', key)).toBeNull()
    }
  })

  it('excludes chain columns on TrinityCore 3.3.5a (they live on quest_template_addon)', () => {
    expect(mapQuestTemplateColumn('trinitycore-335a', 'prequestid')).toBeNull()
    expect(mapQuestTemplateColumn('trinitycore-335a', 'prevquestid')).toBeNull()
    expect(mapQuestTemplateColumn('trinitycore-335a', 'nextquestid')).toBeNull()
    expect(mapQuestTemplateColumn('trinitycore-335a', 'specialflags')).toBeNull()
    expect(mapQuestTemplateColumn('trinitycore-335a', 'rewardmoneydifficulty')).toBeNull()
    expect(mapQuestTemplateColumn('trinitycore-335a', 'zoneorsort')).toBeNull()
    expect(mapQuestTemplateColumn('trinitycore-335a', 'exclusivegroup')).toBeNull()
  })

  it('renames to SkyFire 5.4.8 column names', () => {
    expect(mapQuestTemplateColumn('skyfire-548', 'logtitle')).toBe('Title')
    expect(mapQuestTemplateColumn('skyfire-548', 'questtype')).toBe('Type')
    expect(mapQuestTemplateColumn('skyfire-548', 'questlevel')).toBe('Level')
    expect(mapQuestTemplateColumn('skyfire-548', 'minlevel')).toBe('MinLevel')
    expect(mapQuestTemplateColumn('skyfire-548', 'zoneorsort')).toBe('ZoneOrSort')
    expect(mapQuestTemplateColumn('skyfire-548', 'suggestedgroupnum')).toBe('SuggestedPlayers')
    expect(mapQuestTemplateColumn('skyfire-548', 'startitem')).toBe('SourceItemId')
    expect(mapQuestTemplateColumn('skyfire-548', 'timeallowed')).toBe('LimitTime')
    expect(mapQuestTemplateColumn('skyfire-548', 'prequestid')).toBe('PrevQuestId')
    expect(mapQuestTemplateColumn('skyfire-548', 'nextquestid')).toBe('NextQuestId')
    expect(mapQuestTemplateColumn('skyfire-548', 'exclusivegroup')).toBe('ExclusiveGroup')
    expect(mapQuestTemplateColumn('skyfire-548', 'allowableraces')).toBe('RequiredRaces')
    expect(mapQuestTemplateColumn('skyfire-548', 'questdescription')).toBe('Details')
    expect(mapQuestTemplateColumn('skyfire-548', 'logdescription')).toBe('Objectives')
    expect(mapQuestTemplateColumn('skyfire-548', 'questcompletionlog')).toBe('CompletedText')
    expect(mapQuestTemplateColumn('skyfire-548', 'rewarditem1')).toBe('RewardItemId1')
    expect(mapQuestTemplateColumn('skyfire-548', 'rewardamount1')).toBe('RewardItemCount1')
    expect(mapQuestTemplateColumn('skyfire-548', 'rewardchoiceitemquantity2')).toBe('RewardChoiceItemCount2')
    expect(mapQuestTemplateColumn('skyfire-548', 'rewardtitle')).toBe('RewardTitleId')
    expect(mapQuestTemplateColumn('skyfire-548', 'rewardfactionvalue2')).toBe('RewardFactionValueId2')
    expect(mapQuestTemplateColumn('skyfire-548', 'rewardfactionoverride2')).toBe('RewardFactionValueIdOverride2')
    expect(mapQuestTemplateColumn('skyfire-548', 'requireditemid1')).toBe('RequiredSourceItemId1')
    expect(mapQuestTemplateColumn('skyfire-548', 'requireditemcount1')).toBe('RequiredSourceItemCount1')
  })

  it('drops AC-only columns on SkyFire', () => {
    for (const key of [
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
      'areadescription',
      'requiredfactionid1',
      'requirednpcorgo1',
      'requirednpcorgocount1',
      'requireditemid5',
      'requireditemcount6',
      'itemdrop1',
      'itemdropquantity4',
      'unknown0'
    ]) {
      expect(mapQuestTemplateColumn('skyfire-548', key)).toBeNull()
    }
  })
})

describe('buildQuestFullSql', () => {
  it('generates DELETE+INSERT for AzerothCore dropping AC-excluded keys', () => {
    const { statements } = buildQuestFullSql('azerothcore-335a', {
      ...baseForm,
      prevquestid: '12',
      nextquestid: '34',
      exclusivegroup: '5',
      zoneorsort: '9'
    })

    expect(statements[0]).toMatch(/^DELETE FROM `quest_template` WHERE `ID` = 17182;$/)
    const insert = statements[1]
    expect(insert).not.toContain('`LogTitle`') // lowercased on write
    expect(insert).toContain('`logtitle`')
    expect(insert).not.toContain('prevquestid')
    expect(insert).not.toContain('nextquestid')
    expect(insert).not.toContain('zoneorsort')
    expect(insert).not.toContain('exclusivegroup')
    expect(insert).not.toContain('specialflags')
    expect(insert).toContain('`VerifiedBuild`')
    expect(insert).not.toContain('unknown0')
    expect(statements).toHaveLength(2)
  })

  it('excludes chain columns on TrinityCore 3.3.5a full SQL (they live on quest_template_addon)', () => {
    const { sql } = buildQuestFullSql('trinitycore-335a', {
      ...baseForm,
      prequestid: '12',
      nextquestid: '34'
    } as Record<string, string>)

    expect(sql).not.toContain('`PrevQuestId`')
    expect(sql).not.toContain('`NextQuestId`')
    expect(sql).not.toContain('`exclusivegroup`')
  })

  it('renames to SkyFire 5.4.8 columns and writes WDBVerified', () => {
    const { sql } = buildQuestFullSql('skyfire-548', baseForm)

    expect(sql).toContain('`Title`')
    expect(sql).toContain('`Type`')
    expect(sql).toContain('`Level`')
    expect(sql).not.toContain('`ZoneOrSort`') // key absent in baseForm — only when present
    expect(sql).toContain('`PrevQuestId`')
    expect(sql).toContain('`NextQuestId`')
    expect(sql).not.toContain('`ObjectiveText1`')
    expect(sql).toContain('`WDBVerified`')
    expect(sql).not.toContain('objectivetext1')
    expect(sql).not.toContain('unknown0')
  })
})

describe('buildQuestBatchSql', () => {
  it('updates only changed fields (AC)', () => {
    const baseline = { ...baseForm }
    const current = { ...baseForm, logtitle: 'A brand new title' }

    const { statements, sql } = buildQuestBatchSql('azerothcore-335a', baseline, current)
    expect(statements).toHaveLength(1)
    expect(sql).toMatch(/^UPDATE `quest_template` SET `logtitle` = 'A brand new title' WHERE `ID` = 17182;$/)
  })

  it('renames keys for SkyFire in the UPDATE', () => {
    const baseline = { ...baseForm, logtitle: 'Old title' }
    const current = { ...baseForm, logtitle: 'New SF title' }

    const { sql } = buildQuestBatchSql('skyfire-548', baseline, current)
    expect(sql).toContain('`Title` = ')
    expect(sql).not.toContain('logtitle')
  })
})
