import { useState, type ReactNode } from 'react'

import { ReactComponent as ChevronDownIcon } from '#/assets/chevron-down.svg'
import type { BitmaskFlag } from '#/components/BitmaskField'
import { BitmaskField } from '#/components/BitmaskField'
import { FieldHelpLabel } from '#/components/FieldHelp'
import { FormField } from '#/components/FormField'
import { NumberField } from '#/components/NumberField'
import { SelectField, type SelectFieldOption } from '#/components/SelectField'
import { TextField } from '#/components/TextField'
import { cn } from '#/utils/cn'

export const FIELD_LABEL_CLASS = 'mb-1 flex h-4 items-center gap-1.5 text-label font-medium text-fg-secondary select-none'

export type RawBitmaskDef = { bit: number, name: string }
export type BitmaskPresetDef = { id: string, label: string, mask: number }
export type BitmaskInput =
  | { flags: Array<BitmaskFlag>, presets?: ReadonlyArray<BitmaskPresetDef> }
  | { flags: ReadonlyArray<RawBitmaskDef>, presets?: ReadonlyArray<BitmaskPresetDef> }
  | ReadonlyArray<BitmaskFlag>
  | ReadonlyArray<RawBitmaskDef>

export function FieldLabelWithHelp({
  label,
  help,
  asElement = false
}: {
  label: string
  help?: string
  asElement?: boolean
}) {
  const inner = help
    ? <FieldHelpLabel id={help}><span className="truncate">{label}</span></FieldHelpLabel>
    : <span className="truncate">{label}</span>
  return asElement ? <label className={FIELD_LABEL_CLASS}>{inner}</label> : inner
}

export function EntitySection({
  title,
  className,
  children,
  collapsible = false,
  defaultOpen = true,
  open: openProp,
  onOpenChange,
  id
}: {
  title: string
  className?: string
  children: ReactNode
  collapsible?: boolean
  defaultOpen?: boolean
  open?: boolean
  onOpenChange?: (open: boolean) => void
  /** Anchor id for section-index navigation (scrollspy). */
  id?: string
}) {
  const [uncontrolledOpen, setUncontrolledOpen] = useState(defaultOpen)
  const open = openProp ?? uncontrolledOpen

  const setOpen = (next: boolean) => {
    if (openProp === undefined) setUncontrolledOpen(next)
    onOpenChange?.(next)
  }

  const heading = (
    <span className="text-caption font-semibold tracking-wider text-text-muted uppercase">
      {title}
    </span>
  )

  return (
    <section
      id={id}
      className={cn(
        'rounded-panel border border-line bg-surface p-4 shadow-sm',
        className
      )}
    >
      {collapsible
        ? (
            <h3 className="mb-3">
              <button
                type="button"
                aria-expanded={open}
                onClick={() => setOpen(!open)}
                className="flex w-full cursor-pointer items-center gap-1.5 rounded-sm text-left outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
              >
                <ChevronDownIcon
                  aria-hidden="true"
                  className={cn('size-4 shrink-0 text-fg-disabled transition-transform', !open && '-rotate-90')}
                />
                {heading}
              </button>
            </h3>
          )
        : <h3 className="mb-3">{heading}</h3>}
      {(!collapsible || open) && children}
    </section>
  )
}

export function toBitmaskFlags(
  defs: ReadonlyArray<RawBitmaskDef>,
  texts?: Record<string, string>,
  splitHyphen = false
): Array<BitmaskFlag> {
  return defs.map(({ bit, name }) => {
    if (splitHyphen) {
      const [head, ...rest] = name.split(' - ')
      return {
        label: head.trim(),
        value: 2 ** bit,
        description: rest.join(' - ').trim() || undefined
      }
    }
    return {
      label: name,
      value: 2 ** bit,
      description: texts?.[name] || undefined
    }
  })
}

export function resolveBitmaskFlags(
  flagsOrUI: BitmaskInput,
  options?: { texts?: Record<string, string>, splitHyphen?: boolean }
): Array<BitmaskFlag> {
  if ('flags' in flagsOrUI && Array.isArray(flagsOrUI.flags)) {
    const inner = flagsOrUI.flags
    if (inner.length > 0 && 'bit' in inner[0]) {
      return toBitmaskFlags(
        inner as unknown as ReadonlyArray<RawBitmaskDef>,
        options?.texts,
        options?.splitHyphen
      )
    }
    return inner as Array<BitmaskFlag>
  }
  if (Array.isArray(flagsOrUI) && flagsOrUI.length > 0 && 'bit' in flagsOrUI[0]) {
    return toBitmaskFlags(
      flagsOrUI as unknown as ReadonlyArray<RawBitmaskDef>,
      options?.texts,
      options?.splitHyphen
    )
  }
  return flagsOrUI as Array<BitmaskFlag>
}

export type EntityFieldHelperOptions = {
  form: Record<string, string>
  /**
   * Loaded snapshot. When provided, fields render through `FormField` with
   * dirty tracking (changed bar + revert to the snapshot value).
   */
  snapshot?: Record<string, string>
  updateField: (key: string, value: string) => void
  resolveMaskTexts?: (key: string) => Record<string, string> | undefined
  splitBitmaskHyphen?: boolean
  /** Localized clear label for bitmask presets (caller owns i18n). */
  clearLabel?: string
  showColumnNames?: boolean
  /** Schema defaults per form key; matching values render dimmed. */
  defaultValues?: Record<string, string>
  defaultHints?: Record<string, string>
  /** Engine-driven visibility: fields returning false are omitted entirely. */
  isFieldVisible?: (key: string) => boolean
  /** Maps a form key to its DB column name for the mono column-name hint. */
  columnNameForKey?: (key: string) => string
}

