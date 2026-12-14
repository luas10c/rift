import {
  createContext,
  use,
  useEffect,
  useEffectEvent,
  useId,
  useRef,
  useState,
  type ComponentPropsWithoutRef,
  type PointerEvent as ReactPointerEvent,
  type ReactNode
} from 'react'
import { createPortal } from 'react-dom'
import {
  AnimatePresence,
  LazyMotion,
  domMax,
  m,
  useDragControls,
  useReducedMotion,
  type DragControls,
  type HTMLMotionProps,
  type PanInfo
} from 'motion/react'

import { Slot } from '#/components/Slot'
import { cn } from '#/utils/cn'

export type DrawerDirection = 'top' | 'bottom' | 'left' | 'right'

export interface DrawerContextValue {
  open: boolean
  setOpen: (open: boolean) => void
  closeDrawer: () => void
  direction: DrawerDirection
  dismissible: boolean
  modal: boolean
  handleOnly: boolean
  closeThreshold: number
  resizable: boolean
  width: number | null
  setWidth: (width: number | null) => void
  isResizing: boolean
  setIsResizing: (resizing: boolean) => void
  minWidth: number
  maxWidthRatio: number
  storageKey?: string
  titleId: string
  descriptionId: string
  contentId: string
  dragControls: DragControls
}

export const DrawerContext = createContext<DrawerContextValue | null>(null)

export function useDrawerContext(): DrawerContextValue {
  const context = use(DrawerContext)
  if (!context) {
    throw new Error('useDrawerContext must be used within a Drawer.Root')
  }
  return context
}

export const useDrawer = useDrawerContext

export interface DrawerRootProps {
  children?: ReactNode
  open?: boolean
  defaultOpen?: boolean
  onOpenChange?: (open: boolean) => void
  onClose?: () => void
  direction?: DrawerDirection
  dismissible?: boolean
  modal?: boolean
  handleOnly?: boolean
  closeThreshold?: number
  resizable?: boolean
  defaultWidth?: number
  minWidth?: number
  maxWidthRatio?: number
  storageKey?: string
}

export const DEFAULT_MIN_DRAWER_WIDTH = 320
export const DEFAULT_MAX_DRAWER_WIDTH_RATIO = 0.9

const DEFAULT_CLOSE_THRESHOLD = 0.25
const MOMENTUM_DECELERATION = 0.992
const DISMISS_VELOCITY_THRESHOLD = 450

function isVerticalDirection(direction: DrawerDirection): boolean {
  return direction === 'top' || direction === 'bottom'
}

export function clampDrawerWidth(
  width: number,
  viewportWidth: number,
  minWidth = DEFAULT_MIN_DRAWER_WIDTH,
  maxWidthRatio = DEFAULT_MAX_DRAWER_WIDTH_RATIO
): number {
  const safeWidth = Number.isFinite(width) ? width : minWidth
  if (!Number.isFinite(viewportWidth) || viewportWidth <= 0) {
    return Math.max(0, Math.round(safeWidth))
  }
  const maxWidth = Math.floor(viewportWidth * maxWidthRatio)
  const effectiveMin = Math.min(minWidth, maxWidth)
  return Math.round(Math.min(Math.max(safeWidth, effectiveMin), maxWidth))
}

export function computeResizedDrawerWidth({
  direction,
  startWidth,
  startClientX,
  clientX,
  viewportWidth,
  minWidth = DEFAULT_MIN_DRAWER_WIDTH,
  maxWidthRatio = DEFAULT_MAX_DRAWER_WIDTH_RATIO
}: {
  direction: 'left' | 'right'
  startWidth: number
  startClientX: number
  clientX: number
  viewportWidth: number
  minWidth?: number
  maxWidthRatio?: number
}): number {
  const delta = direction === 'right' ? startClientX - clientX : clientX - startClientX
  return clampDrawerWidth(startWidth + delta, viewportWidth, minWidth, maxWidthRatio)
}

function getViewportWidth(): number {
  return typeof window === 'undefined' ? 1280 : window.innerWidth
}

function readPersistedDrawerWidth(
  storageKey: string | undefined,
  viewportWidth: number,
  minWidth: number,
  maxWidthRatio: number
): number | null {
  if (!storageKey || typeof window === 'undefined') return null
  try {
    const raw = window.localStorage.getItem(storageKey)
    if (!raw) return null
    const parsed = Number(raw)
    if (!Number.isFinite(parsed) || parsed <= 0) return null
    return clampDrawerWidth(parsed, viewportWidth, minWidth, maxWidthRatio)
  } catch {
    return null
  }
}

