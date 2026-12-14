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
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  type SVGProps
} from 'react'
import { createPortal } from 'react-dom'
import {
  AnimatePresence,
  LazyMotion,
  domAnimation,
  m,
  useReducedMotion,
  type HTMLMotionProps,
  type Transition,
  type Variants
} from 'motion/react'

import { ReactComponent as CheckSvg } from '#/assets/check.svg'
import { ReactComponent as DotIcon } from '#/assets/dot.svg'
import { ReactComponent as ChevronRightSvg } from '#/assets/chevron-right.svg'
import { Slot, type SlotProps } from '#/components/Slot'
import { cn } from '#/utils/cn'

export type MenubarDirection = 'ltr' | 'rtl'
export type MenubarSide = 'top' | 'right' | 'bottom' | 'left'
export type MenubarAlign = 'start' | 'center' | 'end'

const MENU_ITEM_SELECTOR = [
  '[role="menuitem"]:not([data-disabled])',
  '[role="menuitemcheckbox"]:not([data-disabled])',
  '[role="menuitemradio"]:not([data-disabled])'
].join(', ')

interface FloatingMotionCustom {
  side: MenubarSide
  reduced: boolean
  instant?: boolean
}

const MENU_SPRING: Transition = { type: 'spring', bounce: 0, duration: 0.22 }
const MENU_ENTER_FADE: Transition = { duration: 0.12, ease: 'easeOut' }
const MENU_EXIT: Transition = { duration: 0.1, ease: 'easeIn' }
const REDUCED_MOTION: Transition = { duration: 0.1, ease: 'linear' }
const INSTANT: Transition = { duration: 0 }
const CHECK_SPRING: Transition = { type: 'spring', bounce: 0, duration: 0.18 }
const MENU_SLIDE = 4

function slideFrom(side: MenubarSide, distance: number): { x: number, y: number } {
  switch (side) {
    case 'bottom':
      return { x: 0, y: -distance }
    case 'top':
      return { x: 0, y: distance }
    case 'right':
      return { x: -distance, y: 0 }
    case 'left':
      return { x: distance, y: 0 }
  }
}

const floatingVariants: Variants = {
  closed: ({ side, reduced }: FloatingMotionCustom) =>
    reduced ? { opacity: 0 } : { opacity: 0, scale: 0.96, ...slideFrom(side, MENU_SLIDE) },
  open: ({ reduced, instant }: FloatingMotionCustom) => ({
    opacity: 1,
    scale: 1,
    x: 0,
    y: 0,
    transition: instant
      ? INSTANT
      : reduced
        ? REDUCED_MOTION
        : { default: MENU_SPRING, opacity: MENU_ENTER_FADE }
  }),
  exit: ({ side, reduced, instant }: FloatingMotionCustom) => ({
    opacity: 0,
    ...(reduced ? {} : { scale: 0.98, ...slideFrom(side, MENU_SLIDE / 2) }),
    transition: instant ? INSTANT : reduced ? REDUCED_MOTION : MENU_EXIT
  })
}

interface RegisteredMenu {
  value: string
  triggerId: string
}

const registeredMenusByRoot = new Map<string, RegisteredMenu[]>()
const subHoverTimers = new Map<string, ReturnType<typeof setTimeout>>()

function getRegisteredMenus(rootId: string): RegisteredMenu[] {
  return registeredMenusByRoot.get(rootId) ?? []
}

function clearSubTimer(subId: string): void {
  const timer = subHoverTimers.get(subId)
  if (timer !== undefined) {
    clearTimeout(timer)
    subHoverTimers.delete(subId)
  }
}

function getMenubarElementByAttr(attr: string, value: string): HTMLElement | null {
  if (typeof document === 'undefined') return null
  const escaped = value.replaceAll('\\', '\\\\').replaceAll('"', '\\"')
  return document.querySelector<HTMLElement>(`[${attr}="${escaped}"]`)
}

export function MenubarCheckIcon({ className, ...props }: SVGProps<SVGSVGElement>) {
  return (
    <CheckSvg
      aria-hidden="true"
      className={cn('size-3.5 fill-current', className)}
      {...props}
    />
  )
}

export function MenubarDotFilledIcon({ className, ...props }: SVGProps<SVGSVGElement>) {
  return (
    <DotIcon
      aria-hidden="true"
      className={cn('size-2 fill-current', className)}
      {...props}
    />
  )
}

export function MenubarChevronRightIcon({ className, ...props }: SVGProps<SVGSVGElement>) {
  return (
    <ChevronRightSvg
      aria-hidden="true"
      className={cn('size-3.5 fill-current', className)}
      {...props}
    />
  )
}

export interface MenubarContextValue {
  rootId: string
  value: string
  dir: MenubarDirection
  loop: boolean
  onMenuOpen: (value: string) => void
  onMenuClose: () => void
  onMenuToggle: (value: string) => void
  registerMenu: (value: string, triggerId: string) => () => void
  focusTrigger: (value: string) => void
  focusNextTrigger: (currentValue: string, openIt?: boolean) => void
  focusPrevTrigger: (currentValue: string, openIt?: boolean) => void
  activeRovingValue: string | null
  setActiveRovingValue: (value: string | null) => void
  highlightedTriggerValue: string | null
  setHighlightedTriggerValue: (value: string | null) => void
  switching: boolean
}

export const MenubarContext = createContext<MenubarContextValue | null>(null)

export function useMenubar(): MenubarContextValue {
  const ctx = use(MenubarContext)
  if (!ctx) {
    throw new Error('Menubar subcomponents must be used within Menubar.Root')
  }
  return ctx
}

interface MenuContextValue {
  value: string
  triggerId: string
  contentId: string
  isOpen: boolean
}

const MenuContext = createContext<MenuContextValue | null>(null)

function useMenuContext(): MenuContextValue {
  const ctx = use(MenuContext)
  if (!ctx) {
    throw new Error('Menubar.Trigger and Menubar.Content must be used within Menubar.Menu')
  }
  return ctx
}

interface PortalContextValue {
  container?: HTMLElement | null
  forceMount?: boolean
}

const PortalContext = createContext<PortalContextValue | null>(null)

interface RadioGroupContextValue {
  value?: string
  onValueChange?: (value: string) => void
}

const RadioGroupContext = createContext<RadioGroupContextValue | null>(null)

interface ItemIndicatorContextValue {
  checked: boolean | 'indeterminate'
}

const ItemIndicatorContext = createContext<ItemIndicatorContextValue | null>(null)

interface SubContextValue {
  subId: string
  ancestorSubIds: string[]
  triggerId: string
  contentId: string
  open: boolean
  setOpen: (open: boolean) => void
}

const SubContext = createContext<SubContextValue | null>(null)

function useSubContext(): SubContextValue {
  const ctx = use(SubContext)
  if (!ctx) {
    throw new Error('Menubar.SubTrigger and Menubar.SubContent must be used within Menubar.Sub')
  }
  return ctx
}

interface FloatingPosition {
  top: number
  left: number
  side: MenubarSide
  align: MenubarAlign
  transformOrigin: string
}

