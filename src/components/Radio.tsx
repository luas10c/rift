import {
  createContext,
  use,
  useId,
  useState,
  type ComponentPropsWithoutRef,
  type KeyboardEvent,
  type ReactNode
} from 'react'

import { cn } from '#/utils/cn'

export type RadioSize = 'sm' | 'md' | 'lg'

interface RadioContextValue {
  radioId: string
  descriptionId: string
  checked: boolean
  disabled: boolean
  size: RadioSize
}

interface RadioGroupContextValue {
  name?: string
  value?: string
  onChange: (value: string) => void
  disabled: boolean
}

const RadioContext = createContext<RadioContextValue | null>(null)
const RadioGroupContext = createContext<RadioGroupContextValue | null>(null)

function useRadioContext(): RadioContextValue {
  const ctx = use(RadioContext)
  if (!ctx) {
    throw new Error('<Radio.*> precisa estar dentro de <Radio.Root>')
  }
  return ctx
}

function noop() {}

const ROOT_SIZE: Record<RadioSize, string> = {
  sm: 'size-5',
  md: 'size-6',
  lg: 'size-7'
}

const INDICATOR_SIZE: Record<RadioSize, string> = {
  sm: 'size-2',
  md: 'size-2.5',
  lg: 'size-3'
}

export interface RadioRootProps {
  'children'?: ReactNode
  'checked'?: boolean
  'defaultChecked'?: boolean
  'onCheckedChange'?: (checked: boolean) => void
  'disabled'?: boolean
  'required'?: boolean
  'name'?: string
  'value'?: string
  'className'?: string
  'size'?: RadioSize
  'aria-label'?: string
  'aria-invalid'?: boolean
}

export function RadioRoot({
  children,
  checked: checkedProp,
  defaultChecked,
  onCheckedChange,
  disabled = false,
  required = false,
  name: nameProp,
  value = 'on',
  className,
  size = 'sm',
  'aria-label': ariaLabel,
  'aria-invalid': ariaInvalid
}: RadioRootProps) {
  const id = useId()
  const radioId = `${id}-radio`
  const descriptionId = `${id}-description`
  const group = use(RadioGroupContext)
  const [uncontrolledChecked, setUncontrolledChecked] = useState(defaultChecked ?? false)

  const isDisabled = disabled || (group?.disabled ?? false)
  const resolvedName = nameProp ?? group?.name
  const isChecked = group ? group.value === value : (checkedProp ?? uncontrolledChecked)

  function handleSelect() {
    if (isDisabled || isChecked) return
    if (group) {
      group.onChange(value)
      onCheckedChange?.(true)
    } else {
      if (checkedProp === undefined) {
        setUncontrolledChecked(true)
      }
      onCheckedChange?.(true)
    }
  }

  function handleKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    if (event.key === ' ' || event.key === 'Enter') {
      event.preventDefault()
      handleSelect()
    }
  }

  return (
    <RadioContext
      value={{
        radioId,
        descriptionId,
        checked: isChecked,
        disabled: isDisabled,
        size
      }}
    >
      <div
        data-slot="radio-root"
        data-disabled={isDisabled || undefined}
        data-invalid={ariaInvalid || undefined}
        className={cn('flex items-center gap-3', className)}
      >
        <button
          type="button"
          role="radio"
          id={radioId}
          aria-checked={isChecked}
          aria-disabled={isDisabled || undefined}
          aria-label={ariaLabel}
          aria-describedby={descriptionId}
          data-slot="radio-control"
          data-state={isChecked ? 'checked' : 'unchecked'}
          data-disabled={isDisabled || undefined}
          tabIndex={isDisabled ? -1 : 0}
          onClick={handleSelect}
          onKeyDown={handleKeyDown}
          className={cn(
            'inline-flex shrink-0 items-center justify-center rounded-full',
            'border transition-colors outline-none select-none',
            'focus-visible:ring-2 focus-visible:ring-(--focus-ring-color)',
            ROOT_SIZE[size],
            isDisabled
              ? 'cursor-not-allowed border-(--radio-border-color) bg-(--radio-background) text-(--input-placeholder) opacity-60'
              : isChecked
                ? 'cursor-pointer border-(--radio-active-border-color) bg-(--radio-active-background) text-(--radio-active-foreground)'
                : cn(
                    'cursor-pointer border-(--radio-border-color) bg-(--radio-background) text-(--radio-foreground)',
                    ariaInvalid && 'border-red-500 hover:border-red-400'
                  )
          )}
        >
          <RadioIndicator />
        </button>

        {children && <div className="flex flex-col gap-1">{children}</div>}

        {resolvedName && (
          <input
            type="radio"
            name={resolvedName}
            value={value}
            checked={isChecked}
            disabled={isDisabled}
            required={required}
            aria-invalid={ariaInvalid}
            aria-hidden
            tabIndex={-1}
            onChange={noop}
            className="sr-only"
          />
        )}
      </div>
    </RadioContext>
  )
}

export type RadioIndicatorProps = ComponentPropsWithoutRef<'span'>

export function RadioIndicator({ className, ...rest }: RadioIndicatorProps) {
  const { checked, disabled, size } = useRadioContext()

  return (
    <span
      data-slot="radio-indicator"
      data-state={checked ? 'checked' : 'unchecked'}
      className={cn(
        'block rounded-full transition-transform duration-150 ease-out',
        INDICATOR_SIZE[size],
        checked ? 'scale-100 opacity-100' : 'scale-0 opacity-0',
        disabled ? 'bg-(--input-placeholder)' : 'bg-current',
        className
      )}
      {...rest}
    />
  )
}

export interface RadioLabelProps {
  children?: ReactNode
  className?: string
}

export function RadioLabel({ children, className }: RadioLabelProps) {
  const { radioId, disabled } = useRadioContext()

  return (
    <label
      htmlFor={radioId}
      data-slot="radio-label"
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

export interface RadioDescriptionProps {
  children?: ReactNode
  className?: string
}

export function RadioDescription({ children, className }: RadioDescriptionProps) {
  const { descriptionId } = useRadioContext()

  return (
    <p
      id={descriptionId}
      data-slot="radio-description"
      className={cn('text-xs leading-relaxed text-text-muted', className)}
    >
      {children}
    </p>
  )
}

export interface RadioGroupProps {
  'children'?: ReactNode
  'name'?: string
  'value'?: string
  'onValueChange'?: (value: string) => void
  'disabled'?: boolean
  'className'?: string
  'id'?: string
  'aria-labelledby'?: string
}

export function RadioGroup({
  children,
  name,
  value,
  onValueChange,
  disabled = false,
  className,
  id,
  'aria-labelledby': ariaLabelledby
}: RadioGroupProps) {
  function handleChange(nextValue: string) {
    onValueChange?.(nextValue)
  }

  return (
    <RadioGroupContext
      value={{
        name,
        value,
        onChange: handleChange,
        disabled
      }}
    >
      <div
        id={id}
        role="radiogroup"
        data-slot="radio-group"
        aria-label={ariaLabelledby ? undefined : name}
        aria-labelledby={ariaLabelledby}
        className={cn('flex flex-col gap-3', className)}
      >
        {children}
      </div>
    </RadioGroupContext>
  )
}

export const Radio = Object.assign(RadioRoot, {
  Group: RadioGroup,
  Root: RadioRoot,
  Indicator: RadioIndicator,
  Label: RadioLabel,
  Description: RadioDescription
})

export {
  RadioGroup as Group,
  RadioRoot as Root,
  RadioIndicator as Indicator,
  RadioLabel as Label,
  RadioDescription as Description
}
