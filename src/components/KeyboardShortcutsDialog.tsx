import {
  resolvePlatformHotkey,
  useAppHotkeyList,
  useCustomHotkeys,
  useFormatForDisplay,
  useHotkeyRecorder,
  type AppHotkeyBinding,
  type RegisteredAppHotkeyListItem
} from '@tanstack/react-hotkeys'
import {
  AnimatePresence,
  domAnimation,
  LazyMotion,
  m,
  useReducedMotion,
  type Transition
} from 'motion/react'
import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { ReactComponent as PlusIcon } from '#/assets/plus.svg'
import { ReactComponent as ResetIcon } from '#/assets/clock-counter-clockwise.svg'
import { ReactComponent as XIcon } from '#/assets/x.svg'
import { Button } from '#/components/Button'
import * as Dialog from '#/components/Dialog'
import { Scrollable } from '#/components/Scrollable'
import { SearchField } from '#/components/SearchField'

export type KeyboardShortcutsDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
}

type FormatForDisplay = ReturnType<typeof useFormatForDisplay>

const CAPTURE_SPRING: Transition = { type: 'spring', bounce: 0, duration: 0.2 }
const OVERLAY_FADE: Transition = { duration: 0.14, ease: 'easeOut' }
const FEEDBACK_SPRING: Transition = { type: 'spring', bounce: 0, duration: 0.2 }
const REDUCED_MOTION: Transition = { duration: 0.1, ease: 'linear' }

function formatHotkey(formatForDisplay: FormatForDisplay, hotkey: AppHotkeyBinding): string {
  const resolved = resolvePlatformHotkey(hotkey)
  if (resolved === null) return ''
  return formatForDisplay(resolved)
}

function splitHotkeyParts(label: string): string[] {
  if (label.includes('+')) {
    return label.split('+').map((part) => part.trim()).filter(Boolean)
  }
  const macMatch = label.match(/^([⌘⇧⌥⌃]+)(.+)$/)
  if (macMatch) {
    return [...Array.from(macMatch[1]), macMatch[2].trim()].filter(Boolean)
  }
  return [label]
}

function KeycapBinding({
  label,
  highlighted = false,
  size = 'sm'
}: {
  label: string
  highlighted?: boolean
  size?: 'sm' | 'md'
}) {
  const parts = splitHotkeyParts(label)
  const keycapSize = size === 'md'
    ? 'min-w-8 px-2.5 py-1.5 text-sm'
    : 'min-w-5 px-1.5 py-0.5 text-xs'
  const keycapClass = highlighted
    ? 'border-accent/60 border-b-accent bg-accent/15 text-(--color-workbench-foreground)'
    : 'border-(--input-border-color) border-b-text-muted/35 bg-(--input-background) text-(--color-workbench-foreground)'

  if (parts.length <= 1) {
    return (
      <kbd className={`inline-flex items-center justify-center rounded-md border border-b-2 font-mono leading-none transition-colors ${keycapSize} ${keycapClass}`}>
        {label}
      </kbd>
    )
  }

  return (
    <span className="inline-flex items-center gap-1 font-mono leading-none">
      <span className="sr-only">{label}</span>
      {parts.map((part, index) => (
        // eslint-disable-next-line @eslint-react/no-array-index-key -- keycap tokens are ordered and may repeat (e.g. Ctrl+Ctrl)
        <span key={`${part}-${index}`} aria-hidden="true" className="inline-flex items-center gap-1">
          {index > 0 && <span className="text-micro text-text-muted">+</span>}
          <kbd className={`inline-flex items-center justify-center rounded-md border border-b-2 transition-colors ${keycapSize} ${keycapClass}`}>
            {part}
          </kbd>
        </span>
      ))}
    </span>
  )
}