function getOppositeSide(side: MenubarSide): MenubarSide {
  switch (side) {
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

function getTransformOrigin(side: MenubarSide, align: MenubarAlign): string {
  const alignMap: Record<MenubarAlign, string> = {
    start: side === 'top' || side === 'bottom' ? 'left' : 'top',
    center: 'center',
    end: side === 'top' || side === 'bottom' ? 'right' : 'bottom'
  }
  const opposite = getOppositeSide(side)
  return side === 'top' || side === 'bottom'
    ? `${alignMap[align]} ${opposite}`
    : `${opposite} ${alignMap[align]}`
}

function computeFloatingPosition(
  triggerEl: HTMLElement,
  contentEl: HTMLElement,
  options: {
    side: MenubarSide
    align: MenubarAlign
    sideOffset: number
    alignOffset: number
    avoidCollisions: boolean
    collisionPadding: number
  }
): FloatingPosition {
  const triggerRect = triggerEl.getBoundingClientRect()
  const contentRect = { width: contentEl.offsetWidth, height: contentEl.offsetHeight }
  const vw = window.innerWidth
  const vh = window.innerHeight
  const { side, align, sideOffset, alignOffset, avoidCollisions, collisionPadding } = options

  function calcCoords(targetSide: MenubarSide): { top: number, left: number } {
    let top = 0
    let left = 0

    if (targetSide === 'bottom') {
      top = triggerRect.bottom + sideOffset
    } else if (targetSide === 'top') {
      top = triggerRect.top - contentRect.height - sideOffset
    } else if (targetSide === 'right') {
      left = triggerRect.right + sideOffset
    } else {
      left = triggerRect.left - contentRect.width - sideOffset
    }

    if (targetSide === 'top' || targetSide === 'bottom') {
      if (align === 'start') {
        left = triggerRect.left + alignOffset
      } else if (align === 'center') {
        left = triggerRect.left + (triggerRect.width - contentRect.width) / 2 + alignOffset
      } else {
        left = triggerRect.right - contentRect.width + alignOffset
      }
    } else {
      if (align === 'start') {
        top = triggerRect.top + alignOffset
      } else if (align === 'center') {
        top = triggerRect.top + (triggerRect.height - contentRect.height) / 2 + alignOffset
      } else {
        top = triggerRect.bottom - contentRect.height + alignOffset
      }
    }

    return { top, left }
  }

  let resolvedSide = side
  let { top, left } = calcCoords(resolvedSide)

  if (avoidCollisions) {
    const overflows
      = (resolvedSide === 'bottom' && top + contentRect.height > vh - collisionPadding)
        || (resolvedSide === 'top' && top < collisionPadding)
        || (resolvedSide === 'right' && left + contentRect.width > vw - collisionPadding)
        || (resolvedSide === 'left' && left < collisionPadding)

    if (overflows) {
      const flipped = getOppositeSide(resolvedSide)
      const flippedCoords = calcCoords(flipped)
      resolvedSide = flipped
      top = flippedCoords.top
      left = flippedCoords.left
    }

    const maxLeft = Math.max(collisionPadding, vw - contentRect.width - collisionPadding)
    const maxTop = Math.max(collisionPadding, vh - contentRect.height - collisionPadding)
    left = Math.min(Math.max(left, collisionPadding), maxLeft)
    top = Math.min(Math.max(top, collisionPadding), maxTop)
  }

  return {
    top,
    left,
    side: resolvedSide,
    align,
    transformOrigin: getTransformOrigin(resolvedSide, align)
  }
}

function getFocusableMenuItems(container: HTMLElement | null): HTMLElement[] {
  if (!container) return []
  return Array.from(container.querySelectorAll<HTMLElement>(MENU_ITEM_SELECTOR))
}

function navigateMenuItems(
  container: HTMLElement | null,
  key: string,
  loop: boolean
): boolean {
  const items = getFocusableMenuItems(container)
  if (items.length === 0) return false

  const active = document.activeElement as HTMLElement | null
  const currentIndex = active ? items.indexOf(active) : -1

  if (key === 'Home') {
    items[0]?.focus()
    return true
  }
  if (key === 'End') {
    items.at(-1)?.focus()
    return true
  }
  if (key === 'ArrowDown') {
    const nextIndex
      = currentIndex === -1
        ? 0
        : currentIndex + 1 < items.length
          ? currentIndex + 1
          : loop
            ? 0
            : currentIndex
    items[nextIndex]?.focus()
    return true
  }
  if (key === 'ArrowUp') {
    const prevIndex
      = currentIndex === -1
        ? items.length - 1
        : currentIndex - 1 >= 0
          ? currentIndex - 1
          : loop
            ? items.length - 1
            : currentIndex
    items[prevIndex]?.focus()
    return true
  }

  return false
}

export type MenubarRootProps = ComponentPropsWithoutRef<'div'> & {
  value?: string
  defaultValue?: string
  onValueChange?: (value: string) => void
  dir?: MenubarDirection
  loop?: boolean
  asChild?: boolean
}

export type MenubarProps = MenubarRootProps

export function MenubarRoot({
  value: controlledValue,
  defaultValue = '',
  onValueChange,
  dir = 'ltr',
  loop = true,
  asChild = false,
  className,
  children,
  ...rest
}: MenubarRootProps) {
  const rootId = useId()
  const [uncontrolledValue, setUncontrolledValue] = useState(defaultValue)
  const [activeRovingValue, setActiveRovingValue] = useState<string | null>(null)
  const [highlightedTriggerValue, setHighlightedTriggerValue] = useState<string | null>(null)

  const value = controlledValue ?? uncontrolledValue

  const [prevValue, setPrevValue] = useState(value)
  const [switching, setSwitching] = useState(false)
  if (value !== prevValue) {
    setPrevValue(value)
    setSwitching(prevValue !== '' && value !== '')
  }

  function updateValue(nextValue: string) {
    if (controlledValue === undefined) {
      setUncontrolledValue(nextValue)
    }
    onValueChange?.(nextValue)
  }

  function onMenuOpen(menuValue: string) {
    updateValue(menuValue)
    setActiveRovingValue(menuValue)
    setHighlightedTriggerValue(menuValue)
  }

  function onMenuClose() {
    updateValue('')
    setHighlightedTriggerValue(null)
  }

  function onMenuToggle(menuValue: string) {
    if (value === menuValue) {
      onMenuClose()
    } else {
      onMenuOpen(menuValue)
    }
  }

  function registerMenu(menuValue: string, triggerId: string) {
    const list = getRegisteredMenus(rootId)
    const next = [...list.filter((m) => m.value !== menuValue), { value: menuValue, triggerId }]
    registeredMenusByRoot.set(rootId, next)

    return () => {
      const current = getRegisteredMenus(rootId).filter((m) => m.value !== menuValue)
      if (current.length === 0) {
        registeredMenusByRoot.delete(rootId)
      } else {
        registeredMenusByRoot.set(rootId, current)
      }
    }
  }

  function focusTrigger(menuValue: string) {
    const entry = getRegisteredMenus(rootId).find((m) => m.value === menuValue)
    if (!entry) return
    getMenubarElementByAttr('data-menubar-trigger-id', entry.triggerId)?.focus()
    setActiveRovingValue(menuValue)
  }

  function moveTrigger(currentValue: string, step: 1 | -1, openIt = false) {
    const menus = getRegisteredMenus(rootId)
    if (menus.length === 0) return
    const idx = menus.findIndex((m) => m.value === currentValue)
    if (idx === -1) return

    let nextIdx = idx + step
    if (nextIdx >= menus.length) nextIdx = loop ? 0 : menus.length - 1
    if (nextIdx < 0) nextIdx = loop ? menus.length - 1 : 0

    const target = menus[nextIdx]
    if (!target) return
    getMenubarElementByAttr('data-menubar-trigger-id', target.triggerId)?.focus()
    setActiveRovingValue(target.value)
    if (openIt) {
      onMenuOpen(target.value)
    }
  }

  function focusNextTrigger(currentValue: string, openIt = false) {
    moveTrigger(currentValue, 1, openIt)
  }

  function focusPrevTrigger(currentValue: string, openIt = false) {
    moveTrigger(currentValue, -1, openIt)
  }

  const handleOutsideDismiss = useEffectEvent((event: PointerEvent) => {
    const target = event.target as Node | null
    if (!target) return

    const rootEl = document.getElementById(rootId)
    if (rootEl?.contains(target)) return

    if (target instanceof Element && target.closest('[data-menubar-content]')) {
      return
    }

    onMenuClose()
  })

  const handleGlobalEscape = useEffectEvent((event: KeyboardEvent) => {
    if (event.key !== 'Escape') return
    const openMenuValue = value
    onMenuClose()
    if (openMenuValue) {
      focusTrigger(openMenuValue)
    }
  })

  useEffect(() => {
    if (!value || typeof document === 'undefined') return
    const controller = new AbortController()
    document.addEventListener('pointerdown', handleOutsideDismiss, {
      capture: true,
      signal: controller.signal
    })
    document.addEventListener('keydown', handleGlobalEscape, {
      signal: controller.signal
    })
    return () => controller.abort()
  }, [value])

  useEffect(() => {
    return () => {
      registeredMenusByRoot.delete(rootId)
    }
  }, [rootId])

  const contextValue: MenubarContextValue = {
    rootId,
    value,
    dir,
    loop,
    onMenuOpen,
    onMenuClose,
    onMenuToggle,
    registerMenu,
    focusTrigger,
    focusNextTrigger,
    focusPrevTrigger,
    activeRovingValue,
    setActiveRovingValue,
    highlightedTriggerValue,
    setHighlightedTriggerValue,
    switching
  }

  const rootClassName = cn(
    'flex h-9 items-center space-x-1 rounded-md border border-(--input-border-color) bg-(--input-background) p-1 shadow-xs',
    className
  )

  return (
    <MenubarContext value={contextValue}>
      {asChild
        ? (
            <Slot
              id={rootId}
              role="menubar"
              dir={dir}
              data-slot="menubar-root"
              data-orientation="horizontal"
              className={rootClassName}
              {...(rest as SlotProps)}
            >
              {children}
            </Slot>
          )
        : (
            <div
              id={rootId}
              role="menubar"
              dir={dir}
              data-slot="menubar-root"
              data-orientation="horizontal"
              className={rootClassName}
              {...rest}
            >
              {children}
            </div>
          )}
    </MenubarContext>
  )
}

export interface MenubarMenuProps {
  value?: string
  children?: ReactNode
}

export function MenubarMenu({ value: valueProp, children }: MenubarMenuProps) {
  const autoId = useId()
  const triggerId = useId()
  const contentId = useId()
  const value = valueProp ?? autoId
  const { value: openValue } = useMenubar()

  const menuContext: MenuContextValue = {
    value,
    triggerId,
    contentId,
    isOpen: openValue === value
  }

  return <MenuContext value={menuContext}>{children}</MenuContext>
}

export type MenubarTriggerProps = ComponentPropsWithoutRef<'button'> & {
  asChild?: boolean
}

export function MenubarTrigger({
  asChild = false,
  disabled = false,
  className,
  children,
  onClick,
  onPointerEnter,
  onPointerLeave,
  onKeyDown,
  onFocus,
  onBlur,
  ...rest
}: MenubarTriggerProps) {
  const {
    value: openValue,
    dir,
    onMenuOpen,
    onMenuToggle,
    registerMenu,
    focusNextTrigger,
    focusPrevTrigger,
    activeRovingValue,
    setActiveRovingValue,
    highlightedTriggerValue,
    setHighlightedTriggerValue
  } = useMenubar()
  const { value, triggerId, contentId, isOpen } = useMenuContext()

  const registerCurrentMenu = useEffectEvent(() => registerMenu(value, triggerId))

  useEffect(() => {
    return registerCurrentMenu()
  }, [value, triggerId])

  const isHighlighted = highlightedTriggerValue === value || isOpen
  const isRoving = activeRovingValue === value || activeRovingValue === null

  function handleClick(event: ReactMouseEvent<HTMLButtonElement>) {
    onClick?.(event)
    if (disabled || event.defaultPrevented) return
    onMenuToggle(value)
    if (isOpen) setHighlightedTriggerValue(value)
  }

  function handlePointerEnter(event: ReactPointerEvent<HTMLButtonElement>) {
    onPointerEnter?.(event)
    if (disabled) return
    setHighlightedTriggerValue(value)
    if (openValue && openValue !== value) {
      onMenuOpen(value)
    }
  }

  function handlePointerLeave(event: ReactPointerEvent<HTMLButtonElement>) {
    onPointerLeave?.(event)
    if (!isOpen && highlightedTriggerValue === value) {
      setHighlightedTriggerValue(null)
    }
  }

  function handleKeyDown(event: ReactKeyboardEvent<HTMLButtonElement>) {
    onKeyDown?.(event)
    if (disabled || event.defaultPrevented) return

    const nextKey = dir === 'rtl' ? 'ArrowLeft' : 'ArrowRight'
    const prevKey = dir === 'rtl' ? 'ArrowRight' : 'ArrowLeft'

    if (event.key === nextKey) {
      event.preventDefault()
      focusNextTrigger(value, Boolean(openValue))
      return
    }
    if (event.key === prevKey) {
      event.preventDefault()
      focusPrevTrigger(value, Boolean(openValue))
      return
    }
    if (event.key === 'ArrowDown' || event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      onMenuOpen(value)
      queueMicrotask(() => {
        const items = getFocusableMenuItems(document.getElementById(contentId))
        items[0]?.focus()
      })
    }
  }

  const triggerClassName = cn(
    'flex cursor-pointer items-center rounded-sm px-3 py-1.5 text-sm font-medium outline-hidden transition-colors select-none',
    'data-highlighted:bg-(--color-button-secondary-hover-background) data-highlighted:text-(--color-workbench-foreground)',
    'data-[state=open]:bg-(--color-button-secondary-hover-background) data-[state=open]:text-(--color-workbench-foreground)',
    disabled && 'pointer-events-none opacity-50',
    className
  )

  const sharedProps = {
    'id': triggerId,
    'data-menubar-trigger-id': triggerId,
    'role': 'menuitem' as const,
    'aria-haspopup': 'menu' as const,
    'aria-expanded': isOpen,
    'aria-controls': isOpen ? contentId : undefined,
    'data-slot': 'menubar-trigger',
    'data-menubar-trigger': '',
    'data-state': isOpen ? 'open' : 'closed',
    'data-highlighted': isHighlighted ? '' : undefined,
    'data-disabled': disabled ? '' : undefined,
    'tabIndex': isRoving ? 0 : -1,
    'className': triggerClassName
  }

  if (asChild) {
    return (
      <Slot
        {...sharedProps}
        onClick={handleClick as SlotProps['onClick']}
        onPointerEnter={handlePointerEnter as SlotProps['onPointerEnter']}
        onPointerLeave={handlePointerLeave as SlotProps['onPointerLeave']}
        onKeyDown={handleKeyDown as SlotProps['onKeyDown']}
        onFocus={(event) => {
          onFocus?.(event as unknown as React.FocusEvent<HTMLButtonElement>)
          setActiveRovingValue(value)
          setHighlightedTriggerValue(value)
        }}
        onBlur={(event) => {
          onBlur?.(event as unknown as React.FocusEvent<HTMLButtonElement>)
          if (!isOpen && highlightedTriggerValue === value) {
            setHighlightedTriggerValue(null)
          }
        }}
        {...(rest as SlotProps)}
      >
        {children}
      </Slot>
    )
  }

  return (
    <button
      type="button"
      disabled={disabled}
      {...sharedProps}
      onClick={handleClick}
      onPointerEnter={handlePointerEnter}
      onPointerLeave={handlePointerLeave}
      onKeyDown={handleKeyDown}
      onFocus={(event) => {
        onFocus?.(event)
        setActiveRovingValue(value)
        setHighlightedTriggerValue(value)
      }}
      onBlur={(event) => {
        onBlur?.(event)
        if (!isOpen && highlightedTriggerValue === value) {
          setHighlightedTriggerValue(null)
        }
      }}
      {...rest}
    >
      {children}
    </button>
  )
}

export interface MenubarPortalProps {
  container?: HTMLElement | null
  forceMount?: boolean
  children?: ReactNode
}

export function MenubarPortal({
  container,
  forceMount = false,
  children
}: MenubarPortalProps) {
  return (
    <PortalContext value={{ container, forceMount }}>
      {children}
    </PortalContext>
  )
}

export type MenubarContentProps = Omit<HTMLMotionProps<'div'>, 'ref'> & {
  side?: MenubarSide
  align?: MenubarAlign
  sideOffset?: number
  alignOffset?: number
  avoidCollisions?: boolean
  collisionPadding?: number
  forceMount?: boolean
  loop?: boolean
}

export function MenubarContent({
  side = 'bottom',
  align = 'start',
  sideOffset = 4,
  alignOffset = 0,
  avoidCollisions = true,
  collisionPadding = 8,
  forceMount = false,
  loop: loopProp,
  className,
  style,
  children,
  onKeyDown,
  ...rest
}: MenubarContentProps) {
  const {
    dir,
    loop: rootLoop,
    focusNextTrigger,
    focusPrevTrigger,
    switching
  } = useMenubar()
  const { value, triggerId, contentId, isOpen } = useMenuContext()
  const portalCtx = use(PortalContext)
  const prefersReducedMotion = useReducedMotion()
  const [position, setPosition] = useState<FloatingPosition | null>(null)

  const shouldRender = isOpen || forceMount || Boolean(portalCtx?.forceMount)
  const loop = loopProp ?? rootLoop

  const updatePosition = useEffectEvent(() => {
    const triggerEl = getMenubarElementByAttr('data-menubar-trigger-id', triggerId)
    const contentEl = document.getElementById(contentId)
    if (!triggerEl || !contentEl) return
    setPosition(
      computeFloatingPosition(triggerEl, contentEl, {
        side,
        align,
        sideOffset,
        alignOffset,
        avoidCollisions,
        collisionPadding
      })
    )
  })

  useLayoutEffect(() => {
    if (!shouldRender) return
    // eslint-disable-next-line @eslint-react/set-state-in-effect -- measure layout synchronously before first paint for floating coordinates
    updatePosition()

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
      controller.abort()
      observer?.disconnect()
    }
  }, [shouldRender, triggerId, contentId, side, align, sideOffset, alignOffset, avoidCollisions, collisionPadding])

  function handleKeyDown(event: ReactKeyboardEvent<HTMLDivElement>) {
    onKeyDown?.(event)
    if (event.defaultPrevented) return

    const contentEl = document.getElementById(contentId)
    if (navigateMenuItems(contentEl, event.key, loop)) {
      event.preventDefault()
      return
    }

    const nextKey = dir === 'rtl' ? 'ArrowLeft' : 'ArrowRight'
    const prevKey = dir === 'rtl' ? 'ArrowRight' : 'ArrowLeft'

    if (event.key === nextKey) {
      event.preventDefault()
      focusNextTrigger(value, true)
    } else if (event.key === prevKey) {
      event.preventDefault()
      focusPrevTrigger(value, true)
    }
  }

  const motionCustom: FloatingMotionCustom = {
    side: position?.side ?? side,
    reduced: Boolean(prefersReducedMotion),
    instant: switching
  }

  const contentNode = (
    <LazyMotion features={domAnimation}>
      <AnimatePresence custom={motionCustom}>
        {shouldRender && (
          <m.div
            id={contentId}
            role="menu"
            aria-labelledby={triggerId}
            aria-orientation="vertical"
            dir={dir}
            data-slot="menubar-content"
            data-menubar-content=""
            data-state={isOpen ? 'open' : 'closed'}
            data-side={position?.side ?? side}
            data-align={position?.align ?? align}
            tabIndex={-1}
            custom={motionCustom}
            variants={floatingVariants}
            initial="closed"
            animate={position ? 'open' : 'closed'}
            exit="exit"
            onKeyDown={handleKeyDown}
            style={{
              position: 'fixed',
              top: position ? `${position.top}px` : '-9999px',
              left: position ? `${position.left}px` : '-9999px',
              transformOrigin: position?.transformOrigin ?? 'top left',
              ...style
            }}
            className={cn(
              'z-50 min-w-48 overflow-hidden rounded-md border border-(--input-border-color) bg-(--input-background) p-1 text-(--input-foreground) shadow-md outline-hidden backdrop-blur-xs',
              className
            )}
            {...rest}
          >
            {children}
          </m.div>
        )}
      </AnimatePresence>
    </LazyMotion>
  )

  const mountContainer
    = portalCtx?.container ?? (typeof document !== 'undefined' ? document.body : null)

  return mountContainer ? createPortal(contentNode, mountContainer) : contentNode
}

export type MenubarItemProps = Omit<ComponentPropsWithoutRef<'div'>, 'onSelect'> & {
  disabled?: boolean
  inset?: boolean
  textValue?: string
  asChild?: boolean
  onSelect?: (event: Event) => void
}

export function MenubarItem({
  disabled = false,
  inset = false,
  textValue,
  asChild = false,
  onSelect,
  onClick,
  onKeyDown,
  onPointerEnter,
  onPointerLeave,
  onFocus,
  onBlur,
  className,
  children,
  ...rest
}: MenubarItemProps) {
  const { onMenuClose } = useMenubar()
  const [highlighted, setHighlighted] = useState(false)

  function triggerSelect() {
    if (disabled) return
    const selectEvent = new Event('menubar.select', { cancelable: true })
    onSelect?.(selectEvent)
    if (!selectEvent.defaultPrevented) {
      onMenuClose()
    }
  }

  function handleClick(event: ReactMouseEvent<HTMLDivElement>) {
    onClick?.(event)
    if (disabled || event.defaultPrevented) return
    triggerSelect()
  }

  function handleKeyDown(event: ReactKeyboardEvent<HTMLDivElement>) {
    onKeyDown?.(event)
    if (disabled || event.defaultPrevented) return
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      triggerSelect()
    }
  }

  const itemClassName = cn(
    'relative flex cursor-pointer items-center rounded-sm px-2 py-1.5 text-sm outline-hidden transition-colors select-none',
    'data-highlighted:bg-(--color-button-secondary-hover-background) data-highlighted:text-(--color-workbench-foreground)',
    disabled && 'pointer-events-none opacity-50',
    inset && 'pl-8',
    className
  )

  const sharedProps = {
    'role': 'menuitem' as const,
    'tabIndex': -1,
    'data-slot': 'menubar-item',
    'data-disabled': disabled ? '' : undefined,
    'data-highlighted': highlighted ? '' : undefined,
    'data-text-value': textValue,
    'aria-disabled': disabled || undefined,
    'className': itemClassName
  }

  if (asChild) {
    return (
      <Slot
        {...sharedProps}
        onClick={handleClick as SlotProps['onClick']}
        onKeyDown={handleKeyDown as SlotProps['onKeyDown']}
        onPointerEnter={(event) => {
          onPointerEnter?.(event as unknown as ReactPointerEvent<HTMLDivElement>)
          if (!disabled) setHighlighted(true)
        }}
        onPointerLeave={(event) => {
          onPointerLeave?.(event as unknown as ReactPointerEvent<HTMLDivElement>)
          setHighlighted(false)
        }}
        onFocus={(event) => {
          onFocus?.(event as unknown as React.FocusEvent<HTMLDivElement>)
          if (!disabled) setHighlighted(true)
        }}
        onBlur={(event) => {
          onBlur?.(event as unknown as React.FocusEvent<HTMLDivElement>)
          setHighlighted(false)
        }}
        {...(rest as SlotProps)}
      >
        {children}
      </Slot>
    )
  }

  return (
    <div
      {...sharedProps}
      onClick={handleClick}
      onKeyDown={handleKeyDown}
      onPointerEnter={(event) => {
        onPointerEnter?.(event)
        if (!disabled) {
          setHighlighted(true)
          event.currentTarget.focus({ preventScroll: true })
        }
      }}
      onPointerLeave={(event) => {
        onPointerLeave?.(event)
        setHighlighted(false)
      }}
      onFocus={(event) => {
        onFocus?.(event)
        if (!disabled) setHighlighted(true)
      }}
      onBlur={(event) => {
        onBlur?.(event)
        setHighlighted(false)
      }}
      {...rest}
    >
      {children}
    </div>
  )
}

