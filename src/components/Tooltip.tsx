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
  type FocusEvent as ReactFocusEvent,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode
} from 'react'
import { createPortal } from 'react-dom'
import {
  AnimatePresence,
  domAnimation,
  LazyMotion,
  m,
  useReducedMotion
} from 'motion/react'

import { Slot, type SlotProps } from '#/components/Slot'
import { cn } from '#/utils/cn'

export type TooltipSide = 'top' | 'bottom' | 'left' | 'right'
export type TooltipAlign = 'start' | 'center' | 'end'

const DEFAULT_DELAY_DURATION = 700
const DEFAULT_SKIP_DELAY_DURATION = 300
const DEFAULT_CLOSE_DELAY = 150
const DEFAULT_COLLISION_PADDING = 8
const DEFAULT_ARROW_PADDING = 12
const TRANSITION_EASE: [number, number, number, number] = [0.16, 1, 0.3, 1]

let lastClosedAt = 0

function markTooltipClosed(): void {
  lastClosedAt = Date.now()
}

function getTooltipTriggerElement(triggerId: string): HTMLElement | null {
  if (typeof document === 'undefined') return null
  const escaped = triggerId.replaceAll('\\', '\\\\').replaceAll('"', '\\"')
  return document.querySelector<HTMLElement>(`[data-tooltip-trigger-id="${escaped}"]`)
}

interface TooltipTimers {
  open?: ReturnType<typeof setTimeout>
  close?: ReturnType<typeof setTimeout>
}

const tooltipTimers = new Map<string, TooltipTimers>()

function clearTooltipTimers(id: string): void {
  const entry = tooltipTimers.get(id)
  if (!entry) return
  if (entry.open !== undefined) clearTimeout(entry.open)
  if (entry.close !== undefined) clearTimeout(entry.close)
  tooltipTimers.delete(id)
}

interface TooltipProviderContextValue {
  delayDuration: number
  skipDelayDuration: number
  closeDelay: number
  disableHoverableContent: boolean
  registerClose: () => void
  isInstantPhase: (overrideTimeout?: number) => boolean
}

const TooltipProviderContext = createContext<TooltipProviderContextValue>({
  delayDuration: DEFAULT_DELAY_DURATION,
  skipDelayDuration: DEFAULT_SKIP_DELAY_DURATION,
  closeDelay: DEFAULT_CLOSE_DELAY,
  disableHoverableContent: false,
  registerClose: markTooltipClosed,
  isInstantPhase: (overrideTimeout) => {
    const skip = overrideTimeout ?? DEFAULT_SKIP_DELAY_DURATION
    return skip > 0 && Date.now() - lastClosedAt < skip
  }
})

export interface TooltipProviderProps {
  children: ReactNode
  delay?: number
  delayDuration?: number
  timeout?: number
  skipDelayDuration?: number
  closeDelay?: number
  disableHoverableContent?: boolean
}

export function TooltipProvider({
  children,
  delay,
  delayDuration = DEFAULT_DELAY_DURATION,
  timeout,
  skipDelayDuration = DEFAULT_SKIP_DELAY_DURATION,
  closeDelay = DEFAULT_CLOSE_DELAY,
  disableHoverableContent = false
}: TooltipProviderProps) {
  const resolvedDelay = delay ?? delayDuration
  const resolvedSkip = timeout ?? skipDelayDuration

  function isInstantPhase(overrideTimeout?: number): boolean {
    const skip = overrideTimeout ?? resolvedSkip
    return skip > 0 && Date.now() - lastClosedAt < skip
  }

  return (
    <TooltipProviderContext
      value={{
        delayDuration: resolvedDelay,
        skipDelayDuration: resolvedSkip,
        closeDelay,
        disableHoverableContent,
        registerClose: markTooltipClosed,
        isInstantPhase
      }}
    >
      {children}
    </TooltipProviderContext>
  )
}

interface TooltipContextValue {
  open: boolean
  setOpen: (open: boolean) => void
  triggerId: string
  contentId: string
  openWithDelay: (delayOverride?: number) => void
  cancelPendingOpen: () => void
  scheduleClose: (delayOverride?: number) => void
  cancelPendingClose: () => void
  disabled: boolean
  disableHoverableContent: boolean
  disableHoverablePopup: boolean
  isInstant: boolean
}

