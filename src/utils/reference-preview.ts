import { executeQuery } from '#/bridge/database'
import type { EngineId } from '#/engines'

/**
 * Reference group preview: reads every row of `reference_loot_template` for an
 * Entry and resolves the item names/icons in one batched query.
 * Cached process-wide (session cache, like item-preview).
 */

export type ReferenceRow = {
  item: number
  chance: string
  minCount: string
  maxCount: string
  groupId: string
  comment: string
}

export type ReferenceItemMini = {
  name: string
  quality: string
  displayId: number
}

export type ReferencePreview = {
  entry: number
  rows: Array<ReferenceRow>
  /** Keyed by item entry as string. */
  items: Record<string, ReferenceItemMini>
}

const cache = new Map<string, ReferencePreview | 'missing'>()
const inflight = new Map<string, Promise<ReferencePreview | 'missing'>>()

function cacheKey(engine: EngineId, entry: number): string {
  return `${engine}:${entry}`
}

/** Test/maintenance helper: clears the process-wide preview cache. */
export function __clearReferencePreviewCache(): void {
  cache.clear()
  inflight.clear()
}

/** Drops a single cache entry so the next fetch hits the database again. */
export function __invalidateReferencePreview(engine: EngineId, entry: number): void {
  cache.delete(cacheKey(engine, entry))
}

const cell = (value: unknown): string => (value === null || value === undefined ? '' : String(value))

export async function fetchReferencePreview(
  engine: EngineId,
  entry: number
): Promise<ReferencePreview | 'missing'> {
  const key = cacheKey(engine, entry)
  const cached = cache.get(key)
  if (cached !== undefined) return cached

  const pending = inflight.get(key)
  if (pending) return pending

  const request = (async (): Promise<ReferencePreview | 'missing'> => {
    const legacyLoot = engine === 'skyfire-548' || engine.startsWith('cmangos-')
    const rowsResult = await executeQuery({
      query: legacyLoot
        ? 'SELECT `item` AS `Item`, ABS(`ChanceOrQuestChance`) AS `Chance`, CASE WHEN `mincountOrRef` < 0 THEN 1 ELSE `mincountOrRef` END AS `MinCount`, `maxcount` AS `MaxCount`, `groupid` AS `GroupId`, \'\' AS `Comment` FROM `reference_loot_template` WHERE `entry` = ? ORDER BY `groupid`, `item`'
        : 'SELECT `Item`, `Chance`, `MinCount`, `MaxCount`, `GroupId`, `Comment` FROM `reference_loot_template` WHERE `Entry` = ? ORDER BY `GroupId`, `Item`',
      values: [entry],
      limit: 500
    })
    const rows: Array<ReferenceRow> = rowsResult.rows.map((row) => ({
      item: Number(cell(row[0])) || 0,
      chance: cell(row[1]),
      minCount: cell(row[2]),
      maxCount: cell(row[3]),
      groupId: cell(row[4]),
      comment: cell(row[5])
    }))
    if (rows.length === 0) {
      cache.set(key, 'missing')
      return 'missing'
    }

    const itemIds = [...new Set(rows.map((row) => row.item).filter((id) => id > 0))]
    const items: Record<string, ReferenceItemMini> = {}
    if (itemIds.length > 0) {
      const placeholders = itemIds.map(() => '?').join(', ')
      const itemsResult = await executeQuery({
        query: `SELECT \`entry\`, \`name\`, \`Quality\`, \`displayid\` FROM \`item_template\` WHERE \`entry\` IN (${placeholders})`,
        values: itemIds,
        limit: itemIds.length + 1
      })
      for (const row of itemsResult.rows) {
        const id = Number(cell(row[0])) || 0
        if (id <= 0) continue
        const displayId = Number(cell(row[3]))
        items[String(id)] = {
          name: cell(row[1]),
          quality: cell(row[2]),
          displayId: Number.isFinite(displayId) ? displayId : 0
        }
      }
    }

    const preview: ReferencePreview = { entry, rows, items }
    cache.set(key, preview)
    return preview
  })()

  inflight.set(key, request)
  try {
    return await request
  } finally {
    inflight.delete(key)
  }
}