export type MenubarGroupProps = ComponentPropsWithoutRef<'div'> & {
  asChild?: boolean
}

export function MenubarGroup({
  asChild = false,
  className,
  children,
  ...rest
}: MenubarGroupProps) {
  if (asChild) {
    return (
      <Slot role="group" data-slot="menubar-group" className={cn('w-full', className)} {...(rest as SlotProps)}>
        {children}
      </Slot>
    )
  }

  return (
    <div role="group" data-slot="menubar-group" className={cn('w-full', className)} {...rest}>
      {children}
    </div>
  )
}

export type MenubarLabelProps = ComponentPropsWithoutRef<'div'> & {
  inset?: boolean
  asChild?: boolean
}

export function MenubarLabel({
  inset = false,
  asChild = false,
  className,
  children,
  ...rest
}: MenubarLabelProps) {
  const labelClassName = cn(
    'px-2 py-1.5 text-xs font-semibold text-text-muted select-none',
    inset && 'pl-8',
    className
  )

  if (asChild) {
    return (
      <Slot data-slot="menubar-label" className={labelClassName} {...(rest as SlotProps)}>
        {children}
      </Slot>
    )
  }

  return (
    <div data-slot="menubar-label" className={labelClassName} {...rest}>
      {children}
    </div>
  )
}

