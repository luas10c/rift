import {
  createContext,
  use,
  useEffect,
  useEffectEvent,
  useId,
  useState,
  type ComponentPropsWithoutRef,
  type MouseEvent,
  type ReactNode
} from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'
import {
  AnimatePresence,
  LazyMotion,
  domAnimation,
  m,
  type HTMLMotionProps
} from 'motion/react'

import { ReactComponent as AlertOctagonSvg } from '#/assets/warning-circle.svg'
import { ReactComponent as InfoCircleSvg } from '#/assets/info.svg'
import { ReactComponent as CheckCircleIcon } from '#/assets/seal-check.svg'
import { ReactComponent as CloseIcon } from '#/assets/x.svg'
import { ReactComponent as WarningIcon } from '#/assets/warning.svg'
import { Slot, type SlotProps } from '#/components/Slot'
import { cn } from '#/utils/cn'

export type AlertDialogStatus =
  | 'default'
  | 'danger'
  | 'warning'
  | 'success'
  | 'info'
  | 'accent'

export type AlertDialogSize = 'sm' | 'md' | 'lg' | 'xl' | '2xl'
export type AlertDialogPlacement = 'center' | 'top' | 'bottom'

export type AlertDialogActionVariant =
  | 'default'
  | 'primary'
  | 'danger'
  | 'warning'
  | 'success'
  | 'secondary'
  | 'outline'
  | 'ghost'

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'textarea:not([disabled])',
  'input:not([disabled])',
  'select:not([disabled])',
  '[tabindex]:not([tabindex="-1"])'
].join(', ')

const TRANSITION_EASE: [number, number, number, number] = [0.16, 1, 0.3, 1]

export interface AlertDialogContextValue {
  open: boolean
  setOpen: (open: boolean) => void
  status: AlertDialogStatus
  setStatus: (status: AlertDialogStatus) => void
  titleId: string
  descriptionId: string
  contentId: string
  triggerId: string
  cancelId: string
  closeOnOverlayClick: boolean
  closeOnEscape: boolean
  hasExplicitOverlay: boolean
  setHasExplicitOverlay: (value: boolean) => void
}

const AlertDialogContext = createContext<AlertDialogContextValue | null>(null)

export function useAlertDialog(): AlertDialogContextValue {
  const ctx = use(AlertDialogContext)
  if (!ctx) {
    throw new Error(
      '<AlertDialog.*> componentes devem ser utilizados dentro de <AlertDialog.Root>'
    )
  }
  return ctx
}

export interface AlertDialogRootProps {
  children: ReactNode
  open?: boolean
  defaultOpen?: boolean
  onOpenChange?: (open: boolean) => void
  status?: AlertDialogStatus
  closeOnOverlayClick?: boolean
  closeOnEscape?: boolean
}

function getAlertDialogElementByAttr(attr: string, value: string): HTMLElement | null {
  if (typeof document === 'undefined') return null
  const escaped = value.replaceAll('\\', '\\\\').replaceAll('"', '\\"')
  return document.querySelector<HTMLElement>(`[${attr}="${escaped}"]`)
}

export function AlertDialogRoot({
  children,
  open: controlledOpen,
  defaultOpen = false,
  onOpenChange,
  status: initialStatus = 'default',
  closeOnOverlayClick = false,
  closeOnEscape = false
}: AlertDialogRootProps) {
  const [uncontrolledOpen, setUncontrolledOpen] = useState(defaultOpen)
  const [status, setStatus] = useState<AlertDialogStatus>(initialStatus)
  const [hasExplicitOverlay, setHasExplicitOverlay] = useState(false)

  const isControlled = controlledOpen !== undefined
  const open = isControlled ? controlledOpen : uncontrolledOpen

  const titleId = useId()
  const descriptionId = useId()
  const contentId = useId()
  const triggerId = useId()
  const cancelId = useId()

  function setOpen(nextOpen: boolean) {
    if (!isControlled) {
      setUncontrolledOpen(nextOpen)
    }
    onOpenChange?.(nextOpen)
  }

  return (
    <AlertDialogContext
      value={{
        open,
        setOpen,
        status: initialStatus ?? status,
        setStatus,
        titleId,
        descriptionId,
        contentId,
        triggerId,
        cancelId,
        closeOnOverlayClick,
        closeOnEscape,
        hasExplicitOverlay,
        setHasExplicitOverlay
      }}
    >
      {children}
    </AlertDialogContext>
  )
}

