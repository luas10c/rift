import { getVersion } from '@tauri-apps/api/app'
import type { UnlistenFn } from '@tauri-apps/api/event'
import { platform } from '@tauri-apps/plugin-os'
import { relaunch } from '@tauri-apps/plugin-process'
import { check, type DownloadEvent, type Update } from '@tauri-apps/plugin-updater'

import { flushAllPendingDrafts } from '#/bridge/drafts'
import {
  DEFAULT_UPDATE_CONFIG,
  getAppConfig,
  patchAppConfig,
  type UpdateModeOption
} from '#/bridge/config'

export const POSTPONE_COOLDOWN_MS = 24 * 60 * 60 * 1000
export const STARTUP_CHECK_DELAY_MS = 4 * 1000
export const CHECK_INTERVAL_MS = 5 * 60 * 60 * 1000

export type UpdaterPhase =
  | 'idle'
  | 'checking'
  | 'available'
  | 'downloading'
  | 'ready'
  | 'applying'
  | 'error'

export type AvailableUpdateInfo = {
  version: string
  currentVersion: string
  notes?: string | null
  pubDate?: string | null
}

export type UpdaterProgress = {
  version: string
  downloadedBytes: number
  totalBytes?: number | null
  percent?: number | null
}

export type UpdaterSnapshot = {
  phase: UpdaterPhase
  currentVersion: string
  mode: UpdateModeOption
  showReleaseNotes: boolean
  autoDownload: boolean
  available?: AvailableUpdateInfo | null
  downloadedVersion?: string | null
  progress?: UpdaterProgress | null
  lastCheckedAt?: string | null
  postponedVersion?: string | null
  postponedAt?: string | null
  shouldPromptUser: boolean
  upToDate: boolean
  manualCheck: boolean
  error?: string | null
  retryAttempt: number
  nextRetryAt?: string | null
}

function createInitialSnapshot(): UpdaterSnapshot {
  return {
    phase: 'idle',
    currentVersion: '',
    mode: DEFAULT_UPDATE_CONFIG.mode,
    showReleaseNotes: DEFAULT_UPDATE_CONFIG.showReleaseNotes,
    autoDownload: DEFAULT_UPDATE_CONFIG.autoDownload,
    available: null,
    downloadedVersion: null,
    progress: null,
    lastCheckedAt: null,
    postponedVersion: null,
    postponedAt: null,
    shouldPromptUser: false,
    upToDate: false,
    manualCheck: false,
    error: null,
    retryAttempt: 0,
    nextRetryAt: null
  }
}

let snapshot: UpdaterSnapshot = createInitialSnapshot()
let hydrated = false
let busy = false
let exitApplied = false
let postponedInSession: string | null = null
let cachedUpdate: Update | null = null
let downloadedUpdate: Update | null = null

const stateListeners = new Set<(next: UpdaterSnapshot) => void>()
const progressListeners = new Set<(progress: UpdaterProgress) => void>()

export function isTauriRuntime(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window
}

function cloneSnapshot(): UpdaterSnapshot {
  return {
    ...snapshot,
    available: snapshot.available ? { ...snapshot.available } : null,
    progress: snapshot.progress ? { ...snapshot.progress } : null
  }
}

function emitState(): void {
  const next = cloneSnapshot()
  stateListeners.forEach((listener) => listener(next))
}

function emitProgress(progress: UpdaterProgress): void {
  const copy = { ...progress }
  progressListeners.forEach((listener) => listener(copy))
}

function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message
  return String(error)
}

function closeUpdateQuietly(update: Update | null): void {
  if (!update) return
  void update.close().catch(() => {})
}

function parseSemver(raw: string): {
  major: number
  minor: number
  patch: number
  prerelease: string[]
} | null {
  const cleaned = raw.trim().replace(/^v/i, '').split('+')[0] ?? ''
  const match = /^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?$/.exec(cleaned)
  if (!match) return null
  return {
    major: Number(match[1]),
    minor: Number(match[2]),
    patch: Number(match[3]),
    prerelease: match[4] ? match[4].split('.') : []
  }
}