const TooltipContext = createContext<TooltipContextValue | null>(null)

function useTooltipContext(): TooltipContextValue {
  const ctx = use(TooltipContext)
  if (!ctx) {
    throw new Error('<Tooltip.*> precisa estar dentro de <Tooltip.Root>')
  }
  return ctx
}

export interface TooltipRootProps {
  children: ReactNode
  open?: boolean
  defaultOpen?: boolean
  onOpenChange?: (open: boolean) => void
  delay?: number
  delayDuration?: number
  timeout?: number
  skipDelayDuration?: number
  closeDelay?: number
  disabled?: boolean
  disableHoverableContent?: boolean
  disableHoverablePopup?: boolean
}

export function TooltipRoot({
  children,
  open: openProp,
  defaultOpen = false,
  onOpenChange,
  delay,
  delayDuration,
  timeout,
  skipDelayDuration,
  closeDelay,
  disabled = false,
  disableHoverableContent,
  disableHoverablePopup
}: TooltipRootProps) {
  const provider = use(TooltipProviderContext)
  const triggerId = useId()
  const contentId = useId()
  const [uncontrolledOpen, setUncontrolledOpen] = useState(defaultOpen)
  const [isInstant, setIsInstant] = useState(false)

  const isControlled = openProp !== undefined
  const open = (isControlled ? openProp : uncontrolledOpen) && !disabled
  const resolvedDelay = delay ?? delayDuration ?? provider.delayDuration
  const resolvedSkip = timeout ?? skipDelayDuration ?? provider.skipDelayDuration
  const resolvedCloseDelay = closeDelay ?? provider.closeDelay
  const resolvedDisableHoverable
    = disableHoverableContent ?? disableHoverablePopup ?? provider.disableHoverableContent ?? false

  function getTimers(): TooltipTimers {
    let entry = tooltipTimers.get(contentId)
    if (!entry) {
      entry = {}
      tooltipTimers.set(contentId, entry)
    }
    return entry
  }

  function setOpen(nextOpen: boolean) {
    clearTooltipTimers(contentId)
    if (!nextOpen) {
      provider.registerClose()
      setIsInstant(false)
    }
    if (!isControlled) setUncontrolledOpen(nextOpen)
    onOpenChange?.(nextOpen)
  }

  const onEscapeClose = useEffectEvent(() => {
    setOpen(false)
  })

  function openWithDelay(delayOverride?: number) {
    clearTooltipTimers(contentId)
    if (open || disabled) return
    const wait = delayOverride ?? resolvedDelay
    const instant = resolvedSkip > 0 && provider.isInstantPhase(resolvedSkip)
    if (wait <= 0 || instant) {
      setIsInstant(instant)
      setOpen(true)
    } else {
      setIsInstant(false)
      getTimers().open = setTimeout(() => setOpen(true), wait)
    }
  }

  function cancelPendingOpen() {
    const entry = tooltipTimers.get(contentId)
    if (entry?.open !== undefined) {
      clearTimeout(entry.open)
      entry.open = undefined
    }
  }

  function scheduleClose(delayOverride?: number) {
    clearTooltipTimers(contentId)
    if (!open) return
    const wait = delayOverride ?? resolvedCloseDelay
    if (wait <= 0) {
      setOpen(false)
    } else {
      getTimers().close = setTimeout(() => setOpen(false), wait)
    }
  }

  function cancelPendingClose() {
    const entry = tooltipTimers.get(contentId)
    if (entry?.close !== undefined) {
      clearTimeout(entry.close)
      entry.close = undefined
    }
  }

  useEffect(() => {
    if (!open || typeof document === 'undefined') return
    const controller = new AbortController()
    document.addEventListener(
      'keydown',
      (event) => {
        if (event.key === 'Escape') onEscapeClose()
      },
      { signal: controller.signal }
    )
    return () => controller.abort()
  }, [open])

  useEffect(() => {
    return () => clearTooltipTimers(contentId)
  }, [contentId])

  return (
    <TooltipContext
      value={{
        open,
        setOpen,
        triggerId,
        contentId,
        openWithDelay,
        cancelPendingOpen,
        scheduleClose,
        cancelPendingClose,
        disabled,
        disableHoverableContent: resolvedDisableHoverable,
        disableHoverablePopup: resolvedDisableHoverable,
        isInstant
      }}
    >
      {children}
    </TooltipContext>
  )
}

