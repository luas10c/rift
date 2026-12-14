import type { DraftEntityType } from '#/bridge/drafts'
import { executeQuery } from '#/bridge/database'
import { DEFAULT_ENGINE, normalizeEngine, type EngineId } from '#/engines'
import { getEngineSpec } from '#/engines/registry'
import { subscribeDatabaseMutations } from '#/state/database-mutations'
import type { ComponentType, SVGProps } from 'react'

import { ReactComponent as CreaturesIcon } from '#/assets/creatures.svg'
import { ReactComponent as DatabaseIcon } from '#/assets/database.svg'
import { ReactComponent as GameObjectsIcon } from '#/assets/gameobjects.svg'
import { ReactComponent as ItemsIcon } from '#/assets/items.svg'
import { ReactComponent as ListIcon } from '#/assets/list.svg'
import { ReactComponent as PlayIcon } from '#/assets/play.svg'
import { ReactComponent as QuestsIcon } from '#/assets/scroll.svg'
import { ReactComponent as TimelineIcon } from '#/assets/timeline.svg'

/** Entity types selectable in the Explorer global search. */
export type ExplorerEntityType
  = DraftEntityType | 'spell' | 'loot' | 'gossip' | 'smartai'

/** Types that have a dedicated editor screen in this app. */
export type ExplorerEditorType = DraftEntityType

export type ExplorerEntityTypeMeta = {
  id: ExplorerEntityType
  /** i18n key under `explorer.types`. */
  labelKey: string
  icon: ComponentType<SVGProps<SVGSVGElement> & { className?: string }>
  /** Route of the dedicated editor; `null` when this app has no editor for the type. */
  editorRoute: string | null
  /** SQL table searched by the global search; `null` when not searchable in this app. */
  table: string | null
  /** Primary key column of `table`. */
  idColumn: string
  /** Column holding the display name; `null` when the table has no name column. */
  nameColumn: string | null
  /** Form key holding the primary id inside the corresponding editor. */
  formIdKey: string
  /** Whether "Criar novo" is supported for this type. */
  canCreateNew: boolean
}

export const EXPLORER_ENTITY_TYPES: readonly ExplorerEntityTypeMeta[] = [
  {
    id: 'item',
    labelKey: 'explorer.types.item',
    icon: ItemsIcon,
    editorRoute: '/items',
    table: 'item_template',
    idColumn: 'entry',
    nameColumn: 'name',
    formIdKey: 'entry',
    canCreateNew: true
  },
  {
    id: 'creature',
    labelKey: 'explorer.types.creature',
    icon: CreaturesIcon,
    editorRoute: '/creatures',
    table: 'creature_template',
    idColumn: 'entry',
    nameColumn: 'name',
    formIdKey: 'entry',
    canCreateNew: true
  },
  {
    id: 'quest',
    labelKey: 'explorer.types.quest',
    icon: QuestsIcon,
    editorRoute: '/quests',
    table: 'quest_template',
    // resolved per engine at query time (`ID` vs `Id`)
    idColumn: 'ID',
    nameColumn: 'LogTitle',
    formIdKey: 'id',
    canCreateNew: true
  },
  {
    id: 'gameobject',
    labelKey: 'explorer.types.gameobject',
    icon: GameObjectsIcon,
    editorRoute: '/gameobjects',
    table: 'gameobject_template',
    idColumn: 'entry',
    nameColumn: 'name',
    formIdKey: 'entry',
    canCreateNew: true
  },
  {
    id: 'spell',
    labelKey: 'explorer.types.spell',
    icon: PlayIcon,
    editorRoute: null,
    table: null,
    idColumn: 'Id',
    nameColumn: null,
    formIdKey: 'id',
    canCreateNew: false
  },
  {
    id: 'loot',
    labelKey: 'explorer.types.loot',
    icon: DatabaseIcon,
    editorRoute: null,
    table: null,
    idColumn: 'Entry',
    nameColumn: null,
    formIdKey: 'entry',
    canCreateNew: false
  },
  {
    id: 'gossip',
    labelKey: 'explorer.types.gossip',
    icon: ListIcon,
    editorRoute: null,
    table: null,
    idColumn: 'MenuID',
    nameColumn: null,
    formIdKey: 'id',
    canCreateNew: false
  },
  {
    id: 'smartai',
    labelKey: 'explorer.types.smartai',
    icon: TimelineIcon,
    editorRoute: null,
    table: null,
    idColumn: 'entryorguid',
    nameColumn: null,
    formIdKey: 'entryorguid',
    canCreateNew: false
  }
]

export const EXPLORER_EDITOR_TYPES = EXPLORER_ENTITY_TYPES.filter(
  (
    type
  ): type is ExplorerEntityTypeMeta & {
    id: ExplorerEditorType
    editorRoute: string
  } => type.editorRoute !== null && type.canCreateNew
)