export function isNewerVersion(candidate: string, baseline: string): boolean {
  const a = parseSemver(candidate)
  const b = parseSemver(baseline)
  if (a && b) {
    if (a.major !== b.major) return a.major > b.major
    if (a.minor !== b.minor) return a.minor > b.minor
    if (a.patch !== b.patch) return a.patch > b.patch
    if (a.prerelease.length === 0 && b.prerelease.length === 0) return false
    if (a.prerelease.length === 0) return true
    if (b.prerelease.length === 0) return false
    const maxLen = Math.max(a.prerelease.length, b.prerelease.length)
    for (let i = 0; i < maxLen; i += 1) {
      const partA = a.prerelease[i]
      const partB = b.prerelease[i]
      if (partA === undefined) return false
      if (partB === undefined) return true
      if (partA === partB) continue
      const numA = /^\d+$/.test(partA) ? Number(partA) : null
      const numB = /^\d+$/.test(partB) ? Number(partB) : null
      if (numA !== null && numB !== null) return numA > numB
      if (numA !== null) return false
      if (numB !== null) return true
      return partA > partB
    }
    return false
  }
  const cleanA = candidate.trim().replace(/^v/i, '')
  const cleanB = baseline.trim().replace(/^v/i, '')
  return cleanA !== cleanB && cleanA > cleanB
}

function isPostponedFor(candidateVersion: string, nowMs: number): boolean {
  if (postponedInSession && !isNewerVersion(candidateVersion, postponedInSession)) {
    return true
  }

  if (snapshot.postponedVersion && snapshot.postponedAt) {
    if (!isNewerVersion(candidateVersion, snapshot.postponedVersion)) {
      const parsedMs = Date.parse(snapshot.postponedAt)
      if (!Number.isNaN(parsedMs) && nowMs - parsedMs < POSTPONE_COOLDOWN_MS) {
        return true
      }
    }
  }

  return false
}

function scheduleBackoff(nowMs: number): void {
  const exp = Math.min(snapshot.retryAttempt, 6)
  const delaySecs = Math.min(60 * (1 << exp), 60 * 60)
  snapshot = {
    ...snapshot,
    retryAttempt: snapshot.retryAttempt + 1,
    nextRetryAt: new Date(nowMs + delaySecs * 1000).toISOString()
  }
}

function shouldDeferAutoCheck(nowMs: number): boolean {
  if (busy) return true
  if (
    snapshot.phase === 'checking'
    || snapshot.phase === 'downloading'
    || snapshot.phase === 'applying'
  ) {
    return true
  }
  if (snapshot.nextRetryAt) {
    const retryMs = Date.parse(snapshot.nextRetryAt)
    if (!Number.isNaN(retryMs) && nowMs < retryMs) {
      return true
    }
  }
  return false
}

let appVersionPromise: Promise<string | null> | null = null

/** Returns the app version, shared between callers so `getVersion()` IPC runs once. */
export function getCachedAppVersion(): Promise<string | null> {
  if (!appVersionPromise) {
    appVersionPromise = (async () => {
      if (!isTauriRuntime()) return snapshot.currentVersion ?? null
      try {
        return await getVersion()
      } catch {
        return snapshot.currentVersion ?? null
      }
    })()
  }
  return appVersionPromise
}

async function ensureHydrated(): Promise<void> {
  if (hydrated) return
  hydrated = true

  const updateCfg = getAppConfig().update
  const currentVersion = snapshot.currentVersion ?? await getCachedAppVersion()

  snapshot = {
    ...snapshot,
    currentVersion,
    mode: updateCfg?.mode ?? DEFAULT_UPDATE_CONFIG.mode,
    showReleaseNotes: updateCfg?.showReleaseNotes ?? DEFAULT_UPDATE_CONFIG.showReleaseNotes,
    autoDownload: updateCfg?.autoDownload ?? DEFAULT_UPDATE_CONFIG.autoDownload,
    lastCheckedAt: updateCfg?.lastCheckedAt ?? null,
    postponedVersion: updateCfg?.postponedVersion ?? null,
    postponedAt: updateCfg?.postponedAt ?? null
  }
}

async function persistUpdateConfig(
  patches: Array<{ key: string, value: unknown }>
): Promise<void> {
  try {
    await patchAppConfig(patches)
  } catch {
    /* ignore persistence failures outside Tauri */
  }
}

