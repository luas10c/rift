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

export type DropdownSide = 'top' | 'right' | 'bottom' | 'left'
export type DropdownAlign = 'start' | 'center' | 'end'

export interface DropdownSelectEvent {
  defaultPrevented: boolean
  preventDefault: () => void
}

type FocusIntent = 'first' | 'last' | null

const TRANSITION_EASE: [number, number, number, number] = [0.16, 1, 0.3, 1]

const openDropdowns = new Map<string, () => void>()
const focusIntents = new Map<string, FocusIntent>()
const typeaheadState = new Map<
  string,
  { buffer: string, timer: ReturnType<typeof setTimeout> | null }
>()

function closeOtherDropdowns(currentId: string): void {
  for (const [id, close] of openDropdowns) {
    if (id !== currentId) close()
  }
}

function getDropdownTriggerElement(triggerId: string): HTMLElement | null {
  if (typeof document === 'undefined') return null
  const escaped = triggerId.replaceAll('\\', '\\\\').replaceAll('"', '\\"')
  return document.querySelector<HTMLElement>(`[data-dropdown-trigger-id="${escaped}"]`)
}

function getEnabledItems(content: HTMLElement | null): HTMLElement[] {
  if (!content) return []
  return Array.from(content.querySelectorAll<HTMLElement>('[role="menuitem"]')).filter(
    (item) => item.getAttribute('aria-disabled') !== 'true' && !item.hasAttribute('data-disabled')
  )
}

function focusItem(items: HTMLElement[], index: number): void {
  items[index]?.focus()
}

export interface DropdownContextValue {
  contentId: string
  triggerId: string
  open: boolean
  loop: boolean
  setOpen: (open: boolean) => void
  close: (options?: { focusTrigger?: boolean }) => void
}

const DropdownContext = createContext<DropdownContextValue | null>(null)

export function useDropdownContext(): DropdownContextValue {
  const ctx = use(DropdownContext)
  if (!ctx) {
    throw new Error('<Dropdown.*> precisa estar dentro de <Dropdown.Root>')
  }
  return ctx
}

export interface DropdownRootProps {
  children: ReactNode
  open?: boolean
  defaultOpen?: boolean
  onOpenChange?: (open: boolean) => void
  loop?: boolean
  className?: string
}

export function Root({
  children,
  open: openProp,
  defaultOpen = false,
  onOpenChange,
  loop = true,
  className
}: DropdownRootProps) {
  const contentId = useId()
  const triggerId = useId()
  const [uncontrolledOpen, setUncontrolledOpen] = useState(defaultOpen)
  const open = openProp ?? uncontrolledOpen

  function setOpen(nextOpen: boolean) {
    if (openProp === undefined) setUncontrolledOpen(nextOpen)
    onOpenChange?.(nextOpen)
  }

  function close(options?: { focusTrigger?: boolean }) {
    setOpen(false)
    if (options?.focusTrigger) {
      getDropdownTriggerElement(triggerId)?.focus()
    }
  }

  const closeSelf = useEffectEvent((focusTrigger: boolean) => {
    close({ focusTrigger })
  })

  useEffect(() => {
    if (!open || typeof document === 'undefined') return
    openDropdowns.set(contentId, () => closeSelf(false))
    closeOtherDropdowns(contentId)

    const controller = new AbortController()
    const { signal } = controller

    document.addEventListener(
      'pointerdown',
      (event) => {
        const target = event.target as Node | null
        if (!target) return
        const triggerEl = getDropdownTriggerElement(triggerId)
        const contentEl = document.getElementById(contentId)
        if (triggerEl?.contains(target) || contentEl?.contains(target)) return
        closeSelf(false)
      },
      { signal }
    )

    document.addEventListener(
      'keydown',
      (event) => {
        if (event.key === 'Escape') {
          event.preventDefault()
          closeSelf(true)
        }
      },
      { signal }
    )

    return () => {
      openDropdowns.delete(contentId)
      controller.abort()
    }
  }, [open, contentId, triggerId])

  useEffect(() => {
    return () => {
      focusIntents.delete(contentId)
      const ta = typeaheadState.get(contentId)
      if (ta?.timer) clearTimeout(ta.timer)
      typeaheadState.delete(contentId)
    }
  }, [contentId])

  return (
    <DropdownContext value={{ contentId, triggerId, open, loop, setOpen, close }}>
      <div data-slot="dropdown-root" className={cn('relative inline-block', className)}>
        {children}
      </div>
    </DropdownContext>
  )
}

