import type { ComponentPropsWithoutRef, ReactNode } from 'react'

import { cn } from '#/utils/cn'

export function metaOptionLabel(
  options: { value: string, label: string }[],
  value: string
): string {
  const label = options.find((option) => option.value === value)?.label
  if (!label) return 'Unknown'
  const parts = label.split(/\s+[—-]\s+/)
  return parts.length > 1 ? parts.slice(1).join(' - ') : label
}

export function MetaDot({ className }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      data-slot="meta-dot"
      className={cn('size-1 shrink-0 rounded-full bg-text-muted/70', className)}
    />
  )
}

export function MetaDivider() {
  return (
    <span
      role="separator"
      aria-orientation="vertical"
      data-slot="meta-divider"
      className="mx-2.5 h-3.5 w-px shrink-0 self-center bg-(--input-border-color)"
    />
  )
}

export interface MetaItemProps {
  label: string
  value: ReactNode
  valueClassName?: string
  className?: string
}

export function MetaItem({ label, value, valueClassName, className }: MetaItemProps) {
  return (
    <span
      data-slot="meta-item"
      className={cn('inline-flex items-center gap-1.5 text-xs leading-4 whitespace-nowrap', className)}
    >
      <span className="text-text-muted">{label}</span>
      <MetaDot />
      <span className={cn('font-medium text-(--color-workbench-foreground)', valueClassName)}>
        {value}
      </span>
    </span>
  )
}

export type MetaListProps = ComponentPropsWithoutRef<'div'>

function MetaListRoot({ className, children, ...props }: MetaListProps) {
  return (
    <div
      data-slot="meta-list"
      className={cn('flex flex-wrap items-center gap-y-1', className)}
      {...props}
    >
      {children}
    </div>
  )
}

export const MetaList = Object.assign(MetaListRoot, {
  Root: MetaListRoot,
  Item: MetaItem,
  Divider: MetaDivider,
  Dot: MetaDot
})