export type AlertDialogTriggerProps = ComponentPropsWithoutRef<'button'> & {
  asChild?: boolean
}

export function AlertDialogTrigger({
  asChild = false,
  children,
  onClick,
  ...props
}: AlertDialogTriggerProps) {
  const { open, setOpen, triggerId } = useAlertDialog()

  function handleClick(event: MouseEvent<HTMLButtonElement>) {
    onClick?.(event)
    if (!event.defaultPrevented) {
      setOpen(!open)
    }
  }

  if (asChild) {
    return (
      <Slot
        data-alert-dialog-trigger-id={triggerId}
        data-slot="alert-dialog-trigger"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={handleClick as SlotProps['onClick']}
        {...(props as SlotProps)}
      >
        {children}
      </Slot>
    )
  }

  return (
    <button
      type="button"
      data-alert-dialog-trigger-id={triggerId}
      data-slot="alert-dialog-trigger"
      aria-haspopup="dialog"
      aria-expanded={open}
      onClick={handleClick}
      {...props}
    >
      {children}
    </button>
  )
}

export type AlertDialogOverlayProps = Omit<HTMLMotionProps<'div'>, 'ref'> & {
  'data-testid'?: string
}

export function AlertDialogOverlay({
  className,
  onClick,
  'data-testid': testId = 'alert-dialog-overlay',
  ...props
}: AlertDialogOverlayProps) {
  const { open, setOpen, closeOnOverlayClick, setHasExplicitOverlay } = useAlertDialog()

  useEffect(() => {
    setHasExplicitOverlay(true)
    return () => setHasExplicitOverlay(false)
  }, [setHasExplicitOverlay])

  if (!open) return null

  function handleClick(event: MouseEvent<HTMLDivElement>) {
    onClick?.(event)
    if (event.defaultPrevented) return
    if (closeOnOverlayClick) {
      setOpen(false)
    }
  }

  return (
    <m.div
      data-slot="alert-dialog-overlay"
      data-testid={testId}
      aria-hidden="true"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.15, ease: TRANSITION_EASE }}
      className={cn('fixed inset-0 z-50 bg-black/60 backdrop-blur-xs', className)}
      onClick={handleClick}
      {...props}
    />
  )
}

export type AlertDialogContentProps = Omit<HTMLMotionProps<'div'>, 'ref'> & {
  size?: AlertDialogSize
  placement?: AlertDialogPlacement
  status?: AlertDialogStatus
}

const SIZE_CLASSES: Record<AlertDialogSize, string> = {
  'sm': 'max-w-md sm:max-w-lg',
  'md': 'max-w-md sm:max-w-lg',
  'lg': 'max-w-lg sm:max-w-xl',
  'xl': 'max-w-xl',
  '2xl': 'max-w-2xl'
}

const PLACEMENT_WRAPPER_CLASSES: Record<AlertDialogPlacement, string> = {
  center: 'items-center justify-center p-4',
  top: 'items-start justify-center p-4 pt-24',
  bottom: 'items-end justify-center p-4 pb-24'
}