export type DropdownTriggerProps = ComponentPropsWithoutRef<'button'> & {
  asChild?: boolean
  children: ReactNode
}

export function Trigger({
  asChild = false,
  children,
  onClick,
  onKeyDown,
  ...rest
}: DropdownTriggerProps) {
  const { contentId, triggerId, open, setOpen } = useDropdownContext()

  function handleClick(event: ReactMouseEvent<HTMLButtonElement>) {
    onClick?.(event)
    if (!event.defaultPrevented) {
      if (!open) focusIntents.set(contentId, 'first')
      setOpen(!open)
    }
  }

  function handleKeyDown(event: ReactKeyboardEvent<HTMLButtonElement>) {
    onKeyDown?.(event)
    if (event.defaultPrevented) return

    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      const intent: FocusIntent = event.key === 'ArrowDown' ? 'first' : 'last'
      if (!open) {
        focusIntents.set(contentId, intent)
        setOpen(true)
      } else {
        const items = getEnabledItems(document.getElementById(contentId))
        focusItem(items, intent === 'last' ? items.length - 1 : 0)
      }
    }
  }

  const sharedProps = {
    'id': triggerId,
    'data-dropdown-trigger-id': triggerId,
    'aria-haspopup': 'menu' as const,
    'aria-expanded': open,
    'aria-controls': contentId,
    'data-slot': 'dropdown-trigger',
    'data-state': open ? 'open' : 'closed'
  }

  if (asChild) {
    return (
      <Slot
        {...sharedProps}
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
      onClick={handleClick}
      onKeyDown={handleKeyDown}
      {...rest}
    >
      {children}
    </button>
  )
}

export interface DropdownPortalProps {
  children: ReactNode
  container?: HTMLElement | null
  forceMount?: boolean
}

export function Portal({ children, container, forceMount = false }: DropdownPortalProps) {
  const { open } = useDropdownContext()
  if (!open && !forceMount) return null
  if (typeof document === 'undefined') return null
  return createPortal(children, container ?? document.body)
}

export type DropdownOverlayProps = Omit<
  ComponentPropsWithoutRef<'div'>,
  'onDrag' | 'onDragStart' | 'onDragEnd' | 'onAnimationStart'
>

export function Overlay({ className, onPointerDown, ...rest }: DropdownOverlayProps) {
  const { open, setOpen, contentId } = useDropdownContext()
  const prefersReducedMotion = useReducedMotion()

  function handlePointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    onPointerDown?.(event)
    if (event.defaultPrevented) return
    const contentEl = document.getElementById(contentId)
    if (contentEl?.contains(event.target as Node)) return
    setOpen(false)
  }

  return (
    <LazyMotion features={domAnimation}>
      <AnimatePresence>
        {open && (
          <m.div
            key="dropdown-overlay"
            aria-hidden="true"
            data-slot="dropdown-overlay"
            data-state="open"
            className={cn('fixed inset-0 z-40 bg-transparent', className)}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: prefersReducedMotion ? 0 : 0.12, ease: 'easeOut' }}
            onPointerDown={handlePointerDown}
            {...(rest as Record<string, unknown>)}
          />
        )}
      </AnimatePresence>
    </LazyMotion>
  )
}

export type DropdownContentProps = Omit<
  ComponentPropsWithoutRef<'div'>,
  'onDrag' | 'onDragStart' | 'onDragEnd' | 'onAnimationStart'
> & {
  align?: DropdownAlign
  side?: DropdownSide
  sideOffset?: number
  collisionPadding?: number
}

interface ContentPosition {
  top: number
  left: number
  side: DropdownSide
  transformOrigin: string
}

function getTransformOrigin(side: DropdownSide, align: DropdownAlign): string {
  if (side === 'bottom') {
    return align === 'end' ? 'top right' : align === 'center' ? 'top center' : 'top left'
  }
  if (side === 'top') {
    return align === 'end' ? 'bottom right' : align === 'center' ? 'bottom center' : 'bottom left'
  }
  if (side === 'left') {
    return align === 'end' ? 'center right' : align === 'center' ? 'center right' : 'top right'
  }
  return align === 'end' ? 'center left' : align === 'center' ? 'center left' : 'top left'
}