function MenubarCheckGutter({ checked }: { checked: boolean | 'indeterminate' }) {
  const prefersReducedMotion = useReducedMotion()
  const hidden = prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.5 }
  const transition = prefersReducedMotion ? REDUCED_MOTION : CHECK_SPRING

  return (
    <span
      aria-hidden="true"
      data-slot="menubar-item-check"
      className="pointer-events-none absolute left-2 flex size-3.5 items-center justify-center"
    >
      <AnimatePresence initial={false} mode="popLayout">
        {checked === true && (
          <m.span
            key="check"
            className="flex"
            data-testid="menubar-item-check-icon"
            initial={hidden}
            animate={{ opacity: 1, scale: 1 }}
            exit={hidden}
            transition={transition}
          >
            <MenubarCheckIcon />
          </m.span>
        )}
        {checked === 'indeterminate' && (
          <m.span
            key="indeterminate"
            className="h-px w-2.5 rounded-full bg-current"
            initial={hidden}
            animate={{ opacity: 1, scale: 1 }}
            exit={hidden}
            transition={transition}
          />
        )}
      </AnimatePresence>
    </span>
  )
}

export type MenubarCheckboxItemProps = Omit<ComponentPropsWithoutRef<'div'>, 'onSelect'> & {
  checked?: boolean | 'indeterminate'
  onCheckedChange?: (checked: boolean) => void
  disabled?: boolean
  textValue?: string
  asChild?: boolean
  onSelect?: (event: Event) => void
}

