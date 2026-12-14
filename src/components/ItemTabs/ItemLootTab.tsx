import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import {
  CreatureRepeatableTabShell,
  RepeatableCardHeader
} from '#/components/CreatureTabs/CreatureRepeatableTabShell'
import { useCreatureRows } from '#/components/CreatureTabs/use-creature-rows'
import { ItemEntryField } from '#/components/ItemEntryField'
import { NumberField } from '#/components/NumberField'
import { ReferenceEntryField } from '#/components/ReferenceEntryField'
import { SelectField } from '#/components/SelectField'
import { TextField } from '#/components/TextField'
import { getEngineSpec } from '#/engines'
import { useActiveConnection } from '#/state/connection'
import { useRegisterSubTabDirty } from '#/state/editor-dirty'
import { cn } from '#/utils/cn'
import {
  emptyLootRow,
  invalidLootRows,
  lootBatchStatements,
  lootFullSyncStatements,
  lootSelectSql,
  mapLootRow,
  type LootRow,
  type LootTable
} from '#/utils/item-loot-sql'

export const LOOT_QUEST_REQUIRED_OPTIONS = [
  { value: '0', label: '0 - Não' },
  { value: '1', label: '1 - Sim' }
] as const

export const LOOT_MODE_OPTIONS = [
  { value: '1', label: '1 - Default' },
  { value: '2', label: '2 - Mode 2' },
  { value: '4', label: '4 - Mode 4' },
  { value: '8', label: '8 - Mode 8' },
  { value: '16', label: '16 - Mode 16' },
  { value: '32', label: '32 - Mode 32' }
] as const

export type ItemLootTabEntry = {
  value: number | null
  onChange?: (value: number | null) => void
  label?: string
}

export function ItemLootTab({
  entry,
  title,
  description,
  emptyMessage,
  feedback,
  editor = 'item',
  editableEntry = false,
  className
}: {
  entry: ItemLootTabEntry
  title: string
  description: string
  emptyMessage?: string
  feedback: LootTable
  editor?: 'item' | 'quest' | 'creature' | 'gameobject'
  editableEntry?: boolean
  className?: string
}) {
  const { t } = useTranslation()
  const activeConnection = useActiveConnection()
  const engine = activeConnection.engine ?? ''
  const hasComment = getEngineSpec(engine)?.features?.lootHasComment ?? true
  const isCmangos = engine.startsWith('cmangos-')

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

  const producer = entry.value === null ? '' : String(entry.value)
  const [entryState, setEntryState] = useState(producer)
  const [lastSynced, setLastSynced] = useState(producer)
  if (producer !== lastSynced) {
    setLastSynced(producer)
    if (entryState === lastSynced) setEntryState(producer)
  }

  const entryNum = entryState.trim() === '' ? null : Number(entryState)

  const tab = useCreatureRows<LootRow>(entryNum, {
    query: lootSelectSql(feedback, 'Entry', hasComment, engine),
    mapRow: mapLootRow,
    validate: invalidLootRows,
    buildStatements: (id, rows) => lootFullSyncStatements(id, rows, feedback, 'Entry', hasComment, engine),
    buildBatchStatements: (id, baseline, current) => lootBatchStatements(id, baseline, current, feedback, 'Entry', hasComment, engine),
    feedbackLabel: feedback,
    dirtyScope: { editor, tabId: `loot:${feedback}:${title}` },
    createRow: () => emptyLootRow()
  })

  useRegisterSubTabDirty(editor, `loot:${feedback}:${title}`, tab.dirty)

  return (
    <div className={cn('flex h-full min-h-0 flex-col', className)}>
      {editableEntry && (
        <div className="flex flex-wrap items-end gap-3 border-b border-(--input-border-color) bg-card px-4 py-3">
          <div className="w-44">
            <label htmlFor={`loot-entry-${feedback}`} className="mb-1 block text-body font-medium text-text-muted">
              {entry.label ?? 'Entry ID'}
            </label>
            <NumberField
              id={`loot-entry-${feedback}`}
              value={entryState}
              onChange={(event) => {
                const raw = event.target.value
                setEntryState(raw)
                const parsed = raw.trim() === '' ? null : Number(raw)
                entry.onChange?.(parsed !== null && Number.isFinite(parsed) ? parsed : null)
              }}
              min={0}
              className="h-10"
              aria-label={entry.label ?? 'Entry ID'}
              placeholder="ID"
            />
          </div>
          <p className="max-w-md pb-2 text-[11.5px] leading-snug text-text-secondary">
            {description}
          </p>
        </div>
      )}
      <div className="min-h-0 flex-1">
        <CreatureRepeatableTabShell
          title={title}
          description={description}
          emptyMessage={emptyMessage ?? t('entityTabs.item.loot.emptyMessage', { table: feedback })}
          addLabel={t('entityTabs.creature.lootStyle.addDrop')}
          creatureEntry={entryNum}
          nullMessage={{
            title: t('entityTabs.item.loot.nullTitle', { table: feedback }),
            description: t('entityTabs.item.loot.nullDesc')
          }}
          rows={tab.rows}
          loading={tab.loading}
          error={tab.error}
          onAddRow={tab.addRow}
          onDeleteRow={tab.deleteRow}
          onReorderRows={tab.reorderRows}
          onRetry={tab.retry}
          renderRow={(row, index) => {
            const rowId = row._id
            const n = index + 1
            return (
              <div className="flex flex-col gap-2.5 rounded-lg border border-line bg-(--input-background) p-3 pr-10">
                <RepeatableCardHeader
                  label={t('entityTabs.creature.lootStyle.dropLabel', { n })}
                  onDuplicate={() => tab.duplicateRow(rowId)}
                />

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
      </div>
    </div>
  )
}
