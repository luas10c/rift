import type { DownloadEvent, Update } from '@tauri-apps/plugin-updater'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import {
  __resetUpdaterForTests,
  isNewerVersion,
  listenUpdaterProgress,
  listenUpdaterState,
  POSTPONE_COOLDOWN_MS,
  updaterApplyPendingOnExit,
  updaterCheck,
  updaterDownload,
  updaterGetState,
  updaterInstallAndRestart,
  updaterPostpone,
  updaterSetSettings,
  type UpdaterProgress
} from '#/bridge/updater'
import { setAppConfig } from '#/bridge/config'
import { getTauriMocks } from '~/mocks/tauri'

type MockUpdateHandle = Pick<
  Update,
  'version' | 'currentVersion' | 'body' | 'date' | 'download' | 'install' | 'close'
>

function createMockUpdate(overrides?: {
  version?: string
  currentVersion?: string
  body?: string
  date?: string
  download?: (onEvent?: (event: DownloadEvent) => void) => Promise<void>
  install?: (options?: { restartAfterInstall?: boolean }) => Promise<void>
}): MockUpdateHandle {
  return {
    version: overrides?.version ?? '0.0.2',
    currentVersion: overrides?.currentVersion ?? '0.0.1',
    body: overrides?.body ?? '## Changelog\n- Faster queries',
    date: overrides?.date ?? '2026-11-27T00:00:00Z',
    download: vi.fn(
      overrides?.download ?? (async (onEvent) => {
        onEvent?.({ event: 'Started', data: { contentLength: 200 } })
        onEvent?.({ event: 'Progress', data: { chunkLength: 50 } })
        onEvent?.({ event: 'Progress', data: { chunkLength: 150 } })
        onEvent?.({ event: 'Finished' })
      })
    ),
    install: vi.fn(overrides?.install ?? (async () => {})),
    close: vi.fn(async () => {})
  }
}

