import {
  useEffect,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type MouseEvent,
  type ReactNode,
  type Ref
} from 'react'
import {
  animate,
  m,
  useMotionValue,
  useReducedMotion,
  type AnimationPlaybackControls
} from 'motion/react'

import { ReactComponent as RefreshIcon } from '#/assets/refresh.svg'
import { cn } from '#/utils/cn'

const MIN_REFRESHING_MS = 1000

export type RefreshButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  onRefresh: () => void | Promise<void>
  refreshing?: boolean
  iconClassName?: string
  children?: ReactNode
  ref?: Ref<HTMLButtonElement>
}

export function RefreshButton({
  onRefresh,
  refreshing = false,
  iconClassName = 'size-3.5',
  children,
  onClick,
  disabled,
  className,
  type,
  ref,
  ...rest
}: RefreshButtonProps) {
  const [internalBusy, setInternalBusy] = useState(false)
  const busy = refreshing || internalBusy
  const rotate = useMotionValue(0)
  const controlsRef = useRef<AnimationPlaybackControls | null>(null)
  const reduceMotion = useReducedMotion()

  useEffect(() => {
    if (!busy || reduceMotion) return
    controlsRef.current?.stop()
    const current = rotate.get()
    controlsRef.current = animate(rotate, [current, current + 360], {
      duration: 0.9,
      ease: 'linear',
      repeat: Infinity
    })
    return () => {
      controlsRef.current?.stop()
      const currentAngle = rotate.get()
      const target = Math.ceil(currentAngle / 360) * 360
      if (target !== currentAngle) {
        controlsRef.current = animate(rotate, target, { duration: 0.3, ease: 'easeOut' })
      }
    }
  }, [busy, reduceMotion, rotate])

  const handleClick = async (event: MouseEvent<HTMLButtonElement>) => {
    onClick?.(event)
    if (event.defaultPrevented || disabled || busy) return
    setInternalBusy(true)
    const startedAt = Date.now()
    try {
      await onRefresh()
    } catch {
      // Consumers handle their own errors inside onRefresh.
    } finally {
      const elapsed = Date.now() - startedAt
      const wait = Math.max(0, MIN_REFRESHING_MS - elapsed)
      if (wait > 0) {
        await new Promise((resolve) => setTimeout(resolve, wait))
      }
      setInternalBusy(false)
    }
  }

  return (
    <button
      type={type ?? 'button'}
      ref={ref}
      disabled={disabled || busy}
      aria-busy={busy || undefined}
      onClick={(event) => void handleClick(event)}
      className={cn(
        'inline-flex items-center justify-center gap-1.5 rounded-md transition-colors focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none disabled:opacity-50',
        className
      )}
      {...rest}
    >
      <m.span style={{ rotate }} className="inline-flex items-center justify-center">
        <RefreshIcon className={iconClassName} aria-hidden="true" />
      </m.span>
      {children}
    </button>
  )
}
