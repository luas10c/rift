import {
  createContext,
  use,
  useEffect,
  useEffectEvent,
  useId,
  useLayoutEffect,
  useState,
  type ComponentPropsWithoutRef,
  type CSSProperties,
  type MouseEvent as ReactMouseEvent,
  type ReactNode
} from 'react'
import { createPortal } from 'react-dom'
import {
  AnimatePresence,
  domAnimation,
  LazyMotion,
  m,
  useReducedMotion,
  type Transition
} from 'motion/react'

import { Slot, type SlotProps } from '#/components/Slot'
import { cn } from '#/utils/cn'

const POPOVER_SPRING: Transition = { type: 'spring', bounce: 0, duration: 0.2 }
const POPOVER_ENTER_FADE: Transition = { duration: 0.12, ease: 'easeOut' }
const POPOVER_EXIT: Transition = { duration: 0.1, ease: 'easeIn' }
const REDUCED_MOTION: Transition = { duration: 0.1, ease: 'linear' }

function getPopoverTransformOrigin(
  side: 'top' | 'bottom' | 'left' | 'right',
  align: 'start' | 'center' | 'end'
): string {
  if (side === 'top' || side === 'bottom') {
    const x = align === 'start' ? 'left' : align === 'end' ? 'right' : 'center'
    return `${x} ${side === 'bottom' ? 'top' : 'bottom'}`
  }
  const y = align === 'start' ? 'top' : align === 'end' ? 'bottom' : 'center'
  return `${side === 'right' ? 'left' : 'right'} ${y}`
}

const openPopovers = new Map<string, () => void>()

function closeOtherPopovers(currentId: string): void {
  for (const [id, close] of openPopovers) {
    if (id !== currentId) close()
  }
}

function getPopoverTriggerElement(triggerId: string): HTMLElement | null {
  if (typeof document === 'undefined') return null
  const escaped = triggerId.replaceAll('\\', '\\\\').replaceAll('"', '\\"')
  return document.querySelector<HTMLElement>(`[data-popover-trigger-id="${escaped}"]`)
}

export interface PopoverContextValue {
  triggerId: string
  contentId: string
  open: boolean
  setOpen: (open: boolean) => void
}

const PopoverContext = createContext<PopoverContextValue | null>(null)

export function usePopoverContext(): PopoverContextValue {
  const ctx = use(PopoverContext)
  if (!ctx) {
    throw new Error('<Popover.*> precisa estar dentro de <Popover.Root>')
  }
  return ctx
}

export interface RootProps {
  children: ReactNode
  open?: boolean
  defaultOpen?: boolean
  onOpenChange?: (open: boolean) => void
  className?: string
  nested?: boolean
}

export function Root({
  children,
  open: openProp,
  defaultOpen = false,
  onOpenChange,
  className,
  nested = false
}: RootProps) {
  const triggerId = useId()
  const contentId = useId()
  const [uncontrolledOpen, setUncontrolledOpen] = useState(defaultOpen)
  const open = openProp ?? uncontrolledOpen

  function setOpen(nextOpen: boolean) {
    if (openProp === undefined) setUncontrolledOpen(nextOpen)
    onOpenChange?.(nextOpen)
  }

  const closeSelf = useEffectEvent(() => {
    setOpen(false)
  })

  useEffect(() => {
    if (!open || typeof document === 'undefined') return

    if (!nested) {
      openPopovers.set(contentId, closeSelf)
      closeOtherPopovers(contentId)
    }

    const controller = new AbortController()
    const { signal } = controller

    function handlePointerDown(event: Event) {
      const target = event.target as Node | null
      const triggerEl = getPopoverTriggerElement(triggerId)
      const contentEl = document.getElementById(contentId)
      if (triggerEl?.contains(target) || contentEl?.contains(target)) {
        return
      }
      if (
        target instanceof Element
        && (target.closest('[data-select-field-menu], [data-select-field-trigger]')
          || target.closest('[data-popover-ignore-outside]')
          || target.closest('[data-submenu-panel]'))
      ) {
        return
      }
      closeSelf()
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        closeSelf()
      }
    }

    document.addEventListener('pointerdown', handlePointerDown, { signal })
    document.addEventListener('mousedown', handlePointerDown, { signal })
    document.addEventListener('keydown', handleKeyDown, { signal })

    return () => {
      openPopovers.delete(contentId)
      controller.abort()
    }
  }, [open, triggerId, contentId, nested])

  return (
    <PopoverContext value={{ triggerId, contentId, open, setOpen }}>
      <div data-slot="popover-root" className={cn('relative inline-block', className)}>
        {children}
      </div>
    </PopoverContext>
  )
}

