import { useEffect, useEffectEvent, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { SelectField } from '#/components/SelectField'
import { TextField } from '#/components/TextField'
import { NumberField } from '#/components/NumberField'
import { executeQuery } from '#/bridge/database'
import { EntityTabEmptySelection, EntityTabError } from '#/components/CreatureTabs/CreatureTabShell'
import { useActiveConnection } from '#/state/connection'
import { useRegisterSubTabDirty } from '#/state/editor-dirty'
import { useRegisterEntityQuery } from '#/state/entity-query-registry'
import { COLUMN_LOCALES, isColumnLocalesEngine } from '#/utils/locale-mode'
import {
  EMPTY_QUEST_LOCALE_ROW,
  EXISTING_LOCALES_SQL,
  LOCALES,
  localeChanged,
  localeFullSyncStatements,
  mapQuestLocaleRow,
  questLocaleReadQuery,
  type QuestLocaleRow
} from '#/utils/quest-locale-sql'

const LOCALE_OPTIONS = LOCALES.map((tag) => ({ value: tag, label: tag }))

function fieldClass() {
  return 'h-11 w-full rounded-[7px] border border-(--input-border-color) bg-(--input-background) px-3 text-[15px] text-(--input-foreground) outline-none placeholder:text-(--input-placeholder) focus:border-(--input-focus-border-color)'
}

function AreaField({
  id,
  label,
  value,
  onChange,
  rows = 4
}: {
  id: string
  label: string
  value: string
  onChange: (value: string) => void
  rows?: number
}) {
  return (
    <div className="col-span-1 flex flex-col gap-1.5 md:col-span-2">
      <label htmlFor={id} className="text-label font-medium text-text-muted">{label}</label>
      <textarea
        id={id}
        value={value}
        rows={rows}
        onChange={(event) => onChange(event.target.value)}
        aria-label={label}
        className="min-h-22 w-full resize-y rounded-[7px] border border-(--input-border-color) bg-(--input-background) px-3 py-2 text-body leading-relaxed text-(--input-foreground) outline-none placeholder:text-(--input-placeholder) focus:border-(--input-focus-border-color)"
      />
    </div>
  )
}

export function LocalesQuestTab({ questId }: { questId: number | null }) {
  const { t } = useTranslation()
  const activeConnection = useActiveConnection()
  const engine = activeConnection.engine ?? undefined
  const isColumnMode = isColumnLocalesEngine(engine)
  const localeOptions = isColumnMode
    ? COLUMN_LOCALES.map((tag) => ({ value: tag, label: tag }))
    : LOCALE_OPTIONS
  const [locale, setLocale] = useState<string>(isColumnMode ? 'frFR' : 'enUS')
  const [form, setForm] = useState<QuestLocaleRow>({ ...EMPTY_QUEST_LOCALE_ROW })
  const [snapshot, setSnapshot] = useState<QuestLocaleRow>({ ...EMPTY_QUEST_LOCALE_ROW })
  const [existingLocales, setExistingLocales] = useState<Array<string>>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const dirty = (localeChanged(snapshot, form))
  useRegisterSubTabDirty('quest', 'locales_quest', dirty)

  const updateField = <K extends keyof QuestLocaleRow>(key: K, value: QuestLocaleRow[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }))
  }

  const load = async () => {
    if (questId === null) {
      setForm({ ...EMPTY_QUEST_LOCALE_ROW, locale })
      setSnapshot({ ...EMPTY_QUEST_LOCALE_ROW, locale })
      setExistingLocales([])
      return
    }
    setLoading(true)
    setError(null)
    try {
      const readQuery = questLocaleReadQuery(questId, locale, engine)
      const [existing, row] = await Promise.all([
        isColumnMode
          ? Promise.resolve({ rows: [] as Array<Array<unknown>> })
          : executeQuery({ query: EXISTING_LOCALES_SQL, values: [questId], limit: 100 }),
        executeQuery({ query: readQuery.sql, values: readQuery.values, limit: 1 })
      ])
      setExistingLocales(existing.rows.map((r) => String(r[0] ?? '')))
      const mapped = row.rows.length === 1
        ? mapQuestLocaleRow(questId, row.rows[0])
        : { ...EMPTY_QUEST_LOCALE_ROW, id: String(questId), locale }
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
  }, [questId, locale])

  const statements = questId === null ? [] : localeFullSyncStatements(questId, form, engine)
  const tableLabel = isColumnMode ? 'locales_quest' : 'quest_template_locale'

  useRegisterEntityQuery(
    'quest',
    'locales_quest',
    dirty && questId !== null
      ? { table: tableLabel, entry: questId, statements, onCommitted: () => load() }
      : null
  )

  if (questId === null) {
    return (
      <EntityTabEmptySelection
        title={t('entityTabs.quest.locales.emptyTitle')}
        description={t('entityTabs.quest.locales.emptyDesc')}
      />
    )
  }

  return (
    <div className="flex flex-col">
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-(--input-border-color) bg-card px-4 py-3">
        <div className="min-w-0">
          <h3 className="text-body font-semibold tracking-wider text-text-muted uppercase">{tableLabel}</h3>
          <p className="mt-0.5 text-label text-text-secondary">
            {isColumnMode
              ? t('entityTabs.quest.locales.columnModeDesc')
              : t('entityTabs.quest.locales.rowModeDesc')}
          </p>
          {existingLocales.length > 0 && (
            <p className="mt-1 text-[11.5px] text-text-muted">
              {t('entityTabs.common.existingLocales', { locales: existingLocales.join(', ') })}
            </p>
          )}
        </div>
        <div className="w-32">
          <label htmlFor="locale-select" className="mb-1 block text-label font-medium text-text-muted">{t('entityTabs.common.localeLabel')}</label>
          <SelectField
            id="locale-select"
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
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <div className="flex flex-col gap-1.5 md:col-span-2">
              <label htmlFor="locale-title" className="text-label font-medium text-text-muted">{t('questLocaleTab.title')}</label>
              <TextField id="locale-title" className={fieldClass()} value={form.title} onChange={(event) => updateField('title', event.target.value)} aria-label={t('questLocaleTab.title')} />
            </div>
            <AreaField id="locale-details" label={t('questLocaleTab.details')} value={form.details} onChange={(value) => updateField('details', value)} rows={5} />
            <AreaField id="locale-objectives" label={t('questLocaleTab.objectives')} value={form.objectives} onChange={(value) => updateField('objectives', value)} rows={5} />
            <AreaField id="locale-endtext" label={t('questLocaleTab.endText')} value={form.endtext} onChange={(value) => updateField('endtext', value)} rows={3} />
            <AreaField id="locale-completed" label={t('questLocaleTab.completedText')} value={form.completedtext} onChange={(value) => updateField('completedtext', value)} rows={3} />
            <AreaField id="locale-reward" label={`${t('questLocaleTab.rewardText')} (quest_offer_reward_locale)`} value={form.rewardtext} onChange={(value) => updateField('rewardtext', value)} rows={3} />
            <AreaField id="locale-completion" label={`${t('questLocaleTab.completionText')} (quest_request_items_locale)`} value={form.completiontext} onChange={(value) => updateField('completiontext', value)} rows={3} />
            {[1, 2, 3, 4].map((n) => (
              <div key={n} className="flex flex-col gap-1.5">
                <label htmlFor={`locale-objectivetext${n}`} className="text-label font-medium text-text-muted">
                  {t('templateFields.objectivetextn', { n })}
                </label>
                <TextField
                  id={`locale-objectivetext${n}`}
                  className={fieldClass()}
                  value={form[`objectivetext${n}` as keyof QuestLocaleRow] as string}
                  onChange={(event) => updateField(`objectivetext${n}` as keyof QuestLocaleRow, event.target.value)}
                  aria-label={t('templateFields.objectivetextn', { n })}
                />
              </div>
            ))}
            <div className="flex flex-col gap-1.5 md:col-span-2">
              <label htmlFor="locale-verifiedbuild" className="text-label font-medium text-text-muted">{t('templateFields.verifiedBuild')}</label>
              <NumberField id="locale-verifiedbuild" value={form.verifiedbuild} onChange={(event) => updateField('verifiedbuild', event.target.value)} min={0} className="h-10 w-40" aria-label={t('templateFields.verifiedBuild')} />
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
