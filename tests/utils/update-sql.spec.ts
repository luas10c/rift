import { describe, expect, it } from 'vitest'

import { buildBatchUpdateStatement, buildDeleteInsertStatement, changedFormKeys } from '#/utils/update-sql'

describe('changedFormKeys', () => {
  it('returns an empty list when nothing changed', () => {
    expect(changedFormKeys({ a: '1', b: 'x' }, { a: '1', b: 'x' })).toEqual([])
  })

  it('tolerates numeric equivalence drift ("070" vs "70")', () => {
    expect(changedFormKeys({ level: '070' }, { level: '70' })).toEqual([])
  })

  it('tolerates whitespace differences', () => {
    expect(changedFormKeys({ name: '  Thorol ' }, { name: 'Thorol' })).toEqual([])
  })

  it('reports changed keys in form declaration order', () => {
    expect(changedFormKeys({ b: '1', a: '1', c: '1' }, { b: '2', a: '2', c: '1' })).toEqual(['b', 'a'])
  })
})

describe('buildBatchUpdateStatement', () => {
  it('emits an UPDATE with only the changed fields and the baseline PK in WHERE', () => {
    const result = buildBatchUpdateStatement({
      table: 'item_template',
      whereColumn: 'entry',
      whereValue: 24556,
      baseline: { entry: '24556', name: 'Gloves', itemLevel: '150', displayId: '1' },
      current: { entry: '24556', name: 'Gloves of Doom', itemLevel: '150', displayId: '2' }
    })
    expect(result.sql).toBe(
      'UPDATE `item_template` SET `name` = \'Gloves of Doom\', `displayId` = 2 WHERE `entry` = 24556;'
    )
    expect(result.statements).toEqual([result.sql])
    expect(result.changedKeys).toEqual(['name', 'displayId'])
  })

  it('produces an empty sql when nothing changed (including numeric drift)', () => {
    expect(
      buildBatchUpdateStatement({
        table: 'item_template',
        whereColumn: 'entry',
        whereValue: 24556,
        baseline: { entry: '24556', name: 'Gloves', itemLevel: '070' },
        current: { entry: '24556', name: 'Gloves', itemLevel: '70' }
      })
    ).toEqual({ sql: '', statements: [], changedKeys: [] })
  })

  it('assigns the new PK in SET while the WHERE keeps the original value', () => {
    const result = buildBatchUpdateStatement({
      table: 'quest_template',
      whereColumn: 'id',
      whereValue: 10,
      baseline: { id: '10', title: 'A' },
      current: { id: '11', title: 'A' }
    })
    expect(result.sql).toBe(
      'UPDATE `quest_template` SET `id` = 11 WHERE `id` = 10;'
    )
    expect(result.changedKeys).toEqual(['id'])
  })

  it('quotes strings and honours empty values', () => {
    const result = buildBatchUpdateStatement({
      table: 'creature_template',
      whereColumn: 'entry',
      whereValue: '29514',
      baseline: { entry: '29514', name: 'Old', ScriptName: 'x' },
      current: { entry: '29514', name: 'O\'Neil', ScriptName: '' }
    })
    expect(result.sql).toBe(
      'UPDATE `creature_template` SET `name` = \'O\'\'Neil\', `ScriptName` = \'\' WHERE `entry` = 29514;'
    )
  })

  it('quotes a non-numeric WHERE literal', () => {
    const result = buildBatchUpdateStatement({
      table: 'creature_template',
      whereColumn: 'guid',
      whereValue: 'O\'Neil',
      baseline: { name: 'a' },
      current: { name: 'b' }
    })
    expect(result.sql).toContain('WHERE `guid` = \'O\'\'Neil\';')
  })
})

describe('buildDeleteInsertStatement', () => {
  it('emits a DELETE before the INSERT with the full row', () => {
    const result = buildDeleteInsertStatement({
      table: 'item_template',
      whereColumn: 'entry',
      whereValue: 24556,
      current: { entry: '24556', name: 'Gloves', itemLevel: '150' }
    })
    expect(result.statements).toEqual([
      'DELETE FROM `item_template` WHERE `entry` = 24556;',
      'INSERT INTO `item_template` (`entry`, `name`, `itemLevel`) VALUES (24556, \'Gloves\', 150);'
    ])
    expect(result.sql).toBe(result.statements.join('\n'))
    expect(result.changedKeys).toEqual(['entry', 'name', 'itemLevel'])
  })

  it('produces an empty sql when there is nothing to insert', () => {
    expect(buildDeleteInsertStatement({ table: 'x', whereColumn: 'entry', whereValue: 1, current: {} }))
      .toEqual({ sql: '', statements: [], changedKeys: [] })
  })

  it('quotes strings and honours empty values in the insert', () => {
    const result = buildDeleteInsertStatement({
      table: 'creature_template',
      whereColumn: 'entry',
      whereValue: 29514,
      current: { entry: '29514', name: 'O\'Neil', ScriptName: '' }
    })
    expect(result.statements[1]).toBe(
      'INSERT INTO `creature_template` (`entry`, `name`, `ScriptName`) VALUES (29514, \'O\'\'Neil\', \'\');'
    )
  })

  it('quotes a non-numeric WHERE literal', () => {
    const result = buildDeleteInsertStatement({
      table: 'creature_template',
      whereColumn: 'guid',
      whereValue: 'O\'Neil',
      current: { name: 'a' }
    })
    expect(result.statements[0]).toContain('WHERE `guid` = \'O\'\'Neil\';')
  })

  it('deduplicates columns case-insensitively so MySQL never gets duplicate fields', () => {
    const result = buildDeleteInsertStatement({
      table: 'item_template',
      whereColumn: 'entry',
      whereValue: 19019,
      current: { entry: '19019', socketColor_1: '0', socketcolor_1: '2' }
    })
    expect(result.statements[1]).toBe(
      'INSERT INTO `item_template` (`entry`, `socketcolor_1`) VALUES (19019, 2);'
    )
  })

  it('omits empty non-text columns when textColumns is provided to avoid strict-mode integer errors', () => {
    const result = buildDeleteInsertStatement({
      table: 'item_template',
      whereColumn: 'entry',
      whereValue: 19019,
      current: { entry: '19019', name: '', VerifiedBuild: '', displayid: '42' },
      textColumns: new Set(['name', 'description', 'scriptname'])
    })
    expect(result.statements[1]).toBe(
      'INSERT INTO `item_template` (`entry`, `name`, `displayid`) VALUES (19019, \'\', 42);'
    )
  })

  it('filters columns to allowedColumns when loaded from the connected database', () => {
    const result = buildDeleteInsertStatement({
      table: 'creature_template',
      whereColumn: 'entry',
      whereValue: 1,
      current: { entry: '1', name: 'Wolf', creatureimmunitiesid: '0' },
      allowedColumns: new Set(['entry', 'name'])
    })
    expect(result.statements[1]).toBe(
      'INSERT INTO `creature_template` (`entry`, `name`) VALUES (1, \'Wolf\');'
    )
  })
})
