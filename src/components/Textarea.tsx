import type { ComponentProps, ReactNode } from 'react'

import { cn } from '#/utils/cn'

export type TextareaProps = ComponentProps<'textarea'> & {
  rootClassName?: string
  textareaClassName?: string
  /** Optional compact action slot rendered inside the bottom-right of the textarea container. */
  endSlot?: ReactNode
}

export function Textarea({
  className,
  rootClassName,
  textareaClassName,
  endSlot,
  ...rest
}: TextareaProps) {
  return (
    <div
      className={cn(
        'group relative flex w-full flex-col overflow-hidden rounded-field border',
        'border-(--input-border-color) bg-(--input-background) text-(--input-foreground) transition-colors outline-none',
        'focus-within:border-transparent focus-within:ring-2 focus-within:ring-primary focus-within:outline-none',
        'has-disabled:cursor-not-allowed has-disabled:opacity-60',
        rootClassName,
        className
      )}
    >
      <textarea
        className={cn(
          'w-full resize-none appearance-none border-0 bg-transparent px-3 py-2.5 text-body leading-relaxed outline-none',
          'text-inherit placeholder:text-(--input-placeholder)',
          'focus:ring-0 focus:outline-none disabled:cursor-not-allowed',
          endSlot && 'pr-12',
          textareaClassName
        )}
        {...rest}
      />
      {endSlot && (
        <div className="absolute right-2 bottom-2 flex items-center gap-1">
          {endSlot}
        </div>
      )}
    </div>
  )
}
