import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Spinner } from '#/components/Spinner'
import { ItemTooltip } from '#/components/ItemTooltip'
import { NumberField } from '#/components/NumberField'
import { cn } from '#/utils/cn'
import { DEFAULT_ENGINE, iconBuildForEngine, normalizeEngine } from '#/engines'
import { loadIcons, resolveItemIconUrl } from '#/utils/item-icons'
import { qualityColorFromValue } from '#/utils/item-quality'
import { lookupEntryFrom } from '#/utils/entry-lookup'
import { useActiveConnection } from '#/state/connection'
import { fetchItemPreview, type FoundItemPreview } from '#/utils/item-preview'

export type ItemEntryFieldProps = {
  value: string
  onChange: (value: string) => void
  ariaLabel?: string
  className?: string
  disabled?: boolean
}

type PreviewState =
  | { status: 'idle' }
  | { status: 'loading', entry: number }
  | { status: 'found', entry: number, item: FoundItemPreview }
  | { status: 'missing', entry: number }
  | { status: 'error', entry: number }

function SpinnerIcon({ className }: { className?: string }) {
  return <Spinner className={cn('animate-spin', className)} />
}

export function ItemEntryField({
  value,
  onChange,
  ariaLabel = 'Item',
  className,
  disabled = false
}: ItemEntryFieldProps) {
  const { t } = useTranslation()
  const activeConnection = useActiveConnection()
  const engine = normalizeEngine(activeConnection.engine ?? DEFAULT_ENGINE)

  const entry = lookupEntryFrom(value)
  const previewable = entry !== null && entry > 0

  const [state, setState] = useState<PreviewState>({ status: 'idle' })
  const [iconUrl, setIconUrl] = useState<string | null>(null)

  const targetEntry = previewable ? entry : null

  useEffect(() => {
    let cancelled = false
    const timer = window.setTimeout(
      () => {
        if (cancelled) return
        setIconUrl(null)
        if (targetEntry === null) {
          setState({ status: 'idle' })
          return
        }
        setState({ status: 'loading', entry: targetEntry })
        fetchItemPreview(engine, targetEntry)
          .then((result) => {
            if (cancelled) return
            if (result === 'missing') {
              setState({ status: 'missing', entry: targetEntry })
            } else {
              setState({ status: 'found', entry: targetEntry, item: result })
            }
          })
          .catch(() => {
            if (!cancelled) setState({ status: 'error', entry: targetEntry })
          })
      },
      targetEntry === null ? 0 : 200
    )
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [engine, targetEntry])

  const stateView: PreviewState = targetEntry === null
    ? { status: 'idle' }
    : state.status === 'idle' || state.entry !== targetEntry
      ? { status: 'loading', entry: targetEntry }
      : state

  const found = stateView.status === 'found' ? stateView.item : null
  const foundDisplayId = found?.displayId ?? 0

  useEffect(() => {
    if (foundDisplayId <= 0) return
    let alive = true
    const build = iconBuildForEngine(engine)
    loadIcons(build, [foundDisplayId])
      .then((urls) => {
        if (alive) setIconUrl(urls[foundDisplayId] ?? null)
      })
      .catch(() => undefined)
    return () => {
      alive = false
    }
  }, [engine, foundDisplayId])

  const dotColor = stateView.status === 'found'
    ? qualityColorFromValue(stateView.item.quality)
    : stateView.status === 'missing'
      ? '#EF4444'
      : stateView.status === 'loading'
        ? '#F59E0B'
        : null

  const fallbackTitle = stateView.status === 'missing'
    ? t('itemTooltip.notFound', {
        id: targetEntry,
        defaultValue: `Item #${targetEntry} not found in item_template`
      })
    : stateView.status === 'error'
      ? t('itemTooltip.lookupError', { defaultValue: 'Could not look up item in database' })
      : undefined

  return (
    <NumberField
      stepper={false}
      min={0}
      step={1}
      placeholder="0"
      value={value}
      disabled={disabled}
      aria-label={ariaLabel}
      onChange={(event) => onChange(event.target.value)}
      className={cn('tabular-nums', className)}
      inputClassName="font-mono"
      startSlot={(
        <ItemTooltip entry={found ? found.entry : null} disabled={disabled || !found}>
          <span
            title={fallbackTitle}
            className="relative flex size-6 cursor-default items-center justify-center overflow-hidden rounded-[4px] border border-(--input-border-color) bg-(--input-background)"
          >
            {stateView.status === 'loading'
              ? <SpinnerIcon className="size-3.5" />
              : (<img src={resolveItemIconUrl(iconUrl)} alt="" width={24} height={24} draggable={false} className="size-full object-cover" />)}
            {dotColor && (
              <span
                aria-hidden="true"
                className={cn('absolute top-0 right-0 size-2 rounded-full ring-1 ring-(--input-background)', stateView.status === 'loading' && 'animate-pulse')}
                style={{ backgroundColor: dotColor }}
              />
            )}
          </span>
        </ItemTooltip>
      )}
    />
  )
}
