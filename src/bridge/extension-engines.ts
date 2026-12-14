import { invoke } from '@tauri-apps/api/core'

import {
  getEngineActivationErrors,
  replaceAllEngineSpecs,
  type EngineSpecSyncEntry
} from '#/engines/registry'
import type { EngineTranslationCatalog } from '#/engines/i18n'

type EngineSpecEntryRecord = {
  extensionId: string
  builtin: boolean
  spec: unknown
  definitions?: unknown
  locales?: EngineTranslationCatalog | null
  error?: string | null
}

export type EngineSyncResult = {
  registered: number
  skipped: number
  errors: ReturnType<typeof getEngineActivationErrors>
}

/**
 * Re-reads every enabled engine extension from the backend (builtins
 * embedded in the binary plus installed extension files) and replaces
 * the frontend registry contents with the returned specs. Engines are
 * purely declarative (`engine.json` served by the backend) — no
 * JavaScript execution or bundle-imported specs are involved, so
 * installing an extension is enough for its engine to appear here
 * after the next sync.
 */
export async function syncEngineExtensions(): Promise<EngineSyncResult> {
  let loaded: EngineSpecEntryRecord[]
  try {
    loaded = await invoke<EngineSpecEntryRecord[]>('list_engine_specs')
  } catch (error) {
    console.error('Failed to list engine specs for engine sync:', error)
    return { registered: 0, skipped: 0, errors: getEngineActivationErrors() }
  }
  if (!Array.isArray(loaded)) {
    return { registered: 0, skipped: 0, errors: getEngineActivationErrors() }
  }

  const syncEntries: EngineSpecSyncEntry[] = loaded.map((entry) => ({
    extensionId: entry.extensionId,
    source: entry.builtin === true ? 'builtin' : 'extension',
    spec: entry.spec,
    definitions: entry.definitions,
    locales: entry.locales ?? null,
    error: entry.error ?? null
  }))

  const { registered, skipped } = replaceAllEngineSpecs(syncEntries)
  for (const error of getEngineActivationErrors()) {
    console.error(`Engine extension (${error.extensionId}) failed to activate:`, error.message)
  }
  return { registered, skipped, errors: getEngineActivationErrors() }
}
