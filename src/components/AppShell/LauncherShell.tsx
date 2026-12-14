import { Outlet } from '@tanstack/react-router'

import { StatusBar, type DiscordStatusSummary } from '#/components/StatusBar'
import { AppTitlebar } from '#/components/AppTitlebar'

export type LauncherShellProps = {
  appVersion: string | null
  extensionsLoading: boolean
  discordStatus: DiscordStatusSummary
  discordRetryInSeconds?: number
  updateReadyVersion: string | null
  onOpenUpdate: () => void
  onQuit: () => void
  onOpenDonation?: () => void
}

export function LauncherShell({
  appVersion,
  extensionsLoading,
  discordStatus,
  discordRetryInSeconds,
  updateReadyVersion,
  onOpenUpdate,
  onQuit,
  onOpenDonation
}: LauncherShellProps) {
  return (
    <div
      data-testid="launcher-shell"
      className="flex h-full min-h-0 min-w-0 flex-1 flex-col overflow-hidden"
    >
      <AppTitlebar
        mode="launcher"
        onQuit={onQuit}
        onOpenDonation={onOpenDonation}
        className="shrink-0"
      />
      <main
        data-testid="launcher-main"
        tabIndex={-1}
        className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden outline-none"
      >
        <Outlet />
      </main>
      <StatusBar
        mode="launcher"
        appVersion={appVersion}
        extensionsLoading={extensionsLoading}
        discordStatus={discordStatus}
        discordRetryInSeconds={discordRetryInSeconds}
        updateReadyVersion={updateReadyVersion}
        onOpenUpdate={onOpenUpdate}
        className="shrink-0"
      />
    </div>
  )
}
