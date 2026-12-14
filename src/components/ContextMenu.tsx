import {
  createContext,
  use,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type ReactNode
} from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'
import { AnimatePresence, domAnimation, LazyMotion, m, useReducedMotion } from 'motion/react'
import { readText as tauriReadText, writeText as tauriWriteText } from '@tauri-apps/plugin-clipboard-manager'

import { Slot } from '#/components/Slot'
import { cn } from '#/utils/cn'
import { formatShortcut, isMacosPlatform } from '#/utils/format-shortcut'

const TEXT_INPUT_TYPES = new Set([
  'text',
  'search',
  'url',
  'tel',
  'email',
  'password',
  'number'
])

type FieldElement = HTMLInputElement | HTMLTextAreaElement | HTMLElement

type FieldSnapshot = {
  element: FieldElement
  kind: 'input' | 'textarea' | 'editable'
  value: string
  selectionStart: number | null
  selectionEnd: number | null
  selectedText: string
  canEdit: boolean
  range: Range | null
}

type MenuState = {
  x: number
  y: number
  field: FieldSnapshot
  seq: number
}

type ContextMenuContextValue = {
  open: boolean
  state: MenuState | null
  pasteText: string | null
  canCopy: boolean
  canCut: boolean
  canPaste: boolean
  canSelectAll: boolean
  copy: () => void
  cut: () => void
  paste: () => void
  selectAll: () => void
  close: () => void
  onTriggerContextMenu: (event: ReactMouseEvent<HTMLElement>) => void
  onTriggerMouseDown: (event: ReactMouseEvent<HTMLElement>) => void
}

const ContextMenuContext = createContext<ContextMenuContextValue | null>(null)

function getTextSelection(element: HTMLInputElement | HTMLTextAreaElement) {
  try {
    const start = element.selectionStart
    const end = element.selectionEnd
    if (typeof start !== 'number' || typeof end !== 'number') {
      return { start: null, end: null, text: '' }
    }
    return { start, end, text: element.value.slice(start, end) }
  } catch {
    return { start: null, end: null, text: '' }
  }
}

function snapshotField(element: HTMLElement): FieldSnapshot | null {
  if (element instanceof HTMLInputElement) {
    if (element.disabled || !TEXT_INPUT_TYPES.has(element.type)) return null
    const selection = getTextSelection(element)
    return {
      element,
      kind: 'input',
      value: element.value,
      selectionStart: selection.start,
      selectionEnd: selection.end,
      selectedText: selection.text,
      canEdit: !element.readOnly,
      range: null
    }
  }
  if (element instanceof HTMLTextAreaElement) {
    if (element.disabled) return null
    const selection = getTextSelection(element)
    return {
      element,
      kind: 'textarea',
      value: element.value,
      selectionStart: selection.start,
      selectionEnd: selection.end,
      selectedText: selection.text,
      canEdit: !element.readOnly,
      range: null
    }
  }
  if (element.isContentEditable) {
    const selection = window.getSelection()
    const range = selection && selection.rangeCount > 0 ? selection.getRangeAt(0) : null
    return {
      element,
      kind: 'editable',
      value: element.innerText ?? element.textContent ?? '',
      selectionStart: null,
      selectionEnd: null,
      selectedText: selection?.toString() ?? '',
      canEdit: true,
      range: range ? range.cloneRange() : null
    }
  }
  return null
}

function nativeSetValue(element: HTMLInputElement | HTMLTextAreaElement, value: string) {
  const prototype = element instanceof HTMLTextAreaElement
    ? window.HTMLTextAreaElement.prototype
    : window.HTMLInputElement.prototype
  Object.getOwnPropertyDescriptor(prototype, 'value')?.set?.call(element, value)
}

function dispatchInputEvent(element: FieldElement) {
  element.dispatchEvent(new Event('input', { bubbles: true }))
}

function restoreSelection(field: FieldSnapshot) {
  const { element } = field
  element.focus()
  if (field.kind === 'editable') {
    if (field.range) {
      const selection = window.getSelection()
      selection?.removeAllRanges()
      selection?.addRange(field.range.cloneRange())
    }
    return
  }
  const textElement = element as HTMLInputElement | HTMLTextAreaElement
  if (typeof field.selectionStart === 'number' && typeof field.selectionEnd === 'number') {
    try {
      textElement.setSelectionRange(field.selectionStart, field.selectionEnd)
    } catch {
      // Selection APIs are unavailable for some input types (e.g. number).
    }
  }
}

