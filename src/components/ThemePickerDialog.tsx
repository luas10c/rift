import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import * as Dialog from '#/components/Dialog'
import { ReactComponent as CheckIcon } from '#/assets/check.svg'
import { Scrollable } from '#/components/Scrollable'
import { SearchField } from '#/components/SearchField'
import { toast } from '#/components/Toaster'
import {
  getActiveThemeIdentifier,
  previewThemeColors,
  setActiveTheme,
  useThemes,
  type InstalledTheme
} from '#/theme'
import { cn } from '#/utils/cn'

export type ThemePickerDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  onOpenExtensions?: () => void
}

function highlightMatch(text: string, query: string): ReactNode {
  if (!query) return text
  const index = text.toLowerCase().indexOf(query)
  if (index < 0) return text
  return (
    <>
      {text.slice(0, index)}
      <mark className="bg-transparent font-semibold text-accent">
        {text.slice(index, index + query.length)}
      </mark>
      {text.slice(index + query.length)}
    </>
  )
}

export function ThemePickerDialog({
  open,
  onOpenChange,
  onOpenExtensions
}: ThemePickerDialogProps) {
  const { t } = useTranslation()
  const { themes, loading, refresh, selectTheme } = useThemes()
  const [query, setQuery] = useState('')
  const [activeIndex, setActiveIndex] = useState(0)
  const [applyingId, setApplyingId] = useState<string | null>(null)
  const searchRef = useRef<HTMLInputElement | null>(null)
  const optionButtonsRef = useRef<Array<HTMLButtonElement | null>>([])
  const initialThemeRef = useRef<string | null>(null)
  const previewedThemeRef = useRef<string | null>(null)
  const confirmedRef = useRef(false)
  const wasOpenRef = useRef(false)

  const normalizedQuery = query.trim().toLowerCase()

  const filteredThemes = normalizedQuery
    ? themes.filter((theme) => [theme.label, theme.name ?? '', theme.identifier, theme.description ?? '']
        .join(' ')
        .toLowerCase()
        .includes(normalizedQuery))
    : themes

  const selectedThemeId = (themes.find((theme) => theme.selected)?.identifier ?? getActiveThemeIdentifier())

  useEffect(() => {
    const handleExtensionChange = () => {
      void refresh()
    }
    window.addEventListener('extension-state-changed', handleExtensionChange)
    window.addEventListener('extension-uninstalled', handleExtensionChange)
    return () => {
      window.removeEventListener('extension-state-changed', handleExtensionChange)
      window.removeEventListener('extension-uninstalled', handleExtensionChange)
    }
  }, [refresh])

  useEffect(() => {
    if (open && !wasOpenRef.current) {
      wasOpenRef.current = true
      confirmedRef.current = false
      previewedThemeRef.current = null
      initialThemeRef.current = getActiveThemeIdentifier()
      void refresh().then((latest) => {
        const list = latest ?? themes
        const idx = list.findIndex((item) => item.selected)
        setActiveIndex(idx >= 0 ? idx : 0)
      })
      requestAnimationFrame(() => searchRef.current?.focus())
    } else if (!open && wasOpenRef.current) {
      wasOpenRef.current = false
      const initial = initialThemeRef.current
      const previewed = previewedThemeRef.current
      if (!confirmedRef.current && initial && previewed && previewed !== initial) {
        setActiveTheme(initial)
        void previewThemeColors(initial).catch(() => {})
      }
      previewedThemeRef.current = null
      initialThemeRef.current = null
      setQuery('')
      setActiveIndex(0)
    }
  }, [open, refresh, themes])

  const clampedActiveIndex = filteredThemes.length === 0
    ? -1
    : Math.min(Math.max(activeIndex, 0), filteredThemes.length - 1)

  const previewAtIndex = (index: number) => {
    const target = filteredThemes[index]
    if (!target) return
    previewedThemeRef.current = target.identifier
    void previewThemeColors(target.identifier).catch(() => {})
    optionButtonsRef.current[index]?.scrollIntoView({ block: 'nearest' })
  }

  const handleConfirmTheme = async (theme: InstalledTheme) => {
    if (applyingId) return
    setApplyingId(theme.identifier)
    confirmedRef.current = true
    try {
      await selectTheme(theme.identifier)
      onOpenChange(false)
    } catch (error) {
      confirmedRef.current = false
      const initial = initialThemeRef.current
      if (initial) {
        setActiveTheme(initial)
        void previewThemeColors(initial).catch(() => {})
      }
      toast.error(t('themePicker.applyError', 'Não foi possível aplicar o tema.'), {
        description: error instanceof Error ? error.message : String(error)
      })
    } finally {
      setApplyingId(null)
    }
  }

  const handleKeyDown = (event: React.KeyboardEvent) => {
    if (filteredThemes.length === 0) return

    if (event.key === 'ArrowDown') {
      event.preventDefault()
      const next = (clampedActiveIndex + 1) % filteredThemes.length
      setActiveIndex(next)
      previewAtIndex(next)
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      const next = (clampedActiveIndex - 1 + filteredThemes.length) % filteredThemes.length
      setActiveIndex(next)
      previewAtIndex(next)
    } else if (event.key === 'Home') {
      event.preventDefault()
      setActiveIndex(0)
      previewAtIndex(0)
    } else if (event.key === 'End') {
      event.preventDefault()
      const last = filteredThemes.length - 1
      setActiveIndex(last)
      previewAtIndex(last)
    } else if (event.key === 'Enter') {
      const target = filteredThemes[clampedActiveIndex]
      if (target) {
        event.preventDefault()
        void handleConfirmTheme(target)
      }
    }
  }

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Overlay />
      <Dialog.Content
        anchor="top"
        className="max-w-lg overflow-hidden bg-card p-0 shadow-(--shadow-panel)"
      >
        <Dialog.Title className="sr-only">
          {t('themePicker.title', 'Tema de Cores')}
        </Dialog.Title>
        <Dialog.Description className="sr-only">
          {t('themePicker.description', 'Selecione um tema de cores para a interface.')}
        </Dialog.Description>

        <div onKeyDown={handleKeyDown} className="flex flex-col">
          <div className="border-b border-(--input-border-color) p-2.5">
            <SearchField
              ref={searchRef}
              value={query}
              onValueChange={(next) => {
                setQuery(next)
                setActiveIndex(0)
              }}
              onClear={() => {
                setQuery('')
                setActiveIndex(0)
              }}
              placeholder={t('themePicker.searchPlaceholder', 'Selecione o tema de cores...')}
              aria-label={t('themePicker.searchLabel', 'Filtrar temas de cores')}
              size="sm"
            />
          </div>

          <Scrollable
            orientation="vertical"
            aria-label={t('themePicker.listLabel', 'Temas disponíveis')}
            className="max-h-72"
          >
            <div
              role="listbox"
              aria-label={t('themePicker.listLabel', 'Temas disponíveis')}
              className="flex flex-col gap-0.5 p-1.5"
            >
              {loading && themes.length === 0
                ? (
                    <div className="px-3 py-6 text-center text-xs text-text-muted">
                      {t('common.loading', 'Carregando...')}
                    </div>
                  )
                : filteredThemes.length === 0
                  ? (
                      <div className="px-3 py-6 text-center text-xs text-text-muted">
                        {t('themePicker.empty', 'Nenhum tema encontrado.')}
                      </div>
                    )
                  : filteredThemes.map((theme, index) => {
                      const isCurrent = theme.selected || theme.identifier === selectedThemeId
                      const isActive = index === clampedActiveIndex
                      const displayName = theme.label || theme.name || theme.identifier

                      return (
                        <button
                          key={theme.identifier}
                          ref={(node) => {
                            optionButtonsRef.current[index] = node
                          }}
                          type="button"
                          role="option"
                          aria-label={displayName}
                          aria-selected={isCurrent}
                          data-active={isActive ? 'true' : 'false'}
                          disabled={applyingId !== null}
                          onMouseEnter={() => setActiveIndex(index)}
                          onClick={() => void handleConfirmTheme(theme)}
                          className={cn(
                            'flex w-full cursor-pointer items-center justify-between gap-3 rounded-md px-3 py-2 text-left transition-colors outline-none',
                            isActive
                              ? 'bg-(--button-secondary-hover-background) text-(--color-workbench-foreground)'
                              : 'text-(--color-workbench-foreground) hover:bg-(--button-secondary-hover-background)'
                          )}
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2">
                              <span className="truncate text-body font-medium">
                                {highlightMatch(displayName, normalizedQuery)}
                              </span>
                              {isCurrent && (
                                <span className="shrink-0 rounded bg-accent/15 px-1.5 py-0.5 text-micro font-semibold text-accent">
                                  {t('themePicker.current', 'Atual')}
                                </span>
                              )}
                            </div>
                            <p className="truncate font-mono text-caption text-text-muted">
                              {highlightMatch(theme.identifier, normalizedQuery)}
                            </p>
                          </div>

                          <CheckIcon
                            className={cn(
                              'size-4 shrink-0 text-accent transition-opacity',
                              isCurrent ? 'opacity-100' : 'opacity-0'
                            )}
                          />
                        </button>
                      )
                    })}
            </div>
          </Scrollable>

          <div className="flex items-center justify-between gap-3 border-t border-(--input-border-color) bg-(--color-workbench-background)/60 px-3 py-2 text-caption text-text-muted">
            <div className="flex items-center gap-3">
              <span>
                <kbd className="font-mono text-(--color-workbench-foreground)">↑↓</kbd>
                {' '}
                {t('themePicker.hintNavigate', 'navegar')}
              </span>
              <span>
                <kbd className="font-mono text-(--color-workbench-foreground)">Enter</kbd>
                {' '}
                {t('themePicker.hintApply', 'aplicar')}
              </span>
              <span>
                <kbd className="font-mono text-(--color-workbench-foreground)">Esc</kbd>
                {' '}
                {t('themePicker.hintCancel', 'cancelar')}
              </span>
            </div>

            {onOpenExtensions && (
              <button
                type="button"
                onClick={() => {
                  onOpenChange(false)
                  onOpenExtensions()
                }}
                className="cursor-pointer rounded px-1.5 py-0.5 font-medium text-accent transition-colors outline-none hover:underline focus-visible:ring-2 focus-visible:ring-(--focus-ring-color)"
              >
                {t('themePicker.browseMore', 'Mais temas em Extensões...')}
              </button>
            )}
          </div>
        </div>
      </Dialog.Content>
    </Dialog.Root>
  )
}
