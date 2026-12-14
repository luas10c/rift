import type { ComponentPropsWithoutRef } from 'react'

import { cn } from '#/utils/cn'

export function filterChipClass(active: boolean): string {
  return cn(
    'inline-flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium transition-colors focus-visible:ring-2 focus-visible:ring-(--focus-ring-color) focus-visible:outline-none',
    active
      ? 'border-accent/50 bg-accent/10 text-accent'
      : 'border-(--input-border-color) bg-(--input-background) text-text-muted hover:border-(--input-focus-border-color) hover:text-(--color-workbench-foreground)'
  )
}

export type FilterChipProps = Omit<ComponentPropsWithoutRef<'button'>, 'type'> & {
  active?: boolean
  type?: 'button' | 'submit' | 'reset'
}

export function FilterChip({
  active = false,
  className,
  type = 'button',
  ...rest
}: FilterChipProps) {
  return (
    <button
      type={type}
      aria-pressed={active}
      data-slot="filter-chip"
      className={cn(filterChipClass(active), className)}
      {...rest}
    />
  )
}
