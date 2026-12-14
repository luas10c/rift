/**
 * Read-only "Looted From" view: every loot table that drops the given item.
 * Union across all *_loot_template tables WHERE Item = ?
 */

import { getEngineSpec } from '#/engines/registry'

export const LOOTED_FROM_TABLES = [
  'creature_loot_template',
  'gameobject_loot_template',
  'item_loot_template',
  'fishing_loot_template',
  'pickpocketing_loot_template',
  'skinning_loot_template',
  'disenchant_loot_template',
  'prospecting_loot_template',
  'milling_loot_template'
] as const

export const LOOTED_FROM_PARAM_COUNT = LOOTED_FROM_TABLES.length

/** Loot tables that exist on the given engine (CMaNGOS Classic has no prospecting/milling; TBC has no milling). */
export function lootedFromTables(engine?: string): ReadonlyArray<string> {
  if (engine === 'cmangos-classic') {
    return LOOTED_FROM_TABLES.filter((t) => t !== 'prospecting_loot_template' && t !== 'milling_loot_template')
  }
  if (engine === 'cmangos-tbc') {
    return LOOTED_FROM_TABLES.filter((t) => t !== 'milling_loot_template')
  }
  return LOOTED_FROM_TABLES
}

export function lootedFromParamCount(engine?: string): number {
  return lootedFromTables(engine).length
}

export function lootedFromUnionSql(engine?: string): string {
  const tables = lootedFromTables(engine)
  if (engine === 'skyfire-548' || engine?.startsWith('cmangos-')) {
    const lootModeExpr = engine === 'skyfire-548' ? '`lootmode`' : '1 AS `LootMode`'
    return tables
      .map(
        (table) =>
          `SELECT \`entry\` AS \`Entry\`, \`item\` AS \`Item\`, CASE WHEN \`mincountOrRef\` < 0 THEN -\`mincountOrRef\` ELSE 0 END AS \`Reference\`, ABS(\`ChanceOrQuestChance\`) AS \`Chance\`, CASE WHEN \`ChanceOrQuestChance\` < 0 THEN 1 ELSE 0 END AS \`QuestRequired\`, ${lootModeExpr}, \`groupid\` AS \`GroupId\`, CASE WHEN \`mincountOrRef\` < 0 THEN 1 ELSE \`mincountOrRef\` END AS \`MinCount\`, \`maxcount\` AS \`MaxCount\`, '' AS \`Comment\`, '${table}' AS \`table\` FROM \`${table}\` WHERE \`item\` = ?`
      )
      .join(' UNION ') + '\nORDER BY `table` ASC, `Entry` ASC, `GroupId` ASC, `Item` ASC'
  }
  const hasComment = engine ? (getEngineSpec(engine)?.features?.lootHasComment ?? true) : true
  const commentExpr = hasComment ? '`Comment`' : '\'\' AS `Comment`'
  return tables
    .map(
      (table) =>
        `SELECT \`Entry\`, \`Item\`, \`Reference\`, \`Chance\`, \`QuestRequired\`, \`LootMode\`, \`GroupId\`, \`MinCount\`, \`MaxCount\`, ${commentExpr}, '${table}' AS \`table\` FROM \`${table}\` WHERE \`Item\` = ?`
    )
    .join(' UNION ') + '\nORDER BY `table` ASC, `Entry` ASC, `GroupId` ASC, `Item` ASC'
}

export const LOOTED_FROM_UNION_SQL = lootedFromUnionSql()

export type LootedFromRow = {
  entry: string
  item: string
  reference: string
  chance: string
  questRequired: string
  lootMode: string
  groupId: string
  minCount: string
  maxCount: string
  comment: string
  table: string
}

export function mapLootedFromRow(row: Array<unknown>): LootedFromRow {
  const cell = (value: unknown): string => (value === null || value === undefined ? '' : String(value))
  return {
    entry: cell(row[0]),
    item: cell(row[1]),
    reference: cell(row[2]),
    chance: cell(row[3]),
    questRequired: cell(row[4]),
    lootMode: cell(row[5]),
    groupId: cell(row[6]),
    minCount: cell(row[7]),
    maxCount: cell(row[8]),
    comment: cell(row[9]),
    table: cell(row[10])
  }
}
