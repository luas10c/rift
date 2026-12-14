import { describe, expect, it } from 'vitest'

import {
  SMARTAI_SELECT_SQL_GO,
  invalidSmartAiRows,
  mapSmartAiRow,
  nextSmartAiId,
  smartAiFullSyncStatementsForType,
  smartAiSearchScriptsQuery,
  smartAiSelectSql,
  type SmartAiRow
} from '#/utils/smartai-sql'
import { generateSmartAiComment, getTimedActionListIds, summarizeSmartAiRow } from '#/utils/smartai-catalog'

const baseRow: SmartAiRow = {
  entryorguid: '2103',
  source_type: '0',
  id: '0',
  link: '0',
  event_type: '4',
  event_phase_mask: '0',
  event_chance: '100',
  event_flags: '0',
  event_param1: '0',
  event_param2: '0',
  event_param3: '0',
  event_param4: '0',
  event_param5: '0',
  event_param6: '0',
  action_type: '1',
  action_param1: '0',
  action_param2: '0',
  action_param3: '0',
  action_param4: '0',
  action_param5: '0',
  action_param6: '0',
  target_type: '1',
  target_param1: '0',
  target_param2: '0',
  target_param3: '0',
  target_param4: '0',
  target_x: '0',
  target_y: '0',
  target_z: '0',
  target_o: '0',
  comment: 'test'
}

describe('smartAiSelectSql', () => {
  it('filters by source_type', () => {
    expect(smartAiSelectSql(0)).toContain('`source_type` = 0')
    expect(smartAiSelectSql(1)).toContain('`source_type` = 1')
    expect(SMARTAI_SELECT_SQL_GO).toBe(smartAiSelectSql(1))
  })
})

describe('mapSmartAiRow', () => {
  it('maps cells into the row', () => {
    const cells = [2103, 0, 0, 0, 4, 0, 100, 0, 1, 2, 3, 4, 5, 6, 1, 10, 20, 30, 40, 50, 60, 1, 100, 200, 300, 400, 1.5, 2.5, 3.5, 0.5, 'note']
    const row = mapSmartAiRow(cells)
    expect(row.entryorguid).toBe('2103')
    expect(row.event_param6).toBe('6')
    expect(row.action_param6).toBe('60')
    expect(row.target_param4).toBe('400')
    expect(row.target_x).toBe('1.5')
    expect(row.comment).toBe('note')
  })
})

describe('nextSmartAiId / invalidSmartAiRows', () => {
  it('takes max id + 1', () => {
    expect(nextSmartAiId([{ id: '3' }, { id: '9' }])).toBe('10')
  })

  it('accepts a valid row and rejects garbage', () => {
    expect(invalidSmartAiRows([baseRow])).toEqual([])
    expect(invalidSmartAiRows([{ ...baseRow, id: 'x' }])).toEqual([1])
    expect(invalidSmartAiRows([{ ...baseRow, target_x: 'abc' }])).toEqual([1])
  })
})

describe('smartAiFullSyncStatementsForType', () => {
  it('emits delete+insert with official AC columns (no priority)', () => {
    const statements = smartAiFullSyncStatementsForType(1, 32, [{ ...baseRow, source_type: '1' }])
    expect(statements).toHaveLength(2)
    expect(statements[0]).toBe('DELETE FROM `smart_scripts` WHERE `entryorguid` = 32 AND `source_type` = 1;')
    expect(statements[1]).toContain('`event_param5`, `event_param6`')
    expect(statements[1]).toContain('`action_param5`, `action_param6`')
    expect(statements[1]).toContain('`target_param3`, `target_param4`')
    expect(statements[1]).toContain('`target_x`, `target_y`, `target_z`, `target_o`')
    expect(statements[1]).not.toContain('priority')
  })

  it('supports AreaTrigger (2), Timed ActionList (9) and ensureAiName updates', () => {
    const goWithAi = smartAiFullSyncStatementsForType(1, 32, [{ ...baseRow, source_type: '1' }], { ensureAiName: true })
    expect(goWithAi).toContain('UPDATE `gameobject_template` SET `AIName` = \'SmartGameObjectAI\' WHERE `entry` = 32;')

    const triggerWithAi = smartAiFullSyncStatementsForType(2, 5287, [{ ...baseRow, source_type: '2' }], { ensureAiName: true })
    expect(triggerWithAi).toContain('DELETE FROM `areatrigger_scripts` WHERE `entry` = 5287;')
    expect(triggerWithAi).toContain('INSERT INTO `areatrigger_scripts` (`entry`, `ScriptName`) VALUES (5287, \'SmartTrigger\');')

    const negativeGuid = smartAiFullSyncStatementsForType(0, -9001, [baseRow], { ensureAiName: true })
    expect(negativeGuid[0]).toBe('DELETE FROM `smart_scripts` WHERE `entryorguid` = -9001 AND `source_type` = 0;')
    expect(negativeGuid).toHaveLength(2)

    const actionList = smartAiFullSyncStatementsForType(9, 900101, [{ ...baseRow, source_type: '9' }], { ensureAiName: true })
    expect(actionList[0]).toBe('DELETE FROM `smart_scripts` WHERE `entryorguid` = 900101 AND `source_type` = 9;')
    expect(actionList).toHaveLength(2)
  })

  it('omits engine-incompatible param columns on TrinityCore 3.3.5a and SkyFire 5.4.8', () => {
    const tcSql = smartAiSelectSql(0, 'trinitycore-335a')
    expect(tcSql).toContain('`event_param5`')
    expect(tcSql).not.toContain('`event_param6`')
    expect(tcSql).toContain('`target_param4`')

    const sfSql = smartAiSelectSql(0, 'skyfire-548')
    expect(sfSql).not.toContain('`event_param5`')
    expect(sfSql).not.toContain('`event_param6`')
    expect(sfSql).not.toContain('`target_param4`')

    const sfInsert = smartAiFullSyncStatementsForType(0, 100, [baseRow], { engine: 'skyfire-548' })[1]
    expect(sfInsert).not.toContain('`event_param5`')
    expect(sfInsert).not.toContain('`event_param6`')
    expect(sfInsert).not.toContain('`target_param4`')
  })
})

describe('smartAiSearchScriptsQuery & smartai-catalog helpers', () => {
  it('builds filtered group search query for numeric entry or comment', () => {
    const byEntry = smartAiSearchScriptsQuery({ sourceType: 0, query: '-42', eventType: '4', actionType: '11' })
    expect(byEntry.query).toContain('GROUP BY `entryorguid`, `source_type`')
    expect(byEntry.values).toEqual([0, -42, '%-42%', '%-42%', 4, 11])

    const allSources = smartAiSearchScriptsQuery({ sourceType: 'all', query: 'Defias' })
    expect(allSources.query).toContain('`source_type` IN (0, 1, 2, 9)')
    expect(allSources.values).toEqual(['%Defias%'])
  })

  it('extracts timed action list IDs and summarizes rows', () => {
    const callActionList: SmartAiRow = {
      ...baseRow,
      event_type: '4',
      action_type: '80',
      action_param1: '210300',
      target_type: '2'
    }
    expect(getTimedActionListIds(callActionList)).toEqual([210300])
    expect(summarizeSmartAiRow(callActionList)).toEqual({
      eventLabel: '4 · AGGRO',
      actionLabel: '80 · CALL_TIMED_ACTIONLIST',
      targetLabel: '2 · VICTIM'
    })
    expect(generateSmartAiComment('Defias', callActionList)).toBe('Defias - On AGGRO - CALL_TIMED_ACTIONLIST (VICTIM)')
  })
})
