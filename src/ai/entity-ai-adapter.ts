import { z } from 'zod'

import { executeQuery } from '#/bridge/database'
import {
  buildCreatureSearchQuery,
  buildGameObjectSearchQuery,
  buildItemSearchQuery,
  buildQuestSearchQuery,
  getEngineSpec,
  isTemplateFieldVisible,
  resolveEngineDefinitions,
  type CreatureSearchFilters,
  type EngineId,
  type GameObjectSearchFilters,
  type ItemSearchFilters,
  type QuestSearchFilters,
  type TemplateTableKey
} from '#/engines'
import { conditionsScopeSelectSql, conditionsSearchScopesQuery, resolveConditionsSchema } from '#/utils/conditions-sql'
import {
  gossipMenuOptionsSelectSql,
  gossipMenuSelectSql,
  gossipSearchMenusQuery,
  npcTextSearchQuery,
  npcTextSelectSql,
  resolveGossipSchema
} from '#/utils/gossip-sql'
import {
  getSmartAiColumnLayout,
  normalizeSmartAiSourceType,
  SMART_AI_SOURCE_META,
  smartAiSearchScriptsQuery,
  smartAiSelectSql
} from '#/utils/smartai-sql'
import { resolveWaypointSchema, waypointSearchPathsQuery, waypointSelectSql } from '#/utils/waypoint-sql'

export type AiEntityType =
  | 'item'
  | 'creature'
  | 'gameobject'
  | 'quest'
  | 'smartai'
  | 'gossip'
  | 'waypoints'
  | 'conditions'

export function isSqlRelationalEntity(entityType: AiEntityType): boolean {
  return (
    entityType === 'smartai'
    || entityType === 'gossip'
    || entityType === 'waypoints'
    || entityType === 'conditions'
  )
}

export type AiSearchFilters = {
  entry?: number
  name?: string
  description?: string
  scriptName?: string
  quality?: number
  class?: number
  subclass?: number
  inventoryType?: number
  displayId?: number
  minItemLevel?: number
  maxItemLevel?: number
  minRequiredLevel?: number
  maxRequiredLevel?: number
  minLevel?: number
  maxLevel?: number
  rank?: number
  type?: number
}

export type AiEntityAction =
  | { type: 'load', id: number }
  | { type: 'search', query?: string, filters?: AiSearchFilters }

export type AiSearchHit = {
  id: number
  title: string
  subtitle?: string
  quality?: string
  displayId?: number | null
  itemLevel?: number | null
  requiredLevel?: number | null
  payload?: Record<string, number>
}

export type AiChatMessage = {
  id: string
  role: 'user' | 'assistant'
  content: string
  patch?: Record<string, string>
  diff?: EntityFieldDiff[]
  sql?: string[]
  sqlExecuted?: boolean
  warnings?: string[]
  searchHits?: AiSearchHit[]
  loadedId?: number
  applied?: boolean
  model?: string | null
  durationMs?: number
  error?: boolean
}

export type EntityFieldDiff = {
  key: string
  before: string
  after: string
}

export type ParsedEntityAiReply = {
  reply: string
  action?: AiEntityAction
  patch: Record<string, string>
  diff: EntityFieldDiff[]
  sql: string[]
  warnings: string[]
}

const TEMPLATE_TABLE_MAP: Record<
  'item' | 'creature' | 'gameobject' | 'quest',
  { table: TemplateTableKey, primaryKey: string }
> = {
  item: { table: 'item_template', primaryKey: 'entry' },
  creature: { table: 'creature_template', primaryKey: 'entry' },
  gameobject: { table: 'gameobject_template', primaryKey: 'entry' },
  quest: { table: 'quest_template', primaryKey: 'id' }
}

const PatchValueSchema = z.union([z.string(), z.number(), z.boolean()])

