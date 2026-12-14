import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { NumberField } from '#/components/NumberField'

import { executeQuery } from '#/bridge/database'
import { DEFAULT_ENGINE, normalizeEngine } from '#/engines'
import { useActiveConnection } from '#/state/connection'
import { useRegisterSubTabDirty } from '#/state/editor-dirty'
import { useRegisterEntityQuery } from '#/state/entity-query-registry'
import {
  emptyModelInfoRow,
  mapModelInfoRow,
  modelInfoProblem,
  modelInfoSaveStatements,
  modelInfoSelectSql,
  type CreatureModelInfoRow
} from '#/utils/creature-model-info-sql'

export function ModelInfoTab({ creatureEntry: _creatureEntry }: { creatureEntry: number | null }) {
  const { t } = useTranslation()
  const activeConnection = useActiveConnection()
  const engine = normalizeEngine(activeConnection.engine ?? DEFAULT_ENGINE)
  // Loaded manually by displayId; the creature entry prop is accepted for
  // API symmetry with the other creature tabs.
  void _creatureEntry
  const [displayId, setDisplayId] = useState('')
  const [row, setRow] = useState<CreatureModelInfoRow>(() => emptyModelInfoRow())
  const [loadedDisplayId, setLoadedDisplayId] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const dirtySnapshotRef = useRef('')
  const dirty = loadedDisplayId !== null && JSON.stringify(row) !== dirtySnapshotRef.current
  useRegisterSubTabDirty('creature', 'model_info', dirty)

  useRegisterEntityQuery(
    'creature',
    'model_info',
    dirty && loadedDisplayId !== null && modelInfoProblem(row) === null
      ? {
          table: 'creature_model_info',
          entry: Number(row.DisplayID) || 0,
          statements: modelInfoSaveStatements(row, engine),
          onCommitted: () => {
            dirtySnapshotRef.current = JSON.stringify(row)
          }
        }
      : null
  )

  const load = async (target: string) => {
    const trimmed = target.trim()
    if (trimmed === '') return
    setLoading(true)
    setError(null)
    try {
      const result = await executeQuery({ query: modelInfoSelectSql(engine), values: [Number(trimmed)], limit: 1 })
      const raw = result.rows[0]
      if (!raw) {
        const fresh = emptyModelInfoRow(trimmed)
        setRow(fresh)
        dirtySnapshotRef.current = JSON.stringify(fresh)
        setLoadedDisplayId(trimmed)
        setLoading(false)
        return
      }
      const mapped = mapModelInfoRow(raw)
      setRow(mapped)
      dirtySnapshotRef.current = JSON.stringify(mapped)
      setLoadedDisplayId(trimmed)
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (loadedDisplayId === null && displayId.trim() !== '') {
      void load(displayId)
    }
    // eslint-disable-next-line @eslint-react/exhaustive-deps -- only react to explicit user edits
  }, [])

  const update = (key: keyof CreatureModelInfoRow) => (event: React.ChangeEvent<HTMLInputElement>) => {
    setRow((prev) => ({ ...prev, [key]: event.target.value }))
  }

  return (
    <div className="p-4">
      <div className="mb-3">
        <h3 className="text-[15px] font-semibold text-(--color-workbench-foreground)">creature_model_info</h3>
        <p className="text-label text-text-secondary">
          {t('entityTabs.creature.modelInfo.description')}
        </p>
      </div>

      <div className="flex flex-wrap items-end gap-3">
        <div className="w-40">
          <label htmlFor="model-display-id" className="mb-1.5 block text-body font-medium text-text-muted">{t('templateFields.displayId')}</label>
          <NumberField
            id="model-display-id"
            value={displayId}
            onChange={(event) => setDisplayId(event.target.value)}
            min={1}
            className="h-10"
            aria-label={t('templateFields.displayId')}
            placeholder={t('entityTabs.creature.modelInfo.displayIdPlaceholder')}
          />
        </div>
        <button type="button" onClick={() => void load(displayId)} className="flex h-10 items-center gap-2 rounded-md border border-(--input-border-color) bg-(--input-background) px-3 text-body font-medium text-text-muted transition-colors hover:bg-(--button-ghost-hover-background) hover:text-(--color-workbench-foreground)">
          {t('entityTabs.common.load')}
        </button>
        {dirty && <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/40 bg-amber-500/10 px-2.5 py-1 text-caption font-medium text-amber-400">{t('entityTabs.common.unsavedChanges')}</span>}
      </div>

      {loading && <p className="py-6 text-center text-body text-text-muted">{t('entityTabs.creature.modelInfo.loading')}</p>}

      {!loading && error && (
        <div className="mt-3 rounded-lg border border-red-500/30 bg-red-500/5 p-4">
          <p className="text-body font-medium text-red-400">{t('entityTabs.creature.modelInfo.loadError')}</p>
          <p className="mt-1 text-label break-all text-text-muted">{error}</p>
          <button type="button" onClick={() => void load(displayId)} className="mt-2 rounded-md border border-(--input-border-color) bg-(--input-background) px-3 py-1.5 text-label text-text-muted transition-colors hover:text-(--color-workbench-foreground)">
            {t('entityTabs.common.retry')}
          </button>
        </div>
      )}

      {!loading && !error && loadedDisplayId !== null && (
        <div className="mt-4 grid grid-cols-2 gap-3 rounded-xl border border-(--input-border-color) bg-card p-4 sm:grid-cols-3">
          <div>
            <label htmlFor="model-bounding" className="mb-1.5 block text-body font-medium text-text-muted">{t('entityTabs.creature.modelInfo.fields.boundingRadius')}</label>
            <NumberField id="model-bounding" value={row.BoundingRadius} onChange={update('BoundingRadius')} min={0} step={0.1} className="h-10" aria-label={t('entityTabs.creature.modelInfo.fields.boundingRadius')} />
          </div>
          <div>
            <label htmlFor="model-reach" className="mb-1.5 block text-body font-medium text-text-muted">{t('entityTabs.creature.modelInfo.fields.combatReach')}</label>
            <NumberField id="model-reach" value={row.CombatReach} onChange={update('CombatReach')} min={0} step={0.1} className="h-10" aria-label={t('entityTabs.creature.modelInfo.fields.combatReach')} />
          </div>
          <div>
            <label htmlFor="model-gender" className="mb-1.5 block text-body font-medium text-text-muted">{t('entityTabs.creature.modelInfo.fields.gender')}</label>
            <NumberField id="model-gender" value={row.Gender} onChange={update('Gender')} min={0} max={3} step={1} className="h-10" aria-label={t('entityTabs.creature.modelInfo.fields.gender')} />
          </div>
          <div>
            <label htmlFor="model-other" className="mb-1.5 block text-body font-medium text-text-muted">{t('entityTabs.creature.modelInfo.fields.displayIdOtherGender')}</label>
            <NumberField id="model-other" value={row.DisplayID_Other_Gender} onChange={update('DisplayID_Other_Gender')} min={0} step={1} className="h-10" aria-label={t('entityTabs.creature.modelInfo.fields.displayIdOtherGender')} />
          </div>
          <div>
            <label htmlFor="model-build" className="mb-1.5 block text-body font-medium text-text-muted">{t('templateFields.verifiedBuild')}</label>
            <NumberField id="model-build" value={row.VerifiedBuild} onChange={update('VerifiedBuild')} min={0} step={1} className="h-10" aria-label={t('templateFields.verifiedBuild')} />
          </div>
        </div>
      )}
    </div>
  )
}
