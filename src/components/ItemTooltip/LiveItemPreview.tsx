import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { DEFAULT_ENGINE, normalizeEngine } from '#/engines'
import { useActiveConnection } from '#/state/connection'
import { useDatabaseMutationRevision } from '#/state/database-mutations'
import { formatItemTooltipData, resolveTooltipDetails, type ItemTooltipData } from '#/utils/item-tooltip-data'

import { ItemTooltipContent } from './ItemTooltipContent'

export type LiveItemPreviewProps = {
  /** Live form record (lowercase form keys, as stored in editor state). */
  itemData: Record<string, string | undefined>
}

/**
 * Static, always-visible version of the in-game item tooltip, updated from
 * the editor form on every keystroke. The synchronous format renders
 * immediately; async detail resolution (spell names, set pieces…) enriches
 * it in place when the lookups land.
 */
export function LiveItemPreview({ itemData }: LiveItemPreviewProps) {
  const active = useActiveConnection()
  const engine = normalizeEngine(active?.engine ?? DEFAULT_ENGINE)
  const { i18n: reactiveI18n } = useTranslation()
  const lang = reactiveI18n?.language
  const mutationRevision = useDatabaseMutationRevision()

  const serialized = JSON.stringify(itemData)
  const baseData = useMemo(
    () => formatItemTooltipData(JSON.parse(serialized) as Record<string, string | undefined>, engine),
    [serialized, engine]
  )

  const resolveKey = `${engine}:${lang ?? ''}:${mutationRevision}:${serialized}`
  const [resolved, setResolved] = useState<{ key: string, data: ItemTooltipData } | null>(null)

  useEffect(() => {
    let cancelled = false
    let release: (() => void) | undefined
    void resolveTooltipDetails(engine, baseData, lang)
      .then(({ data, release: rel }) => {
        release = rel
        if (cancelled) {
          rel()
          return
        }
        setResolved({ key: resolveKey, data: { ...data } })
      })
      .catch(() => {})
    return () => {
      cancelled = true
      release?.()
    }
  }, [baseData, engine, lang, resolveKey])

  const displayData = resolved?.key === resolveKey ? resolved.data : baseData

  return <ItemTooltipContent data={displayData} />
}
