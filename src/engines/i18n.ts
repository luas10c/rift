import type { TFunction } from 'i18next'

import { FALLBACK_LANGUAGE_TAG, i18n } from '#/i18n'

export type EngineTranslationCatalog = Record<string, Record<string, unknown>>

const pendingBundles = new Map<string, EngineTranslationCatalog>()
const registeredLanguages = new Map<string, Set<string>>()

export function engineNamespace(engineId: string): string {
  return `engine:${engineId.trim().toLowerCase()}`
}

function applyBundlesToI18n(engineId: string, translations: EngineTranslationCatalog): void {
  const ns = engineNamespace(engineId)
  let langs = registeredLanguages.get(ns)
  if (!langs) {
    langs = new Set<string>()
    registeredLanguages.set(ns, langs)
  }
  for (const [lang, bundle] of Object.entries(translations)) {
    if (!bundle || typeof bundle !== 'object') continue
    i18n.addResourceBundle(lang, ns, bundle, true, true)
    langs.add(lang)
  }
}

/**
 * Registers per-language translation bundles under an isolated `engine:<id>`
 * i18next namespace so switching engines never pollutes the global `translation`
 * catalog.
 */
export function registerEngineTranslations(
  engineId: string,
  translations?: EngineTranslationCatalog | null
): void {
  if (!translations || typeof translations !== 'object') return
  const normalized = engineId.trim().toLowerCase()
  if (!normalized) return

  const existing = pendingBundles.get(normalized) ?? {}
  const merged: EngineTranslationCatalog = { ...existing }
  for (const [lang, bundle] of Object.entries(translations)) {
    if (!bundle || typeof bundle !== 'object') continue
    merged[lang] = { ...(merged[lang] ?? {}), ...bundle }
  }
  pendingBundles.set(normalized, merged)

  if (i18n.isInitialized) {
    applyBundlesToI18n(normalized, translations)
  }
}

/** Flushes any engine bundles registered before i18next finished initializing. */
export function flushPendingEngineTranslations(): void {
  if (!i18n.isInitialized) return
  for (const [engineId, translations] of pendingBundles.entries()) {
    applyBundlesToI18n(engineId, translations)
  }
}

i18n.on('initialized', () => {
  flushPendingEngineTranslations()
})

/** Removes all i18next resource bundles associated with an engine namespace. */
export function unregisterEngineTranslations(engineId: string): void {
  const normalized = engineId.trim().toLowerCase()
  if (!normalized) return
  pendingBundles.delete(normalized)

  const ns = engineNamespace(normalized)
  const langs = registeredLanguages.get(ns)
  if (langs && i18n.isInitialized) {
    for (const lang of langs) {
      i18n.removeResourceBundle(lang, ns)
    }
  }
  registeredLanguages.delete(ns)
}

/**
 * Translates a string key with cascade fallback:
 * 1. `engine:<engineId>` namespace (active language -> fallbackLng)
 * 2. `translation` namespace (active language -> fallbackLng)
 * 3. `defaultValue`
 */
export function translateForEngine(
  t: TFunction,
  engineId: string | null | undefined,
  key: string,
  defaultValue: string
): string {
  const namespaces = engineId
    ? [engineNamespace(engineId), 'translation']
    : ['translation']
  return t(key, {
    ns: namespaces,
    defaultValue
  })
}

/**
 * Looks up a structured object (e.g. `FieldHelpEntry`) across the active engine
 * namespace first, then the core `translation` namespace.
 */
export function resolveEngineObject<T extends object>(
  t: TFunction,
  engineId: string | null | undefined,
  key: string
): T | null {
  const namespaces = engineId
    ? [engineNamespace(engineId), 'translation']
    : ['translation']

  for (const ns of namespaces) {
    const value = t(key, {
      ns,
      returnObjects: true,
      defaultValue: ''
    }) as unknown
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      return value as T
    }
    if (i18n.language !== FALLBACK_LANGUAGE_TAG) {
      const fallback = t(key, {
        ns,
        lng: FALLBACK_LANGUAGE_TAG,
        returnObjects: true,
        defaultValue: ''
      }) as unknown
      if (fallback && typeof fallback === 'object' && !Array.isArray(fallback)) {
        return fallback as T
      }
    }
  }
  return null
}