export function getExplorerEntityType(
  id: string
): ExplorerEntityTypeMeta | undefined {
  return EXPLORER_ENTITY_TYPES.find((type) => type.id === id)
}

/** Route for the dedicated editor of a type, or `null`. */
export function editorRouteForType(type: string): string | null {
  return getExplorerEntityType(type)?.editorRoute ?? null
}

/** Form key holding the primary id for editor-supported types. */
export function formIdKeyForType(type: ExplorerEditorType): string {
  return getExplorerEntityType(type)?.formIdKey ?? 'entry'
}

function quoteIdent(name: string): string {
  return `\`${name.replace(/`/g, '``')}\``
}

/** Resolve table + id column, applying per-engine quest overrides. */
export function explorerSqlTarget(
  engine: EngineId | string,
  type: ExplorerEntityType
): { table: string, idColumn: string, nameColumn: string | null } | null {
  const meta = getExplorerEntityType(type)
  if (!meta || !meta.table) return null

  const resolvedEngine = normalizeEngine(engine ?? DEFAULT_ENGINE)
  let idColumn = meta.idColumn
  let nameColumn = meta.nameColumn
  let table = meta.table

  if (type === 'quest') {
    const listing
      = getEngineSpec(resolvedEngine)?.tables.quest_template.listing
    if (listing) {
      idColumn = listing.id
      nameColumn = listing.logTitle
      table = 'quest_template'
    }
  } else if (type === 'gameobject') {
    const listing
      = getEngineSpec(resolvedEngine)?.tables.gameobject_template.listing
    if (listing) {
      idColumn = listing.entry
      nameColumn = listing.name
      table = 'gameobject_template'
    }
  }

  return { table, idColumn, nameColumn }
}

export function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, (m) => `\\${m}`)
}

export interface ExplorerSearchResult {
  type: ExplorerEntityType
  id: number
  name: string
  /** Secondary line (subname / type label / null). */
  detail: string | null
  /** Item display id for icon rendering (items only). */
  displayId: number | null
  /** Item quality (0-7) for rarity coloring (items only). */
  quality?: string | null
}

function toNumber(value: string | null | undefined): number {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : 0
}

type ExplorerSearchTarget = {
  table: string
  idColumn: string
  nameColumn: string | null
}

/** Shared `WHERE` (partial id/name `LIKE`) for the Explorer search + count queries. */
function buildExplorerSearchWhere(
  target: ExplorerSearchTarget,
  trimmed: string
): { whereClause: string, values: Array<string | number> } {
  if (trimmed === '') return { whereClause: '', values: [] }

  const id = quoteIdent(target.idColumn)
  const like = `%${escapeLike(trimmed)}%`
  const conditions = [`CAST(${id} AS CHAR) LIKE ? ESCAPE '\\\\'`]
  const values: Array<string | number> = [like]
  if (target.nameColumn) {
    conditions.push(
      `CAST(${quoteIdent(target.nameColumn)} AS CHAR) LIKE ? ESCAPE '\\\\'`
    )
    values.push(like)
  }
  // numeric IDs should match exactly first; keep LIKE for partial ids too
  return { whereClause: ` WHERE (${conditions.join(' OR ')})`, values }
}

/** Build SQL for the global "search by ID or name" against one type. */
export function buildExplorerSearchQuery(
  engine: EngineId | string,
  type: ExplorerEntityType,
  query: string,
  limit = 50,
  offset = 0
): { sql: string, values: Array<string | number> } | null {
  const target = explorerSqlTarget(engine, type)
  if (!target) return null

  const trimmed = query.trim()
  const id = quoteIdent(target.idColumn)
  const safeLimit = Math.max(1, Math.min(Math.trunc(limit) || 50, 200))
  const safeOffset = Math.max(0, Math.trunc(offset) || 0)

  const selectColumns: string[] = [`CAST(${id} AS CHAR) AS \`id\``]
  if (target.nameColumn) {
    selectColumns.push(`${quoteIdent(target.nameColumn)} AS \`name\``)
  } else {
    selectColumns.push(`CAST(${id} AS CHAR) AS \`name\``)
  }

  if (type === 'item') {
    selectColumns.push('`displayid` AS `displayid`', '`Quality` AS `quality`')
  }
  if (type === 'creature') {
    selectColumns.push('`subname` AS `subname`')
  }
  if (type === 'gameobject') {
    selectColumns.push('`type` AS `type`')
  }

  const { whereClause, values } = buildExplorerSearchWhere(target, trimmed)

  // Exact id matches first, then id ascending (stable order for OFFSET paging).
  const orderParts: string[] = []
  if (trimmed !== '') {
    orderParts.push(`(CAST(${id} AS CHAR) = ?) DESC`)
    values.push(trimmed)
  }
  orderParts.push(`${id} ASC`)

  return {
    sql: `SELECT ${selectColumns.join(', ')} FROM ${quoteIdent(target.table)}${whereClause} ORDER BY ${orderParts.join(', ')} LIMIT ${safeLimit} OFFSET ${safeOffset}`,
    values
  }
}

