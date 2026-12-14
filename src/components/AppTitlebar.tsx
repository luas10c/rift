import { Suspense, lazy, useEffect, useState } from 'react'
import { useNavigate, useRouterState } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'
import { getCurrentWindow } from '@tauri-apps/api/window'
import { platform } from '@tauri-apps/plugin-os'
import { exit } from '@tauri-apps/plugin-process'

import { ReactComponent as LogoMinimal } from '#/assets/logo-minimal.svg'
import { ReactComponent as ChevronLeftIcon } from '#/assets/chevron-left.svg'
const AboutDialog = lazy(() =>
  import('#/components/AboutDialog').then((m) => ({ default: m.AboutDialog })))
import { Menubar } from '#/components/Menubar'
import { WindowControls } from '#/components/WindowControls'
import { cn } from '#/utils/cn'

const currentWindow = getCurrentWindow()

const menuContentClassName
  = 'z-50 min-w-52 rounded-lg border border-(--input-border-color) bg-(--input-background) p-1 shadow-(--shadow-menu)'

const menubarTriggerClassName
  = 'h-6 rounded-md px-2 text-xs font-medium text-text-muted transition-colors'

function screenNameForPath(
  path: string,
  t: (key: string) => string
): string {
  if (path === '/') return t('titlebar.screens.home')
  if (path.startsWith('/connections/new')) return t('titlebar.screens.connections')
  if (path.startsWith('/connections')) return t('titlebar.screens.connections')
  if (path.startsWith('/extensions')) return t('titlebar.screens.extensions')
  if (path.startsWith('/settings')) return t('titlebar.screens.settings')
  if (path.startsWith('/history')) return t('activityBar.history')
  if (path.startsWith('/creatures')) return t('titlebar.screens.creatures')
  if (path.startsWith('/items')) return t('titlebar.screens.items')
  if (path.startsWith('/quests')) return t('titlebar.screens.quests')
  if (path.startsWith('/gameobjects')) return t('titlebar.screens.gameobjects')
  if (path.startsWith('/smartai')) return t('titlebar.screens.smartai')
  if (path.startsWith('/gossip')) return t('titlebar.screens.gossip')
  if (path.startsWith('/waypoints')) return t('titlebar.screens.waypoints')
  if (path.startsWith('/conditions')) return t('titlebar.screens.conditions')
  return t('titlebar.screens.home')
}

export type AppTitlebarProps = {
  mode?: 'launcher' | 'workspace'
  onSwitchConnection?: () => void
  onDisconnect?: () => void
  onQuit?: () => void
  onOpenDonation?: () => void
  className?: string
}

