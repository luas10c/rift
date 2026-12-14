import {
  useRef,
  useState,
  type ChangeEvent,
  type KeyboardEvent,
  type ReactNode
} from 'react'

import { ReactComponent as CloseIcon } from '#/assets/x.svg'
import { ReactComponent as SearchIcon } from '#/assets/magnifying-glass.svg'
import { Input, type InputProps } from '#/components/Input'
import { cn } from '#/utils/cn'

export type SearchFieldProps = Omit<InputProps, 'value' | 'defaultValue'> & {
  value?: string | number
  defaultValue?: string | number
  onValueChange?: (value: string) => void
  onClear?: () => void
  clearAriaLabel?: string
  hideClearButton?: boolean
  searchIcon?: ReactNode | null
}

function setNativeInputValue(input: HTMLInputElement, value: string) {
  const descriptor = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value')
  descriptor?.set?.call(input, value)
}

export function SearchField({
  type = 'search',
  'aria-label': ariaLabel,
  value,
  defaultValue,
  onChange,
  onKeyDown,
  onClear,
  onValueChange,
  clearAriaLabel = 'Limpar busca',
  hideClearButton = false,
  searchIcon,
  startSlot,
  endSlot,
  className,
  rootClassName,
  inputClassName,
  disabled,
  readOnly,
  ref,
  ...rest
}: SearchFieldProps) {
  const isControlled = value !== undefined
  const [uncontrolledValue, setUncontrolledValue] = useState(
    defaultValue === undefined ? '' : String(defaultValue)
  )
  const inputRef = useRef<HTMLInputElement | null>(null)
  const resolvedValue = isControlled ? String(value ?? '') : uncontrolledValue
  const showClear = !hideClearButton && resolvedValue.length > 0 && !disabled && !readOnly

  const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
    if (!isControlled) setUncontrolledValue(event.target.value)
    onChange?.(event)
    onValueChange?.(event.target.value)
  }

  const handleClear = () => {
    if (!isControlled) setUncontrolledValue('')
    onClear?.()
    onValueChange?.('')
    if (inputRef.current) {
      setNativeInputValue(inputRef.current, '')
      inputRef.current.dispatchEvent(new Event('input', { bubbles: true }))
      inputRef.current.focus()
    }
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Escape' && resolvedValue.length > 0) {
      event.stopPropagation()
      handleClear()
    }
    onKeyDown?.(event)
  }

  const mergedRef = (el: HTMLInputElement | null) => {
    inputRef.current = el
    if (typeof ref === 'function') {
      ref(el)
    } else if (ref) {
      ref.current = el
    }
  }

  const resolvedStartSlot
    = startSlot ?? (searchIcon === null ? null : (searchIcon ?? <SearchIcon className="size-4" />))

  const resolvedEndSlot
    = endSlot
      ?? (showClear
        ? (
            <div className="flex h-full items-center pr-1.5">
              <button
                type="button"
                onClick={handleClear}
                tabIndex={-1}
                aria-label={clearAriaLabel}
                className={cn(
                  'flex size-6 items-center justify-center rounded-md text-(--input-placeholder) transition-colors',
                  'hover:bg-(--button-ghost-hover-background) hover:text-(--input-foreground)',
                  'focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none'
                )}
              >
                <CloseIcon className="size-3" />
              </button>
            </div>
          )
        : null)

  const resolvedAriaLabel = ariaLabel ?? (rest['aria-labelledby'] || rest.id ? undefined : 'Search')

  return (
    <Input
      ref={mergedRef}
      type={type}
      inputMode="search"
      aria-label={resolvedAriaLabel}
      value={resolvedValue}
      disabled={disabled}
      readOnly={readOnly}
      onChange={handleChange}
      onKeyDown={handleKeyDown}
      startSlot={resolvedStartSlot}
      endSlot={resolvedEndSlot}
      rootClassName={cn('w-full', rootClassName, className)}
      inputClassName={cn(
        'appearance-none [&::-webkit-search-cancel-button]:hidden [&::-webkit-search-decoration]:hidden [&::-webkit-search-results-button]:hidden [&::-webkit-search-results-decoration]:hidden',
        inputClassName
      )}
      {...rest}
    />
  )
}