function writePersistedDrawerWidth(storageKey: string | undefined, width: number): void {
  if (!storageKey || typeof window === 'undefined') return
  try {
    window.localStorage.setItem(storageKey, String(Math.round(width)))
  } catch {
    return
  }
}

function projectMomentum(velocity: number): number {
  return ((velocity / 1000) * MOMENTUM_DECELERATION) / (1 - MOMENTUM_DECELERATION)
}

function getSignedDismissMetric(direction: DrawerDirection, value: number): number {
  return direction === 'right' || direction === 'bottom' ? value : -value
}

function getSlideOffset(direction: DrawerDirection): { x?: string, y?: string } {
  switch (direction) {
    case 'right':
      return { x: '100%' }
    case 'left':
      return { x: '-100%' }
    case 'bottom':
      return { y: '100%' }
    case 'top':
      return { y: '-100%' }
  }
}

function getContentDirectionClass(direction: DrawerDirection): string {
  switch (direction) {
    case 'right':
      return 'drawer-content-right'
    case 'left':
      return 'top-10 bottom-0 left-0 w-full max-w-sm rounded-r-xl border-r bg-drawer p-0'
    case 'bottom':
      return 'inset-x-0 bottom-0 max-h-dvh rounded-t-xl border-t bg-drawer px-6 pt-9 pb-6'
    case 'top':
      return 'inset-x-0 top-10 max-h-dvh rounded-b-xl border-b bg-drawer px-6 pt-6 pb-9'
  }
}

function getHandleEdgeClass(direction: DrawerDirection): string {
  switch (direction) {
    case 'right':
      return 'inset-y-0 left-0 w-6'
    case 'left':
      return 'inset-y-0 right-0 w-6'
    case 'bottom':
      return 'inset-x-0 top-0 h-6'
    case 'top':
      return 'inset-x-0 bottom-0 h-6'
  }
}

function getHandleBarClass(direction: DrawerDirection): string {
  return isVerticalDirection(direction)
    ? 'drawer-handle-bar h-1 w-12'
    : 'drawer-handle-bar h-12 w-1'
}

function isScrollableElement(el: HTMLElement): boolean {
  if (el.scrollHeight <= el.clientHeight && el.scrollWidth <= el.clientWidth) {
    return false
  }
  const style = window.getComputedStyle(el)
  return /(auto|scroll|overlay)/.test(style.overflowY)
    || /(auto|scroll|overlay)/.test(style.overflowX)
}

