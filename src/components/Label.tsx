import type { ComponentPropsWithoutRef, ReactNode } from 'react'

import { cn } from '#/utils/cn'

const ALIGN_CLASS = {
  left: 'text-left',
  center: 'text-center',
  right: 'text-right'
} as const

export type LabelProps = ComponentPropsWithoutRef<'label'> & {
  children?: ReactNode
  align?: keyof typeof ALIGN_CLASS
  disabled?: boolean
}

export function Label({
  children,
  htmlFor,
  align = 'left',
  disabled = false,
  className,
  ...rest
}: LabelProps) {
  return (
    <label
      htmlFor={htmlFor}
      data-slot="label"
      data-disabled={disabled || undefined}
      className={cn(
        'block text-sm leading-none font-medium tracking-normal transition-colors select-none',
        disabled ? 'cursor-not-allowed text-woodsmoke-600' : 'cursor-pointer text-woodsmoke-300',
        ALIGN_CLASS[align],
        className
      )}
      {...rest}
    >
      {children}
    </label>
  )
}
