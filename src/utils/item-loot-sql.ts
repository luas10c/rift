/**
 * SQL + mapping for the item-template loot tabs, backed by the real
 * `item_loot_template`, `disenchant_loot_template`, `prospecting_loot_template`,
 * `milling_loot_template`, `reference_loot_template` and `gameobject_loot_template` tables.
 *
 * All share the same schema:
 *   Entry (PK), Item (PK), Reference, Chance, QuestRequired, LootMode,
 *   GroupId, MinCount, MaxCount, Comment
 *
 * Write strategy: full sync inside one transaction (DELETE for the loot entry,
 * then one multi-row INSERT), plus batch diff statements for minimal SQL.
 */

import { sqlLiteral, sqlStringLiteral } from '#/utils/sql-literal'

export type LootTable =
  | 'item_loot_template'
  | 'disenchant_loot_template'
  | 'prospecting_loot_template'
  | 'milling_loot_template'
  | 'reference_loot_template'
  | 'gameobject_loot_template'

export type LootRow = {
  _id?: string
  Item: string
  Reference: string
  Chance: string
  QuestRequired: string
  LootMode: string
  GroupId: string
  MinCount: string
  MaxCount: string
  Comment: string
}

const LOOT_FIELDS = ['Item', 'Reference', 'Chance', 'QuestRequired', 'LootMode', 'GroupId', 'MinCount', 'MaxCount', 'Comment'] as const
const LOOT_UPDATABLE = ['Chance', 'QuestRequired', 'LootMode', 'GroupId', 'MinCount', 'MaxCount'] as const

const escapeComment = (raw: string): string => sqlStringLiteral(String(raw ?? ''))

export function isLegacyLootEngine(engine?: string): boolean {
  return engine === 'skyfire-548' || Boolean(engine?.startsWith('cmangos-'))
}

function legacyLootHasLootMode(engine?: string): boolean {
  return engine === 'skyfire-548'
}

function legacyLootHasComments(table: LootTable, engine?: string): boolean {
  // CMaNGOS loot tables carry a `comments` column — except milling (WotLK).
  return Boolean(engine?.startsWith('cmangos-')) && table !== 'milling_loot_template'
}

/** Builds the SELECT ... FROM <table> WHERE Entry = ? query for one of the supported loot tables. */
export function lootSelectSql(table: LootTable, entryColumn = 'Entry', hasComment = true, engine?: string): string {
  if (isLegacyLootEngine(engine)) {
    const lootModeExpr = legacyLootHasLootMode(engine) ? '`lootmode`' : '1 AS `LootMode`'
    const commentExpr = legacyLootHasComments(table, engine) ? '`comments` AS `Comment`' : '\'\' AS `Comment`'
    return `SELECT CASE WHEN \`mincountOrRef\` < 0 THEN 0 ELSE \`item\` END AS \`Item\`, CASE WHEN \`mincountOrRef\` < 0 THEN -\`mincountOrRef\` ELSE 0 END AS \`Reference\`, ABS(\`ChanceOrQuestChance\`) AS \`Chance\`, CASE WHEN \`ChanceOrQuestChance\` < 0 THEN 1 ELSE 0 END AS \`QuestRequired\`, ${lootModeExpr}, \`groupid\` AS \`GroupId\`, CASE WHEN \`mincountOrRef\` < 0 THEN 1 ELSE \`mincountOrRef\` END AS \`MinCount\`, \`maxcount\` AS \`MaxCount\`, ${commentExpr} FROM \`${table}\` WHERE \`entry\` = ? ORDER BY \`groupid\` ASC, \`item\` ASC`
  }
  const commentCol = hasComment ? '`Comment`' : '\'\' AS `Comment`'
  return `SELECT \`Item\`, \`Reference\`, \`Chance\`, \`QuestRequired\`, \`LootMode\`, \`GroupId\`, \`MinCount\`, \`MaxCount\`, ${commentCol} FROM \`${table}\` WHERE \`${entryColumn}\` = ? ORDER BY \`GroupId\` ASC, \`Item\` ASC`
}

/** Maps a raw query row (MySQL returns numeric cells as JSON numbers) into string form rows. */
export function mapLootRow(row: Array<unknown>): LootRow {
  const cell = (value: unknown): string => (value === null || value === undefined ? '' : String(value))
  return {
    Item: cell(row[0]),
    Reference: cell(row[1]),
    Chance: cell(row[2]),
    QuestRequired: cell(row[3]),
    LootMode: cell(row[4]),
    GroupId: cell(row[5]),
    MinCount: cell(row[6]),
    MaxCount: cell(row[7]),
    Comment: cell(row[8])
  }
}

export function emptyLootRow(): LootRow {
  return {
    Item: '',
    Reference: '0',
    Chance: '100',
    QuestRequired: '0',
    LootMode: '1',
    GroupId: '1',
    MinCount: '1',
    MaxCount: '1',
    Comment: ''
  }
}