export function DrawerRoot({
  children,
  open,
  defaultOpen = false,
  onOpenChange,
  onClose,
  direction = 'bottom',
  dismissible = true,
  modal = true,
  handleOnly = false,
  closeThreshold = DEFAULT_CLOSE_THRESHOLD,
  resizable,
  defaultWidth,
  minWidth = DEFAULT_MIN_DRAWER_WIDTH,
  maxWidthRatio = DEFAULT_MAX_DRAWER_WIDTH_RATIO,
  storageKey
}: DrawerRootProps) {
  const titleId = useId()
  const descriptionId = useId()
  const contentId = useId()
  const dragControls = useDragControls()
  const [uncontrolledOpen, setUncontrolledOpen] = useState(defaultOpen)
  const resolvedOpen = open ?? uncontrolledOpen
  const isResizable = resizable ?? !isVerticalDirection(direction)

  const [width, setWidth] = useState<number | null>(() => {
    if (!isResizable) return null
    const vw = getViewportWidth()
    const persisted = readPersistedDrawerWidth(storageKey, vw, minWidth, maxWidthRatio)
    if (persisted !== null) return persisted
    if (defaultWidth !== undefined) {
      return clampDrawerWidth(defaultWidth, vw, minWidth, maxWidthRatio)
    }
    return null
  })
  const [isResizing, setIsResizing] = useState(false)

  useEffect(() => {
    if (!isResizable || typeof window === 'undefined') return

    const handleWindowResize = () => {
      setWidth((prev) => (prev === null ? null : clampDrawerWidth(prev, window.innerWidth, minWidth, maxWidthRatio)))
    }

    window.addEventListener('resize', handleWindowResize)
    return () => {
      window.removeEventListener('resize', handleWindowResize)
    }
  }, [isResizable, minWidth, maxWidthRatio])

  const clampedWidth = isResizable && width !== null
    ? clampDrawerWidth(width, getViewportWidth(), minWidth, maxWidthRatio)
    : null

  function setOpen(nextOpen: boolean) {
    if (open === undefined) {
      setUncontrolledOpen(nextOpen)
    }
    onOpenChange?.(nextOpen)
    if (!nextOpen) {
      onClose?.()
    }
  }

  function closeDrawer() {
    if (!dismissible) return
    setOpen(false)
  }

  const handleEscapeClose = useEffectEvent(() => {
    setOpen(false)
  })

  useEffect(() => {
    if (!resolvedOpen || typeof document === 'undefined') return

    const controller = new AbortController()
    const { signal } = controller
    const previousFocused = document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null

    const drawerEl = document.getElementById(contentId)
    if (drawerEl && !drawerEl.contains(previousFocused)) {
      drawerEl.focus({ preventScroll: true })
    }

    document.addEventListener(
      'keydown',
      (event) => {
        if (event.key === 'Escape' && dismissible) {
          event.stopPropagation()
          handleEscapeClose()
        }
      },
      { signal }
    )

    if (!modal) {
      return () => {
        controller.abort()
        previousFocused?.focus?.({ preventScroll: true })
      }
    }

    const previousBodyOverflow = document.body.style.overflow
    const previousRootOverflow = document.documentElement.style.overflow
    document.body.style.overflow = 'hidden'
    document.documentElement.style.overflow = 'hidden'

    const lockedScrollers: Array<{ el: HTMLElement, overflowX: string, overflowY: string }> = []
    for (const el of document.querySelectorAll<HTMLElement>('*')) {
      if (drawerEl?.contains(el)) continue
      if (!isScrollableElement(el)) continue
      lockedScrollers.push({
        el,
        overflowX: el.style.overflowX,
        overflowY: el.style.overflowY
      })
      el.style.overflowX = 'hidden'
      el.style.overflowY = 'hidden'
    }

    const blockOutsideScroll = (event: Event) => {
      const target = event.target as Node | null
      const activeDrawer = document.getElementById(contentId)
      if (!activeDrawer || !target || !activeDrawer.contains(target)) {
        event.preventDefault()
      }
    }

    window.addEventListener('wheel', blockOutsideScroll, { passive: false, capture: true, signal })
    window.addEventListener('touchmove', blockOutsideScroll, { passive: false, capture: true, signal })

    return () => {
      controller.abort()
      document.body.style.overflow = previousBodyOverflow
      document.documentElement.style.overflow = previousRootOverflow
      for (const { el, overflowX, overflowY } of lockedScrollers) {
        el.style.overflowX = overflowX
        el.style.overflowY = overflowY
      }
      previousFocused?.focus?.({ preventScroll: true })
    }
  }, [resolvedOpen, dismissible, modal, contentId])

  const contextValue: DrawerContextValue = {
    open: resolvedOpen,
    setOpen,
    closeDrawer,
    direction,
    dismissible,
    modal,
    handleOnly,
    closeThreshold,
    resizable: isResizable,
    width: clampedWidth,
    setWidth,
    isResizing,
    setIsResizing,
    minWidth,
    maxWidthRatio,
    storageKey,
    titleId,
    descriptionId,
    contentId,
    dragControls
  }

  return (
    <LazyMotion features={domMax}>
      <DrawerContext value={contextValue}>
        {children}
      </DrawerContext>
    </LazyMotion>
  )
}

export const DrawerNestedRoot = DrawerRoot

export interface DrawerTriggerProps extends ComponentPropsWithoutRef<'button'> {
  asChild?: boolean
}

export function DrawerTrigger({
  asChild = false,
  onClick,
  children,
  ...props
}: DrawerTriggerProps) {
  const { setOpen } = useDrawerContext()

  function handleClick(event: React.MouseEvent<HTMLButtonElement>) {
    onClick?.(event)
    if (!event.defaultPrevented) {
      setOpen(true)
    }
  }

  if (asChild) {
    return (
      <Slot onClick={handleClick} {...props}>
        {children}
      </Slot>
    )
  }

  return (
    <button type="button" onClick={handleClick} {...props}>
      {children}
    </button>
  )
}

export interface DrawerPortalProps {
  children?: ReactNode
  container?: Element | null
}