export function Content({
  align = 'start',
  side = 'bottom',
  sideOffset = 4,
  collisionPadding = 8,
  className,
  children,
  style,
  onKeyDown,
  ...rest
}: DropdownContentProps) {
  const { contentId, triggerId, open, loop, close } = useDropdownContext()
  const prefersReducedMotion = useReducedMotion()
  const [position, setPosition] = useState<ContentPosition | null>(null)

  const updatePosition = useEffectEvent(() => {
    const triggerEl = getDropdownTriggerElement(triggerId)
    const contentEl = document.getElementById(contentId)
    if (!triggerEl || !contentEl) return

    const triggerRect = triggerEl.getBoundingClientRect()
    const vw = window.innerWidth
    const vh = window.innerHeight
    const width = contentEl.offsetWidth || contentEl.getBoundingClientRect().width || 0
    const height = contentEl.offsetHeight || contentEl.getBoundingClientRect().height || 0
    const padding = collisionPadding

    let usedSide = side
    if (side === 'bottom' && triggerRect.bottom + sideOffset + height > vh - padding) {
      if (triggerRect.top - sideOffset - height >= padding) usedSide = 'top'
    } else if (side === 'top' && triggerRect.top - sideOffset - height < padding) {
      if (triggerRect.bottom + sideOffset + height <= vh - padding) usedSide = 'bottom'
    } else if (side === 'right' && triggerRect.right + sideOffset + width > vw - padding) {
      if (triggerRect.left - sideOffset - width >= padding) usedSide = 'left'
    } else if (side === 'left' && triggerRect.left - sideOffset - width < padding) {
      if (triggerRect.right + sideOffset + width <= vw - padding) usedSide = 'right'
    }

    let top: number
    let left: number
    if (usedSide === 'bottom' || usedSide === 'top') {
      top = usedSide === 'bottom' ? triggerRect.bottom + sideOffset : triggerRect.top - sideOffset - height
      left
        = align === 'end'
          ? triggerRect.right - width
          : align === 'center'
            ? triggerRect.left + (triggerRect.width - width) / 2
            : triggerRect.left
    } else {
      left = usedSide === 'right' ? triggerRect.right + sideOffset : triggerRect.left - sideOffset - width
      top
        = align === 'end'
          ? triggerRect.bottom - height
          : align === 'center'
            ? triggerRect.top + (triggerRect.height - height) / 2
            : triggerRect.top
    }

    if (left + width > vw - padding) left = vw - padding - width
    if (left < padding) left = padding
    if (top + height > vh - padding) top = vh - padding - height
    if (top < padding) top = padding

    const nextOrigin = getTransformOrigin(usedSide, align)
    setPosition((prev) =>
      prev
      && prev.top === top
      && prev.left === left
      && prev.side === usedSide
      && prev.transformOrigin === nextOrigin
        ? prev
        : { top, left, side: usedSide, transformOrigin: nextOrigin })
  })

  useLayoutEffect(() => {
    if (!open) return
    const rafId = requestAnimationFrame(updatePosition)
    const controller = new AbortController()
    window.addEventListener('resize', updatePosition, { signal: controller.signal })
    window.addEventListener('scroll', updatePosition, { capture: true, signal: controller.signal })

    const contentEl = document.getElementById(contentId)
    let observer: ResizeObserver | undefined
    if (typeof ResizeObserver !== 'undefined' && contentEl) {
      observer = new ResizeObserver(updatePosition)
      observer.observe(contentEl)
    }

    return () => {
      cancelAnimationFrame(rafId)
      controller.abort()
      observer?.disconnect()
    }
  }, [open, contentId, align, side, sideOffset, collisionPadding])

  useEffect(() => {
    if (!open) return
    const intent = focusIntents.get(contentId) ?? 'first'
    focusIntents.delete(contentId)
    const contentEl = document.getElementById(contentId)
    const items = getEnabledItems(contentEl)
    if (items.length > 0) {
      focusItem(items, intent === 'last' ? items.length - 1 : 0)
    } else {
      contentEl?.focus()
    }
  }, [open, contentId])

  function handleKeyDown(event: ReactKeyboardEvent<HTMLDivElement>) {
    onKeyDown?.(event)
    if (event.defaultPrevented) return

    const items = getEnabledItems(document.getElementById(contentId))
    const activeIndex = items.indexOf(document.activeElement as HTMLElement)

    switch (event.key) {
      case 'ArrowDown': {
        event.preventDefault()
        if (items.length === 0) return
        const next = activeIndex === -1 ? 0 : activeIndex + 1
        focusItem(items, next >= items.length ? (loop ? 0 : items.length - 1) : next)
        break
      }
      case 'ArrowUp': {
        event.preventDefault()
        if (items.length === 0) return
        const prev = activeIndex === -1 ? items.length - 1 : activeIndex - 1
        focusItem(items, prev < 0 ? (loop ? items.length - 1 : 0) : prev)
        break
      }
      case 'Home':
      case 'PageUp': {
        event.preventDefault()
        focusItem(items, 0)
        break
      }
      case 'End':
      case 'PageDown': {
        event.preventDefault()
        focusItem(items, items.length - 1)
        break
      }
      case 'Escape': {
        event.preventDefault()
        close({ focusTrigger: true })
        break
      }
      case 'Tab': {
        close()
        break
      }
      default: {
        if (
          event.key.length === 1
          && !event.ctrlKey
          && !event.metaKey
          && !event.altKey
          && items.length > 0
        ) {
          const char = event.key.toLowerCase()
          const ta = typeaheadState.get(contentId) ?? { buffer: '', timer: null }
          typeaheadState.set(contentId, ta)
          if (ta.timer) clearTimeout(ta.timer)
          ta.buffer += char
          ta.timer = setTimeout(() => {
            ta.buffer = ''
          }, 350)

          const isRepeatedChar = ta.buffer.split('').every((c) => c === char)
          const search = isRepeatedChar ? char : ta.buffer
          const start = activeIndex === -1 ? 0 : activeIndex + 1
          const rotated = [...items.slice(start), ...items.slice(0, start)]
          const match = rotated.find((item) => {
            const text = (item.getAttribute('data-text-value') ?? item.textContent ?? '')
              .trim()
              .toLowerCase()
            return text.startsWith(search)
          })
          match?.focus()
        }
        break
      }
    }
  }

  const usedSide = position?.side ?? side
  const enterOffset
    = usedSide === 'left'
      ? { x: 4, y: 0 }
      : usedSide === 'right'
        ? { x: -4, y: 0 }
        : { x: 0, y: usedSide === 'top' ? 4 : -4 }

  const contentStyle: CSSProperties = {
    position: 'fixed',
    top: position ? `${position.top}px` : '-9999px',
    left: position ? `${position.left}px` : '-9999px',
    transformOrigin: position?.transformOrigin ?? getTransformOrigin(usedSide, align),
    ...style
  }

  return (
    <LazyMotion features={domAnimation}>
      <AnimatePresence>
        {open && (
          <m.div
            key="dropdown-content"
            id={contentId}
            role="menu"
            aria-labelledby={triggerId}
            aria-orientation="vertical"
            tabIndex={-1}
            data-slot="dropdown-content"
            data-state="open"
            data-side={usedSide}
            data-align={align}
            initial={
              prefersReducedMotion
                ? { opacity: 0 }
                : { opacity: 0, scale: 0.96, x: enterOffset.x, y: enterOffset.y }
            }
            animate={prefersReducedMotion ? { opacity: 1 } : { opacity: 1, scale: 1, x: 0, y: 0 }}
            exit={
              prefersReducedMotion
                ? { opacity: 0 }
                : { opacity: 0, scale: 0.96, x: enterOffset.x, y: enterOffset.y }
            }
            transition={{
              duration: prefersReducedMotion ? 0 : 0.15,
              ease: TRANSITION_EASE
            }}
            style={contentStyle}
            className={cn(
              'z-50 min-w-48 overflow-hidden rounded-md border border-(--input-border-color) bg-(--input-background) p-1 text-sm text-(--input-foreground) shadow-md outline-hidden backdrop-blur-xs',
              className
            )}
            onKeyDown={handleKeyDown}
            {...(rest as Record<string, unknown>)}
          >
            {children}
          </m.div>
        )}
      </AnimatePresence>
    </LazyMotion>
  )
}