function tryInsertText(text: string): boolean {
  try {
    return document.execCommand('insertText', false, text)
  } catch {
    return false
  }
}

/**
 * Replaces the captured selection with `text`, firing a bubbling `input`
 * event so controlled (React) fields observe the change — the same
 * native-setter technique NumberField uses. Falls back to a full-value
 * replace for inputs without selectionRange support (type=number).
 */
function replaceSelection(field: FieldSnapshot, text: string) {
  const { element } = field
  if (field.kind === 'editable') {
    restoreSelection(field)
    try {
      if (!document.execCommand('insertText', false, text)) {
        dispatchInputEvent(element)
      }
    } catch {
      dispatchInputEvent(element)
    }
    return
  }

  const textElement = element as HTMLInputElement | HTMLTextAreaElement
  textElement.focus()
  const { selectionStart: start, selectionEnd: end } = field
  if (typeof start === 'number' && typeof end === 'number') {
    try {
      textElement.setSelectionRange(start, end)
    } catch {
      // fall through to the splice fallback below
    }
    if (tryInsertText(text)) return
    try {
      textElement.setRangeText(text, start, end, 'end')
      dispatchInputEvent(textElement)
      return
    } catch {
      const next = textElement.value.slice(0, start) + text + textElement.value.slice(end)
      nativeSetValue(textElement, next)
      dispatchInputEvent(textElement)
      try {
        textElement.setSelectionRange(start + text.length, start + text.length)
      } catch {
        // ignore: number-like inputs may not support selection ranges
      }
      return
    }
  }

  nativeSetValue(textElement, text)
  dispatchInputEvent(textElement)
  try {
    const length = textElement.value.length
    textElement.setSelectionRange(length, length)
  } catch {
    // ignore: number-like inputs may not support selection ranges
  }
}

function isTauriRuntime(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window
}

/**
 * Clipboard writes: prefer the Tauri plugin (works regardless of webview
 * clipboard permissions — `navigator.clipboard` is commonly denied in
 * WebKitGTK), then fall back to the web API. Returns whether the text was
 * written; callers fall back to `execCommand('copy'|'cut')` on failure.
 */
async function writeClipboardText(text: string): Promise<boolean> {
  if (isTauriRuntime()) {
    try {
      await tauriWriteText(text)
      return true
    } catch {
      // fall through to the web API
    }
  }
  try {
    if (!navigator.clipboard?.writeText) return false
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    return false
  }
}

/**
 * Native paste fallback for webviews where `navigator.clipboard.readText`
 * is denied/unavailable (e.g. Tauri/WebKitGTK) even though writeText works.
 * The click on the menu item provides the user gesture this requires.
 */
function tryExecCommand(command: string): boolean {
  try {
    return document.execCommand(command)
  } catch {
    return false
  }
}

function tryNativePaste(field: FieldSnapshot): boolean {
  restoreSelection(field)
  try {
    return document.execCommand('paste')
  } catch {
    return false
  }
}

async function readClipboardText(): Promise<string | null> {
  if (isTauriRuntime()) {
    try {
      return await tauriReadText()
    } catch {
      // fall through to the web API
    }
  }
  try {
    if (!navigator.clipboard?.readText) return null
    return await navigator.clipboard.readText()
  } catch {
    return null
  }
}

type MouseEventLike = {
  button: number
  ctrlKey: boolean
  metaKey: boolean
  altKey: boolean
  shiftKey: boolean
  defaultPrevented: boolean
  preventDefault: () => void
}

function resolveFieldElement(target: HTMLElement): HTMLElement | null {
  if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) {
    return target
  }
  const editable = target.closest<HTMLElement>('[contenteditable]')
  if (editable?.isContentEditable) return editable
  // Right-clicks on the field chrome (icon, stepper buttons) land on those
  // elements, not on the <input> itself — resolve to the sibling field.
  const inputRoot = target.closest<HTMLElement>('[data-slot="input"]')
  if (inputRoot) {
    const candidates = inputRoot.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('input, textarea')
    for (const candidate of candidates) {
      if (snapshotField(candidate)) return candidate
    }
  }
  return null
}

export function useContextMenu(): ContextMenuContextValue {
  const context = use(ContextMenuContext)
  if (!context) {
    throw new Error('ContextMenu parts must be used within <ContextMenu>')
  }
  return context
}

