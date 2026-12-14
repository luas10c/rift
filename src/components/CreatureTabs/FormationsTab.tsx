import { useTranslation } from 'react-i18next'

import { CreatureTabShell, type CreatureColumn } from './CreatureTabShell'
import { useCreatureRows } from './use-creature-rows'
import {
  formationsFullSyncStatements,
  formationsSelectSql,
  invalidFormationRows,
  mapFormationRow,
  type CreatureFormationRow
} from '#/utils/creature-formations-sql'

const COLUMNS: ReadonlyArray<CreatureColumn> = [
  { key: 'leaderGUID', label: 'leaderGUID', widthClass: 'w-28', min: 1 },
  { key: 'memberGUID', label: 'memberGUID', widthClass: 'w-28', min: 1 },
  { key: 'dist', label: 'dist', widthClass: 'w-24', step: 0.1, min: 0 },
  { key: 'angle', label: 'angle', widthClass: 'w-24', step: 0.01 },
  { key: 'groupAI', label: 'groupAI', widthClass: 'w-24', min: 0 },
  { key: 'point_1', label: 'point_1', widthClass: 'w-24', min: 0 },
  { key: 'point_2', label: 'point_2', widthClass: 'w-24', min: 0 }
]

export function FormationsTab({
  creatureEntry,
  engine = 'azerothcore-335a'
}: {
  creatureEntry: number | null
  engine?: string
}) {
  const { t } = useTranslation()
  const tab = useCreatureRows<CreatureFormationRow>(creatureEntry, {
    query: formationsSelectSql(engine),
    mapRow: mapFormationRow,
    validate: (rows) => invalidFormationRows(rows),
    buildStatements: (entry, rows) => formationsFullSyncStatements(entry, rows, engine),
    feedbackLabel: 'creature_formations',
    dirtyScope: { editor: 'creature' },
    createRow: (rows) => {
      const firstLeader = rows[0]?.leaderGUID ?? ''
      return {
        leaderGUID: firstLeader || '0',
        memberGUID: '0',
        dist: '5',
        angle: '0',
        groupAI: '2',
        point_1: '0',
        point_2: '0'
      }
    }
  })

  return (
    <CreatureTabShell
      title="creature_formations"
      description={t('entityTabs.creature.formations.description')}
      emptyMessage={t('entityTabs.creature.formations.emptyMessage')}
      tableLabel={t('entityTabs.creature.formations.tableLabel')}
      creatureEntry={creatureEntry}
      columns={COLUMNS}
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
