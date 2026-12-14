import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { executeQuery } from '#/bridge/database'
import { executeSqlWithFeedback } from '#/utils/execute-sql'
import { EntityTabEmptySelection, EntityTabError } from '#/components/CreatureTabs/CreatureTabShell'
import { Button } from '#/components/Button'
import { NumberField } from '#/components/NumberField'
import { RepeatableGroup } from '#/components/RepeatableGroup'
import { SelectField } from '#/components/SelectField'
import { TextField } from '#/components/TextField'
import { toast } from '#/components/Toaster'
import { useRegisterEntityQuery } from '#/state/entity-query-registry'
import { useRegisterSubTabDirty } from '#/state/editor-dirty'
import {
  invalidQuestObjectiveRows,
  mapQuestObjectiveRow,
  questObjectivesFullSyncStatements,
  type QuestObjectiveRow
} from '#/utils/quest-objectives-sql'
import { QUEST_OBJECTIVES_SELECT_SQL } from '#/utils/quest-objectives-sql'

const OBJECTIVE_TYPE_OPTIONS: Array<{ value: string, label: string }> = [
  { value: '0', label: '0 - Monster' },
  { value: '1', label: '1 - Item' },
  { value: '2', label: '2 - GameObject' },
  { value: '3', label: '3 - TalkTo' },
  { value: '4', label: '4 - Currency' },
  { value: '5', label: '5 - LearnSpell' },
  { value: '6', label: '6 - MinRep' },
  { value: '7', label: '7 - MaxRep' },
  { value: '8', label: '8 - Money' },
  { value: '9', label: '9 - PlayerKills' },
  { value: '10', label: '10 - AreaTrigger' }
]

type ObjectiveRowWithId = QuestObjectiveRow & { _id: string }

const EMPTY_OBJECTIVE: ObjectiveRowWithId = {
  _id: '',
  id: '0',
  type: '0',
  index: '0',
  objectId: '0',
  amount: '1',
  flags: '0',
  description: ''
}

export function QuestObjectivesTab({ questId }: { questId: number | null }) {
  const { t } = useTranslation()
  const [objectives, setObjectives] = useState<Array<ObjectiveRowWithId>>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [dirty, setDirty] = useState(false)

  const loadedRef = useRef<Array<ObjectiveRowWithId>>([])

  const load = async () => {
    if (questId === null) {
      setObjectives([])
      setLoadedRef([])
      setDirty(false)
      return
    }
    setLoading(true)
    setError(null)
    try {
      const result = await executeQuery({
        query: QUEST_OBJECTIVES_SELECT_SQL,
        values: [questId],
        limit: 500
      })
      const next = result.rows.map((row, idx) => ({
        ...mapQuestObjectiveRow(row),
        _id: `obj-${idx}`
      }))
      setObjectives(next)
      setLoadedRef(next)
      setDirty(false)
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setLoading(false)
    }
  }

  const setLoadedRef = (rows: Array<ObjectiveRowWithId>) => {
    loadedRef.current = rows
  }

  useEffect(() => {
    if (questId !== null) void load()
  }, [questId])

  // Register the sub-tab statements + dirty so the quest editor accounts for it.
  const statements = questId === null
    ? []
    : questObjectivesFullSyncStatements(questId, objectives.map(({ _id: _unused, ...rest }) => {
        void _unused
        return rest
      }))
  const valid = invalidQuestObjectiveRows(objectives).length === 0
  useRegisterEntityQuery(
    'quest',
    'objectives',
    dirty && questId !== null && statements.length > 0 && valid
      ? { table: 'quest_objective', entry: questId, statements, order: 10 }
      : null
  )
  useRegisterSubTabDirty('quest', 'objectives', dirty)

  const handleAddRow = () => {
    const maxIndex = objectives.reduce((acc, r) => Math.max(acc, Number(r.index) || 0), 0)
    const maxId = objectives.reduce((acc, r) => Math.max(acc, Number(r.id) || 0), 0)
    setObjectives((prev) => [
      ...prev,
      {
        ...EMPTY_OBJECTIVE,
        _id: `obj-${Date.now()}`,
        id: String(maxId + 1),
        index: String(maxIndex + 1)
      }
    ])
    setDirty(true)
  }

  const handleRemoveRow = (index: number) => {
    setObjectives((prev) => prev.filter((_, i) => i !== index))
    setDirty(true)
  }

  const handleUpdateField = (index: number, key: keyof QuestObjectiveRow, value: string) => {
    setObjectives((prev) => prev.map((r, i) => (i === index ? { ...r, [key]: value } : r)))
    setDirty(true)
  }

  const handleSave = async () => {
    if (!valid || questId === null) return
    setSaving(true)
    try {
      const stmts = questObjectivesFullSyncStatements(questId, objectives.map(({ _id: _unused, ...rest }) => {
        void _unused
        return rest
      }))
      const ok = await executeSqlWithFeedback(stmts, 'Full SQL')
      if (ok) {
        toast.success(t('entityTabs.common.saveChanges'))
        setLoadedRef(objectives)
        setDirty(false)
        void load()
      }
    } finally {
      setSaving(false)
    }
  }

  if (questId === null) {
    return (
      <EntityTabEmptySelection
        title={t('entityTabs.quest.objectives.nullTitle')}
        description={t('entityTabs.quest.objectives.nullDesc')}
      />
    )
  }

  return (
    <div className="flex flex-col">
      <div className="border-b border-(--input-border-color) bg-card px-4 py-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-body font-semibold tracking-wider text-text-muted uppercase">
              {t('entityTabs.quest.objectives.title')}
            </h3>
            <p className="mt-0.5 text-label text-text-secondary">
              {t('entityTabs.quest.objectives.description')}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="primary"
              size="sm"
              disabled={saving || !dirty || !valid || objectives.length === 0}
              onClick={handleSave}
            >
              {saving ? t('entityTabs.common.saving') : t('entityTabs.common.save')}
            </Button>
          </div>
        </div>
      </div>

      <div className="p-4">
        {loading && <p className="py-6 text-center text-body text-text-muted">{t('entityTabs.common.loading')}</p>}
        {!loading && error && (
          <EntityTabError title={t('entityTabs.quest.objectives.nullTitle')} error={error} onRetry={() => void load()} />
        )}
        {!loading && !error && (
          <>
            <RepeatableGroup
              count={objectives.length}
              max={50}
              addLabel={t('entityTabs.common.addRow')}
              onAdd={handleAddRow}
              onRemove={handleRemoveRow}
              showRemove={() => true}
              rowClassName="rounded-lg border border-(--input-border-color) bg-(--input-background) p-3 pr-12"
              renderRow={(index: number) => renderObjectiveRow(index, objectives, handleUpdateField)}
            />
            {objectives.length === 0 && (
              <p className="text-label text-text-secondary">{t('entityTabs.quest.objectives.emptyMessage')}</p>
            )}
          </>
        )}
      </div>
    </div>
  )
}