export type ContextMenuProps = {
  children?: ReactNode
  /**
   * App-level mode: opens the menu on right-click over any editable text
   * (input, textarea, contentEditable — e.g. a future SQL editor) without
   * wrapping individual fields in Trigger/Content pairs.
   */
  global?: boolean
}

export function ContextMenu({ children, global: globalMode = false }: ContextMenuProps) {
  const [state, setState] = useState<MenuState | null>(null)
  const [open, setOpen] = useState(false)
  const [pasteText, setPasteText] = useState<string | null>(null)
  const seqRef = useRef(0)
  const openedAtRef = useRef(0)
  const openRef = useRef(false)
  const lastOpenRef = useRef<{ element: HTMLElement, at: number } | null>(null)
  const preservedSelectionRef = useRef<{ element: HTMLElement, signature: string } | null>(null)

  const close = useCallback(() => {
    openRef.current = false
    setOpen(false)
  }, [])

  const openAt = useCallback((field: FieldSnapshot, x: number, y: number) => {
    const now = Date.now()
    const lastOpen = lastOpenRef.current
    if (openRef.current && lastOpen && lastOpen.element === field.element && now - lastOpen.at < 500) {
      // The right-button mousedown already opened the menu for this press;
      // the trailing `contextmenu` event must not restart its animation.
      return
    }
    lastOpenRef.current = { element: field.element, at: now }
    openRef.current = true
    seqRef.current += 1
    const seq = seqRef.current
    openedAtRef.current = now
    setPasteText(null)
    setState({ x, y, field, seq })
    setOpen(true)
    if (field.canEdit) {
      void readClipboardText().then((text) => {
        // Keep `null` (unknown) when the read failed so Paste stays enabled
        // and retries on click; an empty string disables it.
        if (text !== null && seqRef.current === seq) {
          setPasteText(text)
        }
      })
    }
  }, [])

  // Clicking (or right-clicking) a field with selected text must not collapse
  // the selection — the user usually wants to act on it (e.g. via this menu).
  // The first click preserves the selection; a second click on the same
  // selection falls through to the native caret placement, and modifier
  // clicks (e.g. Shift+click to extend) are never intercepted.
  const preserveSelection = useCallback((element: HTMLElement, event: MouseEventLike) => {
    if (event.defaultPrevented) return
    if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return
    if (event.button !== 0 && event.button !== 2) return
    const field = snapshotField(element)
    if (!field) return
    const hasSelection = field.selectedText.length > 0
    if (!hasSelection) {
      if (preservedSelectionRef.current?.element === element) {
        preservedSelectionRef.current = null
      }
      return
    }
    if (event.button === 2) {
      // Right-click opens the menu: keep the selection so the snapshot taken
      // at `contextmenu` time still sees it.
      event.preventDefault()
      restoreSelection(field)
      return
    }
    const signature = `${field.selectionStart}:${field.selectionEnd}:${field.selectedText.length}:${field.value.length}`
    if (
      preservedSelectionRef.current?.element === element
      && preservedSelectionRef.current.signature === signature
    ) {
      preservedSelectionRef.current = null
      return
    }
    event.preventDefault()
    preservedSelectionRef.current = { element, signature }
    restoreSelection(field)
  }, [])

  const onTriggerMouseDown = useCallback((event: ReactMouseEvent<HTMLElement>) => {
    const wasDefaultPrevented = event.defaultPrevented
    const element = event.currentTarget
    // Snapshot before preserving: the selection is still intact here.
    const field = event.button === 2 ? snapshotField(element) : null
    preserveSelection(element, event)
    // Open on the right-button press itself: some webviews (Tauri/WebKitGTK)
    // don't reliably dispatch the DOM `contextmenu` event, but `mousedown`
    // with button 2 always fires.
    if (event.button === 2 && field && !wasDefaultPrevented) {
      event.preventDefault()
      openAt(field, event.clientX, event.clientY)
    }
  }, [openAt, preserveSelection])

  const onTriggerContextMenu = useCallback((event: ReactMouseEvent<HTMLElement>) => {
    if (event.defaultPrevented) return
    const field = snapshotField(event.currentTarget)
    if (!field) return
    event.preventDefault()
    openAt(field, event.clientX, event.clientY)
  }, [openAt])

  // Global mode: a single app-level provider opens the menu on right-click
  // over any editable text, without wrapping individual form fields.
  useEffect(() => {
    if (!globalMode) return
    const handleContextMenu = (event: MouseEvent) => {
      if (event.defaultPrevented) return
      const target = event.target as HTMLElement | null
      if (!target) return
      const element = resolveFieldElement(target)
      if (!element) return
      const field = snapshotField(element)
      if (!field) return
      event.preventDefault()
      openAt(field, event.clientX, event.clientY)
    }
    const handleMouseDown = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null
      if (!target) return
      const element = resolveFieldElement(target)
      if (!element) return
      // Snapshot before preserving: the selection is still intact here.
      const field = event.button === 2 ? snapshotField(element) : null
      preserveSelection(element, event)
      // Open on the right-button press itself: some webviews (Tauri/WebKitGTK)
      // don't reliably dispatch the DOM `contextmenu` event, but `mousedown`
      // with button 2 always fires. The trailing `contextmenu` (when it does
      // fire) is deduplicated in openAt.
      if (event.button === 2 && field) {
        event.preventDefault()
        openAt(field, event.clientX, event.clientY)
      }
    }
    // Pointer Events are the most reliably delivered mouse signals in
    // WebKitGTK (the compat `mousedown` can be suppressed entirely), so the
    // right-button press also opens from `pointerdown`; openAt dedupes the
    // mousedown/contextmenu that follow in the same gesture.
    const handlePointerDown = (event: PointerEvent) => {
      if (event.button !== 2) return
      const target = event.target as HTMLElement | null
      if (!target) return
      const element = resolveFieldElement(target)
      if (!element) return
      const field = snapshotField(element)
      if (!field) return
      event.preventDefault()
      openAt(field, event.clientX, event.clientY)
    }
    window.addEventListener('contextmenu', handleContextMenu, true)
    window.addEventListener('mousedown', handleMouseDown, true)
    window.addEventListener('pointerdown', handlePointerDown, true)
    return () => {
      window.removeEventListener('contextmenu', handleContextMenu, true)
      window.removeEventListener('mousedown', handleMouseDown, true)
      window.removeEventListener('pointerdown', handlePointerDown, true)
    }
  }, [globalMode, openAt, preserveSelection])

  const copy = useCallback(() => {
    if (!state) return
    const { field } = state
    close()
    restoreSelection(field)
    void (async () => {
      if (await writeClipboardText(field.selectedText || field.value)) return
      tryExecCommand('copy')
    })()
  }, [close, state])

  const cut = useCallback(() => {
    if (!state) return
    const { field } = state
    if (!field.canEdit) return
    close()
    void (async () => {
      const written = await writeClipboardText(field.selectedText || field.value)
      if (!written) {
        restoreSelection(field)
        if (tryExecCommand('cut')) {
          if (field.kind === 'editable') dispatchInputEvent(field.element)
          return
        }
      }
      if (field.kind === 'editable') {
        restoreSelection(field)
        try {
          document.execCommand('delete')
        } catch {
          // ignore: selection restore already happened
        }
        dispatchInputEvent(field.element)
        return
      }
      replaceSelection(field, '')
    })()
  }, [close, state])

  const paste = useCallback(() => {
    if (!state) return
    const { field } = state
    if (!field.canEdit) return
    close()
    const knownText = pasteText
    void (async () => {
      const text = knownText ?? (await readClipboardText())
      if (text) {
        replaceSelection(field, text)
      } else {
        tryNativePaste(field)
      }
    })()
  }, [close, pasteText, state])

  const selectAll = useCallback(() => {
    if (!state) return
    const { field } = state
    close()
    field.element.focus()
    if (field.kind === 'editable') {
      const selection = window.getSelection()
      const range = document.createRange()
      range.selectNodeContents(field.element)
      selection?.removeAllRanges()
      selection?.addRange(range)
      return
    }
    const textElement = field.element as HTMLInputElement | HTMLTextAreaElement
    try {
      textElement.select()
    } catch {
      try {
        textElement.setSelectionRange(0, textElement.value.length)
      } catch {
        // ignore: number-like inputs may not support selection ranges
      }
    }
  }, [close, state])

  useEffect(() => {
    if (!open) return
    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as HTMLElement | null
      if (!target?.closest?.('[data-context-menu]')) {
        close()
      }
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        // Return focus (and the selection) to the field, like Radix menus
        // return focus to their trigger on close.
        if (state) restoreSelection(state.field)
        close()
      }
    }
    // Focusing the first item (and the webview's scroll-into-view that can
    // follow) may emit scroll/blur right after opening — don't let those
    // instantly close the menu that just opened.
    const withinOpenGrace = () => Date.now() - openedAtRef.current < 300
    const handleScroll = () => {
      if (!withinOpenGrace()) close()
    }
    const handleBlur = () => {
      if (!withinOpenGrace()) close()
    }
    document.addEventListener('pointerdown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)
    window.addEventListener('scroll', handleScroll, true)
    window.addEventListener('resize', handleScroll)
    window.addEventListener('blur', handleBlur)
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
      window.removeEventListener('scroll', handleScroll, true)
      window.removeEventListener('resize', handleScroll)
      window.removeEventListener('blur', handleBlur)
    }
  }, [close, open, state])

  const value = useMemo<ContextMenuContextValue>(() => {
    const field = state?.field
    const hasText = (field?.value.length ?? 0) > 0
    const canEdit = field?.canEdit ?? false
    return {
      open,
      state,
      pasteText,
      canCopy: hasText,
      canCut: canEdit && hasText,
      canPaste: canEdit && pasteText !== '',
      canSelectAll: !!field,
      copy,
      cut,
      paste,
      selectAll,
      close,
      onTriggerContextMenu,
      onTriggerMouseDown
    }
  }, [close, copy, cut, onTriggerContextMenu, onTriggerMouseDown, open, paste, pasteText, selectAll, state])

  return (
    <ContextMenuContext value={value}>
      {children}
    </ContextMenuContext>
  )
}

