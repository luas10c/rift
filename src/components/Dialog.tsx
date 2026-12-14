import {
  createContext,
  use,
  useEffect,
  useEffectEvent,
  useId,
  useState,
  type ComponentPropsWithoutRef,
  type MouseEvent as ReactMouseEvent,
  type ReactNode
} from 'react'
import { createPortal } from 'react-dom'
import {
  AnimatePresence,
  LazyMotion,
  domAnimation,
  m,
  useReducedMotion,
  type HTMLMotionProps
} from 'motion/react'

import { Slot, type SlotProps } from '#/components/Slot'
import { cn } from '#/utils/cn'

const SCROLLABLE_OVERFLOW_RE = /(auto|scroll|overlay)/
const FIRST_FIELD_SELECTOR = 'input:not([disabled]), textarea:not([disabled]), select:not([disabled])'
const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'textarea:not([disabled])',
  'input:not([disabled])',
  'select:not([disabled])',
  '[tabindex]:not([tabindex="-1"])'
].join(', ')

const TRANSITION_EASE: [number, number, number, number] = [0.16, 1, 0.3, 1]

export interface DialogContextValue {
  titleId: string
  descriptionId: string
  contentId: string
  open: boolean
  setOpen: (open: boolean) => void
}

const DialogContext = createContext<DialogContextValue | null>(null)

function useDialogContext(): DialogContextValue {
  const ctx = use(DialogContext)
  if (!ctx) {
    throw new Error('<Dialog.*> precisa estar dentro de <Dialog.Root>')
  }
  return ctx
}

export function useDialog(): DialogContextValue {
  return useDialogContext()
}

function getDialogContentElement(contentId: string): HTMLElement | null {
  if (typeof document === 'undefined') return null
  return document.getElementById(contentId)
}

function isScrollableElement(el: HTMLElement): boolean {
  if (el.scrollHeight <= el.clientHeight && el.scrollWidth <= el.clientWidth) {
    return false
  }
  const style = window.getComputedStyle(el)
  return SCROLLABLE_OVERFLOW_RE.test(style.overflowY)
    || SCROLLABLE_OVERFLOW_RE.test(style.overflowX)
}

function findDialogScroller(
  contentId: string,
  target: EventTarget | null,
  horizontal: boolean
): HTMLElement | null {
  const dialogContent = getDialogContentElement(contentId)
  if (!(target instanceof Element) || !dialogContent?.contains(target)) {
    return null
  }

  let current: Element | null = target
  while (current && dialogContent.contains(current)) {
    if (current instanceof HTMLElement) {
      const style = window.getComputedStyle(current)
      const overflow = horizontal ? style.overflowX : style.overflowY
      const hasOverflow
        = current.scrollWidth > current.clientWidth
          || current.scrollHeight > current.clientHeight
      const isScrollContainer
        = current.hasAttribute('data-overlayscrollbars-viewport')
          || SCROLLABLE_OVERFLOW_RE.test(overflow)
      if (hasOverflow && isScrollContainer) return current
    }
    current = current.parentElement
  }

  return null
}

function isAtScrollBoundary(el: HTMLElement, deltaX: number, deltaY: number): boolean {
  if (Math.abs(deltaX) > Math.abs(deltaY)) {
    if (deltaX > 0) return el.scrollLeft + el.clientWidth >= el.scrollWidth - 1
    if (deltaX < 0) return el.scrollLeft <= 0
    return true
  }
  if (deltaY > 0) return el.scrollTop + el.clientHeight >= el.scrollHeight - 1
  if (deltaY < 0) return el.scrollTop <= 0
  return true
}

function shouldAllowDialogScroll(
  contentId: string,
  target: EventTarget | null,
  deltaX: number,
  deltaY: number
): boolean {
  const scroller = findDialogScroller(contentId, target, Math.abs(deltaX) > Math.abs(deltaY))
  return scroller !== null && !isAtScrollBoundary(scroller, deltaX, deltaY)
}

export interface RootProps {
  children: ReactNode
  open?: boolean
  defaultOpen?: boolean
  onOpenChange?: (open: boolean) => void
}