function lootTuple(id: number, row: LootRow, hasComment = true): string {
  const base = `(${id}, ${sqlLiteral(row.Item)}, ${sqlLiteral(row.Reference)}, ${sqlLiteral(row.Chance)}, ${sqlLiteral(row.QuestRequired)}, ${sqlLiteral(row.LootMode)}, ${sqlLiteral(row.GroupId)}, ${sqlLiteral(row.MinCount)}, ${sqlLiteral(row.MaxCount)}`
  return hasComment ? `${base}, ${escapeComment(row.Comment)})` : `${base})`
}

function lootKeyWhere(row: LootRow): string {
  if (row.Item && row.Item !== '0') {
    return `\`Item\` = ${sqlLiteral(row.Item)}`
  }
  return `\`Item\` = 0 AND \`Reference\` = ${sqlLiteral(row.Reference)}`
}

function legacyLootTuple(id: number, row: LootRow, hasLootMode: boolean, hasComments = false): string {
  const refId = Math.trunc(Number(row.Reference) || 0)
  const itemVal = refId > 0 ? refId : Math.trunc(Number(row.Item) || 0)
  const rawChance = Math.abs(Number(row.Chance) || 0)
  const chanceOrQuest = Number(row.QuestRequired) > 0 ? -rawChance : rawChance
  const minCountOrRef = refId > 0 ? -Math.abs(refId) : Math.max(1, Math.trunc(Number(row.MinCount) || 1))
  const commentPart = hasComments ? `, ${escapeComment(row.Comment)}` : ''
  if (hasLootMode) {
    return `(${id}, ${itemVal}, ${chanceOrQuest}, ${sqlLiteral(row.LootMode)}, ${sqlLiteral(row.GroupId)}, ${minCountOrRef}, ${sqlLiteral(row.MaxCount)}${commentPart})`
  }
  return `(${id}, ${itemVal}, ${chanceOrQuest}, ${sqlLiteral(row.GroupId)}, ${minCountOrRef}, ${sqlLiteral(row.MaxCount)}${commentPart})`
}

export function lootFullSyncStatements(
  entry: number,
  rows: Array<LootRow>,
  table: LootTable,
  entryColumn = 'Entry',
  hasComment = true,
  engine?: string
): Array<string> {
  const id = Math.trunc(entry)
  if (isLegacyLootEngine(engine)) {
    const statements = [`DELETE FROM \`${table}\` WHERE \`entry\` = ${id};`]
    if (rows.length > 0) {
      const hasLootMode = legacyLootHasLootMode(engine)
      const hasComments = legacyLootHasComments(table, engine)
      const tuples = rows.map((row) => legacyLootTuple(id, row, hasLootMode, hasComments)).join(', ')
      const commentCol = hasComments ? ', `comments`' : ''
      const cols = hasLootMode
        ? `(\`entry\`, \`item\`, \`ChanceOrQuestChance\`, \`lootmode\`, \`groupid\`, \`mincountOrRef\`, \`maxcount\`${commentCol})`
        : `(\`entry\`, \`item\`, \`ChanceOrQuestChance\`, \`groupid\`, \`mincountOrRef\`, \`maxcount\`${commentCol})`
      statements.push(`INSERT INTO \`${table}\` ${cols} VALUES ${tuples};`)
    }
    return statements
  }
  const statements = [`DELETE FROM \`${table}\` WHERE \`${entryColumn}\` = ${id};`]
  if (rows.length > 0) {
    const tuples = rows.map((row) => lootTuple(id, row, hasComment)).join(', ')
    const commentCol = hasComment ? ', `Comment`' : ''
    statements.push(`INSERT INTO \`${table}\` (\`${entryColumn}\`, \`Item\`, \`Reference\`, \`Chance\`, \`QuestRequired\`, \`LootMode\`, \`GroupId\`, \`MinCount\`, \`MaxCount\`${commentCol}) VALUES ${tuples};`)
  }
  return statements
}