export function DrawerPortal({ children, container }: DrawerPortalProps) {
  const { open, contentId } = useDrawerContext()

  if (typeof document === 'undefined') return null

  return createPortal(
    <AnimatePresence>
      {open ? <div key={contentId} className="contents">{children}</div> : null}
    </AnimatePresence>,
    container ?? document.body
  )
}

export type DrawerOverlayProps = Omit<HTMLMotionProps<'div'>, 'children'>

export function DrawerOverlay({ className, onPointerDown, ...props }: DrawerOverlayProps) {
  const { open, dismissible, modal, closeDrawer } = useDrawerContext()
  const prefersReducedMotion = useReducedMotion()

  if (!modal || !open) return null

  function handlePointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    onPointerDown?.(event)
    if (!event.defaultPrevented && dismissible) {
      closeDrawer()
    }
  }

  return (
    <m.div
      data-drawer-overlay=""
      aria-hidden="true"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: prefersReducedMotion ? 0.01 : 0.2, ease: 'easeOut' }}
      onPointerDown={handlePointerDown}
      className={cn('drawer-overlay', className)}
      {...props}
    />
  )
}

export interface DrawerContentProps extends HTMLMotionProps<'div'> {
  children?: ReactNode
}

export function DrawerContent({
  className,
  children,
  onDragEnd,
  style,
  ...props
}: DrawerContentProps) {
  const {
    direction,
    dismissible,
    modal,
    handleOnly,
    closeThreshold,
    resizable,
    width,
    isResizing,
    closeDrawer,
    titleId,
    descriptionId,
    contentId,
    dragControls
  } = useDrawerContext()
  const prefersReducedMotion = useReducedMotion()

  const vertical = isVerticalDirection(direction)
  const slideOffset = getSlideOffset(direction)
  const dragAxis = !resizable && dismissible ? (vertical ? 'y' : 'x') : false

  const dragConstraints = vertical
    ? (direction === 'bottom' ? { top: 0 } : { bottom: 0 })
    : (direction === 'right' ? { left: 0 } : { right: 0 })

  const dragElastic = vertical
    ? (direction === 'bottom' ? { top: 0.1, bottom: 0.5 } : { top: 0.5, bottom: 0.1 })
    : (direction === 'right' ? { left: 0.1, right: 0.5 } : { left: 0.5, right: 0.1 })

  const transition = prefersReducedMotion
    ? { duration: 0.01 }
    : { type: 'spring' as const, bounce: 0, duration: 0.35 }

  function handleDragEnd(event: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) {
    onDragEnd?.(event, info)
    if (!dismissible || resizable) return

    const rawOffset = vertical ? info.offset.y : info.offset.x
    const rawVelocity = vertical ? info.velocity.y : info.velocity.x
    const dismissOffset = getSignedDismissMetric(direction, rawOffset)
    const dismissVelocity = getSignedDismissMetric(direction, rawVelocity)

    const el = document.getElementById(contentId)
    const rect = el?.getBoundingClientRect()
    const dimension = vertical ? (rect?.height || 400) : (rect?.width || 400)
    const projectedOffset = dismissOffset + projectMomentum(dismissVelocity)

    if (
      dismissVelocity >= DISMISS_VELOCITY_THRESHOLD
      || dismissOffset >= dimension * closeThreshold
      || projectedOffset >= dimension * 0.5
    ) {
      closeDrawer()
    }
  }

  const resolvedStyle = {
    ...style,
    ...(resizable && width !== null ? { width: `${width}px`, maxWidth: 'none' } : {}),
    ...(isResizing ? { transition: 'none' } : {})
  }

  return (
    <m.div
      id={contentId}
      role="dialog"
      aria-modal={modal}
      aria-labelledby={titleId}
      aria-describedby={descriptionId}
      tabIndex={-1}
      data-drawer-content=""
      data-drawer-direction={direction}
      data-drawer-resizing={isResizing ? '' : undefined}
      initial={slideOffset}
      animate={{ x: 0, y: 0 }}
      exit={slideOffset}
      transition={transition}
      drag={dragAxis}
      dragControls={dragControls}
      dragListener={!resizable && dismissible && !handleOnly}
      dragConstraints={dragConstraints}
      dragElastic={dragElastic}
      dragSnapToOrigin
      onDragEnd={handleDragEnd}
      style={resolvedStyle}
      className={cn(
        'drawer-content outline-none',
        getContentDirectionClass(direction),
        className
      )}
      {...props}
    >
      {children}
    </m.div>
  )
}

