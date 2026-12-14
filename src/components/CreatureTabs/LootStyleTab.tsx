import { useTranslation } from 'react-i18next'

import { ReactComponent as CopyIcon } from '#/assets/copy.svg'
import { ReactComponent as PlusIcon } from '#/assets/plus.svg'
import { ItemEntryField } from '#/components/ItemEntryField'
import { NumberField } from '#/components/NumberField'
import { ReferenceEntryField } from '#/components/ReferenceEntryField'
import { RepeatableGroup } from '#/components/RepeatableGroup'
import { SelectField } from '#/components/SelectField'
import { TextField } from '#/components/TextField'
import { Tooltip } from '#/components/Tooltip'
import { getEngineSpec } from '#/engines'
import { useActiveConnection } from '#/state/connection'
import {
  emptyLootRow,
  invalidLootRows,
  lootBatchStatements,
  lootFullSyncStatements,
  lootSelectSql,
  mapLootRow,
  type LootRow,
  type LootTable as ItemLootTable
} from '#/utils/item-loot-sql'

import { EntityTabEmptySelection, EntityTabError } from './CreatureTabShell'
import { useCreatureRows } from './use-creature-rows'

type LootTable = 'creature_loot_template' | 'pickpocketing_loot_template' | 'skinning_loot_template'

const TABLE_NAMES: Record<'loot' | 'pickpocket' | 'skin', LootTable> = {
  loot: 'creature_loot_template',
  pickpocket: 'pickpocketing_loot_template',
  skin: 'skinning_loot_template'
}