export function MenubarCheckboxItem({
  checked = false,
  onCheckedChange,
  disabled = false,
  textValue,
  asChild = false,
  onSelect,
  onClick,
  onKeyDown,
  onPointerEnter,
  onPointerLeave,
  onFocus,
  onBlur,
  className,
  children,
  ...rest
}: MenubarCheckboxItemProps) {
  const { onMenuClose } = useMenubar()
  const [highlighted, setHighlighted] = useState(false)

  function toggleChecked() {
    if (disabled) return
    onCheckedChange?.(checked === 'indeterminate' ? true : !checked)
    const selectEvent = new Event('menubar.select', { cancelable: true })
    onSelect?.(selectEvent)
    if (!selectEvent.defaultPrevented) {
      onMenuClose()
    }
  }

  const itemClassName = cn(
    'relative flex cursor-pointer items-center rounded-sm py-1.5 pr-2 pl-8 text-sm outline-hidden transition-colors select-none',
    '[&:has(>[data-slot=menubar-item-indicator])>[data-slot=menubar-item-check]]:hidden',
    'data-highlighted:bg-(--color-button-secondary-hover-background) data-highlighted:text-(--color-workbench-foreground)',
    disabled && 'pointer-events-none opacity-50',
    className
  )

  const state = checked === 'indeterminate' ? 'indeterminate' : checked ? 'checked' : 'unchecked'
  const ariaChecked = checked === 'indeterminate' ? 'mixed' : checked

  return (
    <ItemIndicatorContext value={{ checked }}>
      {asChild
        ? (
            <Slot
              role="menuitemcheckbox"
              aria-checked={ariaChecked}
              aria-disabled={disabled || undefined}
              tabIndex={-1}
              data-slot="menubar-checkbox-item"
              data-state={state}
              data-disabled={disabled ? '' : undefined}
              data-highlighted={highlighted ? '' : undefined}
              data-text-value={textValue}
              className={itemClassName}
              onClick={(event) => {
                onClick?.(event as unknown as ReactMouseEvent<HTMLDivElement>)
                if (!event.defaultPrevented) toggleChecked()
              }}
              onKeyDown={(event) => {
                onKeyDown?.(event as unknown as ReactKeyboardEvent<HTMLDivElement>)
                if (!event.defaultPrevented && (event.key === 'Enter' || event.key === ' ')) {
                  event.preventDefault()
                  toggleChecked()
                }
              }}
              onPointerEnter={(event) => {
                onPointerEnter?.(event as unknown as ReactPointerEvent<HTMLDivElement>)
                if (!disabled) setHighlighted(true)
              }}
              onPointerLeave={(event) => {
                onPointerLeave?.(event as unknown as ReactPointerEvent<HTMLDivElement>)
                setHighlighted(false)
              }}
              onFocus={(event) => {
                onFocus?.(event as unknown as React.FocusEvent<HTMLDivElement>)
                if (!disabled) setHighlighted(true)
              }}
              onBlur={(event) => {
                onBlur?.(event as unknown as React.FocusEvent<HTMLDivElement>)
                setHighlighted(false)
              }}
              {...(rest as SlotProps)}
            >
              {children}
            </Slot>
          )
        : (
            <div
              role="menuitemcheckbox"
              aria-checked={ariaChecked}
              aria-disabled={disabled || undefined}
              tabIndex={-1}
              data-slot="menubar-checkbox-item"
              data-state={state}
              data-disabled={disabled ? '' : undefined}
              data-highlighted={highlighted ? '' : undefined}
              data-text-value={textValue}
              className={itemClassName}
              onClick={(event) => {
                onClick?.(event)
                if (!event.defaultPrevented) toggleChecked()
              }}
              onKeyDown={(event) => {
                onKeyDown?.(event)
                if (!event.defaultPrevented && (event.key === 'Enter' || event.key === ' ')) {
                  event.preventDefault()
                  toggleChecked()
                }
              }}
              onPointerEnter={(event) => {
                onPointerEnter?.(event)
                if (!disabled) {
                  setHighlighted(true)
                  event.currentTarget.focus({ preventScroll: true })
                }
              }}
              onPointerLeave={(event) => {
                onPointerLeave?.(event)
                setHighlighted(false)
              }}
              onFocus={(event) => {
                onFocus?.(event)
                if (!disabled) setHighlighted(true)
              }}
              onBlur={(event) => {
                onBlur?.(event)
                setHighlighted(false)
              }}
              {...rest}
            >
              <MenubarCheckGutter checked={checked} />
              {children}
            </div>
          )}
    </ItemIndicatorContext>
  )
}