function CaptureModal({
  item,
  formatForDisplay,
  onClose,
  onSaved
}: {
  item: RegisteredAppHotkeyListItem
  formatForDisplay: FormatForDisplay
  onClose: () => void
  onSaved: (id: string) => void
}) {
  const { t } = useTranslation()
  const prefersReducedMotion = useReducedMotion()
  const { setCustomHotkey, resetCustomHotkey, findConflicts } = useCustomHotkeys()
  const { appHotkey } = item
  const [conflict, setConflict] = useState<string | null>(null)

  const formatConflict = (conflicts: ReturnType<typeof findConflicts>) =>
    t('keyboardShortcuts.conflict', {
      names: conflicts
        .map((other) => t(`keyboardShortcuts.commands.${other.id}`, { defaultValue: other.meta?.name ?? other.id }))
        .join(', ')
    })

  const recorder = useHotkeyRecorder({
    maxSteps: 1,
    validate: (hotkey, context) => {
      const conflicts = findConflicts(appHotkey.id, hotkey, context)
      if (conflicts.length === 0) {
        setConflict(null)
        return true
      }
      const message = formatConflict(conflicts)
      setConflict(message)
      return message
    },
    onRecord: (hotkey, context) => {
      const conflicts = setCustomHotkey(appHotkey.id, hotkey, context)
      if (conflicts.length > 0) {
        setConflict(formatConflict(conflicts))
        return
      }
      onSaved(appHotkey.id)
      onClose()
    },
    onClear: () => {
      resetCustomHotkey(appHotkey.id)
      setConflict(null)
      onClose()
    },
    onCancel: () => {
      setConflict(null)
      onClose()
    }
  })

  const startCapture = useEffectEvent(() => {
    recorder.startRecording()
  })

  const cancelCapture = useEffectEvent(() => {
    recorder.cancelRecording()
  })

  useEffect(() => {
    startCapture()
    return () => cancelCapture()
  }, [])

  const commandName = t(`keyboardShortcuts.commands.${appHotkey.id}`, {
    defaultValue: appHotkey.meta?.name ?? appHotkey.id
  })
  const liveLabel = recorder.recordedHotkey ? formatForDisplay(recorder.recordedHotkey) : ''

  return (
    <m.div
      key="capture-overlay"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={prefersReducedMotion ? REDUCED_MOTION : OVERLAY_FADE}
      className="fixed inset-0 z-30 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
      onPointerDown={(event) => {
        if (event.target === event.currentTarget) {
          recorder.cancelRecording()
          onClose()
        }
      }}
    >
      <m.div
        role="dialog"
        aria-modal="true"
        aria-label={commandName}
        initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: 8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.97, y: 4 }}
        transition={prefersReducedMotion ? REDUCED_MOTION : CAPTURE_SPRING}
        className="flex w-full max-w-md flex-col gap-4 rounded-xl border border-(--input-border-color) bg-card p-5 shadow-(--shadow-panel)"
      >
        <div className="flex flex-col gap-1">
          <h3 className="text-base font-semibold text-(--color-workbench-foreground)">
            {commandName}
          </h3>
          <p className="text-xs text-text-muted">
            {t('keyboardShortcuts.recordingHint')}
          </p>
        </div>

        <div className="flex min-h-20 flex-col items-center justify-center gap-2 rounded-lg border border-accent/40 bg-accent/5 px-4 py-5">
          {liveLabel
            ? <KeycapBinding label={liveLabel} highlighted size="md" />
            : (
                <m.span
                  animate={prefersReducedMotion ? { opacity: 1 } : { opacity: [1, 0.55, 1] }}
                  transition={prefersReducedMotion ? REDUCED_MOTION : { duration: 1.2, repeat: Infinity, ease: 'easeInOut' }}
                  className="font-mono text-sm text-(--color-workbench-foreground)"
                >
                  {t('keyboardShortcuts.recording')}
                </m.span>
              )}
        </div>

        <AnimatePresence initial={false}>
          {conflict && (
            <m.p
              key="capture-conflict"
              role="alert"
              initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -4 }}
              transition={prefersReducedMotion ? REDUCED_MOTION : FEEDBACK_SPRING}
              className="text-center text-xs text-red-400"
            >
              {conflict}
            </m.p>
          )}
        </AnimatePresence>

        <div className="flex justify-end gap-2">
          <Button
            type="button"
            size="sm"
            variant="secondary"
            onClick={() => {
              recorder.cancelRecording()
              onClose()
            }}
          >
            {t('common.cancel')}
          </Button>
        </div>
      </m.div>
    </m.div>
  )
}