export interface DrawerHandleProps extends ComponentPropsWithoutRef<'div'> {
  preventCycle?: boolean
}

export function DrawerHandle({
  className,
  children,
  onPointerDown,
  onPointerMove,
  onPointerUp,
  onPointerCancel,
  onLostPointerCapture,
  ...props
}: DrawerHandleProps) {
  const {
    direction,
    dismissible,
    resizable,
    width,
    setWidth,
    isResizing,
    setIsResizing,
    minWidth,
    maxWidthRatio,
    storageKey,
    contentId,
    dragControls
  } = useDrawerContext()

  const resizeSessionRef = useRef<{
    pointerId: number
    startX: number
    startWidth: number
    latestWidth: number
    prevUserSelect: string
    prevCursor: string
  } | null>(null)

  const restoreBodyStyles = () => {
    const session = resizeSessionRef.current
    if (!session || typeof document === 'undefined') return
    document.body.style.userSelect = session.prevUserSelect
    document.body.style.cursor = session.prevCursor
  }

  useEffect(() => {
    return () => {
      if (resizeSessionRef.current) {
        restoreBodyStyles()
        resizeSessionRef.current = null
      }
    }
  }, [])

  const finishResize = (event?: ReactPointerEvent<HTMLDivElement>) => {
    const session = resizeSessionRef.current
    if (!session) return
    if (event && event.pointerId !== session.pointerId) return

    restoreBodyStyles()
    if (event?.currentTarget.hasPointerCapture?.(session.pointerId)) {
      event.currentTarget.releasePointerCapture(session.pointerId)
    }
    writePersistedDrawerWidth(storageKey, session.latestWidth)
    resizeSessionRef.current = null
    setIsResizing(false)
  }

  function handlePointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    onPointerDown?.(event)
    if (event.defaultPrevented) return

    if (resizable && (direction === 'right' || direction === 'left')) {
      if (event.pointerType === 'mouse' && event.button !== 0) return
      event.preventDefault()

      const contentEl = document.getElementById(contentId)
      const measuredWidth = contentEl?.getBoundingClientRect().width || width || 400
      const startWidth = clampDrawerWidth(measuredWidth, getViewportWidth(), minWidth, maxWidthRatio)

      event.currentTarget.setPointerCapture?.(event.pointerId)
      resizeSessionRef.current = {
        pointerId: event.pointerId,
        startX: event.clientX,
        startWidth,
        latestWidth: startWidth,
        prevUserSelect: document.body.style.userSelect,
        prevCursor: document.body.style.cursor
      }
      document.body.style.userSelect = 'none'
      document.body.style.cursor = 'ew-resize'
      setWidth(startWidth)
      setIsResizing(true)
      return
    }

    if (dismissible) {
      dragControls.start(event)
    }
  }

  function handlePointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    onPointerMove?.(event)
    const session = resizeSessionRef.current
    if (!session || event.pointerId !== session.pointerId) return
    if (direction !== 'right' && direction !== 'left') return

    const nextWidth = computeResizedDrawerWidth({
      direction,
      startWidth: session.startWidth,
      startClientX: session.startX,
      clientX: event.clientX,
      viewportWidth: getViewportWidth(),
      minWidth,
      maxWidthRatio
    })
    session.latestWidth = nextWidth
    setWidth(nextWidth)
  }

  function handlePointerUp(event: ReactPointerEvent<HTMLDivElement>) {
    onPointerUp?.(event)
    finishResize(event)
  }

  function handlePointerCancel(event: ReactPointerEvent<HTMLDivElement>) {
    onPointerCancel?.(event)
    finishResize(event)
  }

  function handleLostPointerCapture(event: ReactPointerEvent<HTMLDivElement>) {
    onLostPointerCapture?.(event)
    finishResize(event)
  }

  const horizontalResizable = resizable && (direction === 'right' || direction === 'left')

  return (
    <div
      data-drawer-handle=""
      data-drawer-direction={direction}
      data-drawer-resizable={horizontalResizable ? 'true' : undefined}
      data-drawer-resizing={isResizing ? '' : undefined}
      role={horizontalResizable ? 'separator' : undefined}
      aria-orientation={horizontalResizable ? 'vertical' : undefined}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerCancel}
      onLostPointerCapture={handleLostPointerCapture}
      className={cn(
        'drawer-handle touch-none select-none',
        horizontalResizable ? 'cursor-ew-resize' : 'cursor-grab active:cursor-grabbing',
        getHandleEdgeClass(direction),
        className
      )}
      {...props}
    >
      <span className="drawer-handle-hitarea" aria-hidden="true" />
      <span className={getHandleBarClass(direction)} aria-hidden="true" />
      {children}
    </div>
  )
}