async function downloadLocked(background: boolean): Promise<UpdaterSnapshot> {
  if (!snapshot.available || !cachedUpdate) {
    throw new Error('No available update to download')
  }

  const targetVersion = snapshot.available.version
  if (
    snapshot.downloadedVersion
    && !isNewerVersion(targetVersion, snapshot.downloadedVersion)
  ) {
    snapshot = { ...snapshot, phase: 'ready' }
    emitState()
    throw new Error(`Version ${snapshot.downloadedVersion} is already downloaded and ready`)
  }

  const targetUpdate = cachedUpdate
  let downloadedBytes = 0
  let totalBytes: number | null = null

  snapshot = {
    ...snapshot,
    phase: 'downloading',
    error: null,
    shouldPromptUser: false,
    progress: {
      version: targetVersion,
      downloadedBytes: 0,
      totalBytes: null,
      percent: 0
    }
  }
  emitState()

  try {
    await targetUpdate.download((event: DownloadEvent) => {
      if (event.event === 'Started') {
        totalBytes = event.data.contentLength ?? null
      } else if (event.event === 'Progress') {
        downloadedBytes += event.data.chunkLength
      } else {
        return
      }

      const percent = totalBytes && totalBytes > 0
        ? Math.min(100, Math.floor((downloadedBytes * 100) / totalBytes))
        : null

      const nextProgress: UpdaterProgress = {
        version: targetVersion,
        downloadedBytes,
        totalBytes,
        percent
      }
      snapshot = {
        ...snapshot,
        progress: nextProgress
      }
      emitProgress(nextProgress)
    })

    if (downloadedUpdate && downloadedUpdate !== targetUpdate) {
      closeUpdateQuietly(downloadedUpdate)
    }
    downloadedUpdate = targetUpdate
    cachedUpdate = null
    postponedInSession = null

    snapshot = {
      ...snapshot,
      phase: 'ready',
      downloadedVersion: targetVersion,
      progress: null,
      error: null,
      shouldPromptUser: false,
      retryAttempt: 0,
      nextRetryAt: null,
      postponedVersion: null,
      postponedAt: null
    }
    await persistUpdateConfig([
      { key: 'update.postponedVersion', value: '' },
      { key: 'update.postponedAt', value: '' }
    ])
    emitState()
    return cloneSnapshot()
  } catch (err) {
    const msg = errorMessage(err)
    const nowMs = Date.now()
    if (background) {
      scheduleBackoff(nowMs)
      snapshot = {
        ...snapshot,
        phase: snapshot.downloadedVersion ? 'ready' : 'idle',
        progress: null,
        error: null,
        shouldPromptUser: false
      }
      emitState()
      return cloneSnapshot()
    }

    snapshot = {
      ...snapshot,
      phase: 'error',
      progress: null,
      error: msg,
      shouldPromptUser: false
    }
    emitState()
    throw new Error(msg, { cause: err })
  }
}

export async function updaterGetState(): Promise<UpdaterSnapshot> {
  await ensureHydrated()
  return cloneSnapshot()
}