export type MenubarRadioGroupProps = ComponentPropsWithoutRef<'div'> & {
  value?: string
  onValueChange?: (value: string) => void
  asChild?: boolean
}

export function MenubarRadioGroup({
  value,
  onValueChange,
  asChild = false,
  className,
  children,
  ...rest
}: MenubarRadioGroupProps) {
  return (
    <RadioGroupContext value={{ value, onValueChange }}>
      {asChild
        ? (
            <Slot role="group" data-slot="menubar-radio-group" className={cn('w-full', className)} {...(rest as SlotProps)}>
              {children}
            </Slot>
          )
        : (
            <div role="group" data-slot="menubar-radio-group" className={cn('w-full', className)} {...rest}>
              {children}
            </div>
          )}
    </RadioGroupContext>
  )
}

export type MenubarRadioItemProps = Omit<ComponentPropsWithoutRef<'div'>, 'onSelect'> & {
  value: string
  disabled?: boolean
  textValue?: string
  asChild?: boolean
  onSelect?: (event: Event) => void
}

export function MenubarRadioItem({
  value,
  disabled = false,
  textValue,
  asChild = false,
  onSelect,
  onClick,
  onKeyDown,
  onPointerEnter,
  onPointerLeave,
  onFocus,
  onBlur,
  className,
  children,
  ...rest
}: MenubarRadioItemProps) {
  const { onMenuClose } = useMenubar()
  const radioCtx = use(RadioGroupContext)
  const [highlighted, setHighlighted] = useState(false)
  const checked = radioCtx?.value === value

  function selectRadio() {
    if (disabled) return
    radioCtx?.onValueChange?.(value)
    const selectEvent = new Event('menubar.select', { cancelable: true })
    onSelect?.(selectEvent)
    if (!selectEvent.defaultPrevented) {
      onMenuClose()
    }
  }

  const itemClassName = cn(
    'relative flex cursor-pointer items-center rounded-sm py-1.5 pr-2 pl-8 text-sm outline-hidden transition-colors select-none',
    'data-highlighted:bg-(--color-button-secondary-hover-background) data-highlighted:text-(--color-workbench-foreground)',
    disabled && 'pointer-events-none opacity-50',
    className
  )

  return (
    <ItemIndicatorContext value={{ checked }}>
      {asChild
        ? (
            <Slot
              role="menuitemradio"
              aria-checked={checked}
              aria-disabled={disabled || undefined}
              tabIndex={-1}
              data-slot="menubar-radio-item"
              data-state={checked ? 'checked' : 'unchecked'}
              data-disabled={disabled ? '' : undefined}
              data-highlighted={highlighted ? '' : undefined}
              data-text-value={textValue}
              className={itemClassName}
              onClick={(event) => {
                onClick?.(event as unknown as ReactMouseEvent<HTMLDivElement>)
                if (!event.defaultPrevented) selectRadio()
              }}
              onKeyDown={(event) => {
                onKeyDown?.(event as unknown as ReactKeyboardEvent<HTMLDivElement>)
                if (!event.defaultPrevented && (event.key === 'Enter' || event.key === ' ')) {
                  event.preventDefault()
                  selectRadio()
                }
              }}
              onPointerEnter={(event) => {
                onPointerEnter?.(event as unknown as ReactPointerEvent<HTMLDivElement>)
                if (!disabled) setHighlighted(true)
              }}
              onPointerLeave={(event) => {
                onPointerLeave?.(event as unknown as ReactPointerEvent<HTMLDivElement>)
                setHighlighted(false)
              }}
              onFocus={(event) => {
                onFocus?.(event as unknown as React.FocusEvent<HTMLDivElement>)
                if (!disabled) setHighlighted(true)
              }}
              onBlur={(event) => {
                onBlur?.(event as unknown as React.FocusEvent<HTMLDivElement>)
                setHighlighted(false)
              }}
              {...(rest as SlotProps)}
            >
              {children}
            </Slot>
          )
        : (
            <div
              role="menuitemradio"
              aria-checked={checked}
              aria-disabled={disabled || undefined}
              tabIndex={-1}
              data-slot="menubar-radio-item"
              data-state={checked ? 'checked' : 'unchecked'}
              data-disabled={disabled ? '' : undefined}
              data-highlighted={highlighted ? '' : undefined}
              data-text-value={textValue}
              className={itemClassName}
              onClick={(event) => {
                onClick?.(event)
                if (!event.defaultPrevented) selectRadio()
              }}
              onKeyDown={(event) => {
                onKeyDown?.(event)
                if (!event.defaultPrevented && (event.key === 'Enter' || event.key === ' ')) {
                  event.preventDefault()
                  selectRadio()
                }
              }}
              onPointerEnter={(event) => {
                onPointerEnter?.(event)
                if (!disabled) {
                  setHighlighted(true)
                  event.currentTarget.focus({ preventScroll: true })
                }
              }}
              onPointerLeave={(event) => {
                onPointerLeave?.(event)
                setHighlighted(false)
              }}
              onFocus={(event) => {
                onFocus?.(event)
                if (!disabled) setHighlighted(true)
              }}
              onBlur={(event) => {
                onBlur?.(event)
                setHighlighted(false)
              }}
              {...rest}
            >
              {children}
            </div>
          )}
    </ItemIndicatorContext>
  )
}

