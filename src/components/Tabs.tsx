import {
  createContext,
  use,
  useEffect,
  useId,
  useState,
  type ComponentPropsWithoutRef,
  type CSSProperties,
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode
} from 'react'

import { cn } from '#/utils/cn'

export type TabsOrientation = 'horizontal' | 'vertical'
export type TabsActivationMode = 'automatic' | 'manual'
export type TabsSize = 'sm' | 'md' | 'lg'

export type TabIndicatorVariant =
  | 'bottom'
  | 'underline'
  | 'top'
  | 'border'
  | 'outline'
  | 'pill'
  | 'fill'
  | 'left'
  | 'right'

export interface IndicatorRect {
  left: number
  top: number
  width: number
  height: number
  ready: boolean
}

interface TabsContextValue {
  value: string
  onSelect: (val: string) => void
  orientation: TabsOrientation
  activationMode: TabsActivationMode
  size: TabsSize
  baseId: string
  listId: string
  indicatorRect: IndicatorRect | null
}

interface TabItemContextValue {
  value: string
  isActive: boolean
  disabled: boolean
}

const TabsContext = createContext<TabsContextValue | null>(null)
const TabItemContext = createContext<TabItemContextValue | null>(null)

export function useTabsContext(): TabsContextValue {
  const context = use(TabsContext)
  if (!context) {
    throw new Error('Componentes Tabs.* ou Tab.* devem ser utilizados dentro de um Tabs.Root ou Tab.Root')
  }
  return context
}

export function useOptionalTabItemContext(): TabItemContextValue | null {
  return use(TabItemContext)
}

const ITEM_SIZES: Record<TabsSize, string> = {
  sm: 'h-8 px-3 text-xs',
  md: 'h-9 px-4 text-sm',
  lg: 'h-10 px-5 text-base'
}

export interface TabsRootProps {
  value?: string
  defaultValue?: string
  onValueChange?: (value: string) => void
  orientation?: TabsOrientation
  activationMode?: TabsActivationMode
  size?: TabsSize
  className?: string
  children: ReactNode
}

export function TabsRoot({
  value,
  defaultValue = '',
  onValueChange,
  orientation = 'horizontal',
  activationMode = 'automatic',
  size = 'md',
  className,
  children
}: TabsRootProps) {
  const baseId = useId()
  const listId = `${baseId}-list`
  const isControlled = value !== undefined
  const [uncontrolledValue, setUncontrolledValue] = useState(defaultValue)
  const resolvedValue = isControlled ? (value ?? '') : uncontrolledValue
  const [indicatorRect, setIndicatorRect] = useState<IndicatorRect | null>(null)

  function handleSelect(nextValue: string) {
    if (!isControlled) {
      setUncontrolledValue(nextValue)
    }
    onValueChange?.(nextValue)
  }

  useEffect(() => {
    const listEl = document.getElementById(listId)
    if (!listEl) return

    let rafId: number | null = null
    const controller = new AbortController()

    function measure() {
      const activeEl = document.getElementById(`${baseId}-tab-${resolvedValue}`)
      if (!activeEl || !listEl) {
        listEl?.style.removeProperty('--tab-indicator-left')
        listEl?.style.removeProperty('--tab-indicator-top')
        listEl?.style.removeProperty('--tab-indicator-width')
        listEl?.style.removeProperty('--tab-indicator-height')
        listEl?.style.setProperty('--tab-indicator-opacity', '0')
        rafId = requestAnimationFrame(() => {
          setIndicatorRect(null)
        })
        return
      }

      const listBounds = listEl.getBoundingClientRect()
      const tabBounds = activeEl.getBoundingClientRect()

      const left = tabBounds.left - listBounds.left + listEl.scrollLeft
      const top = tabBounds.top - listBounds.top + listEl.scrollTop
      const width = tabBounds.width
      const height = tabBounds.height

      listEl.style.setProperty('--tab-indicator-left', `${left}px`)
      listEl.style.setProperty('--tab-indicator-top', `${top}px`)
      listEl.style.setProperty('--tab-indicator-width', `${width}px`)
      listEl.style.setProperty('--tab-indicator-height', `${height}px`)
      listEl.style.setProperty('--tab-indicator-opacity', '1')

      rafId = requestAnimationFrame(() => {
        setIndicatorRect({ left, top, width, height, ready: true })
      })
    }

    measure()

    listEl.addEventListener('scroll', measure, { passive: true, signal: controller.signal })

    let observer: ResizeObserver | undefined
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(measure)
      observer.observe(listEl)
      for (const tabEl of listEl.querySelectorAll<HTMLElement>('[role="tab"]')) {
        observer.observe(tabEl)
      }
    }

    return () => {
      if (rafId !== null) cancelAnimationFrame(rafId)
      controller.abort()
      observer?.disconnect()
    }
  }, [baseId, listId, resolvedValue])

  return (
    <TabsContext
      value={{
        value: resolvedValue,
        onSelect: handleSelect,
        orientation,
        activationMode,
        size,
        baseId,
        listId,
        indicatorRect
      }}
    >
      <div
        data-slot="tabs-root"
        data-orientation={orientation}
        className={cn(
          'flex w-full',
          orientation === 'horizontal' ? 'flex-col' : 'flex-row gap-4',
          className
        )}
      >
        {children}
      </div>
    </TabsContext>
  )
}