export type TooltipTriggerProps = ComponentPropsWithoutRef<'button'> & {
  asChild?: boolean
  delay?: number
  closeDelay?: number
  closeOnClick?: boolean
}

export function TooltipTrigger({
  asChild = false,
  delay,
  closeDelay,
  closeOnClick = true,
  children,
  onPointerEnter,
  onPointerLeave,
  onFocus,
  onBlur,
  onClick,
  onKeyDown,
  ...rest
}: TooltipTriggerProps) {
  const ctx = useTooltipContext()

  function handlePointerEnter(event: ReactPointerEvent<HTMLButtonElement>) {
    onPointerEnter?.(event)
    if (!event.defaultPrevented && !ctx.disabled) {
      ctx.cancelPendingClose()
      ctx.openWithDelay(delay)
    }
  }

  function handlePointerLeave(event: ReactPointerEvent<HTMLButtonElement>) {
    onPointerLeave?.(event)
    if (event.defaultPrevented || ctx.disabled) return
    ctx.cancelPendingOpen()
    const related = event.relatedTarget as Node | null
    const popupEl = document.getElementById(ctx.contentId)
    if (!related || !popupEl?.contains(related)) {
      ctx.scheduleClose(closeDelay)
    }
  }

  function handleFocus(event: ReactFocusEvent<HTMLButtonElement>) {
    onFocus?.(event)
    if (!event.defaultPrevented && !ctx.disabled) {
      ctx.cancelPendingClose()
      ctx.setOpen(true)
    }
  }

  function handleBlur(event: ReactFocusEvent<HTMLButtonElement>) {
    onBlur?.(event)
    if (event.defaultPrevented) return
    const related = event.relatedTarget as Node | null
    const popupEl = document.getElementById(ctx.contentId)
    if (!related || !popupEl?.contains(related)) {
      ctx.setOpen(false)
    }
  }

  function handleClick(event: ReactMouseEvent<HTMLButtonElement>) {
    onClick?.(event)
    if (closeOnClick && !ctx.disabled) {
      ctx.cancelPendingOpen()
      if (ctx.open) ctx.setOpen(false)
    }
  }

  function handleKeyDown(event: ReactKeyboardEvent<HTMLButtonElement>) {
    onKeyDown?.(event)
    if (event.key === 'Escape' && ctx.open) {
      ctx.setOpen(false)
    }
  }

  const dataState = ctx.open ? (ctx.isInstant ? 'instant-open' : 'delayed-open') : 'closed'

  const sharedProps = {
    'data-tooltip-trigger-id': ctx.triggerId,
    'aria-describedby': ctx.open ? ctx.contentId : undefined,
    'data-slot': 'tooltip-trigger',
    'data-state': dataState,
    'data-popup-open': ctx.open ? '' : undefined
  }

  if (asChild) {
    return (
      <Slot
        {...sharedProps}
        onPointerEnter={handlePointerEnter as SlotProps['onPointerEnter']}
        onPointerLeave={handlePointerLeave as SlotProps['onPointerLeave']}
        onFocus={handleFocus as SlotProps['onFocus']}
        onBlur={handleBlur as SlotProps['onBlur']}
        onClick={handleClick as SlotProps['onClick']}
        onKeyDown={handleKeyDown as SlotProps['onKeyDown']}
        {...(rest as SlotProps)}
      >
        {children}
      </Slot>
    )
  }

  return (
    <button
      type="button"
      {...sharedProps}
      onPointerEnter={handlePointerEnter}
      onPointerLeave={handlePointerLeave}
      onFocus={handleFocus}
      onBlur={handleBlur}
      onClick={handleClick}
      onKeyDown={handleKeyDown}
      {...rest}
    >
      {children}
    </button>
  )
}

const TooltipPortalContext = createContext(false)

export function TooltipPortal({
  children,
  container = typeof document !== 'undefined' ? document.body : null
}: {
  children: ReactNode
  container?: Element | DocumentFragment | null
}) {
  return container
    ? createPortal(<TooltipPortalContext value>{children}</TooltipPortalContext>, container)
    : null
}

interface PositionResult {
  top: number
  left: number
  side: TooltipSide
  align: TooltipAlign
  arrowLeft?: number
  arrowTop?: number
  transformOrigin: string
  triggerWidth: number
  triggerHeight: number
  availableWidth: number
  availableHeight: number
}

