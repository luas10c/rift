import { useRef, useState, type ReactNode } from 'react'

import { ReactComponent as ChevronLeftIcon } from '#/assets/chevron-left.svg'
import { ReactComponent as ChevronRightIcon } from '#/assets/chevron-right.svg'
import { cn } from '#/utils/cn'

export type ResizablePanelProps = {
  side: 'left' | 'right'
  width: number
  defaultWidth?: number
  minWidth?: number
  maxWidth?: number
  onWidthChange: (width: number) => void
  collapsed?: boolean
  onCollapsedChange?: (collapsed: boolean) => void
  /** Accessible name for the panel; also used for the resize handle label. */
  ariaLabel: string
  expandLabel?: string
  collapseLabel?: string
  className?: string
  children: ReactNode
}

const KEYBOARD_STEP = 8
const KEYBOARD_STEP_LARGE = 24

export function ResizablePanel({
  side,
  width,
  defaultWidth,
  minWidth = 240,
  maxWidth = 560,
  onWidthChange,
  collapsed = false,
  onCollapsedChange,
  ariaLabel,
  expandLabel,
  collapseLabel,
  className,
  children
}: ResizablePanelProps) {
  const dragRef = useRef<{ startX: number, startWidth: number } | null>(null)
  const [dragging, setDragging] = useState(false)

  const clamp = (value: number) => Math.min(maxWidth, Math.max(minWidth, Math.round(value)))

  const handlePointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return
    dragRef.current = { startX: event.clientX, startWidth: width }
    setDragging(true)
    try {
      event.currentTarget.setPointerCapture(event.pointerId)
    } catch {
      /* pointer capture unavailable (tests) */
    }
    event.preventDefault()
  }

  const handlePointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current
    if (!drag) return
    const delta = event.clientX - drag.startX
    // Right panels resize from their left edge: dragging left widens them.
    onWidthChange(clamp(side === 'left' ? drag.startWidth + delta : drag.startWidth - delta))
  }

  const endDrag = () => {
    dragRef.current = null
    setDragging(false)
  }

  const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    const step = event.shiftKey ? KEYBOARD_STEP_LARGE : KEYBOARD_STEP
    const direction = side === 'left' ? 1 : -1
    if (event.key === 'ArrowRight') {
      event.preventDefault()
      onWidthChange(clamp(width + step * direction))
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault()
      onWidthChange(clamp(width - step * direction))
    } else if (event.key === 'Home') {
      event.preventDefault()
      onWidthChange(minWidth)
    } else if (event.key === 'End') {
      event.preventDefault()
      onWidthChange(maxWidth)
    } else if ((event.key === 'Enter' || event.key === ' ') && onCollapsedChange) {
      event.preventDefault()
      onCollapsedChange(!collapsed)
    }
  }

  if (collapsed) {
    const ExpandIcon = side === 'left' ? ChevronRightIcon : ChevronLeftIcon
    return (
      <div
        data-testid="resizable-panel-collapsed"
        className={cn(
          'relative flex w-4 shrink-0 justify-center border-line bg-surface',
          side === 'left' ? 'border-r' : 'border-l',
          className
        )}
      >
        <button
          type="button"
          aria-label={expandLabel ?? ariaLabel}
          title={expandLabel ?? ariaLabel}
          onClick={() => onCollapsedChange?.(false)}
          className="mt-2 flex size-6 cursor-pointer items-center justify-center rounded-md text-fg-secondary transition-colors outline-none hover:bg-surface-elevated hover:text-fg focus-visible:ring-2 focus-visible:ring-accent/40"
        >
          <ExpandIcon className="size-3.5" aria-hidden="true" />
        </button>
      </div>
    )
  }

  return (
    <div
      data-testid="resizable-panel"
      className={cn('relative flex h-full min-h-0 shrink-0', className)}
      style={{ width }}
    >
      <div className="min-h-0 min-w-0 flex-1 overflow-hidden">{children}</div>
      <div
        role="separator"
        aria-orientation="vertical"
        aria-label={collapseLabel ?? ariaLabel}
        aria-valuemin={minWidth}
        aria-valuemax={maxWidth}
        aria-valuenow={Math.round(width)}
        tabIndex={0}
        data-resize-handle=""
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onKeyDown={handleKeyDown}
        onDoubleClick={() => {
          if (defaultWidth) onWidthChange(clamp(defaultWidth))
        }}
        className={cn(
          'group absolute inset-y-0 z-10 w-2 cursor-col-resize touch-none outline-none',
          side === 'left' ? 'right-0 translate-x-1/2' : 'left-0 -translate-x-1/2'
        )}
      >
        <span
          aria-hidden="true"
          className={cn(
            'absolute inset-y-0 left-1/2 w-px -translate-x-1/2 transition-colors',
            dragging ? 'bg-accent' : 'bg-transparent group-hover:bg-accent/60 group-focus-visible:bg-accent'
          )}
        />
      </div>
    </div>
  )
}
