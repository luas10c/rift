import type { ButtonHTMLAttributes } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '#/components/Button'
import { cn } from '#/utils/cn'

import { ReactComponent as IconMinimize } from '#/assets/minimize.svg'
import { ReactComponent as IconMaximize } from '#/assets/maximize.svg'
import { ReactComponent as IconRestore } from '#/assets/restore.svg'
import { ReactComponent as IconClose } from '#/assets/close.svg'

type WindowActionVariant = 'minimize' | 'maximize' | 'close'

export type WindowActionButtonProps
  = ButtonHTMLAttributes<HTMLButtonElement> & {
    variant: WindowActionVariant
    isMaximized?: boolean
  }

export function WindowActionButton({
  variant,
  isMaximized,
  className,
  ...props
}: WindowActionButtonProps) {
  const { t } = useTranslation()
  const label
    = variant === 'minimize'
      ? t('windowControls.minimize')
      : variant === 'maximize'
        ? isMaximized ? t('windowControls.restore') : t('windowControls.maximize')
        : t('windowControls.close')

  return (
    // label is derived from a closed variant union, never empty
    <Button
      variant="ghost"
      aria-label={label}
      className={cn(
        'h-full w-11 shrink-0 cursor-pointer rounded-none p-0',
        'text-(--ghost-foreground) hover:bg-(--button-ghost-hover-background) hover:text-(--color-workbench-foreground) active:bg-(--button-ghost-active-background)',
        'focus-visible:rounded-sm focus-visible:ring-2 focus-visible:ring-(--focus-ring-color) focus-visible:outline-none',
        variant === 'close'
        && 'hover:bg-red-600 hover:text-white active:bg-red-700',
        className
      )}
      {...props}
    >
      {variant === 'minimize' && <IconMinimize className="size-3.5" />}
      {variant === 'maximize' && (
        isMaximized ? <IconRestore className="size-3.5" /> : <IconMaximize className="size-3.5" />
      )}
      {variant === 'close' && <IconClose className="size-3.5" />}
    </Button>
  )
}
