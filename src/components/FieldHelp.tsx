import { useTranslation } from 'react-i18next'

import { ReactComponent as FieldHelpInfoSvg } from '#/assets/info.svg'
import { Tooltip } from '#/components/Tooltip'
import { resolveEngineObject } from '#/engines'
import { useActiveConnection } from '#/state/connection'
import { cn } from '#/utils/cn'

export type FieldHelpValue = {
  value: string
  label: string
  description?: string
}

export type FieldHelpEntry = {
  title: string
  description?: string
  values?: ReadonlyArray<FieldHelpValue>
  notes?: ReadonlyArray<string>
}

export type FieldHelpProps = {
  id: string
  engine?: string
  className?: string
  side?: 'top' | 'right' | 'bottom' | 'left'
}

function InfoIcon({ className }: { className?: string }) {
  return <FieldHelpInfoSvg className={className} aria-hidden="true" />
}

function resolveFieldHelpEntry(
  t: ReturnType<typeof useTranslation>['t'],
  id: string,
  engine?: string | null
): FieldHelpEntry | null {
  const candidates = [id]
  const stripped = id.replace(/_?\d+$/, '')
  if (stripped && stripped !== id) {
    candidates.push(stripped)
  }
  for (const candidate of candidates) {
    const entry = resolveEngineObject<FieldHelpEntry>(t, engine, `fieldHelp.${candidate}`)
    if (entry && typeof entry.title === 'string') {
      return entry
    }
  }
  return null
}

export function useFieldHelpEntry(id: string, engineProp?: string | null) {
  const { t } = useTranslation()
  const activeConnection = useActiveConnection()
  const engine = engineProp ?? activeConnection?.engine ?? null
  return resolveFieldHelpEntry(t, id, engine)
}

function FieldHelpContent({ entry }: { entry: FieldHelpEntry }) {
  return (
    <>
      <p className="text-body font-semibold text-(--color-workbench-foreground)">{entry.title}</p>
      {entry.description && (
        <p className="mt-1 text-label leading-snug text-text-secondary">{entry.description}</p>
      )}
      {Array.isArray(entry.values) && entry.values.length > 0 && (
        <ul className="mt-2 space-y-1 border-t border-(--input-border-color) pt-2">
          {entry.values.map((value) => (
            <li key={value.value} className="flex items-baseline gap-2 text-label">
              <span className="font-mono text-accent tabular-nums">{value.value}</span>
              <span className="font-medium text-(--color-workbench-foreground)">{value.label}</span>
              {value.description && (
                <span className="text-text-muted">
                  —
                  {' '}
                  {value.description}
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
      {Array.isArray(entry.notes) && entry.notes.length > 0 && (
        <ul className="mt-2 space-y-1 border-t border-(--input-border-color) pt-2">
          {entry.notes.map((note) => (
            <li key={note} className="text-[11.5px] leading-snug text-text-muted">
              <span aria-hidden="true" className="mr-1.5 text-accent">•</span>
              {note}
            </li>
          ))}
        </ul>
      )}
    </>
  )
}

const fieldHelpContentClassName
  = 'w-80 max-w-[90vw] rounded-lg border border-(--input-border-color) bg-(--input-background) p-3 text-left shadow-(--shadow-menu) outline-hidden'

export function FieldHelp({ id, engine: engineProp, className, side = 'top' }: FieldHelpProps) {
  const { t } = useTranslation()
  const entry = useFieldHelpEntry(id, engineProp)

  if (!entry) return null

  return (
    <Tooltip.Root delayDuration={150}>
      <Tooltip.Trigger
        className={cn(
          'inline-flex size-4 shrink-0 cursor-default items-center justify-center rounded-full text-text-subtle transition-colors outline-none hover:text-accent focus-visible:ring-2 focus-visible:ring-accent/40',
          className
        )}
        aria-label={t('common.fieldHelpLabel', { field: entry.title, defaultValue: `Info: ${entry.title}` })}
      >
        <InfoIcon className="size-3.5" />
      </Tooltip.Trigger>
      <Tooltip.Content
        side={side}
        align="start"
        sideOffset={6}
        className={fieldHelpContentClassName}
      >
        <FieldHelpContent entry={entry} />
        <Tooltip.Arrow />
      </Tooltip.Content>
    </Tooltip.Root>
  )
}

export type FieldHelpLabelProps = {
  id: string
  engine?: string
  side?: 'top' | 'right' | 'bottom' | 'left'
  children: React.ReactNode
  className?: string
}

/**
 * Label-integrated help: the help tooltip opens on hover/focus of the label
 * text itself (dotted underline), replacing the repeated info icon.
 */
export function FieldHelpLabel({ id, engine: engineProp, side = 'top', children, className }: FieldHelpLabelProps) {
  const entry = useFieldHelpEntry(id, engineProp)

  if (!entry) return <>{children}</>

  return (
    <Tooltip.Root delayDuration={150}>
      <Tooltip.Trigger
        asChild
        className={cn(
          'cursor-default rounded-sm decoration-dotted underline-offset-2 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-accent/40',
          className
        )}
      >
        <span tabIndex={0}>{children}</span>
      </Tooltip.Trigger>
      <Tooltip.Content
        side={side}
        align="start"
        sideOffset={6}
        className={fieldHelpContentClassName}
      >
        <FieldHelpContent entry={entry} />
        <Tooltip.Arrow />
      </Tooltip.Content>
    </Tooltip.Root>
  )
}