export type MenubarItemIndicatorProps = ComponentPropsWithoutRef<'span'> & {
  forceMount?: boolean
  asChild?: boolean
}

export function MenubarItemIndicator({
  forceMount = false,
  asChild = false,
  className,
  children,
  ...rest
}: MenubarItemIndicatorProps) {
  const ctx = use(ItemIndicatorContext)
  const isVisible = forceMount || Boolean(ctx?.checked)

  if (!isVisible) return null

  const indicatorClassName = cn(
    'absolute left-2 flex size-3.5 items-center justify-center',
    className
  )

  if (asChild) {
    return (
      <Slot data-slot="menubar-item-indicator" className={indicatorClassName} {...(rest as SlotProps)}>
        {children}
      </Slot>
    )
  }

  return (
    <span data-slot="menubar-item-indicator" className={indicatorClassName} {...rest}>
      {children}
    </span>
  )
}

export type MenubarSeparatorProps = ComponentPropsWithoutRef<'div'> & {
  asChild?: boolean
}

export function MenubarSeparator({
  asChild = false,
  className,
  ...rest
}: MenubarSeparatorProps) {
  const separatorClassName = cn('-mx-1 my-1 h-px bg-(--input-border-color)', className)

  if (asChild) {
    return (
      <Slot role="separator" data-slot="menubar-separator" className={separatorClassName} {...(rest as SlotProps)} />
    )
  }

  return (
    <div role="separator" data-slot="menubar-separator" className={separatorClassName} {...rest} />
  )
}

export interface MenubarSubProps {
  open?: boolean
  defaultOpen?: boolean
  onOpenChange?: (open: boolean) => void
  children?: ReactNode
}

export function MenubarSub({
  open: controlledOpen,
  defaultOpen = false,
  onOpenChange,
  children
}: MenubarSubProps) {
  const subId = useId()
  const parentSub = use(SubContext)
  const ancestorSubIds = parentSub ? [...parentSub.ancestorSubIds, parentSub.subId] : []
  const triggerId = useId()
  const contentId = useId()
  const [uncontrolledOpen, setUncontrolledOpen] = useState(defaultOpen)
  const open = controlledOpen ?? uncontrolledOpen

  function setOpen(nextOpen: boolean) {
    if (controlledOpen === undefined) {
      setUncontrolledOpen(nextOpen)
    }
    onOpenChange?.(nextOpen)
  }

  useEffect(() => {
    return () => clearSubTimer(subId)
  }, [subId])

  return (
    <SubContext value={{ subId, ancestorSubIds, triggerId, contentId, open, setOpen }}>
      {children}
    </SubContext>
  )
}

export type MenubarSubTriggerProps = ComponentPropsWithoutRef<'div'> & {
  disabled?: boolean
  inset?: boolean
  textValue?: string
  asChild?: boolean
}

export function MenubarSubTrigger({
  disabled = false,
  inset = false,
  textValue,
  asChild = false,
  className,
  children,
  onClick,
  onKeyDown,
  onPointerEnter,
  onPointerLeave,
  onFocus,
  onBlur,
  ...rest
}: MenubarSubTriggerProps) {
  const { dir } = useMenubar()
  const { subId, triggerId, contentId, open, setOpen } = useSubContext()
  const [highlighted, setHighlighted] = useState(false)

  const openKey = dir === 'rtl' ? 'ArrowLeft' : 'ArrowRight'

  function handleKeyDown(event: ReactKeyboardEvent<HTMLDivElement>) {
    onKeyDown?.(event)
    if (disabled || event.defaultPrevented) return
    if (event.key === openKey || event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      event.stopPropagation()
      setOpen(true)
      queueMicrotask(() => {
        const items = getFocusableMenuItems(document.getElementById(contentId))
        items[0]?.focus()
      })
    }
  }

  const triggerClassName = cn(
    'relative flex cursor-pointer items-center rounded-sm px-2 py-1.5 text-sm outline-hidden transition-colors select-none',
    'data-highlighted:bg-(--color-button-secondary-hover-background) data-highlighted:text-(--color-workbench-foreground)',
    'data-[state=open]:bg-(--color-button-secondary-hover-background) data-[state=open]:text-(--color-workbench-foreground)',
    disabled && 'pointer-events-none opacity-50',
    inset && 'pl-8',
    className
  )

  const sharedProps = {
    'id': triggerId,
    'data-menubar-trigger-id': triggerId,
    'role': 'menuitem' as const,
    'aria-haspopup': 'menu' as const,
    'aria-expanded': open,
    'aria-controls': open ? contentId : undefined,
    'aria-disabled': disabled || undefined,
    'tabIndex': -1,
    'data-slot': 'menubar-sub-trigger',
    'data-state': open ? 'open' : 'closed',
    'data-disabled': disabled ? '' : undefined,
    'data-highlighted': highlighted || open ? '' : undefined,
    'data-text-value': textValue,
    'className': triggerClassName
  }

  if (asChild) {
    return (
      <Slot
        {...sharedProps}
        onClick={(event) => {
          onClick?.(event as unknown as ReactMouseEvent<HTMLDivElement>)
          if (!disabled) setOpen(true)
        }}
        onKeyDown={handleKeyDown as SlotProps['onKeyDown']}
        onPointerEnter={(event) => {
          onPointerEnter?.(event as unknown as ReactPointerEvent<HTMLDivElement>)
          if (disabled) return
          clearSubTimer(subId)
          setHighlighted(true)
          subHoverTimers.set(subId, setTimeout(() => setOpen(true), 120))
        }}
        onPointerLeave={(event) => {
          onPointerLeave?.(event as unknown as ReactPointerEvent<HTMLDivElement>)
          setHighlighted(false)
          clearSubTimer(subId)
          subHoverTimers.set(subId, setTimeout(() => setOpen(false), 180))
        }}
        onFocus={(event) => {
          onFocus?.(event as unknown as React.FocusEvent<HTMLDivElement>)
          if (!disabled) setHighlighted(true)
        }}
        onBlur={(event) => {
          onBlur?.(event as unknown as React.FocusEvent<HTMLDivElement>)
          setHighlighted(false)
        }}
        {...(rest as SlotProps)}
      >
        {children}
      </Slot>
    )
  }

  return (
    <div
      {...sharedProps}
      onClick={(event) => {
        onClick?.(event)
        if (!disabled) setOpen(true)
      }}
      onKeyDown={handleKeyDown}
      onPointerEnter={(event) => {
        onPointerEnter?.(event)
        if (disabled) return
        clearSubTimer(subId)
        setHighlighted(true)
        event.currentTarget.focus({ preventScroll: true })
        subHoverTimers.set(subId, setTimeout(() => setOpen(true), 120))
      }}
      onPointerLeave={(event) => {
        onPointerLeave?.(event)
        setHighlighted(false)
        clearSubTimer(subId)
        subHoverTimers.set(subId, setTimeout(() => setOpen(false), 180))
      }}
      onFocus={(event) => {
        onFocus?.(event)
        if (!disabled) setHighlighted(true)
      }}
      onBlur={(event) => {
        onBlur?.(event)
        setHighlighted(false)
      }}
      {...rest}
    >
      {children}
      <MenubarChevronRightIcon className="ml-auto size-4 rtl:rotate-180" />
    </div>
  )
}

