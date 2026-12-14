import {
  draftDelete,
  draftDeleteAll,
  draftGet,
  draftList,
  draftSave,
  isTauriRuntime,
  type BackendDraftRecord,
  type DraftEntityType
} from '#/bridge/drafts'

export const DRAFT_PAYLOAD_SCHEMA_VERSION = 1

export interface DraftPayloadV1 {
  schema: 1
  entityType: DraftEntityType
  entityId: string
  isNew?: boolean
  changes: Record<string, string>
  subTabs?: Record<string, unknown>
}

export interface EditorDraftRecord {
  id: string
  connectionName: string
  engine: string
  entityKind?: string
  entityId?: string
  entityType?: string
  entry?: string
  title?: string
  sourceTab?: string
  baseHash?: string | null
  schemaVersion?: number
  isNew?: boolean
  changes?: Record<string, string>
  formValues?: Record<string, string>
  baselineValues?: Record<string, string>
  form?: Record<string, string>
  snapshot?: Record<string, string>
  extra?: Record<string, unknown>
  savedAt: number
}

export interface ActiveSessionRecord {
  key: 'active_session'
  connectionName: string
  engine: string | null
  route: string
  entityKind?: string
  entityId?: string
  entityType?: string
  entry?: string
  updatedAt: number
}

export function normalizeDraftEntityType(raw: string): DraftEntityType {
  const lowered = raw.trim().toLowerCase()
  if (lowered === 'item' || lowered === 'item_template') return 'item'
  if (lowered === 'creature' || lowered === 'creature_template') return 'creature'
  if (lowered === 'quest' || lowered === 'quest_template') return 'quest'
  if (lowered === 'gameobject' || lowered === 'gameobject_template') return 'gameobject'
  return 'item'
}

export function buildDraftKey(
  connectionName: string,
  engine: string,
  entityKind: string,
  entityId: string
): string {
  const conn = connectionName.trim() || 'default'
  const canonical = normalizeDraftEntityType(entityKind)
  const eng = engine.trim() || 'default'
  return `${conn}:${eng}:${canonical}:${entityId.trim()}`
}

export function computeBaseHash(snapshot: Record<string, string>): string {
  const keys = Object.keys(snapshot).sort()
  const canonical = keys.map((k) => `${k}=${snapshot[k] ?? ''}`).join('\x1f')
  let hash = 0x811c9dc5
  for (let i = 0; i < canonical.length; i += 1) {
    hash ^= canonical.charCodeAt(i)
    hash = Math.imul(hash, 0x01000193)
  }
  return `fnv1a-${(hash >>> 0).toString(16).padStart(8, '0')}`
}

export function computeFormDiff(
  snapshot: Record<string, string>,
  form: Record<string, string>
): Record<string, string> {
  const changes: Record<string, string> = {}
  const keys = new Set([...Object.keys(snapshot), ...Object.keys(form)])
  for (const key of keys) {
    const nextVal = form[key] ?? ''
    const baseVal = snapshot[key] ?? ''
    if (nextVal !== baseVal) {
      changes[key] = nextVal
    }
  }
  return changes
}

