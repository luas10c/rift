import { useTranslation } from 'react-i18next'

import { NumberField } from '#/components/NumberField'
import {
  MODEL_SELECT_SQL,
  creatureModelFullSyncStatements,
  emptyModelRow,
  invalidModelRows,
  mapModelRow,
  nextFreeIdx,
  type CreatureModelRow
} from '#/utils/creature-model-sql'

import { CreatureRepeatableTabShell, RepeatableCardHeader } from './CreatureRepeatableTabShell'
import { useCreatureRows } from './use-creature-rows'

export function CreatureModelTab({ creatureEntry }: { creatureEntry: number | null }) {
  const { t } = useTranslation()
  const tab = useCreatureRows<CreatureModelRow>(creatureEntry, {
    query: MODEL_SELECT_SQL,
    mapRow: mapModelRow,
    validate: (rows) => invalidModelRows(rows),
    buildStatements: creatureModelFullSyncStatements,
    feedbackLabel: 'creature_template_model',
    dirtyScope: { editor: 'creature' },
    createRow: (rows) => emptyModelRow(nextFreeIdx(rows))
  })

  return (
    <CreatureRepeatableTabShell
      title="creature_template_model"
      description={t('entityTabs.creature.model.description')}
      emptyMessage={t('entityTabs.creature.model.emptyMessage')}
      addLabel={t('entityTabs.creature.repeatable.model.add')}
      creatureEntry={creatureEntry}
      rows={tab.rows}
      loading={tab.loading}
      error={tab.error}
      onAddRow={tab.addRow}
      onDeleteRow={tab.deleteRow}
      onReorderRows={(from, to) => tab.reorderRows(from, to, 'Idx')}
      onRetry={tab.retry}
      renderRow={(row, index) => {
        const n = index + 1
        const id = row._id
        return (
          <div className="flex flex-col gap-2.5 rounded-lg border border-line bg-(--input-background) p-3 pr-10">
            <RepeatableCardHeader
              label={t('entityTabs.creature.repeatable.model.cardLabel', { n })}
              onDuplicate={() => tab.duplicateRow(id)}
            />

            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-12">
              <div className="col-span-1 flex flex-col gap-1 sm:col-span-2">
                <span className="text-caption font-medium text-text-muted">
                  {t('entityTabs.creature.repeatable.model.fields.idx')}
                </span>
                <NumberField
                  value={row.Idx}
                  onChange={(e) => tab.updateField(id, 'Idx', e.target.value)}
                  min={0}
                  aria-label={`${t('entityTabs.creature.repeatable.model.fields.idx')} ${n}`}
                />
              </div>

              <div className="col-span-1 flex flex-col gap-1 sm:col-span-3">
                <span className="text-caption font-medium text-text-muted">
                  {t('entityTabs.creature.repeatable.model.fields.displayId')}
                </span>
                <NumberField
                  value={row.CreatureDisplayID}
                  onChange={(e) => tab.updateField(id, 'CreatureDisplayID', e.target.value)}
                  min={1}
                  aria-label={`${t('entityTabs.creature.repeatable.model.fields.displayId')} ${n}`}
                />
              </div>

              <div className="col-span-1 flex flex-col gap-1 sm:col-span-2">
                <span className="text-caption font-medium text-text-muted">
                  {t('entityTabs.creature.repeatable.model.fields.scale')}
                </span>
                <NumberField
                  value={row.DisplayScale}
                  onChange={(e) => tab.updateField(id, 'DisplayScale', e.target.value)}
                  step={0.1}
                  min={0}
                  aria-label={`${t('entityTabs.creature.repeatable.model.fields.scale')} ${n}`}
                />
              </div>

              <div className="col-span-1 flex flex-col gap-1 sm:col-span-2">
                <span className="text-caption font-medium text-text-muted">
                  {t('entityTabs.creature.repeatable.model.fields.probability')}
                </span>
                <NumberField
                  value={row.Probability}
                  onChange={(e) => tab.updateField(id, 'Probability', e.target.value)}
                  step={1}
                  min={0}
                  aria-label={`${t('entityTabs.creature.repeatable.model.fields.probability')} ${n}`}
                />
              </div>

              <div className="col-span-2 flex flex-col gap-1 sm:col-span-3">
                <span className="text-caption font-medium text-text-muted">
                  {t('entityTabs.creature.repeatable.model.fields.verifiedBuild')}
                </span>
                <NumberField
                  value={row.VerifiedBuild}
                  onChange={(e) => tab.updateField(id, 'VerifiedBuild', e.target.value)}
                  aria-label={`${t('entityTabs.creature.repeatable.model.fields.verifiedBuild')} ${n}`}
                />
              </div>
            </div>
          </div>
        )
      }}
    />
  )
}
