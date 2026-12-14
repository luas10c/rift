import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { cn } from '#/utils/cn'
import type { QuestPoiPointRow, QuestRelatedSpawn } from '#/utils/quest-poi-sql'

const CANVAS_W = 640
const CANVAS_H = 380
const PAD = 38

const ROLE_COLORS: Record<QuestRelatedSpawn['role'], string> = {
  starter: '#22c55e',
  ender: '#f59e0b',
  objective: '#38bdf8'
}

export interface PoiCanvasProps {
  points: ReadonlyArray<QuestPoiPointRow>
  selectedPointId?: string | null
  spawns?: ReadonlyArray<QuestRelatedSpawn>
  mapIdFilter?: number | null
  onSelectPoint?: (pointId: string) => void
  onAddPointAt?: (x: number, y: number) => void
  onMovePoint?: (pointId: string, x: number, y: number) => void
  onSelectSpawn?: (spawn: QuestRelatedSpawn) => void
  heightClass?: string
  interactive?: boolean
}

function worldToScreen(
  worldX: number,
  worldY: number,
  centerX: number,
  centerY: number,
  scale: number
) {
  return {
    sx: CANVAS_W / 2 - (worldY - centerY) * scale,
    sy: CANVAS_H / 2 - (worldX - centerX) * scale
  }
}