export interface DrawerHeaderProps extends ComponentPropsWithoutRef<'header'> {
  asChild?: boolean
}

export function DrawerHeader({
  asChild = false,
  className,
  children,
  ...props
}: DrawerHeaderProps) {
  const Component = asChild ? Slot : 'header'
  return (
    <Component
      data-drawer-header=""
      className={cn(
        'flex shrink-0 items-start justify-between gap-3 border-b border-drawer pt-5 pr-5 pb-4 pl-8',
        className
      )}
      {...props}
    >
      {children}
    </Component>
  )
}

export interface DrawerBodyProps extends ComponentPropsWithoutRef<'div'> {
  asChild?: boolean
}

export function DrawerBody({
  asChild = false,
  className,
  children,
  ...props
}: DrawerBodyProps) {
  const Component = asChild ? Slot : 'div'
  return (
    <Component
      data-drawer-body=""
      className={cn('flex-1 overflow-y-auto py-4 pr-5 pl-8', className)}
      {...props}
    >
      {children}
    </Component>
  )
}

export interface DrawerFooterProps extends ComponentPropsWithoutRef<'footer'> {
  asChild?: boolean
}

export function DrawerFooter({
  asChild = false,
  className,
  children,
  ...props
}: DrawerFooterProps) {
  const Component = asChild ? Slot : 'footer'
  return (
    <Component
      data-drawer-footer=""
      className={cn(
        'flex shrink-0 items-center justify-between gap-3 border-t border-drawer py-3.5 pr-5 pl-8',
        className
      )}
      {...props}
    >
      {children}
    </Component>
  )
}

export interface DrawerTitleProps extends ComponentPropsWithoutRef<'h2'> {
  asChild?: boolean
}

export function DrawerTitle({
  asChild = false,
  className,
  children,
  ...props
}: DrawerTitleProps) {
  const { titleId } = useDrawerContext()
  const Component = asChild ? Slot : 'h2'
  return (
    <Component
      id={titleId}
      data-drawer-title=""
      className={cn('text-sm font-semibold tracking-tight text-drawer', className)}
      {...props}
    >
      {children}
    </Component>
  )
}

export interface DrawerDescriptionProps extends ComponentPropsWithoutRef<'p'> {
  asChild?: boolean
}

export function DrawerDescription({
  asChild = false,
  className,
  children,
  ...props
}: DrawerDescriptionProps) {
  const { descriptionId } = useDrawerContext()
  const Component = asChild ? Slot : 'p'
  return (
    <Component
      id={descriptionId}
      data-drawer-description=""
      className={cn('mt-0.5 text-xs leading-snug text-text-muted', className)}
      {...props}
    >
      {children}
    </Component>
  )
}

export interface DrawerCloseProps extends ComponentPropsWithoutRef<'button'> {
  asChild?: boolean
}

export function DrawerClose({
  asChild = false,
  onClick,
  children,
  ...props
}: DrawerCloseProps) {
  const { setOpen } = useDrawerContext()

  function handleClick(event: React.MouseEvent<HTMLButtonElement>) {
    onClick?.(event)
    if (!event.defaultPrevented) {
      setOpen(false)
    }
  }

  if (asChild) {
    return (
      <Slot onClick={handleClick} {...props}>
        {children}
      </Slot>
    )
  }

  return (
    <button type="button" onClick={handleClick} {...props}>
      {children}
    </button>
  )
}

export const Drawer = {
  Root: DrawerRoot,
  NestedRoot: DrawerNestedRoot,
  Trigger: DrawerTrigger,
  Portal: DrawerPortal,
  Overlay: DrawerOverlay,
  Content: DrawerContent,
  Handle: DrawerHandle,
  Header: DrawerHeader,
  Body: DrawerBody,
  Footer: DrawerFooter,
  Title: DrawerTitle,
  Description: DrawerDescription,
  Close: DrawerClose
}
