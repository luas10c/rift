import { useTranslation } from 'react-i18next'

import { CreatureTabShell, type CreatureColumn } from '#/components/CreatureTabs/CreatureTabShell'
import { useCreatureRows } from '#/components/CreatureTabs/use-creature-rows'
import { useRegisterSubTabDirty } from '#/state/editor-dirty'
import {
  GO_TEMPLATE_ADDON_SELECT_SQL,
  goTemplateAddonFullSyncStatements,
  invalidGoAddonRows,
  mapGoTemplateAddonRow,
  type GameObjectTemplateAddonRow
} from '#/utils/gameobject-addon-sql'

export function GOTemplateAddonTab({ gameobjectEntry }: { gameobjectEntry: number | null }) {
  const { t } = useTranslation()
  const columns: ReadonlyArray<CreatureColumn> = [
    { key: 'faction', label: t('templateFields.faction'), widthClass: 'w-24', min: 0 },
    { key: 'flags', label: t('templateFields.flags'), widthClass: 'w-24', min: 0 },
    { key: 'mingold', label: t('templateFields.mingold'), widthClass: 'w-24', min: 0 },
    { key: 'maxgold', label: t('templateFields.maxgold'), widthClass: 'w-24', min: 0 },
    { key: 'artkit0', label: 'Artkit0', widthClass: 'w-20', min: 0 },
    { key: 'artkit1', label: 'Artkit1', widthClass: 'w-20', min: 0 },
    { key: 'artkit2', label: 'Artkit2', widthClass: 'w-20', min: 0 },
    { key: 'artkit3', label: 'Artkit3', widthClass: 'w-20', min: 0 }
  ]
  const tab = useCreatureRows<GameObjectTemplateAddonRow>(gameobjectEntry, {
    query: GO_TEMPLATE_ADDON_SELECT_SQL,
    mapRow: mapGoTemplateAddonRow,
    validate: (rows) => invalidGoAddonRows(rows),
    buildStatements: goTemplateAddonFullSyncStatements,
    feedbackLabel: 'gameobject_template_addon',
    dirtyScope: { editor: 'gameobject', tabId: 'template_addon' },
    createRow: () => ({
      entry: '',
      faction: '0',
      flags: '0',
      mingold: '0',
      maxgold: '0',
      artkit0: '0',
      artkit1: '0',
      artkit2: '0',
      artkit3: '0'
    })
  })

  useRegisterSubTabDirty('gameobject', 'template_addon', tab.dirty)

  return (
    <CreatureTabShell
      title="gameobject_template_addon"
      description={t('entityTabs.gameobject.templateAddon.description')}
      emptyMessage=""
      nullMessage={{
        title: t('entityTabs.gameobject.templateAddon.nullTitle'),
        description: t('entityTabs.gameobject.templateAddon.nullDesc')
      }}
      tableLabel={t('entityTabs.gameobject.templateAddon.tableLabel')}
      creatureEntry={gameobjectEntry}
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
      singleRow
    />
  )
}
