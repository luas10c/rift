import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import { locale } from '@tauri-apps/plugin-os'

import type ptBR from '#/locales/pt-BR.json'

export const SUPPORTED_LANGUAGE_TAGS = [
  'pt-BR',
  'en-US',
  'ru-RU',
  'es-ES',
  'es-MX',
  'es-AR',
  'en-GB',
  'de-DE',
  'fr-FR',
  'it-IT',
  'ko-KR',
  'zh-CN',
  'zh-TW'
] as const

export type SupportedLanguageTag = (typeof SUPPORTED_LANGUAGE_TAGS)[number]
export const FALLBACK_LANGUAGE_TAG: SupportedLanguageTag = 'en-US'

export const SUPPORTED_LANGUAGES: Array<{
  tag: SupportedLanguageTag
  label: string

  keywords: string
}> = [
  { tag: 'pt-BR', label: 'Português (Brasil)', keywords: 'portuguese portugues português brasil brazil brasileiro pt br' },
  { tag: 'en-US', label: 'English (US)', keywords: 'english ingles inglês eua us united states america en' },
  { tag: 'ru-RU', label: 'Русский', keywords: 'russian russo ruso russe russkiy русский ru' },
  { tag: 'es-ES', label: 'Español (España)', keywords: 'spanish espanol español espana españa castilla castellano es' },
  { tag: 'es-MX', label: 'Español (México)', keywords: 'spanish espanol español mexico méxico mexicano mx es' },
  { tag: 'es-AR', label: 'Español (Argentina)', keywords: 'spanish espanol español argentina argentino ar es' },
  { tag: 'en-GB', label: 'English (UK)', keywords: 'english ingles inglês british britain uk gb united kingdom en' },
  { tag: 'de-DE', label: 'Deutsch', keywords: 'german deutsch alemão alemao alemania alemanha deutschland de' },
  { tag: 'fr-FR', label: 'Français', keywords: 'french français frances francia frança france fr' },
  { tag: 'it-IT', label: 'Italiano', keywords: 'italian italiano italia it' },
  { tag: 'ko-KR', label: '한국어', keywords: 'korean coreano coreia hangul sul coreana ko kr' },
  { tag: 'zh-CN', label: '简体中文', keywords: 'chinese simplified chines simplificado china cn zh hans mandarim' },
  { tag: 'zh-TW', label: '繁體中文', keywords: 'chinese traditional chines tradicional taiwan tw zh hant mandarim' }
]

export type Catalog = typeof ptBR

/**
 * Locale catalogs are loaded lazily: only the active language (plus the
 * fallback) is fetched at startup, the rest on first use. Each loader is a
 * separate chunk, so the entry bundle no longer carries all six catalogs.
 */
const catalogLoaders: Record<SupportedLanguageTag, () => Promise<{ default: Catalog }>> = {
  'pt-BR': () => import('#/locales/pt-BR.json'),
  'en-US': () => import('#/locales/en-US.json'),
  'ru-RU': () => import('#/locales/ru-RU.json'),
  'es-ES': () => import('#/locales/es-ES.json'),
  'es-MX': () => import('#/locales/es-MX.json'),
  'es-AR': () => import('#/locales/es-AR.json'),
  'en-GB': () => import('#/locales/en-GB.json'),
  'de-DE': () => import('#/locales/de-DE.json'),
  'fr-FR': () => import('#/locales/fr-FR.json'),
  'it-IT': () => import('#/locales/it-IT.json'),
  'ko-KR': () => import('#/locales/ko-KR.json'),
  'zh-CN': () => import('#/locales/zh-CN.json'),
  'zh-TW': () => import('#/locales/zh-TW.json')
}

const loadedCatalogs = new Set<SupportedLanguageTag>()

export async function loadLanguageCatalog(tag: SupportedLanguageTag): Promise<void> {
  if (loadedCatalogs.has(tag)) return
  if (!i18n.isInitialized) await ensureI18nReady()
  if (loadedCatalogs.has(tag)) return
  const { default: catalog } = await catalogLoaders[tag]()
  i18n.addResourceBundle(tag, 'translation', catalog, true, true)
  loadedCatalogs.add(tag)
}

function mapToSupported(tag?: string | null): SupportedLanguageTag | undefined {
  const value = (tag ?? '').trim().toLowerCase().replace('_', '-')
  if (value.startsWith('pt')) return 'pt-BR'
  if (value.startsWith('en')) {
    return value.includes('gb') || value.includes('uk') ? 'en-GB' : 'en-US'
  }
  if (value.startsWith('de')) return 'de-DE'
  if (value.startsWith('fr')) return 'fr-FR'
  if (value.startsWith('it')) return 'it-IT'
  if (value.startsWith('ko')) return 'ko-KR'
  if (value.startsWith('zh')) {
    return value.includes('tw') || value.includes('hk') || value.includes('hant') ? 'zh-TW' : 'zh-CN'
  }
  if (value.startsWith('ru')) return 'ru-RU'
  if (value.startsWith('es')) {
    if (value.includes('mx')) return 'es-MX'
    if (value.includes('ar')) return 'es-AR'
    return 'es-ES'
  }
  return undefined
}

let systemLanguageTag: SupportedLanguageTag
  = (typeof navigator !== 'undefined'
    ? mapToSupported(navigator.language)
    : undefined)
  ?? FALLBACK_LANGUAGE_TAG

export function getSystemLanguageTag(): SupportedLanguageTag {
  return systemLanguageTag
}

export async function detectSystemLanguage(): Promise<SupportedLanguageTag> {
  let raw: string | null | undefined
  try {
    raw = await locale()
  } catch {
    raw = typeof navigator !== 'undefined' ? navigator.language : undefined
  }
  systemLanguageTag = mapToSupported(raw) ?? FALLBACK_LANGUAGE_TAG
  return systemLanguageTag
}

export function normalizeLanguageTag(tag?: string | null): SupportedLanguageTag {
  return mapToSupported(tag) ?? systemLanguageTag
}

export function i18nLanguageFor(tag?: string | null): SupportedLanguageTag {
  return normalizeLanguageTag(tag)
}

let initPromise: Promise<void> | null = null

export function ensureI18nReady(): Promise<void> {
  if (!initPromise) {
    initPromise = (async () => {
      const initial = i18nLanguageFor(undefined)
      await i18n.use(initReactI18next).init({
        resources: {},
        lng: initial,
        fallbackLng: FALLBACK_LANGUAGE_TAG,
        interpolation: {
          escapeValue: false
        },
        returnNull: false,
        returnEmptyString: false
      })
      await Promise.all([
        loadLanguageCatalog(initial),
        loadLanguageCatalog(FALLBACK_LANGUAGE_TAG)
      ])
      // Re-emit languageChanged so anything rendered before the bundles
      // arrived picks up the translations instead of the raw keys.
      await i18n.changeLanguage(initial)
    })()
  }
  return initPromise
}

if (!i18n.isInitialized) {
  void ensureI18nReady()
}

export function setLanguageFromConfig(tag?: string | null): void {
  const target = i18nLanguageFor(tag)
  if (i18n.language === target && loadedCatalogs.has(target)) return
  void loadLanguageCatalog(target)
    .then(() => i18n.changeLanguage(target))
    .catch(() => {})
}

export { i18n }