export type TabsListProps = ComponentPropsWithoutRef<'div'> & {
  variant?: 'line' | 'pills' | 'bordered'
  wrap?: boolean
}

export function TabsList({
  className,
  variant = 'line',
  wrap = false,
  children,
  onKeyDown,
  style,
  ...props
}: TabsListProps) {
  const { orientation, activationMode, value, onSelect, listId } = useTabsContext()

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    onKeyDown?.(event)
    if (event.defaultPrevented) return

    const enabledTabs = Array.from(
      event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]:not(:disabled)')
    )
    if (enabledTabs.length === 0) return

    const currentIndex = enabledTabs.findIndex((el) => el.dataset.value === value)
    let targetIndex = -1

    const isHorizontal = orientation === 'horizontal'
    const nextKey = isHorizontal ? 'ArrowRight' : 'ArrowDown'
    const prevKey = isHorizontal ? 'ArrowLeft' : 'ArrowUp'

    if (event.key === nextKey) {
      event.preventDefault()
      targetIndex = (currentIndex + 1) % enabledTabs.length
    } else if (event.key === prevKey) {
      event.preventDefault()
      targetIndex = (currentIndex - 1 + enabledTabs.length) % enabledTabs.length
    } else if (event.key === 'Home') {
      event.preventDefault()
      targetIndex = 0
    } else if (event.key === 'End') {
      event.preventDefault()
      targetIndex = enabledTabs.length - 1
    }

    if (targetIndex >= 0) {
      const nextElement = enabledTabs[targetIndex]
      const nextValue = nextElement?.dataset.value
      nextElement?.focus()
      if (activationMode === 'automatic' && nextValue !== undefined) {
        onSelect(nextValue)
      }
    }
  }

  return (
    <div
      id={listId}
      role="tablist"
      data-slot="tabs-list"
      aria-orientation={orientation}
      onKeyDown={handleKeyDown}
      className={cn(
        'relative flex items-center',
        orientation === 'horizontal'
          ? wrap
            ? 'flex-row flex-wrap'
            : 'scrollbar-none flex-row flex-nowrap overflow-x-auto overflow-y-hidden'
          : 'flex-col items-stretch',
        variant === 'line'
        && (orientation === 'horizontal'
          ? 'border-b border-primary-dark'
          : 'border-r border-primary-dark'),
        variant === 'pills'
        && 'rounded-field border border-primary-dark bg-background p-1',
        variant === 'bordered'
        && 'rounded-field border border-primary-dark p-1',
        className
      )}
      style={style}
      {...props}
    >
      {children}
    </div>
  )
}

export type TabsItemProps = Omit<ComponentPropsWithoutRef<'button'>, 'value'> & {
  value: string
  disabled?: boolean
}

