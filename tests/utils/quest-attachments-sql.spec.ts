import { describe, expect, it } from 'vitest'

import {
  attachmentFullSyncStatements,
  attachmentSelectSql,
  type AttachmentRow
} from '#/utils/quest-attachments-sql'

const row = (kind: AttachmentRow['kind'], entry: string): AttachmentRow => ({ kind, entry, name: '' })

describe('attachmentSelectSql', () => {
  it('joins the right table per kind/side', () => {
    expect(attachmentSelectSql('creature', 'starters')).toContain('`creature_queststarter`')
    expect(attachmentSelectSql('gameobject', 'starters')).toContain('`gameobject_queststarter`')
    expect(attachmentSelectSql('item', 'starters')).toContain('`item_template`')
    expect(attachmentSelectSql('creature', 'enders')).toContain('`creature_questender`')
    expect(attachmentSelectSql('gameobject', 'enders')).toContain('`gameobject_questender`')
    expect(attachmentSelectSql('creature', 'starters')).toContain('INNER JOIN `creature_template`')
  })
})

describe('attachmentFullSyncStatements', () => {
  it('starters: resets all three relations then re-links', () => {
    const statements = attachmentFullSyncStatements('starters', 495, [
      row('creature', '494'),
      row('gameobject', '32'),
      row('item', '16305')
    ])
    expect(statements[0]).toBe('DELETE FROM `creature_queststarter` WHERE `quest` = 495;')
    expect(statements[1]).toBe('INSERT INTO `creature_queststarter` (`id`, `quest`) VALUES (494, 495);')
    expect(statements[2]).toBe('DELETE FROM `gameobject_queststarter` WHERE `quest` = 495;')
    expect(statements[3]).toBe('INSERT INTO `gameobject_queststarter` (`id`, `quest`) VALUES (32, 495);')
    expect(statements[4]).toBe('UPDATE `item_template` SET `startquest` = 0 WHERE `startquest` = 495;')
    expect(statements[5]).toBe('UPDATE `item_template` SET `startquest` = 495 WHERE `entry` = 16305;')
  })

  it('starters: empty set produces deletes + item reset only', () => {
    const statements = attachmentFullSyncStatements('starters', 495, [])
    expect(statements).toEqual([
      'DELETE FROM `creature_queststarter` WHERE `quest` = 495;',
      'DELETE FROM `gameobject_queststarter` WHERE `quest` = 495;',
      'UPDATE `item_template` SET `startquest` = 0 WHERE `startquest` = 495;'
    ])
  })

  it('enders: only creature and gameobject relations', () => {
    const statements = attachmentFullSyncStatements('enders', 495, [row('creature', '12696')])
    expect(statements).toEqual([
      'DELETE FROM `creature_questender` WHERE `quest` = 495;',
      'INSERT INTO `creature_questender` (`id`, `quest`) VALUES (12696, 495);',
      'DELETE FROM `gameobject_questender` WHERE `quest` = 495;'
    ])
  })

  it('skips invalid entries (zero, negative, garbage)', () => {
    const statements = attachmentFullSyncStatements('starters', 495, [
      row('creature', '0'),
      row('creature', 'abc'),
      row('gameobject', '32')
    ])
    expect(statements).toEqual([
      'DELETE FROM `creature_queststarter` WHERE `quest` = 495;',
      'DELETE FROM `gameobject_queststarter` WHERE `quest` = 495;',
      'INSERT INTO `gameobject_queststarter` (`id`, `quest`) VALUES (32, 495);',
      'UPDATE `item_template` SET `startquest` = 0 WHERE `startquest` = 495;'
    ])
  })
})