export type ContextMenuTriggerProps = {
  asChild?: boolean
  children?: ReactNode
  onContextMenu?: (event: ReactMouseEvent<HTMLElement>) => void
  onMouseDown?: (event: ReactMouseEvent<HTMLElement>) => void
}

export function ContextMenuTrigger({
  asChild = false,
  children,
  onContextMenu,
  onMouseDown
}: ContextMenuTriggerProps) {
  const { onTriggerContextMenu, onTriggerMouseDown } = useContextMenu()
  const handleContextMenu = (event: ReactMouseEvent<HTMLElement>) => {
    onContextMenu?.(event)
    onTriggerContextMenu(event)
  }
  const handleMouseDown = (event: ReactMouseEvent<HTMLElement>) => {
    onMouseDown?.(event)
    onTriggerMouseDown(event)
  }

  if (asChild) {
    return (
      <Slot onContextMenu={handleContextMenu} onMouseDown={handleMouseDown}>
        {children}
      </Slot>
    )
  }
  return (
    <span onContextMenu={handleContextMenu} onMouseDown={handleMouseDown}>
      {children}
    </span>
  )
}

export type ContextMenuItemProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'onSelect'> & {
  hint?: string
  onSelect?: () => void
}

export function ContextMenuItem({
  disabled,
  hint,
  onSelect,
  className,
  children,
  onClick,
  ...props
}: ContextMenuItemProps) {
  return (
    <button
      type="button"
      role="menuitem"
      disabled={disabled}
      aria-disabled={disabled || undefined}
      data-disabled={disabled ? '' : undefined}
      data-slot="context-menu-item"
      className={cn(
        'flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-left text-sm text-fg transition-colors outline-none select-none',
        'hover:bg-surface focus-visible:bg-surface',
        disabled && 'pointer-events-none opacity-50',
        className
      )}
      onClick={(event) => {
        onClick?.(event)
        if (!event.defaultPrevented) onSelect?.()
      }}
      {...props}
    >
      {children}
      {hint && <span className="ml-auto text-xs text-fg-secondary">{hint}</span>}
    </button>
  )
}

