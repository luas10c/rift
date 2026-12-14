import { useTranslation } from 'react-i18next'

import { ExtendedCostField } from '#/components/ExtendedCostField'
import { ItemEntryField } from '#/components/ItemEntryField'
import { NumberField } from '#/components/NumberField'
import { SelectField } from '#/components/SelectField'
import { getEngineSpec } from '#/engines'
import { useActiveConnection } from '#/state/connection'
import type { ConditionScope } from '#/utils/conditions-sql'
import {
  invalidVendorRows,
  mapVendorRow,
  nextVendorSlot,
  npcVendorFullSyncStatements,
  vendorSelectSql,
  type NpcVendorRow
} from '#/utils/npc-vendor-sql'

import { CreatureRepeatableTabShell, RepeatableCardHeader } from './CreatureRepeatableTabShell'
import { useCreatureRows } from './use-creature-rows'

const VENDOR_TYPE_OPTIONS = [
  { value: '1', label: '1 - Item' },
  { value: '2', label: '2 - Currency' }
] as const

export function VendorTab({
  creatureEntry,
  onOpenConditions
}: {
  creatureEntry: number | null
  onOpenConditions?: (scope: ConditionScope) => void
}) {
  const { t } = useTranslation()
  const activeConnection = useActiveConnection()
  const engine = activeConnection.engine ?? ''
  const hasType = getEngineSpec(engine)?.features?.vendorHasType ?? false
  const isCmangos = engine.startsWith('cmangos-')

  const tab = useCreatureRows<NpcVendorRow>(creatureEntry, {
    query: vendorSelectSql(hasType, engine),
    mapRow: mapVendorRow,
    validate: (rows) => invalidVendorRows(rows),
    buildStatements: (id, rows) => npcVendorFullSyncStatements(id, rows, hasType, engine),
    feedbackLabel: 'npc_vendor',
    dirtyScope: { editor: 'creature' },
    createRow: (rows) => ({
      slot: String(nextVendorSlot(rows)),
      item: '',
      maxcount: '0',
      incrtime: '0',
      ExtendedCost: '0',
      ...(hasType ? { type: '1' } : {})
    })
  })

  const itemIds = creatureEntry
    ? Array.from(new Set(
        tab.rows
          .map((row) => Number(row.item))
          .filter((id) => Number.isInteger(id) && id > 0)
      ))
    : []

  return (
    <CreatureRepeatableTabShell
      title="npc_vendor"
      description={t('entityTabs.creature.vendor.description')}
      emptyMessage={t('entityTabs.creature.vendor.emptyMessage')}
      addLabel={t('entityTabs.creature.repeatable.vendor.add')}
      creatureEntry={creatureEntry}
      rows={tab.rows}
      loading={tab.loading}
      saving={tab.saving}
      error={tab.error}
      dirty={tab.dirty}
      onAddRow={tab.addRow}
      onDeleteRow={tab.deleteRow}
      onReorderRows={(from, to) => tab.reorderRows(from, to, isCmangos ? undefined : 'slot')}
      onSave={() => void tab.save()}
      onRetry={tab.retry}
      renderRow={(row, index) => {
        const n = index + 1
        const id = row._id
        return (
          <div className="flex flex-col gap-2.5 rounded-lg border border-line bg-(--input-background) p-3 pr-10">
            <RepeatableCardHeader
              label={t('entityTabs.creature.repeatable.vendor.cardLabel', { n })}
              onDuplicate={() => tab.duplicateRow(id)}
            />

            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-12">
              {!isCmangos && (
                <div className="col-span-1 flex flex-col gap-1 sm:col-span-2">
                  <span className="text-caption font-medium text-text-muted">
                    {t('entityTabs.creature.repeatable.vendor.fields.slot')}
                  </span>
                  <NumberField
                    value={row.slot}
                    onChange={(e) => tab.updateField(id, 'slot', e.target.value)}
                    min={0}
                    aria-label={`${t('entityTabs.creature.repeatable.vendor.fields.slot')} ${n}`}
                  />
                </div>
              )}

              <div className={isCmangos ? 'col-span-2 flex flex-col gap-1 sm:col-span-6' : 'col-span-2 flex flex-col gap-1 sm:col-span-4'}>
                <span className="text-caption font-medium text-text-muted">
                  {t('entityTabs.creature.repeatable.vendor.fields.item')}
                </span>
                <ItemEntryField
                  value={row.item}
                  onChange={(value) => tab.updateField(id, 'item', value)}
                  ariaLabel={`${t('entityTabs.creature.repeatable.vendor.fields.item')} ${n}`}
                />
              </div>

              <div className="col-span-1 flex flex-col gap-1 sm:col-span-2">
                <span className="text-caption font-medium text-text-muted">
                  {t('entityTabs.creature.repeatable.vendor.fields.maxCount')}
                </span>
                <NumberField
                  value={row.maxcount}
                  onChange={(e) => tab.updateField(id, 'maxcount', e.target.value)}
                  min={0}
                  aria-label={`${t('entityTabs.creature.repeatable.vendor.fields.maxCount')} ${n}`}
                />
              </div>

              <div className="col-span-1 flex flex-col gap-1 sm:col-span-2">
                <span className="text-caption font-medium text-text-muted">
                  {t('entityTabs.creature.repeatable.vendor.fields.incrTime')}
                </span>
                <NumberField
                  value={row.incrtime}
                  onChange={(e) => tab.updateField(id, 'incrtime', e.target.value)}
                  min={0}
                  aria-label={`${t('entityTabs.creature.repeatable.vendor.fields.incrTime')} ${n}`}
                />
              </div>

              <div className="col-span-2 flex flex-col gap-1 sm:col-span-3">
                <span className="text-caption font-medium text-text-muted">
                  {t('entityTabs.creature.repeatable.vendor.fields.extendedCost')}
                </span>
                <ExtendedCostField
                  value={row.ExtendedCost}
                  onChange={(value) => tab.updateField(id, 'ExtendedCost', value)}
                  ariaLabel={`${t('entityTabs.creature.repeatable.vendor.fields.extendedCost')} ${n}`}
                />
              </div>

              {hasType && (
                <div className="col-span-1 flex flex-col gap-1 sm:col-span-3">
                  <span className="text-caption font-medium text-text-muted">
                    {t('entityTabs.creature.repeatable.vendor.fields.type')}
                  </span>
                  <SelectField
                    value={row.type ?? '1'}
                    onValueChange={(value) => tab.updateField(id, 'type', value)}
                    options={[...VENDOR_TYPE_OPTIONS]}
                    aria-label={`${t('entityTabs.creature.repeatable.vendor.fields.type')} ${n}`}
                  />
                </div>
              )}
            </div>
          </div>
        )
      }}
      footer={onOpenConditions && creatureEntry !== null && itemIds.length > 0
        ? (
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <span className="text-label text-text-muted">{t('entityTabs.creature.vendor.itemConditionsLabel')}</span>
              {itemIds.slice(0, 12).map((itemId) => (
                <button
                  key={itemId}
                  type="button"
                  onClick={() => onOpenConditions({
                    sourceType: 23,
                    sourceGroup: creatureEntry,
                    sourceEntry: itemId,
                    sourceId: 0
                  })}
                  className="rounded-md border border-(--input-border-color) bg-(--input-background) px-2.5 py-1 text-label font-medium text-text-muted transition-colors hover:border-accent/45 hover:text-accent"
                >
                  {t('entityTabs.creature.vendor.itemConditionsButton', { id: itemId })}
                </button>
              ))}
            </div>
          )
        : undefined}
    />
  )
}
