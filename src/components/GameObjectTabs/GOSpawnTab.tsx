import { useTranslation } from 'react-i18next'

import {
  CreatureRepeatableTabShell,
  RepeatableCardHeader
} from '#/components/CreatureTabs/CreatureRepeatableTabShell'
import { useCreatureRows } from '#/components/CreatureTabs/use-creature-rows'
import { NumberField } from '#/components/NumberField'
import { SelectField } from '#/components/SelectField'
import { TextField } from '#/components/TextField'
import { DEFAULT_ENGINE, getEngineSpec, normalizeEngine } from '#/engines'
import { useActiveConnection } from '#/state/connection'
import {
  goSpawnSelectSql,
  invalidSpawnRows,
  mapSpawnRow,
  nextSpawnGuid,
  spawnFullSyncStatements,
  type GameObjectSpawnRow
} from '#/utils/gameobject-spawn-sql'

export function GOSpawnTab({ gameobjectEntry }: { gameobjectEntry: number | null }) {
  const { t } = useTranslation()
  const activeConnection = useActiveConnection()
  const engine = normalizeEngine(activeConnection.engine ?? DEFAULT_ENGINE)
  const spawnCaps = getEngineSpec(engine)?.features?.gameobjectSpawn
  const hasZoneArea = spawnCaps?.hasZoneArea ?? true
  const hasPhaseMask = spawnCaps?.hasPhaseMask ?? true
  const hasScriptName = spawnCaps?.hasScriptName ?? true

  const stateOptions = [
    { value: '0', label: t('entityTabs.gameobject.spawn.states.active') },
    { value: '1', label: t('entityTabs.gameobject.spawn.states.ready') },
    { value: '2', label: t('entityTabs.gameobject.spawn.states.activeAlt') }
  ]

  const tab = useCreatureRows<GameObjectSpawnRow>(gameobjectEntry, {
    query: goSpawnSelectSql(engine),
    mapRow: mapSpawnRow,
    validate: (rows) => invalidSpawnRows(rows),
    buildStatements: (entry, rows) => spawnFullSyncStatements(entry, rows, engine),
    feedbackLabel: 'gameobject',
    dirtyScope: { editor: 'gameobject' },
    createRow: (rows) => ({
      guid: nextSpawnGuid(rows),
      id: '',
      map: '0',
      zoneId: '0',
      areaId: '0',
      spawnMask: '1',
      phaseMask: '1',
      position_x: '0',
      position_y: '0',
      position_z: '0',
      orientation: '0',
      rotation0: '0',
      rotation1: '0',
      rotation2: '0',
      rotation3: '0',
      spawntimesecs: '300',
      animprogress: '100',
      state: '0',
      ScriptName: '',
      VerifiedBuild: '0'
    })
  })

  return (
    <CreatureRepeatableTabShell
      title="gameobject"
      description={t('entityTabs.gameobject.spawn.description')}
      emptyMessage={t('entityTabs.gameobject.spawn.emptyMessage')}
      addLabel={t('entityTabs.creature.repeatable.spawn.add')}
      creatureEntry={gameobjectEntry}
      nullMessage={{
        title: t('entityTabs.gameobject.spawn.nullTitle'),
        description: t('entityTabs.gameobject.spawn.nullDesc')
      }}
      rows={tab.rows}
      loading={tab.loading}
      error={tab.error}
      onAddRow={tab.addRow}
      onDeleteRow={tab.deleteRow}
      onReorderRows={tab.reorderRows}
      onRetry={tab.retry}
      renderRow={(row, index) => {
        const n = index + 1
        const id = row._id
        return (
          <div className="flex flex-col gap-2.5 rounded-lg border border-line bg-(--input-background) p-3 pr-10">
            <RepeatableCardHeader
              label={t('entityTabs.creature.repeatable.spawn.cardLabel', { n })}
              onDuplicate={() => tab.duplicateRow(id)}
            />

            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-12">
              <div className="col-span-1 flex flex-col gap-1 sm:col-span-2">
                <span className="text-caption font-medium text-text-muted">
                  {t('entityTabs.creature.repeatable.spawn.fields.guid')}
                </span>
                <NumberField
                  value={row.guid}
                  onChange={(e) => tab.updateField(id, 'guid', e.target.value)}
                  min={1}
                  aria-label={`${t('entityTabs.creature.repeatable.spawn.fields.guid')} ${n}`}
                />
              </div>

              <div className="col-span-1 flex flex-col gap-1 sm:col-span-2">
                <span className="text-caption font-medium text-text-muted">
                  {t('entityTabs.creature.repeatable.spawn.fields.map')}
                </span>
                <NumberField
                  value={row.map}
                  onChange={(e) => tab.updateField(id, 'map', e.target.value)}
                  min={0}
                  aria-label={`${t('entityTabs.creature.repeatable.spawn.fields.map')} ${n}`}
                />
              </div>

              {hasZoneArea && (
                <>
                  <div className="col-span-1 flex flex-col gap-1 sm:col-span-2">
                    <span className="text-caption font-medium text-text-muted">
                      {t('entityTabs.creature.repeatable.spawn.fields.zoneId')}
                    </span>
                    <NumberField
                      value={row.zoneId}
                      onChange={(e) => tab.updateField(id, 'zoneId', e.target.value)}
                      min={0}
                      aria-label={`${t('entityTabs.creature.repeatable.spawn.fields.zoneId')} ${n}`}
                    />
                  </div>

                  <div className="col-span-1 flex flex-col gap-1 sm:col-span-2">
                    <span className="text-caption font-medium text-text-muted">
                      {t('entityTabs.creature.repeatable.spawn.fields.areaId')}
                    </span>
                    <NumberField
                      value={row.areaId}
                      onChange={(e) => tab.updateField(id, 'areaId', e.target.value)}
                      min={0}
                      aria-label={`${t('entityTabs.creature.repeatable.spawn.fields.areaId')} ${n}`}
                    />
                  </div>
                </>
              )}

              <div className="col-span-1 flex flex-col gap-1 sm:col-span-2">
                <span className="text-caption font-medium text-text-muted">
                  {t('entityTabs.gameobject.spawn.fields.spawnMask')}
                </span>
                <NumberField
                  value={row.spawnMask}
                  onChange={(e) => tab.updateField(id, 'spawnMask', e.target.value)}
                  min={0}
                  aria-label={`${t('entityTabs.gameobject.spawn.fields.spawnMask')} ${n}`}
                />
              </div>

              {hasPhaseMask && (
                <div className="col-span-1 flex flex-col gap-1 sm:col-span-2">
                  <span className="text-caption font-medium text-text-muted">
                    {t('entityTabs.gameobject.spawn.fields.phaseMask')}
                  </span>
                  <NumberField
                    value={row.phaseMask}
                    onChange={(e) => tab.updateField(id, 'phaseMask', e.target.value)}
                    min={0}
                    aria-label={`${t('entityTabs.gameobject.spawn.fields.phaseMask')} ${n}`}
                  />
                </div>
              )}

              <div className="col-span-1 flex flex-col gap-1 sm:col-span-3">
                <span className="text-caption font-medium text-text-muted">
                  {t('entityTabs.creature.repeatable.spawn.fields.posX')}
                </span>
                <NumberField
                  value={row.position_x}
                  onChange={(e) => tab.updateField(id, 'position_x', e.target.value)}
                  step={0.1}
                  aria-label={`${t('entityTabs.creature.repeatable.spawn.fields.posX')} ${n}`}
                />
              </div>

              <div className="col-span-1 flex flex-col gap-1 sm:col-span-3">
                <span className="text-caption font-medium text-text-muted">
                  {t('entityTabs.creature.repeatable.spawn.fields.posY')}
                </span>
                <NumberField
                  value={row.position_y}
                  onChange={(e) => tab.updateField(id, 'position_y', e.target.value)}
                  step={0.1}
                  aria-label={`${t('entityTabs.creature.repeatable.spawn.fields.posY')} ${n}`}
                />
              </div>

              <div className="col-span-1 flex flex-col gap-1 sm:col-span-3">
                <span className="text-caption font-medium text-text-muted">
                  {t('entityTabs.creature.repeatable.spawn.fields.posZ')}
                </span>
                <NumberField
                  value={row.position_z}
                  onChange={(e) => tab.updateField(id, 'position_z', e.target.value)}
                  step={0.1}
                  aria-label={`${t('entityTabs.creature.repeatable.spawn.fields.posZ')} ${n}`}
                />
              </div>

              <div className="col-span-1 flex flex-col gap-1 sm:col-span-3">
                <span className="text-caption font-medium text-text-muted">
                  {t('entityTabs.creature.repeatable.spawn.fields.orientation')}
                </span>
                <NumberField
                  value={row.orientation}
                  onChange={(e) => tab.updateField(id, 'orientation', e.target.value)}
                  step={0.01}
                  aria-label={`${t('entityTabs.creature.repeatable.spawn.fields.orientation')} ${n}`}
                />
              </div>

              <div className="col-span-1 flex flex-col gap-1 sm:col-span-3">
                <span className="text-caption font-medium text-text-muted">
                  {t('entityTabs.gameobject.spawn.fields.rotation', { n: 0 })}
                </span>
                <NumberField
                  value={row.rotation0}
                  onChange={(e) => tab.updateField(id, 'rotation0', e.target.value)}
                  step={0.01}
                  aria-label={`${t('entityTabs.gameobject.spawn.fields.rotation', { n: 0 })} ${n}`}
                />
              </div>

              <div className="col-span-1 flex flex-col gap-1 sm:col-span-3">
                <span className="text-caption font-medium text-text-muted">
                  {t('entityTabs.gameobject.spawn.fields.rotation', { n: 1 })}
                </span>
                <NumberField
                  value={row.rotation1}
                  onChange={(e) => tab.updateField(id, 'rotation1', e.target.value)}
                  step={0.01}
                  aria-label={`${t('entityTabs.gameobject.spawn.fields.rotation', { n: 1 })} ${n}`}
                />
              </div>

              <div className="col-span-1 flex flex-col gap-1 sm:col-span-3">
                <span className="text-caption font-medium text-text-muted">
                  {t('entityTabs.gameobject.spawn.fields.rotation', { n: 2 })}
                </span>
                <NumberField
                  value={row.rotation2}
                  onChange={(e) => tab.updateField(id, 'rotation2', e.target.value)}
                  step={0.01}
                  aria-label={`${t('entityTabs.gameobject.spawn.fields.rotation', { n: 2 })} ${n}`}
                />
              </div>

              <div className="col-span-1 flex flex-col gap-1 sm:col-span-3">
                <span className="text-caption font-medium text-text-muted">
                  {t('entityTabs.gameobject.spawn.fields.rotation', { n: 3 })}
                </span>
                <NumberField
                  value={row.rotation3}
                  onChange={(e) => tab.updateField(id, 'rotation3', e.target.value)}
                  step={0.01}
                  aria-label={`${t('entityTabs.gameobject.spawn.fields.rotation', { n: 3 })} ${n}`}
                />
              </div>

              <div className="col-span-1 flex flex-col gap-1 sm:col-span-2">
                <span className="text-caption font-medium text-text-muted">
                  {t('entityTabs.creature.repeatable.spawn.fields.respawn')}
                </span>
                <NumberField
                  value={row.spawntimesecs}
                  onChange={(e) => tab.updateField(id, 'spawntimesecs', e.target.value)}
                  min={0}
                  aria-label={`${t('entityTabs.creature.repeatable.spawn.fields.respawn')} ${n}`}
                />
              </div>

              <div className="col-span-1 flex flex-col gap-1 sm:col-span-2">
                <span className="text-caption font-medium text-text-muted">
                  {t('entityTabs.gameobject.spawn.fields.animProgress')}
                </span>
                <NumberField
                  value={row.animprogress}
                  onChange={(e) => tab.updateField(id, 'animprogress', e.target.value)}
                  min={0}
                  aria-label={`${t('entityTabs.gameobject.spawn.fields.animProgress')} ${n}`}
                />
              </div>

              <div className="col-span-2 flex flex-col gap-1 sm:col-span-3">
                <span className="text-caption font-medium text-text-muted">
                  {t('entityTabs.gameobject.spawn.fields.state')}
                </span>
                <SelectField
                  value={row.state}
                  onValueChange={(value) => tab.updateField(id, 'state', value)}
                  options={stateOptions}
                  aria-label={`${t('entityTabs.gameobject.spawn.fields.state')} ${n}`}
                />
              </div>

              {hasScriptName && (
                <div className="col-span-2 flex flex-col gap-1 sm:col-span-5">
                  <span className="text-caption font-medium text-text-muted">
                    {t('entityTabs.creature.repeatable.spawn.fields.scriptName')}
                  </span>
                  <TextField
                    value={row.ScriptName}
                    onChange={(e) => tab.updateField(id, 'ScriptName', e.target.value)}
                    aria-label={`${t('entityTabs.creature.repeatable.spawn.fields.scriptName')} ${n}`}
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
