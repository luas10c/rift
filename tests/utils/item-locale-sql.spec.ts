import { describe, expect, it } from 'vitest'

import {
  EMPTY_ITEM_LOCALE_ROW,
  itemLocaleChanged,
  itemLocaleFullSyncStatements,
  mapItemLocaleRow
} from '#/utils/item-locale-sql'

describe('item-locale-sql', () => {
  it('maps and syncs item_template_locale', () => {
    const mapped = mapItemLocaleRow(19019, ['ptBR', 'Trovofúria', 'Espada Lendária', 12340])
    expect(itemLocaleChanged({ ...EMPTY_ITEM_LOCALE_ROW, id: '19019', locale: 'ptBR' }, mapped)).toBe(true)

    const stmts = itemLocaleFullSyncStatements(19019, {
      ...mapped,
      description: 'Lâmina do \'Vento\''
    })
    expect(stmts).toEqual([
      'DELETE FROM `item_template_locale` WHERE `ID` = 19019 AND `locale` = \'ptBR\';',
      'INSERT INTO `item_template_locale` (`ID`, `locale`, `Name`, `Description`, `VerifiedBuild`) VALUES (19019, \'ptBR\', \'Trovofúria\', \'Lâmina do \'\'Vento\'\'\', 12340);'
    ])
  })
})