export function Root({
  children,
  open,
  defaultOpen = false,
  onOpenChange
}: RootProps) {
  const titleId = useId()
  const descriptionId = useId()
  const contentId = useId()
  const [uncontrolledOpen, setUncontrolledOpen] = useState(defaultOpen)
  const resolvedOpen = open ?? uncontrolledOpen

  function setOpen(nextOpen: boolean) {
    if (open === undefined) {
      setUncontrolledOpen(nextOpen)
    }
    onOpenChange?.(nextOpen)
  }

  const handleEscapeClose = useEffectEvent(() => {
    setOpen(false)
  })

  useEffect(() => {
    if (!resolvedOpen || typeof document === 'undefined') return

    const controller = new AbortController()
    const { signal } = controller

    const previousBodyOverflow = document.body.style.overflow
    const previousRootOverflow = document.documentElement.style.overflow
    document.body.style.overflow = 'hidden'
    document.documentElement.style.overflow = 'hidden'

    const lockedScrollers: Array<{ el: HTMLElement, overflowX: string, overflowY: string }> = []
    const dialogContent = getDialogContentElement(contentId)

    for (const el of document.querySelectorAll<HTMLElement>('*')) {
      if (dialogContent?.contains(el)) continue
      if (!isScrollableElement(el)) continue

      lockedScrollers.push({
        el,
        overflowX: el.style.overflowX,
        overflowY: el.style.overflowY
      })
      el.style.overflowX = 'hidden'
      el.style.overflowY = 'hidden'
    }

    let lastTouchY: number | null = null

    document.addEventListener(
      'keydown',
      (event) => {
        if (event.key === 'Escape') {
          handleEscapeClose()
        }
      },
      { signal }
    )

    document.addEventListener(
      'wheel',
      (event) => {
        if (!shouldAllowDialogScroll(contentId, event.target, event.deltaX, event.deltaY)) {
          event.preventDefault()
        }
      },
      { capture: true, passive: false, signal }
    )

    document.addEventListener(
      'touchstart',
      (event) => {
        lastTouchY = event.touches[0]?.clientY ?? null
      },
      { capture: true, passive: true, signal }
    )

    document.addEventListener(
      'touchmove',
      (event) => {
        const touchY = event.touches[0]?.clientY
        if (touchY === undefined) return
        const deltaY = lastTouchY === null ? 0 : lastTouchY - touchY
        lastTouchY = touchY
        if (!shouldAllowDialogScroll(contentId, event.target, 0, deltaY)) {
          event.preventDefault()
        }
      },
      { capture: true, passive: false, signal }
    )

    return () => {
      controller.abort()
      for (const { el, overflowX, overflowY } of lockedScrollers) {
        el.style.overflowX = overflowX
        el.style.overflowY = overflowY
      }
      document.body.style.overflow = previousBodyOverflow
      document.documentElement.style.overflow = previousRootOverflow
    }
  }, [resolvedOpen, contentId])

  return (
    <DialogContext
      value={{
        titleId,
        descriptionId,
        contentId,
        open: resolvedOpen,
        setOpen
      }}
    >
      {children}
    </DialogContext>
  )
}

export type TriggerProps = ComponentPropsWithoutRef<'button'> & {
  asChild?: boolean
}

export function Trigger({ asChild = false, children, onClick, ...rest }: TriggerProps) {
  const { open, setOpen } = useDialogContext()

  function handleClick(event: ReactMouseEvent<HTMLButtonElement>) {
    onClick?.(event)
    if (!event.defaultPrevented) {
      setOpen(!open)
    }
  }

  if (asChild) {
    return (
      <Slot
        data-slot="dialog-trigger"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={handleClick as SlotProps['onClick']}
        {...(rest as SlotProps)}
      >
        {children}
      </Slot>
    )
  }

  return (
    <button
      type="button"
      data-slot="dialog-trigger"
      aria-haspopup="dialog"
      aria-expanded={open}
      onClick={handleClick}
      {...rest}
    >
      {children}
    </button>
  )
}

export type OverlayProps = Omit<HTMLMotionProps<'div'>, 'ref'>

export function Overlay({ className, onClick, ...rest }: OverlayProps) {
  const { open, setOpen, contentId } = useDialogContext()
  const prefersReducedMotion = useReducedMotion()

  function handleClick(event: ReactMouseEvent<HTMLDivElement>) {
    onClick?.(event)
    if (event.defaultPrevented) return

    const target = event.target as Node | null
    const dialogContent = getDialogContentElement(contentId)
    if (target && dialogContent?.contains(target)) return

    setOpen(false)
  }

  const overlay = (
    <LazyMotion features={domAnimation}>
      <AnimatePresence>
        {open && (
          <m.div
            data-slot="dialog-overlay"
            data-state="open"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{
              duration: prefersReducedMotion ? 0 : 0.15,
              ease: TRANSITION_EASE
            }}
            className={cn(
              'fixed inset-0 z-(--z-dialog) overscroll-contain bg-black/55 backdrop-blur-[1px]',
              className
            )}
            onClick={handleClick}
            {...rest}
          />
        )}
      </AnimatePresence>
    </LazyMotion>
  )

  if (typeof document === 'undefined') return null
  return createPortal(overlay, document.body)
}

