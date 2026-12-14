import {
  isValidElement,
  useEffect,
  useEffectEvent,
  useId,
  useLayoutEffect,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type Dispatch,
  type MouseEvent,
  type PointerEvent,
  type ReactElement,
  type ReactNode,
  type SetStateAction
} from 'react'

import { ReactComponent as CloseSvg } from '#/assets/x.svg'
import { ReactComponent as ToastSuccessSvg } from '#/assets/check-circle.svg'
import { ReactComponent as ToastWarningSvg } from '#/assets/warning.svg'
import { ReactComponent as ToastInfoSvg } from '#/assets/info.svg'
import { ReactComponent as ToastErrorSvg } from '#/assets/warning-circle.svg'
import { cn } from '#/utils/cn'

export type ToastTypes =
  | 'normal'
  | 'action'
  | 'success'
  | 'info'
  | 'warning'
  | 'error'
  | 'loading'
  | 'default'

export type Position =
  | 'top-left'
  | 'top-right'
  | 'bottom-left'
  | 'bottom-right'
  | 'top-center'
  | 'bottom-center'

export type SwipeDirection = 'top' | 'right' | 'bottom' | 'left'

export interface Action {
  label: ReactNode
  onClick: (event: MouseEvent<HTMLButtonElement>) => void
  actionButtonStyle?: CSSProperties
}

export interface ToastIcons {
  success?: ReactNode
  info?: ReactNode
  warning?: ReactNode
  error?: ReactNode
  loading?: ReactNode
  close?: ReactNode
  [key: string]: ReactNode | undefined
}

export interface ToastClassnames {
  toast?: string
  title?: string
  description?: string
  loader?: string
  closeButton?: string
  cancelButton?: string
  actionButton?: string
  success?: string
  error?: string
  info?: string
  warning?: string
  loading?: string
  default?: string
  content?: string
  icon?: string
}

export type PromiseT<Data = unknown> = Promise<Data> | (() => Promise<Data>)

export interface PromiseIExtendedResult extends ExternalToast {
  message: ReactNode
}

export type PromiseTExtendedResult<Data = unknown> =
  | PromiseIExtendedResult
  | ((data: Data) => PromiseIExtendedResult | Promise<PromiseIExtendedResult>)

export type PromiseTResult<Data = unknown> =
  | string
  | ReactNode
  | ((data: Data) => ReactNode | string | Promise<ReactNode | string>)

export type PromiseData<ToastData = unknown> = ExternalToast & {
  loading?: string | ReactNode
  success?: PromiseTResult<ToastData> | PromiseTExtendedResult<ToastData>
  error?: PromiseTResult | PromiseTExtendedResult
  description?: PromiseTResult
  finally?: () => void | Promise<void>
}

export interface ToastT {
  id: number | string
  title?: ReactNode | (() => ReactNode)
  type?: ToastTypes
  icon?: ReactNode
  jsx?: ReactNode
  richColors?: boolean
  invert?: boolean
  closeButton?: boolean
  dismissible?: boolean
  description?: ReactNode | (() => ReactNode)
  duration?: number
  delete?: boolean
  action?: Action | ReactNode
  cancel?: Action | ReactNode
  onDismiss?: (toast: ToastT) => void
  onAutoClose?: (toast: ToastT) => void
  promise?: PromiseT
  cancelButtonStyle?: CSSProperties
  actionButtonStyle?: CSSProperties
  style?: CSSProperties
  unstyled?: boolean
  className?: string
  classNames?: ToastClassnames
  descriptionClassName?: string
  position?: Position
  testId?: string
  toasterId?: string
}

export type ExternalToast = Omit<
  ToastT,
  'id' | 'type' | 'title' | 'jsx' | 'delete' | 'promise'
> & {
  id?: number | string
  message?: ReactNode | (() => ReactNode)
}

export interface ToastToDismiss {
  id: number | string
  dismiss: boolean
}

export interface HeightT {
  height: number
  toastId: number | string
  position?: Position
}

export interface ToastProps {
  toast: ToastT
  toasts: ToastT[]
  index: number
  swipeDirections?: SwipeDirection[]
  expanded: boolean
  invert: boolean
  heights: HeightT[]
  setHeights: Dispatch<SetStateAction<HeightT[]>>
  removeToast: (toast: ToastT) => void
  gap?: number
  position: Position
  visibleToasts: number
  expandByDefault: boolean
  closeButton: boolean
  interacting: boolean
  style?: CSSProperties
  cancelButtonStyle?: CSSProperties
  actionButtonStyle?: CSSProperties
  duration?: number
  className?: string
  unstyled?: boolean
  descriptionClassName?: string
  loadingIcon?: ReactNode
  classNames?: ToastClassnames
  icons?: ToastIcons
  closeButtonAriaLabel?: string
  defaultRichColors?: boolean
}

type Offset =
  | {
    top?: string | number
    right?: string | number
    bottom?: string | number
    left?: string | number
  }
  | string
  | number

