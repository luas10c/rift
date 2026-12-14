import type { ComponentProps, CSSProperties, ReactNode } from 'react'
import { tv, type VariantProps } from '#/utils/cn'

import { Separator } from '#/components/Separator'
import { cn } from '#/utils/cn'

export const inputRootVariants = tv({
  base: [
    'group inline-flex w-full max-w-full items-center overflow-hidden rounded-field border',
    'border-(--input-border-color) bg-(--input-background) text-(--input-foreground) shadow-none transition-colors outline-none',
    'focus-within:border-transparent focus-within:shadow-none focus-within:ring-2 focus-within:ring-primary focus-within:outline-none',
    'has-disabled:cursor-not-allowed has-disabled:opacity-60',
    'has-read-only:cursor-default',
    'has-aria-invalid:border-red-500 has-aria-invalid:focus-within:border-transparent has-aria-invalid:focus-within:ring-red-400'
  ],
  variants: {
    size: {
      sm: 'h-8',
      md: 'h-8',
      lg: 'h-10'
    }
  },
  defaultVariants: {
    size: 'md'
  }
})

export const inputElementVariants = tv({
  base: [
    'min-w-0 flex-1 appearance-none border-0 bg-transparent outline-none',
    'text-inherit placeholder:text-(--input-placeholder)',
    'disabled:cursor-not-allowed',
    'read-only:cursor-default',
    'focus:ring-0 focus:outline-none'
  ],
  variants: {
    size: {
      sm: 'px-2.5 text-xs',
      md: 'px-3 text-body',
      lg: 'px-3.5 text-sm'
    }
  },
  defaultVariants: {
    size: 'md'
  }
})

export type InputProps = Omit<ComponentProps<'input'>, 'size'>
  & VariantProps<typeof inputRootVariants> & {
    startSlot?: ReactNode
    endSlot?: ReactNode
    rootClassName?: string
    inputClassName?: string
  }

export function Input({
  className,
  rootClassName,
  inputClassName,
  startSlot,
  endSlot,
  size,
  ...rest
}: InputProps) {
  return (
    <div
      data-slot="input"
      className={inputRootVariants({ size, className: cn(rootClassName, className) })}
    >
      {startSlot && (
        <div className="flex shrink-0 items-center pl-3 text-(--input-placeholder)">
          {startSlot}
        </div>
      )}

      <input
        className={inputElementVariants({ size, className: inputClassName })}
        {...rest}
      />

      {endSlot && <div className="flex shrink-0 items-center">{endSlot}</div>}
    </div>
  )
}

export interface InputEndSlotGroupProps {
  children: ReactNode
  className?: string
  style?: CSSProperties
}

export function InputEndSlotGroup({
  children,
  className,
  style
}: InputEndSlotGroupProps) {
  return (
    <div
      data-slot="input-end-slot-group"
      className="flex h-full items-stretch px-1.5 text-(--input-placeholder)"
    >
      <Separator orientation="vertical" aria-hidden="true" className="mr-1.5 h-full" />
      <div className={cn('flex overflow-hidden rounded-md', className)} style={style}>
        {children}
      </div>
    </div>
  )
}
