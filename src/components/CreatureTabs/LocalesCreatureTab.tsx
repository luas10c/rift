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
  CREATURE_EXISTING_LOCALES_SQL,
  EMPTY_CREATURE_LOCALE_ROW,
  creatureLocaleChanged,
  creatureLocaleFullSyncStatements,
  creatureLocaleReadQuery,
  mapCreatureLocaleRow,
  type CreatureLocaleRow
} from '#/utils/creature-locale-sql'
import { LOCALES } from '#/utils/quest-locale-sql'

const LOCALE_OPTIONS = LOCALES.map((tag) => ({ value: tag, label: tag }))

export function LocalesCreatureTab({ creatureEntry }: { creatureEntry: number | null }) {
  const { t } = useTranslation()
  const activeConnection = useActiveConnection()
  const engine = activeConnection.engine ?? undefined
  const isColumnMode = isColumnLocalesEngine(engine)
  const localeOptions = isColumnMode
    ? COLUMN_LOCALES.map((tag) => ({ value: tag, label: tag }))
    : LOCALE_OPTIONS
  const [locale, setLocale] = useState<string>(isColumnMode ? 'frFR' : 'enUS')
  const [form, setForm] = useState<CreatureLocaleRow>({ ...EMPTY_CREATURE_LOCALE_ROW })
  const [snapshot, setSnapshot] = useState<CreatureLocaleRow>({ ...EMPTY_CREATURE_LOCALE_ROW })
  const [existingLocales, setExistingLocales] = useState<Array<string>>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const dirty = (creatureLocaleChanged(snapshot, form))
  useRegisterSubTabDirty('creature', 'locales_creature', dirty)

  const load = async () => {
    if (creatureEntry === null) {
      setForm({ ...EMPTY_CREATURE_LOCALE_ROW })
      setSnapshot({ ...EMPTY_CREATURE_LOCALE_ROW })
      setExistingLocales([])
      setError(null)
      return
    }
    setLoading(true)
    setError(null)
    try {
      const readQuery = creatureLocaleReadQuery(creatureEntry, locale, engine)
      const [rowRes, listRes] = await Promise.all([
        executeQuery({ query: readQuery.sql, values: readQuery.values, limit: 1 }),
        isColumnMode
          ? Promise.resolve({ rows: [] as Array<Array<unknown>> })
          : executeQuery({ query: CREATURE_EXISTING_LOCALES_SQL, values: [creatureEntry], limit: 50 })
      ])
      setExistingLocales(listRes.rows.map((row) => String(row[0] ?? '')).filter(Boolean))
      const mapped = rowRes.rows[0]
        ? mapCreatureLocaleRow(creatureEntry, rowRes.rows[0])
        : { ...EMPTY_CREATURE_LOCALE_ROW, entry: String(creatureEntry), locale }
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
  }, [creatureEntry, locale])

  const statements = (creatureEntry === null ? [] : creatureLocaleFullSyncStatements(creatureEntry, form, engine))
  const tableLabel = isColumnMode ? 'locales_creature' : 'creature_template_locale'

  useRegisterEntityQuery(
    'creature',
    'locales_creature',
    dirty && creatureEntry !== null
      ? { table: tableLabel, entry: creatureEntry, statements, onCommitted: () => load() }
      : null
  )

  if (creatureEntry === null) {
    return (
      <EntityTabEmptySelection
        title={t('entityTabs.creature.locales.emptyTitle')}
        description={t('entityTabs.creature.locales.emptyDesc')}
      />
    )
  }

  return (
    <div className="flex flex-col">
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-(--input-border-color) bg-card px-4 py-3">
        <div>
          <h3 className="text-body font-semibold tracking-wider text-text-muted uppercase">creature_template_locale</h3>
          <p className="mt-0.5 text-label text-text-secondary">{t('entityTabs.creature.locales.description')}</p>
          {existingLocales.length > 0 && (
            <p className="mt-1 text-[11.5px] text-text-muted">
              {t('entityTabs.common.existingLocales', { locales: existingLocales.join(', ') })}
            </p>
          )}
        </div>
        <div className="w-32">
          <label htmlFor="creature-locale-select" className="mb-1 block text-label font-medium text-text-muted">{t('entityTabs.common.localeLabel')}</label>
          <SelectField
            id="creature-locale-select"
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
              <label htmlFor="creature-locale-name" className="text-label font-medium text-text-muted">{t('templateFields.name')}</label>
              <TextField
                id="creature-locale-name"
                value={form.name}
                onChange={(event) => setForm((prev) => ({ ...prev, name: event.target.value }))}
                aria-label={t('templateFields.name')}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <label htmlFor="creature-locale-title" className="text-label font-medium text-text-muted">{t('templateSearch.fields.subname')}</label>
              <TextField
                id="creature-locale-title"
                value={form.title}
                onChange={(event) => setForm((prev) => ({ ...prev, title: event.target.value }))}
                aria-label={t('templateSearch.fields.subname')}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <label htmlFor="creature-locale-verifiedbuild" className="text-label font-medium text-text-muted">{t('templateFields.verifiedBuild')}</label>
              <NumberField
                id="creature-locale-verifiedbuild"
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
