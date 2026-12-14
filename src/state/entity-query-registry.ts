import { useEffect, useRef, useSyncExternalStore } from 'react'

import type { DraftEntityType } from '#/bridge/drafts'
import type { SqlMode } from '#/components/QueryViewer'

export interface EntityQuerySection {
  tabId: string
  table: string
  entry: string | number
  statements: Array<string>
  batchStatements?: Array<string>
  order?: number
  onCommitted?: () => void | Promise<void>
}

const sectionsByEntity = new Map<DraftEntityType, Map<string, EntityQuerySection>>()
const listeners = new Set<() => void>()
const cachedSnapshots = new Map<DraftEntityType, { version: number, list: Array<EntityQuerySection> }>()
let version = 0

function emitChange(): void {
  version += 1
  for (const listener of listeners) {
    listener()
  }
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function registerEntityQuerySection(
  entityType: DraftEntityType,
  section: EntityQuerySection
): void {
  let map = sectionsByEntity.get(entityType)
  if (!map) {
    map = new Map<string, EntityQuerySection>()
    sectionsByEntity.set(entityType, map)
  }
  const prev = map.get(section.tabId)
  const sameContent
    = prev
      && prev.table === section.table
      && prev.entry === section.entry
      && prev.order === section.order
      && prev.statements.length === section.statements.length
      && prev.statements.every((s, i) => s === section.statements[i])
      && (prev.batchStatements?.length ?? 0) === (section.batchStatements?.length ?? 0)
      && (prev.batchStatements ?? []).every((s, i) => s === section.batchStatements?.[i])

  map.set(section.tabId, section)
  if (!sameContent) {
    emitChange()
  }
}

export function unregisterEntityQuerySection(
  entityType: DraftEntityType,
  tabId: string
): void {
  const map = sectionsByEntity.get(entityType)
  if (!map || !map.has(tabId)) return
  map.delete(tabId)
  if (map.size === 0) sectionsByEntity.delete(entityType)
  emitChange()
}

export function clearEntityQuerySections(entityType: DraftEntityType): void {
  if (!sectionsByEntity.has(entityType)) return
  sectionsByEntity.delete(entityType)
  emitChange()
}

const EMPTY_SECTIONS: Array<EntityQuerySection> = []

export function getEntityQuerySections(entityType: DraftEntityType): Array<EntityQuerySection> {
  const cached = cachedSnapshots.get(entityType)
  if (cached && cached.version === version) {
    return cached.list
  }
  const map = sectionsByEntity.get(entityType)
  const list = map
    ? Array.from(map.values()).sort((a, b) => (a.order ?? 100) - (b.order ?? 100) || a.table.localeCompare(b.table))
    : EMPTY_SECTIONS
  cachedSnapshots.set(entityType, { version, list })
  return list
}

export function useEntityQuerySections(entityType: DraftEntityType): Array<EntityQuerySection> {
  return useSyncExternalStore(
    subscribe,
    () => getEntityQuerySections(entityType),
    () => EMPTY_SECTIONS
  )
}

export function useRegisterEntityQuery(
  entityType: DraftEntityType | undefined,
  tabId: string,
  section: Omit<EntityQuerySection, 'tabId'> | null
): void {
  const sectionRef = useRef(section)
  sectionRef.current = section

  const table = section?.table ?? ''
  const entry = section?.entry ?? ''
  const order = section?.order
  const statementsKey = section ? section.statements.join('\x1f') : ''
  const batchKey = section?.batchStatements ? section.batchStatements.join('\x1f') : ''
  const active = Boolean(entityType && section && section.statements.length > 0)

  useEffect(() => {
    if (!entityType) return undefined
    const current = sectionRef.current
    if (!active || !current) {
      unregisterEntityQuerySection(entityType, tabId)
      return undefined
    }
    registerEntityQuerySection(entityType, {
      tabId,
      table: current.table,
      entry: current.entry,
      statements: current.statements,
      batchStatements: current.batchStatements,
      order: current.order,
      onCommitted: () => sectionRef.current?.onCommitted?.()
    })
    return () => {
      unregisterEntityQuerySection(entityType, tabId)
    }
  }, [entityType, tabId, active, table, entry, order, statementsKey, batchKey])
}

export function statementsForSection(section: EntityQuerySection, mode: SqlMode): Array<string> {
  if (mode === 'batch' && section.batchStatements && section.batchStatements.length > 0) {
    return section.batchStatements
  }
  return section.statements
}

export function formatUnifiedEntitySql(
  sections: ReadonlyArray<EntityQuerySection>,
  mode: SqlMode
): { sql: string, statements: Array<string> } {
  const blocks: Array<string> = []
  const allStatements: Array<string> = []

  for (const section of sections) {
    const stmts = statementsForSection(section, mode).filter((s) => s.trim().length > 0)
    if (stmts.length === 0) continue
    const entryLabel = String(section.entry ?? '').trim()
    const header = entryLabel ? `-- ${section.table} - ${entryLabel}` : `-- ${section.table}`
    blocks.push(`${header}\n${stmts.join('\n')}`)
    allStatements.push(...stmts)
  }

  return {
    sql: blocks.join('\n\n'),
    statements: allStatements
  }
}