export type TriggerProps = ComponentPropsWithoutRef<'button'> & {
  asChild?: boolean
  children: ReactNode
}

export function Trigger({ asChild = false, children, onClick, ...rest }: TriggerProps) {
  const { triggerId, contentId, open, setOpen } = usePopoverContext()

  function handleClick(event: ReactMouseEvent<HTMLButtonElement>) {
    onClick?.(event)
    if (!event.defaultPrevented) {
      setOpen(!open)
    }
  }

  if (asChild) {
    return (
      <Slot
        data-popover-trigger-id={triggerId}
        data-slot="popover-trigger"
        aria-expanded={open}
        aria-controls={contentId}
        data-state={open ? 'open' : 'closed'}
        onClick={handleClick as SlotProps['onClick']}
        {...(rest as SlotProps)}
      >
        {children}
      </Slot>
    )
  }

  return (
    <button
      type="button"
      data-popover-trigger-id={triggerId}
      data-slot="popover-trigger"
      aria-expanded={open}
      aria-controls={contentId}
      data-state={open ? 'open' : 'closed'}
      onClick={handleClick}
      {...rest}
    >
      {children}
    </button>
  )
}

export type ContentProps = Omit<
  ComponentPropsWithoutRef<'div'>,
  'onDrag' | 'onDragStart' | 'onDragEnd' | 'onAnimationStart'
> & {
  align?: 'start' | 'center' | 'end'
  matchTriggerWidth?: boolean
  side?: 'top' | 'bottom' | 'left' | 'right'
  sideOffset?: number
  maxHeightCap?: number
  showOverlay?: boolean
  style?: CSSProperties
}

