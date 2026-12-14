import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { ReactComponent as LinkSvg } from '#/assets/link.svg'
import { ReactComponent as ChevronDownIcon } from '#/assets/chevron-down.svg'
import { Spinner } from '#/components/Spinner'
import { Scrollable } from '#/components/Scrollable'
import { ReactComponent as QuestionIcon } from '#/assets/question.svg'
import { RefreshButton } from '#/components/RefreshButton'
import { ReactComponent as WarningIcon } from '#/assets/warning.svg'
import { Popover } from '#/components/Popover'
import { ItemTooltip } from '#/components/ItemTooltip'
import { NumberField } from '#/components/NumberField'
import { cn } from '#/utils/cn'
import { DEFAULT_ENGINE, iconBuildForEngine, normalizeEngine } from '#/engines'
import { loadIcons, resolveItemIconUrl } from '#/utils/item-icons'
import { qualityColorFromValue } from '#/utils/item-quality'
import { lookupEntryFrom } from '#/utils/entry-lookup'
import { parseWowColorName } from '#/utils/wow-color'
import { useActiveConnection } from '#/state/connection'
import {
  __invalidateReferencePreview,
  fetchReferencePreview,
  type ReferencePreview
} from '#/utils/reference-preview'

type PreviewState =
  | { status: 'idle' }
  | { status: 'loading', entry: number }
  | { status: 'found', entry: number, preview: ReferencePreview }
  | { status: 'missing', entry: number }
  | { status: 'error', entry: number }

function LinkIcon({ className }: { className?: string }) {
  return <LinkSvg className={className} aria-hidden="true" />
}

function SpinnerIcon({ className }: { className?: string }) {
  return <Spinner className={cn('animate-spin', className)} />
}

