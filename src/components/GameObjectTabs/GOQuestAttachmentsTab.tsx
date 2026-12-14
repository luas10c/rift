import { useEffect, useEffectEvent, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { executeQuery } from '#/bridge/database'
import { ReactComponent as TrashIcon } from '#/assets/trash.svg'
import { EntityTabEmptySelection, EntityTabError } from '#/components/CreatureTabs/CreatureTabShell'
import { NumberField } from '#/components/NumberField'
import { toast } from '#/components/Toaster'
import { useActiveConnection } from '#/state/connection'
import { useRegisterSubTabDirty } from '#/state/editor-dirty'
import { useRegisterEntityQuery } from '#/state/entity-query-registry'
import {
  goQuestAttachmentFullSyncStatements,
  goQuestAttachmentSelectSql,
  goQuestAttachmentSignature,
  goQuestExistsSql,
  type GOQuestAttachmentRow,
  type GOQuestAttachmentSide
} from '#/utils/gameobject-attachments-sql'

export function GOQuestAttachmentsTab({
  gameobjectEntry,
  side
}: {
  gameobjectEntry: number | null
  side: GOQuestAttachmentSide
}) {
  const { t } = useTranslation()
  const activeConnection = useActiveConnection()
  const engine = activeConnection.engine ?? undefined
  const [rows, setRows] = useState<Array<GOQuestAttachmentRow>>([])
  const [snapshot, setSnapshot] = useState<Array<GOQuestAttachmentRow>>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [addQuestId, setAddQuestId] = useState('')
  const [adding, setAdding] = useState(false)

  const dirty = (goQuestAttachmentSignature(rows) !== goQuestAttachmentSignature(snapshot))
  useRegisterSubTabDirty('gameobject', `quest_${side}`, dirty)

  const tableName = side === 'starter' ? 'gameobject_queststarter' : 'gameobject_questender'

  const load = async () => {
    if (gameobjectEntry === null) {
      setRows([])
      setSnapshot([])
      setError(null)
      return
    }
    setLoading(true)
    setError(null)
    try {
      const result = await executeQuery({
        query: goQuestAttachmentSelectSql(side, engine),
        values: [gameobjectEntry],
        limit: 1000
      })
      const next: Array<GOQuestAttachmentRow> = result.rows.map((row) => ({
        quest: row[0] === null || row[0] === undefined ? '' : String(row[0]),
        title: row[1] === null || row[1] === undefined ? '' : String(row[1])
      }))
      setRows(next)
      setSnapshot(next)
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setLoading(false)
    }
  }

  const loadOnChange = useEffectEvent(load)

  useEffect(() => {
    void loadOnChange()
  }, [gameobjectEntry, side])

  const statements = (gameobjectEntry === null ? [] : goQuestAttachmentFullSyncStatements(side, gameobjectEntry, rows, engine))

  useRegisterEntityQuery(
    'gameobject',
    `quest_${side}`,
    dirty && gameobjectEntry !== null
      ? { table: tableName, entry: gameobjectEntry, statements, onCommitted: () => load() }
      : null
  )

  const handleAdd = async () => {
    const trimmed = addQuestId.trim()
    if (trimmed === '') return
    const questId = Number(trimmed)
    if (!Number.isFinite(questId) || !Number.isInteger(questId) || questId <= 0) {
      toast.error(t('entityTabs.common.invalidQuestId'), { description: t('entityTabs.common.invalidQuestIdDesc') })
      return
    }
    if (rows.some((row) => row.quest === String(questId))) {
      toast.error(t('entityTabs.common.alreadyInList'), { description: t('entityTabs.common.questAlreadyLinked', { id: questId }) })
      return
    }
    setAdding(true)
    try {
      const result = await executeQuery({
        query: goQuestExistsSql(engine),
        values: [questId],
        limit: 1
      })
      const match = result.rows[0]
      if (!match || match[0] === undefined) {
        toast.error(t('entityTabs.common.questNotFound'), { description: t('entityTabs.common.questNotFoundDesc', { id: questId }) })
        return
      }
      const title = match[1] === null || match[1] === undefined ? '' : String(match[1])
      setRows((prev) => [...prev, { quest: String(questId), title }])
      setAddQuestId('')
    } catch (err) {
      toast.error(t('entityTabs.common.errorQuerying'), { description: err instanceof Error ? err.message : String(err) })
    } finally {
      setAdding(false)
    }
  }

  if (gameobjectEntry === null) {
    return (
      <EntityTabEmptySelection
        title={t('entityTabs.gameobject.questAttachments.emptyTitle', { table: tableName })}
        description={t('entityTabs.gameobject.questAttachments.emptyDesc')}
      />
    )
  }

  return (
    <div className="flex flex-col">
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-(--input-border-color) bg-card px-4 py-3">
        <div className="min-w-0 flex-1">
          <h3 className="text-body font-semibold tracking-wider text-text-muted uppercase">{tableName}</h3>
          <p className="mt-0.5 text-label text-text-secondary">
            {side === 'starter'
              ? t('entityTabs.gameobject.questAttachments.starterDesc')
              : t('entityTabs.gameobject.questAttachments.enderDesc')}
          </p>
        </div>
        <div className="flex items-end gap-2">
          <div className="w-36">
            <label htmlFor={`go-quest-add-${side}`} className="mb-1 block text-label font-medium text-text-muted">{t('entityTabs.common.questId')}</label>
            <NumberField
              id={`go-quest-add-${side}`}
              value={addQuestId}
              onChange={(event) => setAddQuestId(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault()
                  void handleAdd()
                }
              }}
              min={1}
              className="h-10"
              aria-label={t('entityTabs.common.questId')}
              placeholder={t('entityTabs.common.questIdPlaceholder')}
            />
          </div>
          <button
            type="button"
            onClick={() => void handleAdd()}
            disabled={adding || addQuestId.trim() === ''}
            className="flex h-10 items-center gap-2 rounded-md bg-(--button-primary-background) px-3 text-body font-medium text-(--button-primary-foreground) transition-colors hover:bg-(--button-primary-hover-background) disabled:cursor-not-allowed disabled:opacity-50"
          >
            {adding ? t('entityTabs.common.adding') : t('entityTabs.common.add')}
          </button>
        </div>
      </div>

      <div className="p-4">
        {loading && <p className="py-6 text-center text-body text-text-muted">{t('entityTabs.common.loading')}</p>}
        {!loading && error && <EntityTabError title={t('entityTabs.gameobject.questAttachments.loadError')} error={error} onRetry={() => void load()} />}
        {!loading && !error && rows.length === 0 && (
          <p className="py-8 text-center text-body text-text-muted">
            {t('entityTabs.common.noQuestsLinkedAddHint')}
          </p>
        )}
        {!loading && !error && rows.length > 0 && (
          <div className="divide-y divide-[color-mix(in_srgb,var(--input-border-color)_60%,transparent)] rounded-md border border-(--input-border-color) bg-card">
            {rows.map((row) => (
              <div key={row.quest} className="flex items-center gap-3 px-4 py-2.5">
                <span className="w-24 font-mono text-body text-text-muted tabular-nums">{row.quest}</span>
                <span className="min-w-0 flex-1 truncate text-[13.5px] font-medium text-(--color-workbench-foreground)">
                  {row.title || t('entityTabs.common.untitled')}
                </span>
                <button
                  type="button"
                  onClick={() => setRows((prev) => prev.filter((item) => item.quest !== row.quest))}
                  aria-label={t('entityTabs.common.removeQuest', { id: row.quest })}
                  className="flex size-8 items-center justify-center rounded-md text-text-muted transition-colors hover:bg-(--button-ghost-hover-background) hover:text-red-400"
                >
                  <TrashIcon className="size-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