const EntityAiSearchFiltersSchema = z.object({
  entry: z.coerce.number().int().positive().optional(),
  name: z.string().optional(),
  description: z.string().optional(),
  scriptName: z.string().optional(),
  quality: z.coerce.number().int().min(0).max(7).optional(),
  class: z.coerce.number().int().min(0).optional(),
  subclass: z.coerce.number().int().min(0).optional(),
  inventoryType: z.coerce.number().int().min(0).optional(),
  displayId: z.coerce.number().int().positive().optional(),
  minItemLevel: z.coerce.number().int().min(0).optional(),
  maxItemLevel: z.coerce.number().int().min(0).optional(),
  minRequiredLevel: z.coerce.number().int().min(0).optional(),
  maxRequiredLevel: z.coerce.number().int().min(0).optional(),
  minLevel: z.coerce.number().int().min(0).optional(),
  maxLevel: z.coerce.number().int().min(0).optional(),
  rank: z.coerce.number().int().min(0).optional(),
  type: z.coerce.number().int().min(0).optional()
})

const EntityAiActionSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('load'),
    id: z.coerce.number().int().positive()
  }),
  z.object({
    type: z.literal('search'),
    query: z.string().optional(),
    filters: EntityAiSearchFiltersSchema.optional()
  })
])

const EntityAiResponseSchema = z.object({
  reply: z.string().optional(),
  summary: z.string().optional(),
  action: EntityAiActionSchema.optional().nullable(),
  patch: z.record(z.string(), PatchValueSchema).optional().default({}),
  sql: z.array(z.string()).optional().default([]),
  warnings: z.array(z.string()).optional().default([])
})

export function extractJsonFromAiText(raw: string): unknown | null {
  const trimmed = raw.trim()
  if (!trimmed) return null

  try {
    return JSON.parse(trimmed)
  } catch {
    /* continue */
  }

  const fenceMatch = /```(?:json)?\s*([\s\S]*?)```/i.exec(trimmed)
  if (fenceMatch?.[1]) {
    try {
      return JSON.parse(fenceMatch[1].trim())
    } catch {
      /* continue */
    }
  }

  const firstBrace = trimmed.indexOf('{')
  const lastBrace = trimmed.lastIndexOf('}')
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    try {
      return JSON.parse(trimmed.slice(firstBrace, lastBrace + 1))
    } catch {
      return null
    }
  }

  return null
}

export function compactEntityContext(
  entityType: AiEntityType,
  form: Record<string, string>
): Record<string, string> {
  if (isSqlRelationalEntity(entityType)) return form
  const pk = TEMPLATE_TABLE_MAP[entityType as 'item' | 'creature' | 'gameobject' | 'quest'].primaryKey
  const compact: Record<string, string> = {}
  for (const [rawKey, value] of Object.entries(form)) {
    const key = rawKey.toLowerCase()
    const str = String(value ?? '')
    if (key === pk || key === 'name' || key === 'logtitle' || (str !== '' && str !== '0' && str !== '-1')) {
      compact[key] = str
    }
  }
  return compact
}

function describeActiveEngine(engine: EngineId): string {
  const spec = getEngineSpec(engine)
  if (!spec) return engine
  const parts = [spec.label, `id: ${engine}`]
  if (spec.build) parts.push(`build: ${spec.build}`)
  return parts.join(' · ')
}

function rowToColumnMap(columns: string[], row: Array<string | null>): Record<string, string | null> {
  const map: Record<string, string | null> = {}
  columns.forEach((col, index) => {
    map[col.toLowerCase()] = row[index] ?? null
  })
  return map
}