describe('bridge/updater (@tauri-apps/plugin-updater)', () => {
  beforeEach(() => {
    __resetUpdaterForTests()
    setAppConfig({
      update: {
        autoDownload: true,
        lastCheckedAt: null,
        postponedVersion: null,
        postponedAt: null
      }
    })
  })

  it('compares semver versions accurately including prereleases', () => {
    expect(isNewerVersion('0.0.2', '0.0.1')).toBe(true)
    expect(isNewerVersion('v1.2.0', '1.1.9')).toBe(true)
    expect(isNewerVersion('1.0.0', '1.0.0-beta.1')).toBe(true)
    expect(isNewerVersion('1.0.0-beta.2', '1.0.0-beta.1')).toBe(true)
    expect(isNewerVersion('0.0.2', '0.0.2')).toBe(false)
    expect(isNewerVersion('0.0.1', '0.0.2')).toBe(false)
  })

  it('reports up-to-date on manual check when plugin returns null', async () => {
    const mocks = getTauriMocks()
    mocks.check.mockResolvedValueOnce(null)

    const snap = await updaterCheck(true)

    expect(mocks.check).toHaveBeenCalledTimes(1)
    expect(snap.phase).toBe('idle')
    expect(snap.upToDate).toBe(true)
    expect(snap.lastCheckedAt).toBeTruthy()
  })

  it('auto-downloads when autoDownload is enabled, emits progress, and deduplicates ready version', async () => {
    const mocks = getTauriMocks()
    const update02 = createMockUpdate({ version: '0.0.2' })
    mocks.check.mockResolvedValueOnce(update02)

    const progressEvents: UpdaterProgress[] = []
    const unlisten = await listenUpdaterProgress((p) => progressEvents.push(p))

    const snap = await updaterCheck(false)
    unlisten()

    expect(snap.phase).toBe('ready')
    expect(snap.downloadedVersion).toBe('0.0.2')
    expect(update02.download).toHaveBeenCalledTimes(1)
    expect(progressEvents.some((p) => p.percent === 25)).toBe(true)
    expect(progressEvents.some((p) => p.percent === 100)).toBe(true)

    // Re-checking the same version keeps Ready without re-downloading and closes the duplicate resource
    const duplicate02 = createMockUpdate({ version: '0.0.2' })
    mocks.check.mockResolvedValueOnce(duplicate02)

    const recheckSnap = await updaterCheck(false)
    expect(recheckSnap.phase).toBe('ready')
    expect(recheckSnap.downloadedVersion).toBe('0.0.2')
    expect(duplicate02.download).not.toHaveBeenCalled()
    expect(duplicate02.close).toHaveBeenCalledTimes(1)

    // Strictly newer version supersedes 0.0.2 and closes old handle
    const update03 = createMockUpdate({ version: '0.0.3' })
    mocks.check.mockResolvedValueOnce(update03)

    const newerSnap = await updaterCheck(false)
    expect(newerSnap.phase).toBe('ready')
    expect(newerSnap.downloadedVersion).toBe('0.0.3')
    expect(update03.download).toHaveBeenCalledTimes(1)
    expect(update02.close).toHaveBeenCalledTimes(1)
  })

  it('prompts in manual mode, respects postpone cooldown, and bypasses postpone on manual check or newer version', async () => {
    const mocks = getTauriMocks()
    setAppConfig({
      update: {
        autoDownload: false,
        lastCheckedAt: null,
        postponedVersion: null,
        postponedAt: null
      }
    })

    const update02a = createMockUpdate({ version: '0.0.2' })
    mocks.check.mockResolvedValueOnce(update02a)

    const first = await updaterCheck(false)
    expect(first.phase).toBe('available')
    expect(first.shouldPromptUser).toBe(true)

    const postponed = await updaterPostpone()
    expect(postponed.shouldPromptUser).toBe(false)
    expect(postponed.postponedVersion).toBe('0.0.2')

    // Automatic check in same session stays suppressed
    mocks.check.mockResolvedValueOnce(createMockUpdate({ version: '0.0.2' }))
    const suppressed = await updaterCheck(false)
    expect(suppressed.shouldPromptUser).toBe(false)

    // Manual check bypasses postpone
    mocks.check.mockResolvedValueOnce(createMockUpdate({ version: '0.0.2' }))
    const manualSnap = await updaterCheck(true)
    expect(manualSnap.shouldPromptUser).toBe(true)

    // Newer version bypasses postpone even on automatic check
    mocks.check.mockResolvedValueOnce(createMockUpdate({ version: '0.0.3' }))
    const newerSnap = await updaterCheck(false)
    expect(newerSnap.shouldPromptUser).toBe(true)

    // Persisted postpone cooldown after simulated restart
    __resetUpdaterForTests()
    const recentIso = new Date(Date.now() - POSTPONE_COOLDOWN_MS / 2).toISOString()
    setAppConfig({
      update: {
        autoDownload: false,
        lastCheckedAt: null,
        postponedVersion: '0.0.2',
        postponedAt: recentIso
      }
    })
    mocks.check.mockResolvedValueOnce(createMockUpdate({ version: '0.0.2' }))
    const afterRestart = await updaterCheck(false)
    expect(afterRestart.shouldPromptUser).toBe(false)

    // Expired cooldown (> 24h) prompts again
    __resetUpdaterForTests()
    const expiredIso = new Date(Date.now() - POSTPONE_COOLDOWN_MS - 1000).toISOString()
    setAppConfig({
      update: {
        autoDownload: false,
        lastCheckedAt: null,
        postponedVersion: '0.0.2',
        postponedAt: expiredIso
      }
    })
    mocks.check.mockResolvedValueOnce(createMockUpdate({ version: '0.0.2' }))
    const afterExpiry = await updaterCheck(false)
    expect(afterExpiry.shouldPromptUser).toBe(true)
  })

  it('swallows background errors with backoff and surfaces manual check/download errors', async () => {
    const mocks = getTauriMocks()
    mocks.check.mockRejectedValueOnce(new Error('Network offline'))

    const bgSnap = await updaterCheck(false)
    expect(bgSnap.phase).toBe('idle')
    expect(bgSnap.error).toBeNull()
    expect(bgSnap.retryAttempt).toBe(1)
    expect(bgSnap.nextRetryAt).toBeTruthy()

    mocks.check.mockRejectedValueOnce(new Error('HTTP 500'))
    await expect(updaterCheck(true)).rejects.toThrow('HTTP 500')

    const errSnap = await updaterGetState()
    expect(errSnap.phase).toBe('error')
    expect(errSnap.error).toBe('HTTP 500')
  })

  it('triggers background download immediately when autoDownload is turned on while available', async () => {
    const mocks = getTauriMocks()
    setAppConfig({ update: { autoDownload: false } })

    const update02 = createMockUpdate({ version: '0.0.2' })
    mocks.check.mockResolvedValueOnce(update02)

    const avail = await updaterCheck(false)
    expect(avail.phase).toBe('available')

    const states: string[] = []
    const unlisten = await listenUpdaterState((s) => states.push(s.phase))

    await updaterSetSettings(true)
    await vi.waitFor(async () => {
      const current = await updaterGetState()
      expect(current.phase).toBe('ready')
    })
    unlisten()

    expect(update02.download).toHaveBeenCalledTimes(1)
    expect(states).toContain('downloading')
    expect(states).toContain('ready')
  })

  it('installs and relaunches on Linux/macOS, and skips relaunch on Windows', async () => {
    const mocks = getTauriMocks()
    setAppConfig({ update: { autoDownload: false } })

    const updateLinux = createMockUpdate({ version: '0.0.2' })
    mocks.check.mockResolvedValueOnce(updateLinux)
    mocks.platform.mockReturnValue('linux')

    await updaterCheck(true)
    await updaterDownload()
    await updaterInstallAndRestart()

    expect(updateLinux.install).toHaveBeenCalledWith({ restartAfterInstall: true })
    expect(mocks.relaunch).toHaveBeenCalledTimes(1)

    // Windows: plugin exits and relaunches via installer, so JS relaunch() is not called
    __resetUpdaterForTests()
    mocks.relaunch.mockClear()
    mocks.platform.mockReturnValue('windows')
    setAppConfig({ update: { autoDownload: false } })

    const updateWin = createMockUpdate({ version: '0.0.3' })
    mocks.check.mockResolvedValueOnce(updateWin)

    await updaterCheck(true)
    await updaterDownload()
    await updaterInstallAndRestart()

    expect(updateWin.install).toHaveBeenCalledWith({ restartAfterInstall: true })
    expect(mocks.relaunch).not.toHaveBeenCalled()
  })

  it('applies pending downloaded update once on exit with restartAfterInstall=false', async () => {
    const mocks = getTauriMocks()
    const update02 = createMockUpdate({ version: '0.0.2' })
    mocks.check.mockResolvedValueOnce(update02)

    await updaterCheck(false)
    await updaterApplyPendingOnExit()
    await updaterApplyPendingOnExit()

    expect(update02.install).toHaveBeenCalledTimes(1)
    expect(update02.install).toHaveBeenCalledWith({ restartAfterInstall: false })
  })
})
