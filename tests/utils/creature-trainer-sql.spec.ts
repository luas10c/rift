import { describe, expect, it } from 'vitest'

import {
  SKYFIRE_TRAINER_SELECT_SQL,
  creatureTrainerStatements,
  invalidNpcTrainerRows,
  mapNpcTrainerRow,
  mapTrainerRow,
  npcTrainerFullSyncStatements,
  trainerIdProblem
} from '#/utils/creature-trainer-sql'

describe('mapTrainerRow', () => {
  it('stringifies numeric JSON cells', () => {
    expect(mapTrainerRow([16])).toEqual({ TrainerId: '16' })
  })

  it('maps null/undefined cells to empty strings', () => {
    expect(mapTrainerRow([null])).toEqual({ TrainerId: '' })
    expect(mapTrainerRow([undefined])).toEqual({ TrainerId: '' })
  })
})

describe('creatureTrainerStatements', () => {
  it('builds a delete plus an insert when assigning a trainer', () => {
    expect(creatureTrainerStatements(2103, '16')).toEqual([
      'DELETE FROM `creature_default_trainer` WHERE `CreatureId` = 2103;',
      'INSERT INTO `creature_default_trainer` (`CreatureId`, `TrainerId`) VALUES (2103, 16);'
    ])
  })

  it('builds only the delete when clearing the assignment', () => {
    expect(creatureTrainerStatements(2103, '')).toEqual(['DELETE FROM `creature_default_trainer` WHERE `CreatureId` = 2103;'])
    expect(creatureTrainerStatements(2103, '0')).toEqual(['DELETE FROM `creature_default_trainer` WHERE `CreatureId` = 2103;'])
  })

  it('truncates the id and quotes garbage instead of crashing', () => {
    const [del, insert] = creatureTrainerStatements(2103.9, 'abc')
    expect(del).toBe('DELETE FROM `creature_default_trainer` WHERE `CreatureId` = 2103;')
    expect(insert).toBe('INSERT INTO `creature_default_trainer` (`CreatureId`, `TrainerId`) VALUES (2103, \'abc\');')
  })
})

describe('trainerIdProblem', () => {
  it('accepts empty (remove) and positive integers', () => {
    expect(trainerIdProblem('')).toBeNull()
    expect(trainerIdProblem('0')).toBeNull()
    expect(trainerIdProblem('16')).toBeNull()
  })

  it('rejects non-integers, negatives and text', () => {
    expect(trainerIdProblem('abc')).toBeTruthy()
    expect(trainerIdProblem('1.5')).toBeTruthy()
    expect(trainerIdProblem('-3')).toBeTruthy()
  })
})

describe('SkyFire legacy npc_trainer', () => {
  it('selects expected columns from npc_trainer', () => {
    expect(SKYFIRE_TRAINER_SELECT_SQL).toContain('FROM `npc_trainer`')
    expect(SKYFIRE_TRAINER_SELECT_SQL).toContain('WHERE `entry` = ?')
    expect(SKYFIRE_TRAINER_SELECT_SQL).toContain('`spell` AS `SpellID`')
  })

  it('maps, validates, and builds DELETE + INSERT SQL for npc_trainer rows', () => {
    const row = mapNpcTrainerRow([118, 100, 0, 0, 1])
    expect(row).toEqual({
      SpellID: '118',
      MoneyCost: '100',
      ReqSkillLine: '0',
      ReqSkillRank: '0',
      ReqLevel: '1'
    })

    const templateRef = mapNpcTrainerRow([-200010, 0, 0, 0, 0])
    expect(invalidNpcTrainerRows([row, templateRef])).toEqual([])
    expect(invalidNpcTrainerRows([row, row])).toEqual([2])
    expect(invalidNpcTrainerRows([{ ...row, SpellID: '0' }])).toEqual([1])
    expect(invalidNpcTrainerRows([{ ...row, MoneyCost: '-1' }])).toEqual([1])

    expect(npcTrainerFullSyncStatements(914, [row, templateRef])).toEqual([
      'DELETE FROM `npc_trainer` WHERE `entry` = 914;',
      'INSERT INTO `npc_trainer` (`entry`, `spell`, `spellcost`, `reqskill`, `reqskillvalue`, `reqlevel`) VALUES (914, 118, 100, 0, 0, 1), (914, -200010, 0, 0, 0, 0);'
    ])

    expect(npcTrainerFullSyncStatements(914, [row], 'skyfire-548', 'modern')).toEqual([
      'DELETE FROM `npc_trainer` WHERE `ID` = 914;',
      'INSERT INTO `npc_trainer` (`ID`, `SpellID`, `MoneyCost`, `ReqSkillLine`, `ReqSkillRank`, `ReqLevel`) VALUES (914, 118, 100, 0, 0, 1);'
    ])
  })
})