export async function searchEntityRecordsForAi(
  entityType: AiEntityType,
  engine: EngineId,
  params: { query?: string, filters?: AiSearchFilters },
  limit = 12
): Promise<AiSearchHit[]> {
  const query = params.query?.trim() ?? ''
  const filters = params.filters ?? {}
  const numericQuery = query && /^\d+$/.test(query) ? query : undefined

  if (entityType === 'item') {
    const itemFilters: ItemSearchFilters = {
      entry: filters.entry !== undefined ? String(filters.entry) : numericQuery,
      name: filters.name?.trim() || (!numericQuery && query ? query : undefined),
      description: filters.description?.trim() || undefined,
      script: filters.scriptName?.trim() || undefined,
      quality: filters.quality !== undefined ? String(filters.quality) : undefined,
      classId: filters.class !== undefined ? String(filters.class) : undefined,
      subclass: filters.subclass !== undefined ? String(filters.subclass) : undefined,
      inventoryType: filters.inventoryType !== undefined ? String(filters.inventoryType) : undefined,
      displayid: filters.displayId !== undefined ? String(filters.displayId) : undefined,
      itemLevelMin: filters.minItemLevel,
      itemLevelMax: filters.maxItemLevel,
      requiredLevelMin: filters.minRequiredLevel,
      requiredLevelMax: filters.maxRequiredLevel,
      orderBy: 'itemlevel',
      direction: 'desc',
      limit
    }
    const built = buildItemSearchQuery(engine, itemFilters)
    const res = await executeQuery({ query: built.sql, values: built.values, limit, internal: true })
    return (res.rows ?? [])
      .map((row) => {
        const cols = rowToColumnMap(res.columns, row)
        return {
          id: Number(cols.entry ?? 0),
          title: String(cols.name ?? ''),
          quality: cols.quality !== null && cols.quality !== undefined ? String(cols.quality) : undefined,
          displayId: cols.displayid !== null && cols.displayid !== undefined ? Number(cols.displayid) : null,
          itemLevel: cols.itemlevel !== null && cols.itemlevel !== undefined ? Number(cols.itemlevel) : null,
          requiredLevel: cols.requiredlevel !== null && cols.requiredlevel !== undefined ? Number(cols.requiredlevel) : null
        }
      })
      .filter((hit) => Number.isFinite(hit.id) && hit.id > 0)
  }

  if (entityType === 'creature') {
    const creatureFilters: CreatureSearchFilters = {
      entry: filters.entry !== undefined ? String(filters.entry) : numericQuery,
      name: filters.name?.trim() || (!numericQuery && query ? query : undefined),
      script: filters.scriptName?.trim() || undefined,
      minLevel: filters.minLevel,
      maxLevel: filters.maxLevel,
      rank: filters.rank !== undefined ? String(filters.rank) : undefined,
      type: filters.type !== undefined ? String(filters.type) : undefined,
      limit
    }
    const built = buildCreatureSearchQuery(engine, creatureFilters)
    const res = await executeQuery({ query: built.sql, values: built.values, limit, internal: true })
    return (res.rows ?? [])
      .map((row) => {
        const cols = rowToColumnMap(res.columns, row)
        const minLvl = cols.minlevel ?? ''
        const maxLvl = cols.maxlevel ?? ''
        const lvlLabel = minLvl || maxLvl ? `Lvl ${minLvl === maxLvl ? minLvl : `${minLvl}-${maxLvl}`}` : undefined
        return {
          id: Number(cols.entry ?? 0),
          title: String(cols.name ?? ''),
          subtitle: [cols.subname ? `<${cols.subname}>` : null, lvlLabel].filter(Boolean).join(' · ') || undefined
        }
      })
      .filter((hit) => Number.isFinite(hit.id) && hit.id > 0)
  }

  if (entityType === 'gameobject') {
    const goFilters: GameObjectSearchFilters = {
      entry: filters.entry !== undefined ? String(filters.entry) : numericQuery,
      name: filters.name?.trim() || (!numericQuery && query ? query : undefined),
      script: filters.scriptName?.trim() || undefined,
      type: filters.type !== undefined ? String(filters.type) : undefined,
      displayId: filters.displayId !== undefined ? String(filters.displayId) : undefined,
      limit
    }
    const built = buildGameObjectSearchQuery(engine, goFilters)
    const res = await executeQuery({ query: built.sql, values: built.values, limit, internal: true })
    return (res.rows ?? [])
      .map((row) => {
        const cols = rowToColumnMap(res.columns, row)
        return {
          id: Number(cols.entry ?? 0),
          title: String(cols.name ?? ''),
          subtitle: cols.type !== null && cols.type !== undefined ? `Type ${cols.type}` : undefined
        }
      })
      .filter((hit) => Number.isFinite(hit.id) && hit.id > 0)
  }

  if (entityType === 'quest') {
    const questFilters: QuestSearchFilters = {
      entry: filters.entry !== undefined ? String(filters.entry) : numericQuery,
      title: filters.name?.trim() || (!numericQuery && query ? query : undefined),
      questLevelMin: filters.minLevel,
      questLevelMax: filters.maxLevel,
      type: filters.type !== undefined ? String(filters.type) : undefined,
      limit
    }
    const built = buildQuestSearchQuery(engine, questFilters)
    const res = await executeQuery({ query: built.sql, values: built.values, limit, internal: true })
    return (res.rows ?? [])
      .map((row) => {
        const cols = rowToColumnMap(res.columns, row)
        const id = Number(cols.id ?? cols.entry ?? 0)
        const title = String(cols.logtitle ?? cols.title ?? '')
        const qLvl = cols.questlevel ?? ''
        return {
          id,
          title,
          subtitle: qLvl ? `Lvl ${qLvl}` : undefined
        }
      })
      .filter((hit) => Number.isFinite(hit.id) && hit.id > 0)
  }

  if (entityType === 'smartai') {
    const searchQ = query || filters.name || (filters.entry ? String(filters.entry) : '')
    const sourceFilter = filters.type !== undefined
      ? normalizeSmartAiSourceType(filters.type)
      : 'all'
    const { query: sql, values: qVals } = smartAiSearchScriptsQuery({
      sourceType: sourceFilter,
      query: searchQ,
      limit
    })
    const res = await executeQuery({ query: sql, values: qVals, limit, internal: true })
    return (res.rows ?? []).map((row) => {
      const entry = Number(row[0] ?? 0)
      const sourceType = normalizeSmartAiSourceType(row[1])
      const count = Number(row[2] ?? 0)
      const comment = String(row[3] ?? '').trim()
      const meta = SMART_AI_SOURCE_META[sourceType]
      return {
        id: entry,
        title: comment || `${meta.shortLabel} #${entry}`,
        subtitle: `${meta.shortLabel} (${sourceType}) · ${count} rows`,
        payload: { sourceType, entry }
      }
    }).filter((hit) => Number.isFinite(hit.id) && hit.id !== 0)
  }

  if (entityType === 'gossip') {
    const searchQ = query || filters.name || (filters.entry ? String(filters.entry) : '')
    const { sql, values: qVals } = gossipSearchMenusQuery({ query: searchQ, limit }, engine)
    const res = await executeQuery({ query: sql, values: qVals, limit, internal: true })
    const hits: AiSearchHit[] = (res.rows ?? [])
      .map((row) => ({
        id: Number(row[0] ?? 0),
        title: String(row[2] ?? '').trim() || `Gossip Menu #${row[0]}`,
        subtitle: `Text #${row[1] ?? 0} · ${row[3] ?? 0} options`
      }))
      .filter((hit) => Number.isFinite(hit.id) && hit.id > 0)
    if (hits.length > 0) return hits

    const npcQ = npcTextSearchQuery({ query: searchQ, limit }, engine)
    const npcRes = await executeQuery({ query: npcQ.sql, values: npcQ.values, limit, internal: true })
    return (npcRes.rows ?? [])
      .map((row) => ({
        id: Number(row[0] ?? 0),
        title: String(row[1] ?? '').trim() || `NPC Text #${row[0]}`,
        subtitle: resolveGossipSchema(engine).npcText.table
      }))
      .filter((hit) => Number.isFinite(hit.id) && hit.id > 0)
  }

  if (entityType === 'waypoints') {
    const searchQ = query || filters.name || (filters.entry ? String(filters.entry) : '')
    const { sql, values: qVals } = waypointSearchPathsQuery('spawn', { query: searchQ, limit }, engine)
    const res = await executeQuery({ query: sql, values: qVals, limit, internal: true })
    return (res.rows ?? [])
      .map((row) => ({
        id: Number(row[0] ?? 0),
        title: String(row[2] ?? '').trim() || `Path #${row[0]}`,
        subtitle: `${row[1] ?? 0} points`
      }))
      .filter((hit) => Number.isFinite(hit.id) && hit.id > 0)
  }

  const searchQ = query || filters.name || (filters.entry ? String(filters.entry) : '')
  const { sql, values: qVals } = conditionsSearchScopesQuery(
    {
      query: searchQ,
      sourceType: filters.type,
      limit
    },
    engine
  )
  const res = await executeQuery({ query: sql, values: qVals, limit, internal: true })
  return (res.rows ?? []).map((row) => {
    const sourceType = Number(row[0] ?? 0)
    const sourceGroup = Number(row[1] ?? 0)
    const sourceEntry = Number(row[2] ?? 0)
    const sourceId = Number(row[3] ?? 0)
    const count = Number(row[4] ?? 0)
    return {
      id: sourceEntry || sourceGroup || sourceType,
      title: `SourceType ${sourceType} · Group ${sourceGroup} · Entry ${sourceEntry}`,
      subtitle: `${count} conditions`,
      payload: { sourceType, sourceGroup, sourceEntry, sourceId }
    }
  })
}

