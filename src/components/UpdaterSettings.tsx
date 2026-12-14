import type { TFunction } from 'i18next'
import { useEffect, useEffectEvent, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { ReactComponent as LogoMinimalIcon } from '#/assets/logo-minimal.svg'
import { ReactComponent as RefreshIcon } from '#/assets/refresh.svg'
import {
  DEFAULT_UPDATE_CONFIG,
  UPDATE_MODE_OPTIONS,
  type UpdateModeOption
} from '#/bridge/config'
import {
  listenUpdaterProgress,
  listenUpdaterState,
  updaterCheck,
  updaterGetState,
  updaterInstallAndRestart,
  updaterSetSettings,
  type UpdaterSettingsPatch,
  type UpdaterSnapshot
} from '#/bridge/updater'
import { Button } from '#/components/Button'
import { SelectField } from '#/components/SelectField'
import { SettingsRow, StatusPill, type StatusPillTone } from '#/components/SettingsPrimitives'
import * as Switch from '#/components/Switch'
import { toast } from '#/components/Toaster'
import { cn } from '#/utils/cn'

function statusLabel(
  snapshot: UpdaterSnapshot | null,
  t: TFunction
): string {
  if (!snapshot) return t('settings.sections.updates.stateNotChecked')
  switch (snapshot.phase) {
    case 'checking':
      return t('settings.sections.updates.stateChecking')
    case 'available':
      return t('settings.sections.updates.stateAvailable', {
        version: snapshot.available?.version ?? ''
      })
    case 'downloading': {
      const pct = snapshot.progress?.percent
      return pct !== null && pct !== undefined
        ? t('settings.sections.updates.stateDownloading', { percent: pct })
        : t('settings.sections.updates.stateDownloadingIndeterminate')
    }
    case 'ready':
      return t('settings.sections.updates.stateReady')
    case 'applying':
      return t('settings.sections.updates.stateApplying')
    case 'error':
      return t('settings.sections.updates.stateError', {
        message: snapshot.error ?? ''
      })
    case 'idle':
    default:
      return snapshot.lastCheckedAt
        ? t('settings.sections.updates.stateUpToDate')
        : t('settings.sections.updates.stateNotChecked')
  }
}

function statusTone(snapshot: UpdaterSnapshot | null): StatusPillTone {
  if (snapshot?.phase === 'error') return 'danger'
  if (
    snapshot?.phase === 'ready'
    || snapshot?.phase === 'available'
    || snapshot?.phase === 'downloading'
    || snapshot?.phase === 'checking'
  ) {
    return 'accent'
  }
  if (!snapshot?.lastCheckedAt) return 'muted'
  return 'success'
}

export type UpdaterSettingsProps = {
  onOpenUpdateDialog?: () => void
}

export function UpdaterSettings({ onOpenUpdateDialog }: UpdaterSettingsProps) {
  const { t } = useTranslation()
  const [snapshot, setSnapshot] = useState<UpdaterSnapshot | null>(null)
  const [saving, setSaving] = useState(false)

  const refreshState = async () => {
    try {
      const next = await updaterGetState()
      setSnapshot(next)
    } catch {
      return
    }
  }

  const refreshStateFromEffect = useEffectEvent(refreshState)

  useEffect(() => {
    void refreshStateFromEffect()
  }, [])

  useEffect(() => {
    let active = true
    let unlistenState: (() => void) | undefined
    let unlistenProgress: (() => void) | undefined

    void listenUpdaterState((next) => {
      if (active) setSnapshot(next)
    }).then((fn) => {
      if (active) unlistenState = fn
      else fn()
    })

    void listenUpdaterProgress((progress) => {
      if (!active) return
      setSnapshot((prev) => (prev ? { ...prev, phase: 'downloading', progress } : prev))
    }).then((fn) => {
      if (active) unlistenProgress = fn
      else fn()
    })

    return () => {
      active = false
      unlistenState?.()
      unlistenProgress?.()
    }
  }, [])

  const mode: UpdateModeOption = snapshot?.mode ?? DEFAULT_UPDATE_CONFIG.mode
  const showReleaseNotes = snapshot?.showReleaseNotes ?? DEFAULT_UPDATE_CONFIG.showReleaseNotes
  const autoDownload = snapshot?.autoDownload ?? DEFAULT_UPDATE_CONFIG.autoDownload
  const isChecking = snapshot?.phase === 'checking'
  const isDownloading = snapshot?.phase === 'downloading'
  const isReady = snapshot?.phase === 'ready'
  const isApplying = snapshot?.phase === 'applying'
  const isBusy = isChecking || isDownloading || isApplying || saving

  const applySettingsPatch = async (patch: UpdaterSettingsPatch) => {
    setSaving(true)
    try {
      const next = await updaterSetSettings(patch)
      setSnapshot(next)
    } catch (error) {
      toast.error(String(error))
    } finally {
      setSaving(false)
    }
  }

  const handleModeChange = (nextValue: string) => {
    const nextMode = nextValue as UpdateModeOption
    if (nextMode === mode) return
    void applySettingsPatch({ mode: nextMode })
  }

  const handleToggleShowReleaseNotes = (checked: boolean) => {
    void applySettingsPatch({ showReleaseNotes: checked })
  }

  const handleToggleAutoDownload = (checked: boolean) => {
    void applySettingsPatch({ autoDownload: checked })
  }

  const handleManualCheck = async () => {
    try {
      const next = await updaterCheck(true)
      setSnapshot(next)
      if (next.upToDate) {
        toast.success(t('settings.sections.updates.toastUpToDate'))
      } else if (next.phase === 'available' && !next.autoDownload) {
        onOpenUpdateDialog?.()
      }
    } catch (error) {
      await refreshState()
      toast.error(String(error))
    }
  }

  const handleRestartToUpdate = async () => {
    try {
      await updaterInstallAndRestart()
    } catch (error) {
      await refreshState()
      toast.error(String(error))
    }
  }

  const currentStatusText = statusLabel(snapshot, t)
  const downloadPercent = snapshot?.progress?.percent
  const progressValue = downloadPercent !== null && downloadPercent !== undefined
    ? Math.min(100, Math.max(4, downloadPercent))
    : 45
  const modeOptions = UPDATE_MODE_OPTIONS.map((option) => ({
    value: option,
    label: t(`settings.sections.updates.modes.${option}`)
  }))
  const pillTone = statusTone(snapshot)

  return (
    <div className="flex flex-col divide-y divide-line/60">
      <div className="flex flex-col gap-4 px-5 py-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex min-w-0 items-center gap-3.5">
            <div className="relative flex size-11 shrink-0 items-center justify-center rounded-xl border border-(--input-border-color)/80 bg-background/70 text-accent">
              <LogoMinimalIcon className="size-5" aria-hidden="true" />
              <span
                className={cn(
                  'absolute -right-0.5 -bottom-0.5 size-2.5 rounded-full ring-2 ring-card',
                  pillTone === 'danger'
                    ? 'bg-red-400'
                    : pillTone === 'success'
                      ? 'bg-success'
                      : 'bg-accent'
                )}
                aria-hidden="true"
              />
            </div>

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-semibold text-(--color-workbench-foreground)">
                  Rift
                </span>
                {snapshot?.currentVersion && (
                  <span className="rounded border border-line bg-(--input-background)/60 px-1.5 py-0.5 font-mono text-caption leading-none text-text-muted tabular-nums">
                    v
                    {snapshot.currentVersion}
                  </span>
                )}
              </div>

              <div className="mt-1.5">
                <StatusPill tone={pillTone} pulse={isChecking || isDownloading || isApplying}>
                  <span
                    aria-live="polite"
                    data-testid="updater-status-label"
                  >
                    {currentStatusText}
                  </span>
                </StatusPill>
              </div>

              <p className="mt-1.5 text-caption text-text-muted">
                {snapshot?.lastCheckedAt
                  ? t('settings.sections.updates.lastChecked', {
                      date: new Date(snapshot.lastCheckedAt).toLocaleString()
                    })
                  : t('settings.sections.updates.neverChecked')}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            {isReady
              ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="primary"
                    disabled={isApplying}
                    onClick={() => void handleRestartToUpdate()}
                  >
                    {t('settings.sections.updates.restartToUpdate')}
                  </Button>
                )
              : snapshot?.phase === 'available' && !autoDownload
                ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="primary"
                      onClick={() => onOpenUpdateDialog?.()}
                    >
                      {t('settings.sections.updates.openDialog')}
                    </Button>
                  )
                : (
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      disabled={isBusy}
                      onClick={() => void handleManualCheck()}
                    >
                      <RefreshIcon className={cn('size-3.5', isChecking && 'animate-spin')} />
                      {t('settings.sections.updates.checkUpdates')}
                    </Button>
                  )}
          </div>
        </div>

        {isDownloading && (
          <div
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={downloadPercent ?? undefined}
            aria-label={currentStatusText}
            className="h-2 w-full overflow-hidden rounded-full bg-(--input-background)"
          >
            <div
              className="h-full rounded-full bg-accent transition-[width] duration-200 ease-out"
              style={{ width: `${progressValue}%` }}
            />
          </div>
        )}
      </div>

      <SettingsRow
        title={t('settings.sections.updates.modeLabel')}
        description={t('settings.sections.updates.modeHint')}
      >
        <div className="w-full sm:w-44">
          <SelectField
            value={mode}
            options={modeOptions}
            disabled={saving}
            onValueChange={handleModeChange}
            aria-label={t('settings.sections.updates.modeLegend')}
            matchTriggerWidth
            size="sm"
          />
        </div>
      </SettingsRow>

      <SettingsRow
        title={t('settings.sections.updates.autoDownloadLabel')}
        description={t('settings.sections.updates.autoDownloadHint')}
      >
        <Switch.Root
          checked={autoDownload}
          disabled={saving}
          aria-label={t('settings.sections.updates.autoDownloadLabel')}
          onCheckedChange={handleToggleAutoDownload}
        >
          <Switch.Thumb />
        </Switch.Root>
      </SettingsRow>

      <SettingsRow
        title={t('settings.sections.updates.showReleaseNotesLabel')}
        description={t('settings.sections.updates.showReleaseNotesHint')}
      >
        <Switch.Root
          checked={showReleaseNotes}
          disabled={saving}
          aria-label={t('settings.sections.updates.showReleaseNotesLabel')}
          onCheckedChange={handleToggleShowReleaseNotes}
        >
          <Switch.Thumb />
        </Switch.Root>
      </SettingsRow>
    </div>
  )
}