export function TabsItem({
  value,
  disabled = false,
  className,
  children,
  onClick,
  onKeyDown,
  ...props
}: TabsItemProps) {
  const {
    value: activeValue,
    onSelect,
    size,
    baseId,
    orientation,
    activationMode
  } = useTabsContext()

  const isActive = activeValue === value
  const tabId = `${baseId}-tab-${value}`
  const panelId = `${baseId}-panel-${value}`

  function handleClick(event: MouseEvent<HTMLButtonElement>) {
    if (disabled) return
    onClick?.(event)
    onSelect(value)
  }

  function handleKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    onKeyDown?.(event)
    if (event.defaultPrevented) return

    if (activationMode === 'manual' && (event.key === 'Enter' || event.key === ' ')) {
      event.preventDefault()
      onSelect(value)
    }
  }

  return (
    <TabItemContext value={{ value, isActive, disabled }}>
      <button
        id={tabId}
        type="button"
        role="tab"
        aria-selected={isActive}
        aria-controls={panelId}
        tabIndex={isActive ? 0 : -1}
        disabled={disabled}
        data-slot="tabs-item"
        data-value={value}
        data-state={isActive ? 'active' : 'inactive'}
        data-disabled={disabled ? '' : undefined}
        data-orientation={orientation}
        onClick={handleClick}
        onKeyDown={handleKeyDown}
        className={cn(
          'relative inline-flex cursor-pointer items-center justify-center font-medium whitespace-nowrap transition-colors outline-none select-none',
          'focus-visible:ring-2 focus-visible:ring-(--focus-ring-color) focus-visible:outline-none',
          'disabled:pointer-events-none disabled:opacity-50',
          isActive
            ? 'font-semibold text-(--color-workbench-foreground)'
            : 'text-text-muted hover:text-(--color-workbench-foreground)',
          ITEM_SIZES[size],
          className
        )}
        {...props}
      >
        <span className="z-10 inline-flex items-center gap-2">{children}</span>
      </button>
    </TabItemContext>
  )
}

export type TabsIndicatorProps = ComponentPropsWithoutRef<'div'> & {
  'variant'?: TabIndicatorVariant
  'color'?: string
  'thickness'?: number | string
  'data-testid'?: string
}

