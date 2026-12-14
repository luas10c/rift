import {
  registerEngineTranslations,
  unregisterEngineTranslations,
  type EngineTranslationCatalog
} from './i18n'
import type { EngineId, EngineSpec } from './types'

export interface EngineRegistration {
  /** Where the spec came from. */
  source: 'builtin' | 'extension'
  /** Extension id for extension-provided engines (e.g. `rift.engine-skyfire-548`). */
  extensionId?: string
}

export interface EngineEntry {
  spec: EngineSpec
  registration: EngineRegistration
}

/** One entry of the backend-provided engine list (`list_engine_specs`). */
export interface EngineSpecSyncEntry {
  extensionId: string
  source: 'builtin' | 'extension'
  spec: unknown
  /** Definitions already resolved against the shared base catalog by the backend. */
  definitions?: unknown
  locales?: EngineTranslationCatalog | null
  error?: string | null
}

/** Error surfaced by an engine extension (invalid spec, id conflict, ...). */
export interface EngineActivationError {
  extensionId: string
  engineId: string | null
  message: string
}

const entries = new Map<string, EngineEntry>()
const activationErrors = new Map<string, EngineActivationError>()
const listeners = new Set<() => void>()
let registryVersion = 0

export const DEFAULT_ENGINE_ID = 'azerothcore-335a'

/**
 * Live view of the currently registered engines (value/label/description).
 * Contents are refreshed on every registry change; kept as a stable
 * array reference for consumers that captured it at import time.
 */
export const ENGINES: Array<{
  value: EngineId
  label: string
  description: string
}> = []

function refreshEnginesList(): void {
  ENGINES.length = 0
  for (const { spec } of entries.values()) {
    ENGINES.push({ value: spec.id, label: spec.label, description: spec.description })
  }
}

function bumpRegistry(): void {
  registryVersion += 1
  refreshEnginesList()
  for (const listener of listeners) {
    try {
      listener()
    } catch (error) {
      console.error('engine registry listener failed:', error)
    }
  }
}

/** Subscribe to registry changes (engine registered/unregistered). */
export function subscribeEngines(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** Monotonic version counter — stable snapshot for useSyncExternalStore. */
export function getEnginesVersion(): number {
  return registryVersion
}

function fallbackSpec(): EngineSpec | null {
  return entries.get(DEFAULT_ENGINE_ID)?.spec ?? [...entries.values()][0]?.spec ?? null
}

export function getEngineSpec(id: string | null | undefined): EngineSpec | null {
  const fallback = fallbackSpec()
  if (!id) return fallback
  const normalized = normalizeId(id)
  return entries.get(normalized)?.spec ?? fallback
}

/** All registered engines, in backend-provided order (builtins first). */
export function listEngines(): EngineSpec[] {
  return [...entries.values()].map((entry) => entry.spec)
}

/** Minimal shape for list rendering — matches what the screens consume. */
export function listEngineEntries(): Array<{ id: string, spec: EngineSpec, source: 'builtin' | 'extension' }> {
  return [...entries.values()].map(({ spec, registration }) => ({ id: spec.id, spec, source: registration.source }))
}

function normalizeId(value: string): string {
  return value.trim().toLowerCase()
}

/**
 * Registers one engine spec (from a builtin or an installed extension).
 * First registration wins on id conflicts; failures are recorded as
 * activation errors for the Extensões screen.
 */
export function registerEngineSpec(
  extensionId: string,
  raw: unknown,
  source: 'builtin' | 'extension'
): { ok: boolean, engineId?: string, error?: string } {
  // Schema validation is authoritative on the backend
  // (`EngineSpec::parse` in `list_engine_specs`); here we only guard
  // the minimal shape needed to register safely.
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    const error = 'engine spec is not an object'
    activationErrors.set(extensionId, { extensionId, engineId: null, message: error })
    bumpRegistry()
    return { ok: false, error }
  }
  const spec = raw as EngineSpec
  if (typeof spec.id !== 'string' || spec.id.trim() === '') {
    const error = 'engine spec id must be a non-empty string'
    activationErrors.set(extensionId, { extensionId, engineId: null, message: error })
    bumpRegistry()
    return { ok: false, error }
  }
  const id = normalizeId(spec.id)
  const existing = entries.get(id)
  if (existing) {
    const error = `Engine id "${spec.id}" conflicts with existing ${existing.registration.source} engine (first registration wins).`
    activationErrors.set(extensionId, { extensionId, engineId: spec.id, message: error })
    bumpRegistry()
    return { ok: false, error }
  }
  activationErrors.delete(extensionId)
  entries.set(id, { spec, registration: { source, extensionId } })
  if (spec.translations) {
    registerEngineTranslations(id, spec.translations)
  }
  bumpRegistry()
  return { ok: true, engineId: spec.id }
}

