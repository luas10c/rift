import type { ReactNode } from 'react'

import { ReactComponent as InfoIcon } from '#/assets/info.svg'
import { ReactComponent as WarningCircleIcon } from '#/assets/warning-circle.svg'
import { cn } from '#/utils/cn'

/**
 * Shared building blocks for the Settings screen. Every section row, toggle,
 * segmented control and inline notice follows the same rhythm so a control
 * always sits next to the label that explains it.
 */

type SettingsRowProps = {
  title: string
  description?: string
  /** Secondary content rendered under the description (previews, hints). */
  meta?: ReactNode
  /** The control rendered on the trailing edge of the row. */
  children?: ReactNode
  disabled?: boolean
  className?: string
}

export function SettingsRow({
  title,
  description,
  meta,
  children,
  disabled = false,
  className
}: SettingsRowProps) {
  return (
    <div
      className={cn(
        'flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:gap-6',
        className
      )}
    >
      <div className={cn('min-w-0 flex-1', disabled && 'opacity-50')}>
        <p className="text-body font-medium text-(--color-workbench-foreground)">
          {title}
        </p>
        {description && (
          <p className="mt-1 max-w-md text-xs leading-relaxed text-text-muted">
            {description}
          </p>
        )}
        {meta && <div className="mt-3 max-w-md">{meta}</div>}
      </div>
      {children && (
        <div className={cn('shrink-0', disabled && 'opacity-50')}>
          {children}
        </div>
      )}
    </div>
  )
}

export type SegmentedOption<T extends string | number> = {
  value: T
  label: string
}

type SegmentedControlProps<T extends string | number> = {
  value: T
  options: Array<SegmentedOption<T>>
  onValueChange: (value: T) => void
  name: string
  legend: string
  disabled?: boolean
}

export function SegmentedControl<T extends string | number>({
  value,
  options,
  onValueChange,
  name,
  legend,
  disabled = false
}: SegmentedControlProps<T>) {
  return (
    <fieldset disabled={disabled} className="shrink-0 border-0 p-0">
      <legend className="sr-only">{legend}</legend>
      <div
        className={cn(
          'inline-flex max-w-full items-center gap-0.5 overflow-x-auto rounded-lg border border-(--input-border-color) bg-(--input-background) p-0.5',
          disabled && 'opacity-50'
        )}
      >
        {options.map((option) => {
          const active = value === option.value
          return (
            <label
              key={option.value}
              className={cn(
                'relative grid h-7 min-w-11 cursor-pointer place-items-center rounded-md px-2.5 text-xs font-medium tabular-nums transition-[background-color,color,box-shadow] duration-150 ease-out select-none has-focus-visible:ring-2 has-focus-visible:ring-accent/40',
                active
                  ? 'bg-card text-accent shadow-sm ring-1 ring-line'
                  : 'text-text-muted hover:text-(--color-workbench-foreground)'
              )}
            >
              <input
                type="radio"
                name={name}
                value={option.value}
                checked={active}
                onChange={() => onValueChange(option.value)}
                aria-label={option.label}
                className="sr-only"
              />
              {option.label}
            </label>
          )
        })}
      </div>
    </fieldset>
  )
}

export type StatusPillTone = 'accent' | 'success' | 'warning' | 'info' | 'muted' | 'danger'

const PILL_TONES: Record<StatusPillTone, string> = {
  accent: 'border-accent/35 bg-accent/12 text-accent',
  success: 'border-success/40 bg-success/10 text-success',
  warning: 'border-warning/40 bg-warning/10 text-warning',
  info: 'border-changed/40 bg-changed/10 text-changed',
  muted: 'border-line bg-(--input-background)/60 text-fg-secondary',
  danger: 'border-red-500/40 bg-red-500/10 text-red-400'
}

const DOT_TONES: Record<StatusPillTone, string> = {
  accent: 'bg-accent',
  success: 'bg-success',
  warning: 'bg-warning',
  info: 'bg-changed',
  muted: 'bg-fg-secondary',
  danger: 'bg-red-400'
}

type StatusPillProps = {
  tone: StatusPillTone
  pulse?: boolean
  icon?: ReactNode
  children: ReactNode
  className?: string
}

export function StatusPill({ tone, pulse = false, icon, children, className }: StatusPillProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-caption font-medium whitespace-nowrap',
        PILL_TONES[tone],
        className
      )}
    >
      {icon ?? (
        <span
          aria-hidden="true"
          className={cn('size-1.5 rounded-full', DOT_TONES[tone], pulse && 'motion-safe:animate-pulse')}
        />
      )}
      {children}
    </span>
  )
}

export type SettingsNoticeTone = 'info' | 'warning' | 'danger'

const NOTICE_TONES: Record<SettingsNoticeTone, string> = {
  info: 'border-(--input-border-color)/75 bg-(--input-background)/50 text-text-muted',
  warning: 'border-amber-500/35 bg-amber-500/10 text-amber-200',
  danger: 'border-red-500/40 bg-red-500/10 text-red-300'
}

type SettingsNoticeProps = {
  tone?: SettingsNoticeTone
  role?: 'alert' | 'status' | 'note'
  className?: string
  children: ReactNode
}

export function SettingsNotice({
  tone = 'info',
  role,
  className,
  children
}: SettingsNoticeProps) {
  const Icon = tone === 'info' ? InfoIcon : WarningCircleIcon
  return (
    <div
      role={role}
      className={cn(
        'flex items-start gap-2.5 rounded-lg border px-3.5 py-2.5 text-xs leading-relaxed',
        NOTICE_TONES[tone],
        className
      )}
    >
      <Icon className="mt-px size-4 shrink-0" aria-hidden="true" />
      <div className="min-w-0">{children}</div>
    </div>
  )
}
