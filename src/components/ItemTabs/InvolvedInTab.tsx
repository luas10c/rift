import { useEffect, useEffectEvent, useState } from 'react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { ReactComponent as ErrorIcon } from '#/assets/warning-circle.svg'
import { Spinner } from '#/components/Spinner'
import { Scrollable } from '#/components/Scrollable'
import { Tabs } from '#/components/Tabs'

import { useActiveConnection } from '#/state/connection'
import { DEFAULT_ENGINE, normalizeEngine } from '#/engines'
import { executeQuery } from '#/bridge/database'
import {
  involvedInQuery,
  mapInvolvedQuestRow,
  ITEM_SUB_TABS,
  type ItemInvolvedKind,
  type InvolvedQuestRow
} from '#/utils/item-involved-sql'

function reward(row: InvolvedQuestRow): string {
  const money = Number(row.rewardmoney)
  return Number.isFinite(money) && money > 0 ? `${money}c` : ''
}

function QuestList({ entry, kind, label, engine }: { entry: number, kind: ItemInvolvedKind, label: string, engine: string }): ReactNode {
  const { t } = useTranslation()
  const [rows, setRows] = useState<Array<InvolvedQuestRow>>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [unsupported, setUnsupported] = useState(false)

  const load = async () => {
    const query = involvedInQuery(kind, entry, engine)
    if (query === null) {
      setUnsupported(true)
      setRows([])
      setLoading(false)
      return
    }
    setUnsupported(false)
    setLoading(true)
    setError(null)
    try {
      const result = await executeQuery({ query: query.sql, values: query.values, limit: 1000, orderBy: 'id', orderDir: 'asc' })
      setRows(result.rows.map(mapInvolvedQuestRow))
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setLoading(false)
    }
  }

  const loadOnChange = useEffectEvent(load)

  useEffect(() => {
    void loadOnChange()
  }, [engine, entry, kind])

  return (
    <div className="p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h4 className="text-body font-semibold tracking-wide text-text-muted uppercase">{label}</h4>
          <p className="text-[11.5px] text-text-secondary">{t('entityTabs.common.readonlyManagedByQuests')}</p>
        </div>
        <span className="text-label text-text-muted">
          {t('entityTabs.common.questCount', { count: rows.length })}
        </span>
      </div>

      {unsupported && (
        <p className="rounded-lg border border-dashed border-(--input-border-color) p-6 text-center text-body text-text-secondary">
          {t('entityTabs.item.involved.unsupportedEngine')}
        </p>
      )}

      {!unsupported && loading && (
        <div className="flex flex-col items-center gap-2 py-8 text-text-muted">
          <Spinner className="size-5 animate-spin" />
          <span className="text-body">{t('entityTabs.common.loading')}</span>
        </div>
      )}

      {!unsupported && !loading && error && (
        <div className="flex flex-col items-center gap-2 py-6">
          <ErrorIcon className="size-6 text-red-400" />
          <p className="text-body font-medium text-red-400">{t('entityTabs.common.errorLoadingQuests')}</p>
          <p className="max-w-xl text-center text-label break-all text-text-muted">{error}</p>
          <button type="button" onClick={() => void load()} className="mt-1 rounded-md border border-(--input-border-color) bg-(--input-background) px-3 py-1.5 text-label text-text-muted transition-colors hover:text-(--color-workbench-foreground)">
            {t('entityTabs.common.retry')}
          </button>
        </div>
      )}

      {!unsupported && !loading && !error && rows.length === 0 && (
        <p className="rounded-lg border border-dashed border-(--input-border-color) p-6 text-center text-body text-text-secondary">
          {t('entityTabs.item.involved.noneLinked')}
        </p>
      )}

      {!unsupported && !loading && !error && rows.length > 0 && (
        <Scrollable orientation="both" className="rounded-lg border border-(--input-border-color)">
          <table aria-label={t('entityTabs.item.involved.tableAria', { label })} className="w-full border-collapse text-body">
            <thead>
              <tr className="border-b border-(--input-border-color)">
                <th scope="col" className="h-10 px-3 text-left text-label font-medium text-text-muted">{t('entityTabs.common.tableQuest')}</th>
                <th scope="col" className="h-10 px-3 text-left text-label font-medium text-text-muted">{t('entityTabs.common.tableLogTitle')}</th>
                <th scope="col" className="h-10 px-3 text-left text-label font-medium text-text-muted">{t('entityTabs.common.tableLevel')}</th>
                <th scope="col" className="h-10 px-3 text-left text-label font-medium text-text-muted">{t('entityTabs.common.tableReward')}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id} className="border-b border-[color-mix(in_srgb,var(--input-border-color)_55%,transparent)] last:border-0 hover:bg-(--input-background)">
                  <td className="px-3 py-2 font-mono text-label text-accent tabular-nums">{row.id}</td>
                  <td className="px-3 py-2 text-text-secondary">{row.logtitle}</td>
                  <td className="px-3 py-2 tabular-nums">{row.questlevel}</td>
                  <td className="px-3 py-2 text-text-muted">{reward(row) || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Scrollable>
      )}
    </div>
  )
}

export function InvolvedInTab({ itemEntry }: { itemEntry: number | null }) {
  const { t } = useTranslation()
  const [subTab, setSubTab] = useState<ItemInvolvedKind>('starts')
  const activeConnection = useActiveConnection()
  const engine = normalizeEngine(activeConnection.engine ?? DEFAULT_ENGINE)

  if (itemEntry === null) {
    return (
      <div className="flex flex-col items-center justify-center gap-2 p-10 text-center">
        <p className="text-[14px] font-medium text-text-muted">{t('entityTabs.item.involved.emptyTitle')}</p>
        <p className="max-w-md text-[12.5px] text-text-secondary">{t('entityTabs.item.involved.emptyDesc')}</p>
      </div>
    )
  }

  return (
    <Tabs.Root value={subTab} onValueChange={(value) => setSubTab(value as ItemInvolvedKind)} className="flex flex-col">
      <Tabs.List variant="line" className="border-b border-[color-mix(in_srgb,var(--input-border-color)_55%,transparent)] px-4">
        {ITEM_SUB_TABS.map((tab) => (
          <Tabs.Item key={tab.value} value={tab.value} className="h-10 shrink-0 px-4 text-body data-[state=active]:text-accent">
            {t(`entityTabs.item.involved.tabs.${tab.value}`)}
          </Tabs.Item>
        ))}
        <Tabs.Indicator variant="bottom" thickness={2} className="overflow-hidden rounded-t-full" />
      </Tabs.List>
      {ITEM_SUB_TABS.map((tab) => (
        <Tabs.Panel key={tab.value} value={tab.value} className="mt-0">
          <QuestList entry={itemEntry} kind={tab.value} label={t(`entityTabs.item.involved.tabs.${tab.value}`)} engine={engine} />
        </Tabs.Panel>
      ))}
    </Tabs.Root>
  )
}
