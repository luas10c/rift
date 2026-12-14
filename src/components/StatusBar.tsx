import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { ReactComponent as PowerSvg } from '#/assets/power.svg'
import { Button } from '#/components/Button'
import { Spinner } from '#/components/Spinner'
import { ReactComponent as ChevronDownIcon } from '#/assets/chevron-down.svg'
import { ReactComponent as RefreshIcon } from '#/assets/refresh.svg'
import { ReactComponent as ServerIcon } from '#/assets/server.svg'
import { Popover } from '#/components/Popover'
import type { ConnectionLifecycleStatus } from '#/bridge/connection'
import { useConnectionEnvironment } from '#/state/connection-environment'
import { cn } from '#/utils/cn'
import { formatShortcut, isMacosPlatform } from '#/utils/format-shortcut'

export type DiscordStatusSummary = {
  enabled?: boolean
  connected?: boolean
  reconnectEnabled?: boolean
  retryDelaysMs?: number[]
  pingIntervalSeconds?: number
}

export type StatusBarProps = {
  mode?: 'launcher' | 'workspace'
  appVersion?: string | null
  extensionsLoading?: boolean
  /** VSCode-style boot status shown at the left of the status bar (e.g. while the connection state is being restored). */
  loadingStatusLabel?: string | null
  discordStatus?: DiscordStatusSummary
  discordRetryInSeconds?: number
  activeConnectionName?: string | null
  activeConnectionHost?: string | null
  activeConnectionDatabase?: string | null
  connectionStatus?: ConnectionLifecycleStatus
  disconnecting?: boolean
  onSwitchConnection?: () => void
  onDisconnect?: () => void
  onReconnect?: () => void
  onNewConnection?: () => void
  onOpenExtensions?: () => void
  updateReadyVersion?: string | null
  onOpenUpdate?: () => void
  className?: string
}

export type AppStatusBarProps = StatusBarProps

