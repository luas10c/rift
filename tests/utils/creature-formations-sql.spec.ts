import { describe, expect, it } from 'vitest'

import {
  FORMATIONS_SELECT_SQL,
  formationsFullSyncStatements,
  formationsSelectSql,
  invalidFormationRows,
  mapFormationRow,
  type CreatureFormationRow
} from '#/utils/creature-formations-sql'

describe('creature-formations-sql', () => {
  it('queries creature_formations joined with creature spawns per engine', () => {
    expect(FORMATIONS_SELECT_SQL).toContain('`creature_formations`')
    expect(FORMATIONS_SELECT_SQL).toContain('`c`.`id1` = ?')
    expect(formationsSelectSql('trinitycore-335a')).toContain('`c`.`id` = ?')
    expect(formationsSelectSql('skyfire-548')).toContain('`c`.`id` = ?')
  })

  it('maps SQL result rows into string fields', () => {
    expect(mapFormationRow([100, 101, 5.5, 1.57, 2, 0, 0])).toEqual({
      leaderGUID: '100',
      memberGUID: '101',
      dist: '5.5',
      angle: '1.57',
      groupAI: '2',
      point_1: '0',
      point_2: '0'
    })
  })

  it('validates positive GUIDs, numeric fields and duplicate memberGUID', () => {
    const valid: CreatureFormationRow = {
      leaderGUID: '100',
      memberGUID: '101',
      dist: '5',
      angle: '3.14',
      groupAI: '2',
      point_1: '0',
      point_2: '0'
    }
    expect(invalidFormationRows([valid])).toEqual([])
    expect(invalidFormationRows([valid, valid])).toEqual([2])
    expect(invalidFormationRows([{ ...valid, leaderGUID: '0' }])).toEqual([1])
    expect(invalidFormationRows([{ ...valid, dist: 'abc' }])).toEqual([1])
  })

  it('builds transactional DELETE + INSERT statements', () => {
    const stmts = formationsFullSyncStatements(1234, [{
      leaderGUID: '100',
      memberGUID: '101',
      dist: '5',
      angle: '1.5',
      groupAI: '2',
      point_1: '0',
      point_2: '0'
    }])
    expect(stmts).toHaveLength(2)
    expect(stmts[0]).toContain('DELETE FROM `creature_formations`')
    expect(stmts[0]).toContain('`id1` = 1234')
    expect(stmts[0]).toContain('`memberGUID` IN (101)')
    expect(stmts[1]).toContain('INSERT INTO `creature_formations`')
    expect(stmts[1]).toContain('(100, 101, 5, 1.5, 2, 0, 0)')
  })
})
