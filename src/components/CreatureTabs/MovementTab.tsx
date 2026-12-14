import { useTranslation } from 'react-i18next'

import { NumberField } from '#/components/NumberField'
import {
  MOVEMENT_SELECT_SQL,
  invalidMovementRows,
  mapMovementRow,
  movementFullSyncStatements,
  type CreatureMovementRow
} from '#/utils/creature-movement-sql'

import { CreatureRepeatableTabShell, RepeatableCardHeader } from './CreatureRepeatableTabShell'
import { useCreatureRows } from './use-creature-rows'

export function MovementTab({ creatureEntry }: { creatureEntry: number | null }) {
  const { t } = useTranslation()
  const tab = useCreatureRows<CreatureMovementRow>(creatureEntry, {
    query: MOVEMENT_SELECT_SQL,
    mapRow: mapMovementRow,
    validate: (rows) => invalidMovementRows(rows),
    buildStatements: movementFullSyncStatements,
    feedbackLabel: 'creature_template_movement',
    dirtyScope: { editor: 'creature' },
    createRow: () => ({
      Ground: '4',
      Swim: '8',
      Flight: '8',
      Rooted: '0',
      Chase: '0',
      Random: '0',
      InteractionPauseTimer: '0'
    })
  })

  return (
    <CreatureRepeatableTabShell
      title="creature_template_movement"
      description={t('entityTabs.creature.movement.description')}
      emptyMessage=""
      addLabel={t('entityTabs.creature.repeatable.movement.add')}
      creatureEntry={creatureEntry}
      rows={tab.rows}
      loading={tab.loading}
      error={tab.error}
      singleRow
      onAddRow={tab.addRow}
      onDeleteRow={tab.deleteRow}
      onRetry={tab.retry}
      renderRow={(row) => {
        const id = row._id
        return (
          <div className="flex flex-col gap-2.5 rounded-lg border border-line bg-(--input-background) p-3 pr-10">
            <RepeatableCardHeader label={t('entityTabs.creature.repeatable.movement.cardLabel')} />

            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-12">
              <div className="col-span-1 flex flex-col gap-1 sm:col-span-3">
                <span className="text-caption font-medium text-text-muted">
                  {t('entityTabs.creature.repeatable.movement.fields.ground')}
                </span>
                <NumberField
                  value={row.Ground}
                  onChange={(e) => tab.updateField(id, 'Ground', e.target.value)}
                  min={0}
                  aria-label={t('entityTabs.creature.repeatable.movement.fields.ground')}
                />
              </div>

              <div className="col-span-1 flex flex-col gap-1 sm:col-span-3">
                <span className="text-caption font-medium text-text-muted">
                  {t('entityTabs.creature.repeatable.movement.fields.swim')}
                </span>
                <NumberField
                  value={row.Swim}
                  onChange={(e) => tab.updateField(id, 'Swim', e.target.value)}
                  min={0}
                  aria-label={t('entityTabs.creature.repeatable.movement.fields.swim')}
                />
              </div>

              <div className="col-span-1 flex flex-col gap-1 sm:col-span-3">
                <span className="text-caption font-medium text-text-muted">
                  {t('entityTabs.creature.repeatable.movement.fields.flight')}
                </span>
                <NumberField
                  value={row.Flight}
                  onChange={(e) => tab.updateField(id, 'Flight', e.target.value)}
                  min={0}
                  aria-label={t('entityTabs.creature.repeatable.movement.fields.flight')}
                />
              </div>

              <div className="col-span-1 flex flex-col gap-1 sm:col-span-3">
                <span className="text-caption font-medium text-text-muted">
                  {t('entityTabs.creature.repeatable.movement.fields.rooted')}
                </span>
                <NumberField
                  value={row.Rooted}
                  onChange={(e) => tab.updateField(id, 'Rooted', e.target.value)}
                  min={0}
                  aria-label={t('entityTabs.creature.repeatable.movement.fields.rooted')}
                />
              </div>

              <div className="col-span-1 flex flex-col gap-1 sm:col-span-4">
                <span className="text-caption font-medium text-text-muted">
                  {t('entityTabs.creature.repeatable.movement.fields.chase')}
                </span>
                <NumberField
                  value={row.Chase}
                  onChange={(e) => tab.updateField(id, 'Chase', e.target.value)}
                  min={0}
                  aria-label={t('entityTabs.creature.repeatable.movement.fields.chase')}
                />
              </div>

              <div className="col-span-1 flex flex-col gap-1 sm:col-span-4">
                <span className="text-caption font-medium text-text-muted">
                  {t('entityTabs.creature.repeatable.movement.fields.random')}
                </span>
                <NumberField
                  value={row.Random}
                  onChange={(e) => tab.updateField(id, 'Random', e.target.value)}
                  min={0}
                  aria-label={t('entityTabs.creature.repeatable.movement.fields.random')}
                />
              </div>

              <div className="col-span-2 flex flex-col gap-1 sm:col-span-4">
                <span className="text-caption font-medium text-text-muted">
                  {t('entityTabs.creature.repeatable.movement.fields.pauseTimer')}
                </span>
                <NumberField
                  value={row.InteractionPauseTimer}
                  onChange={(e) => tab.updateField(id, 'InteractionPauseTimer', e.target.value)}
                  min={0}
                  aria-label={t('entityTabs.creature.repeatable.movement.fields.pauseTimer')}
                />
              </div>
            </div>
          </div>
        )
      }}
    />
  )
}