export function createNewEntityTempId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `new:${crypto.randomUUID()}`
  }
  return `new:${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
}

export function isNewEntityDraftId(entityId: string | undefined | null): boolean {
  return Boolean(entityId?.startsWith('new:'))
}

const memoryDrafts = new Map<string, EditorDraftRecord>()
let memorySession: ActiveSessionRecord | null = null
const draftListeners = new Set<() => void>()

export function subscribeDraftsChanged(listener: () => void): () => void {
  draftListeners.add(listener)
  return () => {
    draftListeners.delete(listener)
  }
}

export function notifyDraftsChanged(): void {
  for (const listener of draftListeners) {
    try {
      listener()
    } catch {
      /* ignore listener errors */
    }
  }
}

export function __resetInMemoryDraftStore() {
  memoryDrafts.clear()
  memorySession = null
  notifyDraftsChanged()
}

function serializePayload(record: EditorDraftRecord): string {
  const entityType = normalizeDraftEntityType(record.entityType ?? record.entityKind ?? 'item')
  const entityId = String(record.entityId ?? record.entry ?? '')
  const changes
    = record.changes
      ?? (record.form && record.snapshot
        ? computeFormDiff(record.snapshot, record.form)
        : record.form ?? record.formValues ?? {})

  const payloadObj: DraftPayloadV1 = {
    schema: DRAFT_PAYLOAD_SCHEMA_VERSION,
    entityType,
    entityId,
    isNew: record.isNew ?? isNewEntityDraftId(entityId),
    changes,
    subTabs: record.extra
  }
  return JSON.stringify(payloadObj)
}

function parseDraftPayload(raw: string): Partial<DraftPayloadV1> | null {
  try {
    return JSON.parse(raw) as Partial<DraftPayloadV1>
  } catch {
    return null
  }
}

function fromBackendRecord(rec: BackendDraftRecord): EditorDraftRecord {
  const parsed = parseDraftPayload(rec.payload)
  const canonicalType = normalizeDraftEntityType(rec.entityType)
  const parsedMs = Date.parse(rec.updatedAt)
  return {
    id: buildDraftKey(rec.connectionId, 'default', canonicalType, rec.entityId),
    connectionName: rec.connectionId,
    engine: 'default',
    entityKind: canonicalType,
    entityType: canonicalType,
    entityId: rec.entityId,
    entry: rec.entityId,
    title: rec.title,
    sourceTab: rec.sourceTab,
    baseHash: rec.baseHash ?? null,
    schemaVersion: rec.schemaVersion,
    isNew: parsed?.isNew ?? isNewEntityDraftId(rec.entityId),
    changes: parsed?.changes ?? {},
    extra: parsed?.subTabs,
    savedAt: Number.isFinite(parsedMs) ? parsedMs : Date.now()
  }
}

export async function saveDraft(record: EditorDraftRecord): Promise<void> {
  const connectionId = record.connectionName.trim() || 'default'
  const entityType = normalizeDraftEntityType(record.entityType ?? record.entityKind ?? 'item')
  const entityId = String(record.entityId ?? record.entry ?? '').trim()
  const key = buildDraftKey(connectionId, record.engine || 'default', entityType, entityId)
  const payload = serializePayload(record)

  if (!isTauriRuntime()) {
    memoryDrafts.set(key, {
      ...record,
      id: key,
      connectionName: connectionId,
      entityKind: entityType,
      entityType,
      entityId,
      entry: entityId,
      changes: JSON.parse(payload).changes as Record<string, string>,
      savedAt: record.savedAt || Date.now()
    })
    notifyDraftsChanged()
    return
  }

  await draftSave({
    connectionId,
    entityType,
    entityId,
    title: record.title ?? '',
    sourceTab: record.sourceTab ?? '',
    schemaVersion: record.schemaVersion ?? DRAFT_PAYLOAD_SCHEMA_VERSION,
    baseHash: record.baseHash ?? (record.snapshot ? computeBaseHash(record.snapshot) : null),
    payload,
    updatedAt: new Date(record.savedAt || Date.now()).toISOString()
  })
  notifyDraftsChanged()
}

export async function getDraft(
  connectionName: string,
  engine: string,
  entityKind: string,
  entityId: string
): Promise<EditorDraftRecord | null> {
  const conn = connectionName.trim() || 'default'
  const canonicalType = normalizeDraftEntityType(entityKind)
  const trimmedId = entityId.trim()
  const key = buildDraftKey(conn, engine || 'default', canonicalType, trimmedId)

  if (!isTauriRuntime()) {
    const direct = memoryDrafts.get(key)
    if (direct) return direct
    // Fallback matching across any engine tag for unified lookup
    for (const candidate of memoryDrafts.values()) {
      if (
        candidate.connectionName === conn
        && normalizeDraftEntityType(candidate.entityType ?? candidate.entityKind ?? 'item') === canonicalType
        && String(candidate.entityId ?? candidate.entry ?? '') === trimmedId
      ) {
        return candidate
      }
    }
    return null
  }

  const row = await draftGet({
    connectionId: conn,
    entityType: canonicalType,
    entityId: trimmedId
  })
  return row ? fromBackendRecord(row) : null
}

export async function listDrafts(connectionName?: string): Promise<EditorDraftRecord[]> {
  if (!isTauriRuntime()) {
    const all = Array.from(memoryDrafts.values())
    const filtered = connectionName
      ? all.filter((d) => d.connectionName === (connectionName.trim() || 'default'))
      : all
    return filtered.sort((a, b) => b.savedAt - a.savedAt)
  }

  const rows = await draftList(connectionName)
  return rows.map(fromBackendRecord)
}

export async function deleteDraft(
  connectionName: string,
  engine: string,
  entityKind: string,
  entityId: string
): Promise<void> {
  const conn = connectionName.trim() || 'default'
  const canonicalType = normalizeDraftEntityType(entityKind)
  const trimmedId = entityId.trim()
  const key = buildDraftKey(conn, engine || 'default', canonicalType, trimmedId)

  if (!isTauriRuntime()) {
    memoryDrafts.delete(key)
    for (const [k, candidate] of memoryDrafts.entries()) {
      if (
        candidate.connectionName === conn
        && normalizeDraftEntityType(candidate.entityType ?? candidate.entityKind ?? 'item') === canonicalType
        && String(candidate.entityId ?? candidate.entry ?? '') === trimmedId
      ) {
        memoryDrafts.delete(k)
      }
    }
    notifyDraftsChanged()
    return
  }

  await draftDelete({
    connectionId: conn,
    entityType: canonicalType,
    entityId: trimmedId
  })
  notifyDraftsChanged()
}

export async function deleteAllDrafts(connectionName?: string): Promise<number> {
  if (!isTauriRuntime()) {
    if (!connectionName) {
      const size = memoryDrafts.size
      memoryDrafts.clear()
      notifyDraftsChanged()
      return size
    }
    const target = connectionName.trim() || 'default'
    let count = 0
    for (const [key, item] of memoryDrafts.entries()) {
      if (item.connectionName === target) {
        memoryDrafts.delete(key)
        count += 1
      }
    }
    notifyDraftsChanged()
    return count
  }

  const removed = await draftDeleteAll(connectionName)
  notifyDraftsChanged()
  return removed
}

export async function saveActiveSession(
  session: Omit<ActiveSessionRecord, 'key'>
): Promise<void> {
  memorySession = { ...session, key: 'active_session' }
}

export async function getActiveSession(): Promise<ActiveSessionRecord | null> {
  return memorySession
}

export async function clearActiveSession(): Promise<void> {
  memorySession = null
}
