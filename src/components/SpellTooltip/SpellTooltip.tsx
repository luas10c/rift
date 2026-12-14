import { Fragment, type ReactNode, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

import type { FoundSpellPreview } from '#/utils/spell-preview'

import { SpellTooltipContent } from './SpellTooltipContent'

const VIEWPORT_PADDING = 12
const CURSOR_OFFSET = 14

export interface SpellTooltipProps {
  spell?: FoundSpellPreview | null
  loading?: boolean
  children: ReactNode
  className?: string
  disabled?: boolean
  delay?: number
}

export function SpellTooltip({
  spell,
  loading = false,
  children,
  className,
  disabled = false,
  delay = 120
}: SpellTooltipProps) {
  const [open, setOpen] = useState(false)
  const [coords, setCoords] = useState({ x: 0, y: 0 })

  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const tooltipRef = useRef<HTMLDivElement | null>(null)
  const pointerRef = useRef({ x: 0, y: 0 })

  const canOpen = Boolean(spell || loading) && !disabled

  const clearTimer = () => {
    if (timerRef.current) {
      clearTimeout(timerRef.current)
      timerRef.current = null
    }
  }

  const clampPosition = (rawX: number, rawY: number) => {
    if (typeof window === 'undefined') return { x: rawX, y: rawY }
    const el = tooltipRef.current
    const width = el ? el.offsetWidth : 280
    const height = el ? el.offsetHeight : 140
    let x = rawX + CURSOR_OFFSET
    let y = rawY + CURSOR_OFFSET
    if (x + width > window.innerWidth - VIEWPORT_PADDING) x = rawX - width - CURSOR_OFFSET
    if (x < VIEWPORT_PADDING) x = Math.max(VIEWPORT_PADDING, window.innerWidth - width - VIEWPORT_PADDING)
    if (y + height > window.innerHeight - VIEWPORT_PADDING) y = rawY - height - CURSOR_OFFSET
    if (y < VIEWPORT_PADDING) y = Math.max(VIEWPORT_PADDING, window.innerHeight - height - VIEWPORT_PADDING)
    return { x, y }
  }

  useLayoutEffect(() => {
    if (!open) return
    const next = clampPosition(pointerRef.current.x, pointerRef.current.y)
    setCoords((prev) => (prev.x === next.x && prev.y === next.y ? prev : next))
  }, [open, spell, loading])

  useEffect(() => () => clearTimer(), [])

  if (!canOpen) {
    return <Fragment>{children}</Fragment>
  }

  const portal = open && typeof document !== 'undefined'
    ? createPortal(
        <div
          ref={tooltipRef}
          style={{ position: 'fixed', left: `${coords.x}px`, top: `${coords.y}px`, zIndex: 99999 }}
          className="pointer-events-none"
        >
          <SpellTooltipContent spell={spell} loading={loading} />
        </div>,
        document.body
      )
    : null

  return (
    <span
      className={className ?? 'inline-flex'}
      onPointerEnter={(event) => {
        if (event.pointerType === 'touch') return
        pointerRef.current = { x: event.clientX, y: event.clientY }
        clearTimer()
        timerRef.current = setTimeout(() => {
          setCoords(clampPosition(pointerRef.current.x, pointerRef.current.y))
          setOpen(true)
        }, delay)
      }}
      onPointerMove={(event) => {
        if (event.pointerType === 'touch') return
        pointerRef.current = { x: event.clientX, y: event.clientY }
        if (open) {
          setCoords(clampPosition(event.clientX, event.clientY))
        }
      }}
      onPointerLeave={() => {
        clearTimer()
        setOpen(false)
      }}
    >
      {children}
      {portal}
    </span>
  )
}