export function AlertDialogContent({
  className,
  children,
  size = 'md',
  placement = 'center',
  status: contentStatus,
  onClick,
  ...props
}: AlertDialogContentProps) {
  const {
    open,
    setOpen,
    titleId,
    descriptionId,
    contentId,
    triggerId,
    cancelId,
    closeOnOverlayClick,
    closeOnEscape,
    hasExplicitOverlay
  } = useAlertDialog()

  const handleEscape = useEffectEvent(() => {
    if (closeOnEscape) {
      setOpen(false)
    }
  })

  useEffect(() => {
    if (!open || typeof document === 'undefined') return

    const controller = new AbortController()
    const previousActive = document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null
    const triggerEl = getAlertDialogElementByAttr('data-alert-dialog-trigger-id', triggerId)
    const originalOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    const timer = setTimeout(() => {
      const cancelEl = getAlertDialogElementByAttr('data-alert-dialog-cancel-id', cancelId)
      const contentEl = document.getElementById(contentId)
      if (cancelEl && document.contains(cancelEl)) {
        cancelEl.focus()
      } else if (contentEl) {
        const focusables = contentEl.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)
        if (focusables.length > 0) {
          focusables[0]?.focus()
        } else {
          contentEl.focus()
        }
      }
    }, 16)

    document.addEventListener(
      'keydown',
      (event) => {
        if (event.key === 'Escape') {
          if (closeOnEscape) {
            event.preventDefault()
            handleEscape()
          }
          return
        }

        if (event.key === 'Tab') {
          const dialog = document.getElementById(contentId)
          if (!dialog) return

          const focusables = Array.from(
            dialog.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)
          ).filter((el) => el.offsetParent !== null || el === document.activeElement)

          if (focusables.length === 0) {
            event.preventDefault()
            dialog.focus()
            return
          }

          const firstElement = focusables[0]
          const lastElement = focusables.at(-1)!

          if (event.shiftKey) {
            if (document.activeElement === firstElement || document.activeElement === dialog) {
              event.preventDefault()
              lastElement.focus()
            }
          } else if (document.activeElement === lastElement) {
            event.preventDefault()
            firstElement.focus()
          }
        }
      },
      { signal: controller.signal }
    )

    return () => {
      clearTimeout(timer)
      controller.abort()
      document.body.style.overflow = originalOverflow
      if (triggerEl && document.contains(triggerEl)) {
        triggerEl.focus()
      } else if (previousActive && document.contains(previousActive)) {
        previousActive.focus()
      }
    }
  }, [open, closeOnEscape, contentId, triggerId, cancelId])

  if (typeof document === 'undefined') return null

  return createPortal(
    <LazyMotion features={domAnimation}>
      <AnimatePresence>
        {open && (
          <m.div
            key="alert-dialog-portal"
            data-slot="alert-dialog-portal"
            className="fixed inset-0 z-50"
            data-status={contentStatus}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.12, ease: TRANSITION_EASE }}
          >
            {!hasExplicitOverlay && (
              <div
                data-slot="alert-dialog-overlay"
                data-testid="alert-dialog-overlay"
                aria-hidden="true"
                className="fixed inset-0 bg-black/60 backdrop-blur-xs"
                onClick={() => {
                  if (closeOnOverlayClick) setOpen(false)
                }}
              />
            )}

            <div
              data-slot="alert-dialog-positioner"
              data-testid="alert-dialog-positioner"
              className={cn(
                'fixed inset-0 z-10 flex w-screen overflow-y-auto',
                PLACEMENT_WRAPPER_CLASSES[placement]
              )}
              onClick={(event) => {
                if (event.target === event.currentTarget && closeOnOverlayClick) {
                  setOpen(false)
                }
              }}
            >
              <m.div
                id={contentId}
                data-slot="alert-dialog-content"
                role="alertdialog"
                aria-modal="true"
                aria-labelledby={titleId}
                aria-describedby={descriptionId}
                tabIndex={-1}
                initial={{ opacity: 0, scale: 0.95, y: 8 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95, y: 8 }}
                transition={{ duration: 0.12, ease: TRANSITION_EASE }}
                onClick={(event) => {
                  onClick?.(event)
                  event.stopPropagation()
                }}
                className={cn(
                  'relative w-full rounded-xl border border-(--input-border-color)',
                  'bg-(--workbench-background) p-6 text-(--workbench-foreground) shadow-(--shadow-modal) outline-none',
                  placement === 'center' && 'my-auto',
                  SIZE_CLASSES[size],
                  className
                )}
                {...props}
              >
                {children}
              </m.div>
            </div>
          </m.div>
        )}
      </AnimatePresence>
    </LazyMotion>,
    document.body
  )
}

