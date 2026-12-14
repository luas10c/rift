import {
  createContext,
  use,
  useId,
  useState,
  type KeyboardEvent,
  type ReactNode
} from 'react'

import { ReactComponent as CheckboxCheckSvg } from '#/assets/check.svg'
import { ReactComponent as CheckboxIndeterminateSvg } from '#/assets/checkbox-indeterminate.svg'
import { cn } from '#/utils/cn'

interface CheckboxContextValue {
  checkboxId: string
  descriptionId: string
  disabled: boolean
}

const CheckboxContext = createContext<CheckboxContextValue | null>(null)

function useCheckboxContext(): CheckboxContextValue {
  const ctx = use(CheckboxContext)
  if (!ctx) {
    throw new Error('<Checkbox.*> precisa estar dentro de <Checkbox.Root>')
  }
  return ctx
}

interface CheckboxGroupContextValue {
  name: string
  value: string[]
  onChange: (value: string[]) => void
  disabled: boolean
}

const CheckboxGroupContext = createContext<CheckboxGroupContextValue | null>(null)

export type CheckedState = boolean | 'indeterminate'
export type CheckboxSize = 'sm' | 'md' | 'lg'

const BOX_SIZE: Record<CheckboxSize, string> = {
  sm: 'size-4',
  md: 'size-6',
  lg: 'size-7'
}

const ICON_SIZE: Record<CheckboxSize, string> = {
  sm: 'size-2.5',
  md: 'size-3',
  lg: 'size-3.5'
}

export interface RootProps {
  'children'?: ReactNode
  'checked'?: CheckedState
  'defaultChecked'?: CheckedState
  'onCheckedChange'?: (checked: CheckedState) => void
  'disabled'?: boolean
  'required'?: boolean
  'name'?: string
  'value'?: string
  'className'?: string
  'aria-label'?: string
  'aria-invalid'?: boolean
  'size'?: CheckboxSize
}

export function Root({
  children,
  checked,
  defaultChecked,
  onCheckedChange,
  disabled = false,
  required = false,
  name,
  value = 'on',
  className,
  size = 'sm',
  'aria-label': ariaLabel,
  'aria-invalid': ariaInvalid
}: RootProps) {
  const baseId = useId()
  const checkboxId = `${baseId}-checkbox`
  const descriptionId = `${baseId}-description`

  const group = use(CheckboxGroupContext)
  const [uncontrolledChecked, setUncontrolledChecked] = useState<CheckedState>(
    defaultChecked ?? false
  )
  const isDisabled = disabled || (group?.disabled ?? false)
  const inputName = name ?? group?.name

  const resolvedChecked: CheckedState = group
    ? group.value.includes(value)
    : (checked ?? uncontrolledChecked)

  const isChecked = resolvedChecked === true
  const isIndeterminate = resolvedChecked === 'indeterminate'

  function handleToggle() {
    if (isDisabled) return

    if (group) {
      const next = isChecked
        ? group.value.filter((v) => v !== value)
        : [...group.value, value]
      group.onChange(next)
      return
    }

    const next: CheckedState = isIndeterminate ? true : !isChecked
    if (checked === undefined) {
      setUncontrolledChecked(next)
    }
    onCheckedChange?.(next)
  }

  function handleKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    if (event.key === ' ' || event.key === 'Enter') {
      event.preventDefault()
      handleToggle()
    }
  }

  return (
    <CheckboxContext value={{ checkboxId, descriptionId, disabled: isDisabled }}>
      <div
        data-slot="checkbox-root"
        data-disabled={isDisabled || undefined}
        data-invalid={ariaInvalid || undefined}
        className={cn('flex items-center gap-3', className)}
      >
        <button
          type="button"
          role="checkbox"
          id={checkboxId}
          aria-checked={isIndeterminate ? 'mixed' : isChecked}
          aria-disabled={isDisabled || undefined}
          aria-required={required || undefined}
          aria-label={ariaLabel}
          aria-describedby={descriptionId}
          aria-invalid={ariaInvalid}
          data-slot="checkbox-control"
          data-state={
            isIndeterminate
              ? 'indeterminate'
              : isChecked
                ? 'checked'
                : 'unchecked'
          }
          data-disabled={isDisabled || undefined}
          tabIndex={isDisabled ? -1 : 0}
          onClick={handleToggle}
          onKeyDown={handleKeyDown}
          className={cn(
            'inline-flex shrink-0 items-center justify-center overflow-hidden rounded',
            'border transition-colors outline-none select-none',
            'focus-visible:ring-2 focus-visible:ring-(--focus-ring-color)',
            BOX_SIZE[size],
            isDisabled
              ? 'cursor-not-allowed border-primary-dark bg-primary-dark/30 text-text-secondary opacity-50'
              : isChecked || isIndeterminate
                ? 'cursor-pointer border-(--checkbox-checked-border) bg-(--checkbox-checked-background) text-(--checkbox-checked-foreground)'
                : cn(
                    'cursor-pointer border-(--checkbox-border) bg-(--checkbox-background) text-transparent',
                    ariaInvalid && 'border-red-500 hover:border-red-400'
                  )
          )}
        >
          {isIndeterminate
            ? <CheckboxIndeterminateSvg className={ICON_SIZE[size]} aria-hidden="true" />
            : isChecked
              ? <CheckboxCheckSvg className={ICON_SIZE[size]} aria-hidden="true" />
              : null}
        </button>

        {children && <div className="flex flex-col gap-1">{children}</div>}

        {inputName && (
          <input
            type="checkbox"
            name={inputName}
            value={value}
            checked={isChecked}
            disabled={isDisabled}
            required={required}
            aria-hidden
            tabIndex={-1}
            onChange={() => {}}
            className="sr-only"
          />
        )}
      </div>
    </CheckboxContext>
  )
}

export interface LabelProps {
  children: ReactNode
  className?: string
}

export function Label({ children, className }: LabelProps) {
  const { checkboxId, disabled } = useCheckboxContext()

  return (
    <label
      htmlFor={checkboxId}
      data-slot="checkbox-label"
      data-disabled={disabled || undefined}
      className={cn(
        'text-sm leading-normal select-none',
        disabled
          ? 'cursor-not-allowed text-text-secondary'
          : 'cursor-pointer text-(--color-workbench-foreground)',
        className
      )}
    >
      {children}
    </label>
  )
}

export interface DescriptionProps {
  children: ReactNode
  className?: string
}

export function Description({ children, className }: DescriptionProps) {
  const { descriptionId } = useCheckboxContext()

  return (
    <p
      id={descriptionId}
      data-slot="checkbox-description"
      className={cn('text-xs leading-relaxed text-text-muted', className)}
    >
      {children}
    </p>
  )
}

export interface GroupProps {
  children: ReactNode
  name: string
  value: string[]
  onValueChange: (value: string[]) => void
  disabled?: boolean
  className?: string
}

export function Group({
  children,
  name,
  value,
  onValueChange,
  disabled = false,
  className
}: GroupProps) {
  return (
    <CheckboxGroupContext value={{ name, value, onChange: onValueChange, disabled }}>
      <div
        role="group"
        aria-label={name}
        data-slot="checkbox-group"
        className={cn('flex flex-col gap-3', className)}
      >
        {children}
      </div>
    </CheckboxGroupContext>
  )
}

export const Checkbox = {
  Root,
  Label,
  Description,
  Group
}