export async function updaterCheck(manual: boolean): Promise<UpdaterSnapshot> {
  await ensureHydrated()
  if (busy) {
    throw new Error('Another updater operation is currently in progress')
  }

  busy = true
  snapshot = {
    ...snapshot,
    phase: 'checking',
    manualCheck: manual,
    error: null,
    upToDate: false,
    shouldPromptUser: false
  }
  emitState()

  try {
    const update = await check()
    const nowMs = Date.now()
    const nowIso = new Date(nowMs).toISOString()

    if (!update) {
      if (cachedUpdate && cachedUpdate !== downloadedUpdate) {
        closeUpdateQuietly(cachedUpdate)
      }
      cachedUpdate = null

      snapshot = {
        ...snapshot,
        lastCheckedAt: nowIso,
        retryAttempt: 0,
        nextRetryAt: null,
        error: null,
        shouldPromptUser: false,
        upToDate: manual,
        phase: snapshot.downloadedVersion ? 'ready' : 'idle',
        available: snapshot.downloadedVersion ? snapshot.available : null
      }
      await persistUpdateConfig([{ key: 'update.lastCheckedAt', value: nowIso }])
      emitState()
      return cloneSnapshot()
    }

    const currentVersion = update.currentVersion || snapshot.currentVersion
    if (
      snapshot.downloadedVersion
      && !isNewerVersion(update.version, snapshot.downloadedVersion)
    ) {
      closeUpdateQuietly(update)
      snapshot = {
        ...snapshot,
        currentVersion,
        lastCheckedAt: nowIso,
        retryAttempt: 0,
        nextRetryAt: null,
        error: null,
        upToDate: false,
        shouldPromptUser: false,
        phase: 'ready'
      }
      await persistUpdateConfig([{ key: 'update.lastCheckedAt', value: nowIso }])
      emitState()
      return cloneSnapshot()
    }

    if (cachedUpdate && cachedUpdate !== downloadedUpdate) {
      closeUpdateQuietly(cachedUpdate)
    }
    cachedUpdate = update

    const available: AvailableUpdateInfo = {
      version: update.version,
      currentVersion,
      notes: update.body ?? null,
      pubDate: update.date ?? null
    }

    const shouldAutoDownload = snapshot.autoDownload
    const shouldPromptUser = !shouldAutoDownload
      && (manual || !isPostponedFor(update.version, nowMs))

    snapshot = {
      ...snapshot,
      currentVersion,
      lastCheckedAt: nowIso,
      retryAttempt: 0,
      nextRetryAt: null,
      error: null,
      upToDate: false,
      available,
      phase: 'available',
      shouldPromptUser
    }
    await persistUpdateConfig([{ key: 'update.lastCheckedAt', value: nowIso }])
    emitState()

    if (shouldAutoDownload) {
      return await downloadLocked(true)
    }

    return cloneSnapshot()
  } catch (err) {
    const msg = errorMessage(err)
    const nowMs = Date.now()
    if (manual) {
      snapshot = {
        ...snapshot,
        phase: 'error',
        error: msg,
        shouldPromptUser: false
      }
      emitState()
      throw new Error(msg, { cause: err })
    }

    scheduleBackoff(nowMs)
    snapshot = {
      ...snapshot,
      phase: snapshot.downloadedVersion ? 'ready' : 'idle',
      error: null,
      shouldPromptUser: false
    }
    emitState()
    return cloneSnapshot()
  } finally {
    busy = false
  }
}

export async function updaterDownload(): Promise<UpdaterSnapshot> {
  await ensureHydrated()
  if (busy) {
    throw new Error('Another updater operation is currently in progress')
  }

  busy = true
  try {
    return await downloadLocked(false)
  } finally {
    busy = false
  }
}

export async function updaterInstallAndRestart(): Promise<void> {
  await ensureHydrated()
  if (busy) {
    throw new Error('Another updater operation is currently in progress')
  }
  if (snapshot.phase !== 'ready' || !downloadedUpdate) {
    throw new Error('No downloaded update is ready to apply')
  }

  busy = true
  const pkg = downloadedUpdate
  downloadedUpdate = null

  snapshot = {
    ...snapshot,
    phase: 'applying',
    error: null
  }
  emitState()

  try {
    await flushAllPendingDrafts().catch(() => {})
    exitApplied = true
    await pkg.install({ restartAfterInstall: true })

    if (platform() !== 'windows') {
      await relaunch()
    }
  } catch (err) {
    exitApplied = false
    downloadedUpdate = pkg
    const msg = errorMessage(err)
    snapshot = {
      ...snapshot,
      phase: 'error',
      error: msg
    }
    emitState()
    throw new Error(msg, { cause: err })
  } finally {
    busy = false
  }
}

export async function updaterApplyPendingOnExit(): Promise<void> {
  if (exitApplied || !downloadedUpdate || snapshot.phase !== 'ready') return
  exitApplied = true
  const pkg = downloadedUpdate
  downloadedUpdate = null
  await pkg.install({ restartAfterInstall: false }).catch(() => {})
}

