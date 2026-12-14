import {
  cloneElement,
  isValidElement,
  type ComponentPropsWithRef,
  type CSSProperties,
  type ElementType,
  type ReactElement,
  type ReactNode,
  type Ref,
  type RefCallback
} from 'react'

type AnyProps = Record<string, unknown>
type EventHandler = (...args: unknown[]) => void

const EVENT_HANDLER_RE = /^on[A-Z]/

export type SlottableProps = {
  children?: ReactNode
}

export type SlotProps<T extends ElementType = 'span'>
  = Omit<ComponentPropsWithRef<T>, 'ref'> & {
    children?: ReactNode
    asChild?: boolean
    ref?: Ref<HTMLElement>
  }

export function assignRef<T>(
  ref: Ref<T> | undefined | null,
  value: T | null
): (() => void) | void {
  if (typeof ref === 'function') {
    return ref(value) ?? undefined
  }
  if (ref != null) {
    ref.current = value
  }
}

export function composeRefs<T>(
  ...refs: (Ref<T> | undefined | null)[]
): RefCallback<T> {
  return (node: T | null) => {
    const cleanups: (() => void)[] = []
    let hasCleanup = false

    for (const ref of refs) {
      if (ref == null) continue

      const cleanup = assignRef(ref, node)
      if (typeof cleanup === 'function') {
        hasCleanup = true
        cleanups.push(cleanup)
      } else {
        cleanups.push(() => {
          assignRef(ref, null)
        })
      }
    }

    if (hasCleanup) {
      return () => {
        for (const cleanup of cleanups) {
          cleanup()
        }
      }
    }
  }
}

function resolveRef<T>(
  slotRef: Ref<T> | undefined,
  childRef: Ref<T> | undefined
): Ref<T> | undefined {
  if (slotRef && childRef) {
    return composeRefs(slotRef, childRef)
  }
  return slotRef ?? childRef
}

function mergeProps(slotProps: AnyProps, childProps: AnyProps): AnyProps {
  const merged: AnyProps = { ...slotProps, ...childProps }

  for (const [key, childVal] of Object.entries(childProps)) {
    const slotVal = slotProps[key]

    if (EVENT_HANDLER_RE.test(key)) {
      if (typeof slotVal === 'function' && typeof childVal === 'function') {
        merged[key] = (...args: unknown[]) => {
          ;(childVal as EventHandler)(...args)
          ;(slotVal as EventHandler)(...args)
        }
      } else if (typeof slotVal === 'function' && childVal === undefined) {
        merged[key] = slotVal
      }
      continue
    }

    if (key === 'style') {
      if (slotVal && childVal) {
        merged[key] = {
          ...(slotVal as CSSProperties),
          ...(childVal as CSSProperties)
        }
      } else {
        merged[key] = childVal ?? slotVal
      }
      continue
    }

    if (key === 'className') {
      merged[key] = [slotVal, childVal].filter(Boolean).join(' ') || undefined
    }
  }

  if (Object.hasOwn(slotProps, 'className') && !Object.hasOwn(childProps, 'className')) {
    merged.className = (slotProps.className as string | undefined) || undefined
  }

  return merged
}

export function Slottable({ children }: SlottableProps): ReactElement {
  return <>{children}</>
}

function isSlottable(child: ReactNode): child is ReactElement<SlottableProps> {
  return isValidElement(child) && child.type === Slottable
}

function flattenChildren(children: ReactNode): ReactNode[] {
  if (children == null || typeof children === 'boolean') {
    return []
  }
  if (Array.isArray(children)) {
    return (children as ReactNode[])
      .flat(Infinity)
      .filter((child) => child != null && typeof child !== 'boolean')
  }
  return [children]
}

function cloneWithSlotProps(
  element: ReactElement,
  slotProps: AnyProps,
  slotRef: Ref<HTMLElement> | undefined,
  overrideChildren?: ReactNode[]
): ReactElement {
  const childProps = element.props as AnyProps & { ref?: Ref<HTMLElement> }
  const merged = mergeProps(slotProps, childProps)
  const composedRef = resolveRef(slotRef, childProps.ref)

  if (composedRef !== undefined) {
    merged.ref = composedRef
  }

  if (overrideChildren) {
    // eslint-disable-next-line @eslint-react/no-clone-element -- slot primitive: cloning child element is the component's purpose
    return cloneElement(element, merged, ...overrideChildren)
  }

  // eslint-disable-next-line @eslint-react/no-clone-element -- slot primitive: cloning child element is the component's purpose
  return cloneElement(element, merged)
}

export function Slot({ children, ref, ...slotProps }: SlotProps): ReactNode {
  if (isValidElement(children) && !isSlottable(children)) {
    return cloneWithSlotProps(children, slotProps, ref)
  }

  const childrenList = flattenChildren(children)
  const slottable = childrenList.find(isSlottable)

  if (!slottable) {
    if (childrenList.length > 1) {
      throw new Error(
        '[Slot] When not using <Slottable>, pass exactly one valid React child.'
      )
    }

    const [singleChild] = childrenList
    if (!isValidElement(singleChild)) {
      return null
    }

    return cloneWithSlotProps(singleChild, slotProps, ref)
  }

  const targetElement = slottable.props.children
  if (!isValidElement(targetElement)) {
    return null
  }

  if (childrenList.length === 1) {
    return cloneWithSlotProps(targetElement, slotProps, ref)
  }

  const targetChildren = (targetElement.props as { children?: ReactNode }).children
  const mergedChildren = childrenList
    .map((child) => (child === slottable ? targetChildren : child))
    .filter((child) => child != null && typeof child !== 'boolean')

  return cloneWithSlotProps(targetElement, slotProps, ref, mergedChildren)
}
