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
  EMPTY_ITEM_LOCALE_ROW,
  ITEM_EXISTING_LOCALES_SQL,
  itemLocaleChanged,
  itemLocaleFullSyncStatements,
  itemLocaleReadQuery,
  mapItemLocaleRow,
  type ItemLocaleRow
} from '#/utils/item-locale-sql'
import { LOCALES } from '#/utils/quest-locale-sql'

const LOCALE_OPTIONS = LOCALES.map((tag) => ({ value: tag, label: tag }))

export function LocalesItemTab({ itemEntry }: { itemEntry: number | null }) {
  const { t } = useTranslation()
  const activeConnection = useActiveConnection()
  const engine = activeConnection.engine ?? undefined
  const isColumnMode = isColumnLocalesEngine(engine)
  const localeOptions = isColumnMode
    ? COLUMN_LOCALES.map((tag) => ({ value: tag, label: tag }))
    : LOCALE_OPTIONS
  const [locale, setLocale] = useState<string>(isColumnMode ? 'frFR' : 'enUS')
  const [form, setForm] = useState<ItemLocaleRow>({ ...EMPTY_ITEM_LOCALE_ROW })
  const [snapshot, setSnapshot] = useState<ItemLocaleRow>({ ...EMPTY_ITEM_LOCALE_ROW })
  const [existingLocales, setExistingLocales] = useState<Array<string>>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const dirty = (itemLocaleChanged(snapshot, form))
  useRegisterSubTabDirty('item', 'locales_item', dirty)

  const load = async () => {
    if (itemEntry === null) {
      setForm({ ...EMPTY_ITEM_LOCALE_ROW })
      setSnapshot({ ...EMPTY_ITEM_LOCALE_ROW })
      setExistingLocales([])
      setError(null)
      return
    }
    setLoading(true)
    setError(null)
    try {
      const readQuery = itemLocaleReadQuery(itemEntry, locale, engine)
      const [rowRes, listRes] = await Promise.all([
        executeQuery({ query: readQuery.sql, values: readQuery.values, limit: 1 }),
        isColumnMode
          ? Promise.resolve({ rows: [] as Array<Array<unknown>> })
          : executeQuery({ query: ITEM_EXISTING_LOCALES_SQL, values: [itemEntry], limit: 50 })
      ])
      setExistingLocales(listRes.rows.map((row) => String(row[0] ?? '')).filter(Boolean))
      const mapped = rowRes.rows[0]
        ? mapItemLocaleRow(itemEntry, rowRes.rows[0])
        : { ...EMPTY_ITEM_LOCALE_ROW, id: String(itemEntry), locale }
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
  }, [itemEntry, locale])

  const statements = (itemEntry === null ? [] : itemLocaleFullSyncStatements(itemEntry, form, engine))
  const tableLabel = isColumnMode ? 'locales_item' : 'item_template_locale'

  useRegisterEntityQuery(
    'item',
    'locales_item',
    dirty && itemEntry !== null
      ? { table: tableLabel, entry: itemEntry, statements, onCommitted: () => load() }
      : null
  )

  if (itemEntry === null) {
    return (
      <EntityTabEmptySelection
        title={t('entityTabs.item.locales.emptyTitle')}
        description={t('entityTabs.item.locales.emptyDesc')}
      />
    )
  }

  return (
    <div className="flex flex-col">
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-(--input-border-color) bg-card px-4 py-3">
        <div>
          <h3 className="text-body font-semibold tracking-wider text-text-muted uppercase">item_template_locale</h3>
          <p className="mt-0.5 text-label text-text-secondary">{t('entityTabs.item.locales.description')}</p>
          {existingLocales.length > 0 && (
            <p className="mt-1 text-[11.5px] text-text-muted">
              {t('entityTabs.common.existingLocales', { locales: existingLocales.join(', ') })}
            </p>
          )}
        </div>
        <div className="w-32">
          <label htmlFor="item-locale-select" className="mb-1 block text-label font-medium text-text-muted">{t('entityTabs.common.localeLabel')}</label>
          <SelectField
            id="item-locale-select"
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
              <label htmlFor="item-locale-name" className="text-label font-medium text-text-muted">{t('templateFields.name')}</label>
              <TextField
                id="item-locale-name"
                value={form.name}
                onChange={(event) => setForm((prev) => ({ ...prev, name: event.target.value }))}
                aria-label={t('templateFields.name')}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <label htmlFor="item-locale-verifiedbuild" className="text-label font-medium text-text-muted">{t('templateFields.verifiedBuild')}</label>
              <NumberField
                id="item-locale-verifiedbuild"
                value={form.verifiedbuild}
                onChange={(event) => setForm((prev) => ({ ...prev, verifiedbuild: event.target.value }))}
                className="h-10 w-40"
                aria-label={t('templateFields.verifiedBuild')}
              />
            </div>
            <div className="flex flex-col gap-1.5 md:col-span-2">
              <label htmlFor="item-locale-description" className="text-label font-medium text-text-muted">{t('templateSearch.fields.description')}</label>
              <textarea
                id="item-locale-description"
                rows={4}
                value={form.description}
                onChange={(event) => setForm((prev) => ({ ...prev, description: event.target.value }))}
                aria-label={t('templateSearch.fields.description')}
                className="min-h-22 w-full resize-y rounded-[7px] border border-(--input-border-color) bg-(--input-background) px-3 py-2 text-body text-(--input-foreground) outline-none focus:border-(--input-focus-border-color)"
              />
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