export interface ToasterProps {
  id?: string
  invert?: boolean
  theme?: 'light' | 'dark' | 'system'
  position?: Position
  hotkey?: string[]
  richColors?: boolean
  expand?: boolean
  duration?: number
  gap?: number
  visibleToasts?: number
  closeButton?: boolean
  toastOptions?: {
    className?: string
    closeButton?: boolean
    descriptionClassName?: string
    style?: CSSProperties
    cancelButtonStyle?: CSSProperties
    actionButtonStyle?: CSSProperties
    duration?: number
    unstyled?: boolean
    classNames?: ToastClassnames
    closeButtonAriaLabel?: string
  }
  className?: string
  style?: CSSProperties
  offset?: Offset
  mobileOffset?: Offset
  dir?: 'rtl' | 'ltr' | 'auto'
  swipeDirections?: SwipeDirection[]
  icons?: ToastIcons
  containerAriaLabel?: string
  customAriaLabel?: string
}

const VISIBLE_TOASTS_AMOUNT = 3
const VIEWPORT_OFFSET = '24px'
const MOBILE_VIEWPORT_OFFSET = '16px'
const TOAST_LIFETIME = 4000
const TOAST_WIDTH = 356
const GAP = 14
const SWIPE_THRESHOLD = 45
const TIME_BEFORE_UNMOUNT = 200
const MAX_HISTORY = 100
const SPINNER_BARS = Array.from({ length: 12 }, (_, i) => `spinner-bar-${i}`)

const pointerDragState = new WeakMap<
  HTMLElement,
  { x: number, y: number, startedAt: number }
>()
const focusReturnState = new WeakMap<
  HTMLElement,
  { active: boolean, lastFocused: HTMLElement | null }
>()
const toastTimerState = new Map<
  string,
  { remaining: number, startedAt: number | null }
>()

let toastsCounter = 1

function resolveToastId(data?: ExternalToast): number | string {
  return typeof data?.id === 'number'
    || (typeof data?.id === 'string' && data.id.length > 0)
    ? data.id
    : toastsCounter++
}

function isHttpResponse(val: unknown): val is { ok: boolean, status: number } {
  return (
    typeof val === 'object'
    && val !== null
    && 'ok' in val
    && typeof val.ok === 'boolean'
    && 'status' in val
    && typeof val.status === 'number'
  )
}

function isAction(action: Action | ReactNode): action is Action {
  return (
    typeof action === 'object'
    && action !== null
    && 'label' in action
    && 'onClick' in action
    && typeof action.onClick === 'function'
  )
}

class ToastObserver {
  subscribers: Set<(toast: ToastT | ToastToDismiss) => void> = new Set()
  toasts: ToastT[] = []
  dismissedToasts: Set<number | string> = new Set()
  pendingDismissals: Map<number | string, number> = new Map()

  subscribe = (subscriber: (toast: ToastT | ToastToDismiss) => void) => {
    this.subscribers.add(subscriber)
    for (const activeToast of this.getActiveToasts()) {
      subscriber(activeToast)
    }
    return () => {
      this.subscribers.delete(subscriber)
    }
  }

  publish = (data: ToastT | ToastToDismiss) => {
    for (const subscriber of this.subscribers) {
      subscriber(data)
    }
  }

  addToast = (data: ToastT) => {
    this.publish(data)
    this.toasts = [...this.toasts, data]
    this.trimHistory()
  }

  trimHistory = () => {
    const excess = this.toasts.length - MAX_HISTORY
    if (excess <= 0) return
    let removed = 0
    this.toasts = this.toasts.filter((item) => {
      if (removed < excess && this.dismissedToasts.has(item.id)) {
        removed++
        this.dismissedToasts.delete(item.id)
        return false
      }
      return true
    })
  }

  create = (
    data: ExternalToast & {
      message?: ReactNode | (() => ReactNode)
      type?: ToastTypes
      jsx?: ReactNode
      promise?: PromiseT
    }
  ) => {
    const { message, ...rest } = data
    const id = resolveToastId(data)

    const pendingFrame = this.pendingDismissals.get(id)
    if (pendingFrame !== undefined) {
      cancelAnimationFrame(pendingFrame)
      this.pendingDismissals.delete(id)
      this.dismissedToasts.delete(id)
    }

    const alreadyDismissed = this.dismissedToasts.has(id)
    const dismissible = data.dismissible ?? true

    if (alreadyDismissed) {
      this.dismissedToasts.delete(id)
      this.toasts = this.toasts.filter((t) => t.id !== id)
    }

    const exists = !alreadyDismissed && this.toasts.some((t) => t.id === id)
    if (exists) {
      this.toasts = this.toasts.map((item) => {
        if (item.id === id) {
          const updated: ToastT = { ...item, ...data, id, dismissible, title: message }
          this.publish(updated)
          return updated
        }
        return item
      })
    } else {
      this.addToast({ title: message, ...rest, dismissible, id })
    }

    return id
  }

  dismiss = (id?: number | string) => {
    if (id == null) {
      for (const item of this.getActiveToasts()) {
        this.dismissedToasts.add(item.id)
        this.publish({ id: item.id, dismiss: true })
      }
      return id
    }

    this.dismissedToasts.add(id)
    const pendingFrame = this.pendingDismissals.get(id)
    if (pendingFrame !== undefined) {
      cancelAnimationFrame(pendingFrame)
    }

    this.pendingDismissals.set(
      id,
      requestAnimationFrame(() => {
        this.pendingDismissals.delete(id)
        this.publish({ id, dismiss: true })
      })
    )

    return id
  }

  message = (message: ReactNode | (() => ReactNode), data?: ExternalToast) =>
    this.create({ ...data, message, type: undefined })

  error = (message: ReactNode | (() => ReactNode), data?: ExternalToast) =>
    this.create({ ...data, message, type: 'error' })

