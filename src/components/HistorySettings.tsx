import { useEffect, useEffectEvent, useId, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { loadAppConfig } from '#/bridge/config'
import {
  historyClear,
  historyExport,
  historyGetSettings,
  historySetSettings,
  historyStats,
  listenHistoryChanged,
  type HistorySettings,
  type HistoryStats
} from '#/bridge/history'
import { AlertDialog } from '#/components/AlertDialog'
import { Button } from '#/components/Button'
import * as Checkbox from '#/components/Checkbox'
import { CopyButton } from '#/components/CopyButton'
import { Label } from '#/components/Label'
import { NumberField } from '#/components/NumberField'
import { SettingsNotice, SettingsRow } from '#/components/SettingsPrimitives'
import * as Switch from '#/components/Switch'
import { toast } from '#/components/Toaster'
import { cn } from '#/utils/cn'

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB']
  let val = bytes
  let idx = 0
  while (val >= 1024 && idx < units.length - 1) {
    val /= 1024
    idx += 1
  }
  return `${val >= 10 || idx === 0 ? Math.round(val) : val.toFixed(1)} ${units[idx]}`
}

export function HistorySettings() {
  const { t, i18n } = useTranslation()
  const maxRecordsId = useId()
  const maxAgeDaysId = useId()
  const maxSqlBytesId = useId()

  const [settings, setSettings] = useState<HistorySettings>({
    enabled: true,
    maxRecords: 10_000,
    maxAgeDays: 90,
    maskSensitive: true,
    maxSqlBytes: 102_400,
    recordReadQueries: false
  })
  const [maxRecordsInput, setMaxRecordsInput] = useState('10000')
  const [maxAgeDaysInput, setMaxAgeDaysInput] = useState('90')
  const [maxSqlKbInput, setMaxSqlKbInput] = useState('100')
  const [stats, setStats] = useState<HistoryStats | null>(null)
  const [saving, setSaving] = useState(false)
  const [validationError, setValidationError] = useState<string | null>(null)
  const [clearOpen, setClearOpen] = useState(false)
  const [keepFavoritesOnClear, setKeepFavoritesOnClear] = useState(true)

  const refresh = async () => {
    try {
      const [nextSettings, nextStats] = await Promise.all([
        historyGetSettings(),
        historyStats()
      ])
      if (nextSettings && typeof nextSettings.enabled === 'boolean') {
        setSettings(nextSettings)
        setMaxRecordsInput(String(nextSettings.maxRecords))
        setMaxAgeDaysInput(String(nextSettings.maxAgeDays))
        setMaxSqlKbInput(String(Math.round(nextSettings.maxSqlBytes / 1024)))
      }
      setStats(nextStats ?? null)
    } catch {
      return
    }
  }

  const refreshFromEffect = useEffectEvent(refresh)

  useEffect(() => {
    void refreshFromEffect()
  }, [])

  useEffect(() => {
    let active = true
    let unlisten: (() => void) | undefined
    void listenHistoryChanged(() => {
      if (active) {
        void historyStats().then((st) => {
          if (active) setStats(st)
        }).catch(() => {})
      }
    }).then((fn) => {
      if (active) unlisten = fn
      else fn()
    })
    return () => {
      active = false
      unlisten?.()
    }
  }, [])

  const applyAndSave = async (next: HistorySettings) => {
    setSaving(true)
    setValidationError(null)
    try {
      const saved = await historySetSettings(next)
      const effective
        = saved && typeof saved.enabled === 'boolean' ? saved : next
      setSettings(effective)
      setMaxRecordsInput(String(effective.maxRecords))
      setMaxAgeDaysInput(String(effective.maxAgeDays))
      setMaxSqlKbInput(String(Math.round(effective.maxSqlBytes / 1024)))
      await loadAppConfig()
    } catch (error) {
      toast.error(String(error))
    } finally {
      setSaving(false)
    }
  }

  const retentionDirty
    = maxRecordsInput !== String(settings.maxRecords)
      || maxAgeDaysInput !== String(settings.maxAgeDays)
      || maxSqlKbInput !== String(Math.round(settings.maxSqlBytes / 1024))

  const handleSaveNumeric = async (event?: React.FormEvent) => {
    event?.preventDefault()
    const records = Number(maxRecordsInput)
    const days = Number(maxAgeDaysInput)
    const kb = Number(maxSqlKbInput)

    if (!Number.isInteger(records) || records < 100 || records > 1_000_000) {
      setValidationError(t('settings.sections.history.invalidMaxRecords'))
      return
    }
    if (!Number.isInteger(days) || days < 1 || days > 3650) {
      setValidationError(t('settings.sections.history.invalidMaxAgeDays'))
      return
    }
    if (!Number.isInteger(kb) || kb < 1 || kb > 1024) {
      setValidationError(t('settings.sections.history.invalidMaxSqlKb'))
      return
    }

    await applyAndSave({
      ...settings,
      maxRecords: records,
      maxAgeDays: days,
      maxSqlBytes: kb * 1024
    })
    toast.success(t('settings.sections.history.saved'))
  }

  const handleExport = async (format: 'json' | 'csv') => {
    try {
      const count = await historyExport(format)
      if (count === null) return
      toast.success(t('settings.sections.history.exportSuccess', { count }))
    } catch (error) {
      toast.error(String(error))
    }
  }

  const handleConfirmClear = async () => {
    setClearOpen(false)
    try {
      await historyClear(keepFavoritesOnClear)
      await refresh()
      toast.success(t('settings.sections.history.clearedSuccess'))
    } catch (error) {
      toast.error(String(error))
    }
  }

  const handleRetentionChange = (setter: (value: string) => void) => (event: React.ChangeEvent<HTMLInputElement>) => {
    setter(event.target.value)
    setValidationError(null)
  }

  return (
    <div className="flex flex-col divide-y divide-line/60">
      <div className={settings.enabled ? 'bg-accent/4' : undefined}>
        <SettingsRow
          title={t('settings.sections.history.enabledLabel')}
          description={t('settings.sections.history.enabledHint')}
        >
          <Switch.Root
            checked={settings.enabled}
            disabled={saving}
            aria-label={t('settings.sections.history.enabledLabel')}
            onCheckedChange={(checked) => {
              void applyAndSave({ ...settings, enabled: checked })
            }}
          >
            <Switch.Thumb />
          </Switch.Root>
        </SettingsRow>
      </div>

      <SettingsRow
        title={t('settings.sections.history.recordReadQueriesLabel')}
        description={t('settings.sections.history.recordReadQueriesHint')}
        disabled={!settings.enabled}
      >
        <Switch.Root
          checked={settings.recordReadQueries}
          disabled={saving || !settings.enabled}
          aria-label={t('settings.sections.history.recordReadQueriesLabel')}
          onCheckedChange={(checked) => {
            void applyAndSave({ ...settings, recordReadQueries: checked })
          }}
        >
          <Switch.Thumb />
        </Switch.Root>
      </SettingsRow>

      <SettingsRow
        title={t('settings.sections.history.maskSensitiveLabel')}
        description={t('settings.sections.history.maskSensitiveHint')}
      >
        <Switch.Root
          checked={settings.maskSensitive}
          disabled={saving}
          aria-label={t('settings.sections.history.maskSensitiveLabel')}
          onCheckedChange={(checked) => {
            void applyAndSave({ ...settings, maskSensitive: checked })
          }}
        >
          <Switch.Thumb />
        </Switch.Root>
      </SettingsRow>

      <form
        onSubmit={(event) => void handleSaveNumeric(event)}
        className="flex flex-col gap-3 px-5 py-4"
      >
        <fieldset
          disabled={!settings.enabled}
          className={cn(
            'flex min-w-0 flex-col gap-3 border-0 p-0',
            !settings.enabled && 'opacity-50'
          )}
        >
          <legend className="sr-only">
            {t('settings.sections.history.retentionTitle')}
          </legend>
          <p
            aria-hidden="true"
            className="text-micro font-semibold tracking-[0.08em] text-fg-disabled uppercase"
          >
            {t('settings.sections.history.retentionTitle')}
          </p>

          <div className="grid gap-3 sm:grid-cols-3">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor={maxRecordsId}>{t('settings.sections.history.maxRecordsLabel')}</Label>
              <NumberField
                id={maxRecordsId}
                min={100}
                max={1000000}
                step={1}
                value={maxRecordsInput}
                onChange={handleRetentionChange(setMaxRecordsInput)}
              />
              <p className="text-caption text-text-muted">
                {t('settings.sections.history.maxRecordsHint')}
              </p>
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor={maxAgeDaysId}>{t('settings.sections.history.maxAgeDaysLabel')}</Label>
              <NumberField
                id={maxAgeDaysId}
                min={1}
                max={3650}
                step={1}
                value={maxAgeDaysInput}
                onChange={handleRetentionChange(setMaxAgeDaysInput)}
              />
              <p className="text-caption text-text-muted">
                {t('settings.sections.history.maxAgeDaysHint')}
              </p>
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor={maxSqlBytesId}>{t('settings.sections.history.maxSqlKbLabel')}</Label>
              <NumberField
                id={maxSqlBytesId}
                min={1}
                max={1024}
                step={1}
                value={maxSqlKbInput}
                onChange={handleRetentionChange(setMaxSqlKbInput)}
              />
              <p className="text-caption text-text-muted">
                {t('settings.sections.history.maxSqlKbHint')}
              </p>
            </div>
          </div>
        </fieldset>

        {validationError && (
          <SettingsNotice tone="danger" role="alert">
            {validationError}
          </SettingsNotice>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div aria-live="polite" className="flex min-w-0 flex-1 items-center gap-1.5">
            {retentionDirty && !validationError && settings.enabled && (
              <>
                <span aria-hidden="true" className="size-1.5 shrink-0 rounded-full bg-amber-400" />
                <span className="text-xs text-text-muted">
                  {t('settings.sections.history.unsavedChanges')}
                </span>
              </>
            )}
          </div>
          <Button
            type="submit"
            size="sm"
            variant="secondary"
            disabled={saving || !settings.enabled || !retentionDirty}
          >
            {t('settings.sections.history.saveRetention')}
          </Button>
        </div>
      </form>

      {stats?.corruptionWarning && (
        <div className="px-5 py-3.5">
          <SettingsNotice tone="warning" role="alert">
            {stats.corruptionWarning}
          </SettingsNotice>
        </div>
      )}

      <div className="flex flex-col gap-3 px-5 py-4">
        <p className="text-micro font-semibold tracking-[0.08em] text-fg-disabled uppercase">
          {t('settings.sections.history.dataTitle')}
        </p>

        {stats && (
          <div className="flex flex-col gap-3">
            <div className="grid grid-cols-3 gap-2">
              <div className="min-w-0 rounded-lg border border-line/60 bg-(--input-background)/35 px-3 py-2.5">
                <p className="truncate text-sm font-semibold text-(--color-workbench-foreground) tabular-nums">
                  {stats.totalCount.toLocaleString(i18n.language)}
                </p>
                <p className="mt-0.5 truncate text-caption text-text-muted">
                  {t('settings.sections.history.statsTotalLabel')}
                </p>
              </div>
              <div className="min-w-0 rounded-lg border border-line/60 bg-(--input-background)/35 px-3 py-2.5">
                <p className="truncate text-sm font-semibold text-(--color-workbench-foreground) tabular-nums">
                  {stats.favoriteCount.toLocaleString(i18n.language)}
                </p>
                <p className="mt-0.5 truncate text-caption text-text-muted">
                  {t('settings.sections.history.statsFavoritesLabel')}
                </p>
              </div>
              <div className="min-w-0 rounded-lg border border-line/60 bg-(--input-background)/35 px-3 py-2.5">
                <p className="truncate text-sm font-semibold text-(--color-workbench-foreground) tabular-nums">
                  {formatBytes(stats.fileSizeBytes)}
                </p>
                <p className="mt-0.5 truncate text-caption text-text-muted">
                  {t('settings.sections.history.statsSizeLabel')}
                </p>
              </div>
            </div>

            <div className="flex min-w-0 items-center gap-1">
              <span
                className="min-w-0 flex-1 truncate font-mono text-xs text-(--color-workbench-foreground)"
                title={stats.dbPath}
              >
                {stats.dbPath}
              </span>
              <CopyButton
                value={stats.dbPath}
                label={t('settings.sections.history.copyPathLabel')}
                copiedAriaLabel={t('settings.sections.history.copyPathSuccess')}
                onCopyError={(error) => toast.error(String(error))}
              />
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line/60 pt-3">
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="secondary"
              onClick={() => void handleExport('json')}
            >
              {t('settings.sections.history.exportJson')}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="secondary"
              onClick={() => void handleExport('csv')}
            >
              {t('settings.sections.history.exportCsv')}
            </Button>
          </div>
          <Button
            type="button"
            size="sm"
            variant="secondary"
            className="border-red-500/40 text-red-400 hover:bg-red-500/10 hover:text-red-300"
            onClick={() => setClearOpen(true)}
          >
            {t('settings.sections.history.clearButton')}
          </Button>
        </div>
      </div>

      <AlertDialog.Root open={clearOpen} onOpenChange={setClearOpen} status="danger">
        <AlertDialog.Content>
          <AlertDialog.Header>
            <AlertDialog.Icon />
            <div>
              <AlertDialog.Title>
                {t('settings.sections.history.confirmClearTitle')}
              </AlertDialog.Title>
              <AlertDialog.Description>
                {t('settings.sections.history.confirmClearDescription')}
              </AlertDialog.Description>
            </div>
          </AlertDialog.Header>

          <div className="px-1 py-2">
            <Checkbox.Root
              checked={keepFavoritesOnClear}
              aria-label={t('settings.sections.history.keepFavoritesLabel')}
              onCheckedChange={(c) => setKeepFavoritesOnClear(c === true)}
            >
              <Checkbox.Label>{t('settings.sections.history.keepFavoritesLabel')}</Checkbox.Label>
            </Checkbox.Root>
          </div>

          <AlertDialog.Footer>
            <AlertDialog.Cancel onClick={() => setClearOpen(false)}>
              {t('common.cancel')}
            </AlertDialog.Cancel>
            <AlertDialog.Action variant="danger" onClick={() => void handleConfirmClear()}>
              {t('settings.sections.history.confirmClearAction')}
            </AlertDialog.Action>
          </AlertDialog.Footer>
        </AlertDialog.Content>
      </AlertDialog.Root>
    </div>
  )
}
