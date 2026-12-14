import { describe, expect, it } from 'vitest'

import {
  EMPTY_CREATURE_LOCALE_ROW,
  creatureLocaleChanged,
  creatureLocaleFullSyncStatements,
  mapCreatureLocaleRow
} from '#/utils/creature-locale-sql'

describe('creature-locale-sql', () => {
  it('maps and syncs creature_template_locale', () => {
    const mapped = mapCreatureLocaleRow(294, ['ptBR', 'Hogger', 'Flagelo de Elwynn', 12340])
    expect(creatureLocaleChanged({ ...EMPTY_CREATURE_LOCALE_ROW, entry: '294', locale: 'ptBR' }, mapped)).toBe(true)

    const stmts = creatureLocaleFullSyncStatements(294, {
      ...mapped,
      title: 'Chefe dos \'Gnolls\''
    })
    expect(stmts).toEqual([
      'DELETE FROM `creature_template_locale` WHERE `entry` = 294 AND `locale` = \'ptBR\';',
      'INSERT INTO `creature_template_locale` (`entry`, `locale`, `Name`, `Title`, `VerifiedBuild`) VALUES (294, \'ptBR\', \'Hogger\', \'Chefe dos \'\'Gnolls\'\'\', 12340);'
    ])
  })
})
