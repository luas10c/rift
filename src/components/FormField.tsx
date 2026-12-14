import type { CSSProperties, ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { ReactComponent as RestoreIcon } from '#/assets/restore.svg'
import { FieldHelpLabel } from '#/components/FieldHelp'
import { cn } from '#/utils/cn'

export type FormFieldProps = {
  /** Friendly label (i18n). The DB column name is shown separately in mono. */
  label: string
  /** DB column name, e.g. `DisplayID`, shown in mono when `showColumnNames` is on. */
  columnName?: string
  showColumnNames?: boolean
  /** Field-help entry id; help opens on hover/focus of the label (no icon). */
  helpId?: string
  htmlFor?: string
  /** Value differs from the loaded snapshot: blue bar + revert affordance. */
  dirty?: boolean
  /** Snapshot value, shown in the revert tooltip / aria-label. */
  originalValue?: string | null
  onRevert?: () => void
  /** Current value equals the schema default: render dimmed. */
  isDefaultValue?: boolean
  /** Legend for the default (e.g. "None"), shown discreetly next to the label. */
  defaultHint?: string
  /** Extra control rendered at the right end of the label row (e.g. bitmask presets). */
  labelAction?: ReactNode
  className?: string
  children: ReactNode
}

export function FormField({
  label,
  columnName,
  showColumnNames = false,
  helpId,
  htmlFor,
  dirty = false,
  originalValue = null,
  onRevert,
  isDefaultValue = false,
  defaultHint,
  labelAction,
  className,
  children
}: FormFieldProps) {
  const { t } = useTranslation()
  const revertLabel = originalValue !== null && originalValue !== ''
    ? `${t('form.revertField')} — ${t('form.originalValue', { value: originalValue })}`
    : t('form.revertField')

  const labelText = (
    <>
      {label}
      {dirty && (
        <span className="sr-only">
          {' '}
          (
          {t('form.changed')}
          )
        </span>
      )}
    </>
  )

  return (
    <div
      data-field=""
      data-dirty={dirty || undefined}
      style={isDefaultValue ? ({ '--input-foreground': 'var(--color-fg-disabled)' } as CSSProperties) : undefined}
      className={cn('relative min-w-0', dirty && 'pl-2.5', className)}
    >
      {dirty && (
        <span
          aria-hidden="true"
          title={originalValue ? t('form.originalValue', { value: originalValue }) : undefined}
          className="absolute inset-y-0 left-0 w-[3px] rounded-full bg-changed"
        />
      )}
      <div className="mb-1 flex h-4 items-center gap-1.5">
        <label htmlFor={htmlFor} className="cursor-default text-label font-medium text-fg-secondary select-none">
          {helpId ? <FieldHelpLabel id={helpId}>{labelText}</FieldHelpLabel> : labelText}
        </label>
        {showColumnNames && columnName && (
          <code className="font-mono text-caption text-fg-disabled select-text">{columnName}</code>
        )}
        {isDefaultValue && defaultHint && (
          <span className="text-caption text-fg-disabled">{defaultHint}</span>
        )}
        <span className="flex-1" />
        {labelAction}
        {dirty && onRevert && (
          <button
            type="button"
            onClick={onRevert}
            aria-label={revertLabel}
            title={revertLabel}
            className="flex size-4 shrink-0 cursor-pointer items-center justify-center rounded-sm text-changed transition-colors outline-none hover:bg-surface-elevated focus-visible:ring-2 focus-visible:ring-accent/40"
          >
            <RestoreIcon className="size-3" aria-hidden="true" />
          </button>
        )}
      </div>
      {children}
    </div>
  )
}
