import {
  createContext,
  use,
  useState,
  type ComponentPropsWithoutRef,
  type KeyboardEvent,
  type ReactNode
} from 'react'

import { cn } from '#/utils/cn'

export type SwitchSize = 'sm' | 'md' | 'lg'

interface SwitchGroupContextValue {
  name: string
  value: string[]
  onChange: (value: string[]) => void
  disabled: boolean
}

const SwitchGroupContext = createContext<SwitchGroupContextValue | null>(null)

interface SwitchRootContextValue {
  checked: boolean
  disabled: boolean
  size: SwitchSize
}

const SwitchRootContext = createContext<SwitchRootContextValue | null>(null)

const TRACK_SIZE: Record<SwitchSize, string> = {
  sm: 'h-5 w-9 p-0.5',
  md: 'h-6 w-11 p-0.5',
  lg: 'h-7 w-13 p-0.5'
}

const THUMB_SIZE: Record<SwitchSize, string> = {
  sm: 'size-4',
  md: 'size-5',
  lg: 'size-6'
}

const THUMB_TRANSLATE: Record<SwitchSize, string> = {
  sm: 'data-[state=checked]:translate-x-4',
  md: 'data-[state=checked]:translate-x-5',
  lg: 'data-[state=checked]:translate-x-6'
}

export interface RootProps {
  'checked'?: boolean
  'defaultChecked'?: boolean
  'onCheckedChange'?: (checked: boolean) => void
  'disabled'?: boolean
  'required'?: boolean
  'name'?: string
  'value'?: string
  'id'?: string
  'className'?: string
  'aria-label'?: string
  'aria-labelledby'?: string
  'size'?: SwitchSize
  'children'?: ReactNode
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
  id,
  className,
  size = 'md',
  'aria-label': ariaLabel,
  'aria-labelledby': ariaLabelledby
}: RootProps) {
  const group = use(SwitchGroupContext)
  const [uncontrolledChecked, setUncontrolledChecked] = useState(
    defaultChecked ?? false
  )
  const isDisabled = disabled || (group?.disabled ?? false)
  const inputName = name ?? group?.name

  const isChecked
    = group?.value.includes(value) ?? checked ?? uncontrolledChecked
  const state = isChecked ? 'checked' : 'unchecked'

  function handleToggle() {
    if (isDisabled) return

    if (group) {
      const next = isChecked
        ? group.value.filter((item) => item !== value)
        : [...group.value, value]
      group.onChange(next)
      return
    }

    const next = !isChecked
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
    <SwitchRootContext value={{ checked: isChecked, disabled: isDisabled, size }}>
      <button
        type="button"
        role="switch"
        id={id}
        aria-checked={isChecked}
        aria-disabled={isDisabled || undefined}
        aria-required={required || undefined}
        aria-label={ariaLabel}
        aria-labelledby={ariaLabelledby}
        data-slot="switch-root"
        data-state={state}
        data-disabled={isDisabled || undefined}
        tabIndex={isDisabled ? -1 : 0}
        onClick={handleToggle}
        onKeyDown={handleKeyDown}
        className={cn(
          'inline-flex shrink-0 cursor-pointer items-center rounded-full',
          'border transition-colors duration-200 ease-out outline-none',
          'focus-visible:ring-2 focus-visible:ring-(--switch-focus-ring-color,var(--focus-ring-color))/60',
          isChecked
            ? 'border-(--switch-active-border-color) bg-(--switch-active-background) text-(--switch-active-foreground)'
            : 'border-(--switch-border-color) bg-(--switch-background) text-(--switch-foreground)',
          isDisabled && 'cursor-not-allowed opacity-50',
          TRACK_SIZE[size],
          className
        )}
      >
        {children ?? <Thumb />}
      </button>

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
    </SwitchRootContext>
  )
}

export type ThumbProps = ComponentPropsWithoutRef<'span'> & {
  size?: SwitchSize
}

export function Thumb({ className, size, ...props }: ThumbProps) {
  const context = use(SwitchRootContext)
  const resolvedSize = size ?? context?.size ?? 'md'
  const checked = context?.checked ?? false
  const disabled = context?.disabled ?? false

  return (
    <span
      data-slot="switch-thumb"
      data-state={checked ? 'checked' : 'unchecked'}
      className={cn(
        'pointer-events-none block translate-x-0 rounded-full shadow-sm',
        'ring-0 transition-transform duration-200 ease-out',
        checked
          ? 'bg-(--switch-active-thumb-background)'
          : 'bg-(--switch-thumb-background)',
        disabled && 'opacity-90',
        THUMB_TRANSLATE[resolvedSize],
        THUMB_SIZE[resolvedSize],
        className
      )}
      {...props}
    />
  )
}

export interface LabelProps {
  children: ReactNode
  htmlFor: string
  disabled?: boolean
  className?: string
}

export function Label({
  children,
  htmlFor,
  disabled = false,
  className
}: LabelProps) {
  return (
    <label
      htmlFor={htmlFor}
      data-slot="switch-label"
      data-disabled={disabled || undefined}
      className={cn(
        'text-sm leading-normal select-none',
        disabled
          ? 'cursor-not-allowed text-text-subtle opacity-60'
          : 'cursor-pointer text-(--switch-foreground)',
        className
      )}
    >
      {children}
    </label>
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
    <SwitchGroupContext value={{ name, value, onChange: onValueChange, disabled }}>
      <div
        role="group"
        aria-label={name}
        data-slot="switch-group"
        className={cn('flex flex-col gap-3', className)}
      >
        {children}
      </div>
    </SwitchGroupContext>
  )
}

export const Switch = {
  Root,
  Thumb,
  Label,
  Group
}
