import { invoke } from '@tauri-apps/api/core'

import { notifyDatabaseMutated } from '#/state/database-mutations'

export type MutationResult = {
  affected_rows: number
  last_insert_id: number
}

export type ExecutionOptions = {
  source?: string
  internal?: boolean
}

export async function executeTransaction(
  queries: Array<string>,
  options?: ExecutionOptions
): Promise<MutationResult> {
  const result = await invoke<MutationResult | null>('execute_transaction', {
    queries,
    ...(options?.source ? { source: options.source } : {}),
    ...(options?.internal !== undefined ? { internal: options.internal } : {})
  })
  notifyDatabaseMutated(queries)
  return {
    affected_rows: Number(result?.affected_rows ?? 0),
    last_insert_id: Number(result?.last_insert_id ?? 0)
  }
}

export async function executeMutation(
  query: string,
  options?: ExecutionOptions
): Promise<MutationResult> {
  const result = await invoke<MutationResult | null>('execute_mutation', {
    query,
    ...(options?.source ? { source: options.source } : {}),
    ...(options?.internal !== undefined ? { internal: options.internal } : {})
  })
  notifyDatabaseMutated([query])
  return {
    affected_rows: Number(result?.affected_rows ?? 0),
    last_insert_id: Number(result?.last_insert_id ?? 0)
  }
}

export type QueryResult = {
  columns: Array<string>
  rows: Array<Array<string | null>>
  limit: number
  hasNext: boolean
  nextCursor: string | null
}

export type ExecuteQueryArgs = {
  query: string
  values?: Array<string | number | null>
  limit?: number
  orderBy?: string
  orderDir?: 'asc' | 'desc'
  source?: string
  internal?: boolean
}

const INTERNAL_QUERY_SOURCES = new Set(['tooltip', 'explorer'])

/**
 * Runs a SELECT against the active connection. `values` are bound to the `?`
 * placeholders in order (prepared statements).
 */
export async function executeQuery(args: ExecuteQueryArgs): Promise<QueryResult> {
  const internal = args.internal
    ?? (!args.source || INTERNAL_QUERY_SOURCES.has(args.source))
  const invokeArgs: Record<string, unknown> = {
    query: args.query,
    values: args.values ?? [],
    limit: args.limit ?? 50,
    order_dir: (args.orderDir ?? 'asc').toUpperCase(),
    internal
  }
  if (args.orderBy) invokeArgs.order_by = args.orderBy
  if (args.source) invokeArgs.source = args.source
  const result = await invoke<{
    columns: Array<string>
    rows: Array<Array<string | null>>
    limit: number
    hasNext?: boolean
    nextCursor?: string | null
  }>('execute_query', { args: invokeArgs })
  return {
    columns: result.columns ?? [],
    rows: result.rows ?? [],
    limit: Number(result.limit ?? args.limit ?? 50),
    hasNext: Boolean(result.hasNext),
    nextCursor: result.nextCursor ?? null
  }
}

export async function executeCountQuery(
  query: string,
  values: Array<string | number>,
  options?: ExecutionOptions
): Promise<number> {
  const result = await executeQuery({
    query,
    values,
    limit: 1,
    ...(options?.source ? { source: options.source } : {}),
    internal: options?.internal ?? true
  })
  const first = result.rows[0]?.[0]
  const parsed = first === null || first === undefined ? 0 : Number(first)
  return Number.isFinite(parsed) ? parsed : 0
}

export function queryResultToObjects(result: QueryResult): Array<Record<string, string | null>> {
  return result.rows.map((row) => {
    const obj: Record<string, string | null> = {}
    for (let index = 0; index < result.columns.length; index += 1) {
      obj[result.columns[index]] = row[index] ?? null
    }
    return obj
  })
}
