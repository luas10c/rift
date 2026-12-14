import { Fragment, type ReactNode, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'

import { i18n } from '#/i18n'
import { DEFAULT_ENGINE, normalizeEngine } from '#/engines'
import { useActiveConnection } from '#/state/connection'
import { useDatabaseMutationRevision } from '#/state/database-mutations'
import {
  fetchItemTooltipData,
  formatItemTooltipData,
  resolveTooltipDetails,
  type ItemTooltipData
} from '#/utils/item-tooltip-data'

import { ItemTooltipContent } from './ItemTooltipContent'

const VIEWPORT_PADDING = 12
const CURSOR_OFFSET = 14

export interface ItemTooltipProps {
  entry?: number | string | null
  itemData?: Record<string, string | undefined> | null
  children: ReactNode
  className?: string
  disabled?: boolean
  delay?: number
}

export function ItemTooltip({
  entry,
  itemData,
  children,
  className,
  disabled = false,
  delay = 120
}: ItemTooltipProps) {
  const active = useActiveConnection()
  const engine = normalizeEngine(active?.engine ?? DEFAULT_ENGINE)
  const { i18n: reactiveI18n } = useTranslation()
  const lang = reactiveI18n?.language ?? i18n?.language
  const mutationRevision = useDatabaseMutationRevision()

  const [open, setOpen] = useState(false)
  const [loading, setLoading] = useState(false)
  const [fetchedRecord, setFetchedRecord] = useState<{ key: string, data: ItemTooltipData | null } | null>(null)
  const [coords, setCoords] = useState({ x: 0, y: 0 })

  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const tooltipRef = useRef<HTMLDivElement | null>(null)
  const pointerRef = useRef({ x: 0, y: 0 })
  const isTouchRef = useRef(false)

  const entryNum = (() => {
    if (entry === null || entry === undefined || entry === '') return 0
    const parsed = Number(entry)
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0
  })()

  const inlineSerialized = itemData ? JSON.stringify(itemData) : null
  const hasInlineData = inlineSerialized !== null
  const [resolvedInline, setResolvedInline] = useState<{ key: string, data: ItemTooltipData } | null>(null)

  const inlineResolveKey = `${engine}:${lang ?? ''}:${mutationRevision}:${inlineSerialized ?? ''}`
  const resolvedInlineData = resolvedInline?.key === inlineResolveKey ? resolvedInline.data : null
  const baseData = hasInlineData && !resolvedInlineData
    ? formatItemTooltipData(JSON.parse(inlineSerialized) as Record<string, string | undefined>, engine)
    : null

  useEffect(() => {
    if (!inlineSerialized) return
    let cancelled = false
    let release: (() => void) | undefined
    const parsed = formatItemTooltipData(
      JSON.parse(inlineSerialized) as Record<string, string | undefined>,
      engine
    )
    void resolveTooltipDetails(engine, parsed, lang)
      .then(({ data, release: rel }) => {
        release = rel
        if (cancelled) {
          rel()
          return
        }
        setResolvedInline({ key: inlineResolveKey, data: { ...data } })
      })
      .catch(() => {})
    return () => {
      cancelled = true
      release?.()
    }
  }, [inlineSerialized, engine, lang, inlineResolveKey])

  const fetchKey = `${engine}:${lang ?? ''}:${mutationRevision}:${entryNum}`
  const fetchedData = fetchedRecord?.key === fetchKey ? fetchedRecord.data : null
  const displayData = resolvedInlineData ?? baseData ?? fetchedData
  const canOpen = (entryNum > 0 || hasInlineData) && !disabled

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
    const height = el ? el.offsetHeight : 180
    let x = rawX + CURSOR_OFFSET
    let y = rawY + CURSOR_OFFSET
    if (x + width > window.innerWidth - VIEWPORT_PADDING) x = rawX - width - CURSOR_OFFSET
    if (x < VIEWPORT_PADDING) x = Math.max(VIEWPORT_PADDING, window.innerWidth - width - VIEWPORT_PADDING)
    if (y + height > window.innerHeight - VIEWPORT_PADDING) y = rawY - height - CURSOR_OFFSET
    if (y < VIEWPORT_PADDING) y = Math.max(VIEWPORT_PADDING, window.innerHeight - height - VIEWPORT_PADDING)
    return { x, y }
  }

  useEffect(() => {
    if (!open || hasInlineData || entryNum <= 0) return
    let cancelled = false
    let release: (() => void) | undefined
    queueMicrotask(() => {
      if (!cancelled) setLoading(true)
    })
    fetchItemTooltipData(engine, entryNum, lang)
      .then(({ data, release: rel }) => {
        release = rel
        if (cancelled) {
          rel()
          return
        }
        setFetchedRecord({ key: fetchKey, data })
        setLoading(false)
      })
      .catch(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
      release?.()
    }
  }, [open, hasInlineData, entryNum, engine, lang, fetchKey])

  useLayoutEffect(() => {
    if (!open) return
    const next = clampPosition(pointerRef.current.x, pointerRef.current.y)
    setCoords((prev) => (prev.x === next.x && prev.y === next.y ? prev : next))
  }, [open, inlineResolveKey, fetchKey, loading])

  useEffect(() => () => clearTimer(), [])

  useEffect(() => {
    if (!open || !isTouchRef.current) return
    const onTouchOutside = (event: TouchEvent) => {
      const target = event.target as Node | null
      if (tooltipRef.current && target && !tooltipRef.current.contains(target)) {
        setOpen(false)
        isTouchRef.current = false
      }
    }
    document.addEventListener('touchstart', onTouchOutside, { passive: true })
    return () => document.removeEventListener('touchstart', onTouchOutside)
  }, [open])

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
          <ItemTooltipContent
            data={displayData}
            loading={loading}
          />
        </div>,
        document.body
      )
    : null

  return (
    <span
      className={className ?? 'inline-flex'}
      onPointerEnter={(event) => {
        if (event.pointerType === 'touch') {
          isTouchRef.current = true
          return
        }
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
        if (!isTouchRef.current) setOpen(false)
      }}
      onClick={(event) => {
        if (!isTouchRef.current) return
        event.stopPropagation()
        const rect = event.currentTarget.getBoundingClientRect()
        pointerRef.current = { x: rect.right, y: rect.bottom }
        setCoords(clampPosition(rect.right, rect.bottom))
        setOpen((prev) => !prev)
      }}
    >
      {children}
      {portal}
    </span>
  )
}