/**
 * Registers an extension-provided engine spec. Kept for callers (and
 * tests) that register a single extension engine on demand; the sync
 * path uses `replaceAllEngineSpecs` with the backend-provided list.
 */
export function registerExtensionEngine(
  extensionId: string,
  raw: unknown
): { ok: boolean, error?: string } {
  const result = registerEngineSpec(extensionId, raw, 'extension')
  return result.ok ? { ok: true } : { ok: false, error: result.error }
}

/**
 * Replaces the whole registry contents with the backend-provided
 * engine list (builtins + installed, enabled only). This is the
 * decoupled registration path: engines come from extension files
 * served by the backend, never from JS execution or bundle imports.
 */
function clearAllEntries(): void {
  for (const id of entries.keys()) {
    unregisterEngineTranslations(id)
  }
  entries.clear()
  activationErrors.clear()
}

export function replaceAllEngineSpecs(
  syncEntries: EngineSpecSyncEntry[]
): { registered: number, skipped: number } {
  clearAllEntries()

  let registered = 0
  let skipped = 0
  for (const entry of syncEntries) {
    if (entry.error) {
      activationErrors.set(entry.extensionId, {
        extensionId: entry.extensionId,
        engineId: null,
        message: entry.error
      })
      skipped += 1
      continue
    }
    let effectiveSpec = entry.spec
    if (
      entry.definitions !== undefined
      && entry.spec
      && typeof entry.spec === 'object'
      && !Array.isArray(entry.spec)
    ) {
      effectiveSpec = { ...(entry.spec as Record<string, unknown>), definitions: entry.definitions }
    }
    const result = registerEngineSpec(entry.extensionId, effectiveSpec, entry.source)
    if (result.ok && result.engineId) {
      registered += 1
      if (entry.locales && typeof entry.locales === 'object') {
        registerEngineTranslations(result.engineId, entry.locales)
      }
    } else {
      skipped += 1
    }
  }
  bumpRegistry()
  return { registered, skipped }
}

/** Removes every extension-registered engine (builtins stay). */
export function clearExtensionEngines(): void {
  for (const [id, entry] of [...entries]) {
    if (entry.registration.source === 'extension') {
      entries.delete(id)
      unregisterEngineTranslations(id)
    }
  }
  activationErrors.clear()
  bumpRegistry()
}

export function unregisterExtensionEngine(extensionId: string): void {
  for (const [id, entry] of [...entries]) {
    if (entry.registration.extensionId === extensionId) {
      entries.delete(id)
      unregisterEngineTranslations(id)
    }
  }
  activationErrors.delete(extensionId)
  bumpRegistry()
}

export function getEngineActivationErrors(): EngineActivationError[] {
  return [...activationErrors.values()]
}

export function recordEngineActivationError(
  extensionId: string,
  message: string,
  engineId: string | null = null
): void {
  activationErrors.set(extensionId, { extensionId, engineId, message })
}

export function clearEngineActivationErrors(): void {
  activationErrors.clear()
}

export function normalizeEngine(value: unknown): EngineId {
  if (typeof value !== 'string') return DEFAULT_ENGINE_ID
  const normalized = normalizeId(value)
  if (entries.has(normalized)) return normalized
  if (entries.has(DEFAULT_ENGINE_ID)) return DEFAULT_ENGINE_ID
  return entries.keys().next().value ?? DEFAULT_ENGINE_ID
}

export function engineShortLabel(engine: string | null | undefined): string {
  const spec = getEngineSpec(engine === null || engine === undefined ? undefined : normalizeId(engine))
  return spec?.shortLabel ?? 'AC 3.3.5a'
}

export function iconBuildForEngine(engine: string | null | undefined): string {
  const spec = getEngineSpec(engine === null || engine === undefined ? undefined : engine)
  return spec?.build ?? '12340'
}

export function isBuiltinEngineId(id: string): boolean {
  return entries.get(normalizeId(id))?.registration.source === 'builtin'
}
