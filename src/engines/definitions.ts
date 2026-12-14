import { useSyncExternalStore } from 'react'
import type { TFunction } from 'i18next'
import { useTranslation } from 'react-i18next'

import type { BitmaskFlag } from '#/components/BitmaskField'
import { i18n } from '#/i18n'
import { translateForEngine } from './i18n'
import { getEngineSpec, getEnginesVersion, subscribeEngines } from './registry'
import type {
  EngineBitmaskDefinition,
  EngineBitmaskFlag,
  EngineDefinitions,
  EngineEnumOption,
  EngineHierarchicalEnumDefinition
} from './types'

export type SelectOptionItem = {
  value: string
  label: string
}

export interface ResolvedEngineDefinitions {
  raw: EngineDefinitions
  enumOptions: (key: string, options?: { prefixValue?: boolean }) => SelectOptionItem[]
  hierarchicalOptions: (
    key: string,
    parentValue: string | number,
    options?: { prefixValue?: boolean }
  ) => SelectOptionItem[]
  bitmaskFlags: (key: string) => BitmaskFlag[]
}

function toSelectOptions(
  list: ReadonlyArray<EngineEnumOption>,
  prefixValue = true,
  engine?: string,
  enumKey?: string,
  t?: TFunction
): SelectOptionItem[] {
  return list.map((opt) => {
    const translationKey = opt.labelKey ?? (enumKey ? `enums.${enumKey}.${opt.value}` : undefined)
    const label = t && translationKey
      ? translateForEngine(t, engine, translationKey, opt.label)
      : opt.label
    return {
      value: String(opt.value),
      label: prefixValue ? `${opt.value} - ${label}` : label
    }
  })
}

function toBitmaskFlags(
  def: EngineBitmaskDefinition | undefined,
  engine?: string,
  bitmaskKey?: string,
  t?: TFunction
): BitmaskFlag[] {
  if (!def) return []
  return def.flags.map((flag: EngineBitmaskFlag) => {
    const labelKey = flag.labelKey ?? (bitmaskKey ? `enums.${bitmaskKey}.${flag.name}` : undefined)
    const label = t && labelKey
      ? translateForEngine(t, engine, labelKey, flag.label)
      : flag.label
    const fallbackDesc = flag.description ?? flag.name
    const descKey = flag.descriptionKey ?? (bitmaskKey ? `flagDescriptions.${bitmaskKey}.${flag.name}` : undefined)
    const description = t && descKey
      ? translateForEngine(t, engine, descKey, fallbackDesc)
      : fallbackDesc
    return {
      value: flag.bit >= 31 ? 2 ** flag.bit : (1 << flag.bit) >>> 0,
      label,
      description
    }
  })
}

function buildResolved(
  merged: EngineDefinitions,
  engine?: string,
  t?: TFunction
): ResolvedEngineDefinitions {
  return {
    raw: merged,
    enumOptions(key, options) {
      const list = merged.enums?.[key] ?? []
      return toSelectOptions(list, options?.prefixValue ?? true, engine, key, t)
    },
    hierarchicalOptions(key, parentValue, options) {
      const def = merged.hierarchicalEnums?.[key]
      if (!def) return []
      const map = 'options' in def && typeof (def as EngineHierarchicalEnumDefinition).options === 'object'
        ? (def as EngineHierarchicalEnumDefinition).options
        : (def as Record<string, EngineEnumOption[]>)
      const list = map[String(parentValue)] ?? []
      return toSelectOptions(list, options?.prefixValue ?? true, engine, `${key}.${parentValue}`, t)
    },
    bitmaskFlags(key) {
      return toBitmaskFlags(merged.bitmasks?.[key], engine, key, t)
    }
  }
}

export function resolveEngineDefinitions(engine: string, t?: TFunction): ResolvedEngineDefinitions {
  const spec = getEngineSpec(engine)
  // Definitions arrive already resolved against the shared base catalog
  // from the backend (`list_engine_specs`); direct registrations use theirs as-is.
  const merged: EngineDefinitions = spec?.definitions ?? {}
  const resolvedT = t ?? (i18n.isInitialized ? i18n.t.bind(i18n) : undefined)
  return buildResolved(merged, spec?.id ?? engine, resolvedT)
}

export function useEngineDefinitions(engine: string): ResolvedEngineDefinitions {
  useSyncExternalStore(subscribeEngines, getEnginesVersion, getEnginesVersion)
  const { t } = useTranslation()
  return resolveEngineDefinitions(engine, t)
}