function computeTooltipPosition(
  triggerRect: DOMRect,
  popupWidth: number,
  popupHeight: number,
  options: {
    side: TooltipSide
    align: TooltipAlign
    sideOffset: number
    alignOffset: number
    avoidCollisions: boolean
    collisionPadding: number
    arrowPadding: number
  }
): PositionResult {
  const vw = typeof window !== 'undefined' ? window.innerWidth : 1024
  const vh = typeof window !== 'undefined' ? window.innerHeight : 768
  const { side, align, sideOffset, alignOffset, avoidCollisions, collisionPadding, arrowPadding }
    = options
  const availableWidth = Math.max(0, vw - collisionPadding * 2)
  const availableHeight = Math.max(0, vh - collisionPadding * 2)

  function calcCoords(currentSide: TooltipSide) {
    let top: number
    let left: number
    if (currentSide === 'top' || currentSide === 'bottom') {
      const center = triggerRect.left + triggerRect.width / 2
      left
        = align === 'start'
          ? triggerRect.left + alignOffset
          : align === 'end'
            ? triggerRect.right - popupWidth - alignOffset
            : center - popupWidth / 2 + alignOffset
      top
        = currentSide === 'top'
          ? triggerRect.top - popupHeight - sideOffset
          : triggerRect.bottom + sideOffset
    } else {
      const center = triggerRect.top + triggerRect.height / 2
      top
        = align === 'start'
          ? triggerRect.top + alignOffset
          : align === 'end'
            ? triggerRect.bottom - popupHeight - alignOffset
            : center - popupHeight / 2 + alignOffset
      left
        = currentSide === 'left'
          ? triggerRect.left - popupWidth - sideOffset
          : triggerRect.right + sideOffset
    }
    return { top, left }
  }

  function hasCollision(currentSide: TooltipSide, top: number, left: number) {
    if (currentSide === 'top') return top < collisionPadding
    if (currentSide === 'bottom') return top + popupHeight > vh - collisionPadding
    if (currentSide === 'left') return left < collisionPadding
    if (currentSide === 'right') return left + popupWidth > vw - collisionPadding
    return false
  }

  function oppositeSide(currentSide: TooltipSide): TooltipSide {
    switch (currentSide) {
      case 'top':
        return 'bottom'
      case 'bottom':
        return 'top'
      case 'left':
        return 'right'
      case 'right':
        return 'left'
    }
  }

  let finalSide = side
  let { top, left } = calcCoords(finalSide)

  if (avoidCollisions && hasCollision(finalSide, top, left)) {
    const opp = oppositeSide(finalSide)
    const alt = calcCoords(opp)
    if (!hasCollision(opp, alt.top, alt.left)) {
      finalSide = opp
      top = alt.top
      left = alt.left
    }
  }

  left = Math.min(
    Math.max(left, collisionPadding),
    Math.max(collisionPadding, vw - popupWidth - collisionPadding)
  )
  top = Math.min(
    Math.max(top, collisionPadding),
    Math.max(collisionPadding, vh - popupHeight - collisionPadding)
  )

  let arrowLeft: number | undefined
  let arrowTop: number | undefined
  if (finalSide === 'top' || finalSide === 'bottom') {
    const center = triggerRect.left + triggerRect.width / 2
    const min = arrowPadding
    const max = Math.max(arrowPadding, popupWidth - arrowPadding)
    arrowLeft = Math.min(Math.max(center - left, min), max)
  } else {
    const center = triggerRect.top + triggerRect.height / 2
    const min = arrowPadding
    const max = Math.max(arrowPadding, popupHeight - arrowPadding)
    arrowTop = Math.min(Math.max(center - top, min), max)
  }

  const alignToken
    = align === 'start'
      ? finalSide === 'top' || finalSide === 'bottom'
        ? 'left'
        : 'top'
      : align === 'end'
        ? finalSide === 'top' || finalSide === 'bottom'
          ? 'right'
          : 'bottom'
        : 'center'

  let transformOrigin = 'center center'
  if (finalSide === 'top') transformOrigin = `${alignToken} bottom`
  else if (finalSide === 'bottom') transformOrigin = `${alignToken} top`
  else if (finalSide === 'left') transformOrigin = `right ${alignToken}`
  else if (finalSide === 'right') transformOrigin = `left ${alignToken}`

  return {
    top: Math.round(top),
    left: Math.round(left),
    side: finalSide,
    align,
    arrowLeft: arrowLeft === undefined ? undefined : Math.round(arrowLeft),
    arrowTop: arrowTop === undefined ? undefined : Math.round(arrowTop),
    transformOrigin,
    triggerWidth: Math.round(triggerRect.width),
    triggerHeight: Math.round(triggerRect.height),
    availableWidth: Math.round(availableWidth),
    availableHeight: Math.round(availableHeight)
  }
}