export type DropdownItemProps = Omit<ComponentPropsWithoutRef<'div'>, 'onSelect'> & {
  disabled?: boolean
  onSelect?: (event: DropdownSelectEvent) => void
  textValue?: string
  asChild?: boolean
}

export function Item({
  disabled = false,
  onSelect,
  textValue,
  asChild = false,
  className,
  children,
  onClick,
  onKeyDown,
  onPointerEnter,
  onPointerMove,
  onPointerLeave,
  onFocus,
  onBlur,
  ...rest
}: DropdownItemProps) {
  const { close } = useDropdownContext()
  const [highlighted, setHighlighted] = useState(false)

  function handleSelect() {
    if (disabled) return
    const selectEvent: DropdownSelectEvent = {
      defaultPrevented: false,
      preventDefault() {
        this.defaultPrevented = true
      }
    }
    onSelect?.(selectEvent)
    if (!selectEvent.defaultPrevented) {
      close({ focusTrigger: true })
    }
  }

  function handleClick(event: ReactMouseEvent<HTMLElement>) {
    onClick?.(event as ReactMouseEvent<HTMLDivElement>)
    if (event.defaultPrevented || disabled) return
    handleSelect()
  }

  function handleKeyDown(event: ReactKeyboardEvent<HTMLElement>) {
    onKeyDown?.(event as ReactKeyboardEvent<HTMLDivElement>)
    if (event.defaultPrevented || disabled) return
    if (event.key === 'Enter' || event.key === ' ') {
      const tag = (event.currentTarget as HTMLElement).tagName
      if (tag === 'BUTTON' || tag === 'A' || tag === 'INPUT') return
      event.preventDefault()
      handleSelect()
    }
  }

  function handlePointerEnter(event: ReactPointerEvent<HTMLElement>) {
    onPointerEnter?.(event as ReactPointerEvent<HTMLDivElement>)
    if (event.defaultPrevented || disabled) return
    setHighlighted(true)
  }

  function handlePointerMove(event: ReactPointerEvent<HTMLElement>) {
    onPointerMove?.(event as ReactPointerEvent<HTMLDivElement>)
    if (event.defaultPrevented || disabled) return
    setHighlighted(true)
    if (document.activeElement !== event.currentTarget) {
      ;(event.currentTarget as HTMLElement).focus()
    }
  }

  function handlePointerLeave(event: ReactPointerEvent<HTMLElement>) {
    onPointerLeave?.(event as ReactPointerEvent<HTMLDivElement>)
    if (event.defaultPrevented || disabled) return
    setHighlighted(false)
  }

  function handleFocus(event: ReactFocusEvent<HTMLElement>) {
    onFocus?.(event as ReactFocusEvent<HTMLDivElement>)
    if (event.defaultPrevented || disabled) return
    setHighlighted(true)
  }

  function handleBlur(event: ReactFocusEvent<HTMLElement>) {
    onBlur?.(event as ReactFocusEvent<HTMLDivElement>)
    if (event.defaultPrevented) return
    setHighlighted(false)
  }

  const itemClassName = cn(
    'relative flex cursor-default items-center gap-2 rounded-sm px-2 py-1.5 text-sm outline-hidden transition-colors select-none',
    highlighted
    && 'bg-(--color-button-secondary-hover-background) text-(--color-workbench-foreground)',
    disabled && 'pointer-events-none opacity-50',
    className
  )

  const itemProps = {
    'role': 'menuitem' as const,
    'tabIndex': -1,
    'data-slot': 'dropdown-item',
    'data-disabled': disabled ? '' : undefined,
    'data-highlighted': highlighted ? '' : undefined,
    'data-text-value': textValue,
    'aria-disabled': disabled || undefined,
    'className': itemClassName,
    'onClick': handleClick,
    'onKeyDown': handleKeyDown,
    'onPointerEnter': handlePointerEnter,
    'onPointerMove': handlePointerMove,
    'onPointerLeave': handlePointerLeave,
    'onFocus': handleFocus,
    'onBlur': handleBlur,
    ...rest
  }

  if (asChild) {
    return <Slot {...(itemProps as SlotProps)}>{children}</Slot>
  }

  return <div {...itemProps}>{children}</div>
}

export type DropdownSeparatorProps = ComponentPropsWithoutRef<'div'>

export function Separator({ className, ...rest }: DropdownSeparatorProps) {
  return (
    <div
      role="separator"
      aria-orientation="horizontal"
      data-slot="dropdown-separator"
      className={cn('-mx-1 my-1 h-px bg-(--input-border-color)', className)}
      {...rest}
    />
  )
}

export const Dropdown = {
  Root,
  Trigger,
  Portal,
  Overlay,
  Content,
  Item,
  Separator
}