export function LootStyleTab({ creatureEntry, variant }: { creatureEntry: number | null, variant: 'loot' | 'pickpocket' | 'skin' }) {
  const { t } = useTranslation()
  const tableName = TABLE_NAMES[variant]
  const activeConnection = useActiveConnection()
  const engine = activeConnection.engine ?? ''
  const hasComment = getEngineSpec(engine)?.features?.lootHasComment ?? true
  const isCmangos = engine.startsWith('cmangos-')
  const tableKey = tableName as unknown as ItemLootTable

  const questReqOptions = [
    { value: '0', label: t('entityTabs.common.lootQuestNo') },
    { value: '1', label: t('entityTabs.common.lootQuestYes') }
  ]
  const lootModeOptions = [
    { value: '1', label: `1 - ${t('entityTabs.creature.lootStyle.lootModes.default.label')}` },
    { value: '2', label: `2 - ${t('entityTabs.creature.lootStyle.lootModes.hardMode1.label')}` },
    { value: '4', label: `4 - ${t('entityTabs.creature.lootStyle.lootModes.hardMode2.label')}` },
    { value: '8', label: `8 - ${t('entityTabs.creature.lootStyle.lootModes.hardMode3.label')}` },
    { value: '16', label: `16 - ${t('entityTabs.creature.lootStyle.lootModes.hardMode4.label')}` },
    { value: '32768', label: `32768 - ${t('entityTabs.creature.lootStyle.lootModes.junkFish.label')}` }
  ]

  const tab = useCreatureRows<LootRow>(creatureEntry, {
    query: lootSelectSql(tableKey, 'Entry', hasComment, engine),
    mapRow: mapLootRow,
    validate: (rows) => invalidLootRows(rows),
    buildStatements: (entry, rows) => lootFullSyncStatements(entry, rows, tableKey, 'Entry', hasComment, engine),
    buildBatchStatements: (entry, baseline, current) => lootBatchStatements(entry, baseline, current, tableKey, 'Entry', hasComment, engine),
    feedbackLabel: tableName,
    dirtyScope: { editor: 'creature', tabId: tableName },
    createRow: () => emptyLootRow()
  })

  if (creatureEntry === null) {
    return (
      <EntityTabEmptySelection
        title={t('entityTabs.common.selectCreatureTitle')}
        description={t('entityTabs.common.selectCreatureDesc')}
      />
    )
  }

  return (
    <div className="flex flex-col gap-3 p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h3 className="text-[15px] font-semibold text-(--color-workbench-foreground)">
              {tableName}
            </h3>
            {tab.rows.length > 0 && (
              <span className="rounded-full bg-surface-elevated px-2 py-0.5 font-mono text-caption text-text-muted tabular-nums">
                {tab.rows.length}
              </span>
            )}
          </div>
          <p className="mt-0.5 text-label text-text-secondary">
            {t(`entityTabs.creature.lootStyle.${variant}.description`)}
          </p>
        </div>
      </div>

      {tab.loading && (
        <p className="py-6 text-center text-body text-text-muted">
          {t('entityTabs.common.loadingTable', { title: tableName })}
        </p>
      )}

      {!tab.loading && tab.error && (
        <EntityTabError title={tableName} error={tab.error} onRetry={tab.retry} />
      )}

      {!tab.loading && !tab.error && tab.rows.length === 0 && (
        <div className="flex flex-col items-center justify-center gap-3 rounded-lg border border-dashed border-line bg-(--input-background)/40 px-4 py-8 text-center">
          <p className="max-w-md text-body text-text-muted">
            {t(`entityTabs.creature.lootStyle.${variant}.empty`)}
          </p>
          <button
            type="button"
            onClick={tab.addRow}
            className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-md border border-dashed border-line px-3 text-label font-medium text-fg-secondary transition-colors outline-none hover:border-accent/50 hover:text-accent focus-visible:ring-2 focus-visible:ring-accent/40"
          >
            <PlusIcon className="size-3.5" aria-hidden="true" />
            {t('entityTabs.creature.lootStyle.addDrop')}
          </button>
        </div>
      )}

      {!tab.loading && !tab.error && tab.rows.length > 0 && (
        <RepeatableGroup
          count={tab.rows.length}
          max={500}
          addLabel={t('entityTabs.creature.lootStyle.addDrop')}
          removeLabel={(index) => t('entityTabs.creature.lootStyle.removeDrop', { n: index + 1 })}
          reorderLabel={(index) => t('entityTabs.creature.lootStyle.reorderDrop', { n: index + 1 })}
          onAdd={tab.addRow}
          onReorder={tab.reorderRows}
          onRemove={(index) => {
            const target = tab.rows[index]
            if (target) tab.deleteRow(target._id)
          }}
          showRemove={() => true}
          renderRow={(index) => {
            const row = tab.rows[index]
            if (!row) return null
            const rowId = row._id
            const n = index + 1

            return (
              <div className="flex flex-col gap-2.5 rounded-lg border border-line bg-(--input-background) p-3 pr-10">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-caption font-medium text-text-muted tabular-nums">
                    {t('entityTabs.creature.lootStyle.dropLabel', { n })}
                  </span>
                  <Tooltip.Root>
                    <Tooltip.Trigger asChild>
                      <button
                        type="button"
                        onClick={() => tab.duplicateRow(rowId)}
                        aria-label={t('entityTabs.creature.lootStyle.duplicateDrop')}
                        className="flex h-6 cursor-pointer items-center gap-1 rounded px-1.5 text-caption text-fg-secondary transition-colors outline-none hover:bg-surface-elevated hover:text-fg focus-visible:ring-2 focus-visible:ring-accent/40"
                      >
                        <CopyIcon className="size-3.5" aria-hidden="true" />
                        <span>{t('entityTabs.creature.lootStyle.duplicateDrop')}</span>
                      </button>
                    </Tooltip.Trigger>
                    <Tooltip.Content side="top">
                      {t('entityTabs.creature.lootStyle.duplicateDrop')}
                    </Tooltip.Content>
                  </Tooltip.Root>
                </div>

                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-12">
                  <div className="col-span-2 flex flex-col gap-1 sm:col-span-4">
                    <span className="text-caption font-medium text-text-muted">
                      {t('entityTabs.creature.lootStyle.fields.item')}
                    </span>
                    <ItemEntryField
                      value={row.Item}
                      onChange={(value) => tab.updateField(rowId, 'Item', value)}
                      ariaLabel={`${t('entityTabs.creature.lootStyle.fields.item')} ${n}`}
                    />
                  </div>

                  <div className="col-span-2 flex flex-col gap-1 sm:col-span-4">
                    <span className="text-caption font-medium text-text-muted">
                      {t('entityTabs.creature.lootStyle.fields.reference')}
                    </span>
                    <ReferenceEntryField
                      value={row.Reference}
                      onChange={(value) => tab.updateField(rowId, 'Reference', value)}
                      ariaLabel={`${t('entityTabs.creature.lootStyle.fields.reference')} ${n}`}
                    />
                  </div>

                  <div className="col-span-1 flex flex-col gap-1 sm:col-span-2">
                    <span className="text-caption font-medium text-text-muted">
                      {t('entityTabs.creature.lootStyle.fields.chance')}
                    </span>
                    <NumberField
                      value={row.Chance}
                      onChange={(event) => tab.updateField(rowId, 'Chance', event.target.value)}
                      step={0.1}
                      min={0}
                      aria-label={`${t('entityTabs.creature.lootStyle.fields.chance')} ${n}`}
                    />
                  </div>

                  <div className="col-span-1 flex flex-col gap-1 sm:col-span-1">
                    <span className="text-caption font-medium text-text-muted">
                      {t('entityTabs.creature.lootStyle.fields.minCount')}
                    </span>
                    <NumberField
                      value={row.MinCount}
                      onChange={(event) => tab.updateField(rowId, 'MinCount', event.target.value)}
                      min={1}
                      aria-label={`${t('entityTabs.creature.lootStyle.fields.minCount')} ${n}`}
                    />
                  </div>

                  <div className="col-span-1 flex flex-col gap-1 sm:col-span-1">
                    <span className="text-caption font-medium text-text-muted">
                      {t('entityTabs.creature.lootStyle.fields.maxCount')}
                    </span>
                    <NumberField
                      value={row.MaxCount}
                      onChange={(event) => tab.updateField(rowId, 'MaxCount', event.target.value)}
                      min={1}
                      aria-label={`${t('entityTabs.creature.lootStyle.fields.maxCount')} ${n}`}
                    />
                  </div>

                  <div className="col-span-1 flex flex-col gap-1 sm:col-span-3">
                    <span className="text-caption font-medium text-text-muted">
                      {t('entityTabs.creature.lootStyle.fields.questRequired')}
                    </span>
                    <SelectField
                      value={row.QuestRequired}
                      onValueChange={(value) => tab.updateField(rowId, 'QuestRequired', value)}
                      options={questReqOptions}
                      aria-label={`${t('entityTabs.creature.lootStyle.fields.questRequired')} ${n}`}
                    />
                  </div>

                  {!isCmangos && (
                    <div className="col-span-1 flex flex-col gap-1 sm:col-span-3">
                      <span className="text-caption font-medium text-text-muted">
                        {t('entityTabs.creature.lootStyle.fields.lootMode')}
                      </span>
                      <SelectField
                        value={row.LootMode}
                        onValueChange={(value) => tab.updateField(rowId, 'LootMode', value)}
                        options={lootModeOptions.some((opt) => opt.value === row.LootMode) || !row.LootMode
                          ? lootModeOptions
                          : [...lootModeOptions, { value: row.LootMode, label: `${row.LootMode} - ${t('entityTabs.common.lootModeValue', { value: row.LootMode })}` }]}
                        aria-label={`${t('entityTabs.creature.lootStyle.fields.lootMode')} ${n}`}
                      />
                    </div>
                  )}

                  <div className="col-span-1 flex flex-col gap-1 sm:col-span-2">
                    <span className="text-caption font-medium text-text-muted">
                      {t('entityTabs.creature.lootStyle.fields.groupId')}
                    </span>
                    <NumberField
                      value={row.GroupId}
                      onChange={(event) => tab.updateField(rowId, 'GroupId', event.target.value)}
                      min={0}
                      aria-label={`${t('entityTabs.creature.lootStyle.fields.groupId')} ${n}`}
                    />
                  </div>

                  {hasComment && (
                    <div className="col-span-2 flex flex-col gap-1 sm:col-span-4">
                      <span className="text-caption font-medium text-text-muted">
                        {t('entityTabs.creature.lootStyle.fields.comment')}
                      </span>
                      <TextField
                        value={row.Comment}
                        onChange={(event) => tab.updateField(rowId, 'Comment', event.target.value)}
                        placeholder={t('entityTabs.creature.lootStyle.fields.commentPlaceholder')}
                        aria-label={`${t('entityTabs.creature.lootStyle.fields.comment')} ${n}`}
                      />
                    </div>
                  )}
                </div>
              </div>
            )
          }}
        />
      )}
    </div>
  )
}
