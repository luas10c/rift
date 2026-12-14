/**
 * SQL + mapping for the creature-template Loot tabs, backed by
 * `creature_loot_template`, `pickpocketing_loot_template`, and `skinning_loot_template`.
 */

import {
  emptyLootRow as emptyItemLootRow,
  invalidLootRows as invalidItemLootRows,
  lootFullSyncStatements,
  lootSelectSql,
  mapLootRow as mapItemLootRow,
  type LootRow,
  type LootTable
} from '#/utils/item-loot-sql'

export type CreatureLootRow = LootRow

export type CreatureLootTable =
  | 'creature_loot_template'
  | 'pickpocketing_loot_template'
  | 'skinning_loot_template'

export function creatureLootSelectSql(
  table: CreatureLootTable = 'creature_loot_template',
  engine?: string
): string {
  return lootSelectSql(table as unknown as LootTable, 'entry', true, engine)
}

export const LOOT_SELECT_SQL = 'SELECT `Item`, `Reference`, `Chance`, `QuestRequired`, `LootMode`, `GroupId`, `MinCount`, `MaxCount`, `Comment` FROM `creature_loot_template` WHERE `entry` = ? ORDER BY `GroupId` ASC, `Item` ASC'
/** Maps a raw query row (MySQL returns numeric cells as JSON numbers) into string form rows. */
export function mapLootRow(row: Array<unknown>): CreatureLootRow {
  return mapItemLootRow(row)
}

export function creatureLootFullSyncStatements(
  entry: number,
  rows: Array<CreatureLootRow>,
  table: CreatureLootTable = 'creature_loot_template',
  engine?: string
): Array<string> {
  return lootFullSyncStatements(entry, rows, table as unknown as LootTable, 'entry', true, engine)
}

/** Returns 1-based row indexes whose fields are not valid for `creature_loot_template`. */
export function invalidLootRows(rows: Array<CreatureLootRow>): Array<number> {
  return invalidItemLootRows(rows)
}

/** Default values for a freshly added row. */
export function emptyLootRow(): CreatureLootRow {
  return emptyItemLootRow()
}