export type ContentProps = Omit<HTMLMotionProps<'div'>, 'ref'> & {
  anchor?: 'center' | 'top'
}

export function Content({
  className,
  children,
  anchor = 'center',
  ...rest
}: ContentProps) {
  const { titleId, descriptionId, contentId, open } = useDialogContext()
  const prefersReducedMotion = useReducedMotion()

  useEffect(() => {
    if (!open || typeof document === 'undefined') return

    const controller = new AbortController()
    const node = getDialogContentElement(contentId)
    const previouslyFocused = document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null

    const firstField = node?.querySelector<HTMLElement>(FIRST_FIELD_SELECTOR)
    ;(firstField ?? node)?.focus({ preventScroll: true })

    document.addEventListener(
      'keydown',
      (event) => {
        if (event.key !== 'Tab') return
        const activeNode = getDialogContentElement(contentId)
        if (!activeNode) return

        const focusables = Array.from(
          activeNode.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)
        ).filter((el) => el.offsetParent !== null || el === document.activeElement)

        if (focusables.length === 0) {
          event.preventDefault()
          activeNode.focus({ preventScroll: true })
          return
        }

        const firstElement = focusables[0]
        const lastElement = focusables.at(-1)!

        if (event.shiftKey) {
          if (document.activeElement === firstElement || document.activeElement === activeNode) {
            event.preventDefault()
            lastElement.focus()
          }
        } else if (document.activeElement === lastElement) {
          event.preventDefault()
          firstElement.focus()
        }
      },
      { signal: controller.signal }
    )

    return () => {
      controller.abort()
      if (previouslyFocused && document.contains(previouslyFocused)) {
        previouslyFocused.focus({ preventScroll: true })
      }
    }
  }, [open, contentId])

  const content = (
    <LazyMotion features={domAnimation}>
      <AnimatePresence>
        {open && (
          <div
            className={cn(
              'pointer-events-none fixed inset-0 z-(--z-dialog) flex overscroll-contain px-4',
              anchor === 'top'
                ? 'items-start justify-center pt-[12vh]'
                : 'items-center justify-center p-4'
            )}
          >
            <m.div
              id={contentId}
              data-slot="dialog-content"
              role="dialog"
              aria-modal="true"
              aria-labelledby={titleId}
              aria-describedby={descriptionId}
              tabIndex={-1}
              data-state="open"
              initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 8, scale: 0.96 }}
              animate={prefersReducedMotion ? { opacity: 1 } : { opacity: 1, y: 0, scale: 1 }}
              exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 8, scale: 0.96 }}
              transition={{
                duration: prefersReducedMotion ? 0 : 0.15,
                ease: TRANSITION_EASE
              }}
              className={cn(
                'pointer-events-auto relative z-10 w-full rounded-xl border border-(--input-border-color)',
                'bg-(--workbench-background) text-(--workbench-foreground) shadow-2xl outline-none',
                className
              )}
              {...rest}
            >
              {children}
            </m.div>
          </div>
        )}
      </AnimatePresence>
    </LazyMotion>
  )

  if (typeof document === 'undefined') return null
  return createPortal(content, document.body)
}

export type TitleProps = ComponentPropsWithoutRef<'h2'>

export function Title({ className, ...rest }: TitleProps) {
  const { titleId } = useDialogContext()

  return (
    <h2
      id={titleId}
      data-slot="dialog-title"
      className={cn('text-lg font-medium', className)}
      {...rest}
    />
  )
}

export type DescriptionProps = ComponentPropsWithoutRef<'p'>

export function Description({ className, ...rest }: DescriptionProps) {
  const { descriptionId } = useDialogContext()

  return (
    <p
      id={descriptionId}
      data-slot="dialog-description"
      className={cn('text-sm text-(--input-placeholder)', className)}
      {...rest}
    />
  )
}

export type CloseProps = ComponentPropsWithoutRef<'button'> & {
  asChild?: boolean
}

export function Close({ asChild = false, children, onClick, ...rest }: CloseProps) {
  const { setOpen } = useDialogContext()

  function handleClick(event: ReactMouseEvent<HTMLButtonElement>) {
    onClick?.(event)
    if (!event.defaultPrevented) {
      setOpen(false)
    }
  }

  if (asChild) {
    return (
      <Slot
        data-slot="dialog-close"
        onClick={handleClick as SlotProps['onClick']}
        {...(rest as SlotProps)}
      >
        {children}
      </Slot>
    )
  }

  return (
    <button
      type="button"
      data-slot="dialog-close"
      onClick={handleClick}
      {...rest}
    >
      {children}
    </button>
  )
}

export const Dialog = {
  Root,
  Trigger,
  Overlay,
  Content,
  Title,
  Description,
  Close
}