export function PoiCanvas({
  points,
  selectedPointId = null,
  spawns = [],
  mapIdFilter = null,
  onSelectPoint,
  onAddPointAt,
  onMovePoint,
  onSelectSpawn,
  heightClass = 'h-64',
  interactive = true
}: PoiCanvasProps) {
  const { t } = useTranslation()
  const svgRef = useRef<SVGSVGElement | null>(null)
  const [draggingId, setDraggingId] = useState<string | null>(null)
  const [zoom, setZoom] = useState(1)

  const visibleSpawns = mapIdFilter === null || !Number.isFinite(mapIdFilter)
    ? spawns
    : spawns.filter((s) => s.mapId === mapIdFilter)

  const parsedPoints = (points.map((pt, index) => ({
    ...pt,
    order: index,
    numX: Number(pt.x) || 0,
    numY: Number(pt.y) || 0
  })))

  const allX = [
    ...parsedPoints.map((p) => p.numX),
    ...visibleSpawns.map((s) => s.x)
  ]
  const allY = [
    ...parsedPoints.map((p) => p.numY),
    ...visibleSpawns.map((s) => s.y)
  ]
  let bounds: { centerX: number, centerY: number, span: number }
  if (allX.length === 0) {
    bounds = { centerX: 0, centerY: 0, span: 200 }
  } else {
    const minX = Math.min(...allX)
    const maxX = Math.max(...allX)
    const minY = Math.min(...allY)
    const maxY = Math.max(...allY)
    const baseSpan = Math.max(maxX - minX, maxY - minY, 80) * 1.35
    bounds = {
      centerX: (minX + maxX) / 2,
      centerY: (minY + maxY) / 2,
      span: baseSpan / Math.max(0.25, zoom)
    }
  }

  const plotW = CANVAS_W - PAD * 2
  const plotH = CANVAS_H - PAD * 2
  const scale = Math.min(plotW, plotH) / bounds.span

  const toScreen = (worldX: number, worldY: number) =>
    worldToScreen(worldX, worldY, bounds.centerX, bounds.centerY, scale)

  const toWorld = (clientX: number, clientY: number): { x: number, y: number } | null => {
    const svg = svgRef.current
    if (!svg) return null
    const rect = svg.getBoundingClientRect()
    if (rect.width === 0 || rect.height === 0) return null
    const sx = ((clientX - rect.left) / rect.width) * CANVAS_W
    const sy = ((clientY - rect.top) / rect.height) * CANVAS_H
    const worldY = bounds.centerY - (sx - CANVAS_W / 2) / scale
    const worldX = bounds.centerX - (sy - CANVAS_H / 2) / scale
    return { x: Math.round(worldX), y: Math.round(worldY) }
  }

  const polygonPointsAttr = (parsedPoints
    .map((pt) => {
      const { sx, sy } = worldToScreen(pt.numX, pt.numY, bounds.centerX, bounds.centerY, scale)
      return `${sx.toFixed(1)},${sy.toFixed(1)}`
    })
    .join(' '))

  const handleSvgClick = (event: React.MouseEvent<SVGSVGElement>) => {
    if (!interactive || !onAddPointAt || draggingId) return
    const target = event.target as Element
    if (target.closest('[data-poi-handle]')) return
    const coords = toWorld(event.clientX, event.clientY)
    if (coords) onAddPointAt(coords.x, coords.y)
  }

  const handlePointerMove = (event: React.PointerEvent<SVGSVGElement>) => {
    if (!draggingId || !onMovePoint) return
    const coords = toWorld(event.clientX, event.clientY)
    if (coords) onMovePoint(draggingId, coords.x, coords.y)
  }

  const stopDragging = () => {
    if (draggingId) setDraggingId(null)
  }

  return (
    <div className="flex flex-col overflow-hidden rounded-lg border border-(--input-border-color) bg-(--input-background)/60">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-(--input-border-color)/70 px-3 py-1.5 text-[11.5px] text-text-muted">
        <div className="flex flex-wrap items-center gap-3">
          <span>
            {interactive ? t('entityTabs.quest.poiCanvas.interactiveHint') : t('entityTabs.quest.poiCanvas.previewHint')}
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="inline-block size-2 rounded-full bg-emerald-500" />
            {t('entityTabs.quest.poiCanvas.starter')}
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="inline-block size-2 rounded-full bg-amber-500" />
            {t('entityTabs.quest.poiCanvas.ender')}
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="inline-block size-2 rounded-full bg-sky-400" />
            {t('entityTabs.quest.poiCanvas.objective')}
          </span>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(0.25, Number((z * 0.8).toFixed(2))))}
            aria-label={t('entityTabs.quest.poiCanvas.zoomOut')}
            className="rounded border border-(--input-border-color) bg-card px-1.5 py-0.5 text-caption hover:text-(--color-workbench-foreground)"
          >
            -
          </button>
          <span className="w-11 text-center font-mono text-caption tabular-nums">{`${Math.round(zoom * 100)}%`}</span>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(4, Number((z * 1.25).toFixed(2))))}
            aria-label={t('entityTabs.quest.poiCanvas.zoomIn')}
            className="rounded border border-(--input-border-color) bg-card px-1.5 py-0.5 text-caption hover:text-(--color-workbench-foreground)"
          >
            +
          </button>
          <button
            type="button"
            onClick={() => setZoom(1)}
            className="rounded border border-(--input-border-color) bg-card px-1.5 py-0.5 text-caption hover:text-(--color-workbench-foreground)"
          >
            {t('entityTabs.quest.poiCanvas.fit')}
          </button>
        </div>
      </div>

      <svg
        ref={svgRef}
        viewBox={`0 0 ${CANVAS_W} ${CANVAS_H}`}
        onClick={handleSvgClick}
        onPointerMove={handlePointerMove}
        onPointerUp={stopDragging}
        onPointerLeave={stopDragging}
        className={cn(
          'w-full select-none',
          heightClass,
          interactive ? 'cursor-crosshair' : 'cursor-default'
        )}
        role="img"
        aria-label={t('entityTabs.quest.poiCanvas.mapAria')}
      >
        <defs>
          <pattern id="quest-poi-grid" width="32" height="32" patternUnits="userSpaceOnUse">
            <path d="M 32 0 L 0 0 0 32" fill="none" stroke="currentColor" strokeOpacity="0.08" strokeWidth="1" />
          </pattern>
        </defs>
        <rect width={CANVAS_W} height={CANVAS_H} fill="url(#quest-poi-grid)" className="text-text-muted" />

        <text x={CANVAS_W / 2} y="14" textAnchor="middle" className="fill-text-muted font-mono text-micro opacity-70">N (+X)</text>
        <text x={CANVAS_W / 2} y={CANVAS_H - 6} textAnchor="middle" className="fill-text-muted font-mono text-micro opacity-70">S (-X)</text>
        <text x="8" y={CANVAS_H / 2} textAnchor="start" className="fill-text-muted font-mono text-micro opacity-70">W (+Y)</text>
        <text x={CANVAS_W - 8} y={CANVAS_H / 2} textAnchor="end" className="fill-text-muted font-mono text-micro opacity-70">E (-Y)</text>

        {visibleSpawns.map((spawn) => {
          const { sx, sy } = toScreen(spawn.x, spawn.y)
          const fill = ROLE_COLORS[spawn.role]
          return (
            <g
              key={`${spawn.role}-${spawn.entry}-${spawn.x}-${spawn.y}`}
              data-poi-handle
              role={onSelectSpawn ? 'button' : undefined}
              tabIndex={onSelectSpawn ? 0 : undefined}
              aria-label={onSelectSpawn ? t('entityTabs.quest.poiCanvas.addSpawnAria', { name: spawn.name || `#${spawn.entry}` }) : undefined}
              onClick={(event) => {
                event.stopPropagation()
                onSelectSpawn?.(spawn)
              }}
              onKeyDown={(event) => {
                if (onSelectSpawn && (event.key === 'Enter' || event.key === ' ')) {
                  event.preventDefault()
                  onSelectSpawn(spawn)
                }
              }}
              className={onSelectSpawn ? 'cursor-pointer focus:outline-none' : undefined}
            >
              <circle cx={sx} cy={sy} r={5.5} fill={fill} fillOpacity="0.28" stroke={fill} strokeWidth="1.5" />
              <title>{`${spawn.role.toUpperCase()}: ${spawn.name} (#${spawn.entry}) · Map ${spawn.mapId} · X=${Math.round(spawn.x)}, Y=${Math.round(spawn.y)}`}</title>
            </g>
          )
        })}

        {parsedPoints.length >= 3 && (
          <polygon
            points={polygonPointsAttr}
            fill="var(--color-accent)"
            fillOpacity="0.18"
            stroke="var(--color-accent)"
            strokeWidth="2"
            strokeLinejoin="round"
          />
        )}
        {parsedPoints.length === 2 && (
          <polyline
            points={polygonPointsAttr}
            fill="none"
            stroke="var(--color-accent)"
            strokeWidth="2"
          />
        )}

        {parsedPoints.map((pt) => {
          const { sx, sy } = toScreen(pt.numX, pt.numY)
          const selected = pt._id === selectedPointId
          return (
            <g
              key={pt._id}
              data-poi-handle
              role={interactive ? 'button' : undefined}
              tabIndex={interactive ? 0 : undefined}
              aria-label={interactive ? t('entityTabs.quest.poiCanvas.selectVertexAria', { idx: pt.idx2 }) : undefined}
              onPointerDown={(event) => {
                if (!interactive) return
                event.stopPropagation()
                onSelectPoint?.(pt._id)
                if (onMovePoint) setDraggingId(pt._id)
              }}
              onClick={(event) => {
                event.stopPropagation()
                onSelectPoint?.(pt._id)
              }}
              onKeyDown={(event) => {
                if (event.key === 'Enter' || event.key === ' ') {
                  event.preventDefault()
                  onSelectPoint?.(pt._id)
                }
              }}
              className={interactive ? 'cursor-grab focus:outline-none active:cursor-grabbing' : undefined}
            >
              <circle
                cx={sx}
                cy={sy}
                r={selected ? 7 : 5}
                fill={selected ? '#ffb020' : 'var(--color-accent)'}
                stroke="#0f1115"
                strokeWidth="1.5"
              />
              <text
                x={sx}
                y={sy - 9}
                textAnchor="middle"
                className="fill-(--color-workbench-foreground) font-mono text-micro font-semibold"
              >
                {pt.idx2}
              </text>
              <title>{`Idx2=${pt.idx2} · X=${pt.x}, Y=${pt.y}`}</title>
            </g>
          )
        })}
      </svg>
    </div>
  )
}
