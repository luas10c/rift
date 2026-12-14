import { Suspense, lazy, useEffect, useEffectEvent, useRef, useState } from 'react'
import { useAppHotkeys, useHotkeys, useHotkeysContext } from '@tanstack/react-hotkeys'
import { useNavigate, useRouterState } from '@tanstack/react-router'
import { invoke } from '@tauri-apps/api/core'
import { getCurrentWindow } from '@tauri-apps/api/window'
import { exit, relaunch } from '@tauri-apps/plugin-process'
import { AnimatePresence, domAnimation, LazyMotion, m } from 'motion/react'
import { useTranslation } from 'react-i18next'

import { AlertDialog } from '#/components/AlertDialog'
import { CommandPalette, type CommandPaletteCommand } from '#/components/CommandPalette'
import { ConfirmDialogHost } from '#/components/ConfirmDialogHost'
import { StatusBar, type DiscordStatusSummary } from '#/components/StatusBar'
import { Toaster, toast } from '#/components/Toaster'
import { UnsavedChangesAlert } from '#/components/UnsavedChangesAlert'
import { AppTitlebar } from '#/components/AppTitlebar'

// Dialogs are code-split: their bundles only load the first time each one
// opens, keeping the cold-start chunk lean.
const DonationDialog = lazy(() =>
  import('#/components/DonationDialog').then((m) => ({ default: m.DonationDialog })))
const DraftRecoveryDialog = lazy(() =>
  import('#/components/DraftRecoveryDialog').then((m) => ({ default: m.DraftRecoveryDialog })))
const ThemePickerDialog = lazy(() =>
  import('#/components/ThemePickerDialog').then((m) => ({ default: m.ThemePickerDialog })))
const KeyboardShortcutsDialog = lazy(() =>
  import('#/components/KeyboardShortcutsDialog').then((m) => ({ default: m.KeyboardShortcutsDialog })))
const UpdateAvailableDialog = lazy(() =>
  import('#/components/UpdateAvailableDialog').then((m) => ({ default: m.UpdateAvailableDialog })))

/** Stays true after the first open so a lazy dialog remains mounted (and keeps its exit animation) once loaded. */
function useEverOpened(open: boolean): boolean {
  const [everOpened, setEverOpened] = useState(open)
  // Adjust during render (React-endorsed derived-state pattern) instead of an effect.
  if (open && !everOpened) setEverOpened(true)
  return everOpened
}
import {
  connectSaved,
  getConnectionState,
  listConnections,
  listenConnectionState
} from '#/bridge/connection'
import {
  draftGetWarning,
  flushAllPendingDrafts,
  listenDraftsWarning,
  type DraftEntityType
} from '#/bridge/drafts'
import { searchExtensions } from '#/bridge/extension'
import { listenHistoryWarning } from '#/bridge/history'
import {
  getCachedAppVersion,
  isTauriRuntime,
  listenUpdaterProgress,
  listenUpdaterState,
  startUpdaterScheduler,
  updaterApplyPendingOnExit,
  updaterCheck,
  updaterDownload,
  updaterGetState,
  updaterInstallAndRestart,
  updaterPostpone,
  type UpdaterSnapshot
} from '#/bridge/updater'
import { getAppConfig, useAppConfig } from '#/bridge/config'
import { getEngineSpec } from '#/engines'
import { useConnectionActions } from '#/hooks/use-connection-actions'
import { LauncherShell, WorkspaceShell } from '#/components/AppShell'
import {
  applyConnectionStateSnapshot,
  connectionErrorCategoryKey,
  setActiveConnection,
  setConnectionBooting,
  useConnectionStore
} from '#/state/connection'
import { requestDraftRestore } from '#/state/entity-requests'
import { useAnyEditorDirty } from '#/state/editor-dirty'
import {
  buildLocalizedDiscordPresence,
  discordSectionForPath,
  useDiscordEditorEntity
} from '#/state/discord-activity'
import { cn } from '#/utils/cn'
import { formatShortcut, isMacosPlatform } from '#/utils/format-shortcut'
import {
  deleteAllDrafts,
  deleteDraft,
  listDrafts,
  normalizeDraftEntityType,
  subscribeDraftsChanged,
  type EditorDraftRecord
} from '#/utils/draft-db'

type MainLayoutHotkeysProps = {
  onReload: () => void | Promise<void>
  onQuit: () => void | Promise<void>
  onSwitchConnection: () => void
  onNavigateExtensions: () => void
  onNavigateExplorer: () => void
  onToggleThemes: () => void
  onOpenSettings: () => void
  onOpenKeyboardShortcuts: () => void
  onToggleHistory: () => void
  onToggleFullscreen: () => void | Promise<void>
  onOpenCommandPalette: () => void
}

function MainLayoutHotkeys({
  onReload,
  onQuit,
  onSwitchConnection,
  onNavigateExtensions,
  onNavigateExplorer,
  onToggleThemes,
  onOpenSettings,
  onOpenKeyboardShortcuts,
  onToggleHistory,
  onToggleFullscreen,
  onOpenCommandPalette
}: MainLayoutHotkeysProps) {
  const appHotkeys = useAppHotkeys()
  useHotkeys([
    { hotkey: appHotkeys.appReload, async callback() { await onReload() } },
    { hotkey: appHotkeys.appQuit, async callback() { await onQuit() } },
    { hotkey: appHotkeys.commandPalette, callback: onOpenCommandPalette },
    { hotkey: appHotkeys.connectionSwitch, callback: onSwitchConnection },
    { hotkey: appHotkeys.navExtensions, callback: onNavigateExtensions },
    { hotkey: appHotkeys.navExplorer, callback: onNavigateExplorer },
    { hotkey: appHotkeys.appThemes, callback: onToggleThemes },
    { hotkey: appHotkeys.navSettings, callback: onOpenSettings },
    { hotkey: appHotkeys.navKeyboardShortcuts, callback: onOpenKeyboardShortcuts },
    { hotkey: appHotkeys.navHistory, callback: onToggleHistory },
    { hotkey: appHotkeys.appFullscreen, async callback() { await onToggleFullscreen() } }
  ])
  return null
}

