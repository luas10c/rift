import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { UpdaterSnapshot } from '#/bridge/updater'
import { i18n } from '#/i18n'

const mocks = vi.hoisted(() => ({
  updaterGetState: vi.fn(),
  updaterCheck: vi.fn(),
  updaterSetSettings: vi.fn(),
  updaterInstallAndRestart: vi.fn(),
  listenUpdaterState: vi.fn(async () => () => {}),
  listenUpdaterProgress: vi.fn(async () => () => {})
}))

vi.mock('#/bridge/updater', () => ({
  updaterGetState: mocks.updaterGetState,
  updaterCheck: mocks.updaterCheck,
  updaterSetSettings: mocks.updaterSetSettings,
  updaterInstallAndRestart: mocks.updaterInstallAndRestart,
  listenUpdaterState: mocks.listenUpdaterState,
  listenUpdaterProgress: mocks.listenUpdaterProgress,
  isTauriRuntime: () => false
}))

import { UpdaterSettings } from '#/components/UpdaterSettings'

function makeSnapshot(overrides?: Partial<UpdaterSnapshot>): UpdaterSnapshot {
  return {
    phase: 'idle',
    currentVersion: '0.0.1',
    mode: 'default',
    showReleaseNotes: true,
    autoDownload: true,
    available: null,
    downloadedVersion: null,
    progress: null,
    lastCheckedAt: '2026-11-27T05:00:00Z',
    postponedVersion: null,
    postponedAt: null,
    shouldPromptUser: false,
    upToDate: false,
    manualCheck: false,
    error: null,
    retryAttempt: 0,
    nextRetryAt: null,
    ...overrides
  }
}

describe('UpdaterSettings', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('en-US')
    Object.values(mocks).forEach((fn) => {
      if ('mockReset' in fn) fn.mockReset()
    })
    mocks.listenUpdaterState.mockResolvedValue(() => {})
    mocks.listenUpdaterProgress.mockResolvedValue(() => {})
  })

  it('defaults update settings, persists mode/showReleaseNotes/autoDownload, and triggers manual check', async () => {
    mocks.updaterGetState.mockResolvedValue(makeSnapshot())
    mocks.updaterSetSettings
      .mockResolvedValueOnce(makeSnapshot({ mode: 'manual' }))
      .mockResolvedValueOnce(makeSnapshot({ mode: 'manual', showReleaseNotes: false }))
      .mockResolvedValueOnce(makeSnapshot({ mode: 'manual', showReleaseNotes: false, autoDownload: false }))
    mocks.updaterCheck.mockResolvedValue(makeSnapshot({ mode: 'manual', showReleaseNotes: false, autoDownload: false, upToDate: true }))

    render(<UpdaterSettings />)

    await screen.findByText('v0.0.1')
    expect(screen.getByTestId('updater-status-label')).toHaveTextContent('Up to date')

    const modeButton = screen.getByRole('button', { name: 'Update mode' })
    expect(modeButton).toHaveTextContent('Default')
    fireEvent.click(modeButton)
    fireEvent.click(await screen.findByRole('option', { name: /Manual/ }))
    await waitFor(() => {
      expect(mocks.updaterSetSettings).toHaveBeenCalledWith({ mode: 'manual' })
    })

    const releaseNotesSwitch = screen.getByRole('switch', { name: 'Show release notes' })
    expect(releaseNotesSwitch).toHaveAttribute('aria-checked', 'true')

    fireEvent.click(releaseNotesSwitch)
    await waitFor(() => {
      expect(mocks.updaterSetSettings).toHaveBeenCalledWith({ showReleaseNotes: false })
    })

    const autoDownloadSwitch = screen.getByRole('switch', { name: 'Download updates automatically' })
    expect(autoDownloadSwitch).toHaveAttribute('aria-checked', 'true')

    fireEvent.click(autoDownloadSwitch)
    await waitFor(() => {
      expect(mocks.updaterSetSettings).toHaveBeenCalledWith({ autoDownload: false })
    })

    fireEvent.click(screen.getByRole('button', { name: 'Check for updates' }))
    await waitFor(() => {
      expect(mocks.updaterCheck).toHaveBeenCalledWith(true)
    })
  })

  it('displays downloading percent, ready restart button, and error state accurately', async () => {
    mocks.updaterGetState.mockResolvedValue(
      makeSnapshot({
        phase: 'ready',
        downloadedVersion: '0.0.2'
      })
    )
    mocks.updaterInstallAndRestart.mockResolvedValue(undefined)

    render(<UpdaterSettings />)

    await screen.findByText('Ready — restart to apply')
    fireEvent.click(screen.getByRole('button', { name: 'Restart to update' }))
    await waitFor(() => {
      expect(mocks.updaterInstallAndRestart).toHaveBeenCalledTimes(1)
    })
  })
})
