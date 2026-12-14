import { Outlet } from '@tanstack/react-router'

import type { ActiveConnectionDescriptor, ConnectionLifecycleStatus } from '#/bridge/connection'
import { ActivityBar } from '#/components/ActivityBar'
import { ConnectionLostBanner } from '#/components/ConnectionLostBanner'
import { StatusBar, type DiscordStatusSummary } from '#/components/StatusBar'
import { AppTitlebar } from '#/components/AppTitlebar'

export type WorkspaceShellProps = {
  currentPath: string
  appVersion: string | null
  extensionsLoading: boolean
  discordStatus: DiscordStatusSummary
  discordRetryInSeconds?: number
  activeConnection: ActiveConnectionDescriptor | null
  connectionStatus: ConnectionLifecycleStatus
  reconnectAttempt: number
  maxReconnectAttempts: number
  lastErrorCategory?: string | null
  disconnecting: boolean
  updateReadyVersion: string | null
  onNavigate: (to: string) => void
  onOpenSettings: () => void
  onOpenShortcuts?: () => void
  onOpenThemes: () => void
  onCheckForUpdates: () => void
  onOpenUpdate: () => void
  onSwitchConnection: () => void
  onDisconnect: () => void
  onReconnect: () => void
  onQuit: () => void
  onOpenDonation?: () => void
}

export function WorkspaceShell({
  currentPath,
  appVersion,
  extensionsLoading,
  discordStatus,
  discordRetryInSeconds,
  activeConnection,
  connectionStatus,
  reconnectAttempt,
  maxReconnectAttempts,
  lastErrorCategory,
  disconnecting,
  updateReadyVersion,
  onNavigate,
  onOpenSettings,
  onOpenShortcuts,
  onOpenThemes,
  onCheckForUpdates,
  onOpenUpdate,
  onSwitchConnection,
  onDisconnect,
  onReconnect,
  onQuit,
  onOpenDonation
}: WorkspaceShellProps) {
  const isConnectionLost = connectionStatus === 'lost' || connectionStatus === 'reconnecting'
  const hostLabel = activeConnection ? `${activeConnection.host}:${activeConnection.port}` : null

  return (
    <div
      data-testid="workspace-shell"
      className="flex h-full min-h-0 min-w-0 flex-1 flex-col overflow-hidden"
    >
      <AppTitlebar
        mode="workspace"
        onSwitchConnection={onSwitchConnection}
        onDisconnect={onDisconnect}
        onQuit={onQuit}
        onOpenDonation={onOpenDonation}
        className="shrink-0"
      />

      <div className="flex min-h-0 min-w-0 flex-1 overflow-hidden">
        <ActivityBar
          currentPath={currentPath}
          onNavigate={onNavigate}
          onOpenSettings={onOpenSettings}
          onOpenShortcuts={onOpenShortcuts}
          onOpenThemes={onOpenThemes}
          onCheckForUpdates={onCheckForUpdates}
        />
        <main
          data-testid="workspace-main"
          tabIndex={-1}
          className="flex h-full min-h-0 min-w-0 flex-1 flex-col overflow-hidden outline-none"
        >
          {isConnectionLost && (
            <ConnectionLostBanner
              reconnecting={connectionStatus === 'reconnecting'}
              reconnectAttempt={reconnectAttempt}
              maxReconnectAttempts={maxReconnectAttempts}
              lastErrorCategory={lastErrorCategory}
              disconnecting={disconnecting}
              onReconnect={onReconnect}
              onDisconnect={onDisconnect}
            />
          )}
          <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
            <Outlet />
          </div>
        </main>
      </div>

      <StatusBar
        mode="workspace"
        appVersion={appVersion}
        extensionsLoading={extensionsLoading}
        discordStatus={discordStatus}
        discordRetryInSeconds={discordRetryInSeconds}
        activeConnectionName={activeConnection?.name ?? null}
        activeConnectionHost={hostLabel}
        activeConnectionDatabase={activeConnection?.database ?? null}
        connectionStatus={connectionStatus}
        disconnecting={disconnecting}
        onSwitchConnection={onSwitchConnection}
        onDisconnect={onDisconnect}
        onReconnect={onReconnect}
        updateReadyVersion={updateReadyVersion}
        onOpenUpdate={onOpenUpdate}
        className="shrink-0"
      />
    </div>
  )
}
