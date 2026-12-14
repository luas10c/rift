import type { ThemePreviewPalette } from '#/theme'
import { cn } from '#/utils/cn'

export type ThemePreviewProps = {
  palette: ThemePreviewPalette
  className?: string
}

/**
 * Miniature Explorer-page skeleton rendered in an isolated palette so every
 * theme card previews how the workspace, search bar, recents list, drafts
 * sidebar, and status bar will look before applying the theme.
 */
export function ThemePreview({ palette, className }: ThemePreviewProps) {
  return (
    <div
      aria-hidden="true"
      data-testid="theme-preview"
      className={cn(
        'flex h-24 w-full flex-col overflow-hidden rounded-md border select-none',
        className
      )}
      style={{
        backgroundColor: palette.background,
        borderColor: palette.border
      }}
    >
      <div
        className="flex h-3 shrink-0 items-center justify-between border-b px-1.5"
        style={{
          backgroundColor: palette.statusBarBackground,
          borderColor: palette.border
        }}
      >
        <div className="flex items-center gap-1">
          <span className="size-1 rounded-full" style={{ backgroundColor: palette.accent }} />
          <span className="h-0.5 w-6 rounded-full opacity-50" style={{ backgroundColor: palette.foreground }} />
        </div>
        <div className="flex items-center gap-0.5">
          <span className="size-1 rounded-full opacity-35" style={{ backgroundColor: palette.muted }} />
          <span className="size-1 rounded-full opacity-35" style={{ backgroundColor: palette.muted }} />
        </div>
      </div>

      <div className="flex min-h-0 flex-1">
        <div
          className="flex w-3.5 shrink-0 flex-col items-center gap-1 border-r py-1.5"
          style={{
            backgroundColor: palette.surface,
            borderColor: palette.border
          }}
        >
          <span className="size-1.5 rounded-[2px]" style={{ backgroundColor: palette.accent }} />
          <span className="size-1.5 rounded-[2px] opacity-35" style={{ backgroundColor: palette.muted }} />
          <span className="size-1.5 rounded-[2px] opacity-35" style={{ backgroundColor: palette.muted }} />
        </div>

        <div className="flex min-w-0 flex-1 flex-col gap-1 p-1.5">
          <div className="flex items-center justify-between gap-1">
            <span className="h-1 w-10 rounded-full" style={{ backgroundColor: palette.foreground }} />
            <div className="flex items-center gap-0.5">
              {[0, 1].map((pill) => (
                <span
                  key={pill}
                  className="flex h-2 items-center gap-0.5 rounded-xs border px-0.5"
                  style={{
                    backgroundColor: palette.surface,
                    borderColor: palette.border
                  }}
                >
                  <span className="size-1 rounded-full" style={{ backgroundColor: palette.accent }} />
                  <span className="h-0.5 w-2 rounded-full opacity-60" style={{ backgroundColor: palette.foreground }} />
                </span>
              ))}
            </div>
          </div>

          <div
            className="flex items-center gap-1 rounded border p-1"
            style={{
              backgroundColor: palette.surface,
              borderColor: palette.border
            }}
          >
            <div
              className="h-2.5 w-6 shrink-0 rounded-xs border"
              style={{
                backgroundColor: palette.inputBackground,
                borderColor: palette.border
              }}
            />
            <div
              className="flex h-2.5 min-w-0 flex-1 items-center rounded-xs border px-1"
              style={{
                backgroundColor: palette.inputBackground,
                borderColor: palette.border
              }}
            >
              <span className="h-0.5 w-8 rounded-full opacity-45" style={{ backgroundColor: palette.muted }} />
            </div>
            <div
              className="flex h-2.5 w-5 shrink-0 items-center justify-center rounded-xs"
              style={{ backgroundColor: palette.accent }}
            >
              <span className="h-0.5 w-2.5 rounded-full" style={{ backgroundColor: palette.accentForeground }} />
            </div>
          </div>

          <div
            className="flex min-h-0 flex-1 flex-col gap-0.5 rounded border p-1"
            style={{
              backgroundColor: palette.surface,
              borderColor: palette.border
            }}
          >
            {[0, 1, 2].map((row) => (
              <div
                key={row}
                className="flex items-center gap-1 rounded-xs px-1 py-0.5"
                style={{
                  backgroundColor: row === 0 ? palette.selectionBackground : 'transparent'
                }}
              >
                <span
                  className="size-2 shrink-0 rounded-[2px] border"
                  style={{
                    backgroundColor: palette.inputBackground,
                    borderColor: row === 0 ? palette.accent : palette.border
                  }}
                />
                <span
                  className="h-0.5 rounded-full"
                  style={{
                    width: row === 0 ? '62%' : row === 1 ? '48%' : '55%',
                    backgroundColor: palette.foreground,
                    opacity: row === 0 ? 0.95 : 0.65
                  }}
                />
              </div>
            ))}
          </div>
        </div>

        <div
          className="flex w-11 shrink-0 flex-col gap-1 border-l p-1.5"
          style={{
            backgroundColor: palette.background,
            borderColor: palette.border
          }}
        >
          <div className="flex items-center justify-between">
            <span className="h-0.5 w-4 rounded-full opacity-65" style={{ backgroundColor: palette.foreground }} />
            <span className="size-1 rounded-full" style={{ backgroundColor: palette.accent }} />
          </div>
          {[0, 1].map((draft) => (
            <div
              key={draft}
              className="flex flex-col gap-0.5 rounded-xs border p-1"
              style={{
                backgroundColor: palette.surface,
                borderColor: palette.border
              }}
            >
              <span className="h-0.5 w-5 rounded-full opacity-80" style={{ backgroundColor: palette.foreground }} />
              <span className="h-0.5 w-3.5 rounded-full opacity-45" style={{ backgroundColor: palette.muted }} />
            </div>
          ))}
        </div>
      </div>

      <div
        className="flex h-2.5 shrink-0 items-center justify-between border-t px-1.5"
        style={{
          backgroundColor: palette.statusBarBackground,
          borderColor: palette.statusBarBorder
        }}
      >
        <div className="flex items-center gap-1">
          <span className="size-1 rounded-full" style={{ backgroundColor: palette.accent }} />
          <span className="h-0.5 w-7 rounded-full opacity-55" style={{ backgroundColor: palette.muted }} />
        </div>
        <span className="h-0.5 w-4 rounded-full opacity-45" style={{ backgroundColor: palette.muted }} />
      </div>
    </div>
  )
}
