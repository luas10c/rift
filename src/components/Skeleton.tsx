import type { ComponentPropsWithoutRef } from 'react'
import { tv, type VariantProps } from '#/utils/cn'

import { cn } from '#/utils/cn'

export const skeletonVariants = tv({
  base: 'bg-(--color-workbench-foreground)/8 motion-safe:animate-pulse',
  variants: {
    rounded: {
      none: 'rounded-none',
      sm: 'rounded-sm',
      md: 'rounded-md',
      lg: 'rounded-lg',
      full: 'rounded-full'
    }
  },
  defaultVariants: {
    rounded: 'md'
  }
})

export type SkeletonProps = ComponentPropsWithoutRef<'div'>
  & VariantProps<typeof skeletonVariants>

export function Skeleton({ className, rounded, ...props }: SkeletonProps) {
  return (
    <div
      aria-hidden="true"
      data-slot="skeleton"
      className={cn(skeletonVariants({ rounded }), className)}
      {...props}
    />
  )
}