  success = (message: ReactNode | (() => ReactNode), data?: ExternalToast) =>
    this.create({ ...data, type: 'success', message })

  info = (message: ReactNode | (() => ReactNode), data?: ExternalToast) =>
    this.create({ ...data, type: 'info', message })

  warning = (message: ReactNode | (() => ReactNode), data?: ExternalToast) =>
    this.create({ ...data, type: 'warning', message })

  loading = (message: ReactNode | (() => ReactNode), data?: ExternalToast) =>
    this.create({ ...data, type: 'loading', message })

  promise = <ToastData,>(
    promise: PromiseT<ToastData>,
    data?: PromiseData<ToastData>
  ) => {
    if (!data) return

    let id: string | number | undefined
    if (data.loading !== undefined) {
      id = this.create({
        ...data,
        promise,
        type: 'loading',
        message: data.loading,
        description:
          typeof data.description === 'function' ? undefined : data.description
      })
    }

    const resolvedPromise = Promise.resolve(
      typeof promise === 'function' ? promise() : promise
    )
    let shouldDismiss = id !== undefined
    let result: ['resolve', ToastData] | ['reject', unknown]

    const resolveState = async (
      type: ToastTypes,
      target: unknown,
      val: unknown
    ) => {
      shouldDismiss = false
      const msgOrObj = typeof target === 'function' ? await target(val) : target
      const description
        = typeof data.description === 'function'
          ? await data.description(val)
          : data.description
      const toastData
        = typeof msgOrObj === 'object' && msgOrObj !== null && !isValidElement(msgOrObj)
          ? (msgOrObj as ExternalToast & { message?: ReactNode })
          : { message: msgOrObj as ReactNode }
      this.create({ id, type, description, ...toastData })
    }

    const originalPromise = resolvedPromise
      .then(async (response) => {
        result = ['resolve', response]
        if (isValidElement(response)) {
          shouldDismiss = false
          this.create({ id, type: 'default', message: response })
        } else if (isHttpResponse(response) && !response.ok) {
          await resolveState(
            'error',
            data.error,
            `HTTP error! status: ${response.status}`
          )
        } else if (response instanceof Error) {
          await resolveState('error', data.error, response)
        } else if (data.success !== undefined) {
          await resolveState('success', data.success, response)
        }
      })
      .catch(async (error) => {
        result = ['reject', error]
        if (data.error !== undefined) {
          await resolveState('error', data.error, error)
        }
      })
      .finally(() => {
        if (shouldDismiss) {
          this.dismiss(id)
          id = undefined
        }
        void data.finally?.()
      })

    const unwrap = () =>
      new Promise<ToastData>((resolve, reject) => {
        originalPromise
          .then(() => {
            if (result[0] === 'reject') reject(result[1])
            else resolve(result[1])
          })
          .catch(reject)
      })

    return typeof id !== 'string' && typeof id !== 'number'
      ? { unwrap }
      : Object.assign(id, { unwrap })
  }

  custom = (
    jsx: (id: number | string) => ReactElement,
    data?: ExternalToast
  ) => {
    const id = resolveToastId(data)
    this.create({ ...data, jsx: jsx(id), id, type: undefined })
    return id
  }

  getActiveToasts = () =>
    this.toasts.filter((item) => !this.dismissedToasts.has(item.id))

  clearAll = () => {
    for (const frame of this.pendingDismissals.values()) {
      cancelAnimationFrame(frame)
    }
    this.pendingDismissals.clear()
    for (const item of this.getActiveToasts()) {
      this.publish({ id: item.id, dismiss: true })
    }
    this.toasts = []
    this.dismissedToasts.clear()
  }
}

export const ToastState = new ToastObserver()

const basicToast = (
  message: ReactNode | (() => ReactNode),
  data?: ExternalToast
) => ToastState.message(message, data)

export const toast = Object.assign(basicToast, {
  success: ToastState.success,
  info: ToastState.info,
  warning: ToastState.warning,
  error: ToastState.error,
  custom: ToastState.custom,
  message: ToastState.message,
  promise: ToastState.promise,
  dismiss: ToastState.dismiss,
  loading: ToastState.loading,
  getHistory: () => ToastState.toasts,
  getToasts: () => ToastState.getActiveToasts(),
  clearAllToasts: () => ToastState.clearAll(),
  getToastsSnapshot: () => ToastState.getActiveToasts()
})

export function clearAllToasts(): void {
  ToastState.clearAll()
}

export function getToastsSnapshot(): ToastT[] {
  return ToastState.getActiveToasts()
}

function subscribeVisibility(callback: () => void): () => void {
  if (typeof document === 'undefined') return () => {}
  const controller = new AbortController()
  document.addEventListener('visibilitychange', callback, { signal: controller.signal })
  return () => controller.abort()
}

function getDocumentHidden(): boolean {
  return typeof document !== 'undefined' ? document.hidden : false
}

function useIsDocumentHidden(): boolean {
  return useSyncExternalStore(subscribeVisibility, getDocumentHidden, () => false)
}

function subscribeColorScheme(callback: () => void): () => void {
  if (typeof window === 'undefined' || !window.matchMedia) return () => {}
  const mql = window.matchMedia('(prefers-color-scheme: dark)')
  const controller = new AbortController()
  mql.addEventListener('change', callback, { signal: controller.signal })
  return () => controller.abort()
}

function getSystemColorTheme(): 'light' | 'dark' {
  return typeof window !== 'undefined'
    && window.matchMedia?.('(prefers-color-scheme: dark)').matches
    ? 'dark'
    : 'light'
}