/** `COUNT(*)` counterpart of `buildExplorerSearchQuery`, for server-side pagination totals. */
export function buildExplorerSearchCountQuery(
  engine: EngineId | string,
  type: ExplorerEntityType,
  query: string
): { sql: string, values: Array<string | number> } | null {
  const target = explorerSqlTarget(engine, type)
  if (!target) return null

  const { whereClause, values } = buildExplorerSearchWhere(target, query.trim())
  return {
    sql: `SELECT COUNT(*) AS \`total\` FROM ${quoteIdent(target.table)}${whereClause}`,
    values
  }
}

export function mapExplorerSearchRows(
  type: ExplorerEntityType,
  columns: Array<string>,
  rows: Array<Array<string | null>>
): ExplorerSearchResult[] {
  const results: ExplorerSearchResult[] = []
  for (const row of rows) {
    const record: Record<string, string> = {}
    for (let index = 0; index < columns.length; index += 1) {
      const cell = row[index]
      record[columns[index].toLowerCase()]
        = cell === null || cell === undefined ? '' : String(cell)
    }
    const id = toNumber(record.id ?? '')
    const name = record.name ?? ''
    let detail: string | null = null
    if (type === 'creature' && (record.subname ?? '').trim() !== '')
      detail = record.subname.trim()
    if (type === 'gameobject' && (record.type ?? '').trim() !== '')
      detail = `type ${record.type.trim()}`
    results.push({
      type,
      id,
      name,
      detail,
      displayId:
        type === 'item' ? toNumber(record.displayid ?? '') || null : null,
      quality:
        type === 'item' && (record.quality ?? '').trim() !== ''
          ? record.quality.trim()
          : null
    })
  }
  return results
}

/** SELECT COALESCE(MAX(id), 0) + 1 — the suggested next free id for a new entity. */
export function buildNextFreeIdQuery(
  engine: EngineId | string,
  type: ExplorerEntityType
): { sql: string } | null {
  const target = explorerSqlTarget(engine, type)
  if (!target) return null
  const id = quoteIdent(target.idColumn)
  return {
    sql: `SELECT COALESCE(MAX(${id}), 0) + 1 AS \`nextId\` FROM ${quoteIdent(target.table)}`
  }
}

export async function fetchNextFreeId(
  engine: EngineId | string,
  type: ExplorerEntityType
): Promise<number | null> {
  const query = buildNextFreeIdQuery(engine, type)
  if (!query) return null
  const result = await executeQuery({
    query: query.sql,
    limit: 1,
    source: 'explorer'
  })
  const raw = result.rows[0]?.[0]
  const parsed = Number(raw)
  if (!Number.isFinite(parsed) || parsed < 0) return null
  return Math.max(1, Math.trunc(parsed))
}

const entityTitleCache = new Map<string, string | null>()
const inflightEntityTitles = new Map<string, Promise<string | null>>()

export function __clearEntityTitleCache(): void {
  entityTitleCache.clear()
  inflightEntityTitles.clear()
}

subscribeDatabaseMutations(() => {
  __clearEntityTitleCache()
})

/** Fetches the current display name for a single entity record (cached per mutation revision). */
export async function fetchEntityTitle(
  engine: EngineId | string,
  type: ExplorerEntityType,
  entityId: string | number
): Promise<string | null> {
  const idNum = Number(entityId)
  if (!Number.isFinite(idNum) || idNum <= 0) return null
  const target = explorerSqlTarget(engine, type)
  if (!target || !target.nameColumn) return null

  const normalizedEngine = normalizeEngine(engine ?? DEFAULT_ENGINE)
  const key = `${normalizedEngine}:${type}:${idNum}`
  if (entityTitleCache.has(key)) return entityTitleCache.get(key) ?? null
  const pending = inflightEntityTitles.get(key)
  if (pending) return pending

  const sql = `SELECT ${quoteIdent(target.nameColumn)} AS \`name\` FROM ${quoteIdent(target.table)} WHERE ${quoteIdent(target.idColumn)} = ? LIMIT 1`
  const req = (async (): Promise<string | null> => {
    try {
      const result = await executeQuery({
        query: sql,
        values: [idNum],
        limit: 1,
        source: 'explorer'
      })
      const raw = result.rows[0]?.[0]
      const name = typeof raw === 'string' && raw.trim() !== '' ? raw : null
      entityTitleCache.set(key, name)
      return name
    } catch {
      return null
    } finally {
      inflightEntityTitles.delete(key)
    }
  })()

  inflightEntityTitles.set(key, req)
  return req
}
