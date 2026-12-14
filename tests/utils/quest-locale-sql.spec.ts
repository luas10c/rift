import { describe, expect, it } from 'vitest'

import {
  EMPTY_QUEST_LOCALE_ROW,
  LOCALE_READ_SQL,
  localeChanged,
  localeFullSyncStatements,
  mapQuestLocaleRow
} from '#/utils/quest-locale-sql'

describe('localeFullSyncStatements', () => {
  it('builds delete+insert for the three locale tables', () => {
    const statements = localeFullSyncStatements(495, {
      ...EMPTY_QUEST_LOCALE_ROW,
      id: '495',
      locale: 'ptBR',
      title: 'A Garra de Sharptalon',
      details: 'Details text',
      verifiedbuild: '12340'
    })
    expect(statements).toHaveLength(6)
    expect(statements[0]).toBe('DELETE FROM `quest_template_locale` WHERE `ID` = 495 AND `locale` = \'ptBR\';')
    expect(statements[1]).toContain('\'A Garra de Sharptalon\'')
    expect(statements[1]).toContain('\'ptBR\'')
    expect(statements[1]).toContain(', 12340);')
    expect(statements[2]).toBe('DELETE FROM `quest_request_items_locale` WHERE `ID` = 495 AND `locale` = \'ptBR\';')
    expect(statements[4]).toBe('DELETE FROM `quest_offer_reward_locale` WHERE `ID` = 495 AND `locale` = \'ptBR\';')
  })

  it('escapes single quotes everywhere', () => {
    const [, insert] = localeFullSyncStatements(495, {
      ...EMPTY_QUEST_LOCALE_ROW,
      locale: 'ptBR',
      title: 'It\'s'
    })
    expect(insert).toContain('\'It\'\'s\'')
  })

  it('rejects garbage locale tags', () => {
    expect(() => localeFullSyncStatements(495, {
      ...EMPTY_QUEST_LOCALE_ROW,
      locale: 'x\'; DROP TABLE quest_template_locale; --'
    })).toThrow()
    expect(() => localeFullSyncStatements(495, {
      ...EMPTY_QUEST_LOCALE_ROW,
      locale: ''
    })).toThrow()
  })
})

describe('mapQuestLocaleRow', () => {
  it('maps cells into a locale row', () => {
    const row = mapQuestLocaleRow(495, ['ptBR', 'T', 'D', 'O', 'E', 'C', 'O1', 'O2', 'O3', 'O4', 12340, 'R', 'CT'])
    expect(row).toEqual({
      id: '495',
      locale: 'ptBR',
      title: 'T',
      details: 'D',
      objectives: 'O',
      endtext: 'E',
      completedtext: 'C',
      objectivetext1: 'O1',
      objectivetext2: 'O2',
      objectivetext3: 'O3',
      objectivetext4: 'O4',
      verifiedbuild: '12340',
      rewardtext: 'R',
      completiontext: 'CT'
    })
  })
})

describe('localeChanged', () => {
  it('detects differences', () => {
    const base = { ...EMPTY_QUEST_LOCALE_ROW }
    expect(localeChanged(base, base)).toBe(false)
    expect(localeChanged(base, { ...base, title: 'x' })).toBe(true)
  })
})

describe('LOCALE_READ_SQL', () => {
  it('joins all three locale tables', () => {
    expect(LOCALE_READ_SQL).toContain('quest_template_locale')
    expect(LOCALE_READ_SQL).toContain('quest_offer_reward_locale')
    expect(LOCALE_READ_SQL).toContain('quest_request_items_locale')
  })
})