function relationalSchemaHint(entityType: 'smartai' | 'gossip' | 'waypoints' | 'conditions', engine: EngineId): string {
  if (entityType === 'smartai') {
    return [
      `Engine smart_scripts column layout: ${JSON.stringify(getSmartAiColumnLayout(engine))}`,
      'source_type values: 0 = Creature, 1 = GameObject, 2 = AreaTrigger, 9 = Timed ActionList.'
    ].join('\n')
  }
  if (entityType === 'gossip') {
    return `Engine schema from installed extension: ${JSON.stringify(resolveGossipSchema(engine))}`
  }
  if (entityType === 'waypoints') {
    return `Engine schema from installed extension: ${JSON.stringify(resolveWaypointSchema(engine))}`
  }
  return `Engine schema from installed extension: ${JSON.stringify(resolveConditionsSchema(engine))}`
}

function compactQueryRows(columns: string[], rows: Array<Array<string | null>>, maxRows = 40): Array<Record<string, string | null>> {
  return rows.slice(0, maxRows).map((row) => rowToColumnMap(columns, row))
}

export async function loadRelationalContextSnapshot(params: {
  entityType: AiEntityType
  engine: EngineId
  entityId?: string
  contextNote?: string
}): Promise<string | null> {
  const { entityType, engine, entityId, contextNote } = params
  if (!isSqlRelationalEntity(entityType) || !entityId) return null

  try {
    if (entityType === 'smartai') {
      const [rawSource, rawEntry] = entityId.split(':')
      const entry = Number(rawEntry)
      if (!Number.isFinite(entry) || entry === 0) return null
      const sourceType = normalizeSmartAiSourceType(rawSource)
      const res = await executeQuery({
        query: smartAiSelectSql(sourceType, engine),
        values: [entry],
        limit: 40,
        internal: true
      })
      const rows = compactQueryRows(res.columns, res.rows ?? [])
      return `Existing smart_scripts rows (${rows.length}):\n${JSON.stringify(rows)}`
    }

    if (entityType === 'waypoints') {
      const pathId = Number(entityId)
      if (!Number.isFinite(pathId) || pathId === 0) return null
      const kind = contextNote?.includes('kind: smart') ? 'smart' : 'spawn'
      const res = await executeQuery({
        query: waypointSelectSql(kind, engine),
        values: [pathId],
        limit: 40,
        internal: true
      })
      const rows = compactQueryRows(res.columns, res.rows ?? [])
      return `Existing waypoint rows (${rows.length}):\n${JSON.stringify(rows)}`
    }

    if (entityType === 'gossip') {
      const numericId = Number(entityId)
      if (!Number.isFinite(numericId) || numericId <= 0) return null
      if (contextNote?.includes('section: menus')) {
        const [menuRes, optionsRes] = await Promise.all([
          executeQuery({ query: gossipMenuSelectSql(engine), values: [numericId], limit: 20, internal: true }),
          executeQuery({ query: gossipMenuOptionsSelectSql(engine), values: [numericId], limit: 40, internal: true })
        ])
        return JSON.stringify({
          menu: compactQueryRows(menuRes.columns, menuRes.rows ?? [], 10),
          options: compactQueryRows(optionsRes.columns, optionsRes.rows ?? [], 40)
        })
      }
      const npcRes = await executeQuery({
        query: npcTextSelectSql(engine),
        values: [numericId],
        limit: 5,
        internal: true
      })
      return `Existing npc_text rows:\n${JSON.stringify(compactQueryRows(npcRes.columns, npcRes.rows ?? [], 5))}`
    }

    if (entityType === 'conditions') {
      const [rawType, rawGroup, rawEntry] = entityId.split(':')
      const sourceType = Number(rawType)
      const sourceGroup = Number(rawGroup)
      const sourceEntry = Number(rawEntry)
      const sourceIdMatch = contextNote ? /SourceId=(-?\d+)/.exec(contextNote) : null
      const sourceId = sourceIdMatch ? Number(sourceIdMatch[1]) : 0
      if (![sourceType, sourceGroup, sourceEntry].every(Number.isFinite)) return null
      const res = await executeQuery({
        query: conditionsScopeSelectSql(engine),
        values: [sourceType, sourceGroup, sourceEntry, sourceId],
        limit: 40,
        internal: true
      })
      const rows = compactQueryRows(res.columns, res.rows ?? [])
      return `Existing conditions rows (${rows.length}):\n${JSON.stringify(rows)}`
    }
  } catch {
    return null
  }

  return null
}

