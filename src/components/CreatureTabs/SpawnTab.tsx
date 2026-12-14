import { useTranslation } from 'react-i18next'

import { NumberField } from '#/components/NumberField'
import { TextField } from '#/components/TextField'
import { getEngineSpec } from '#/engines'
import {
  invalidSpawnRows,
  mapSpawnRow,
  nextSpawnGuid,
  spawnFullSyncStatements,
  spawnSelectSql,
  type CreatureSpawnRow
} from '#/utils/creature-spawn-sql'

import { CreatureRepeatableTabShell, RepeatableCardHeader } from './CreatureRepeatableTabShell'
import { useCreatureRows } from './use-creature-rows'

export function SpawnTab({
  creatureEntry,
  engine = 'azerothcore-335a'
}: {
  creatureEntry: number | null
  engine?: string
}) {
  const { t } = useTranslation()
  const spawnCaps = getEngineSpec(engine)?.features?.creatureSpawn
  const hasZoneArea = spawnCaps?.hasZoneArea ?? true
  const hasScriptName = spawnCaps?.hasScriptName ?? true

  const tab = useCreatureRows<CreatureSpawnRow>(creatureEntry, {
    query: spawnSelectSql(engine),
    mapRow: mapSpawnRow,
    validate: (rows) => invalidSpawnRows(rows),
    buildStatements: (entry, rows) => spawnFullSyncStatements(entry, rows, engine),
    feedbackLabel: 'creature',
    dirtyScope: { editor: 'creature' },
    createRow: (rows) => ({
      guid: nextSpawnGuid(rows),
      id1: '',
      map: '0',
      zoneId: '0',
      areaId: '0',
      equipment_id: '0',
      spawnMask: '1',
      phaseMask: '1',
      spawndist: '0',
      wander_distance: '0',
      modelid: '0',
      npcflag: '0',
      unit_flags: '0',
      dynamicflags: '0',
      position_x: '0',
      position_y: '0',
      position_z: '0',
      orientation: '0',
      spawntimesecs: '120',
      currentwaypoint: '0',
      curhealth: '1',
      curmana: '0',
      MovementType: '0',
      ScriptName: ''
    })
  })

  return (
    <CreatureRepeatableTabShell
      title="creature"
      description={t('entityTabs.creature.spawn.description')}
      emptyMessage={t('entityTabs.creature.spawn.emptyMessage')}
      addLabel={t('entityTabs.creature.repeatable.spawn.add')}
      creatureEntry={creatureEntry}
      rows={tab.rows}
      loading={tab.loading}
      saving={tab.saving}
      error={tab.error}
      dirty={tab.dirty}
      onAddRow={tab.addRow}
      onDeleteRow={tab.deleteRow}
      onReorderRows={tab.reorderRows}
      onSave={() => void tab.save()}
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
                  {t('entityTabs.creature.repeatable.spawn.fields.movementType')}
                </span>
                <NumberField
                  value={row.MovementType}
                  onChange={(e) => tab.updateField(id, 'MovementType', e.target.value)}
                  min={0}
                  aria-label={`${t('entityTabs.creature.repeatable.spawn.fields.movementType')} ${n}`}
                />
              </div>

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

              <div className="col-span-1 flex flex-col gap-1 sm:col-span-2">
                <span className="text-caption font-medium text-text-muted">
                  {t('entityTabs.creature.repeatable.spawn.fields.equipmentId')}
                </span>
                <NumberField
                  value={row.equipment_id}
                  onChange={(e) => tab.updateField(id, 'equipment_id', e.target.value)}
                  aria-label={`${t('entityTabs.creature.repeatable.spawn.fields.equipmentId')} ${n}`}
                />
              </div>

              <div className="col-span-1 flex flex-col gap-1 sm:col-span-2">
                <span className="text-caption font-medium text-text-muted">
                  {t('entityTabs.creature.repeatable.spawn.fields.waypoint')}
                </span>
                <NumberField
                  value={row.currentwaypoint}
                  onChange={(e) => tab.updateField(id, 'currentwaypoint', e.target.value)}
                  min={0}
                  aria-label={`${t('entityTabs.creature.repeatable.spawn.fields.waypoint')} ${n}`}
                />
              </div>

              {hasScriptName && (
                <div className="col-span-2 flex flex-col gap-1 sm:col-span-8">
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