function samePosition(a: PositionResult | null, b: PositionResult | null): boolean {
  if (a === b) return true
  if (!a || !b) return false
  return (
    a.top === b.top
    && a.left === b.left
    && a.side === b.side
    && a.align === b.align
    && a.arrowLeft === b.arrowLeft
    && a.arrowTop === b.arrowTop
    && a.transformOrigin === b.transformOrigin
    && a.triggerWidth === b.triggerWidth
    && a.triggerHeight === b.triggerHeight
    && a.availableWidth === b.availableWidth
    && a.availableHeight === b.availableHeight
  )
}

interface TooltipPositionerContextValue {
  side: TooltipSide
  align: TooltipAlign
  arrowLeft?: number
  arrowTop?: number
  transformOrigin: string
  onPopupExitComplete?: () => void
}

const TooltipPositionerContext = createContext<TooltipPositionerContextValue>({
  side: 'top',
  align: 'center',
  transformOrigin: 'center bottom'
})

function useTooltipPositioner(): TooltipPositionerContextValue {
  return use(TooltipPositionerContext)
}

export type TooltipPositionerProps = ComponentPropsWithoutRef<'div'> & {
  side?: TooltipSide
  align?: TooltipAlign
  sideOffset?: number
  alignOffset?: number
  avoidCollisions?: boolean
  collisionPadding?: number
  arrowPadding?: number
}

export function TooltipPositioner({
  children,
  className,
  style,
  side = 'top',
  align = 'center',
  sideOffset = 4,
  alignOffset = 0,
  avoidCollisions = true,
  collisionPadding = DEFAULT_COLLISION_PADDING,
  arrowPadding = DEFAULT_ARROW_PADDING,
  ...rest
}: TooltipPositionerProps) {
  const ctx = useTooltipContext()
  const isPortalled = use(TooltipPortalContext)
  const [exited, setExited] = useState(!ctx.open)
  const [position, setPosition] = useState<PositionResult | null>(null)

  if (ctx.open && exited) {
    setExited(false)
  }

  const onUpdatePosition = useEffectEvent(() => {
    const triggerEl = getTooltipTriggerElement(ctx.triggerId)
    const popupEl = document.getElementById(ctx.contentId)
    if (!triggerEl || !triggerEl.isConnected) return
    const triggerRect = triggerEl.getBoundingClientRect()
    const popupRect = popupEl?.getBoundingClientRect()
    const next = computeTooltipPosition(
      triggerRect,
      popupRect?.width || popupEl?.offsetWidth || 120,
      popupRect?.height || popupEl?.offsetHeight || 32,
      { side, align, sideOffset, alignOffset, avoidCollisions, collisionPadding, arrowPadding }
    )
    setPosition((prev) => (samePosition(prev, next) ? prev : next))
  })

  useLayoutEffect(() => {
    if (!ctx.open) return
    const frame = requestAnimationFrame(onUpdatePosition)
    const controller = new AbortController()
    window.addEventListener('resize', onUpdatePosition, {
      passive: true,
      signal: controller.signal
    })
    window.addEventListener('scroll', onUpdatePosition, {
      passive: true,
      capture: true,
      signal: controller.signal
    })

    const triggerEl = getTooltipTriggerElement(ctx.triggerId)
    const popupEl = document.getElementById(ctx.contentId)
    let observer: ResizeObserver | undefined
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(onUpdatePosition)
      if (triggerEl) observer.observe(triggerEl)
      if (popupEl) observer.observe(popupEl)
    }

    return () => {
      cancelAnimationFrame(frame)
      controller.abort()
      observer?.disconnect()
    }
  }, [ctx.open, ctx.triggerId, ctx.contentId, side, align, sideOffset, alignOffset, avoidCollisions, collisionPadding, arrowPadding])

  if (!ctx.open && exited) return null

  const currentSide = position?.side ?? side
  const currentAlign = position?.align ?? align
  const transformOrigin = position?.transformOrigin ?? 'center bottom'

  const element = (
    <div
      data-slot="tooltip-positioner"
      data-side={currentSide}
      data-align={currentAlign}
      style={
        {
          'position': 'fixed',
          'top': position?.top ?? 0,
          'left': position?.left ?? 0,
          'zIndex': 50,
          'pointerEvents': 'none',
          transformOrigin,
          '--transform-origin': transformOrigin,
          '--radix-tooltip-content-transform-origin': transformOrigin,
          '--radix-tooltip-trigger-width': `${position?.triggerWidth ?? 0}px`,
          '--radix-tooltip-trigger-height': `${position?.triggerHeight ?? 0}px`,
          '--radix-tooltip-content-available-width': `${position?.availableWidth ?? 0}px`,
          '--radix-tooltip-content-available-height': `${position?.availableHeight ?? 0}px`,
          ...style
        } as CSSProperties
      }
      className={cn('pointer-events-none', className)}
      {...rest}
    >
      <TooltipPositionerContext
        value={{
          side: currentSide,
          align: currentAlign,
          arrowLeft: position?.arrowLeft,
          arrowTop: position?.arrowTop,
          transformOrigin,
          onPopupExitComplete: () => setExited(true)
        }}
      >
        {children}
      </TooltipPositionerContext>
    </div>
  )

  if (!isPortalled && typeof document !== 'undefined') {
    return createPortal(<TooltipPortalContext value>{element}</TooltipPortalContext>, document.body)
  }
  return element
}

