import { ReactComponent as SortAscSvg } from '#/assets/sort-asc.svg'
import { ReactComponent as SortBothSvg } from '#/assets/sort-both.svg'
import { ReactComponent as SortDescSvg } from '#/assets/sort-desc.svg'
import { cn } from '#/utils/cn'

export interface SortIconProps {
  className?: string
  direction?: 'asc' | 'desc' | null
}

export function SortIcon({ className, direction }: SortIconProps) {
  const mergedClassName = cn(
    'size-3.5',
    direction ? 'opacity-100' : 'opacity-50',
    className
  )

  if (direction === 'asc') {
    return <SortAscSvg className={mergedClassName} aria-hidden="true" />
  }
  if (direction === 'desc') {
    return <SortDescSvg className={mergedClassName} aria-hidden="true" />
  }
  return <SortBothSvg className={mergedClassName} aria-hidden="true" />
}