export function AppTitlebar({
  mode = 'workspace',
  onSwitchConnection,
  onDisconnect,
  onQuit,
  onOpenDonation,
  className
}: AppTitlebarProps) {
  const navigate = useNavigate()
  const currentPath = useRouterState({ select: (s) => s.location.pathname })
  const { t } = useTranslation()
  const [isWindowFocused, setIsWindowFocused] = useState(true)
  const [aboutOpen, setAboutOpen] = useState(false)

  useEffect(() => {
    let unlisten: (() => void) | undefined
    let disposed = false

    currentWindow
      .onFocusChanged(({ payload }) => {
        setIsWindowFocused(Boolean(payload))
      })
      .then((fn) => {
        if (disposed) fn?.()
        else unlisten = fn
      })
      .catch(console.error)

    return () => {
      disposed = true
      unlisten?.()
    }
  }, [])

  const isMacos = platform() === 'macos'
  const modShiftShortcut = (key: string) => (isMacos ? `⇧⌘${key}` : `Ctrl+Shift+${key}`)
  const modShortcut = (key: string) => (isMacos ? `⌘${key}` : `Ctrl+${key}`)
  const isLauncher = mode === 'launcher'
  const onExtensionsRoute = currentPath.startsWith('/extensions')

  const toggleNavigate = (to: string) => {
    const isSameRoute = currentPath === to
    navigate({ to: isSameRoute ? '/' : to })
  }

  const toggleFullscreen = async () => {
    const isFullscreen = await currentWindow.isFullscreen()
    await currentWindow.setFullscreen(!isFullscreen)
  }

  return (
    <div
      data-tauri-drag-region
      data-testid="app-titlebar"
      className={cn(
        'relative z-(--z-titlebar) flex h-(--app-titlebar-height) w-full shrink-0 items-center justify-between border-b border-(--input-border-color) bg-(--color-workbench-background) select-none',
        className
      )}
    >
      <div
        data-tauri-drag-region
        data-testid="app-titlebar-left"
        className={cn(
          'flex h-full min-w-0 items-center gap-3 pr-2 pl-3 transition-opacity duration-200',
          !isWindowFocused && 'opacity-60'
        )}
      >

        <div data-tauri-drag-region className="flex shrink-0 cursor-default items-center px-1.5">
          <LogoMinimal className="size-4.5 text-accent" aria-label={t('titlebar.brand')} />
        </div>

        <span aria-hidden="true" className="h-4 w-px shrink-0 bg-(--input-border-color)" />

        <div
          data-tauri-drag-region
          className="flex min-w-0 cursor-default items-center gap-1.5 text-xs"
        >
          <span className="truncate">
            <span className="text-text-muted/70">{t('titlebar.brand')}</span>
            <span aria-hidden="true" className="px-1.5 text-text-muted/40">/</span>
            <span className="font-medium text-(--workbench-foreground)">
              {screenNameForPath(currentPath, t)}
            </span>
          </span>
        </div>

        <Menubar.Root
          aria-label={t('titlebar.menubarLabel')}
          className="flex items-center gap-0.5 border-0 bg-transparent p-0 shadow-none"
        >
          {!isLauncher && (
            <>
              <Menubar.Menu value="file">
                <Menubar.Trigger className={menubarTriggerClassName}>
                  {t('titlebar.menu.file')}
                </Menubar.Trigger>
                <Menubar.Portal>
                  <Menubar.Content align="start" sideOffset={6} className={menuContentClassName}>
                    <Menubar.Item
                      onSelect={() => {
                        onSwitchConnection?.()
                      }}
                    >
                      {t('statusBar.switchConnection')}
                      <Menubar.Shortcut>{modShiftShortcut('O')}</Menubar.Shortcut>
                    </Menubar.Item>
                    <Menubar.Item
                      onSelect={() => {
                        onDisconnect?.()
                      }}
                    >
                      {t('statusBar.disconnect')}
                    </Menubar.Item>
                    <Menubar.Separator />
                    <Menubar.Item onSelect={() => void (onQuit ? onQuit() : exit())}>
                      {t('titlebar.menu.quit')}
                      <Menubar.Shortcut>{modShortcut('Q')}</Menubar.Shortcut>
                    </Menubar.Item>
                  </Menubar.Content>
                </Menubar.Portal>
              </Menubar.Menu>

              <Menubar.Menu value="view">
                <Menubar.Trigger className={menubarTriggerClassName}>
                  {t('titlebar.menu.view')}
                </Menubar.Trigger>
                <Menubar.Portal>
                  <Menubar.Content align="start" sideOffset={6} className={menuContentClassName}>
                    <Menubar.Item onSelect={() => toggleNavigate('/extensions')}>
                      {t('titlebar.menu.extensions')}
                      <Menubar.Shortcut>{modShiftShortcut('X')}</Menubar.Shortcut>
                    </Menubar.Item>
                    <Menubar.Separator />
                    <Menubar.Item onSelect={() => void toggleFullscreen()}>
                      {t('titlebar.menu.fullscreen')}
                      <Menubar.Shortcut>F11</Menubar.Shortcut>
                    </Menubar.Item>
                  </Menubar.Content>
                </Menubar.Portal>
              </Menubar.Menu>
            </>
          )}

          <Menubar.Menu value="help">
            <Menubar.Trigger className={menubarTriggerClassName}>
              {t('titlebar.menu.help')}
            </Menubar.Trigger>
            <Menubar.Portal>
              <Menubar.Content align="start" sideOffset={6} className={menuContentClassName}>
                <Menubar.Item onSelect={() => setAboutOpen(true)}>
                  {t('titlebar.about.title')}
                </Menubar.Item>
                {onOpenDonation && (
                  <Menubar.Item onSelect={onOpenDonation}>
                    {t('donation.eyebrow')}
                  </Menubar.Item>
                )}
              </Menubar.Content>
            </Menubar.Portal>
          </Menubar.Menu>
        </Menubar.Root>

      </div>

      <div data-tauri-drag-region className="h-full min-w-0 flex-1 cursor-default" />

      <div
        className={cn(
          'flex h-full items-center transition-opacity duration-200',
          !isWindowFocused && 'opacity-60'
        )}
      >
        {isLauncher && onExtensionsRoute && (
          <button
            type="button"
            data-testid="launcher-back-button"
            onClick={() => navigate({ to: '/connections/new' })}
            className="mr-1.5 inline-flex h-7 cursor-pointer items-center gap-1 rounded-md px-2 text-xs text-text-muted transition-colors hover:bg-primary-dark/40 hover:text-(--workbench-foreground) focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none"
          >
            <ChevronLeftIcon className="size-3.5" />
            <span>{t('settings.backToLauncher')}</span>
          </button>
        )}
        <WindowControls />
      </div>

      {aboutOpen && (
        <Suspense fallback={null}>
          <AboutDialog open={aboutOpen} onOpenChange={setAboutOpen} />
        </Suspense>
      )}
    </div>
  )
}