export type AlertDialogIconProps = ComponentPropsWithoutRef<'div'> & {
  'data-testid'?: string
  'status'?: AlertDialogStatus
}

const ICON_STATUS_STYLES: Record<
  AlertDialogStatus,
  { container: string, iconClass: string }
> = {
  danger: {
    container: 'bg-red-500/15 border-red-500/30 text-red-500 dark:text-red-400',
    iconClass: 'stroke-red-500 dark:stroke-red-400'
  },
  warning: {
    container: 'bg-amber-500/15 border-amber-500/30 text-amber-500 dark:text-amber-400',
    iconClass: 'stroke-amber-500 dark:stroke-amber-400'
  },
  success: {
    container: 'bg-emerald-500/15 border-emerald-500/30 text-emerald-500 dark:text-emerald-400',
    iconClass: 'stroke-emerald-500 dark:stroke-emerald-400'
  },
  info: {
    container: 'bg-sky-500/15 border-sky-500/30 text-sky-500 dark:text-sky-400',
    iconClass: 'stroke-sky-500 dark:stroke-sky-400'
  },
  accent: {
    container: 'bg-sky-500/15 border-sky-500/30 text-sky-500 dark:text-sky-400',
    iconClass: 'stroke-sky-500 dark:stroke-sky-400'
  },
  default: {
    container: 'bg-(--input-background) border-(--input-border-color) text-(--workbench-foreground)',
    iconClass: 'stroke-current'
  }
}

function renderStatusIcon(status: AlertDialogStatus, iconClass: string) {
  switch (status) {
    case 'danger':
      return <AlertOctagonSvg className={cn('size-5', iconClass)} />
    case 'warning':
      return <WarningIcon className={cn('size-5', iconClass)} />
    case 'success':
      return <CheckCircleIcon className={cn('size-5', iconClass)} />
    default:
      return <InfoCircleSvg className={cn('size-5', iconClass)} />
  }
}

export function AlertDialogIcon({
  status: propStatus,
  children,
  className,
  'data-testid': testId = 'alert-dialog-icon',
  ...props
}: AlertDialogIconProps) {
  const ctx = useAlertDialog()
  const resolvedStatus = propStatus ?? ctx.status ?? 'default'
  const style = ICON_STATUS_STYLES[resolvedStatus]

  return (
    <div
      data-slot="alert-dialog-icon"
      data-testid={testId}
      data-status={resolvedStatus}
      aria-hidden="true"
      className={cn(
        'flex size-10 shrink-0 items-center justify-center rounded-full border',
        style.container,
        className
      )}
      {...props}
    >
      {children ?? renderStatusIcon(resolvedStatus, style.iconClass)}
    </div>
  )
}

export type AlertDialogHeaderProps = ComponentPropsWithoutRef<'div'>

export function AlertDialogHeader({ className, ...props }: AlertDialogHeaderProps) {
  return (
    <div
      data-slot="alert-dialog-header"
      className={cn('flex items-start gap-4 pr-8', className)}
      {...props}
    />
  )
}

export type AlertDialogTitleProps = ComponentPropsWithoutRef<'h2'>

export function AlertDialogTitle({ className, children, ...props }: AlertDialogTitleProps) {
  const { titleId } = useAlertDialog()

  return (
    <h2
      id={titleId}
      data-slot="alert-dialog-title"
      className={cn(
        'text-base font-semibold tracking-tight text-balance text-(--workbench-foreground)',
        className
      )}
      {...props}
    >
      {children}
    </h2>
  )
}

export type AlertDialogDescriptionProps = ComponentPropsWithoutRef<'p'>