export type TooltipPopupProps = Omit<
  ComponentPropsWithoutRef<'div'>,
  'onDrag' | 'onDragStart' | 'onDragEnd' | 'onAnimationStart'
> & {
  asChild?: boolean
}

export function TooltipPopup({
  children,
  asChild = false,
  className,
  style,
  onPointerEnter,
  onPointerLeave,
  ...rest
}: TooltipPopupProps) {
  const ctx = useTooltipContext()
  const pos = useTooltipPositioner()
  const prefersReducedMotion = useReducedMotion()

  function handlePointerEnter(event: ReactPointerEvent<HTMLDivElement>) {
    onPointerEnter?.(event)
    if (!event.defaultPrevented && !ctx.disableHoverableContent) {
      ctx.cancelPendingClose()
    }
  }

  function handlePointerLeave(event: ReactPointerEvent<HTMLDivElement>) {
    onPointerLeave?.(event)
    if (event.defaultPrevented || ctx.disableHoverableContent) return
    const related = event.relatedTarget as Node | null
    const triggerEl = getTooltipTriggerElement(ctx.triggerId)
    if (!related || !triggerEl?.contains(related)) {
      ctx.scheduleClose()
    }
  }

  const isInstant = ctx.isInstant
  const dataState = ctx.open ? (isInstant ? 'instant-open' : 'delayed-open') : 'closed'

  return (
    <LazyMotion features={domAnimation}>
      <AnimatePresence onExitComplete={pos.onPopupExitComplete}>
        {ctx.open
          && (asChild
            ? (
                <Slot
                  id={ctx.contentId}
                  role="tooltip"
                  data-slot="tooltip-content"
                  data-side={pos.side}
                  data-align={pos.align}
                  data-state={dataState}
                  data-instant={isInstant ? '' : undefined}
                  style={{ transformOrigin: pos.transformOrigin, pointerEvents: 'auto', ...style }}
                  onPointerEnter={handlePointerEnter as SlotProps['onPointerEnter']}
                  onPointerLeave={handlePointerLeave as SlotProps['onPointerLeave']}
                  {...(rest as SlotProps)}
                >
                  {children}
                </Slot>
              )
            : (
                <m.div
                  id={ctx.contentId}
                  role="tooltip"
                  data-slot="tooltip-content"
                  data-side={pos.side}
                  data-align={pos.align}
                  data-state={dataState}
                  data-instant={isInstant ? '' : undefined}
                  initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.98 }}
                  animate={prefersReducedMotion ? { opacity: 1 } : { opacity: 1, scale: 1 }}
                  exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.98 }}
                  transition={{
                    duration: isInstant || prefersReducedMotion ? 0 : 0.12,
                    ease: TRANSITION_EASE
                  }}
                  style={{ transformOrigin: pos.transformOrigin, pointerEvents: 'auto', ...style }}
                  className={cn(
                    'relative w-max max-w-xs rounded-md border px-3 py-1.5 text-xs shadow-md select-none',
                    'border-(--input-border-color) bg-(--button-secondary-background) text-(--button-secondary-foreground)',
                    className
                  )}
                  onPointerEnter={handlePointerEnter}
                  onPointerLeave={handlePointerLeave}
                  {...(rest as Record<string, unknown>)}
                >
                  {children}
                </m.div>
              ))}
      </AnimatePresence>
    </LazyMotion>
  )
}