export function lootBatchStatements(
  entry: number,
  baseline: Array<LootRow>,
  current: Array<LootRow>,
  table: LootTable,
  entryColumn = 'Entry',
  hasComment = true,
  engine?: string
): Array<string> {
  if (isLegacyLootEngine(engine)) {
    const same = baseline.length === current.length && baseline.every((b, idx) =>
      LOOT_FIELDS.every((k) => (b[k] ?? '') === (current[idx][k] ?? '')))
    return same ? [] : lootFullSyncStatements(entry, current, table, 'entry', false, engine)
  }
  const id = Math.trunc(entry)
  const activeFields = hasComment ? LOOT_FIELDS : LOOT_FIELDS.filter((c) => c !== 'Comment')
  const colList = [entryColumn, ...activeFields].map((col) => `\`${col}\``).join(', ')
  const useIds = baseline.some((r) => r._id) || current.some((r) => r._id)

  const deleted: LootRow[] = []
  const added: LootRow[] = []
  const modified: Array<{ oldRow: LootRow, newRow: LootRow }> = []

  if (useIds) {
    const baseById = new Map<string, LootRow>()
    for (const r of baseline) if (r._id) baseById.set(r._id, r)
    const currById = new Map<string, LootRow>()
    for (const r of current) if (r._id) currById.set(r._id, r)

    for (const r of baseline) {
      if (r._id && !currById.has(r._id)) deleted.push(r)
    }
    for (const r of current) {
      if (!r._id || !baseById.has(r._id)) {
        added.push(r)
      } else {
        const oldRow = baseById.get(r._id)!
        if (LOOT_FIELDS.some((k) => (r[k] ?? '') !== (oldRow[k] ?? ''))) {
          modified.push({ oldRow, newRow: r })
        }
      }
    }
  } else {
    const keyOf = (r: LootRow) => `${r.Item}:${r.Reference}`
    const baseByKey = new Map<string, LootRow>()
    for (const r of baseline) baseByKey.set(keyOf(r), r)
    const currByKey = new Map<string, LootRow>()
    for (const r of current) currByKey.set(keyOf(r), r)

    for (const r of baseline) if (!currByKey.has(keyOf(r))) deleted.push(r)
    for (const r of current) {
      const prev = baseByKey.get(keyOf(r))
      if (!prev) added.push(r)
      else if (LOOT_UPDATABLE.concat(['Comment'] as never).some((k) => (r[k] ?? '') !== (prev[k] ?? ''))) {
        modified.push({ oldRow: prev, newRow: r })
      }
    }
  }

  const statements: string[] = []
  if (deleted.length > 0) {
    const itemRows = deleted.filter((r) => r.Item && r.Item !== '0')
    const refRows = deleted.filter((r) => !r.Item || r.Item === '0')
    if (itemRows.length === 1) {
      statements.push(`DELETE FROM \`${table}\` WHERE \`${entryColumn}\` = ${id} AND \`Item\` = ${sqlLiteral(itemRows[0].Item)};`)
    } else if (itemRows.length > 1) {
      statements.push(`DELETE FROM \`${table}\` WHERE \`${entryColumn}\` = ${id} AND \`Item\` IN (${itemRows.map((r) => sqlLiteral(r.Item)).join(', ')});`)
    }
    for (const refRow of refRows) {
      statements.push(`DELETE FROM \`${table}\` WHERE \`${entryColumn}\` = ${id} AND \`Item\` = 0 AND \`Reference\` = ${sqlLiteral(refRow.Reference)};`)
    }
  }

  for (const { oldRow, newRow } of modified) {
    if (oldRow.Item !== newRow.Item || oldRow.Reference !== newRow.Reference) {
      statements.push(`DELETE FROM \`${table}\` WHERE \`${entryColumn}\` = ${id} AND ${lootKeyWhere(oldRow)};`)
      statements.push(`INSERT INTO \`${table}\` (${colList}) VALUES ${lootTuple(id, newRow, hasComment)};`)
    } else {
      const sets: string[] = []
      for (const col of LOOT_UPDATABLE) {
        if (newRow[col] !== oldRow[col]) sets.push(`\`${col}\` = ${sqlLiteral(newRow[col])}`)
      }
      if (hasComment && newRow.Comment !== oldRow.Comment) {
        sets.push(`\`Comment\` = ${escapeComment(newRow.Comment)}`)
      }
      if (sets.length > 0) {
        statements.push(`UPDATE \`${table}\` SET ${sets.join(', ')} WHERE \`${entryColumn}\` = ${id} AND ${lootKeyWhere(oldRow)};`)
      }
    }
  }

  if (added.length > 0) {
    statements.push(`INSERT INTO \`${table}\` (${colList}) VALUES ${added.map((r) => lootTuple(id, r, hasComment)).join(', ')};`)
  }

  return statements
}

/** 1-based indexes of invalid rows. Item XOR Reference must hold (exactly one non-zero), per the loot spec. */
export function invalidLootRows(rows: Array<LootRow>): Array<number> {
  const invalid: Array<number> = []
  rows.forEach((row, index) => {
    const isInt = (raw: string, min: number): boolean => {
      const value = String(raw).trim()
      if (value === '') return false
      const asNumber = Number(value)
      return Number.isFinite(asNumber) && Number.isInteger(asNumber) && asNumber >= min
    }
    const chance = Number(String(row.Chance).trim())
    const questRequired = Number(String(row.QuestRequired).trim())
    const item = Number(String(row.Item).trim())
    const reference = Number(String(row.Reference).trim())
    const minCount = Number(String(row.MinCount).trim())
    const maxCount = Number(String(row.MaxCount).trim())

    const ok = isInt(row.Item, 0)
      && isInt(row.Reference, 0)
      && Number.isFinite(chance) && chance >= 0
      && isInt(row.QuestRequired, 0) && questRequired <= 1
      && isInt(row.LootMode, 0)
      && isInt(row.GroupId, 0)
      && isInt(row.MinCount, 1)
      && isInt(row.MaxCount, 1)
      && Number.isFinite(minCount) && Number.isFinite(maxCount) && maxCount >= minCount
      // exactly one of Item/Reference must identify the row (loot spec)
      && ((item > 0) !== (reference > 0))
    if (!ok) invalid.push(index + 1)
  })
  return invalid
}
