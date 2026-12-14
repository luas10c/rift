import { useTranslation } from 'react-i18next'

import { FactionField } from '#/components/FactionField'
import { NumberField } from '#/components/NumberField'
import {
  REPUTATION_SELECT_SQL,
  invalidReputationRows,
  mapReputationRow,
  reputationFullSyncStatements,
  type CreatureReputationRow
} from '#/utils/creature-reputation-sql'

import { CreatureRepeatableTabShell, RepeatableCardHeader } from './CreatureRepeatableTabShell'
import { useCreatureRows } from './use-creature-rows'

export function ReputationTab({ creatureEntry }: { creatureEntry: number | null }) {
  const { t } = useTranslation()
  const tab = useCreatureRows<CreatureReputationRow>(creatureEntry, {
    query: REPUTATION_SELECT_SQL,
    mapRow: mapReputationRow,
    validate: (rows) => invalidReputationRows(rows),
    buildStatements: reputationFullSyncStatements,
    feedbackLabel: 'creature_onkill_reputation',
    dirtyScope: { editor: 'creature' },
    createRow: () => ({
      RewOnKillRepFaction1: '0',
      RewOnKillRepFaction2: '0',
      RewOnKillRepValue1: '0',
      MaxStanding1: '0',
      IsTeamAward1: '0',
      RewOnKillRepValue2: '0',
      MaxStanding2: '0',
      IsTeamAward2: '0',
      TeamDependent: '0'
    })
  })

  return (
    <CreatureRepeatableTabShell
      title="creature_onkill_reputation"
      description={t('entityTabs.creature.reputation.description')}
      emptyMessage=""
      addLabel={t('entityTabs.creature.repeatable.reputation.add')}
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
            <RepeatableCardHeader label={t('entityTabs.creature.repeatable.reputation.cardLabel')} />

            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-12">
              <div className="col-span-1 flex flex-col gap-1 sm:col-span-3">
                <span className="text-caption font-medium text-text-muted">
                  {t('entityTabs.creature.repeatable.reputation.fields.faction1')}
                </span>
                <FactionField
                  value={row.RewOnKillRepFaction1}
                  onChange={(value) => tab.updateField(id, 'RewOnKillRepFaction1', value)}
                  mode="reputation"
                  ariaLabel={t('entityTabs.creature.repeatable.reputation.fields.faction1')}
                />
              </div>

              <div className="col-span-1 flex flex-col gap-1 sm:col-span-3">
                <span className="text-caption font-medium text-text-muted">
                  {t('entityTabs.creature.repeatable.reputation.fields.value1')}
                </span>
                <NumberField
                  value={row.RewOnKillRepValue1}
                  onChange={(e) => tab.updateField(id, 'RewOnKillRepValue1', e.target.value)}
                  step={0.1}
                  aria-label={t('entityTabs.creature.repeatable.reputation.fields.value1')}
                />
              </div>

              <div className="col-span-1 flex flex-col gap-1 sm:col-span-3">
                <span className="text-caption font-medium text-text-muted">
                  {t('entityTabs.creature.repeatable.reputation.fields.maxStanding1')}
                </span>
                <NumberField
                  value={row.MaxStanding1}
                  onChange={(e) => tab.updateField(id, 'MaxStanding1', e.target.value)}
                  min={0}
                  aria-label={t('entityTabs.creature.repeatable.reputation.fields.maxStanding1')}
                />
              </div>

              <div className="col-span-1 flex flex-col gap-1 sm:col-span-3">
                <span className="text-caption font-medium text-text-muted">
                  {t('entityTabs.creature.repeatable.reputation.fields.isTeamAward1')}
                </span>
                <NumberField
                  value={row.IsTeamAward1}
                  onChange={(e) => tab.updateField(id, 'IsTeamAward1', e.target.value)}
                  min={0}
                  aria-label={t('entityTabs.creature.repeatable.reputation.fields.isTeamAward1')}
                />
              </div>

              <div className="col-span-1 flex flex-col gap-1 sm:col-span-3">
                <span className="text-caption font-medium text-text-muted">
                  {t('entityTabs.creature.repeatable.reputation.fields.faction2')}
                </span>
                <FactionField
                  value={row.RewOnKillRepFaction2}
                  onChange={(value) => tab.updateField(id, 'RewOnKillRepFaction2', value)}
                  mode="reputation"
                  ariaLabel={t('entityTabs.creature.repeatable.reputation.fields.faction2')}
                />
              </div>

              <div className="col-span-1 flex flex-col gap-1 sm:col-span-3">
                <span className="text-caption font-medium text-text-muted">
                  {t('entityTabs.creature.repeatable.reputation.fields.value2')}
                </span>
                <NumberField
                  value={row.RewOnKillRepValue2}
                  onChange={(e) => tab.updateField(id, 'RewOnKillRepValue2', e.target.value)}
                  step={0.1}
                  aria-label={t('entityTabs.creature.repeatable.reputation.fields.value2')}
                />
              </div>

              <div className="col-span-1 flex flex-col gap-1 sm:col-span-3">
                <span className="text-caption font-medium text-text-muted">
                  {t('entityTabs.creature.repeatable.reputation.fields.maxStanding2')}
                </span>
                <NumberField
                  value={row.MaxStanding2}
                  onChange={(e) => tab.updateField(id, 'MaxStanding2', e.target.value)}
                  min={0}
                  aria-label={t('entityTabs.creature.repeatable.reputation.fields.maxStanding2')}
                />
              </div>

              <div className="col-span-1 flex flex-col gap-1 sm:col-span-3">
                <span className="text-caption font-medium text-text-muted">
                  {t('entityTabs.creature.repeatable.reputation.fields.isTeamAward2')}
                </span>
                <NumberField
                  value={row.IsTeamAward2}
                  onChange={(e) => tab.updateField(id, 'IsTeamAward2', e.target.value)}
                  min={0}
                  aria-label={t('entityTabs.creature.repeatable.reputation.fields.isTeamAward2')}
                />
              </div>

              <div className="col-span-2 flex flex-col gap-1 sm:col-span-4">
                <span className="text-caption font-medium text-text-muted">
                  {t('entityTabs.creature.repeatable.reputation.fields.teamDependent')}
                </span>
                <NumberField
                  value={row.TeamDependent}
                  onChange={(e) => tab.updateField(id, 'TeamDependent', e.target.value)}
                  min={0}
                  aria-label={t('entityTabs.creature.repeatable.reputation.fields.teamDependent')}
                />
              </div>
            </div>
          </div>
        )
      }}
    />
  )
}
