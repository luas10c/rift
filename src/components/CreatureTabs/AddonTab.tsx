import { useTranslation } from 'react-i18next'

import { NumberField } from '#/components/NumberField'
import { TextField } from '#/components/TextField'
import { getEngineSpec } from '#/engines'
import {
  addonFullSyncStatements,
  addonSelectSql,
  invalidAddonRows,
  isTrinitySplitAddon,
  mapAddonRow,
  type CreatureAddonRow
} from '#/utils/creature-addon-sql'

import { CreatureRepeatableTabShell, RepeatableCardHeader } from './CreatureRepeatableTabShell'
import { useCreatureRows } from './use-creature-rows'

export function AddonTab({
  creatureEntry,
  engine = 'azerothcore-335a',
  onOpenWaypointPath
}: {
  creatureEntry: number | null
  engine?: string
  onOpenWaypointPath?: (pathId: number) => void
}) {
  const { t } = useTranslation()
  const isTrinity = isTrinitySplitAddon(engine)
  const isCmangos = engine.startsWith('cmangos-')
  const hasVisibility = getEngineSpec(engine)?.features?.creatureAddonHasVisibility ?? true

  const tab = useCreatureRows<CreatureAddonRow>(creatureEntry, {
    query: addonSelectSql(engine),
    mapRow: (row) => mapAddonRow(row, engine),
    validate: (rows) => invalidAddonRows(rows, engine),
    buildStatements: (entry, rows) => addonFullSyncStatements(entry, rows, engine),
    feedbackLabel: 'creature_addon',
    dirtyScope: { editor: 'creature' },
    createRow: (rows) => {
      const next = rows.reduce((acc, row) => Math.max(acc, Number(row.guid) || 0), 0) + 1
      return {
        guid: String(next),
        path_id: '0',
        mount: '0',
        ...(isTrinity
          ? {
              MountCreatureID: '0',
              StandState: '0',
              AnimTier: '0',
              VisFlags: '0',
              SheathState: '1',
              PvPFlags: '0'
            }
          : {}),
        bytes1: '0',
        bytes2: '0',
        emote: '0',
        visibilityDistanceType: '0',
        auras: ''
      }
    }
  })

  const pathIds = Array.from(new Set(
    tab.rows
      .map((row) => Number(row.path_id))
      .filter((id) => Number.isInteger(id) && id > 0)
  ))

  return (
    <CreatureRepeatableTabShell
      title="creature_addon"
      description={t('entityTabs.creature.addon.description')}
      emptyMessage={t('entityTabs.creature.addon.emptyMessage')}
      addLabel={t('entityTabs.creature.repeatable.addon.add')}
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
              label={t('entityTabs.creature.repeatable.addon.cardLabel', { n })}
              onDuplicate={() => tab.duplicateRow(id)}
            />

            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-12">
              <div className="col-span-1 flex flex-col gap-1 sm:col-span-3">
                <span className="text-caption font-medium text-text-muted">
                  {t('entityTabs.creature.repeatable.addon.fields.guid')}
                </span>
                <NumberField
                  value={row.guid}
                  onChange={(e) => tab.updateField(id, 'guid', e.target.value)}
                  min={1}
                  aria-label={`${t('entityTabs.creature.repeatable.addon.fields.guid')} ${n}`}
                />
              </div>

              {!isCmangos && (
                <div className="col-span-1 flex flex-col gap-1 sm:col-span-3">
                  <span className="text-caption font-medium text-text-muted">
                    {t('entityTabs.creature.repeatable.addon.fields.pathId')}
                  </span>
                  <NumberField
                    value={row.path_id}
                    onChange={(e) => tab.updateField(id, 'path_id', e.target.value)}
                    min={0}
                    aria-label={`${t('entityTabs.creature.repeatable.addon.fields.pathId')} ${n}`}
                  />
                </div>
              )}

              <div className="col-span-1 flex flex-col gap-1 sm:col-span-3">
                <span className="text-caption font-medium text-text-muted">
                  {t('entityTabs.creature.repeatable.addon.fields.mount')}
                </span>
                <NumberField
                  value={row.mount}
                  onChange={(e) => tab.updateField(id, 'mount', e.target.value)}
                  min={0}
                  aria-label={`${t('entityTabs.creature.repeatable.addon.fields.mount')} ${n}`}
                />
              </div>

              <div className="col-span-1 flex flex-col gap-1 sm:col-span-3">
                <span className="text-caption font-medium text-text-muted">
                  {t('entityTabs.creature.repeatable.addon.fields.emote')}
                </span>
                <NumberField
                  value={row.emote}
                  onChange={(e) => tab.updateField(id, 'emote', e.target.value)}
                  min={0}
                  aria-label={`${t('entityTabs.creature.repeatable.addon.fields.emote')} ${n}`}
                />
              </div>

              {isTrinity
                ? (
                    <>
                      <div className="col-span-1 flex flex-col gap-1 sm:col-span-2">
                        <span className="text-caption font-medium text-text-muted">
                          {t('entityTabs.creature.repeatable.addon.fields.mountCreatureId')}
                        </span>
                        <NumberField
                          value={row.MountCreatureID ?? '0'}
                          onChange={(e) => tab.updateField(id, 'MountCreatureID', e.target.value)}
                          min={0}
                          aria-label={`${t('entityTabs.creature.repeatable.addon.fields.mountCreatureId')} ${n}`}
                        />
                      </div>
                      <div className="col-span-1 flex flex-col gap-1 sm:col-span-2">
                        <span className="text-caption font-medium text-text-muted">
                          {t('entityTabs.creature.repeatable.addon.fields.standState')}
                        </span>
                        <NumberField
                          value={row.StandState ?? '0'}
                          onChange={(e) => tab.updateField(id, 'StandState', e.target.value)}
                          min={0}
                          aria-label={`${t('entityTabs.creature.repeatable.addon.fields.standState')} ${n}`}
                        />
                      </div>
                      <div className="col-span-1 flex flex-col gap-1 sm:col-span-2">
                        <span className="text-caption font-medium text-text-muted">
                          {t('entityTabs.creature.repeatable.addon.fields.animTier')}
                        </span>
                        <NumberField
                          value={row.AnimTier ?? '0'}
                          onChange={(e) => tab.updateField(id, 'AnimTier', e.target.value)}
                          min={0}
                          aria-label={`${t('entityTabs.creature.repeatable.addon.fields.animTier')} ${n}`}
                        />
                      </div>
                      <div className="col-span-1 flex flex-col gap-1 sm:col-span-2">
                        <span className="text-caption font-medium text-text-muted">
                          {t('entityTabs.creature.repeatable.addon.fields.visFlags')}
                        </span>
                        <NumberField
                          value={row.VisFlags ?? '0'}
                          onChange={(e) => tab.updateField(id, 'VisFlags', e.target.value)}
                          min={0}
                          aria-label={`${t('entityTabs.creature.repeatable.addon.fields.visFlags')} ${n}`}
                        />
                      </div>
                      <div className="col-span-1 flex flex-col gap-1 sm:col-span-2">
                        <span className="text-caption font-medium text-text-muted">
                          {t('entityTabs.creature.repeatable.addon.fields.sheathState')}
                        </span>
                        <NumberField
                          value={row.SheathState ?? '1'}
                          onChange={(e) => tab.updateField(id, 'SheathState', e.target.value)}
                          min={0}
                          aria-label={`${t('entityTabs.creature.repeatable.addon.fields.sheathState')} ${n}`}
                        />
                      </div>
                      <div className="col-span-1 flex flex-col gap-1 sm:col-span-2">
                        <span className="text-caption font-medium text-text-muted">
                          {t('entityTabs.creature.repeatable.addon.fields.pvpFlags')}
                        </span>
                        <NumberField
                          value={row.PvPFlags ?? '0'}
                          onChange={(e) => tab.updateField(id, 'PvPFlags', e.target.value)}
                          min={0}
                          aria-label={`${t('entityTabs.creature.repeatable.addon.fields.pvpFlags')} ${n}`}
                        />
                      </div>
                    </>
                  )
                : (
                    <>
                      <div className="col-span-1 flex flex-col gap-1 sm:col-span-3">
                        <span className="text-caption font-medium text-text-muted">
                          {t('entityTabs.creature.repeatable.addon.fields.bytes1')}
                        </span>
                        <NumberField
                          value={row.bytes1}
                          onChange={(e) => tab.updateField(id, 'bytes1', e.target.value)}
                          min={0}
                          aria-label={`${t('entityTabs.creature.repeatable.addon.fields.bytes1')} ${n}`}
                        />
                      </div>
                      <div className="col-span-1 flex flex-col gap-1 sm:col-span-3">
                        <span className="text-caption font-medium text-text-muted">
                          {t('entityTabs.creature.repeatable.addon.fields.bytes2')}
                        </span>
                        <NumberField
                          value={row.bytes2}
                          onChange={(e) => tab.updateField(id, 'bytes2', e.target.value)}
                          min={0}
                          aria-label={`${t('entityTabs.creature.repeatable.addon.fields.bytes2')} ${n}`}
                        />
                      </div>
                    </>
                  )}

              {hasVisibility && (
                <div className="col-span-1 flex flex-col gap-1 sm:col-span-3">
                  <span className="text-caption font-medium text-text-muted">
                    {t('entityTabs.creature.repeatable.addon.fields.visRange')}
                  </span>
                  <NumberField
                    value={row.visibilityDistanceType}
                    onChange={(e) => tab.updateField(id, 'visibilityDistanceType', e.target.value)}
                    min={0}
                    aria-label={`${t('entityTabs.creature.repeatable.addon.fields.visRange')} ${n}`}
                  />
                </div>
              )}

              <div className={hasVisibility ? 'col-span-2 flex flex-col gap-1 sm:col-span-9' : 'col-span-2 flex flex-col gap-1 sm:col-span-12'}>
                <span className="text-caption font-medium text-text-muted">
                  {t('entityTabs.creature.repeatable.addon.fields.auras')}
                </span>
                <TextField
                  value={row.auras}
                  onChange={(e) => tab.updateField(id, 'auras', e.target.value)}
                  placeholder={t('entityTabs.creature.repeatable.addon.fields.aurasPlaceholder')}
                  aria-label={`${t('entityTabs.creature.repeatable.addon.fields.auras')} ${n}`}
                />
              </div>
            </div>
          </div>
        )
      }}
      footer={onOpenWaypointPath && pathIds.length > 0
        ? (
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <span className="text-label text-text-muted">{t('entityTabs.creature.linkedWaypoints')}</span>
              {pathIds.map((pathId) => (
                <button
                  key={pathId}
                  type="button"
                  onClick={() => onOpenWaypointPath(pathId)}
                  className="rounded-md border border-accent/40 bg-accent/10 px-2.5 py-1 text-label font-medium text-accent transition-colors hover:bg-accent/20"
                >
                  {t('entityTabs.creature.editWaypointPath', { id: pathId })}
                </button>
              ))}
            </div>
          )
        : undefined}
    />
  )
}
