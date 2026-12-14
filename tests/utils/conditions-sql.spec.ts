import { afterEach, describe, expect, it } from 'vitest'

import { clearExtensionEngines, registerExtensionEngine } from '#/engines/registry'
import azerothcoreSpec from '../../src-tauri/src/extension/builtin/engine-azerothcore-335a/engine.json'
import {
  getConditionSourceMeta,
  getConditionTypeMeta,
  summarizeConditionExpression
} from '#/utils/conditions-catalog'
import {
  conditionsFullSyncStatements,
  conditionsScopeSelectSql,
  conditionsSearchScopesQuery,
  createEmptyConditionRow,
  invalidConditionRows,
  mapConditionRow,
  resolveConditionsSchema
} from '#/utils/conditions-sql'

afterEach(() => {
  clearExtensionEngines()
})

describe('conditions-sql', () => {
  it('resolves conditions schema across AC, TC, and SkyFire', () => {
    const ac = resolveConditionsSchema('azerothcore-335a')
    const tc = resolveConditionsSchema('trinitycore-335a')
    const sf = resolveConditionsSchema('skyfire-548')
    for (const schema of [ac, tc, sf]) {
      expect(schema.table).toBe('conditions')
      expect(schema.sourceTypeColumn).toBe('SourceTypeOrReferenceId')
      expect(schema.elseGroupColumn).toBe('ElseGroup')
    }
    expect(ac.stringValue1Column).toBeNull()
    expect(sf.stringValue1Column).toBeNull()
    // TrinityCore 3.3.5a carries ConditionStringValue1.
    expect(tc.stringValue1Column).toBe('ConditionStringValue1')
  })

  it('builds DELETE + INSERT SQL for a composite scope and escapes quotes', () => {
    const scope = { sourceType: 15, sourceGroup: 1200, sourceEntry: 1, sourceId: 0 }
    const row = createEmptyConditionRow(scope, 0)
    row.conditionType = '8'
    row.value1 = '5010'
    row.negativeCondition = '1'
    row.comment = 'Only if player hasn\'t finished quest'

    const stmts = conditionsFullSyncStatements(scope, [row], 'azerothcore-335a')
    expect(stmts[0]).toBe(
      'DELETE FROM `conditions` WHERE `SourceTypeOrReferenceId` = 15 AND `SourceGroup` = 1200 AND `SourceEntry` = 1 AND `SourceId` = 0;'
    )
    expect(stmts[1]).toContain('INSERT INTO `conditions`')
    expect(stmts[1]).toContain('(15, 1200, 1, 0, 0, 8, 0, 5010, 0, 0, 1, 0, 0, \'\', \'Only if player hasn\'\'t finished quest\')')
  })

  it('supports runtime custom engine overrides including ConditionStringValue1', () => {
    const reg = registerExtensionEngine('ext.custom-cond', {
      ...azerothcoreSpec,
      id: 'custom-cond-core',
      label: 'Custom Cond Core',
      shortLabel: 'CUSTOM',
      default: false,
      tables: {
        ...azerothcoreSpec.tables,
        conditions: {
          ...azerothcoreSpec.tables.conditions,
          table: 'custom_conditions',
          stringValue1Column: 'ConditionStringValue1'
        }
      }
    })
    expect(reg.ok).toBe(true)

    expect(conditionsScopeSelectSql('custom-cond-core')).toContain('FROM `custom_conditions`')
    expect(conditionsScopeSelectSql('custom-cond-core')).toContain('`ConditionStringValue1`')

    const scope = { sourceType: 22, sourceGroup: 2, sourceEntry: 1500, sourceId: 0 }
    const row = createEmptyConditionRow(scope, 1)
    row.stringValue1 = 'phase_gate'
    const sql = conditionsFullSyncStatements(scope, [row], 'custom-cond-core')
    expect(sql[1]).toContain('`ConditionStringValue1`')
    expect(sql[1]).toContain('\'phase_gate\'')
  })

  it('builds filtered scope search queries, maps rows, validates, and summarizes expressions', () => {
    const search = conditionsSearchScopesQuery({
      sourceType: 22,
      conditionType: '9',
      query: '1500',
      limit: 50
    })
    expect(search.sql).toContain('GROUP BY `SourceTypeOrReferenceId`, `SourceGroup`, `SourceEntry`, `SourceId`')
    expect(search.values).toEqual([22, 9, 1500, 1500, 1500, '%1500%'])

    const mapped = mapConditionRow([15, 1200, 0, 0, 1, 9, 0, 300, 0, 0, 1, 0, 0, '', 'Gate rule', ''])
    expect(mapped.elseGroup).toBe('1')
    expect(mapped.conditionType).toBe('9')
    expect(mapped.negativeCondition).toBe('1')
    expect(mapped.comment).toBe('Gate rule')

    const bad = createEmptyConditionRow({ sourceType: 15, sourceGroup: 1, sourceEntry: 0, sourceId: 0 })
    bad.value1 = 'abc'
    expect(invalidConditionRows([bad])).toEqual([1])

    expect(getConditionSourceMeta(22)?.groupLabel).toBe('Step ID + 1')
    expect(getConditionTypeMeta(8)?.valueLabels?.[0]).toBe('QuestID')
    expect(summarizeConditionExpression({
      conditionType: '8',
      negativeCondition: '1',
      value1: '5010',
      value2: '0',
      value3: '0'
    })).toBe('NOT QUESTREWARDED(5010)')
  })
})
