import { useEffect, useEffectEvent, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { ReactComponent as TrashIcon } from '#/assets/trash.svg'
import { Tabs } from '#/components/Tabs'

import { executeQuery } from '#/bridge/database'
import { toast } from '#/components/Toaster'
import { NumberField } from '#/components/NumberField'
import { DEFAULT_ENGINE, normalizeEngine } from '#/engines'
import { useActiveConnection } from '#/state/connection'
import { useRegisterSubTabDirty } from '#/state/editor-dirty'
import { useRegisterEntityQuery } from '#/state/entity-query-registry'
import {
  attachmentExistsSql,
  attachmentFullSyncStatements,
  attachmentSelectSql,
  attachmentChangedSignature,
  STARTER_KINDS,
  ENDER_KINDS,
  type AttachmentKind,
  type AttachmentRow
} from '#/utils/quest-attachments-sql'

const iconButtonClass = 'flex size-8 items-center justify-center rounded-md text-text-muted transition-colors hover:bg-(--button-ghost-hover-background) focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/40'

export function QuestAttachmentsTab({
  questId,
  side
}: {
  questId: number | null
  side: 'starters' | 'enders'
}) {
  const { t } = useTranslation()
  const activeConnection = useActiveConnection()
  const engine = normalizeEngine(activeConnection.engine ?? DEFAULT_ENGINE)
  const kindLabel = (kind: AttachmentKind) => t(`entityTabs.quest.attachments.kinds.${kind}`)
  const kinds = side === 'starters' ? STARTER_KINDS : ENDER_KINDS
  const [activeKind, setActiveKind] = useState<AttachmentKind>(kinds[0])
  const [rows, setRows] = useState<Array<AttachmentRow>>([])
  const [snapshot, setSnapshot] = useState<Array<AttachmentRow>>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [addEntry, setAddEntry] = useState('')
  const [adding, setAdding] = useState(false)

  const dirty = (attachmentChangedSignature(rows) !== attachmentChangedSignature(snapshot))
  useRegisterSubTabDirty('quest', `attachments_${side}`, dirty)

  const load = async () => {
    if (questId === null) {
      setRows([])
      setSnapshot([])
      return
    }
    setLoading(true)
    setError(null)
    try {
      const kindsToLoad = side === 'starters' ? STARTER_KINDS : ENDER_KINDS
      const merged: Array<AttachmentRow> = []
      for (const kind of kindsToLoad) {
        const result = await executeQuery({
          query: attachmentSelectSql(kind, side, engine),
          values: [questId],
          limit: 1000,
          orderBy: 'entry',
          orderDir: 'asc'
        })
        for (const row of result.rows) {
          merged.push({
            kind,
            entry: row[0] === null || row[0] === undefined ? '' : String(row[0]),
            name: row[1] === null || row[1] === undefined ? '' : String(row[1])
          })
        }
      }
      setRows(merged)
      setSnapshot(merged)
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setLoading(false)
    }
  }

  const loadOnChange = useEffectEvent(load)

  useEffect(() => {
    void loadOnChange()
  }, [questId, side])

  const handleAdd = async () => {
    const trimmed = addEntry.trim()
    if (trimmed === '') return
    const entry = Number(trimmed)
    if (!Number.isFinite(entry) || !Number.isInteger(entry) || entry <= 0) {
      toast.error(t('entityTabs.quest.attachments.invalidEntry'), { description: t('entityTabs.quest.attachments.invalidEntryDesc') })
      return
    }
    if (rows.some((row) => row.kind === activeKind && row.entry === String(entry))) {
      toast.error(t('entityTabs.common.alreadyInList'), { description: t('entityTabs.quest.attachments.alreadyAttached', { kind: kindLabel(activeKind), entry }) })
      return
    }
    setAdding(true)
    try {
      const result = await executeQuery({
        query: attachmentExistsSql(activeKind),
        values: [entry],
        limit: 1
      })
      const nameRow = result.rows[0]
      if (!nameRow || nameRow[0] === undefined) {
        toast.error(t('entityTabs.quest.attachments.notFound'), {
          description: t('entityTabs.quest.attachments.notFoundDesc', { kind: kindLabel(activeKind), entry })
        })
        return
      }
      const name = nameRow[1] === null || nameRow[1] === undefined ? '' : String(nameRow[1])
      setRows((prev) => [...prev, { kind: activeKind, entry: String(entry), name }])
      setAddEntry('')
    } catch (err) {
      toast.error(t('entityTabs.common.errorQuerying'), {
        description: err instanceof Error ? err.message : String(err)
      })
    } finally {
      setAdding(false)
    }
  }

  useRegisterEntityQuery(
    'quest',
    `attachments_${side}`,
    dirty && questId !== null
      ? {
          table: side === 'starters' ? 'quest_starters' : 'quest_enders',
          entry: questId,
          statements: attachmentFullSyncStatements(side, questId, rows, engine),
          onCommitted: () => load()
        }
      : null
  )

  const visibleRows = (rows.filter((row) => row.kind === activeKind))

  const title = side === 'starters'
    ? t('entityTabs.quest.attachments.startersTitle')
    : t('entityTabs.quest.attachments.endersTitle')
  const description = side === 'starters'
    ? t('entityTabs.quest.attachments.startersDesc')
    : t('entityTabs.quest.attachments.endersDesc')

  if (questId === null) {
    return (
      <div className="flex flex-col items-center justify-center gap-2 p-10 text-center">
        <p className="text-[14px] font-medium text-text-muted">
          {t('entityTabs.quest.attachments.emptyTitle', { title })}
        </p>
        <p className="max-w-md text-[12.5px] text-text-secondary">{t('entityTabs.quest.attachments.emptyDesc')}</p>
      </div>
    )
  }

  return (
    <Tabs.Root value={activeKind} onValueChange={(value) => setActiveKind(value as AttachmentKind)} className="flex min-h-0 flex-col">
      <Tabs.List variant="line" className="border-b border-[color-mix(in_srgb,var(--input-border-color)_55%,transparent)] bg-card px-4">
        {kinds.map((kind) => (
          <Tabs.Item key={kind} value={kind} className="h-10 shrink-0 px-4 text-body data-[state=active]:text-accent">
            {kindLabel(kind)}
          </Tabs.Item>
        ))}
        <Tabs.Indicator variant="bottom" thickness={2} className="overflow-hidden rounded-t-full" />
      </Tabs.List>

      <div className="flex flex-wrap items-end gap-3 border-b border-(--input-border-color) bg-card px-4 py-3">
        <div className="min-w-0 flex-1">
          <h3 className="text-body font-semibold tracking-wider text-text-muted uppercase">{title}</h3>
          <p className="mt-0.5 max-w-2xl text-label leading-snug text-text-secondary">{description}</p>
        </div>
        <div className="flex items-end gap-2">
          <div className="w-36">
            <label htmlFor={`attachment-add-${side}`} className="mb-1 block text-label font-medium text-text-muted">
              Entry
            </label>
            <NumberField
              id={`attachment-add-${side}`}
              value={addEntry}
              onChange={(event) => setAddEntry(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault()
                  void handleAdd()
                }
              }}
              min={1}
              className="h-10"
              aria-label="Entry"
              placeholder={t('entityTabs.quest.attachments.entryPlaceholder')}
            />
          </div>
          <button
            type="button"
            onClick={() => void handleAdd()}
            disabled={adding || addEntry.trim() === ''}
            className="flex h-10 items-center gap-2 rounded-md bg-(--button-primary-background) px-3 text-body font-medium text-(--button-primary-foreground) transition-colors hover:bg-(--button-primary-hover-background) disabled:cursor-not-allowed disabled:opacity-50"
          >
            {adding ? t('entityTabs.common.adding') : t('entityTabs.common.add')}
          </button>
        </div>
      </div>

      {dirty && (
        <div className="border-b border-amber-500/30 bg-amber-500/5 px-4 py-2 text-label font-medium text-amber-400">
          {t('entityTabs.quest.attachments.unsavedBanner')}
        </div>
      )}

      {loading && <p className="py-6 text-center text-body text-text-muted">{t('entityTabs.common.loading')}</p>}

      {!loading && error && (
        <div className="m-4 rounded-lg border border-red-500/30 bg-red-500/5 p-4">
          <p className="text-body font-medium text-red-400">{t('entityTabs.common.errorLoading')}</p>
          <p className="mt-1 text-label break-all text-text-muted">{error}</p>
          <button type="button" onClick={() => void load()} className="mt-2 rounded-md border border-(--input-border-color) bg-(--input-background) px-3 py-1.5 text-label text-text-muted transition-colors hover:text-(--color-workbench-foreground)">
            {t('entityTabs.common.retry')}
          </button>
        </div>
      )}

      {!loading && !error && visibleRows.length === 0 && (
        <p className="m-4 rounded-lg border border-dashed border-(--input-border-color) p-6 text-center text-body text-text-secondary">
          {t('entityTabs.quest.attachments.emptyKind', { kind: kindLabel(activeKind).toLowerCase() })}
        </p>
      )}

      {!loading && !error && visibleRows.length > 0 && (
        <div className="min-h-0 flex-1 overflow-auto p-4">
          <div data-scrollable data-scrollbar-theme="thin" className="overflow-auto rounded-lg border border-(--input-border-color)">
            <table aria-label={title} className="w-full border-collapse text-body">
              <thead>
                <tr className="border-b border-(--input-border-color)">
                  <th scope="col" className="h-10 w-24 px-3 text-left text-label font-medium text-text-muted">Entry</th>
                  <th scope="col" className="h-10 px-3 text-left text-label font-medium text-text-muted">Name</th>
                  <th scope="col" className="h-10 w-16 px-3 text-center text-label font-medium text-text-muted">
                    <span className="sr-only">{t('entityTabs.quest.attachments.remove')}</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {visibleRows.map((row) => (
                  <tr key={`${row.kind}-${row.entry}`} className="border-b border-[color-mix(in_srgb,var(--input-border-color)_55%,transparent)] last:border-0 hover:bg-(--input-background)">
                    <td className="px-3 py-2 font-mono text-label text-accent tabular-nums">{row.entry}</td>
                    <td className="px-3 py-2 text-text-secondary">{row.name || <span className="text-text-muted">—</span>}</td>
                    <td className="px-3 py-2 text-center">
                      <button
                        type="button"
                        aria-label={t('entityTabs.quest.attachments.removeAttachment')}
                        onClick={() => setRows((prev) => prev.filter((r) => !(r.kind === row.kind && r.entry === row.entry)))}
                        className={`${iconButtonClass} hover:text-red-400`}
                      >
                        <TrashIcon className="size-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-2 text-label text-text-muted">
            {t('entityTabs.quest.attachments.kindCount', { count: visibleRows.length, kind: kindLabel(activeKind).toLowerCase() })}
          </p>
        </div>
      )}
    </Tabs.Root>
  )
}