const currentWindow = getCurrentWindow()

const defaultDiscordStatus: DiscordStatusSummary = {
  enabled: true,
  connected: false,
  reconnectEnabled: true,
  retryDelaysMs: [2000, 5000, 10000, 30000],
  pingIntervalSeconds: 30
}

const refreshDiscordStatus = async (): Promise<DiscordStatusSummary> => {
  const next = await invoke<DiscordStatusSummary>('get_discord_presence_status').catch(
    () => defaultDiscordStatus
  )
  return next
}

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

function isWorkspaceOnlyPath(path: string): boolean {
  if (path === '/settings') return false
  if (path.startsWith('/connections')) return false
  return true
}

export function AppLayout() {
  const { t, i18n } = useTranslation()
  const navigate = useNavigate()
  const currentPath = useRouterState({ select: (s) => s.location.pathname })

  const connectionStore = useConnectionStore()
  const { shellMode, status, activeConnection, lastError, reconnectAttempt, maxReconnectAttempts } = connectionStore
  const isEditorDirty = useAnyEditorDirty()
  const discordEditorEntity = useDiscordEditorEntity()
  const appConfig = useAppConfig()
  const discordActivityDetail = appConfig.discord?.activityDetail ?? 'basic'

  const [extensionsLoading, setExtensionsLoading] = useState(true)
  const [discordStatus, setDiscordStatus] = useState<DiscordStatusSummary>(defaultDiscordStatus)
  const [discordRetryInSeconds, setDiscordRetryInSeconds] = useState<number | undefined>(undefined)
  const [retryTarget, setRetryTarget] = useState<number | null>(null)
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false)
  const [themePickerOpen, setThemePickerOpen] = useState(false)
  const themePickerEverOpened = useEverOpened(themePickerOpen)
  // Opens from the Help menu; also auto-opened on every launch once the boot
  // shell settles (see effect below).
  const [donationDialogOpen, setDonationDialogOpen] = useState(false)
  const donationEverOpened = useEverOpened(donationDialogOpen)
  const donationAutoPromptAttemptedRef = useRef(false)
  const [keyboardShortcutsShell, setKeyboardShortcutsShell] = useState<string | null>(null)
  const keyboardShortcutsOpen = keyboardShortcutsShell === shellMode
  const keyboardShortcutsEverOpened = useEverOpened(keyboardShortcutsOpen)
  const [updaterSnapshot, setUpdaterSnapshot] = useState<UpdaterSnapshot | null>(null)
  const [appVersion, setAppVersion] = useState<string | null>(null)
  const [updateDialogOpen, setUpdateDialogOpen] = useState(false)
  const updateEverOpened = useEverOpened(updateDialogOpen)
  const [suppressedDialogVersion, setSuppressedDialogVersion] = useState<string | null>(null)
  const [savedConnectionNames, setSavedConnectionNames] = useState<string[]>([])
  const [pendingDrafts, setPendingDrafts] = useState<EditorDraftRecord[]>([])
  const [draftRecoveryOpen, setDraftRecoveryOpen] = useState(false)
  const draftRecoveryEverOpened = useEverOpened(draftRecoveryOpen)
  const autoConnectAttemptedRef = useRef(false)
  const retryAtRef = useRef<number | null>(null)
  const readyToastVersionRef = useRef<string | null>(null)
  const recoveryPromptShownRef = useRef(false)
  const prevShellModeRef = useRef(shellMode)
  const translateRef = useRef(t)
  translateRef.current = t

  const [isMaximized, setIsMaximized] = useState(false)
  const [isFullscreenState, setIsFullscreenState] = useState(false)

  const connectionActions = useConnectionActions()

  const refreshWindowState = async () => {
    try {
      setIsMaximized(await currentWindow.isMaximized())
      setIsFullscreenState(await currentWindow.isFullscreen())
    } catch {
      /* ignore */
    }
  }

  const onRefreshWindowState = useEffectEvent(refreshWindowState)

  useEffect(() => {
    void onRefreshWindowState()
    let unlistenResized: (() => void) | undefined
    let unlistenMoved: (() => void) | undefined
    let disposed = false

    currentWindow.onResized(() => {
      void onRefreshWindowState()
    }).then((fn) => {
      if (disposed) fn?.()
      else unlistenResized = fn
    }).catch(() => {})

    currentWindow.onMoved(() => {
      void onRefreshWindowState()
    }).then((fn) => {
      if (disposed) fn?.()
      else unlistenMoved = fn
    }).catch(() => {})

    return () => {
      disposed = true
      unlistenResized?.()
      unlistenMoved?.()
    }
  }, [])

  // Subscribe to Rust connection://state and perform neutral boot hydration without shell flash
  useEffect(() => {
    if (!isTauriRuntime()) return

    let active = true
    let unlistenConn: (() => void) | undefined
    setConnectionBooting(true)

    void listenConnectionState((snap) => {
      if (active) {
        applyConnectionStateSnapshot(snap, true)
      }
    }).then((fn) => {
      if (active) unlistenConn = fn
      else fn()
    })

    const hydrate = async () => {
      try {
        const snap = await getConnectionState()
        if (!active) return
        applyConnectionStateSnapshot(snap, false)

        if (!autoConnectAttemptedRef.current && snap.status === 'disconnected') {
          autoConnectAttemptedRef.current = true
          const { connections } = getAppConfig()
          const shouldAutoConnect = Boolean(connections?.autoConnect)
          const autoConnectName = connections?.autoConnectName?.trim()
          if (shouldAutoConnect && autoConnectName) {
            try {
              await connectSaved(autoConnectName)
              toast(translateRef.current('connections.save.connectedToast'), {
                description: translateRef.current('connections.save.connectedDescription', {
                  name: autoConnectName
                })
              })
            } catch (error) {
              toast.error(translateRef.current('connections.save.connectErrorToast'), {
                description: String(error)
              })
            }
          }
        }
      } catch {
        /* ignore outside Tauri */
      } finally {
        if (active) {
          setConnectionBooting(false)
        }
      }
    }

    void hydrate()
    void getCachedAppVersion()
      .then((ver) => {
        if (active && ver) setAppVersion(ver)
      })
      .catch(() => {})

    return () => {
      active = false
      unlistenConn?.()
    }
  }, [])

  // Enforce route boundaries whenever shellMode or currentPath changes
  useEffect(() => {
    if (shellMode === 'boot') return

    if (shellMode === 'launcher' && isWorkspaceOnlyPath(currentPath)) {
      void navigate({ to: '/connections/new', replace: true })
    } else if (shellMode === 'workspace' && currentPath.startsWith('/connections')) {
      void navigate({ to: '/', replace: true })
    }
  }, [currentPath, navigate, shellMode])

  // Focus handoff on Launcher <-> Workspace transition
  useEffect(() => {
    const prev = prevShellModeRef.current
    prevShellModeRef.current = shellMode
    if (shellMode === 'boot' || prev === shellMode) return

    const rafId = window.requestAnimationFrame(() => {
      if (shellMode === 'workspace') {
        const workspaceMain = document.querySelector<HTMLElement>('[data-testid="workspace-main"]')
        if (!workspaceMain) return
        const firstFocusable = workspaceMain.querySelector<HTMLElement>(
          'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
        )
        ;(firstFocusable ?? workspaceMain).focus()
      } else if (shellMode === 'launcher') {
        const selectedConn = document.querySelector<HTMLElement>(
          '[data-testid="connection-list-item"][aria-pressed="true"], [data-testid="connection-list-item"]'
        )
        if (selectedConn) {
          selectedConn.focus()
        } else {
          document.querySelector<HTMLElement>('[data-testid="launcher-main"]')?.focus()
        }
      }
    })

    return () => {
      window.cancelAnimationFrame(rafId)
    }
  }, [shellMode])

  const handleQuit = async () => {
    await flushAllPendingDrafts().catch(() => {})
    await updaterApplyPendingOnExit().catch(() => {})
    await exit()
  }

  const hotkeysContext = useHotkeysContext()

  const handleFullscreen = async () => {
    const isFullscreen = await currentWindow.isFullscreen()
    await currentWindow.setFullscreen(!isFullscreen)
  }

  const handleNavigateExtensions = () => {
    if (currentPath === '/extensions') {
      navigate({ to: shellMode === 'launcher' ? '/connections/new' : '/' })
    } else {
      navigate({ to: '/extensions' })
    }
  }

  const handleToggleHistory = () => {
    if (shellMode !== 'workspace') return
    if (currentPath === '/history') {
      navigate({ to: '/' })
    } else {
      navigate({ to: '/history' })
    }
  }

  const handleSwitchConnection = () => {
    if (shellMode === 'workspace') {
      connectionActions.requestSwitchConnection()
    }
  }

  const handleOpenSettings = () => {
    navigate({ to: '/settings' })
  }

  const handleOpenKeyboardShortcuts = () => {
    setKeyboardShortcutsShell(shellMode)
  }

  const handleToggleThemes = () => {
    setThemePickerOpen((open) => !open)
  }

  const handleReload = async () => {
    await flushAllPendingDrafts().catch(() => {})
    await relaunch()
  }

  const scheduleRetry = useEffectEvent((targetMs: number) => {
    retryAtRef.current = targetMs
    setRetryTarget(targetMs)
    setDiscordRetryInSeconds(Math.max(1, Math.ceil((targetMs - Date.now()) / 1000)))
  })
  const clearRetry = useEffectEvent(() => {
    retryAtRef.current = null
    setRetryTarget(null)
    setDiscordRetryInSeconds(undefined)
  })

  const refreshExtensions = useEffectEvent(async () => {
    try {
      await searchExtensions()
    } catch {
      // The extensions screen surfaces failures; the loading state clears anyway.
    }
  })

  useEffect(() => {
    let active = true

    async function setup() {
      await invoke('load_extensions').catch(() => {})
      if (!active) return

      await refreshExtensions()
      if (!active) return

      // Discord presence is polled by its own effect (delayed, deduplicated);
      // don't block the extensions spinner on it here.
      setExtensionsLoading(false)
    }

    setup().catch(() => {
      if (active) setExtensionsLoading(false)
    })

    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    if (!isTauriRuntime()) return

    let active = true
    let unlistenState: (() => void) | undefined
    let unlistenProgress: (() => void) | undefined
    let unlistenHistoryWarning: (() => void) | undefined
    let unlistenDraftsWarning: (() => void) | undefined
    let unlistenCloseRequested: (() => void) | undefined
    let closingWindow = false

    void updaterGetState()
      .then((snap) => {
        if (active) {
          setUpdaterSnapshot(snap)
          if (snap.currentVersion) {
            setAppVersion((prev) => prev ?? snap.currentVersion)
          }
        }
      })
      .catch(() => {})

    void draftGetWarning()
      .then((warning) => {
        if (active && warning) {
          toast.warning(translateRef.current('common.unsavedChanges.corruptRecoveredTitle'), {
            description: warning
          })
        }
      })
      .catch(() => {})

    void listenDraftsWarning((warning) => {
      if (!active) return
      toast.warning(translateRef.current('common.unsavedChanges.corruptRecoveredTitle'), {
        description: warning
      })
    }).then((fn) => {
      if (active) unlistenDraftsWarning = fn
      else fn()
    })

    currentWindow.onCloseRequested(async (event) => {
      if (closingWindow) return
      closingWindow = true
      event.preventDefault()
      try {
        await flushAllPendingDrafts()
        await updaterApplyPendingOnExit()
      } finally {
        await currentWindow.destroy().catch(() => {})
      }
    }).then((fn) => {
      if (active) unlistenCloseRequested = fn
      else fn()
    }).catch(() => {})

    void listenUpdaterState((snap) => {
      if (!active) return
      setUpdaterSnapshot(snap)
      if (!snap.shouldPromptUser) {
        setSuppressedDialogVersion((prev) =>
          prev && snap.available?.version !== prev ? null : prev)
      }
    }).then((fn) => {
      if (active) unlistenState = fn
      else fn()
    })

    void listenUpdaterProgress((progress) => {
      if (!active) return
      setUpdaterSnapshot((prev) => (prev ? { ...prev, phase: 'downloading', progress } : prev))
    }).then((fn) => {
      if (active) unlistenProgress = fn
      else fn()
    })

    void listenHistoryWarning((warning) => {
      if (!active) return
      toast.warning(translateRef.current('history.corruptRecoveredTitle'), {
        description: warning
      })
    }).then((fn) => {
      if (active) unlistenHistoryWarning = fn
      else fn()
    })

    const stopUpdaterScheduler = startUpdaterScheduler()

    const handleOpenRequest = () => {
      setSuppressedDialogVersion(null)
      setUpdateDialogOpen(true)
    }
    window.addEventListener('rift:open-update-dialog', handleOpenRequest)

    return () => {
      active = false
      stopUpdaterScheduler()
      unlistenState?.()
      unlistenProgress?.()
      unlistenHistoryWarning?.()
      unlistenDraftsWarning?.()
      unlistenCloseRequested?.()
      window.removeEventListener('rift:open-update-dialog', handleOpenRequest)
    }
  }, [])

  // Detect pending drafts after startup/connection becomes ready and surface a non-blocking recovery prompt
  useEffect(() => {
    if (shellMode === 'boot') return

    let active = true
    const checkPending = async () => {
      try {
        const [allDrafts, savedConns] = await Promise.all([
          listDrafts(),
          listConnections().catch(() => [])
        ])
        if (!active) return
        const connNames = savedConns.map((c) => c.name)
        setSavedConnectionNames(connNames)
        setPendingDrafts(allDrafts)

        if (allDrafts.length === 0 || recoveryPromptShownRef.current) return

        const activeName = activeConnection?.name ?? null
        const relevant = allDrafts.filter((d) => {
          const orphan = d.connectionName !== 'default' && connNames.length > 0 && !connNames.includes(d.connectionName)
          return orphan || (activeName ? d.connectionName === activeName : d.connectionName === 'default')
        })

        if (relevant.length > 0) {
          recoveryPromptShownRef.current = true
          toast.info(
            translateRef.current('common.unsavedChanges.recoveryToastTitle', { count: relevant.length }),
            {
              description: translateRef.current('common.unsavedChanges.recoveryToastDescription'),
              duration: 12000,
              action: {
                label: translateRef.current('common.unsavedChanges.reviewDraftsAction'),
                onClick: () => setDraftRecoveryOpen(true)
              }
            }
          )
        }
      } catch {
        /* ignore */
      }
    }

    void checkPending()
    const unsubscribe = subscribeDraftsChanged(() => {
      void listDrafts()
        .then((allDrafts) => {
          if (active) setPendingDrafts(allDrafts)
        })
        .catch(() => {})
    })
    return () => {
      active = false
      unsubscribe()
    }
  }, [activeConnection?.name, shellMode])

  // Queue manual update dialog so it never interrupts dirty editors or other open blocking dialogs.
  useEffect(() => {
    const candidateVersion = updaterSnapshot?.available?.version
    const wantsPrompt = Boolean(
      updaterSnapshot?.shouldPromptUser
      && updaterSnapshot.phase === 'available'
      && !updaterSnapshot.autoDownload
      && candidateVersion
      && suppressedDialogVersion !== candidateVersion
    )
    if (!wantsPrompt || updateDialogOpen) return

    let intervalId: number | undefined
    const tryOpen = () => {
      if (isEditorDirty || themePickerOpen) return false
      if (typeof document !== 'undefined') {
        const blockingModal = document.querySelector(
          '[role="dialog"]:not([data-testid="update-available-dialog"]), [role="alertdialog"]'
        )
        if (blockingModal) return false
      }
      setUpdateDialogOpen(true)
      return true
    }

    const immediateTimer = window.setTimeout(() => {
      if (!tryOpen()) {
        intervalId = window.setInterval(() => {
          if (tryOpen() && intervalId !== undefined) {
            window.clearInterval(intervalId)
            intervalId = undefined
          }
        }, 1000)
      }
    }, 0)

    return () => {
      window.clearTimeout(immediateTimer)
      if (intervalId !== undefined) {
        window.clearInterval(intervalId)
      }
    }
  }, [
    isEditorDirty,
    suppressedDialogVersion,
    themePickerOpen,
    updateDialogOpen,
    updaterSnapshot
  ])

  // Every launch: showcase the donation dialog once the boot shell has
  // settled and no higher-priority surface (draft recovery, update prompt,
  // theme picker, dirty editor) is in the way.
  const updatePromptPending = Boolean(
    updaterSnapshot?.shouldPromptUser
    && updaterSnapshot.phase === 'available'
    && !updaterSnapshot.autoDownload
    && updaterSnapshot.available?.version
    && suppressedDialogVersion !== updaterSnapshot.available.version
  )

  useEffect(() => {
    if (donationAutoPromptAttemptedRef.current) return
    if (
      shellMode === 'boot'
      || draftRecoveryOpen
      || updateDialogOpen
      || themePickerOpen
      || isEditorDirty
      || updatePromptPending
    ) return

    const timer = window.setTimeout(() => {
      donationAutoPromptAttemptedRef.current = true
      setDonationDialogOpen(true)
    }, 600)
    return () => window.clearTimeout(timer)
  }, [
    shellMode,
    draftRecoveryOpen,
    updateDialogOpen,
    themePickerOpen,
    isEditorDirty,
    updatePromptPending
  ])

  // Non-intrusive toast in auto-download mode once update is ready for restart.
  useEffect(() => {
    if (
      updaterSnapshot?.phase !== 'ready'
      || !updaterSnapshot.autoDownload
      || !updaterSnapshot.downloadedVersion
    ) {
      return
    }
    const readyVer = updaterSnapshot.downloadedVersion
    if (readyToastVersionRef.current === readyVer) return
    readyToastVersionRef.current = readyVer

    toast.info(t('settings.sections.updates.toastReadyTitle', { version: readyVer }), {
      description: t('settings.sections.updates.toastReadyDescription'),
      duration: 12000,
      action: {
        label: t('settings.sections.updates.restartToUpdate'),
        onClick: () => {
          void updaterInstallAndRestart().catch((err) => toast.error(String(err)))
        }
      },
      cancel: {
        label: t('settings.sections.updates.toastLater'),
        onClick: () => {}
      }
    })
  }, [t, updaterSnapshot])

  useEffect(() => {
    let active = true
    let timeoutId: number | undefined
    let retryIndex = 0

    const pollDiscordStatus = async () => {
      const next = await refreshDiscordStatus()
      if (!active) return

      setDiscordStatus(next)

      if (!next.enabled) {
        clearRetry()
        timeoutId = window.setTimeout(pollDiscordStatus, 5000)
        return
      }

      const retryDelays = next.retryDelaysMs && next.retryDelaysMs.length > 0
        ? next.retryDelaysMs
        : defaultDiscordStatus.retryDelaysMs ?? [2000, 5000, 10000, 30000]
      const pingDelayMs = Math.max((next.pingIntervalSeconds ?? 30) * 1000, 30000)

      if (next.connected) {
        retryIndex = 0
        clearRetry()
        timeoutId = window.setTimeout(pollDiscordStatus, pingDelayMs)
        return
      }

      if (!next.reconnectEnabled) {
        clearRetry()
        timeoutId = window.setTimeout(pollDiscordStatus, pingDelayMs)
        return
      }

      const retryDelayMs = retryDelays[Math.min(retryIndex, retryDelays.length - 1)] ?? pingDelayMs
      retryIndex += 1
      scheduleRetry(Date.now() + retryDelayMs)
      timeoutId = window.setTimeout(pollDiscordStatus, retryDelayMs)
    }

    const onExtensionStateChanged = () => {
      if (timeoutId) window.clearTimeout(timeoutId)
      void refreshExtensions()
      pollDiscordStatus()
    }

    window.addEventListener('extension-state-changed', onExtensionStateChanged)
    // Defer the first Discord probe until after the UI is interactive; when
    // Discord is closed the IPC connect loop can take a while to give up.
    timeoutId = window.setTimeout(pollDiscordStatus, 1500)

    return () => {
      active = false
      if (timeoutId) window.clearTimeout(timeoutId)
      window.removeEventListener('extension-state-changed', onExtensionStateChanged)
    }
  }, [])

  useEffect(() => {
    if (!isTauriRuntime()) return

    const section = discordSectionForPath(currentPath)
    const engineId = activeConnection?.engine ?? null
    const engineLabel = engineId ? (getEngineSpec(engineId)?.label ?? engineId) : null
    const dbConnected = status === 'connected'
    const themeLabel = appConfig.theme?.trim() || 'system'
    const { localizedState, localizedDetails, localizedLargeText } = buildLocalizedDiscordPresence(t, {
      dbConnected,
      detailMode: discordActivityDetail,
      section,
      entity: discordEditorEntity,
      engineLabel,
      themeLabel
    })

    const timer = window.setTimeout(() => {
      void invoke('set_discord_presence_activity', {
        context: {
          section,
          entityType: discordEditorEntity?.entityType ?? null,
          entityId: discordEditorEntity?.entityId ?? null,
          entityName: discordEditorEntity?.entityName ?? null,
          isNewEntity: discordEditorEntity?.isNewEntity ?? false,
          engineLabel,
          localizedState,
          localizedDetails,
          localizedLargeText
        }
      }).catch(() => {})
    }, 350)

    return () => {
      window.clearTimeout(timer)
    }
  }, [
    currentPath,
    discordEditorEntity,
    activeConnection?.engine,
    status,
    discordActivityDetail,
    appConfig.theme,
    i18n.language,
    t
  ])

  useEffect(() => {
    if (retryTarget === null) return

    const tick = () => {
      if (retryAtRef.current === null) return
      const remaining = Math.max(0, Math.ceil((retryAtRef.current - Date.now()) / 1000))
      setDiscordRetryInSeconds(remaining)
    }

    tick()
    const intervalId = window.setInterval(tick, 1000)
    return () => window.clearInterval(intervalId)
  }, [retryTarget])

  const handleNavigate = (to: string) => {
    if (currentPath === to && to === '/extensions') {
      navigate({ to: shellMode === 'launcher' ? '/connections/new' : '/' })
    } else {
      navigate({ to })
    }
  }

  const handleCheckForUpdates = async () => {
    try {
      const next = await updaterCheck(true)
      if (!next) return
      setUpdaterSnapshot(next)
      if (next.upToDate) {
        toast.success(t('settings.sections.updates.toastUpToDate'))
      } else if (next.phase === 'available' || next.phase === 'ready') {
        setSuppressedDialogVersion(null)
        setUpdateDialogOpen(true)
      } else if (next.phase === 'error' && next.error) {
        toast.error(next.error)
      }
    } catch (error) {
      toast.error(String(error))
    }
  }

  const shortcutHint = (hotkey: string) => formatShortcut(hotkey, isMacosPlatform())

  const commandPaletteCommands: CommandPaletteCommand[] = (() => {
    const groupNav = t('commandPalette.groups.navigation')
    const groupApp = t('commandPalette.groups.application')
    const groupConn = t('commandPalette.groups.connection')

    const navCommand = (
      id: string,
      label: string,
      path: string,
      shortcut?: string,
      keywords?: string
    ): CommandPaletteCommand => ({
      id,
      label,
      group: groupNav,
      shortcut,
      keywords,
      onSelect: () => handleNavigate(path)
    })

    const appCommands: CommandPaletteCommand[] = [
      {
        id: 'themes',
        label: t('activityBar.themes'),
        group: groupApp,
        shortcut: shortcutHint('Mod+Shift+T'),
        keywords: 'theme color appearance tema cores',
        onSelect: () => setThemePickerOpen(true)
      },
      {
        id: 'keyboard-shortcuts',
        label: t('activityBar.shortcuts'),
        group: groupApp,
        shortcut: shortcutHint('Mod+Shift+K'),
        keywords: 'keyboard shortcuts hotkeys atalhos teclado',
        onSelect: handleOpenKeyboardShortcuts
      },
      {
        id: 'check-updates',
        label: t('activityBar.checkForUpdates'),
        group: groupApp,
        keywords: 'update version atualizacoes',
        onSelect: () => void handleCheckForUpdates()
      },
      {
        id: 'fullscreen',
        label: t('titlebar.menu.fullscreen'),
        group: groupApp,
        shortcut: 'F11',
        keywords: 'fullscreen tela cheia',
        onSelect: () => void handleFullscreen()
      }
    ]

    if (shellMode === 'launcher') {
      return [
        navCommand('connections', t('titlebar.screens.connections'), '/connections/new', undefined, 'connections conexoes connection'),
        navCommand('extensions', t('activityBar.extensions'), '/extensions', shortcutHint('Mod+Shift+X'), 'extensions extensoes'),
        navCommand('settings', t('activityBar.settings'), '/settings', undefined, 'settings configuracoes preferences'),
        ...appCommands,
        {
          id: 'quit',
          label: t('titlebar.menu.quit'),
          group: groupApp,
          shortcut: shortcutHint('Mod+Q'),
          onSelect: () => void handleQuit()
        }
      ]
    }

    return [
      navCommand('explorer', t('activityBar.explorer'), '/', shortcutHint('Mod+Shift+E'), 'explorer home database'),
      navCommand('items', t('titlebar.screens.items'), '/items', undefined, 'items item template'),
      navCommand('creatures', t('titlebar.screens.creatures'), '/creatures', undefined, 'creatures creature template npc'),
      navCommand('quests', t('titlebar.screens.quests'), '/quests', undefined, 'quests quest template'),
      navCommand('gameobjects', t('titlebar.screens.gameobjects'), '/gameobjects', undefined, 'gameobjects gameobject template'),
      navCommand('smartai', t('titlebar.screens.smartai'), '/smartai', undefined, 'smartai smart ai'),
      navCommand('gossip', t('titlebar.screens.gossip'), '/gossip', undefined, 'gossip npc text menu'),
      navCommand('waypoints', t('titlebar.screens.waypoints'), '/waypoints', undefined, 'waypoints path'),
      navCommand('conditions', t('titlebar.screens.conditions'), '/conditions', undefined, 'conditions condition'),
      navCommand('history', t('activityBar.history'), '/history', shortcutHint('Mod+Shift+H'), 'history queries sql historico'),
      navCommand('extensions', t('activityBar.extensions'), '/extensions', shortcutHint('Mod+Shift+X'), 'extensions extensoes'),
      navCommand('settings', t('activityBar.settings'), '/settings', undefined, 'settings configuracoes preferences'),
      ...appCommands,
      {
        id: 'switch-connection',
        label: t('statusBar.switchConnection'),
        group: groupConn,
        shortcut: shortcutHint('Mod+Shift+O'),
        keywords: 'connection switch trocar conexao',
        onSelect: () => connectionActions.requestSwitchConnection()
      },
      {
        id: 'disconnect',
        label: t('statusBar.disconnect'),
        group: groupConn,
        keywords: 'disconnect desconectar connection',
        onSelect: () => connectionActions.requestDisconnect()
      },
      {
        id: 'quit',
        label: t('titlebar.menu.quit'),
        group: groupApp,
        shortcut: shortcutHint('Mod+Q'),
        onSelect: () => void handleQuit()
      }
    ]
  })()

  const isFlush = isMaximized || isFullscreenState
  const reduceMotion = prefersReducedMotion()
  const transitionDuration = reduceMotion ? 0 : 0.18

  const liveAnnouncement = (() => {
    if (status === 'connecting') return t('connections.save.connecting')
    if (status === 'connected' && activeConnection) {
      return t('connections.save.connectedDescription', { name: activeConnection.name })
    }
    if (status === 'reconnecting') {
      return t('connections.lostBanner.reconnectingTitle', {
        attempt: Math.max(1, reconnectAttempt),
        max: maxReconnectAttempts
      })
    }
    if (status === 'lost') return t('connections.lostBanner.title')
    if (status === 'error' && lastError) {
      return t(connectionErrorCategoryKey(lastError.category), {
        defaultValue: t('connections.errorCategory.unknown')
      })
    }
    return ''
  })()

  return (
    <div className={cn('h-full min-h-0 min-w-0 bg-transparent', isFlush ? 'rounded-none' : 'rounded-lg')}>
      <div
        className={cn(
          'relative flex h-full min-h-0 min-w-0 flex-col overflow-hidden border border-(--input-border-color) bg-background shadow-(--shadow-modal)',
          isFlush ? 'rounded-none' : 'rounded-lg'
        )}
      >
        {hotkeysContext?.appHotkeysStore && (
          <MainLayoutHotkeys
            onReload={handleReload}
            onQuit={handleQuit}
            onSwitchConnection={handleSwitchConnection}
            onNavigateExtensions={handleNavigateExtensions}
            onNavigateExplorer={() => handleNavigate('/')}
            onToggleThemes={handleToggleThemes}
            onOpenSettings={handleOpenSettings}
            onOpenKeyboardShortcuts={handleOpenKeyboardShortcuts}
            onToggleHistory={handleToggleHistory}
            onToggleFullscreen={handleFullscreen}
            onOpenCommandPalette={() => setCommandPaletteOpen(true)}
          />
        )}

        <div className="sr-only" role="status" aria-live="polite" data-testid="connection-live-region">
          {liveAnnouncement}
        </div>

        <LazyMotion features={domAnimation}>
          <AnimatePresence mode="wait" initial={false}>
            {shellMode === 'boot' && (
              <m.div
                key="boot"
                data-testid="boot-shell"
                initial={{ opacity: 1 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: transitionDuration }}
                className="flex h-full min-h-0 min-w-0 flex-1 flex-col bg-(--color-workbench-background)"
              >
                {/* VSCode-style boot shell: empty chrome first (launcher-mode
                    titlebar/status bar carry no connection state, so nothing
                    flashes), loading status only in the status bar. */}
                <AppTitlebar
                  mode="launcher"
                  onQuit={() => void handleQuit()}
                  onOpenDonation={() => setDonationDialogOpen(true)}
                  className="shrink-0"
                />
                <div className="flex min-h-0 min-w-0 flex-1 flex-col" />
                <StatusBar
                  mode="launcher"
                  appVersion={appVersion}
                  discordStatus={discordStatus}
                  discordRetryInSeconds={discordRetryInSeconds}
                  loadingStatusLabel={extensionsLoading
                    ? t('statusBar.loadingExtensions')
                    : t('boot.restoringConnection')}
                  className="shrink-0"
                />
              </m.div>
            )}

            {shellMode === 'launcher' && (
              <m.div
                key="launcher"
                initial={reduceMotion ? false : { opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={reduceMotion ? undefined : { opacity: 0 }}
                transition={{ duration: transitionDuration, ease: [0.16, 1, 0.3, 1] }}
                className="flex h-full min-h-0 min-w-0 flex-1 flex-col"
              >
                <LauncherShell
                  appVersion={appVersion}
                  extensionsLoading={extensionsLoading}
                  discordStatus={discordStatus}
                  discordRetryInSeconds={discordRetryInSeconds}
                  updateReadyVersion={
                    updaterSnapshot?.phase === 'ready' ? (updaterSnapshot.downloadedVersion ?? null) : null
                  }
                  onOpenUpdate={() => navigate({ to: '/settings' })}
                  onQuit={() => void handleQuit()}
                  onOpenDonation={() => setDonationDialogOpen(true)}
                />
              </m.div>
            )}

            {shellMode === 'workspace' && (
              <m.div
                key="workspace"
                initial={reduceMotion ? false : { opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={reduceMotion ? undefined : { opacity: 0 }}
                transition={{ duration: transitionDuration, ease: [0.16, 1, 0.3, 1] }}
                className="flex h-full min-h-0 min-w-0 flex-1 flex-col"
              >
                <WorkspaceShell
                  currentPath={currentPath}
                  appVersion={appVersion}
                  extensionsLoading={extensionsLoading}
                  discordStatus={discordStatus}
                  discordRetryInSeconds={discordRetryInSeconds}
                  activeConnection={activeConnection}
                  connectionStatus={status}
                  reconnectAttempt={reconnectAttempt}
                  maxReconnectAttempts={maxReconnectAttempts}
                  lastErrorCategory={lastError?.category ?? null}
                  disconnecting={connectionActions.disconnecting}
                  updateReadyVersion={
                    updaterSnapshot?.phase === 'ready' ? (updaterSnapshot.downloadedVersion ?? null) : null
                  }
                  onNavigate={handleNavigate}
                  onOpenSettings={() => handleNavigate('/settings')}
                  onOpenShortcuts={handleOpenKeyboardShortcuts}
                  onOpenThemes={() => setThemePickerOpen(true)}
                  onCheckForUpdates={() => void handleCheckForUpdates()}
                  onOpenUpdate={() => handleNavigate('/settings')}
                  onSwitchConnection={connectionActions.requestSwitchConnection}
                  onDisconnect={connectionActions.requestDisconnect}
                  onReconnect={() => void connectionActions.triggerReconnect()}
                  onQuit={() => void handleQuit()}
                  onOpenDonation={() => setDonationDialogOpen(true)}
                />
              </m.div>
            )}
          </AnimatePresence>
        </LazyMotion>

        <CommandPalette
          open={commandPaletteOpen && shellMode !== 'boot'}
          onOpenChange={setCommandPaletteOpen}
          commands={commandPaletteCommands}
        />

        <ConfirmDialogHost />

        <Toaster richColors />

        {donationEverOpened && (
          <Suspense fallback={null}>
            <DonationDialog
              open={donationDialogOpen && shellMode !== 'boot' && !draftRecoveryOpen}
              onOpenChange={setDonationDialogOpen}
            />
          </Suspense>
        )}

        {themePickerEverOpened && (
          <Suspense fallback={null}>
            <ThemePickerDialog
              open={themePickerOpen}
              onOpenChange={setThemePickerOpen}
              onOpenExtensions={() => handleNavigate('/extensions')}
            />
          </Suspense>
        )}

        {hotkeysContext?.appHotkeysStore && keyboardShortcutsEverOpened && (
          <Suspense fallback={null}>
            <KeyboardShortcutsDialog
              open={keyboardShortcutsOpen}
              onOpenChange={(open) => setKeyboardShortcutsShell(open ? shellMode : null)}
            />
          </Suspense>
        )}

        {updateEverOpened && (
          <Suspense fallback={null}>
            <UpdateAvailableDialog
              open={updateDialogOpen}
              snapshot={updaterSnapshot}
              onOpenChange={(open) => {
                setUpdateDialogOpen(open)
                if (!open && updaterSnapshot?.phase === 'downloading' && updaterSnapshot.available?.version) {
                  setSuppressedDialogVersion(updaterSnapshot.available.version)
                }
              }}
              onDownloadNow={async () => {
                try {
                  const next = await updaterDownload()
                  setUpdaterSnapshot(next)
                } catch (err) {
                  toast.error(String(err))
                }
              }}
              onRemindLater={async () => {
                setUpdateDialogOpen(false)
                try {
                  const next = await updaterPostpone()
                  setUpdaterSnapshot(next)
                } catch {
                  /* ignore */
                }
              }}
              onRestartNow={async () => {
                try {
                  await updaterInstallAndRestart()
                } catch (err) {
                  toast.error(String(err))
                }
              }}
              onRestartLater={() => {
                setUpdateDialogOpen(false)
                if (updaterSnapshot?.downloadedVersion) {
                  setSuppressedDialogVersion(updaterSnapshot.downloadedVersion)
                }
              }}
              onRetry={async () => {
                try {
                  const next = await updaterCheck(true)
                  setUpdaterSnapshot(next)
                } catch (err) {
                  toast.error(String(err))
                }
              }}
            />
          </Suspense>
        )}

        {draftRecoveryEverOpened && (
          <Suspense fallback={null}>
            <DraftRecoveryDialog
              open={draftRecoveryOpen}
              onOpenChange={setDraftRecoveryOpen}
              drafts={pendingDrafts}
              activeConnectionName={activeConnection?.name ?? null}
              savedConnectionNames={savedConnectionNames}
              onRestoreDraft={async (draft) => {
                const canonicalType = normalizeDraftEntityType(
                  draft.entityType ?? draft.entityKind ?? 'item'
                ) as DraftEntityType
                const targetId = String(draft.entityId ?? draft.entry ?? '')
                if (
                  draft.connectionName
                  && draft.connectionName !== 'default'
                  && draft.connectionName !== activeConnection?.name
                  && savedConnectionNames.includes(draft.connectionName)
                ) {
                  const saved = (await listConnections()).find((c) => c.name === draft.connectionName)
                  await connectSaved(draft.connectionName)
                  setActiveConnection(draft.connectionName, saved?.engine ?? null)
                }
                requestDraftRestore({
                  connectionName: draft.connectionName,
                  entityType: canonicalType,
                  entityId: targetId
                })
                setDraftRecoveryOpen(false)
                const routeMap: Record<DraftEntityType, string> = {
                  item: '/items',
                  creature: '/creatures',
                  quest: '/quests',
                  gameobject: '/gameobjects'
                }
                navigate({ to: routeMap[canonicalType] })
              }}
              onDiscardDraft={async (draft) => {
                const canonicalType = normalizeDraftEntityType(
                  draft.entityType ?? draft.entityKind ?? 'item'
                )
                const targetId = String(draft.entityId ?? draft.entry ?? '')
                await deleteDraft(draft.connectionName, draft.engine, canonicalType, targetId)
                setPendingDrafts((prev) =>
                  prev.filter(
                    (d) =>
                      !(
                        d.connectionName === draft.connectionName
                        && normalizeDraftEntityType(d.entityType ?? d.entityKind ?? 'item') === canonicalType
                        && String(d.entityId ?? d.entry ?? '') === targetId
                      )
                  ))
              }}
              onDiscardAll={async () => {
                await deleteAllDrafts()
                setPendingDrafts([])
                setDraftRecoveryOpen(false)
              }}
            />
          </Suspense>
        )}

        <UnsavedChangesAlert
          open={connectionActions.dirtyAlertOpen}
          onOpenChange={connectionActions.setDirtyAlertOpen}
          onConfirm={connectionActions.confirmDiscardDirty}
        />

        <AlertDialog.Root
          open={connectionActions.pendingQueriesCount !== null}
          status="warning"
          closeOnEscape
          closeOnOverlayClick
          onOpenChange={(open) => {
            if (!open) connectionActions.dismissPendingQueriesAlert()
          }}
        >
          <AlertDialog.Content size="md" status="warning" placement="center" className="text-center">
            <AlertDialog.Header className="flex-col items-center px-6 pr-6 text-center">
              <AlertDialog.Icon />
              <div>
                <AlertDialog.Title>{t('connections.pendingQueries.title')}</AlertDialog.Title>
                <AlertDialog.Description>
                  {t('connections.pendingQueries.description', {
                    count: connectionActions.pendingQueriesCount ?? 1
                  })}
                </AlertDialog.Description>
              </div>
            </AlertDialog.Header>
            <AlertDialog.Footer className="justify-center sm:justify-center">
              <AlertDialog.Cancel onClick={connectionActions.dismissPendingQueriesAlert}>
                {t('common.cancel')}
              </AlertDialog.Cancel>
              <AlertDialog.Action variant="warning" onClick={connectionActions.confirmCancelPendingQueries}>
                {t('connections.pendingQueries.confirm')}
              </AlertDialog.Action>
            </AlertDialog.Footer>
            <AlertDialog.Close />
          </AlertDialog.Content>
        </AlertDialog.Root>
      </div>
    </div>
  )
}
