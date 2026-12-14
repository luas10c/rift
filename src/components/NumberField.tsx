import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'

import { ReactComponent as ChevronDownIcon } from '#/assets/chevron-down.svg'
import { ReactComponent as ChevronUpIcon } from '#/assets/chevron-up.svg'
import { Input, type InputProps } from '#/components/Input'
import { Separator } from '#/components/Separator'
import { cn } from '#/utils/cn'

const HOLD_START_MS = 400
const HOLD_REPEAT_MS = 75

type NumberFieldProps = Omit<
  InputProps,
  'type' | 'inputMode' | 'startSlot' | 'endSlot'
> & {
  startSlot?: React.ReactNode
  onValueChange?: (value: number | '') => void
  /**
   * Whether to render the increment/decrement stepper. ID-like fields
   * (entry, display id, spell id…) should pass `stepper={false}`.
   */
  stepper?: boolean
}

function getPrecision(value: number) {
  const [, fraction = ''] = String(value).split('.')
  return fraction.length
}

function normalizeNumberBounds(
  value: number,
  min: number | undefined,
  max: number | undefined
) {
  let nextValue = value

  if (min !== undefined) nextValue = Math.max(nextValue, min)
  if (max !== undefined) nextValue = Math.min(nextValue, max)

  return nextValue
}

function setNativeInputValue(input: HTMLInputElement, value: string) {
  const valueSetter = Object.getOwnPropertyDescriptor(
    window.HTMLInputElement.prototype,
    'value'
  )?.set

  valueSetter?.call(input, value)
}

export function NumberField({
  className,
  rootClassName,
  inputClassName,
  min,
  max,
  step = 1,
  disabled,
  readOnly,
  onChange,
  startSlot,
  onValueChange,
  stepper = true,
  ref,
  ...rest
}: NumberFieldProps) {
  const { t } = useTranslation()
  const inputRef = useRef<HTMLInputElement>(null)
  const holdTimeoutRef = useRef<number | null>(null)
  const holdIntervalRef = useRef<number | null>(null)

  function setInputRef(node: HTMLInputElement | null) {
    inputRef.current = node

    if (typeof ref === 'function') {
      ref(node)
    } else if (ref) {
      ref.current = node
    }
  }

  function clearHoldTimers() {
    if (holdTimeoutRef.current !== null) {
      window.clearTimeout(holdTimeoutRef.current)
      holdTimeoutRef.current = null
    }
    if (holdIntervalRef.current !== null) {
      window.clearInterval(holdIntervalRef.current)
      holdIntervalRef.current = null
    }
  }

  useEffect(() => clearHoldTimers, [])

  function updateValue(direction: 1 | -1) {
    const input = inputRef.current
    if (!input || disabled || readOnly) return

    const stepValue = Number(step) || 1
    const minValue = min === undefined ? undefined : Number(min)
    const maxValue = max === undefined ? undefined : Number(max)
    const currentValue
      = input.value === '' ? (minValue ?? 0) : Number(input.value)

    if (!Number.isFinite(currentValue)) return

    const precision = Math.max(
      getPrecision(currentValue),
      getPrecision(stepValue)
    )
    let nextValue = Number(
      (currentValue + stepValue * direction).toFixed(precision)
    )

    nextValue = normalizeNumberBounds(nextValue, minValue, maxValue)

    setNativeInputValue(input, String(nextValue))
    input.dispatchEvent(new Event('input', { bubbles: true }))
  }

  function startHold(direction: 1 | -1) {
    if (disabled || readOnly) return

    clearHoldTimers()
    updateValue(direction)

    holdTimeoutRef.current = window.setTimeout(() => {
      holdIntervalRef.current = window.setInterval(() => {
        updateValue(direction)
      }, HOLD_REPEAT_MS)
    }, HOLD_START_MS)
  }

  function stopHold() {
    clearHoldTimers()
  }

  function handleChange(e: React.ChangeEvent<HTMLInputElement>) {
    const minValue = min === undefined ? undefined : Number(min)
    const maxValue = max === undefined ? undefined : Number(max)
    const rawValue = e.currentTarget.value
    const parsedValue = e.currentTarget.valueAsNumber

    if (rawValue !== '' && Number.isFinite(parsedValue)) {
      const normalizedValue = normalizeNumberBounds(
        parsedValue,
        minValue,
        maxValue
      )

      if (normalizedValue !== parsedValue) {
        setNativeInputValue(e.currentTarget, String(normalizedValue))
      }
    }

    onChange?.(e)
    onValueChange?.(
      e.currentTarget.value === '' ? '' : e.currentTarget.valueAsNumber
    )
  }

  return (
    // label is external (htmlFor / aria-label on consumer)
    <Input
      ref={setInputRef}
      type="number"
      inputMode="decimal"
      min={min}
      max={max}
      step={step}
      disabled={disabled}
      readOnly={readOnly}
      onChange={handleChange}
      rootClassName={cn(rootClassName, className)}
      inputClassName={cn(
        '[appearance:textfield] px-2 [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none',
        inputClassName
      )}
      startSlot={startSlot}
      endSlot={stepper
        ? (
            <div className="flex h-full items-stretch px-1 text-(--input-placeholder)">
              <Separator
                orientation="vertical"
                aria-hidden="true"
                className="mr-1 h-full"
              />
              <div
                className="flex h-8 flex-col overflow-hidden rounded-field-inner"
                style={{
                  borderRadius:
                    'calc(var(--field-border-radius, 0.5rem) - 2px)'
                }}
              >
                <button
                  type="button"
                  tabIndex={-1}
                  disabled={disabled || readOnly}
                  aria-label={t('form.incrementValue')}
                  onPointerDown={(e) => {
                    e.preventDefault()
                    startHold(1)
                  }}
                  onPointerUp={stopHold}
                  onPointerLeave={stopHold}
                  onPointerCancel={stopHold}
                  onClick={(e) => {
                    if (e.detail === 0) updateValue(1)
                  }}
                  className="flex min-h-0 flex-1 items-center justify-center px-1 py-0 transition-colors hover:bg-(--button-ghost-hover-background) hover:text-(--input-foreground) focus-visible:ring-2 focus-visible:ring-(--focus-ring-color) focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <ChevronUpIcon className="size-4 shrink-0 translate-y-0.5" />
                </button>
                <button
                  type="button"
                  tabIndex={-1}
                  disabled={disabled || readOnly}
                  aria-label={t('form.decrementValue')}
                  onPointerDown={(e) => {
                    e.preventDefault()
                    startHold(-1)
                  }}
                  onPointerUp={stopHold}
                  onPointerLeave={stopHold}
                  onPointerCancel={stopHold}
                  onClick={(e) => {
                    if (e.detail === 0) updateValue(-1)
                  }}
                  className="flex min-h-0 flex-1 items-center justify-center px-1 py-0 transition-colors hover:bg-(--button-ghost-hover-background) hover:text-(--input-foreground) focus-visible:ring-2 focus-visible:ring-(--focus-ring-color) focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <ChevronDownIcon className="size-4 shrink-0 -translate-y-0.5" />
                </button>
              </div>
            </div>
          )
        : undefined}
      {...rest}
    />
  )
}
