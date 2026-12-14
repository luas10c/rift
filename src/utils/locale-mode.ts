import { getEngineSpec } from '#/engines/registry'

/**
 * Standard WoW columnar locale suffix mapping (`locales_*` tables used by
 * SkyFire 5.4.8, older TrinityCore, MaNGOS/CMaNGOS, etc.).
 */
export const COLUMN_LOCALE_SUFFIX: Record<string, string> = {
  koKR: 'loc1',
  frFR: 'loc2',
  deDE: 'loc3',
  zhCN: 'loc4',
  zhTW: 'loc5',
  esES: 'loc6',
  esMX: 'loc7',
  ruRU: 'loc8'
}

export const COLUMN_LOCALES = Object.keys(COLUMN_LOCALE_SUFFIX)

export function isColumnLocalesEngine(engine?: string): boolean {
  if (!engine) return false
  return getEngineSpec(engine)?.features?.localesMode === 'column'
}

export function columnLocaleSuffix(locale: string): string | null {
  return COLUMN_LOCALE_SUFFIX[locale] ?? null
}