function useReferencePreviewState(targetEntry: number | null) {
  const activeConnection = useActiveConnection()
  const engine = normalizeEngine(activeConnection.engine ?? DEFAULT_ENGINE)
  const [state, setState] = useState<PreviewState>({ status: 'idle' })
  const [nonce, setNonce] = useState(0)

  useEffect(() => {
    let cancelled = false
    const timer = window.setTimeout(
      () => {
        if (cancelled) return
        if (targetEntry === null) {
          setState({ status: 'idle' })
          return
        }
        setState({ status: 'loading', entry: targetEntry })
        fetchReferencePreview(engine, targetEntry)
          .then((result) => {
            if (cancelled) return
            if (result === 'missing') {
              setState({ status: 'missing', entry: targetEntry })
            } else {
              setState({ status: 'found', entry: targetEntry, preview: result })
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
  }, [engine, targetEntry, nonce])

  const stateView: PreviewState = targetEntry === null
    ? { status: 'idle' }
    : state.status === 'idle' || state.entry !== targetEntry
      ? { status: 'loading', entry: targetEntry }
      : state

  const refresh = () => {
    if (targetEntry === null) return
    __invalidateReferencePreview(engine, targetEntry)
    setNonce((n) => n + 1)
  }

  return { engine, stateView, refresh }
}

function ReferencePreviewContent({
  engine,
  targetEntry,
  stateView,
  refresh
}: {
  engine: ReturnType<typeof normalizeEngine>
  targetEntry: number | null
  stateView: PreviewState
  refresh: () => void
}) {
  const { t } = useTranslation()
  const found = stateView.status === 'found' ? stateView.preview : null

  const displayIdsKey = found
    ? [...new Set(Object.values(found.items).map((item) => item.displayId).filter((id) => id > 0))].join(',')
    : ''

  const [iconUrls, setIconUrls] = useState<Record<number, string>>({})

  useEffect(() => {
    if (!displayIdsKey) return undefined
    let alive = true
    const build = iconBuildForEngine(engine)
    const displayIds = displayIdsKey.split(',').map(Number)
    loadIcons(build, displayIds)
      .then((urls) => {
        if (alive) setIconUrls(urls)
      })
      .catch(() => undefined)
    return () => {
      alive = false
    }
  }, [engine, displayIdsKey])

  if (stateView.status === 'idle') {
    return (
      <div className="flex flex-col items-center gap-2 p-5 text-center">
        <LinkIcon className="size-7 text-text-muted" />
        <p className="text-body font-medium text-text-secondary">
          {t('common.referenceEntry.emptyPrompt')}
        </p>
      </div>
    )
  }

  if (stateView.status === 'loading') {
    return (
      <div className="flex items-center justify-center gap-2 p-6 text-body text-text-muted">
        <SpinnerIcon className="size-4" />
        {t('common.referenceEntry.loading')}
      </div>
    )
  }

  if (stateView.status === 'error') {
    return (
      <div className="flex flex-col items-center gap-2 p-5 text-center">
        <WarningIcon className="size-7 text-amber-400" />
        <p className="text-body font-semibold text-(--color-workbench-foreground)">{t('common.referenceEntry.errorTitle')}</p>
        <p className="max-w-56 text-[11.5px] text-text-secondary">{t('common.referenceEntry.errorHint')}</p>
        <RefreshButton
          refreshing={false}
          onRefresh={refresh}
          className="mt-1 flex h-7 items-center gap-1.5 rounded-md px-2 text-label text-accent transition-colors hover:bg-(--button-ghost-hover-background)"
          iconClassName="size-3.5"
        >
          {t('common.referenceEntry.retry')}
        </RefreshButton>
      </div>
    )
  }

  if (stateView.status === 'missing') {
    return (
      <div className="flex flex-col items-center gap-2 p-5 text-center">
        <QuestionIcon className="size-7 text-red-400" />
        <p className="text-body font-semibold text-(--color-workbench-foreground)">
          {t('common.referenceEntry.notFoundTitle', { entry: targetEntry })}
        </p>
        <p className="text-label leading-snug text-text-secondary">
          {t('common.referenceEntry.notFoundBefore')}
          {' '}
          <code className="font-mono">reference_loot_template</code>
          {' '}
          {t('common.referenceEntry.notFoundAfter')}
        </p>
        <RefreshButton
          refreshing={false}
          onRefresh={refresh}
          className="mt-1 flex h-7 items-center gap-1.5 rounded-md px-2 text-label text-text-muted transition-colors hover:bg-(--button-ghost-hover-background) hover:text-(--color-workbench-foreground)"
          iconClassName="size-3.5"
        >
          {t('common.referenceEntry.refresh')}
        </RefreshButton>
      </div>
    )
  }

  if (!found) return null

  return (
    <div>
      <div className="flex items-center gap-3 p-3">
        <span className="flex size-12 shrink-0 items-center justify-center rounded-md border border-(--input-border-color) bg-(--input-background) text-accent">
          <LinkIcon className="size-6" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[14px] leading-snug font-semibold">
            {t('common.referenceEntry.heading')}
            {' '}
            <span className="font-mono tabular-nums">{found.entry}</span>
          </p>
          <p className="mt-0.5 text-label text-text-muted">
            {t('common.referenceEntry.itemCount', { count: found.rows.length })}
            {' '}
            · groupId
            {' '}
            {[...new Set(found.rows.map((row) => row.groupId))].join(', ') || '—'}
          </p>
        </div>
        <RefreshButton
          aria-label={t('common.referenceEntry.refreshAria')}
          refreshing={false}
          title={t('common.referenceEntry.refresh')}
          onRefresh={refresh}
          className="flex size-8 shrink-0 items-center justify-center rounded-md text-text-muted transition-colors hover:bg-(--button-ghost-hover-background) hover:text-(--color-workbench-foreground)"
          iconClassName="size-4"
        />
      </div>
      <Scrollable className="max-h-72 border-t border-(--input-border-color)">
        <div className="py-1 pr-4 pl-1">
          {found.rows.map((row, index) => {
            const mini = row.item > 0 ? found.items[String(row.item)] : undefined
            const parsed = mini?.name ? parseWowColorName(mini.name) : null
            const text = parsed?.text?.trim() || (row.item > 0 ? `Item ${row.item}` : '—')
            const color = parsed?.color ?? (mini ? qualityColorFromValue(mini.quality) : undefined)
            const icon = mini ? iconUrls[mini.displayId] : undefined
            return (
              // eslint-disable-next-line @eslint-react/no-array-index-key -- duplicate loot rows possible; index disambiguates
              <div key={`${row.item}-${index}`} className="flex items-center gap-2 border-b border-[color-mix(in_srgb,var(--input-border-color)_55%,transparent)] px-2.5 py-1.5 last:border-0">
                <ItemTooltip entry={row.item > 0 ? row.item : null}>
                  <span className="flex size-7 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-[4px] border border-(--input-border-color) bg-(--input-background) text-text-muted">
                    <img src={resolveItemIconUrl(icon)} alt="" aria-hidden="true" width={28} height={28} draggable={false} className="size-full object-cover" />
                  </span>
                </ItemTooltip>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[12.5px] font-medium" style={{ color }} title={text}>
                    {text}
                  </p>
                  {row.comment && row.comment !== text && (
                    <p className="truncate text-[10.5px] text-text-muted" title={row.comment}>
                      {row.comment}
                    </p>
                  )}
                </div>
                <div className="shrink-0 text-right">
                  <p className="font-mono text-label text-(--color-workbench-foreground) tabular-nums">
                    {row.chance}
                    %
                  </p>
                  <p className="font-mono text-[10.5px] text-text-muted tabular-nums">
                    ×
                    {row.minCount}
                    –
                    {row.maxCount}
                  </p>
                </div>
              </div>
            )
          })}
        </div>
      </Scrollable>
    </div>
  )
}

export type ReferenceEntryFieldProps = {
  value: string
  onChange: (value: string) => void
  ariaLabel?: string
  className?: string
  disabled?: boolean
}

export function ReferenceEntryField({
  value,
  onChange,
  ariaLabel = 'Reference',
  className,
  disabled = false
}: ReferenceEntryFieldProps) {
  const { t } = useTranslation()
  const entry = lookupEntryFrom(value)
  const targetEntry = entry !== null && entry > 0 ? entry : null
  const { engine, stateView, refresh } = useReferencePreviewState(targetEntry)

  const dotColor = stateView.status === 'found'
    ? '#22C55E'
    : stateView.status === 'missing'
      ? '#EF4444'
      : stateView.status === 'loading'
        ? '#F59E0B'
        : null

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
        <Popover.Root>
          <Popover.Trigger
            type="button"
            disabled={disabled}
            aria-label={t('common.referenceEntry.viewDetails')}
            className="flex size-7 items-center justify-center rounded-control text-text-muted transition-colors outline-none hover:bg-(--button-ghost-hover-background) hover:text-(--color-workbench-foreground) focus-visible:ring-2 focus-visible:ring-accent/40"
          >
            <span className="relative flex size-6 items-center justify-center rounded-[4px] border border-(--input-border-color) bg-(--input-background)">
              {stateView.status === 'loading'
                ? <SpinnerIcon className="size-3.5" />
                : <LinkIcon className="size-4" />}
            </span>
            {dotColor && (
              <span
                aria-hidden="true"
                className={cn('absolute -top-1 -right-1 size-2.5 rounded-full ring-2 ring-(--input-background)', stateView.status === 'loading' && 'animate-pulse')}
                style={{ backgroundColor: dotColor }}
              />
            )}
          </Popover.Trigger>
          <Popover.Content side="bottom" align="start" sideOffset={6} className="w-md max-w-[calc(100vw-2rem)] overflow-hidden p-0">
            <ReferencePreviewContent engine={engine} targetEntry={targetEntry} stateView={stateView} refresh={refresh} />
          </Popover.Content>
        </Popover.Root>
      )}
    />
  )
}

export function ReferenceValuePopover({ value }: { value: string }) {
  const { t } = useTranslation()
  const activeConnection = useActiveConnection()
  const engine = normalizeEngine(activeConnection.engine ?? DEFAULT_ENGINE)
  const [opened, setOpened] = useState(false)
  const entry = lookupEntryFrom(value)
  const targetEntry = opened && entry !== null && entry > 0 ? entry : null
  const { stateView, refresh } = useReferencePreviewState(targetEntry)

  return (
    <Popover.Root onOpenChange={(open) => { if (open) setOpened(true) }}>
      <Popover.Trigger
        type="button"
        aria-label={t('common.referenceEntry.viewReference', { value })}
        className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 font-mono text-label text-accent tabular-nums transition-colors hover:bg-(--button-ghost-hover-background) focus-visible:ring-2 focus-visible:ring-accent/40 focus-visible:outline-none"
      >
        {value}
        <ChevronDownIcon className="size-3 text-text-muted" />
      </Popover.Trigger>
      <Popover.Content side="bottom" align="start" sideOffset={6} className="w-md max-w-[calc(100vw-2rem)] overflow-hidden p-0">
        <ReferencePreviewContent engine={engine} targetEntry={targetEntry} stateView={stateView} refresh={refresh} />
      </Popover.Content>
    </Popover.Root>
  )
}
