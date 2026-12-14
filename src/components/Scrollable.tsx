import { OverlayScrollbars, type PartialOptions } from 'overlayscrollbars'
import {
  useEffect,
  useEffectEvent,
  useId,
  type ComponentProps,
  type CSSProperties,
  type ReactNode,
  type Ref
} from 'react'

import { assignRef } from '#/components/Slot'
import { cn } from '#/utils/cn'

export type ScrollableOrientation = 'vertical' | 'horizontal' | 'both'

export type ScrollableProps = Omit<
  ComponentProps<'div'>,
  'children' | 'className' | 'style'
> & {
  children?: ReactNode
  className?: string
  contentClassName?: string
  style?: CSSProperties
  maxHeight?: number | string
  orientation?: ScrollableOrientation
  autoHide?: 'never' | 'scroll' | 'leave' | 'move'
  scrollRef?: Ref<HTMLDivElement>
}

function readDisplayMode(): 'auto' | 'scroll' | 'always' {
  if (typeof document === 'undefined') return 'auto'
  const stored = document.documentElement.dataset.scrollbarDisplay
  return stored === 'scroll' || stored === 'always' ? stored : 'auto'
}

function resolveAutoHide(
  explicit?: ScrollableProps['autoHide']
): 'never' | 'scroll' | 'leave' | 'move' {
  if (explicit) return explicit
  const mode = readDisplayMode()
  if (mode === 'always') return 'never'
  if (mode === 'scroll') return 'scroll'
  return 'move'
}

export function Scrollable({
  children,
  className,
  contentClassName,
  style,
  maxHeight,
  orientation = 'vertical',
  autoHide,
  scrollRef,
  ...rest
}: ScrollableProps) {
  const hostId = useId()
  const viewportId = `${hostId}-viewport`

  const syncScrollRef = useEffectEvent((node: HTMLDivElement | null) => {
    assignRef(scrollRef, node)
  })

  useEffect(() => {
    const host = document.getElementById(hostId) as HTMLDivElement | null
    const viewport = document.getElementById(viewportId) as HTMLDivElement | null
    if (!host || !viewport) return

    const buildOptions = (): PartialOptions => ({
      overflow: {
        x: orientation === 'vertical' ? 'hidden' : 'scroll',
        y: orientation === 'horizontal' ? 'hidden' : 'scroll'
      },
      scrollbars: {
        theme: 'os-scrollbar-theme',
        autoHide: resolveAutoHide(autoHide),
        autoHideDelay: 900,
        dragScroll: true,
        clickScroll: true
      }
    })

    let instance: OverlayScrollbars | null = null
    try {
      instance = OverlayScrollbars(
        {
          target: host,
          elements: {
            viewport,
            content: false
          }
        },
        buildOptions()
      )
    } catch {
      /* fallback to native overflow on non-browser test environments */
    }

    syncScrollRef(viewport)

    const root = document.documentElement
    const observer
      = typeof MutationObserver !== 'undefined'
        ? new MutationObserver(() => {
            instance?.options(buildOptions())
          })
        : null
    observer?.observe(root, {
      attributes: true,
      attributeFilter: ['data-scrollbar-display']
    })

    return () => {
      observer?.disconnect()
      syncScrollRef(null)
      instance?.destroy()
    }
  }, [hostId, viewportId, autoHide, orientation])

  const resolvedMaxHeight
    = maxHeight === undefined
      ? style?.maxHeight
      : typeof maxHeight === 'number'
        ? `${maxHeight}px`
        : maxHeight

  const mergedStyle: CSSProperties | undefined
    = resolvedMaxHeight !== undefined
      ? { ...style, maxHeight: resolvedMaxHeight }
      : style

  return (
    <div
      id={hostId}
      data-slot="scrollable-root"
      data-overlayscrollbars-initialize=""
      data-testid="scrollable-root"
      className={cn('relative flex min-h-0 min-w-0 flex-col', className)}
      style={mergedStyle}
      {...rest}
    >
      <div
        id={viewportId}
        data-slot="scrollable-viewport"
        data-overlayscrollbars-viewport=""
        className={cn('min-h-0 min-w-0 flex-1', contentClassName)}
      >
        {children}
      </div>
    </div>
  )
}