export function TabsIndicator({
  className,
  variant = 'bottom',
  color,
  thickness = 2,
  style,
  'data-testid': testId = 'tab-indicator',
  ...props
}: TabsIndicatorProps) {
  const itemContext = useOptionalTabItemContext()
  const { indicatorRect } = useTabsContext()
  const [hasPositioned, setHasPositioned] = useState(false)

  const isReady = indicatorRect?.ready ?? false

  useEffect(() => {
    if (!isReady || hasPositioned) return
    let secondFrame = 0
    const firstFrame = requestAnimationFrame(() => {
      secondFrame = requestAnimationFrame(() => setHasPositioned(true))
    })
    return () => {
      cancelAnimationFrame(firstFrame)
      cancelAnimationFrame(secondFrame)
    }
  }, [isReady, hasPositioned])

  const thicknessVal = typeof thickness === 'number' ? `${thickness}px` : thickness

  const isBottom = variant === 'bottom' || variant === 'underline'
  const isTop = variant === 'top'
  const isBorder = variant === 'border' || variant === 'outline'
  const isPill = variant === 'pill' || variant === 'fill'
  const isLeft = variant === 'left'
  const isRight = variant === 'right'

  const customColorStyle: CSSProperties = {}
  if (color) {
    if (isBorder) {
      customColorStyle.borderColor = color
    } else if (isPill) {
      customColorStyle.backgroundColor = color
    } else {
      customColorStyle.backgroundColor = color
      customColorStyle.borderColor = color
    }
  }

  if (itemContext) {
    if (!itemContext.isActive) return null

    return (
      <div
        aria-hidden="true"
        data-slot="tabs-indicator"
        data-tabs-indicator=""
        data-testid={testId}
        data-variant={variant}
        className={cn(
          'pointer-events-none absolute transition-all duration-200',
          isBottom && 'inset-x-0 bottom-0',
          isTop && 'inset-x-0 top-0',
          isBorder && 'inset-0 rounded-field border border-accent',
          isPill && 'inset-0 rounded-field border border-accent/40 bg-accent/20 shadow-xs',
          isLeft && 'inset-y-0 left-0',
          isRight && 'inset-y-0 right-0',
          !color && (isBottom || isTop || isLeft || isRight) && 'bg-accent',
          className
        )}
        style={{
          ...(isBottom || isTop ? { height: thicknessVal } : {}),
          ...(isLeft || isRight ? { width: thicknessVal } : {}),
          ...(isBorder ? { borderWidth: thicknessVal } : {}),
          ...customColorStyle,
          ...style
        }}
        {...props}
      />
    )
  }

  return (
    <div
      aria-hidden="true"
      data-slot="tabs-indicator"
      data-tabs-indicator=""
      data-testid={testId}
      data-variant={variant}
      className={cn(
        'pointer-events-none absolute',
        hasPositioned ? 'transition-all duration-200 ease-in-out' : 'transition-none',
        !isReady && 'opacity-0',
        className
      )}
      style={{
        left: 'var(--tab-indicator-left, 0)',
        top: 'var(--tab-indicator-top, 0)',
        width: 'var(--tab-indicator-width, 0)',
        height: 'var(--tab-indicator-height, 0)',
        opacity: isReady ? 'var(--tab-indicator-opacity, 1)' : 0,
        ...style
      }}
      {...props}
    >
      <div
        className={cn(
          'relative size-full',
          hasPositioned ? 'transition-all duration-200' : 'transition-none',
          isBottom && 'flex items-end justify-center',
          isTop && 'flex items-start justify-center',
          isBorder && 'rounded-field border border-accent',
          isPill && 'rounded-field border border-accent/40 bg-accent/20 shadow-xs',
          isLeft && 'flex items-center justify-start',
          isRight && 'flex items-center justify-end'
        )}
        style={{
          ...(isBorder ? { borderWidth: thicknessVal } : {}),
          ...(isBorder || isPill ? customColorStyle : {})
        }}
      >
        {(isBottom || isTop) && (
          <div
            data-tabs-indicator-bar=""
            data-testid="tab-indicator-bar"
            className={cn('w-full', !color && 'bg-accent')}
            style={{
              height: thicknessVal,
              ...customColorStyle
            }}
          />
        )}
        {(isLeft || isRight) && (
          <div
            data-tabs-indicator-bar=""
            data-testid="tab-indicator-bar"
            className={cn('h-full', !color && 'bg-accent')}
            style={{
              width: thicknessVal,
              ...customColorStyle
            }}
          />
        )}
      </div>
    </div>
  )
}

export type TabsPanelProps = ComponentPropsWithoutRef<'div'> & {
  value: string
  keepMounted?: boolean
}

export function TabsPanel({
  value,
  keepMounted = false,
  className,
  children,
  ...props
}: TabsPanelProps) {
  const { value: activeValue, baseId, orientation } = useTabsContext()
  const isActive = activeValue === value
  const [hasBeenActive, setHasBeenActive] = useState(isActive)
  const tabId = `${baseId}-tab-${value}`
  const panelId = `${baseId}-panel-${value}`

  if (isActive && !hasBeenActive) {
    setHasBeenActive(true)
  }

  if (!isActive && !(keepMounted && hasBeenActive)) {
    return null
  }

  return (
    <div
      id={panelId}
      role="tabpanel"
      data-slot="tabs-panel"
      aria-labelledby={tabId}
      tabIndex={0}
      hidden={!isActive}
      data-state={isActive ? 'active' : 'inactive'}
      data-orientation={orientation}
      className={cn(
        'mt-3 focus-visible:ring-2 focus-visible:ring-(--input-focus-border-color) focus-visible:outline-none',
        !isActive && 'hidden',
        className
      )}
      {...props}
    >
      {children}
    </div>
  )
}

export const Tabs = {
  Root: TabsRoot,
  List: TabsList,
  Item: TabsItem,
  Indicator: TabsIndicator,
  Panel: TabsPanel,
  Pannel: TabsPanel
}

export const Tab = Tabs
export const TabRoot = TabsRoot
export const TabList = TabsList
export const TabItem = TabsItem
export const TabIndicator = TabsIndicator
export const TabPanel = TabsPanel
export const TabPannel = TabsPanel
export const TabsPannel = TabsPanel
