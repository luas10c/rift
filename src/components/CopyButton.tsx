import { useEffect, useRef, useState, type ReactNode } from 'react'

import { Button, type ButtonProps } from '#/components/Button'
import { ReactComponent as CheckIcon } from '#/assets/check.svg'
import { ReactComponent as CopyIcon } from '#/assets/copy.svg'
import { cn } from '#/utils/cn'

export type CopyButtonProps = {
  value: string
  label?: string
  copiedAriaLabel?: string
  children?: ReactNode
  copiedLabel?: ReactNode
  variant?: 'icon' | NonNullable<ButtonProps['variant']>
  size?: ButtonProps['size']
  compact?: boolean
  durationMs?: number
  copyAction?: (value: string) => Promise<void>
  onCopied?: () => unknown
  onCopyError?: (error: unknown) => unknown
  icon?: ReactNode
  copiedIcon?: ReactNode
  iconClassName?: string
  className?: string
  disabled?: boolean
  title?: string
}

export function CopyButton({
  value,
  label,
  copiedAriaLabel,
  children,
  copiedLabel,
  variant = 'icon',
  size = 'sm',
  compact = false,
  durationMs = 2000,
  copyAction,
  onCopied,
  onCopyError,
  icon,
  copiedIcon,
  iconClassName,
  className,
  disabled = false,
  title
}: CopyButtonProps) {
  const [copied, setCopied] = useState(false)
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => () => {
    if (timerRef.current) clearTimeout(timerRef.current)
  }, [])

  const handleClick = async () => {
    if (disabled) return
    try {
      if (copyAction) {
        await copyAction(value)
      } else {
        await navigator.clipboard.writeText(value)
      }
      setCopied(true)
      if (timerRef.current) clearTimeout(timerRef.current)
      timerRef.current = setTimeout(() => {
        setCopied(false)
        timerRef.current = null
      }, durationMs)
      await onCopied?.()
    } catch (error) {
      onCopyError?.(error)
    }
  }

  const iconNode = copied
    ? (copiedIcon ?? <CheckIcon className={cn('size-3.5 text-accent', iconClassName)} strokeWidth={2.5} />)
    : (icon ?? <CopyIcon className={cn('size-3.5', iconClassName)} />)

  const fallbackLabel = label ?? (typeof children === 'string' ? children : undefined)
  const accessibleLabel = copied ? (copiedAriaLabel ?? fallbackLabel) : fallbackLabel
  const resolvedTitle = copied ? (copiedAriaLabel ?? title ?? fallbackLabel) : (title ?? fallbackLabel)
  const showText = !compact && children !== undefined
  const resolvedText = copied ? (copiedLabel ?? 'Copied!') : children

  if (variant === 'icon') {
    return (
      <button
        type="button"
        aria-label={accessibleLabel}
        title={resolvedTitle}
        data-copied={copied ? 'true' : 'false'}
        disabled={disabled}
        onClick={() => void handleClick()}
        className={cn(
          'inline-flex shrink-0 cursor-pointer items-center justify-center rounded p-1 text-text-muted transition-colors hover:text-(--color-workbench-foreground) focus-visible:ring-2 focus-visible:ring-(--focus-ring-color) focus-visible:outline-none disabled:pointer-events-none disabled:opacity-50',
          className
        )}
      >
        {iconNode}
      </button>
    )
  }

  return (
    <Button
      type="button"
      variant={variant}
      size={size}
      aria-label={accessibleLabel}
      title={resolvedTitle}
      data-copied={copied ? 'true' : 'false'}
      disabled={disabled}
      onClick={() => void handleClick()}
      className={cn(showText ? 'gap-1.5' : undefined, className)}
    >
      {iconNode}
      {showText ? resolvedText : null}
    </Button>
  )
}
