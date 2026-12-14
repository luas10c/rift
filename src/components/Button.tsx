import type { ComponentProps } from 'react'

import { Slot, type SlotProps } from '#/components/Slot'
import { tv, type VariantProps } from '#/utils/cn'

export const buttonVariants = tv({
  base: [
    'inline-flex items-center justify-center gap-2',
    'rounded-md font-medium transition-[color,background-color,border-color,transform]',
    'focus-visible:ring-2 focus-visible:ring-(--focus-ring-color) focus-visible:outline-none',
    'active:scale-95',
    'disabled:pointer-events-none disabled:opacity-60'
  ],
  variants: {
    variant: {
      primary: [
        'border border-(--button-primary-border-color)',
        'bg-(--button-primary-background) text-(--button-primary-foreground)',
        'hover:bg-(--button-primary-hover-background)',
        'active:bg-(--button-primary-active-background)'
      ],
      secondary: [
        'border border-(--button-secondary-border-color)',
        'bg-(--button-secondary-background) text-(--button-secondary-foreground)',
        'hover:bg-(--button-secondary-hover-background)',
        'active:bg-(--button-secondary-active-background)',
        'focus-visible:border-(--input-focus-border-color)'
      ],
      outline: [
        'border border-(--outline-border-color) bg-transparent text-(--outline-foreground)',
        'hover:border-(--outline-hover-border-color) hover:bg-(--outline-hover-background) hover:text-(--color-workbench-foreground)',
        'active:bg-(--outline-active-background)',
        'focus-visible:border-(--input-focus-border-color)'
      ],
      ghost: [
        'bg-transparent text-(--ghost-foreground)',
        'hover:bg-(--button-ghost-hover-background) hover:text-(--color-workbench-foreground)',
        'active:bg-(--button-ghost-active-background)'
      ]
    },
    size: {
      sm: 'h-8 px-2.5 text-xs',
      md: 'h-8 px-3.5 text-body',
      lg: 'h-10 px-4 text-sm'
    }
  },
  defaultVariants: {
    variant: 'ghost',
    size: 'md'
  }
})

export type ButtonProps = ComponentProps<'button'>
  & VariantProps<typeof buttonVariants> & {
    asChild?: boolean
  }

export function Button({
  children,
  asChild = false,
  className,
  variant,
  size,
  ...rest
}: ButtonProps) {
  const classes = buttonVariants({ variant, size, className })

  if (asChild) {
    return (
      <Slot
        data-slot="button"
        className={classes}
        {...(rest as SlotProps)}
      >
        {children}
      </Slot>
    )
  }

  return (
    <button
      data-slot="button"
      type="button"
      className={classes}
      {...rest}
    >
      {children}
    </button>
  )
}