export function StatusBar({
  mode = 'workspace',
  appVersion = null,
  extensionsLoading = false,
  loadingStatusLabel = null,
  discordStatus,
  discordRetryInSeconds,
  activeConnectionName = null,
  activeConnectionHost = null,
  activeConnectionDatabase = null,
  connectionStatus = activeConnectionName ? 'connected' : 'disconnected',
  disconnecting = false,
  onSwitchConnection,
  onDisconnect,
  onReconnect,
  updateReadyVersion = null,
  onOpenUpdate,
  className
}: StatusBarProps) {
  const { t } = useTranslation()
  const [menuOpen, setMenuOpen] = useState(false)
  const environment = useConnectionEnvironment()
  const isProduction = environment === 'production' && Boolean(activeConnectionName)

  const discordLabel = (() => {
    if (!discordStatus?.enabled) return null
    if (discordStatus.connected) return t('statusBar.discord.connected')
    if (!discordStatus.reconnectEnabled) return t('statusBar.discord.paused')

    const seconds = typeof discordRetryInSeconds === 'number' ? Math.max(0, discordRetryInSeconds) : 0
    return seconds > 0
      ? t('statusBar.discord.reconnectingIn', { seconds })
      : t('statusBar.discord.reconnecting')
  })()

  const isConnectedState = Boolean(activeConnectionName)
  const isLost = connectionStatus === 'lost' || connectionStatus === 'reconnecting'
  const dotClass = isLost
    ? connectionStatus === 'reconnecting'
      ? 'bg-amber-400 animate-pulse'
      : 'bg-red-400'
    : isConnectedState
      ? 'bg-emerald-400'
      : 'bg-zinc-500'

  const connectionTitle = isConnectedState
    ? t('statusBar.connectionTitle', { name: activeConnectionName })
    : t('statusBar.noConnectionTitle')

  return (
    <div
      data-testid="status-bar"
      className={cn(
        'flex h-6 items-center justify-between gap-2.5 border-t border-(--input-border-color) bg-(--color-workbench-background) px-2.5 text-caption text-(--statusbar-foreground)',
        className
      )}
    >
      <div className="flex min-w-0 items-center gap-3">
        {loadingStatusLabel && (
          <span
            className="inline-flex items-center gap-1.5 truncate"
            data-testid="statusbar-boot-status"
          >
            <Spinner className="size-3 animate-spin" />
            {loadingStatusLabel}
          </span>
        )}
        {mode === 'launcher'
          ? (
              <>
                {appVersion && (
                  <span className="font-mono text-text-muted" data-testid="statusbar-app-version">
                    v
                    {appVersion}
                  </span>
                )}
                {extensionsLoading && (
                  <span
                    className="inline-flex items-center gap-1.5 truncate"
                    data-testid="statusbar-extensions-loading"
                  >
                    <Spinner className="size-3 animate-spin" />
                    {t('statusBar.loadingExtensions')}
                  </span>
                )}
              </>
            )
          : (
              <>
                {extensionsLoading && (
                  <span
                    className="inline-flex items-center gap-1.5 truncate"
                    data-testid="statusbar-extensions-loading"
                  >
                    <Spinner className="size-3 animate-spin" />
                    {t('statusBar.loadingExtensions')}
                  </span>
                )}

                <Popover.Root open={menuOpen} onOpenChange={setMenuOpen}>
                  <Popover.Trigger asChild>
                    <button
                      type="button"
                      data-testid="connection-selector"
                      data-status="connection-status"
                      aria-haspopup="menu"
                      aria-expanded={menuOpen}
                      aria-label={t('statusBar.connectionSelectorAria', {
                        name: activeConnectionName ?? t('statusBar.notConnected')
                      })}
                      title={connectionTitle}
                      className="inline-flex h-5 max-w-80 min-w-0 cursor-pointer items-center gap-2 rounded px-1.5 text-caption transition-colors hover:bg-primary-dark/40 focus-visible:ring-1 focus-visible:ring-accent focus-visible:outline-none"
                    >
                      <span aria-hidden="true" className={cn('size-1.5 shrink-0 rounded-full', dotClass)} />
                      <span className="truncate" data-testid="connection-status" aria-live="polite">
                        {isConnectedState
                          ? (
                              <span>
                                {isLost
                                  ? t(connectionStatus === 'reconnecting'
                                      ? 'statusBar.reconnectingLabel'
                                      : 'statusBar.lostLabel')
                                  : t('statusBar.connected')}
                                {' '}
                                <span className="font-medium text-(--statusbar-foreground)">
                                  {activeConnectionName}
                                </span>
                                {activeConnectionHost && (
                                  <span className="ml-1.5 hidden font-mono text-text-muted sm:inline">
                                    (
                                    {activeConnectionHost}
                                    )
                                  </span>
                                )}
                                {isProduction && (
                                  <span className="ml-1.5 shrink-0 rounded-sm bg-warning px-1 py-px text-[9px] leading-3 font-bold tracking-wider text-[#1a1408] uppercase">
                                    {t('statusBar.production')}
                                  </span>
                                )}
                              </span>
                            )
                          : (
                              <span>{t('statusBar.notConnected')}</span>
                            )}
                      </span>
                      <ChevronDownIcon className="size-3 shrink-0 opacity-70" />
                    </button>
                  </Popover.Trigger>

                  <Popover.Content
                    side="top"
                    align="start"
                    sideOffset={6}
                    showOverlay={false}
                    aria-label={t('statusBar.connectionMenuLabel')}
                    className="z-50 w-72 rounded-lg border border-(--input-border-color) bg-(--input-background) p-1.5 shadow-(--shadow-menu) outline-none"
                  >
                    <div role="menu" aria-label={t('statusBar.connectionMenuLabel')} className="flex flex-col gap-0.5">
                      <div className="flex items-start gap-2.5 px-2.5 py-2">
                        <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded bg-primary-dark/40 text-accent">
                          <ServerIcon className="size-3.5" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs font-semibold text-(--color-workbench-foreground)">
                            {activeConnectionName ?? t('statusBar.notConnected')}
                          </p>
                          {activeConnectionHost && (
                            <p className="truncate font-mono text-caption text-text-muted">
                              {activeConnectionHost}
                              {activeConnectionDatabase ? ` · ${activeConnectionDatabase}` : ''}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="my-1 h-px bg-(--input-border-color)" />

                      {isLost && onReconnect && (
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setMenuOpen(false)
                            onReconnect()
                          }}
                          className="flex w-full cursor-pointer items-center gap-2 rounded-md px-2.5 py-1.5 text-body text-(--color-workbench-foreground) transition-[background-color_var(--duration-base)_ease,color_var(--duration-base)_ease] outline-none hover:bg-(--button-secondary-hover-background) hover:text-(--color-workbench-foreground) focus-visible:bg-(--button-secondary-hover-background) focus-visible:text-(--color-workbench-foreground)"
                        >
                          <RefreshIcon className="size-3.5 opacity-75" />
                          <span className="flex-1 text-left">{t('connections.lostBanner.reconnect')}</span>
                        </button>
                      )}

                      {onSwitchConnection && (
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setMenuOpen(false)
                            onSwitchConnection()
                          }}
                          className="flex w-full cursor-pointer items-center gap-2 rounded-md px-2.5 py-1.5 text-body text-(--color-workbench-foreground) transition-[background-color_var(--duration-base)_ease,color_var(--duration-base)_ease] outline-none hover:bg-(--button-secondary-hover-background) hover:text-(--color-workbench-foreground) focus-visible:bg-(--button-secondary-hover-background) focus-visible:text-(--color-workbench-foreground)"
                        >
                          <ServerIcon className="size-3.5 opacity-75" />
                          <span className="flex-1 text-left">{t('statusBar.switchConnection')}</span>
                          <span className="text-micro opacity-50">{formatShortcut('Mod+Shift+O', isMacosPlatform())}</span>
                        </button>
                      )}

                      {isConnectedState && onDisconnect && (
                        <button
                          type="button"
                          role="menuitem"
                          disabled={disconnecting}
                          onClick={() => {
                            setMenuOpen(false)
                            onDisconnect()
                          }}
                          className="flex w-full cursor-pointer items-center gap-2 rounded-md px-2.5 py-1.5 text-body text-red-300 transition-[background-color_var(--duration-base)_ease,color_var(--duration-base)_ease] outline-none hover:bg-(--button-secondary-hover-background) hover:text-red-200 focus-visible:bg-(--button-secondary-hover-background) focus-visible:text-(--color-workbench-foreground) disabled:opacity-50"
                        >
                          <PowerSvg className="size-3.5 opacity-80" aria-hidden="true" />
                          <span className="flex-1 text-left">
                            {disconnecting ? t('statusBar.disconnecting') : t('statusBar.disconnect')}
                          </span>
                        </button>
                      )}
                    </div>
                  </Popover.Content>
                </Popover.Root>
              </>
            )}
      </div>

      {(discordLabel || updateReadyVersion || (mode === 'workspace' && appVersion)) && (
        <div className="flex min-w-0 shrink-0 items-center gap-2">
          {updateReadyVersion && onOpenUpdate && (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              data-testid="statusbar-update-ready"
              onClick={onOpenUpdate}
              title={t('statusBar.updateReadyTitle', { version: updateReadyVersion })}
              className="h-6 px-2 text-caption font-medium text-accent"
            >
              {t('statusBar.updateReady', { version: updateReadyVersion })}
            </Button>
          )}
          {discordLabel && (
            <div className="flex shrink-0 items-center gap-2 pl-1">
              <span className="truncate" title={discordLabel}>{discordLabel}</span>
            </div>
          )}
          {mode === 'workspace' && appVersion && (
            <span className="hidden font-mono text-text-muted/70 sm:inline" data-testid="statusbar-app-version">
              v
              {appVersion}
            </span>
          )}
        </div>
      )}
    </div>
  )
}

export const AppStatusBar = StatusBar