export async function updaterPostpone(): Promise<UpdaterSnapshot> {
  await ensureHydrated()
  if (!snapshot.available) {
    throw new Error('No pending update to postpone')
  }

  const version = snapshot.available.version
  const timestamp = new Date().toISOString()
  postponedInSession = version
  snapshot = {
    ...snapshot,
    shouldPromptUser: false,
    postponedVersion: version,
    postponedAt: timestamp
  }
  await persistUpdateConfig([
    { key: 'update.postponedVersion', value: version },
    { key: 'update.postponedAt', value: timestamp }
  ])
  emitState()
  return cloneSnapshot()
}

export type UpdaterSettingsPatch = {
  mode?: UpdateModeOption
  showReleaseNotes?: boolean
  autoDownload?: boolean
}

export async function updaterSetSettings(
  settings: boolean | UpdaterSettingsPatch
): Promise<UpdaterSnapshot> {
  await ensureHydrated()
  const patch: UpdaterSettingsPatch
    = typeof settings === 'boolean' ? { autoDownload: settings } : settings

  const nextMode = patch.mode ?? snapshot.mode
  const nextShowReleaseNotes = patch.showReleaseNotes ?? snapshot.showReleaseNotes
  const nextAutoDownload = patch.autoDownload ?? snapshot.autoDownload
  const turnedOn = !snapshot.autoDownload && nextAutoDownload

  snapshot = {
    ...snapshot,
    mode: nextMode,
    showReleaseNotes: nextShowReleaseNotes,
    autoDownload: nextAutoDownload,
    shouldPromptUser: turnedOn && snapshot.phase === 'available'
      ? false
      : (!nextAutoDownload && snapshot.phase === 'downloading'
          ? false
          : snapshot.shouldPromptUser)
  }

  const configPatches: Array<{ key: string, value: unknown }> = []
  if (patch.mode !== undefined) {
    configPatches.push({ key: 'update.mode', value: nextMode })
  }
  if (patch.showReleaseNotes !== undefined) {
    configPatches.push({ key: 'update.showReleaseNotes', value: nextShowReleaseNotes })
  }
  if (patch.autoDownload !== undefined) {
    configPatches.push({ key: 'update.autoDownload', value: nextAutoDownload })
  }

  if (configPatches.length > 0) {
    await persistUpdateConfig(configPatches)
  }
  emitState()

  if (turnedOn && snapshot.phase === 'available' && cachedUpdate && !busy) {
    busy = true
    void downloadLocked(true)
      .catch(() => {})
      .finally(() => {
        busy = false
      })
  }

  return cloneSnapshot()
}

export function startUpdaterScheduler(): () => void {
  if (!isTauriRuntime()) return () => {}

  let stopped = false
  let intervalId: number | undefined

  const getMode = (): UpdateModeOption =>
    getAppConfig().update?.mode ?? snapshot.mode ?? DEFAULT_UPDATE_CONFIG.mode

  const runScheduledCheck = () => {
    const mode = getMode()
    if (stopped || mode === 'manual' || mode === 'none' || shouldDeferAutoCheck(Date.now())) {
      return
    }
    void updaterCheck(false).catch(() => {})
  }

  const startupTimer = window.setTimeout(() => {
    const mode = getMode()
    if (stopped || mode === 'manual' || mode === 'none') return
    runScheduledCheck()
    if (!stopped && mode === 'default') {
      intervalId = window.setInterval(runScheduledCheck, CHECK_INTERVAL_MS)
    }
  }, STARTUP_CHECK_DELAY_MS)

  return () => {
    stopped = true
    window.clearTimeout(startupTimer)
    if (intervalId !== undefined) {
      window.clearInterval(intervalId)
    }
  }
}

export async function listenUpdaterState(
  handler: (next: UpdaterSnapshot) => void
): Promise<UnlistenFn> {
  stateListeners.add(handler)
  return () => {
    stateListeners.delete(handler)
  }
}

export async function listenUpdaterProgress(
  handler: (progress: UpdaterProgress) => void
): Promise<UnlistenFn> {
  progressListeners.add(handler)
  return () => {
    progressListeners.delete(handler)
  }
}

export function __resetUpdaterForTests(): void {
  snapshot = createInitialSnapshot()
  hydrated = false
  busy = false
  exitApplied = false
  postponedInSession = null
  cachedUpdate = null
  downloadedUpdate = null
  stateListeners.clear()
  progressListeners.clear()
}