function ShortcutRow({
  item,
  formatForDisplay,
  justSaved,
  onStartCapture
}: {
  item: RegisteredAppHotkeyListItem
  formatForDisplay: FormatForDisplay
  justSaved: boolean
  onStartCapture: (item: RegisteredAppHotkeyListItem) => void
}) {
  const { t } = useTranslation()
  const prefersReducedMotion = useReducedMotion()
  const { resetCustomHotkey } = useCustomHotkeys()
  const { appHotkey, isCustom } = item

  const name = t(`keyboardShortcuts.commands.${appHotkey.id}`, { defaultValue: appHotkey.meta?.name ?? appHotkey.id })
  const currentLabel = formatHotkey(formatForDisplay, appHotkey.hotkey)
  const defaultLabel = formatHotkey(formatForDisplay, appHotkey.defaultHotkey)

  return (
    <div
      data-custom={isCustom ? '' : undefined}
      className={`group flex min-h-10 items-center gap-3 border-b border-(--input-border-color)/50 px-4 py-1.5 transition-colors last:border-b-0 ${
        justSaved
          ? 'bg-accent/10'
          : 'hover:bg-(--button-ghost-hover-background)/60'
      }`}
    >
      <div className="flex min-w-0 flex-1 items-center gap-2">
        <span className="truncate text-sm text-(--color-workbench-foreground)">{name}</span>
        {isCustom && (
          <span
            aria-hidden="true"
            className="size-1.5 shrink-0 rounded-full bg-accent"
          />
        )}
        {isCustom && defaultLabel && (
          <span className="hidden truncate text-xs text-text-muted sm:inline">
            {t('keyboardShortcuts.defaultValue', { value: defaultLabel })}
          </span>
        )}
      </div>

      <div className="flex w-40 shrink-0 items-center justify-end">
        <m.button
          type="button"
          onClick={() => onStartCapture(item)}
          animate={justSaved && !prefersReducedMotion ? { scale: [0.94, 1] } : { scale: 1 }}
          transition={justSaved && !prefersReducedMotion ? FEEDBACK_SPRING : REDUCED_MOTION}
          className="flex min-h-7 items-center justify-end rounded-md px-1.5 py-0.5 text-xs transition-colors hover:bg-(--button-ghost-hover-background) active:scale-97"
        >
          {currentLabel
            ? <KeycapBinding label={currentLabel} highlighted={justSaved} />
            : <span className="text-text-muted">{t('keyboardShortcuts.unassigned')}</span>}
        </m.button>
      </div>

      <div
        className={`flex w-24 shrink-0 items-center justify-end gap-0.5 transition-opacity duration-100 ${
          isCustom ? 'opacity-100' : 'opacity-0 group-focus-within:opacity-100 group-hover:opacity-100'
        }`}
      >
        <Button
          type="button"
          size="sm"
          variant="ghost"
          title={t('keyboardShortcuts.addKeybinding')}
          aria-label={t('keyboardShortcuts.addKeybinding')}
          onClick={() => onStartCapture(item)}
          className="size-7 p-0 text-text-muted hover:text-(--color-workbench-foreground)"
        >
          <PlusIcon aria-hidden="true" className="size-3.5" />
        </Button>

        <Button
          type="button"
          size="sm"
          variant="ghost"
          title={t('keyboardShortcuts.remove')}
          aria-label={t('keyboardShortcuts.remove')}
          disabled={!isCustom}
          onClick={() => resetCustomHotkey(appHotkey.id)}
          className="size-7 p-0 text-text-muted hover:text-(--color-workbench-foreground)"
        >
          <XIcon aria-hidden="true" className="size-3.5" />
        </Button>

        <Button
          type="button"
          size="sm"
          variant="ghost"
          title={t('keyboardShortcuts.reset')}
          aria-label={t('keyboardShortcuts.reset')}
          disabled={!isCustom}
          onClick={() => resetCustomHotkey(appHotkey.id)}
          className="size-7 p-0 text-text-muted hover:text-(--color-workbench-foreground)"
        >
          <ResetIcon aria-hidden="true" className="size-3.5" />
        </Button>
      </div>
    </div>
  )
}