function useSystemColorTheme(): 'light' | 'dark' {
  return useSyncExternalStore(subscribeColorScheme, getSystemColorTheme, () => 'light')
}

function Loader({ visible, className }: { visible: boolean, className?: string }) {
  return (
    <div
      className={cn('sonner-loading-wrapper', className)}
      data-visible={visible}
    >
      <div className="sonner-spinner">
        {SPINNER_BARS.map((barId) => (
          <div className="sonner-loading-bar" key={barId} />
        ))}
      </div>
    </div>
  )
}

const CloseIcon = <CloseSvg className="size-3" strokeWidth={1.5} aria-hidden="true" />
const SuccessIcon = <ToastSuccessSvg className="size-5" aria-hidden="true" />
const WarningIcon = <ToastWarningSvg className="size-5" aria-hidden="true" />
const InfoIcon = <ToastInfoSvg className="size-5" aria-hidden="true" />
const ErrorIcon = <ToastErrorSvg className="size-5" aria-hidden="true" />

function getAsset(type: ToastTypes): ReactNode {
  switch (type) {
    case 'success':
      return SuccessIcon
    case 'info':
      return InfoIcon
    case 'warning':
      return WarningIcon
    case 'error':
      return ErrorIcon
    default:
      return null
  }
}

function getDefaultSwipeDirections(position: string): SwipeDirection[] {
  const [y, x] = position.split('-')
  const directions: SwipeDirection[] = []
  if (y) directions.push(y as SwipeDirection)
  if (x) directions.push(x as SwipeDirection)
  return directions
}

function getDocumentDirection(): ToasterProps['dir'] {
  if (typeof window === 'undefined' || typeof document === 'undefined') return 'ltr'
  const dirAttribute = document.documentElement.getAttribute('dir')
  if (dirAttribute === 'auto' || !dirAttribute) {
    return window.getComputedStyle(document.documentElement).direction as ToasterProps['dir']
  }
  return dirAttribute as ToasterProps['dir']
}

function assignDirection(dir: ToasterProps['dir']): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return
  if (dir === 'auto' || !dir) {
    document.documentElement.setAttribute(
      'dir',
      window.getComputedStyle(document.documentElement).direction
    )
  } else {
    document.documentElement.setAttribute('dir', dir)
  }
}

function assignOffset(
  defaultOffset: ToasterProps['offset'],
  mobileOffset: ToasterProps['mobileOffset']
): CSSProperties {
  const styles: Record<string, string> = {}
  const sides = ['top', 'right', 'bottom', 'left'] as const

  for (const [index, offset] of [defaultOffset, mobileOffset].entries()) {
    const isMobile = index === 1
    const prefix = isMobile ? '--mobile-offset' : '--offset'
    const fallback = isMobile ? MOBILE_VIEWPORT_OFFSET : VIEWPORT_OFFSET

    const setAll = (val: string | number) => {
      for (const side of sides) {
        styles[`${prefix}-${side}`] = typeof val === 'number' ? `${val}px` : val
      }
    }

    if (typeof offset === 'number' || typeof offset === 'string') {
      setAll(offset)
    } else if (typeof offset === 'object' && offset) {
      for (const side of sides) {
        const sideValue = offset[side]
        styles[`${prefix}-${side}`]
          = sideValue === undefined
            ? fallback
            : typeof sideValue === 'number'
              ? `${sideValue}px`
              : sideValue
      }
    } else {
      setAll(fallback)
    }
  }

  return styles as CSSProperties
}