export type MenubarSubContentProps = Omit<HTMLMotionProps<'div'>, 'ref'> & {
  sideOffset?: number
  alignOffset?: number
  avoidCollisions?: boolean
  collisionPadding?: number
  forceMount?: boolean
  loop?: boolean
}

export function MenubarSubContent({
  sideOffset = 2,
  alignOffset = -4,
  avoidCollisions = true,
  collisionPadding = 8,
  forceMount = false,
  loop: loopProp,
  className,
  style,
  children,
  onKeyDown,
  onPointerEnter,
  onPointerLeave,
  ...rest
}: MenubarSubContentProps) {
  const { dir, loop: rootLoop } = useMenubar()
  const { subId, ancestorSubIds, triggerId, contentId, open, setOpen } = useSubContext()
  const portalCtx = use(PortalContext)
  const prefersReducedMotion = useReducedMotion()
  const [position, setPosition] = useState<FloatingPosition | null>(null)

  const shouldRender = open || forceMount || Boolean(portalCtx?.forceMount)
  const loop = loopProp ?? rootLoop
  const defaultSide: MenubarSide = dir === 'rtl' ? 'left' : 'right'

  const updatePosition = useEffectEvent(() => {
    const triggerEl = getMenubarElementByAttr('data-menubar-trigger-id', triggerId)
    const contentEl = document.getElementById(contentId)
    if (!triggerEl || !contentEl) return
    setPosition(
      computeFloatingPosition(triggerEl, contentEl, {
        side: defaultSide,
        align: 'start',
        sideOffset,
        alignOffset,
        avoidCollisions,
        collisionPadding
      })
    )
  })

  useLayoutEffect(() => {
    if (!shouldRender) return
    // eslint-disable-next-line @eslint-react/set-state-in-effect -- measure layout synchronously before first paint for floating coordinates
    updatePosition()

    const controller = new AbortController()
    window.addEventListener('resize', updatePosition, { signal: controller.signal })
    window.addEventListener('scroll', updatePosition, { capture: true, signal: controller.signal })
    return () => {
      controller.abort()
    }
  }, [shouldRender, triggerId, contentId, defaultSide, sideOffset, alignOffset, avoidCollisions, collisionPadding])

  const closeKey = dir === 'rtl' ? 'ArrowRight' : 'ArrowLeft'

  function handleKeyDown(event: ReactKeyboardEvent<HTMLDivElement>) {
    onKeyDown?.(event)
    if (event.defaultPrevented) return

    const contentEl = document.getElementById(contentId)
    if (navigateMenuItems(contentEl, event.key, loop)) {
      event.preventDefault()
      event.stopPropagation()
      return
    }

    if (event.key === closeKey) {
      event.preventDefault()
      event.stopPropagation()
      setOpen(false)
      document.getElementById(triggerId)?.focus()
    }
  }

  const motionCustom: FloatingMotionCustom = {
    side: position?.side ?? defaultSide,
    reduced: Boolean(prefersReducedMotion)
  }

  const contentNode = (
    <LazyMotion features={domAnimation}>
      <AnimatePresence custom={motionCustom}>
        {shouldRender && (
          <m.div
            id={contentId}
            role="menu"
            aria-labelledby={triggerId}
            aria-orientation="vertical"
            dir={dir}
            data-slot="menubar-sub-content"
            data-menubar-content=""
            data-state={open ? 'open' : 'closed'}
            data-side={position?.side ?? defaultSide}
            tabIndex={-1}
            custom={motionCustom}
            variants={floatingVariants}
            initial="closed"
            animate={position ? 'open' : 'closed'}
            exit="exit"
            onKeyDown={handleKeyDown}
            onPointerEnter={(event) => {
              onPointerEnter?.(event)
              clearSubTimer(subId)
              for (const id of ancestorSubIds) clearSubTimer(id)
            }}
            onPointerLeave={(event) => {
              onPointerLeave?.(event)
              clearSubTimer(subId)
              subHoverTimers.set(subId, setTimeout(() => setOpen(false), 180))
            }}
            style={{
              position: 'fixed',
              top: position ? `${position.top}px` : '-9999px',
              left: position ? `${position.left}px` : '-9999px',
              transformOrigin: position?.transformOrigin ?? 'top left',
              ...style
            }}
            className={cn(
              'z-50 min-w-44 overflow-hidden rounded-md border border-(--input-border-color) bg-(--input-background) p-1 text-(--input-foreground) shadow-md outline-hidden backdrop-blur-xs',
              className
            )}
            {...rest}
          >
            {children}
          </m.div>
        )}
      </AnimatePresence>
    </LazyMotion>
  )

  const mountContainer
    = portalCtx?.container ?? (typeof document !== 'undefined' ? document.body : null)

  return mountContainer ? createPortal(contentNode, mountContainer) : contentNode
}

export type MenubarArrowProps = SVGProps<SVGSVGElement> & {
  width?: number
  height?: number
}

export function MenubarArrow({
  width = 10,
  height = 5,
  className,
  ...rest
}: MenubarArrowProps) {
  return (
    <svg
      width={width}
      height={height}
      viewBox="0 0 30 10"
      preserveAspectRatio="none"
      aria-hidden="true"
      data-slot="menubar-arrow"
      className={cn('fill-(--input-background) stroke-(--input-border-color)', className)}
      {...rest}
    >
      <polygon points="0,0 30,0 15,10" />
    </svg>
  )
}

export type MenubarShortcutProps = ComponentPropsWithoutRef<'span'>

export function MenubarShortcut({ className, style, ...rest }: MenubarShortcutProps) {
  return (
    <span
      data-slot="menubar-shortcut"
      className={cn('ml-auto pl-4 text-xs tracking-widest text-text-muted', className)}
      style={style as CSSProperties}
      {...rest}
    />
  )
}

export const Root = MenubarRoot
export const Menu = MenubarMenu
export const Trigger = MenubarTrigger
export const Portal = MenubarPortal
export const Content = MenubarContent
export const Group = MenubarGroup
export const Label = MenubarLabel
export const Item = MenubarItem
export const CheckboxItem = MenubarCheckboxItem
export const RadioGroup = MenubarRadioGroup
export const RadioItem = MenubarRadioItem
export const ItemIndicator = MenubarItemIndicator
export const Separator = MenubarSeparator
export const Sub = MenubarSub
export const SubTrigger = MenubarSubTrigger
export const SubContent = MenubarSubContent
export const Arrow = MenubarArrow
export const Shortcut = MenubarShortcut

export const Menubar = Object.assign(MenubarRoot, {
  Root: MenubarRoot,
  Menu: MenubarMenu,
  Trigger: MenubarTrigger,
  Portal: MenubarPortal,
  Content: MenubarContent,
  Group: MenubarGroup,
  Label: MenubarLabel,
  Item: MenubarItem,
  CheckboxItem: MenubarCheckboxItem,
  RadioGroup: MenubarRadioGroup,
  RadioItem: MenubarRadioItem,
  ItemIndicator: MenubarItemIndicator,
  Separator: MenubarSeparator,
  Sub: MenubarSub,
  SubTrigger: MenubarSubTrigger,
  SubContent: MenubarSubContent,
  Arrow: MenubarArrow,
  Shortcut: MenubarShortcut
})
