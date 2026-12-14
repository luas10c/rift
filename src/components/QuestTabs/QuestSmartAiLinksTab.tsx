import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { EntityTabEmptySelection, EntityTabError } from '#/components/CreatureTabs/CreatureTabShell'
import { NumberField } from '#/components/NumberField'
import { SelectField } from '#/components/SelectField'
import { executeQuery } from '#/bridge/database'
import { getSmartActionMeta, getSmartEventMeta } from '#/utils/smartai-catalog'
import {
  SMARTAI_QUEST_LINKS_SQL,
  SMART_AI_SOURCE_META,
  normalizeSmartAiSourceType,
  type QuestSmartAiLinkRow,
  type SmartAiSourceType
} from '#/utils/smartai-sql'

export function QuestSmartAiLinksTab({
  questId,
  onOpenSmartAi
}: {
  questId: number | null
  onOpenSmartAi: (sourceType: SmartAiSourceType, entry: number) => void
}) {
  const { t } = useTranslation()
  const [rows, setRows] = useState<QuestSmartAiLinkRow[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [quickSourceType, setQuickSourceType] = useState<'0' | '1'>('0')
  const [quickEntry, setQuickEntry] = useState('')
  const [reloadNonce, setReloadNonce] = useState(0)

  useEffect(() => {
    if (questId === null) return undefined
    let cancelled = false

    void (async () => {
      setLoading(true)
      setError(null)
      try {
        const res = await executeQuery({
          query: SMARTAI_QUEST_LINKS_SQL,
          values: [questId],
          limit: 200
        })
        if (cancelled) return
        const mapped: QuestSmartAiLinkRow[] = res.rows.map((cells) => ({
          entryorguid: Number(cells[0] ?? 0),
          source_type: normalizeSmartAiSourceType(cells[1]),
          id: Number(cells[2] ?? 0),
          event_type: Number(cells[3] ?? 0),
          action_type: Number(cells[4] ?? 0),
          comment: String(cells[5] ?? '')
        }))
        setRows(mapped)
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : String(err))
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()

    return () => {
      cancelled = true
    }
  }, [questId, reloadNonce])

  if (questId === null) {
    return (
      <EntityTabEmptySelection
        title={t('entityTabs.quest.smartAiLinks.emptyTitle')}
        description={t('entityTabs.quest.smartAiLinks.emptyDesc')}
      />
    )
  }

  const parsedQuickEntry = Number(quickEntry.trim())
  const canOpenQuick = quickEntry.trim() !== '' && Number.isInteger(parsedQuickEntry) && parsedQuickEntry !== 0

  return (
    <div className="space-y-4 p-4">
      <section className="rounded-xl border border-(--input-border-color) bg-card p-4 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="text-[14px] font-semibold text-(--color-workbench-foreground)">
              {t('entityTabs.quest.smartAiLinks.heading', { id: questId })}
            </h3>
            <p className="mt-1 text-label text-text-secondary">
              {t('entityTabs.quest.smartAiLinks.descBeforeTable')}
              {' '}
              <code className="font-mono text-accent">smart_scripts</code>
              {t('entityTabs.quest.smartAiLinks.descAfterTable')}
              <code className="font-mono">source_type = 0</code>
              {t('entityTabs.quest.smartAiLinks.descOrGameObjects')}
              <code className="font-mono">source_type = 1</code>
              {t('entityTabs.quest.smartAiLinks.descUsing')}
              {' '}
              <code className="font-mono">ACCEPTED_QUEST (19)</code>
              {' '}
              {t('entityTabs.quest.smartAiLinks.descOr')}
              {' '}
              <code className="font-mono">REWARD_QUEST (20)</code>
              .
            </p>
          </div>
          <button
            type="button"
            onClick={() => setReloadNonce((n) => n + 1)}
            className="h-8 rounded-md border border-(--input-border-color) bg-(--input-background) px-3 text-label font-medium text-text-muted transition-colors hover:text-(--color-workbench-foreground)"
          >
            {t('entityTabs.common.refresh')}
          </button>
        </div>

        <div className="mt-4 flex flex-wrap items-end gap-2 rounded-lg border border-(--input-border-color) bg-(--input-background)/50 p-3">
          <div className="w-44">
            <label className="mb-1 block text-caption font-medium text-text-muted">{t('entityTabs.quest.smartAiLinks.entityType')}</label>
            <SelectField
              size="sm"
              value={quickSourceType}
              onValueChange={(v) => setQuickSourceType(v === '1' ? '1' : '0')}
              options={[
                { value: '0', label: '0 · Creature' },
                { value: '1', label: '1 · GameObject' }
              ]}
              aria-label={t('entityTabs.quest.smartAiLinks.entityType')}
              matchTriggerWidth
            />
          </div>
          <div className="w-44">
            <label className="mb-1 block text-caption font-medium text-text-muted">{t('entityTabs.quest.smartAiLinks.entryOrGuid')}</label>
            <NumberField
              value={quickEntry}
              onChange={(event) => setQuickEntry(event.target.value)}
              placeholder={t('entityTabs.quest.smartAiLinks.entryPlaceholder')}
              aria-label={t('entityTabs.quest.smartAiLinks.entryOrGuidAria')}
              className="h-8"
            />
          </div>
          <button
            type="button"
            disabled={!canOpenQuick}
            onClick={() => {
              if (canOpenQuick) {
                onOpenSmartAi(quickSourceType === '1' ? 1 : 0, parsedQuickEntry)
              }
            }}
            className="h-8 rounded-md bg-(--button-primary-background) px-3 text-[12.5px] font-medium text-(--button-primary-foreground) transition-colors hover:bg-(--button-primary-hover-background) disabled:pointer-events-none disabled:opacity-50"
          >
            {t('entityTabs.quest.smartAiLinks.openInSmartAi')}
          </button>
        </div>

        <div className="mt-4">
          {loading && (
            <p className="py-6 text-center text-body text-text-muted">{t('entityTabs.quest.smartAiLinks.loadingLinks')}</p>
          )}
          {!loading && error && (
            <EntityTabError title="smart_scripts" error={error} onRetry={() => setReloadNonce((n) => n + 1)} />
          )}
          {!loading && !error && rows.length === 0 && (
            <div className="rounded-lg border border-dashed border-(--input-border-color) p-6 text-center text-body text-text-muted">
              {t('entityTabs.quest.smartAiLinks.noLinks', { id: questId })}
            </div>
          )}
          {!loading && !error && rows.length > 0 && (
            <div className="divide-y divide-(--input-border-color) overflow-hidden rounded-lg border border-(--input-border-color)">
              {rows.map((item) => {
                const sourceMeta = SMART_AI_SOURCE_META[item.source_type]
                const eventMeta = getSmartEventMeta(item.event_type)
                const actionMeta = getSmartActionMeta(item.action_type)
                return (
                  <div
                    key={`${item.source_type}-${item.entryorguid}-${item.id}`}
                    className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded border border-primary-dark/40 bg-primary-dark/25 px-2 py-0.5 font-mono text-caption font-medium text-accent">
                          {`${sourceMeta.shortLabel} #${item.entryorguid}`}
                        </span>
                        <span className="font-mono text-caption text-text-muted">
                          {`step #${item.id}`}
                        </span>
                        <span className="text-label font-medium text-(--color-workbench-foreground)">
                          {eventMeta ? `${eventMeta.id} · ${eventMeta.name}` : `Event #${item.event_type}`}
                        </span>
                        <span className="text-label text-text-muted">
                          →
                          {' '}
                          {actionMeta ? `${actionMeta.id} · ${actionMeta.name}` : `Action #${item.action_type}`}
                        </span>
                      </div>
                      {item.comment && (
                        <p className="mt-1 truncate text-label text-text-secondary italic">{item.comment}</p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => onOpenSmartAi(item.source_type, item.entryorguid)}
                      className="h-8 shrink-0 rounded-md border border-(--input-border-color) bg-(--input-background) px-3 text-label font-medium text-text-muted transition-colors hover:border-accent/40 hover:text-accent"
                    >
                      {t('entityTabs.quest.smartAiLinks.editInSmartAi')}
                    </button>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      </section>
    </div>
  )
}