export function AlertDialogDescription({
  className,
  children,
  ...props
}: AlertDialogDescriptionProps) {
  const { descriptionId } = useAlertDialog()

  return (
    <p
      id={descriptionId}
      data-slot="alert-dialog-description"
      className={cn(
        'mt-1.5 text-sm leading-relaxed text-pretty text-text-muted',
        className
      )}
      {...props}
    >
      {children}
    </p>
  )
}

export type AlertDialogFooterProps = ComponentPropsWithoutRef<'div'>

export function AlertDialogFooter({ className, ...props }: AlertDialogFooterProps) {
  return (
    <div
      data-slot="alert-dialog-footer"
      className={cn(
        'mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end',
        className
      )}
      {...props}
    />
  )
}

export type AlertDialogCancelProps = ComponentPropsWithoutRef<'button'> & {
  asChild?: boolean
}

export function AlertDialogCancel({
  asChild = false,
  children,
  className,
  onClick,
  ...props
}: AlertDialogCancelProps) {
  const { setOpen, cancelId } = useAlertDialog()

  function handleClick(event: MouseEvent<HTMLButtonElement>) {
    onClick?.(event)
    if (!event.defaultPrevented) {
      setOpen(false)
    }
  }

  const baseClassName = cn(
    'inline-flex h-10 w-full shrink-0 cursor-pointer items-center justify-center rounded-md border border-(--input-border-color) sm:w-auto sm:min-w-28',
    'bg-(--input-background) px-4 text-sm font-medium whitespace-nowrap text-(--workbench-foreground)',
    'transition-colors hover:bg-(--select-item-active-background)',
    'focus-visible:border-(--input-focus-border-color) focus-visible:outline-none',
    'disabled:pointer-events-none disabled:opacity-50',
    className
  )

  if (asChild) {
    return (
      <Slot
        data-alert-dialog-cancel-id={cancelId}
        data-slot="alert-dialog-cancel"
        onClick={handleClick as SlotProps['onClick']}
        className={baseClassName}
        {...(props as SlotProps)}
      >
        {children}
      </Slot>
    )
  }

  return (
    <button
      type="button"
      data-alert-dialog-cancel-id={cancelId}
      data-slot="alert-dialog-cancel"
      onClick={handleClick}
      className={baseClassName}
      {...props}
    >
      {children}
    </button>
  )
}

export type AlertDialogActionProps = ComponentPropsWithoutRef<'button'> & {
  asChild?: boolean
  variant?: AlertDialogActionVariant
}

const ACTION_VARIANT_STYLES: Record<AlertDialogActionVariant, string> = {
  default:
    'border border-(--button-primary-border-color) bg-(--button-primary-background) text-(--button-primary-foreground) hover:bg-(--button-primary-hover-background) focus-visible:ring-2 focus-visible:ring-(--focus-ring-color)',
  primary:
    'border border-(--button-primary-border-color) bg-(--button-primary-background) text-(--button-primary-foreground) hover:bg-(--button-primary-hover-background) focus-visible:ring-2 focus-visible:ring-(--focus-ring-color)',
  danger:
    'border border-red-600 bg-red-600 text-white hover:bg-red-700 active:bg-red-800 focus-visible:ring-2 focus-visible:ring-red-400',
  warning:
    'border border-amber-600 bg-amber-600 text-white hover:bg-amber-700 active:bg-amber-800 focus-visible:ring-2 focus-visible:ring-amber-400',
  success:
    'border border-emerald-600 bg-emerald-600 text-white hover:bg-emerald-700 active:bg-emerald-800 focus-visible:ring-2 focus-visible:ring-emerald-400',
  secondary:
    'border border-(--button-secondary-border-color) bg-(--button-secondary-background) text-(--button-secondary-foreground) hover:bg-(--button-secondary-hover-background) focus-visible:border-(--input-focus-border-color)',
  outline:
    'border border-(--outline-border-color) bg-transparent text-(--outline-foreground) hover:border-(--outline-hover-border-color) hover:bg-(--outline-hover-background) focus-visible:border-(--input-focus-border-color)',
  ghost:
    'border border-transparent bg-transparent text-(--ghost-foreground) hover:bg-(--ghost-hover-background) focus-visible:ring-2 focus-visible:ring-(--focus-ring-color)'
}