export function KeyboardShortcutsDialog({ open, onOpenChange }: KeyboardShortcutsDialogProps) {
  const { t } = useTranslation()
  const prefersReducedMotion = useReducedMotion()
  const list = useAppHotkeyList()
  const { resetCustomHotkeys } = useCustomHotkeys()
  const formatForDisplay = useFormatForDisplay()
  const [query, setQuery] = useState('')
  const [captureTarget, setCaptureTarget] = useState<RegisteredAppHotkeyListItem | null>(null)
  const [justSavedId, setJustSavedId] = useState<string | null>(null)
  const savedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const hasCustomHotkeys = list.some((item) => item.isCustom)

  useEffect(() => {
    return () => {
      if (savedTimerRef.current) clearTimeout(savedTimerRef.current)
    }
  }, [])

  const handleSaved = (id: string) => {
    if (savedTimerRef.current) clearTimeout(savedTimerRef.current)
    setJustSavedId(id)
    savedTimerRef.current = setTimeout(() => setJustSavedId(null), 1200)
  }

  const q = query.trim().toLowerCase()
  const filtered = q
    ? list.filter(({ appHotkey }) => {
        const name = t(`keyboardShortcuts.commands.${appHotkey.id}`, { defaultValue: appHotkey.meta?.name ?? appHotkey.id })
        const group = appHotkey.meta?.group
          ? t(`keyboardShortcuts.groups.${appHotkey.meta.group}`, { defaultValue: appHotkey.meta.group })
          : ''
        const keybinding = formatHotkey(formatForDisplay, appHotkey.hotkey)
        const defaultKeybinding = formatHotkey(formatForDisplay, appHotkey.defaultHotkey)
        return [name, group, keybinding, defaultKeybinding, appHotkey.id]
          .some((value) => value.toLowerCase().includes(q))
      })
    : list

  const map = new Map<string, RegisteredAppHotkeyListItem[]>()
  for (const item of filtered) {
    const key = item.appHotkey.meta?.group ?? 'other'
    const bucket = map.get(key)
    if (bucket) bucket.push(item)
    else map.set(key, [item])
  }
  const groups = Array.from(map.entries())

  return (
    <Dialog.Root
      open={open}
      onOpenChange={(next) => {
        if (!next) setCaptureTarget(null)
        onOpenChange(next)
      }}
    >
      <Dialog.Overlay />
      <Dialog.Content
        anchor="top"
        className="flex h-[min(76vh,680px)] max-h-[calc(88vh-1.5rem)] max-w-3xl flex-col overflow-hidden bg-card p-0 shadow-(--shadow-panel)"
      >
        <Dialog.Title className="sr-only">{t('keyboardShortcuts.title')}</Dialog.Title>
        <Dialog.Description className="sr-only">{t('keyboardShortcuts.subtitle')}</Dialog.Description>

        <header className="flex shrink-0 flex-wrap items-start justify-between gap-3 border-b border-(--input-border-color) p-4">
          <div className="flex flex-col gap-1">
            <span className="text-lg font-semibold text-(--color-workbench-foreground)">
              {t('keyboardShortcuts.title')}
            </span>
            <span className="text-sm text-text-muted">{t('keyboardShortcuts.subtitle')}</span>
          </div>
          <Button
            type="button"
            size="sm"
            variant="secondary"
            disabled={!hasCustomHotkeys}
            onClick={() => resetCustomHotkeys()}
          >
            {t('keyboardShortcuts.resetAll')}
          </Button>
        </header>

        <div className="shrink-0 border-b border-(--input-border-color) p-3">
          <SearchField
            value={query}
            onValueChange={setQuery}
            placeholder={t('keyboardShortcuts.searchPlaceholder')}
            aria-label={t('keyboardShortcuts.searchLabel')}
            className="w-full"
          />
        </div>

        <div
          aria-hidden="true"
          className="flex shrink-0 items-center gap-3 border-b border-(--input-border-color) bg-(--input-background)/40 px-4 py-1.5 text-micro font-semibold tracking-wider text-text-muted uppercase"
        >
          <span className="min-w-0 flex-1">{t('keyboardShortcuts.columns.command')}</span>
          <span className="w-40 shrink-0 text-right">{t('keyboardShortcuts.columns.keybinding')}</span>
          <span className="w-24 shrink-0" />
        </div>

        <LazyMotion features={domAnimation}>
          <Scrollable className="min-h-0 flex-1 overflow-hidden" orientation="vertical">
            <div className="flex flex-col pb-2">
              <AnimatePresence initial={false}>
                {groups.length === 0 && (
                  <m.p
                    key="no-results"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={prefersReducedMotion ? REDUCED_MOTION : FEEDBACK_SPRING}
                    className="px-4 py-8 text-center text-sm text-text-muted"
                  >
                    {t('keyboardShortcuts.noResults')}
                  </m.p>
                )}
              </AnimatePresence>

              {groups.map(([group, items]) => (
                <section key={group} className="flex flex-col">
                  <h2 className="border-b border-(--input-border-color)/50 bg-(--input-background)/25 px-4 py-1.5 text-micro font-semibold tracking-wider text-text-muted uppercase">
                    {t(`keyboardShortcuts.groups.${group}`, { defaultValue: group })}
                  </h2>
                  <div className="flex flex-col">
                    {items.map((item) => (
                      <ShortcutRow
                        key={item.appHotkey.id}
                        item={item}
                        formatForDisplay={formatForDisplay}
                        justSaved={justSavedId === item.appHotkey.id}
                        onStartCapture={setCaptureTarget}
                      />
                    ))}
                  </div>
                </section>
              ))}
            </div>
          </Scrollable>

          <AnimatePresence>
            {captureTarget && (
              <CaptureModal
                item={captureTarget}
                formatForDisplay={formatForDisplay}
                onClose={() => setCaptureTarget(null)}
                onSaved={handleSaved}
              />
            )}
          </AnimatePresence>
        </LazyMotion>
      </Dialog.Content>
    </Dialog.Root>
  )
}