export function Toast(props: ToastProps) {
  const {
    invert: toasterInvert,
    toast: toastItem,
    unstyled,
    interacting,
    setHeights,
    visibleToasts,
    heights,
    index,
    toasts,
    expanded,
    removeToast,
    defaultRichColors,
    closeButton: closeButtonFromToaster,
    style,
    cancelButtonStyle,
    actionButtonStyle,
    className = '',
    descriptionClassName = '',
    duration: durationFromToaster,
    position,
    gap = GAP,
    expandByDefault,
    classNames,
    icons,
    closeButtonAriaLabel = 'Close toast'
  } = props

  const toastDomId = useId()
  const [swipeDirection, setSwipeDirection] = useState<'x' | 'y' | null>(null)
  const [swipeOutDirection, setSwipeOutDirection] = useState<
    'left' | 'right' | 'up' | 'down' | null
  >(null)
  const [mounted, setMounted] = useState(false)
  const [removed, setRemoved] = useState(false)
  const [swiping, setSwiping] = useState(false)
  const [swipeOut, setSwipeOut] = useState(false)
  const [isSwiped, setIsSwiped] = useState(false)
  const [offsetBeforeRemove, setOffsetBeforeRemove] = useState(0)

  const isFront = index === 0
  const isVisible = index + 1 <= visibleToasts
  const toastType = toastItem.type
  const toastClassnameType = toastType ?? 'default'
  const dismissible = toastItem.dismissible !== false
  const toastClassname = toastItem.className ?? ''
  const toastDescriptionClassname = toastItem.descriptionClassName ?? ''

  const heightIndexFromHeights = heights.findIndex((h) => h.toastId === toastItem.id)
  const heightIndex = heightIndexFromHeights === -1 ? index : heightIndexFromHeights
  const currentHeight = heights.find((h) => h.toastId === toastItem.id)?.height ?? 0

  const closeButton = toastItem.closeButton ?? closeButtonFromToaster
  const duration = toastItem.duration || durationFromToaster || TOAST_LIFETIME
  const [y, x] = position.split('-')
  const toastsHeightBefore = heights.reduce(
    (prev, curr, idx) => (idx >= heightIndex ? prev : prev + curr.height),
    0
  )
  const offset = heightIndex * gap + toastsHeightBefore
  const isDocumentHidden = useIsDocumentHidden()
  const swipeDirections = props.swipeDirections ?? getDefaultSwipeDirections(position)
  const invert = Boolean(toastItem.invert || toasterInvert)
  const disabled = toastType === 'loading'

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      setMounted(true)
    })
    return () => cancelAnimationFrame(frame)
  }, [])

  useEffect(() => {
    toastTimerState.set(toastDomId, { remaining: duration, startedAt: null })
    return () => {
      toastTimerState.delete(toastDomId)
    }
  }, [toastDomId, duration])

  useLayoutEffect(() => {
    const el = document.getElementById(toastDomId)
    if (!el) return

    const originalHeight = el.style.height
    el.style.height = 'auto'
    const measuredHeight = el.getBoundingClientRect().height || el.offsetHeight || 56
    el.style.height = originalHeight

    setHeights((prev) =>
      prev.some((h) => h.toastId === toastItem.id)
        ? prev.map((h) =>
            h.toastId === toastItem.id ? { ...h, height: measuredHeight } : h)
        : [
            {
              toastId: toastItem.id,
              height: measuredHeight,
              position: toastItem.position ?? position
            },
            ...prev
          ])
  }, [
    toastDomId,
    mounted,
    toastItem.id,
    toastItem.title,
    toastItem.description,
    toastItem.jsx,
    toastItem.action,
    toastItem.cancel,
    toastItem.position,
    position,
    setHeights
  ])

  useEffect(() => {
    return () => {
      setHeights((prev) => prev.filter((item) => item.toastId !== toastItem.id))
    }
  }, [toastItem.id, setHeights])

  function deleteToast() {
    setRemoved(true)
    setOffsetBeforeRemove(offset)
    setHeights((prev) => prev.filter((item) => item.toastId !== toastItem.id))
    setTimeout(() => {
      removeToast(toastItem)
    }, TIME_BEFORE_UNMOUNT)
  }

  const onDeleteToast = useEffectEvent(deleteToast)

  useEffect(() => {
    if (
      (toastItem.promise && toastType === 'loading')
      || toastItem.duration === Infinity
      || toastItem.type === 'loading'
    ) {
      return
    }

    const timer = toastTimerState.get(toastDomId) ?? {
      remaining: duration,
      startedAt: null
    }
    toastTimerState.set(toastDomId, timer)

    let timeoutId: ReturnType<typeof setTimeout> | undefined

    if (expanded || interacting || isDocumentHidden) {
      if (timer.startedAt !== null) {
        timer.remaining = Math.max(0, timer.remaining - (Date.now() - timer.startedAt))
        timer.startedAt = null
      }
    } else if (timer.remaining !== Infinity) {
      timer.startedAt = Date.now()
      timeoutId = setTimeout(() => {
        toastItem.onAutoClose?.(toastItem)
        onDeleteToast()
      }, timer.remaining)
    }

    return () => {
      if (timeoutId !== undefined) clearTimeout(timeoutId)
    }
  }, [toastDomId, duration, expanded, interacting, toastItem, toastType, isDocumentHidden])

  useEffect(() => {
    if (!toastItem.delete) return
    const frame = requestAnimationFrame(() => {
      onDeleteToast()
      toastItem.onDismiss?.(toastItem)
    })
    return () => cancelAnimationFrame(frame)
  }, [toastItem])

  function getLoadingIcon() {
    if (icons?.loading) {
      return (
        <div
          className={cn(classNames?.loader, toastItem.classNames?.loader, 'sonner-loader')}
          data-visible={toastType === 'loading'}
        >
          {icons.loading}
        </div>
      )
    }
    return (
      <Loader
        className={cn(classNames?.loader, toastItem.classNames?.loader)}
        visible={toastType === 'loading'}
      />
    )
  }

  const iconFromMap
    = icons && toastType && Object.hasOwn(icons, toastType)
      ? icons[toastType as keyof ToastIcons]
      : undefined
  const resolvedIcon = toastItem.icon || iconFromMap || getAsset(toastType ?? 'default')

  function handlePointerDown(event: PointerEvent<HTMLLIElement>) {
    if (event.button === 2 || disabled || !dismissible) return
    setOffsetBeforeRemove(offset)
    if (event.target instanceof HTMLElement) {
      event.target.setPointerCapture?.(event.pointerId)
      if (event.target.tagName === 'BUTTON') return
    }
    setSwiping(true)
    pointerDragState.set(event.currentTarget, {
      x: event.clientX,
      y: event.clientY,
      startedAt: Date.now()
    })
  }

  function handlePointerMove(event: PointerEvent<HTMLLIElement>) {
    const start = pointerDragState.get(event.currentTarget)
    if (!start || !dismissible || (window.getSelection()?.toString().length ?? 0) > 0) {
      return
    }

    const yDelta = event.clientY - start.y
    const xDelta = event.clientX - start.x

    let activeAxis = swipeDirection
    if (!activeAxis && (Math.abs(xDelta) > 1 || Math.abs(yDelta) > 1)) {
      activeAxis = Math.abs(xDelta) > Math.abs(yDelta) ? 'x' : 'y'
      setSwipeDirection(activeAxis)
    }

    const damp = (delta: number) => 1 / (1.5 + Math.abs(delta) / 20)
    let swipeX = 0
    let swipeY = 0

    if (
      activeAxis === 'y'
      && (swipeDirections.includes('top') || swipeDirections.includes('bottom'))
    ) {
      swipeY
        = (swipeDirections.includes('top') && yDelta < 0)
          || (swipeDirections.includes('bottom') && yDelta > 0)
          ? yDelta
          : yDelta * damp(yDelta)
    }

    if (
      activeAxis === 'x'
      && (swipeDirections.includes('left') || swipeDirections.includes('right'))
    ) {
      swipeX
        = (swipeDirections.includes('left') && xDelta < 0)
          || (swipeDirections.includes('right') && xDelta > 0)
          ? xDelta
          : xDelta * damp(xDelta)
    }

    setIsSwiped(swipeX !== 0 || swipeY !== 0)
    event.currentTarget.style.setProperty('--swipe-amount-x', `${swipeX}px`)
    event.currentTarget.style.setProperty('--swipe-amount-y', `${swipeY}px`)
  }

  function handlePointerUp(event: PointerEvent<HTMLLIElement>) {
    if (swipeOut || !dismissible) return
    const target = event.currentTarget
    const start = pointerDragState.get(target)
    pointerDragState.delete(target)

    const swipeAmountX = Number(
      target.style.getPropertyValue('--swipe-amount-x').replace('px', '') || 0
    )
    const swipeAmountY = Number(
      target.style.getPropertyValue('--swipe-amount-y').replace('px', '') || 0
    )
    const timeTaken = Math.max(1, Date.now() - (start?.startedAt ?? Date.now()))
    const swipeAmount = swipeDirection === 'x' ? swipeAmountX : swipeAmountY
    const velocity = Math.abs(swipeAmount) / timeTaken

    const allowed
      = swipeDirection === 'x'
        ? swipeDirections.includes(swipeAmountX > 0 ? 'right' : 'left')
        : swipeDirections.includes(swipeAmountY > 0 ? 'bottom' : 'top')

    if (allowed && (Math.abs(swipeAmount) >= SWIPE_THRESHOLD || velocity > 0.11)) {
      setOffsetBeforeRemove(offset)
      toastItem.onDismiss?.(toastItem)
      setSwipeOutDirection(
        swipeDirection === 'x'
          ? swipeAmountX > 0
            ? 'right'
            : 'left'
          : swipeAmountY > 0
            ? 'down'
            : 'up'
      )
      deleteToast()
      setSwipeOut(true)
    } else {
      target.style.setProperty('--swipe-amount-x', '0px')
      target.style.setProperty('--swipe-amount-y', '0px')
      setIsSwiped(false)
      setSwiping(false)
      setSwipeDirection(null)
    }
  }

  return (
    <li
      id={toastDomId}
      tabIndex={0}
      className={cn(
        'toaster-toast',
        className,
        toastClassname,
        classNames?.toast,
        toastItem.classNames?.toast,
        classNames?.[toastClassnameType as keyof ToastClassnames],
        toastItem.classNames?.[toastClassnameType as keyof ToastClassnames]
      )}
      data-sonner-toast=""
      data-rich-colors={toastItem.richColors ?? defaultRichColors}
      data-styled={!(toastItem.jsx || toastItem.unstyled || unstyled)}
      data-mounted={mounted}
      data-promise={Boolean(toastItem.promise)}
      data-swiped={isSwiped}
      data-removed={removed}
      data-visible={isVisible}
      data-y-position={y}
      data-x-position={x}
      data-index={index}
      data-front={isFront}
      data-swiping={swiping}
      data-dismissible={dismissible}
      data-type={toastType}
      data-invert={invert}
      data-swipe-out={swipeOut}
      data-swipe-direction={swipeOutDirection}
      data-expanded={Boolean(expanded || (expandByDefault && mounted))}
      data-testid={toastItem.testId}
      style={
        {
          '--index': index,
          '--toasts-before': index,
          '--z-index': toasts.length - index,
          '--offset': `${removed ? offsetBeforeRemove : offset}px`,
          '--initial-height': expandByDefault ? 'auto' : `${currentHeight}px`,
          ...style,
          ...toastItem.style
        } as CSSProperties
      }
      onDragEnd={(event) => {
        setSwiping(false)
        setSwipeDirection(null)
        pointerDragState.delete(event.currentTarget)
      }}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
    >
      {closeButton && !toastItem.jsx
        ? (
            <button
              type="button"
              aria-label={closeButtonAriaLabel || 'Close toast'}
              data-disabled={disabled}
              data-close-button=""
              onClick={
                disabled || !dismissible
                  ? undefined
                  : () => {
                      deleteToast()
                      toastItem.onDismiss?.(toastItem)
                    }
              }
              className={cn(
                'absolute top-0 z-1 flex size-5 cursor-pointer items-center justify-center rounded-full p-0 transition duration-200 outline-none',
                classNames?.closeButton,
                toastItem.classNames?.closeButton
              )}
            >
              {icons?.close ?? CloseIcon}
            </button>
          )
        : null}

      {(toastType || toastItem.icon || toastItem.promise)
        && toastItem.icon !== null
        && ((toastType && icons && icons[toastType as keyof ToastIcons] !== null)
          || toastItem.icon
          || resolvedIcon)
        ? (
            <div
              data-icon=""
              className={cn('toaster-icon', classNames?.icon, toastItem.classNames?.icon)}
            >
              {toastType === 'loading'
                ? toastItem.icon || getLoadingIcon()
                : toastItem.promise
                  ? getLoadingIcon()
                  : null}
              {toastType === 'loading' ? null : resolvedIcon}
            </div>
          )
        : null}

      <div
        data-content=""
        className={cn('toaster-content', classNames?.content, toastItem.classNames?.content)}
      >
        <div
          data-title=""
          className={cn('toaster-title', classNames?.title, toastItem.classNames?.title)}
        >
          {toastItem.jsx
            ? toastItem.jsx
            : typeof toastItem.title === 'function'
              ? toastItem.title()
              : toastItem.title}
        </div>
        {toastItem.description
          ? (
              <div
                data-description=""
                className={cn(
                  'toaster-description',
                  descriptionClassName,
                  toastDescriptionClassname,
                  classNames?.description,
                  toastItem.classNames?.description
                )}
              >
                {typeof toastItem.description === 'function'
                  ? toastItem.description()
                  : toastItem.description}
              </div>
            )
          : null}
      </div>

      {isValidElement(toastItem.cancel)
        ? toastItem.cancel
        : toastItem.cancel && isAction(toastItem.cancel)
          ? (
              <button
                type="button"
                data-button=""
                data-cancel=""
                style={toastItem.cancelButtonStyle || cancelButtonStyle}
                onClick={(event) => {
                  if (!dismissible) return
                  if (isAction(toastItem.cancel)) {
                    toastItem.cancel.onClick(event)
                    deleteToast()
                  }
                }}
                className={cn(
                  'toaster-cancel',
                  classNames?.cancelButton,
                  toastItem.classNames?.cancelButton
                )}
              >
                {toastItem.cancel.label}
              </button>
            )
          : null}

      {isValidElement(toastItem.action)
        ? toastItem.action
        : toastItem.action && isAction(toastItem.action)
          ? (
              <button
                type="button"
                data-button=""
                data-action=""
                style={toastItem.actionButtonStyle || actionButtonStyle}
                onClick={(event) => {
                  if (isAction(toastItem.action)) {
                    toastItem.action.onClick(event)
                    if (event.defaultPrevented) return
                    deleteToast()
                  }
                }}
                className={cn(
                  'toaster-button',
                  classNames?.actionButton,
                  toastItem.classNames?.actionButton
                )}
              >
                {toastItem.action.label}
              </button>
            )
          : null}
    </li>
  )
}

