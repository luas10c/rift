import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Spinner } from '#/components/Spinner'
import { NumberField } from '#/components/NumberField'
import { SpellTooltip } from '#/components/SpellTooltip'
import { DEFAULT_ENGINE, normalizeEngine } from '#/engines'
import { i18n } from '#/i18n'
import { useActiveConnection } from '#/state/connection'
import { cn } from '#/utils/cn'
import { lookupEntryFrom } from '#/utils/entry-lookup'
import { resolveItemIconUrl } from '#/utils/item-icons'
import { acquireSpellPreview, type FoundSpellPreview } from '#/utils/spell-preview'

export type SpellIdFieldProps = {
  value: string
  onChange: (value: string) => void
  ariaLabel?: string
  className?: string
  disabled?: boolean
  /** Narrow input sized for an ID number instead of stretching to fill its column. */
  compact?: boolean
}

type PreviewState =
  | { status: 'idle' }
  | { status: 'loading', spellId: number }
  | { status: 'found', spellId: number, spell: FoundSpellPreview }
  | { status: 'missing', spellId: number }
  | { status: 'error', spellId: number }

function SpinnerIcon({ className }: { className?: string }) {
  return <Spinner className={cn('animate-spin', className)} />
}

export function SpellIdField({
  value,
  onChange,
  ariaLabel = 'SpellID',
  className,
  disabled = false,
  compact = false
}: SpellIdFieldProps) {
  const activeConnection = useActiveConnection()
  const engine = normalizeEngine(activeConnection.engine ?? DEFAULT_ENGINE)
  const { t, i18n: reactiveI18n } = useTranslation()
  const lang = reactiveI18n?.language ?? i18n?.language

  const spellId = lookupEntryFrom(value)
  const previewable = spellId !== null && spellId > 0
  const targetSpellId = previewable ? spellId : null

  const [state, setState] = useState<PreviewState>({ status: 'idle' })

  useEffect(() => {
    let cancelled = false
    let release: (() => void) | undefined
    const timer = window.setTimeout(
      () => {
        if (cancelled) return
        if (targetSpellId === null) {
          setState({ status: 'idle' })
          return
        }
        setState({ status: 'loading', spellId: targetSpellId })
        acquireSpellPreview(engine, targetSpellId, lang)
          .then(({ spell, release: rel }) => {
            release = rel
            if (cancelled) {
              rel()
              return
            }
            if (spell === null) {
              setState({ status: 'missing', spellId: targetSpellId })
            } else {
              setState({ status: 'found', spellId: targetSpellId, spell })
            }
          })
          .catch(() => {
            if (!cancelled) setState({ status: 'error', spellId: targetSpellId })
          })
      },
      targetSpellId === null ? 0 : 200
    )
    return () => {
      cancelled = true
      window.clearTimeout(timer)
      release?.()
    }
  }, [engine, targetSpellId, lang])

  const stateView: PreviewState = targetSpellId === null
    ? { status: 'idle' }
    : state.status === 'idle' || state.spellId !== targetSpellId
      ? { status: 'loading', spellId: targetSpellId }
      : state

  const found = stateView.status === 'found' ? stateView.spell : null

  const dotColor = stateView.status === 'found'
    ? '#38BDF8'
    : stateView.status === 'missing'
      ? '#EF4444'
      : stateView.status === 'loading'
        ? '#F59E0B'
        : null

  const fallbackTitle = stateView.status === 'missing'
    ? t('spellTooltip.notFound', {
        id: targetSpellId,
        defaultValue: `Spell #${targetSpellId} not found in DBC/database`
      })
    : stateView.status === 'error'
      ? t('spellTooltip.lookupError', { defaultValue: 'Could not look up spell' })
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
      className={cn('h-8 w-full tabular-nums', className)}
      inputClassName={compact ? 'font-mono flex-none w-20' : 'font-mono'}
      startSlot={(
        <SpellTooltip spell={found} loading={stateView.status === 'loading'} disabled={disabled || (!found && stateView.status !== 'loading')}>
          <span
            title={fallbackTitle}
            className="relative flex size-6 cursor-default items-center justify-center overflow-hidden rounded border border-(--input-border-color) bg-(--input-background)"
          >
            {stateView.status === 'loading'
              ? <SpinnerIcon className="size-3.5" />
              : (
                  <img
                    src={resolveItemIconUrl(found?.iconUrl)}
                    alt=""
                    width={24}
                    height={24}
                    draggable={false}
                    className="size-full object-cover"
                  />
                )}
            {dotColor && (
              <span
                aria-hidden="true"
                className={cn(
                  'absolute top-0 right-0 size-2 rounded-full ring-1 ring-(--input-background)',
                  stateView.status === 'loading' && 'animate-pulse'
                )}
                style={{ backgroundColor: dotColor }}
              />
            )}
          </span>
        </SpellTooltip>
      )}
    />
  )
}
