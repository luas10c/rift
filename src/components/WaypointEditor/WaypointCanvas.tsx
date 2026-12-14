import { useId, useState } from 'react'

import { cn } from '#/utils/cn'
import { computeWaypointRouteStats, type WaypointPointRow } from '#/utils/waypoint-sql'

export type WaypointCanvasProps = {
  rows: ReadonlyArray<WaypointPointRow>
  selectedRowId: string | null
  onSelectRow: (id: string) => void
}

const WIDTH = 540
const HEIGHT = 260
const PAD = 32

export function WaypointCanvas({ rows, selectedRowId, onSelectRow }: WaypointCanvasProps) {
  const markerId = useId()
  const [showLoop, setShowLoop] = useState(true)

  const stats = (computeWaypointRouteStats(rows))

  const valid = rows
    .map((row, idx) => ({
      row,
      idx,
      x: Number(row.x),
      y: Number(row.y),
      z: Number(row.z)
    }))
    .filter((item) => Number.isFinite(item.x) && Number.isFinite(item.y) && Number.isFinite(item.z))

  let projected: Array<(typeof valid)[number] & { cx: number, cy: number }> = []
  if (valid.length > 0) {
    const minPlotX = Math.min(...valid.map((p) => -p.y))
    const maxPlotX = Math.max(...valid.map((p) => -p.y))
    const minPlotY = Math.min(...valid.map((p) => p.x))
    const maxPlotY = Math.max(...valid.map((p) => p.x))

    const spanX = Math.max(10, maxPlotX - minPlotX)
    const spanY = Math.max(10, maxPlotY - minPlotY)
    const usableW = WIDTH - PAD * 2
    const usableH = HEIGHT - PAD * 2
    const scale = Math.min(usableW / spanX, usableH / spanY)

    const offsetX = PAD + (usableW - spanX * scale) / 2
    const offsetY = PAD + (usableH - spanY * scale) / 2

    projected = valid.map((p) => ({
      ...p,
      cx: offsetX + (-p.y - minPlotX) * scale,
      cy: HEIGHT - (offsetY + (p.x - minPlotY) * scale)
    }))
  }

  const polylinePoints = (projected.map((p) => `${p.cx.toFixed(1)},${p.cy.toFixed(1)}`).join(' '))

  return (
    <div className="rounded-xl border border-(--input-border-color) bg-card p-3.5">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-caption font-semibold tracking-wider text-text-muted uppercase">
            Trajetória 2D (WoW X/Y)
          </span>
          <span className="font-mono text-[11.5px] text-text-muted tabular-nums">
            {`${rows.length} ${rows.length === 1 ? 'ponto' : 'pontos'} · ${stats.totalDistance2d.toFixed(1)} yd (2D) · ${stats.totalDistance3d.toFixed(1)} yd (3D)`}
          </span>
        </div>

        <button
          type="button"
          onClick={() => setShowLoop((prev) => !prev)}
          className={cn(
            'h-6 rounded border px-2 text-caption font-medium transition-colors',
            showLoop
              ? 'border-accent/45 bg-accent/10 text-accent'
              : 'border-(--input-border-color) bg-(--input-background) text-text-muted'
          )}
        >
          {showLoop ? 'Retorno ao início: ON' : 'Retorno ao início: OFF'}
        </button>
      </div>

      {projected.length === 0
        ? (
            <div className="flex h-48 items-center justify-center rounded-lg border border-dashed border-(--input-border-color) text-[12.5px] text-text-secondary">
              Adicione pontos com coordenadas X/Y/Z válidas para visualizar a rota.
            </div>
          )
        : (
            <svg
              viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
              role="img"
              aria-label="Visualização 2D da rota de Waypoints"
              className="h-60 w-full rounded-lg border border-(--input-border-color)/70 bg-[color-mix(in_srgb,var(--input-background)_75%,transparent)]"
            >
              <defs>
                <marker
                  id={markerId}
                  viewBox="0 0 10 10"
                  refX="8"
                  refY="5"
                  markerWidth="6"
                  markerHeight="6"
                  orient="auto-start-reverse"
                >
                  <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="currentColor" className="text-accent/70" />
                </marker>
              </defs>

              <g stroke="currentColor" className="text-(--input-border-color)/30" strokeWidth="1">
                <line x1={0} y1={HEIGHT / 2} x2={WIDTH} y2={HEIGHT / 2} strokeDasharray="3 4" />
                <line x1={WIDTH / 2} y1={0} x2={WIDTH / 2} y2={HEIGHT} strokeDasharray="3 4" />
              </g>

              {showLoop && projected.length >= 3 && (
                <line
                  x1={projected[projected.length - 1].cx}
                  y1={projected[projected.length - 1].cy}
                  x2={projected[0].cx}
                  y2={projected[0].cy}
                  stroke="currentColor"
                  className="text-text-muted/45"
                  strokeWidth="1.5"
                  strokeDasharray="5 5"
                />
              )}

              {projected.length >= 2 && (
                <polyline
                  fill="none"
                  stroke="currentColor"
                  className="text-accent/80"
                  strokeWidth="2"
                  markerMid={`url(#${markerId})`}
                  markerEnd={`url(#${markerId})`}
                  points={polylinePoints}
                />
              )}

              {projected.map((node, index) => {
                const isSelected = node.row._id === selectedRowId
                const isFirst = index === 0
                const radius = isSelected ? 8 : isFirst ? 7 : 5.5
                return (
                  <g
                    key={node.row._id}
                    className="cursor-pointer"
                    onClick={() => onSelectRow(node.row._id)}
                  >
                    {isSelected && (
                      <circle
                        cx={node.cx}
                        cy={node.cy}
                        r={13}
                        fill="none"
                        stroke="currentColor"
                        className="text-amber-400"
                        strokeWidth="1.75"
                      />
                    )}
                    <circle
                      cx={node.cx}
                      cy={node.cy}
                      r={radius}
                      fill={isFirst ? '#34d399' : isSelected ? '#fbbf24' : 'var(--color-accent)'}
                      stroke="#0f172a"
                      strokeWidth="1.5"
                    />
                    <text
                      x={node.cx + 9}
                      y={node.cy - 7}
                      fontSize="10"
                      fontFamily="monospace"
                      fontWeight="600"
                      fill="currentColor"
                      className="text-(--color-workbench-foreground)"
                    >
                      {node.row.point}
                    </text>
                  </g>
                )
              })}

              <text
                x={WIDTH - 14}
                y={16}
                textAnchor="end"
                fontSize="10"
                fontFamily="monospace"
                fill="currentColor"
                className="text-text-muted"
              >
                N (+X)
              </text>
            </svg>
          )}
    </div>
  )
}