export function Toaster(props: ToasterProps) {
  const {
    id,
    invert = false,
    position = 'bottom-right',
    hotkey = ['altKey', 'KeyT'],
    expand = false,
    closeButton = false,
    className,
    offset,
    mobileOffset,
    theme = 'light',
    richColors,
    duration,
    style,
    visibleToasts = VISIBLE_TOASTS_AMOUNT,
    toastOptions,
    dir = getDocumentDirection(),
    gap = GAP,
    icons,
    customAriaLabel,
    containerAriaLabel = 'Notifications'
  } = props

  const listId = useId()
  const [toasts, setToasts] = useState<ToastT[]>([])
  const [heights, setHeights] = useState<HeightT[]>([])
  const [expanded, setExpanded] = useState(false)
  const [interacting, setInteracting] = useState(false)
  const systemTheme = useSystemColorTheme()

  const actualTheme = theme === 'system' ? systemTheme : theme
  const filteredToasts = id
    ? toasts.filter((t) => t.toasterId === id)
    : toasts.filter((t) => !t.toasterId)
  const possiblePositions = Array.from(
    new Set([
      position,
      ...filteredToasts
        .map((t) => t.position)
        .filter((pos): pos is Position => Boolean(pos))
    ])
  )
  const hotkeyLabel = hotkey.join('+').replaceAll('Key', '').replaceAll('Digit', '')
  const effectiveExpanded = expanded && toasts.length > 1

  function removeToast(toastToRemove: ToastT) {
    setToasts((prev) => {
      if (!prev.find((t) => t.id === toastToRemove.id)?.delete) {
        ToastState.dismiss(toastToRemove.id)
      }
      return prev.filter((t) => t.id !== toastToRemove.id)
    })
  }

  useEffect(() => {
    let active = true
    const unsubscribe = ToastState.subscribe((item) => {
      if ('dismiss' in item && item.dismiss) {
        requestAnimationFrame(() => {
          if (!active) return
          setToasts((prev) =>
            prev.map((t) => (t.id === item.id ? { ...t, delete: true } : t)))
        })
      } else {
        queueMicrotask(() => {
          if (!active) return
          const tItem = item as ToastT
          setToasts((prev) => {
            const idx = prev.findIndex((t) => t.id === tItem.id)
            if (idx === -1) return [tItem, ...prev]
            return [...prev.slice(0, idx), { ...prev[idx], ...tItem }, ...prev.slice(idx + 1)]
          })
        })
      }
    })

    return () => {
      active = false
      unsubscribe()
    }
  }, [])

  useEffect(() => {
    assignDirection(dir)
  }, [dir])

  const handleGlobalKeyDown = useEffectEvent((event: KeyboardEvent) => {
    const pressed = hotkey.every(
      (key) => (event as unknown as Record<string, boolean>)[key] || event.code === key
    )
    const listEl = document.getElementById(listId)
    if (pressed) {
      setExpanded(true)
      listEl?.focus()
    }
    if (
      event.code === 'Escape'
      && listEl
      && (document.activeElement === listEl || listEl.contains(document.activeElement))
    ) {
      setExpanded(false)
    }
  })

  useEffect(() => {
    if (typeof document === 'undefined') return
    const controller = new AbortController()
    document.addEventListener('keydown', handleGlobalKeyDown, {
      signal: controller.signal
    })
    return () => controller.abort()
  }, [])

  return (
    <section
      aria-label={customAriaLabel ?? `${containerAriaLabel} ${hotkeyLabel}`}
      tabIndex={-1}
      className={className}
    >
      {possiblePositions.map((pos, posIndex) => {
        const [posY, posX] = pos.split('-')
        const byPos = filteredToasts.filter(
          (t) => (!t.position && posIndex === 0) || t.position === pos
        )
        const heightsByPos = heights.filter(
          (h) => (!h.position && posIndex === 0) || h.position === pos
        )
        const front = byPos[0]
        const frontHeight
          = heightsByPos.find((h) => h.toastId === front?.id)?.height
            || heightsByPos[0]?.height
            || 56

        return (
          <ol
            key={pos}
            id={posIndex === 0 ? listId : undefined}
            dir={dir === 'auto' ? getDocumentDirection() : dir}
            tabIndex={-1}
            className={cn('toaster-root', className)}
            data-sonner-toaster=""
            data-theme={actualTheme}
            data-sonner-theme={actualTheme}
            data-rich-colors={richColors}
            data-y-position={posY}
            data-x-position={posX}
            style={
              {
                '--front-toast-height': `${frontHeight}px`,
                '--offset':
                  typeof offset === 'number' ? `${offset}px` : offset || VIEWPORT_OFFSET,
                '--width': `${TOAST_WIDTH}px`,
                '--gap': `${gap}px`,
                ...style,
                ...assignOffset(offset, mobileOffset)
              } as CSSProperties
            }
            onBlur={(event) => {
              const state = focusReturnState.get(event.currentTarget)
              if (state?.active && !event.currentTarget.contains(event.relatedTarget)) {
                state.active = false
                if (state.lastFocused) {
                  state.lastFocused.focus({ preventScroll: true })
                  state.lastFocused = null
                }
              }
            }}
            onFocus={(event) => {
              if (
                event.target instanceof HTMLElement
                && event.target.dataset.dismissible === 'false'
              ) {
                return
              }
              const state = focusReturnState.get(event.currentTarget) ?? {
                active: false,
                lastFocused: null
              }
              if (!state.active) {
                state.active = true
                state.lastFocused = event.relatedTarget instanceof HTMLElement
                  ? event.relatedTarget
                  : null
                focusReturnState.set(event.currentTarget, state)
              }
            }}
            onMouseEnter={() => setExpanded(true)}
            onMouseMove={() => setExpanded(true)}
            onMouseLeave={() => {
              if (!interacting) setExpanded(false)
            }}
            onPointerDown={(event) => {
              if (
                event.target instanceof HTMLElement
                && event.target.dataset.dismissible === 'false'
              ) {
                return
              }
              setInteracting(true)
            }}
            onPointerUp={() => setInteracting(false)}
          >
            {byPos.map((item, itemIdx) => (
              <Toast
                key={item.id}
                icons={icons}
                index={itemIdx}
                toast={item}
                defaultRichColors={richColors}
                duration={toastOptions?.duration ?? duration}
                className={toastOptions?.className}
                descriptionClassName={toastOptions?.descriptionClassName}
                invert={Boolean(invert)}
                visibleToasts={visibleToasts}
                closeButton={Boolean(toastOptions?.closeButton ?? closeButton)}
                interacting={interacting}
                position={pos}
                style={toastOptions?.style}
                unstyled={toastOptions?.unstyled}
                classNames={toastOptions?.classNames}
                cancelButtonStyle={toastOptions?.cancelButtonStyle}
                actionButtonStyle={toastOptions?.actionButtonStyle}
                closeButtonAriaLabel={toastOptions?.closeButtonAriaLabel}
                removeToast={removeToast}
                toasts={byPos}
                heights={heights}
                setHeights={setHeights}
                expandByDefault={Boolean(expand)}
                gap={gap}
                expanded={effectiveExpanded}
                swipeDirections={props.swipeDirections}
              />
            ))}
          </ol>
        )
      })}
    </section>
  )
}

export function useSonner() {
  const [activeToasts, setActiveToasts] = useState<ToastT[]>([])

  useEffect(() => {
    let active = true
    const unsubscribe = ToastState.subscribe((item) => {
      queueMicrotask(() => {
        if (!active) return
        if ('dismiss' in item && item.dismiss) {
          setActiveToasts((prev) => prev.filter((t) => t.id !== item.id))
        } else {
          const tItem = item as ToastT
          setActiveToasts((prev) => {
            const idx = prev.findIndex((t) => t.id === tItem.id)
            if (idx === -1) return [tItem, ...prev]
            return [...prev.slice(0, idx), { ...prev[idx], ...tItem }, ...prev.slice(idx + 1)]
          })
        }
      })
    })

    return () => {
      active = false
      unsubscribe()
    }
  }, [])

  return { toasts: activeToasts }
}