export function ContextMenuSeparator({ className }: { className?: string }) {
  return (
    <div
      role="separator"
      className={cn('m-1 h-px bg-line', className)}
    />
  )
}

function useShortcutHint(hotkey: string): string {
  return useMemo(() => formatShortcut(hotkey, isMacosPlatform()), [hotkey])
}

export function ContextMenuCopyItem({ hint }: { hint?: string }) {
  const { t } = useTranslation()
  const context = useContextMenu()
  const shortcutHint = useShortcutHint('Mod+C')
  return (
    <ContextMenuItem disabled={!context.canCopy} hint={hint ?? shortcutHint} onSelect={context.copy}>
      {t('contextMenu.copy')}
    </ContextMenuItem>
  )
}

export function ContextMenuPasteItem({ hint }: { hint?: string }) {
  const { t } = useTranslation()
  const context = useContextMenu()
  const shortcutHint = useShortcutHint('Mod+V')
  return (
    <ContextMenuItem disabled={!context.canPaste} hint={hint ?? shortcutHint} onSelect={context.paste}>
      {t('contextMenu.paste')}
    </ContextMenuItem>
  )
}

export function ContextMenuCutItem({ hint }: { hint?: string }) {
  const { t } = useTranslation()
  const context = useContextMenu()
  const shortcutHint = useShortcutHint('Mod+X')
  return (
    <ContextMenuItem disabled={!context.canCut} hint={hint ?? shortcutHint} onSelect={context.cut}>
      {t('contextMenu.cut')}
    </ContextMenuItem>
  )
}