export function Content({
  align = 'center',
  matchTriggerWidth = false,
  side = 'bottom',
  sideOffset,
  maxHeightCap,
  showOverlay = true,
  className,
  children,
  style,
  ...rest
}: ContentProps) {
  const { triggerId, contentId, open, setOpen } = usePopoverContext()
  const prefersReducedMotion = useReducedMotion()
  const [position, setPosition] = useState<{
    top: number
    left: number
    minWidth?: number
    maxWidth: number
    maxHeight: number
  }>({
    top: 0,
    left: 0,
    maxWidth: 480,
    maxHeight: 600
  })
  const [positioned, setPositioned] = useState(false)

  const updatePosition = useEffectEvent(() => {
    const triggerEl = getPopoverTriggerElement(triggerId)
    const contentEl = document.getElementById(contentId)
    if (!contentEl) return

    const vw = window.innerWidth
    const vh = window.innerHeight
    const offset = sideOffset ?? 4
    const measuredHeight = contentEl.offsetHeight || contentEl.getBoundingClientRect().height || 0
    const measuredWidth = Math.max(
      contentEl.scrollWidth || 0,
      contentEl.offsetWidth || 0
    ) || contentEl.getBoundingClientRect().width || 0

    if (!triggerEl) {
      let centeredMaxHeight = Math.max(vh - 16, 60)
      if (maxHeightCap !== undefined) centeredMaxHeight = Math.min(centeredMaxHeight, maxHeightCap)
      const effectiveHeight = measuredHeight > 0 ? Math.min(measuredHeight, centeredMaxHeight) : 0
      const centeredTop = Math.max(8, (vh - effectiveHeight) / 2)
      const centeredLeft = Math.max(8, Math.min(vw - measuredWidth - 8, (vw - measuredWidth) / 2))
      setPosition((prev) =>
        prev.top === centeredTop
        && prev.left === centeredLeft
        && prev.minWidth === undefined
        && prev.maxWidth === vw - 16
        && prev.maxHeight === centeredMaxHeight
          ? prev
          : {
              top: centeredTop,
              left: centeredLeft,
              maxWidth: vw - 16,
              maxHeight: centeredMaxHeight
            })
      setPositioned((prev) => (prev ? prev : true))
      return
    }

    const triggerRect = triggerEl.getBoundingClientRect()
    const width = matchTriggerWidth ? Math.max(triggerRect.width, measuredWidth) : measuredWidth

    let maxHeight: number
    let top: number
    let left: number

    if (side === 'left' || side === 'right') {
      const availRight = Math.max(0, vw - triggerRect.right - offset - 8)
      const availLeft = Math.max(0, triggerRect.left - offset - 8)
      const fitsRight = width <= availRight
      const fitsLeft = width <= availLeft
      const useRight = side === 'right' ? fitsRight || !fitsLeft : !fitsLeft && fitsRight
      const availDown = Math.max(0, vh - triggerRect.top - 8)
      const availUp = Math.max(0, triggerRect.bottom - 8)

      if (measuredHeight > 0 && measuredHeight <= availDown) {
        maxHeight = availDown
        top = triggerRect.top
      } else if (measuredHeight > 0 && measuredHeight <= availUp) {
        maxHeight = availUp
        top = triggerRect.bottom - measuredHeight
      } else {
        maxHeight = Math.max(vh - 16, 60)
        top = 8
      }
      if (maxHeightCap !== undefined) maxHeight = Math.min(maxHeight, maxHeightCap)
      left = useRight ? triggerRect.right + offset : triggerRect.left - offset - width
    } else {
      const availBelow = Math.max(0, vh - triggerRect.bottom - offset - 8)
      const availAbove = Math.max(0, triggerRect.top - offset - 8)

      if (side === 'top' || (availBelow < measuredHeight && availAbove > availBelow)) {
        maxHeight = Math.max(availAbove, 60)
        if (maxHeightCap !== undefined) maxHeight = Math.min(maxHeight, maxHeightCap)
        const clampedHeight = measuredHeight > 0 ? Math.min(measuredHeight, maxHeight) : maxHeight
        top = triggerRect.top - offset - clampedHeight
      } else {
        maxHeight = Math.max(availBelow, 60)
        if (maxHeightCap !== undefined) maxHeight = Math.min(maxHeight, maxHeightCap)
        top = triggerRect.bottom + offset
      }

      left
        = align === 'start'
          ? triggerRect.left
          : align === 'end'
            ? triggerRect.right - width
            : triggerRect.left + (triggerRect.width - width) / 2
    }

    if (left + width > vw - 8) left = vw - width - 8
    if (left < 8) left = 8
    if (top < 8) top = 8

    const nextMinWidth = matchTriggerWidth ? triggerRect.width : undefined
    const nextMaxWidth = vw - 16
    setPosition((prev) =>
      prev.top === top
      && prev.left === left
      && prev.minWidth === nextMinWidth
      && prev.maxWidth === nextMaxWidth
      && prev.maxHeight === maxHeight
        ? prev
        : {
            top,
            left,
            minWidth: nextMinWidth,
            maxWidth: nextMaxWidth,
            maxHeight
          })
    setPositioned((prev) => (prev ? prev : true))
  })

  const [prevOpenForPosition, setPrevOpenForPosition] = useState(open)
  if (prevOpenForPosition !== open) {
    setPrevOpenForPosition(open)
    if (!open && positioned) setPositioned(false)
  }

  useLayoutEffect(() => {
    if (!open) return
    // eslint-disable-next-line @eslint-react/set-state-in-effect -- measure layout synchronously before first paint for floating coordinates
    updatePosition()
    const rafId = requestAnimationFrame(updatePosition)
    const controller = new AbortController()
    window.addEventListener('resize', updatePosition, { signal: controller.signal })
    window.addEventListener('scroll', updatePosition, { capture: true, signal: controller.signal })

    const contentEl = document.getElementById(contentId)
    let observer: ResizeObserver | undefined
    if (contentEl && typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(updatePosition)
      observer.observe(contentEl)
    }

    return () => {
      cancelAnimationFrame(rafId)
      controller.abort()
      observer?.disconnect()
    }
  }, [open, contentId, side, align, sideOffset, matchTriggerWidth, maxHeightCap])

  if (typeof document === 'undefined') return null

  const resolvedMinWidth = matchTriggerWidth
    ? typeof style?.minWidth === 'number'
      ? Math.max(position.minWidth ?? 0, style.minWidth)
      : (position.minWidth ?? style?.minWidth)
    : style?.minWidth

  const enterOffset
    = side === 'left' || side === 'right'
      ? { x: side === 'right' ? -4 : 4, y: 0 }
      : { x: 0, y: side === 'top' ? 4 : -4 }
  const transformOrigin = getPopoverTransformOrigin(side, align)
  const isWaitingForLayout = open && !positioned

  return createPortal(
    <LazyMotion features={domAnimation}>
      <AnimatePresence>
        {open && showOverlay && (
          <m.div
            key="overlay"
            aria-hidden="true"
            data-slot="popover-overlay"
            data-testid="popover-overlay"
            className="fixed inset-0 z-40 bg-black/30 backdrop-blur-xs"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={prefersReducedMotion ? REDUCED_MOTION : { duration: 0.14, ease: 'easeOut' }}
            onPointerDown={(event) => {
              event.stopPropagation()
              setOpen(false)
            }}
          />
        )}
      </AnimatePresence>
      <AnimatePresence>
        {open && (
          <m.div
            key="content"
            id={contentId}
            role="dialog"
            aria-label={rest['aria-label'] ?? 'Popover'}
            data-slot="popover-content"
            data-state={open ? 'open' : 'closed'}
            initial={
              prefersReducedMotion
                ? { opacity: 0 }
                : { opacity: 0, scale: 0.96, x: enterOffset.x, y: enterOffset.y }
            }
            animate={
              isWaitingForLayout
                ? (prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96, x: enterOffset.x, y: enterOffset.y })
                : { opacity: 1, scale: 1, x: 0, y: 0 }
            }
            exit={
              prefersReducedMotion
                ? { opacity: 0, transition: REDUCED_MOTION }
                : { opacity: 0, scale: 0.98, x: enterOffset.x / 2, y: enterOffset.y / 2, transition: POPOVER_EXIT }
            }
            transition={
              prefersReducedMotion
                ? REDUCED_MOTION
                : { default: POPOVER_SPRING, opacity: POPOVER_ENTER_FADE }
            }
            style={{
              position: 'fixed',
              top: position.top,
              left: position.left,
              width: style?.width,
              maxWidth: position.maxWidth,
              maxHeight: position.maxHeight,
              overflow: style?.overflow ?? 'hidden',
              transformOrigin,
              ...style,
              minWidth: resolvedMinWidth,
              pointerEvents: isWaitingForLayout ? 'none' : (style?.pointerEvents ?? 'auto')
            }}
            className={cn(
              'z-50 rounded-field border border-(--input-border-color)',
              !matchTriggerWidth && 'min-w-48',
              'bg-(--input-background) p-2 text-(--input-foreground) shadow-md backdrop-blur-xs outline-none',
              isWaitingForLayout && 'invisible',
              className
            )}
            {...(rest as Record<string, unknown>)}
          >
            {children}
          </m.div>
        )}
      </AnimatePresence>
    </LazyMotion>,
    document.body
  )
}

export const Popover = {
  Root,
  Trigger,
  Content
}