export type TooltipArrowProps = ComponentPropsWithoutRef<'div'> & {
  asChild?: boolean
}

export function TooltipArrow({
  className,
  style,
  asChild = false,
  children,
  ...rest
}: TooltipArrowProps) {
  const { side, arrowLeft, arrowTop } = useTooltipPositioner()
  const isVertical = side === 'top' || side === 'bottom'

  const mergedStyle: CSSProperties = {
    ...style,
    ...(isVertical && arrowLeft !== undefined ? { left: `${arrowLeft}px` } : {}),
    ...(!isVertical && arrowTop !== undefined ? { top: `${arrowTop}px` } : {})
  }

  if (asChild) {
    return (
      <Slot
        data-slot="tooltip-arrow"
        data-side={side}
        aria-hidden="true"
        style={mergedStyle}
        className={className}
        {...(rest as SlotProps)}
      >
        {children}
      </Slot>
    )
  }

  return (
    <div
      data-slot="tooltip-arrow"
      data-side={side}
      aria-hidden="true"
      style={mergedStyle}
      className={cn(
        'absolute size-2 rotate-45 border-(--input-border-color) bg-(--button-secondary-background)',
        side === 'top' && '-bottom-1 border-r border-b',
        side === 'bottom' && '-top-1 border-t border-l',
        side === 'left' && '-right-1 border-t border-r',
        side === 'right' && '-left-1 border-b border-l',
        isVertical && arrowLeft === undefined && 'left-1/2 -translate-x-1/2',
        !isVertical && arrowTop === undefined && 'top-1/2 -translate-y-1/2',
        className
      )}
      {...rest}
    >
      {children}
    </div>
  )
}

export type TooltipContentProps = TooltipPopupProps & {
  side?: TooltipSide
  align?: TooltipAlign
  sideOffset?: number
  alignOffset?: number
  avoidCollisions?: boolean
  collisionPadding?: number
  arrowPadding?: number
  arrow?: boolean
  portalled?: boolean
}

export function TooltipContent({
  children,
  side = 'top',
  align = 'center',
  sideOffset = 4,
  alignOffset = 0,
  avoidCollisions = true,
  collisionPadding,
  arrowPadding,
  arrow = false,
  portalled = true,
  asChild = false,
  ...rest
}: TooltipContentProps) {
  const isPortalled = use(TooltipPortalContext)
  const body = arrow
    ? (
        <>
          {children}
          <TooltipArrow />
        </>
      )
    : children

  const positioned = (
    <TooltipPositioner
      side={side}
      align={align}
      sideOffset={sideOffset}
      alignOffset={alignOffset}
      avoidCollisions={avoidCollisions}
      collisionPadding={collisionPadding}
      arrowPadding={arrowPadding}
    >
      <TooltipPopup asChild={asChild} {...rest}>
        {body}
      </TooltipPopup>
    </TooltipPositioner>
  )

  if (portalled && !isPortalled) {
    return <TooltipPortal>{positioned}</TooltipPortal>
  }
  return positioned
}

export const Tooltip = {
  Provider: TooltipProvider,
  Root: TooltipRoot,
  Trigger: TooltipTrigger,
  Portal: TooltipPortal,
  Content: TooltipContent,
  Arrow: TooltipArrow,
  Positioner: TooltipPositioner,
  Popup: TooltipPopup
}

export {
  TooltipProvider as Provider,
  TooltipRoot as Root,
  TooltipTrigger as Trigger,
  TooltipPortal as Portal,
  TooltipContent as Content,
  TooltipArrow as Arrow,
  TooltipPositioner as Positioner,
  TooltipPopup as Popup
}
