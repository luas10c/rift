import { Skeleton, type SkeletonProps } from '#/components/Skeleton'
import { cn } from '#/utils/cn'

export interface TableSkeletonColumn {
  width?: string | string[]
  height?: string
  cellClassName?: string
  skeletonClassName?: string
  rounded?: SkeletonProps['rounded']
  align?: 'left' | 'center' | 'right'
}

export interface TableSkeletonRowsProps {
  rowCount: number
  columns: TableSkeletonColumn[]
  rowClassName?: string
}

export interface TableProgressShimmerProps {
  active: boolean
  className?: string
}

const ALIGN_CLASS = {
  left: '',
  center: 'mx-auto',
  right: 'ml-auto'
} as const

export function TableSkeletonRows({
  rowCount,
  columns,
  rowClassName = 'border-b border-(--input-border-color)/55 last:border-0'
}: TableSkeletonRowsProps) {
  const rows = Array.from({ length: Math.max(1, rowCount) }, (_, i) => i)

  return (
    <>
      {rows.map((rowIndex) => (
        <tr
          key={rowIndex}
          data-slot="table-skeleton-row"
          data-testid="table-skeleton-row"
          className={rowClassName}
        >
          {columns.map((col, colIndex) => {
            const rawWidth = Array.isArray(col.width)
              ? col.width[rowIndex % col.width.length]
              : col.width
            const height = col.height ?? 'h-4'
            const alignClass = ALIGN_CLASS[col.align ?? 'left']

            return (
              <td
                // eslint-disable-next-line @eslint-react/no-array-index-key -- static skeleton column config
                key={colIndex}
                className={cn('align-middle', col.cellClassName ?? 'px-4 py-2.5')}
              >
                <Skeleton
                  rounded={col.rounded ?? 'md'}
                  className={cn(
                    height,
                    rawWidth ?? 'w-full',
                    alignClass,
                    col.skeletonClassName
                  )}
                />
              </td>
            )
          })}
        </tr>
      ))}
    </>
  )
}

export function TableProgressShimmer({
  active,
  className
}: TableProgressShimmerProps) {
  if (!active) return null

  return (
    <div
      aria-hidden="true"
      data-slot="table-progress-shimmer"
      data-testid="table-progress-shimmer"
      className={cn(
        'relative h-0.5 w-full shrink-0 overflow-hidden bg-accent/20',
        className
      )}
    >
      <div className="absolute inset-0 bg-accent motion-safe:animate-pulse" />
    </div>
  )
}