function renderObjectiveRow(
  index: number,
  objectives: Array<ObjectiveRowWithId>,
  handleUpdateField: (index: number, key: keyof QuestObjectiveRow, value: string) => void
) {
  const row = objectives[index]
  if (!row) return null
  return (
    <div key={row._id} className="grid grid-cols-2 gap-2 sm:grid-cols-4">
      <div className="flex flex-col gap-1">
        <label htmlFor={`obj-id-${index}`} className="text-label font-medium text-text-muted">ID</label>
        <TextField
          id={`obj-id-${index}`}
          value={row.id}
          onChange={(event) => handleUpdateField(index, 'id', event.target.value)}
          aria-label={`Objective ${index + 1} ID`}
        />
      </div>
      <div className="flex flex-col gap-1">
        <label htmlFor={`obj-index-${index}`} className="text-label font-medium text-text-muted">Index</label>
        <NumberField
          id={`obj-index-${index}`}
          value={row.index}
          onChange={(event) => handleUpdateField(index, 'index', event.target.value)}
          aria-label={`Objective ${index + 1} Index`}
        />
      </div>
      <div className="flex flex-col gap-1">
        <label htmlFor={`obj-type-${index}`} className="text-label font-medium text-text-muted">Type</label>
        <SelectField
          id={`obj-type-${index}`}
          value={row.type}
          options={OBJECTIVE_TYPE_OPTIONS}
          onValueChange={(val) => handleUpdateField(index, 'type', val)}
          aria-label={`Objective ${index + 1} Type`}
        />
      </div>
      <div className="flex flex-col gap-1">
        <label htmlFor={`obj-objectId-${index}`} className="text-label font-medium text-text-muted">ObjectID</label>
        <NumberField
          id={`obj-objectId-${index}`}
          value={row.objectId}
          onChange={(event) => handleUpdateField(index, 'objectId', event.target.value)}
          aria-label={`Objective ${index + 1} ObjectID`}
        />
      </div>
      <div className="flex flex-col gap-1 sm:col-span-2">
        <label htmlFor={`obj-amount-${index}`} className="text-label font-medium text-text-muted">Amount</label>
        <NumberField
          id={`obj-amount-${index}`}
          value={row.amount}
          onChange={(event) => handleUpdateField(index, 'amount', event.target.value)}
          aria-label={`Objective ${index + 1} Amount`}
        />
      </div>
      <div className="flex flex-col gap-1 sm:col-span-2">
        <label htmlFor={`obj-flags-${index}`} className="text-label font-medium text-text-muted">Flags</label>
        <NumberField
          id={`obj-flags-${index}`}
          value={row.flags}
          onChange={(event) => handleUpdateField(index, 'flags', event.target.value)}
          aria-label={`Objective ${index + 1} Flags`}
        />
      </div>
      <div className="flex flex-col gap-1 sm:col-span-3">
        <label htmlFor={`obj-desc-${index}`} className="text-label font-medium text-text-muted">Description</label>
        <TextField
          id={`obj-desc-${index}`}
          value={row.description}
          onChange={(event) => handleUpdateField(index, 'description', event.target.value)}
          aria-label={`Objective ${index + 1} Description`}
        />
      </div>
    </div>
  )
}