export function AlertDialogAction({
  asChild = false,
  variant,
  children,
  className,
  onClick,
  ...props
}: AlertDialogActionProps) {
  const { setOpen, status } = useAlertDialog()

  const resolvedVariant: AlertDialogActionVariant
    = variant
      ?? (status === 'danger'
        ? 'danger'
        : status === 'warning'
          ? 'warning'
          : status === 'success'
            ? 'success'
            : 'primary')

  function handleClick(event: MouseEvent<HTMLButtonElement>) {
    onClick?.(event)
    if (!event.defaultPrevented) {
      setOpen(false)
    }
  }

  const baseClassName = cn(
    'inline-flex h-10 w-full shrink-0 cursor-pointer items-center justify-center rounded-md px-4 text-sm font-medium whitespace-nowrap transition-colors sm:w-auto sm:min-w-28',
    'focus-visible:outline-none disabled:pointer-events-none disabled:opacity-50',
    ACTION_VARIANT_STYLES[resolvedVariant],
    className
  )

  if (asChild) {
    return (
      <Slot
        data-slot="alert-dialog-action"
        data-variant={resolvedVariant}
        onClick={handleClick as SlotProps['onClick']}
        className={baseClassName}
        {...(props as SlotProps)}
      >
        {children}
      </Slot>
    )
  }

  return (
    <button
      type="button"
      data-slot="alert-dialog-action"
      data-variant={resolvedVariant}
      onClick={handleClick}
      className={baseClassName}
      {...props}
    >
      {children}
    </button>
  )
}

export type AlertDialogCloseProps = ComponentPropsWithoutRef<'button'> & {
  asChild?: boolean
}

export function AlertDialogClose({
  asChild = false,
  children,
  className,
  onClick,
  ...props
}: AlertDialogCloseProps) {
  const { t } = useTranslation()
  const { setOpen } = useAlertDialog()

  function handleClick(event: MouseEvent<HTMLButtonElement>) {
    onClick?.(event)
    if (!event.defaultPrevented) {
      setOpen(false)
    }
  }

  const baseClassName = cn(
    'absolute top-3 right-3 inline-flex size-9 cursor-pointer items-center justify-center rounded-md',
    'text-text-muted transition-colors hover:bg-(--select-item-active-background) hover:text-(--workbench-foreground)',
    'focus-visible:ring-2 focus-visible:ring-(--focus-ring-color) focus-visible:outline-none',
    className
  )

  if (asChild) {
    return (
      <Slot
        data-slot="alert-dialog-close"
        onClick={handleClick as SlotProps['onClick']}
        className={baseClassName}
        aria-label={t('common.close')}
        {...(props as SlotProps)}
      >
        {children}
      </Slot>
    )
  }

  return (
    <button
      type="button"
      data-slot="alert-dialog-close"
      onClick={handleClick}
      className={baseClassName}
      aria-label="Fechar"
      {...props}
    >
      {children ?? <CloseIcon className="size-4" />}
    </button>
  )
}

export const AlertDialog = {
  Root: AlertDialogRoot,
  Trigger: AlertDialogTrigger,
  Overlay: AlertDialogOverlay,
  Backdrop: AlertDialogOverlay,
  Content: AlertDialogContent,
  Dialog: AlertDialogContent,
  Container: AlertDialogContent,
  Header: AlertDialogHeader,
  Icon: AlertDialogIcon,
  Title: AlertDialogTitle,
  Heading: AlertDialogTitle,
  Description: AlertDialogDescription,
  Body: AlertDialogDescription,
  Footer: AlertDialogFooter,
  Action: AlertDialogAction,
  Cancel: AlertDialogCancel,
  Close: AlertDialogClose,
  CloseTrigger: AlertDialogClose
}
