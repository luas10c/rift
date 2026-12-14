import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { ReactComponent as PaletteIcon } from '#/assets/palette.svg'
import { ReactComponent as RefreshIcon } from '#/assets/refresh.svg'
import { ReactComponent as SealCheckIcon } from '#/assets/seal-check.svg'
import { toast } from '#/components/Toaster'
import {
  getActiveThemeIdentifier,
  invalidateThemeColorsCache,
  loadThemeColors,
  resolveThemePreviewPalette,
  THEME_CHANGE_EVENT,
  useThemes,
  type InstalledTheme,
  type ThemeColors
} from '#/theme'
import { cn } from '#/utils/cn'

import { ThemePreview } from './ThemePreview'

export function ThemeCards() {
  const { t } = useTranslation()
  const { themes, loading, refresh, selectTheme } = useThemes()
  const [colorsById, setColorsById] = useState<Record<string, ThemeColors | null>>({})
  const [applyingId, setApplyingId] = useState<string | null>(null)

  const selectedThemeId
    = themes.find((theme) => theme.selected)?.identifier ?? getActiveThemeIdentifier()

  useEffect(() => {
    const handleExtensionChange = () => {
      invalidateThemeColorsCache()
      setColorsById({})
      void refresh()
    }
    const handleThemeChange = () => {
      void refresh()
    }
    window.addEventListener('extension-state-changed', handleExtensionChange)
    window.addEventListener('extension-uninstalled', handleExtensionChange)
    window.addEventListener(THEME_CHANGE_EVENT, handleThemeChange)
    return () => {
      window.removeEventListener('extension-state-changed', handleExtensionChange)
      window.removeEventListener('extension-uninstalled', handleExtensionChange)
      window.removeEventListener(THEME_CHANGE_EVENT, handleThemeChange)
    }
  }, [refresh])

  useEffect(() => {
    if (themes.length === 0) return
    let cancelled = false
    void Promise.all(
      themes.map(async (theme) => {
        const colors = await loadThemeColors(theme.identifier)
        return [theme.identifier, colors] as const
      })
    ).then((entries) => {
      if (cancelled) return
      setColorsById((prev) => {
        const next = { ...prev }
        for (const [id, colors] of entries) {
          next[id] = colors
        }
        return next
      })
    })
    return () => {
      cancelled = true
    }
  }, [themes])

  const handleSelectTheme = async (theme: InstalledTheme) => {
    if (applyingId) return
    if (theme.identifier === selectedThemeId) return
    setApplyingId(theme.identifier)
    try {
      await selectTheme(theme.identifier)
    } catch (error) {
      toast.error(t('themePicker.applyError', 'Não foi possível aplicar o tema.'), {
        description: error instanceof Error ? error.message : String(error)
      })
    } finally {
      setApplyingId(null)
    }
  }

  if (loading && themes.length === 0) {
    return (
      <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-3" aria-hidden="true">
        {[0, 1, 2].map((idx) => (
          <div
            key={idx}
            className="flex flex-col gap-2 rounded-lg border border-(--input-border-color) bg-(--input-background)/60 p-2"
          >
            <div className="h-24 animate-pulse rounded-md bg-(--input-background)" />
            <div className="h-3 w-2/3 animate-pulse rounded bg-(--input-background)" />
          </div>
        ))}
      </div>
    )
  }

  if (themes.length === 0) {
    return (
      <div className="flex flex-col items-center gap-2 rounded-lg border border-dashed border-(--input-border-color) px-4 py-8 text-center">
        <span className="flex size-9 items-center justify-center rounded-full bg-(--input-background) text-text-muted">
          <PaletteIcon className="size-4" aria-hidden="true" />
        </span>
        <p className="text-xs leading-relaxed text-text-muted">
          {t('themePicker.empty', 'Nenhum tema encontrado.')}
        </p>
      </div>
    )
  }

  return (
    <div
      role="radiogroup"
      aria-label={t('settings.sections.theme.legend', 'Tema de cores')}
      className="grid grid-cols-2 gap-2.5 lg:grid-cols-3"
    >
      {themes.map((theme) => {
        const isSelected = theme.selected || theme.identifier === selectedThemeId
        const isApplying = applyingId === theme.identifier
        const displayName = theme.label || theme.name || theme.identifier
        const palette = resolveThemePreviewPalette(colorsById[theme.identifier])

        return (
          <button
            key={theme.identifier}
            type="button"
            role="radio"
            aria-checked={isSelected}
            aria-busy={isApplying || undefined}
            aria-label={displayName}
            disabled={applyingId !== null}
            onClick={() => void handleSelectTheme(theme)}
            className={cn(
              'group flex min-w-0 cursor-pointer flex-col gap-2 rounded-lg border p-2 text-left transition-[border-color,background-color,box-shadow,transform] duration-150 ease-out outline-none focus-visible:ring-2 focus-visible:ring-accent/40 disabled:cursor-wait disabled:opacity-75 motion-safe:hover:-translate-y-px',
              isSelected
                ? 'border-accent bg-(--selection-background)/40 ring-1 ring-accent/40'
                : 'border-(--input-border-color) bg-(--input-background)/60 hover:border-accent/50 hover:bg-(--input-background) hover:shadow-sm'
            )}
          >
            <span className="relative block">
              <ThemePreview palette={palette} />
              {isApplying && (
                <span className="absolute top-1.5 right-1.5 flex size-5 items-center justify-center rounded-full bg-background/80 text-accent backdrop-blur-sm">
                  <RefreshIcon className="size-3 animate-spin" aria-hidden="true" />
                </span>
              )}
              {isSelected && !isApplying && (
                <span className="absolute top-1.5 right-1.5 flex size-5 items-center justify-center rounded-full bg-background/80 backdrop-blur-sm">
                  <SealCheckIcon className="size-3.5 text-accent" aria-hidden="true" />
                </span>
              )}
            </span>

            <div className="flex items-start justify-between gap-1.5 px-0.5">
              <div className="min-w-0">
                <span className="block truncate text-label font-semibold text-(--color-workbench-foreground)">
                  {displayName}
                </span>
                {theme.description && (
                  <p className="mt-0.5 line-clamp-1 text-caption text-text-muted">
                    {theme.description}
                  </p>
                )}
                {isApplying && (
                  <p className="mt-0.5 text-caption font-medium text-accent">
                    {t('common.loading', 'Carregando...')}
                  </p>
                )}
              </div>

              <div className="flex shrink-0 items-center gap-0.5 pt-0.5" aria-hidden="true">
                {(
                  [
                    ['bg', palette.background],
                    ['surface', palette.surface],
                    ['accent', palette.accent],
                    ['fg', palette.foreground]
                  ] as const
                ).map(([token, color]) => (
                  <span
                    key={token}
                    className="size-2.5 rounded-full border border-(--input-border-color)"
                    style={{ backgroundColor: color }}
                  />
                ))}
              </div>
            </div>
          </button>
        )
      })}
    </div>
  )
}
