import { useTranslation } from 'react-i18next'

import { ItemEntryField } from '#/components/ItemEntryField'
import { NumberField } from '#/components/NumberField'
import { DEFAULT_ENGINE, normalizeEngine } from '#/engines'
import { useActiveConnection } from '#/state/connection'
import {
  equipFullSyncStatements,
  equipSelectSql,
  invalidEquipRows,
  mapEquipRow,
  nextEquipSetId,
  type CreatureEquipRow
} from '#/utils/creature-equip-sql'

import { CreatureRepeatableTabShell, RepeatableCardHeader } from './CreatureRepeatableTabShell'
import { useCreatureRows } from './use-creature-rows'

export function EquipTab({ creatureEntry }: { creatureEntry: number | null }) {
  const { t } = useTranslation()
  const activeConnection = useActiveConnection()
  const engine = normalizeEngine(activeConnection.engine ?? DEFAULT_ENGINE)
  const isLegacy = engine === 'skyfire-548' || engine.startsWith('cmangos-')
  const isCmangos = engine.startsWith('cmangos-')

  const tab = useCreatureRows<CreatureEquipRow>(creatureEntry, {
    query: equipSelectSql(engine),
    mapRow: mapEquipRow,
    validate: (rows) => invalidEquipRows(rows),
    buildStatements: (entry, rows) => equipFullSyncStatements(entry, rows, engine),
    feedbackLabel: 'creature_equip_template',
    dirtyScope: { editor: 'creature' },
    createRow: (rows) => ({
      CreatureID: '',
      ID: nextEquipSetId(rows),
      ItemID1: '0',
      ItemID2: '0',
      ItemID3: '0',
      VerifiedBuild: ''
    })
  })

  return (
    <CreatureRepeatableTabShell
      title="creature_equip_template"
      description={t('entityTabs.creature.equip.description')}
      emptyMessage={t('entityTabs.creature.equip.emptyMessage')}
      addLabel={t('entityTabs.creature.repeatable.equip.add')}
      creatureEntry={creatureEntry}
      rows={tab.rows}
      loading={tab.loading}
      saving={tab.saving}
      error={tab.error}
      dirty={tab.dirty}
      singleRow={isCmangos}
      onAddRow={tab.addRow}
      onDeleteRow={tab.deleteRow}
      onReorderRows={isCmangos ? undefined : tab.reorderRows}
      onSave={() => void tab.save()}
      onRetry={tab.retry}
      renderRow={(row, index) => {
        const n = index + 1
        const id = row._id
        return (
          <div className="flex flex-col gap-2.5 rounded-lg border border-line bg-(--input-background) p-3 pr-10">
            <RepeatableCardHeader
              label={t('entityTabs.creature.repeatable.equip.cardLabel', { n })}
              onDuplicate={isCmangos ? undefined : () => tab.duplicateRow(id)}
            />

            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-12">
              {!isCmangos && (
                <div className="col-span-1 flex flex-col gap-1 sm:col-span-2">
                  <span className="text-caption font-medium text-text-muted">
                    {t('entityTabs.creature.repeatable.equip.fields.id')}
                  </span>
                  <NumberField
                    value={row.ID}
                    onChange={(e) => tab.updateField(id, 'ID', e.target.value)}
                    min={1}
                    aria-label={`${t('entityTabs.creature.repeatable.equip.fields.id')} ${n}`}
                  />
                </div>
              )}

              <div className="col-span-2 flex flex-col gap-1 sm:col-span-3">
                <span className="text-caption font-medium text-text-muted">
                  {t('entityTabs.creature.repeatable.equip.fields.mainHand')}
                </span>
                <ItemEntryField
                  value={row.ItemID1}
                  onChange={(value) => tab.updateField(id, 'ItemID1', value)}
                  ariaLabel={`${t('entityTabs.creature.repeatable.equip.fields.mainHand')} ${n}`}
                />
              </div>

              <div className="col-span-2 flex flex-col gap-1 sm:col-span-3">
                <span className="text-caption font-medium text-text-muted">
                  {t('entityTabs.creature.repeatable.equip.fields.offHand')}
                </span>
                <ItemEntryField
                  value={row.ItemID2}
                  onChange={(value) => tab.updateField(id, 'ItemID2', value)}
                  ariaLabel={`${t('entityTabs.creature.repeatable.equip.fields.offHand')} ${n}`}
                />
              </div>

              <div className="col-span-2 flex flex-col gap-1 sm:col-span-2">
                <span className="text-caption font-medium text-text-muted">
                  {t('entityTabs.creature.repeatable.equip.fields.ranged')}
                </span>
                <ItemEntryField
                  value={row.ItemID3}
                  onChange={(value) => tab.updateField(id, 'ItemID3', value)}
                  ariaLabel={`${t('entityTabs.creature.repeatable.equip.fields.ranged')} ${n}`}
                />
              </div>

              {!isLegacy && (
                <div className="col-span-1 flex flex-col gap-1 sm:col-span-2">
                  <span className="text-caption font-medium text-text-muted">
                    {t('entityTabs.creature.repeatable.equip.fields.verifiedBuild')}
                  </span>
                  <NumberField
                    value={row.VerifiedBuild}
                    onChange={(e) => tab.updateField(id, 'VerifiedBuild', e.target.value)}
                    aria-label={`${t('entityTabs.creature.repeatable.equip.fields.verifiedBuild')} ${n}`}
                  />
                </div>
              )}
            </div>
          </div>
        )
      }}
    />
  )
}