export function createEntityFieldHelpers({
  form,
  snapshot,
  updateField,
  resolveMaskTexts,
  splitBitmaskHyphen = false,
  clearLabel,
  showColumnNames = false,
  defaultValues,
  defaultHints,
  isFieldVisible,
  columnNameForKey
}: EntityFieldHelperOptions) {
  const wrap = (
    key: string,
    label: string,
    help: string | undefined,
    cols: number,
    control: ReactNode,
    opts?: { columnName?: string, labelAction?: ReactNode, ariaLabel?: string }
  ) => {
    if (isFieldVisible && !isFieldVisible(key)) return null
    const dirty = snapshot !== undefined && (form[key] ?? '') !== (snapshot[key] ?? '')
    const isDefaultValue
      = defaultValues?.[key] !== undefined && (form[key] ?? '') === defaultValues[key]
    return (
      <FormField
        key={key}
        label={label}
        helpId={help}
        htmlFor={opts?.ariaLabel}
        columnName={opts?.columnName ?? columnNameForKey?.(key) ?? key}
        showColumnNames={showColumnNames}
        dirty={dirty}
        originalValue={snapshot?.[key] ?? null}
        onRevert={snapshot ? () => updateField(key, snapshot[key] ?? '') : undefined}
        isDefaultValue={isDefaultValue}
        defaultHint={defaultHints?.[key]}
        labelAction={opts?.labelAction}
        className={cn('min-w-0', cols === 2 && 'col-span-2')}
      >
        {control}
      </FormField>
    )
  }

  const num = (
    key: string,
    label: string,
    cols = 1,
    allowFloat = false,
    help?: string,
    ariaLabel = label,
    opts?: { stepper?: boolean, columnName?: string }
  ) => {
    void allowFloat
    const control = (
      <NumberField
        value={form[key] ?? ''}
        onChange={(e: React.ChangeEvent<HTMLInputElement>) => updateField(key, e.currentTarget.value)}
        className="h-8 w-full"
        aria-label={ariaLabel}
        stepper={opts?.stepper ?? true}
      />
    )
    return wrap(key, label, help, cols, control, opts)
  }

  const txt = (
    key: string,
    label: string,
    cols = 1,
    mono = false,
    help?: string,
    ariaLabel = label,
    opts?: { columnName?: string }
  ) => {
    const control = (
      <TextField
        value={form[key] ?? ''}
        onChange={(e) => updateField(key, e.target.value)}
        className="h-8 w-full"
        mono={mono}
        aria-label={ariaLabel}
      />
    )
    return wrap(key, label, help, cols, control, opts)
  }

  const areaText = (key: string, label: string, span: 'full' | 'half' = 'half', rows = 3) => (
    <div key={key} className={cn('min-w-0', span === 'full' && 'col-span-full', span === 'half' && 'md:col-span-2')}>
      <label className={FIELD_LABEL_CLASS}>{label}</label>
      <textarea
        value={form[key] ?? ''}
        onChange={(e) => updateField(key, e.target.value)}
        rows={rows}
        className="h-24 w-full resize-y rounded-field border border-line bg-(--input-background) px-3 py-2 text-body leading-relaxed text-(--input-foreground) outline-none placeholder:text-(--input-placeholder) focus:border-(--input-focus-border-color)"
        aria-label={label}
      />
    </div>
  )

  const sel = (
    key: string,
    label: string,
    options: Array<SelectFieldOption>,
    help?: string,
    searchable?: boolean,
    ariaLabel = label,
    opts?: { columnName?: string }
  ) => {
    const control = (
      <SelectField
        value={form[key] ?? ''}
        onValueChange={(value) => updateField(key, value)}
        options={options}
        aria-label={ariaLabel}
        searchable={searchable ?? options.length > 8}
        matchTriggerWidth
        className="h-8"
      />
    )
    return wrap(key, label, help, 1, control, opts)
  }

  const mask = (
    key: string,
    label: string,
    flagsOrUI: BitmaskInput,
    dialogTitle: string,
    cols = 2,
    help?: string,
    opts?: { columnName?: string }
  ) => {
    const presets = 'presets' in flagsOrUI && Array.isArray(flagsOrUI.presets) ? flagsOrUI.presets : []
    const flags = resolveBitmaskFlags(flagsOrUI, {
      texts: resolveMaskTexts?.(key),
      splitHyphen: splitBitmaskHyphen
    })

    const labelAction = presets.length > 0
      ? (
          <div className="flex items-center gap-1.5 text-caption">
            {presets.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => updateField(key, String(preset.mask))}
                className="cursor-pointer text-accent hover:underline"
              >
                {preset.label}
              </button>
            ))}
            <span className="text-text-muted">·</span>
            <button
              type="button"
              onClick={() => updateField(key, '0')}
              className="cursor-pointer text-text-muted hover:underline"
            >
              {clearLabel ?? 'Clear'}
            </button>
          </div>
        )
      : undefined

    const control = (
      <BitmaskField
        value={Number(form[key]) || 0}
        onValueChange={(value) => updateField(key, String(value))}
        flags={flags}
        dialogTitle={dialogTitle}
        format="decimal"
        aria-label={label}
      />
    )
    return wrap(key, label, help, cols, control, { ...opts, labelAction })
  }

  return { num, txt, areaText, sel, mask }
}
