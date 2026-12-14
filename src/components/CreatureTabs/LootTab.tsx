import { useTranslation } from 'react-i18next'

import { CreatureTabShell, type CreatureColumn } from './CreatureTabShell'
import { useCreatureRows } from './use-creature-rows'
import { DEFAULT_ENGINE, normalizeEngine } from '#/engines'
import { useActiveConnection } from '#/state/connection'
import {
  creatureLootFullSyncStatements,
  creatureLootSelectSql,
  emptyLootRow,
  invalidLootRows,
  mapLootRow,
  type CreatureLootRow
} from '#/utils/creature-loot-sql'

export function LootTab({ creatureEntry }: { creatureEntry: number | null }) {
  const { t } = useTranslation()
  const activeConnection = useActiveConnection()
  const engine = normalizeEngine(activeConnection.engine ?? DEFAULT_ENGINE)
  const questReqOptions = [
    { value: '0', label: t('entityTabs.common.lootQuestNo') },
    { value: '1', label: t('entityTabs.common.lootQuestYes') }
  ]
  const lootModeOptions = [
    { value: '1', label: t('entityTabs.common.lootModeDefault') },
    { value: '2', label: t('entityTabs.common.lootModeValue', { value: 2 }) },
    { value: '4', label: t('entityTabs.common.lootModeValue', { value: 4 }) },
    { value: '8', label: t('entityTabs.common.lootModeValue', { value: 8 }) },
    { value: '16', label: t('entityTabs.common.lootModeValue', { value: 16 }) },
    { value: '32', label: t('entityTabs.common.lootModeValue', { value: 32 }) }
  ]
  const columns: ReadonlyArray<CreatureColumn> = [
    { key: 'Item', label: 'Item', field: 'item', widthClass: 'w-40' },
    { key: 'Reference', label: 'Reference', field: 'reference', widthClass: 'w-40' },
    { key: 'Chance', label: 'Chance', widthClass: 'w-20', step: 0.1 },
    { key: 'QuestRequired', label: 'QuestReq', field: 'select', options: questReqOptions, widthClass: 'w-28' },
    { key: 'LootMode', label: 'LootMode', field: 'select', options: lootModeOptions, widthClass: 'w-32' },
    { key: 'GroupId', label: 'GroupId', widthClass: 'w-16' },
    { key: 'MinCount', label: 'MinCount', widthClass: 'w-16' },
    { key: 'MaxCount', label: 'MaxCount', widthClass: 'w-16' },
    { key: 'Comment', label: 'Comment', widthClass: 'w-48', field: 'text' }
  ]
  const tab = useCreatureRows<CreatureLootRow>(creatureEntry, {
    query: creatureLootSelectSql('creature_loot_template', engine),
    mapRow: mapLootRow,
    validate: (rows) => invalidLootRows(rows),
    buildStatements: (id, rows) => creatureLootFullSyncStatements(id, rows, 'creature_loot_template', engine),
    feedbackLabel: 'creature_loot_template',
    dirtyScope: { editor: 'creature' },
    createRow: () => emptyLootRow()
  })

  return (
    <CreatureTabShell
      title="creature_loot_template"
      description={t('entityTabs.creature.lootStyle.loot.description')}
      emptyMessage={t('entityTabs.creature.lootStyle.loot.empty')}
      tableLabel={t('entityTabs.creature.lootStyle.tableLabel', { title: 'creature_loot_template' })}
      creatureEntry={creatureEntry}
      columns={columns}
      rows={tab.rows}
      loading={tab.loading}
      saving={tab.saving}
      error={tab.error}
      dirty={tab.dirty}
      sql={tab.sql}
      onField={tab.updateField}
      onAddRow={tab.addRow}
      onDuplicateRow={tab.duplicateRow}
      onDeleteRow={tab.deleteRow}
      onSave={() => void tab.save()}
      onRetry={tab.retry}
    />
  )
}
