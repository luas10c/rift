import { cn } from '#/utils/cn'

export interface SpinnerProps {
  className?: string
}

export function Spinner({ className = 'size-4 animate-spin' }: SpinnerProps) {
  return (
    <span
      data-slot="spinner"
      className={cn(
        'inline-block shrink-0 animate-spin rounded-full border-2 border-current/25 border-t-current',
        className
      )}
      aria-hidden="true"
    />
  )
}
