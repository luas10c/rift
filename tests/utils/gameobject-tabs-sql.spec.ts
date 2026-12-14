import { describe, expect, it } from 'vitest'

import {
  goTemplateAddonFullSyncStatements,
  invalidGoAddonRows,
  mapGoTemplateAddonRow
} from '#/utils/gameobject-addon-sql'
import {
  goQuestAttachmentFullSyncStatements,
  goQuestAttachmentSelectSql,
  goQuestAttachmentSignature
} from '#/utils/gameobject-attachments-sql'
import {
  EMPTY_GO_LOCALE_ROW,
  goLocaleChanged,
  goLocaleFullSyncStatements,
  mapGoLocaleRow
} from '#/utils/gameobject-locale-sql'

describe('gameobject tabs SQL builders', () => {
  it('builds quest starter/ender SELECT and full sync SQL', () => {
    expect(goQuestAttachmentSelectSql('starter')).toContain('`gameobject_queststarter`')
    expect(goQuestAttachmentSelectSql('ender')).toContain('`gameobject_questender`')

    const stmts = goQuestAttachmentFullSyncStatements('starter', 1756, [
      { quest: '10212', title: 'Test A' },
      { quest: '10212', title: 'Duplicate' },
      { quest: '10213', title: 'Test B' }
    ])
    expect(stmts).toEqual([
      'DELETE FROM `gameobject_queststarter` WHERE `id` = 1756;',
      'INSERT INTO `gameobject_queststarter` (`id`, `quest`) VALUES (1756, 10212), (1756, 10213);'
    ])
    expect(goQuestAttachmentSignature([
      { quest: '2', title: '' },
      { quest: '1', title: '' }
    ])).toBe('1,2')
  })

  it('builds and validates gameobject_template_addon SQL', () => {
    const row = mapGoTemplateAddonRow([500, 35, 1, 10, 25, 1, 2, 0, 0])
    expect(row.faction).toBe('35')
    expect(invalidGoAddonRows([row])).toEqual([])
    expect(invalidGoAddonRows([{ ...row, mingold: '-5' }])).toEqual([1])

    const stmts = goTemplateAddonFullSyncStatements(500, [row])
    expect(stmts).toEqual([
      'DELETE FROM `gameobject_template_addon` WHERE `entry` = 500;',
      'INSERT INTO `gameobject_template_addon` (`entry`, `faction`, `flags`, `mingold`, `maxgold`, `artkit0`, `artkit1`, `artkit2`, `artkit3`) VALUES (500, 35, 1, 10, 25, 1, 2, 0, 0);'
    ])
  })

  it('builds and escapes gameobject_template_locale SQL', () => {
    const mapped = mapGoLocaleRow(42, ['ptBR', 'Baú do Herói', 'Abrindo...', 12340])
    expect(goLocaleChanged({ ...EMPTY_GO_LOCALE_ROW, entry: '42', locale: 'ptBR' }, mapped)).toBe(true)

    const stmts = goLocaleFullSyncStatements(42, {
      ...mapped,
      name: 'Caixa d\'Água'
    })
    expect(stmts).toEqual([
      'DELETE FROM `gameobject_template_locale` WHERE `entry` = 42 AND `locale` = \'ptBR\';',
      'INSERT INTO `gameobject_template_locale` (`entry`, `locale`, `name`, `castBarCaption`, `VerifiedBuild`) VALUES (42, \'ptBR\', \'Caixa d\'\'Água\', \'Abrindo...\', 12340);'
    ])
  })
})
