import { useTranslation } from 'react-i18next'

import type { UpdaterSnapshot } from '#/bridge/updater'
import { Button } from '#/components/Button'
import { Dialog } from '#/components/Dialog'
import { Markdown } from '#/components/Markdown'
import { Scrollable } from '#/components/Scrollable'

export type UpdateAvailableDialogProps = {
  open: boolean
  snapshot: UpdaterSnapshot | null
  onOpenChange: (open: boolean) => void
  onDownloadNow: () => void | Promise<void>
  onRemindLater: () => void | Promise<void>
  onRestartNow: () => void | Promise<void>
  onRestartLater: () => void
  onRetry?: () => void | Promise<void>
}

function formatMb(bytes?: number | null): string {
  if (!bytes || bytes <= 0) return '0 B'
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

export function UpdateAvailableDialog({
  open,
  snapshot,
  onOpenChange,
  onDownloadNow,
  onRemindLater,
  onRestartNow,
  onRestartLater,
  onRetry
}: UpdateAvailableDialogProps) {
  const { t } = useTranslation()

  if (!snapshot) return null

  const targetVersion = snapshot.available?.version ?? snapshot.downloadedVersion ?? ''
  const isDownloading = snapshot.phase === 'downloading'
  const isReady = snapshot.phase === 'ready'
  const isApplying = snapshot.phase === 'applying'
  const isError = snapshot.phase === 'error'
  const percent = snapshot.progress?.percent ?? null

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) {
      if (snapshot.phase === 'available') {
        void onRemindLater()
      } else if (isReady) {
        onRestartLater()
      }
      onOpenChange(false)
      return
    }
    onOpenChange(true)
  }

  return (
    <Dialog.Root open={open} onOpenChange={handleOpenChange}>
      <Dialog.Overlay />
      <Dialog.Content
        data-testid="update-available-dialog"
        className="max-w-lg p-6"
      >
        <Dialog.Title>{t('updaterDialog.title')}</Dialog.Title>
        <Dialog.Description className="mt-1">
          {t('updaterDialog.versionComparison', {
            newVersion: targetVersion,
            currentVersion: snapshot.currentVersion
          })}
        </Dialog.Description>

        {!isReady && snapshot.showReleaseNotes !== false && (
          <div className="mt-4">
            <p className="mb-1.5 text-xs font-semibold tracking-wider text-text-muted uppercase">
              {t('updaterDialog.releaseNotes')}
            </p>
            <Scrollable className="max-h-56 rounded-lg border border-(--input-border-color) bg-(--input-background)/60 p-3">
              <Markdown
                content={
                  snapshot.available?.notes?.trim()
                  || t('updaterDialog.noReleaseNotes')
                }
              />
            </Scrollable>
          </div>
        )}

        {isDownloading && (
          <div className="mt-4 flex flex-col gap-2" aria-live="polite">
            <div className="flex items-center justify-between text-xs text-text-muted">
              <span>
                {percent !== null
                  ? t('settings.sections.updates.stateDownloading', { percent })
                  : t('settings.sections.updates.stateDownloadingIndeterminate')}
              </span>
              {snapshot.progress && (
                <span className="tabular-nums">
                  {formatMb(snapshot.progress.downloadedBytes)}
                  {snapshot.progress.totalBytes
                    ? ` / ${formatMb(snapshot.progress.totalBytes)}`
                    : ''}
                </span>
              )}
            </div>
            <div
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={percent ?? 0}
              aria-label={t('settings.sections.updates.stateDownloading', {
                percent: percent ?? 0
              })}
              className="h-2 w-full overflow-hidden rounded-full bg-(--input-border-color)"
            >
              <div
                className="h-full bg-accent transition-[width] duration-150"
                style={{ width: `${percent ?? 35}%` }}
              />
            </div>
          </div>
        )}

        {isReady && (
          <div
            aria-live="polite"
            className="mt-4 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3.5 py-2.5 text-sm text-emerald-300"
          >
            {t('updaterDialog.readyMessage', { version: targetVersion })}
          </div>
        )}

        {isError && snapshot.error && (
          <div
            role="alert"
            aria-live="polite"
            className="mt-4 rounded-lg border border-red-500/40 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-300"
          >
            {snapshot.error}
          </div>
        )}

        <div className="mt-6 flex flex-wrap items-center justify-end gap-2">
          {snapshot.phase === 'available' && (
            <>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => {
                  void onRemindLater()
                }}
              >
                {t('updaterDialog.remindLater')}
              </Button>
              <Button
                type="button"
                variant="primary"
                size="sm"
                onClick={() => {
                  void onDownloadNow()
                }}
              >
                {t('updaterDialog.downloadNow')}
              </Button>
            </>
          )}

          {isDownloading && (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => onOpenChange(false)}
            >
              {t('updaterDialog.closeKeepDownloading')}
            </Button>
          )}

          {isReady && (
            <>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={onRestartLater}
              >
                {t('updaterDialog.restartLater')}
              </Button>
              <Button
                type="button"
                variant="primary"
                size="sm"
                disabled={isApplying}
                onClick={() => {
                  void onRestartNow()
                }}
              >
                {t('updaterDialog.restartNow')}
              </Button>
            </>
          )}

          {isError && (
            <>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => onOpenChange(false)}
              >
                {t('updaterDialog.close')}
              </Button>
              {onRetry && (
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  onClick={() => {
                    void onRetry()
                  }}
                >
                  {t('updaterDialog.retry')}
                </Button>
              )}
            </>
          )}
        </div>
      </Dialog.Content>
    </Dialog.Root>
  )
}
