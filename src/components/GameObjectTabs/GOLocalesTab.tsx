import { useEffect, useEffectEvent, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { executeQuery } from '#/bridge/database'
import { EntityTabEmptySelection, EntityTabError } from '#/components/CreatureTabs/CreatureTabShell'
import { NumberField } from '#/components/NumberField'
import { SelectField } from '#/components/SelectField'
import { TextField } from '#/components/TextField'
import { useActiveConnection } from '#/state/connection'
import { useRegisterSubTabDirty } from '#/state/editor-dirty'
import { useRegisterEntityQuery } from '#/state/entity-query-registry'
import { COLUMN_LOCALES, isColumnLocalesEngine } from '#/utils/locale-mode'
import {
  EMPTY_GO_LOCALE_ROW,
  GO_EXISTING_LOCALES_SQL,
  goLocaleChanged,
  goLocaleFullSyncStatements,
  goLocaleReadQuery,
  mapGoLocaleRow,
  type GameObjectLocaleRow
} from '#/utils/gameobject-locale-sql'
import { LOCALES } from '#/utils/quest-locale-sql'

const LOCALE_OPTIONS = LOCALES.map((tag) => ({ value: tag, label: tag }))

export function GOLocalesTab({ gameobjectEntry }: { gameobjectEntry: number | null }) {
  const { t } = useTranslation()
  const activeConnection = useActiveConnection()
  const engine = activeConnection.engine ?? undefined
  const isColumnMode = isColumnLocalesEngine(engine)
  const localeOptions = isColumnMode
    ? COLUMN_LOCALES.map((tag) => ({ value: tag, label: tag }))
    : LOCALE_OPTIONS
  const [locale, setLocale] = useState<string>(isColumnMode ? 'frFR' : 'enUS')
  const [form, setForm] = useState<GameObjectLocaleRow>({ ...EMPTY_GO_LOCALE_ROW })
  const [snapshot, setSnapshot] = useState<GameObjectLocaleRow>({ ...EMPTY_GO_LOCALE_ROW })
  const [existingLocales, setExistingLocales] = useState<Array<string>>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const dirty = (goLocaleChanged(snapshot, form))
  useRegisterSubTabDirty('gameobject', 'locales', dirty)

  const load = async () => {
    if (gameobjectEntry === null) {
      setForm({ ...EMPTY_GO_LOCALE_ROW })
      setSnapshot({ ...EMPTY_GO_LOCALE_ROW })
      setExistingLocales([])
      setError(null)
      return
    }
    setLoading(true)
    setError(null)
    try {
      const readQuery = goLocaleReadQuery(gameobjectEntry, locale, engine)
      const [rowRes, listRes] = await Promise.all([
        executeQuery({ query: readQuery.sql, values: readQuery.values, limit: 1 }),
        isColumnMode
          ? Promise.resolve({ rows: [] as Array<Array<unknown>> })
          : executeQuery({ query: GO_EXISTING_LOCALES_SQL, values: [gameobjectEntry], limit: 50 })
      ])
      setExistingLocales(listRes.rows.map((row) => String(row[0] ?? '')).filter(Boolean))
      const mapped = rowRes.rows[0]
        ? mapGoLocaleRow(gameobjectEntry, rowRes.rows[0])
        : { ...EMPTY_GO_LOCALE_ROW, entry: String(gameobjectEntry), locale }
      setForm(mapped)
      setSnapshot(mapped)
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setLoading(false)
    }
  }

  const loadOnChange = useEffectEvent(load)

  useEffect(() => {
    void loadOnChange()
  }, [gameobjectEntry, locale])

  const statements = (gameobjectEntry === null ? [] : goLocaleFullSyncStatements(gameobjectEntry, form, engine))
  const tableLabel = isColumnMode ? 'locales_gameobject' : 'gameobject_template_locale'

  useRegisterEntityQuery(
    'gameobject',
    'locales',
    dirty && gameobjectEntry !== null
      ? { table: tableLabel, entry: gameobjectEntry, statements, onCommitted: () => load() }
      : null
  )

  if (gameobjectEntry === null) {
    return (
      <EntityTabEmptySelection
        title={t('entityTabs.gameobject.locales.emptyTitle')}
        description={t('entityTabs.gameobject.locales.emptyDesc')}
      />
    )
  }

  return (
    <div className="flex flex-col">
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-(--input-border-color) bg-card px-4 py-3">
        <div>
          <h3 className="text-body font-semibold tracking-wider text-text-muted uppercase">gameobject_template_locale</h3>
          <p className="mt-0.5 text-label text-text-secondary">{t('entityTabs.gameobject.locales.description')}</p>
          {existingLocales.length > 0 && (
            <p className="mt-1 text-[11.5px] text-text-muted">
              {t('entityTabs.common.existingLocales', { locales: existingLocales.join(', ') })}
            </p>
          )}
        </div>
        <div className="w-32">
          <label htmlFor="go-locale-select" className="mb-1 block text-label font-medium text-text-muted">{t('entityTabs.common.localeLabel')}</label>
          <SelectField
            id="go-locale-select"
            value={locale}
            onValueChange={(value: string) => setLocale(value)}
            options={localeOptions}
            className="h-10"
            matchTriggerWidth
            aria-label={t('entityTabs.common.localeLabel')}
          />
        </div>
      </div>

      <div className="p-4">
        {loading && <p className="py-6 text-center text-body text-text-muted">{t('entityTabs.common.loading')}</p>}
        {!loading && error && <EntityTabError title={t('entityTabs.common.errorLoadingLocales')} error={error} onRetry={() => void load()} />}
        {!loading && !error && (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="go-locale-name" className="text-label font-medium text-text-muted">{t('templateFields.name')}</label>
              <TextField
                id="go-locale-name"
                value={form.name}
                onChange={(event) => setForm((prev) => ({ ...prev, name: event.target.value }))}
                aria-label={t('templateFields.name')}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <label htmlFor="go-locale-caption" className="text-label font-medium text-text-muted">{t('templateFields.castbarcaption')}</label>
              <TextField
                id="go-locale-caption"
                value={form.castBarCaption}
                onChange={(event) => setForm((prev) => ({ ...prev, castBarCaption: event.target.value }))}
                aria-label={t('templateFields.castbarcaption')}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <label htmlFor="go-locale-verifiedbuild" className="text-label font-medium text-text-muted">{t('templateFields.verifiedBuild')}</label>
              <NumberField
                id="go-locale-verifiedbuild"
                value={form.verifiedbuild}
                onChange={(event) => setForm((prev) => ({ ...prev, verifiedbuild: event.target.value }))}
                className="h-10 w-40"
                aria-label={t('templateFields.verifiedBuild')}
              />
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
