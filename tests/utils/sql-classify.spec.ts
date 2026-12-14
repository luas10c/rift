import { describe, expect, it } from 'vitest'

import {
  detectSqlVerb,
  extractSqlTargetTable,
  extractSqlWhereSignature,
  extractUpdateSetAssignments,
  firstLineSnippet,
  formatRelativeTime,
  groupByTimelineDay,
  isWriteSqlQuery,
  splitSqlStatements
} from '#/utils/sql-classify'

describe('sql-classify', () => {
  it('splits SQL statements respecting quotes and backticks', () => {
    const sql = 'SELECT \'a;b\' FROM item_template; UPDATE `quest_template` SET `LogTitle` = "c;d" WHERE ID = 1;'
    expect(splitSqlStatements(sql)).toEqual([
      'SELECT \'a;b\' FROM item_template',
      'UPDATE `quest_template` SET `LogTitle` = "c;d" WHERE ID = 1'
    ])
  })

  it('classifies read-only statements as non-write even with comments or CTEs', () => {
    expect(isWriteSqlQuery('SELECT entry, name FROM item_template LIMIT 20')).toBe(false)
    expect(isWriteSqlQuery('-- comment\nSHOW TABLES;')).toBe(false)
    expect(isWriteSqlQuery('/* block */ DESCRIBE creature_template')).toBe(false)
    expect(isWriteSqlQuery('EXPLAIN SELECT * FROM quest_template')).toBe(false)
    expect(isWriteSqlQuery('WITH cte AS (SELECT entry FROM item_template) SELECT * FROM cte')).toBe(false)
  })

  it('classifies write/DDL/mixed statements as write queries', () => {
    expect(isWriteSqlQuery('UPDATE item_template SET name = "Sword" WHERE entry = 1')).toBe(true)
    expect(isWriteSqlQuery('INSERT INTO item_template (entry) VALUES (1)')).toBe(true)
    expect(isWriteSqlQuery('DELETE FROM creature WHERE guid = 10')).toBe(true)
    expect(isWriteSqlQuery('DROP TABLE IF EXISTS temp_items')).toBe(true)
    expect(isWriteSqlQuery('SELECT 1; DELETE FROM temp_items')).toBe(true)
    expect(isWriteSqlQuery('WITH t AS (SELECT 1) UPDATE item_template SET maxcount = 1')).toBe(true)
  })

  it('extracts clean first line snippets and formats relative dates', () => {
    expect(firstLineSnippet('\n  SELECT *\n  FROM item_template')).toBe('SELECT *')
    const pastIso = new Date(Date.now() - 5 * 60 * 1000).toISOString()
    expect(formatRelativeTime(pastIso, 'en-US')).toMatch(/5 minutes ago|minute/i)
    expect(formatRelativeTime('invalid-date', 'en-US')).toBe('invalid-date')
  })

  it('extracts SQL verb, target table, normalized WHERE clause, UPDATE SET diffs, and day groups', () => {
    const sql = 'UPDATE `acore_world`.`item_template` SET Quality = 5, name = "Thunderfury" WHERE `entry`=19019 LIMIT 1;'
    expect(detectSqlVerb(sql)).toBe('UPDATE')
    expect(extractSqlTargetTable(sql)).toBe('item_template')
    expect(extractSqlWhereSignature(sql)).toBe('entry = 19019')
    expect(extractUpdateSetAssignments(sql)).toEqual([
      { column: 'Quality', value: '5' },
      { column: 'name', value: '"Thunderfury"' }
    ])

    const now = new Date()
    const yesterday = new Date(now)
    yesterday.setDate(now.getDate() - 1)
    const buckets = groupByTimelineDay([
      { id: 1, executedAt: now.toISOString() },
      { id: 2, executedAt: yesterday.toISOString() }
    ])
    expect(buckets.map((b) => b.kind)).toEqual(['today', 'yesterday'])
  })
})