export function buildEntityChatPrompts(params: {
  entityType: AiEntityType
  engine: EngineId
  hasRecord: boolean
  currentForm: Record<string, string>
  contextNote?: string
  history: ReadonlyArray<Pick<AiChatMessage, 'role' | 'content'>>
  userMessage: string
  language?: string
}): { systemPrompt: string, userPrompt: string } {
  const { entityType, engine, hasRecord, currentForm, contextNote, history, userMessage, language } = params

  const recentHistory = history.slice(-8)
  const historyBlock = recentHistory.length > 0
    ? [
        'Recent conversation:',
        ...recentHistory.map((m) => `${m.role === 'user' ? 'User' : 'Assistant'}: ${m.content}`),
        ''
      ].join('\n')
    : ''

  if (isSqlRelationalEntity(entityType)) {
    const relType = entityType as 'smartai' | 'gossip' | 'waypoints' | 'conditions'
    const systemPrompt = [
      `You are an expert assistant inside Rift helping the user search, inspect, and author SQL for \`${relType}\` records.`,
      `Active engine extension: ${describeActiveEngine(engine)}.`,
      relationalSchemaHint(relType, engine),
      'Response format:',
      'Return ONLY a valid JSON object matching this exact structure (no markdown outside JSON):',
      '{ "reply": "helpful explanation", "action": null | { "type": "load", "id": 12345 } | { "type": "search", "query": "keyword", "filters": { "type": 15 } }, "sql": ["INSERT INTO ...;"], "warnings": [] }',
      'Rules:',
      '1. If the user asks to find or open an existing menu/path/condition scope, return "action" with "load" or "search".',
      '2. If the user asks to create, update, or generate rows, return clean, valid SQL statements in the "sql" array using the exact table and column names from the active engine extension above, and explain them clearly in "reply".',
      '3. If the user is only asking a question, answer in "reply" with "sql": [].',
      language ? `4. Write "reply" and "warnings" in language: ${language}.` : ''
    ]
      .filter(Boolean)
      .join('\n')

    const recordBlock = hasRecord
      ? [
          `Current ${relType} context:`,
          contextNote ?? JSON.stringify(currentForm, null, 2)
        ].join('\n')
      : `Current ${relType} context: NONE (no record open yet — use "action": { "type": "search" | "load", ... } or generate SQL directly if requested).`

    const userPrompt = [
      recordBlock,
      '',
      historyBlock,
      `User: ${userMessage.trim()}`
    ]
      .filter(Boolean)
      .join('\n')

    return { systemPrompt, userPrompt }
  }

  const meta = TEMPLATE_TABLE_MAP[entityType as 'item' | 'creature' | 'gameobject' | 'quest']
  const validKeys = Object.keys(currentForm)
    .map((k) => k.toLowerCase())
    .filter((k) => k === meta.primaryKey || isTemplateFieldVisible(engine, meta.table, k))

  const systemPrompt = [
    `You are an expert assistant inside Rift helping the user search, inspect, and edit \`${meta.table}\` records.`,
    `Active engine extension: ${describeActiveEngine(engine)}.`,
    `Valid lowercase columns for this entity on the active engine extension: ${validKeys.join(', ')}.`,
    'Response format:',
    'Return ONLY a valid JSON object matching this exact structure (no markdown outside JSON):',
    '{ "reply": "helpful conversational answer", "action": null | { "type": "load", "id": 12345 } | { "type": "search", "query": "optional keyword", "filters": { "name": "...", "description": "...", "quality": 4, "class": 2, "subclass": 8, "inventoryType": 17, "minItemLevel": 264, "maxItemLevel": 284, "minRequiredLevel": 80, "minLevel": 80, "rank": 3, "type": 0 } }, "patch": { "<lowercase_column>": "<value>" }, "warnings": [] }',
    'Rules:',
    '1. If NO record is currently open, or the user asks to find/filter/open records by name, ID, quality, class, subclass, item level, required level, rank, or type, set "action" to { "type": "load", "id": <number> } (for a single exact ID) or { "type": "search", "query": "...", "filters": { ... } } using only the relevant filter fields.',
    '2. If a record IS open and the user asks to modify fields, explain what you changed in "reply" and include ONLY the changed columns in "patch" using lowercase column names from the valid columns list.',
    '3. If the user is asking a question without editing, answer clearly in "reply" and return "patch": {}.',
    `4. Do NOT change "${meta.primaryKey}" unless explicitly requested. Never invent unknown displayid/modelid/spellid values; keep existing ones and note in "warnings" if needed.`,
    language ? `5. Write "reply" and "warnings" in language: ${language}.` : ''
  ]
    .filter(Boolean)
    .join('\n')

  const recordBlock = hasRecord
    ? [
        `Current open ${meta.table} record:`,
        JSON.stringify(compactEntityContext(entityType, currentForm), null, 2)
      ].join('\n')
    : `Current open ${meta.table} record: NONE (no record selected yet — use "action": { "type": "search" | "load", ... } to find or open one).`

  const userPrompt = [
    recordBlock,
    '',
    historyBlock,
    `User: ${userMessage.trim()}`
  ]
    .filter(Boolean)
    .join('\n')

  return { systemPrompt, userPrompt }
}