export function ContextMenuSelectAllItem({ hint }: { hint?: string }) {
  const { t } = useTranslation()
  const context = useContextMenu()
  const shortcutHint = useShortcutHint('Mod+A')
  return (
    <ContextMenuItem disabled={!context.canSelectAll} hint={hint ?? shortcutHint} onSelect={context.selectAll}>
      {t('contextMenu.selectAll')}
    </ContextMenuItem>
  )
}

export type ContextMenuContentProps = {
  children?: ReactNode
  className?: string
}

export function ContextMenuContent({ children, className }: ContextMenuContentProps) {
  const context = useContextMenu()
  const { open, state } = context
  const menuRef = useRef<HTMLDivElement | null>(null)
  const prefersReducedMotion = useReducedMotion()

  useLayoutEffect(() => {
    const menu = menuRef.current
    if (!open || !state || !menu) return
    const rect = menu.getBoundingClientRect()
    let x = state.x
    let y = state.y
    let originX = 'left'
    let originY = 'top'
    if (x + rect.width > window.innerWidth - 8) {
      x = window.innerWidth - rect.width - 8
      originX = 'right'
    }
    if (y + rect.height > window.innerHeight - 8) {
      y = window.innerHeight - rect.height - 8
      originY = 'bottom'
    }
    menu.style.left = `${Math.max(8, x)}px`
    menu.style.top = `${Math.max(8, y)}px`
    menu.style.transformOrigin = `${originX} ${originY}`
    const firstItem = menu.querySelector<HTMLButtonElement>('button[role="menuitem"]:not(:disabled)')
    firstItem?.focus({ preventScroll: true })
  }, [open, state])

  if (!state) return null

  const handleMenuKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    const items = Array.from(
      menuRef.current?.querySelectorAll<HTMLButtonElement>('button[role="menuitem"]') ?? []
    ).filter((item) => !item.disabled)
    if (items.length === 0) return
    const current = items.findIndex((item) => item === document.activeElement)
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      items[(current + 1) % items.length]?.focus()
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      items[(current - 1 + items.length) % items.length]?.focus()
    } else if (event.key === 'Enter') {
      event.preventDefault()
      ;(document.activeElement as HTMLButtonElement | null)?.click()
    }
  }

  return createPortal(
    <LazyMotion features={domAnimation}>
      <AnimatePresence>
        {open && (
          <m.div
            key={state.seq}
            className="fixed inset-0 z-50"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.12, ease: 'easeOut' }}
          >
            <m.div
              ref={menuRef}
              role="menu"
              tabIndex={-1}
              data-context-menu="true"
              data-slot="context-menu-content"
              className={cn(
                'fixed min-w-48 overflow-hidden rounded-md border border-line bg-surface-elevated p-1 text-sm text-fg shadow-menu outline-none',
                className
              )}
              style={{ left: state.x, top: state.y }}
              initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96 }}
              transition={{ duration: 0.12, ease: 'easeOut' }}
              onKeyDown={handleMenuKeyDown}
              onContextMenu={(event) => event.preventDefault()}
            >
              {children ?? (
                <>
                  <ContextMenuCopyItem />
                  <ContextMenuPasteItem />
                  <ContextMenuCutItem />
                  <ContextMenuSeparator />
                  <ContextMenuSelectAllItem />
                </>
              )}
            </m.div>
          </m.div>
        )}
      </AnimatePresence>
    </LazyMotion>,
    document.body
  )
}