export function parseAndSanitizeEntityReply(params: {
  rawText: string
  entityType: AiEntityType
  engine: EngineId
  currentForm: Record<string, string>
  allowPrimaryKeyChange?: boolean
}): ParsedEntityAiReply {
  const { rawText, entityType, engine, currentForm, allowPrimaryKeyChange = false } = params
  const json = extractJsonFromAiText(rawText)

  if (!json || typeof json !== 'object') {
    return {
      reply: rawText.trim(),
      patch: {},
      diff: [],
      sql: [],
      warnings: []
    }
  }

  const parsedResult = EntityAiResponseSchema.safeParse(json)
  if (!parsedResult.success) {
    return {
      reply: rawText.trim(),
      patch: {},
      diff: [],
      sql: [],
      warnings: []
    }
  }

  const parsed = parsedResult.data
  const warnings = [...parsed.warnings]
  const sql = parsed.sql.map((s) => s.trim()).filter((s) => s.length > 0)

  if (isSqlRelationalEntity(entityType)) {
    const reply = (parsed.reply ?? parsed.summary ?? '').trim()
      || (sql.length > 0 ? `Generated ${sql.length} SQL statements.` : 'Done.')
    return {
      reply,
      action: parsed.action ?? undefined,
      patch: {},
      diff: [],
      sql,
      warnings
    }
  }

  const meta = TEMPLATE_TABLE_MAP[entityType as 'item' | 'creature' | 'gameobject' | 'quest']
  const validKeys = new Set(Object.keys(currentForm).map((k) => k.toLowerCase()))
  const patch: Record<string, string> = {}

  for (const [rawKey, rawVal] of Object.entries(parsed.patch)) {
    const key = rawKey.trim().toLowerCase()
    if (!validKeys.has(key)) {
      warnings.push(`Ignored unknown field "${rawKey}".`)
      continue
    }
    if (key === meta.primaryKey && !allowPrimaryKeyChange) {
      warnings.push(`Ignored change to "${meta.primaryKey}" to protect record identity.`)
      continue
    }
    if (key !== meta.primaryKey && !isTemplateFieldVisible(engine, meta.table, key)) {
      warnings.push(`Ignored field "${key}" not visible on engine ${engine}.`)
      continue
    }
    patch[key] = typeof rawVal === 'boolean' ? (rawVal ? '1' : '0') : String(rawVal)
  }

  // Dynamic validation from the installed engine extension definitions
  if (entityType === 'item' && Object.keys(patch).length > 0) {
    const merged = { ...currentForm, ...patch }
    const defs = resolveEngineDefinitions(engine)
    const allowedSubclasses = defs.hierarchicalOptions('itemSubclass', merged.class ?? '0')
    if (
      allowedSubclasses.length > 0
      && !allowedSubclasses.some((opt) => opt.value === (merged.subclass ?? '0'))
    ) {
      patch.subclass = allowedSubclasses[0]?.value ?? '0'
    }
    let highestStat = 0
    for (let i = 1; i <= 10; i++) {
      if ((merged[`stat_type${i}`] ?? '0') !== '0' && (merged[`stat_value${i}`] ?? '0') !== '0') {
        highestStat = i
      }
    }
    if (highestStat > 0 && validKeys.has('statscount') && isTemplateFieldVisible(engine, 'item_template', 'statscount')) {
      const currentCount = Number(merged.statscount ?? '0')
      if (currentCount < highestStat) {
        patch.statscount = String(highestStat)
      }
    }
  }

  const diff: EntityFieldDiff[] = []
  for (const [key, after] of Object.entries(patch)) {
    const before = String(currentForm[key] ?? '')
    if (before !== after) {
      diff.push({ key, before, after })
    }
  }

  const reply = (parsed.reply ?? parsed.summary ?? '').trim()
    || (diff.length > 0 ? `Proposed ${diff.length} field changes.` : 'Done.')

  return {
    reply,
    action: parsed.action ?? undefined,
    patch,
    diff,
    sql,
    warnings
  }
}
