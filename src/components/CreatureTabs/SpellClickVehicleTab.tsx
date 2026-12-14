import { useEffect, useEffectEvent, useState } from 'react'
import { useTranslation } from 'react-i18next'

import * as Checkbox from '#/components/Checkbox'
import { ReactComponent as CopyIcon } from '#/assets/copy.svg'
import { ReactComponent as PlusIcon } from '#/assets/plus.svg'
import { RefreshButton } from '#/components/RefreshButton'
import { ReactComponent as TrashIcon } from '#/assets/trash.svg'
import { Scrollable } from '#/components/Scrollable'
import { executeQuery } from '#/bridge/database'
import { EntityTabEmptySelection, EntityTabError } from './CreatureTabShell'
import { NumberField } from '#/components/NumberField'
import { SelectField, type SelectFieldOption } from '#/components/SelectField'
import { TextField } from '#/components/TextField'
import { useRegisterSubTabDirty } from '#/state/editor-dirty'
import { useRegisterEntityQuery } from '#/state/entity-query-registry'
import type { ConditionScope } from '#/utils/conditions-sql'
import {
  SPELLCLICK_CAST_FLAG_OPTIONS,
  SPELLCLICK_USER_TYPE_OPTIONS,
  VEHICLE_SUMMON_TYPE_OPTIONS,
  createEmptySpellclickRow,
  createEmptyVehicleAccessoryRow,
  invalidSpellclickRows,
  invalidVehicleAccessoryRows,
  mapSpellclickRow,
  mapVehicleAccessoryRow,
  resolveSpellclickVehicleSchema,
  spellclickFullSyncStatements,
  spellclickSelectSql,
  vehicleAccessoryFullSyncStatements,
  vehicleAccessorySelectSql,
  type NpcSpellclickRow,
  type VehicleAccessoryRow
} from '#/utils/creature-spellclick-vehicle-sql'

const NPC_FLAG_SPELLCLICK = 2 ** 24

function withFallbackOption(base: ReadonlyArray<SelectFieldOption>, rawValue: string, prefix: string): SelectFieldOption[] {
  const val = rawValue.trim() || '0'
  if (base.some((opt) => opt.value === val)) return [...base]
  return [{ value: val, label: `${val} · ${prefix} #${val}` }, ...base]
}

function serializeSpellclick(rows: ReadonlyArray<NpcSpellclickRow>): string {
  return JSON.stringify(rows.map((r) => [r.spell_id, r.cast_flags, r.user_type, r.VerifiedBuild]))
}

function serializeVehicle(rows: ReadonlyArray<VehicleAccessoryRow>): string {
  return JSON.stringify(rows.map((r) => [
    r.accessory_entry,
    r.seat_id,
    r.minion,
    r.description,
    r.summontype,
    r.summontimer,
    r.VerifiedBuild
  ]))
}

export type SpellClickVehicleTabProps = {
  creatureEntry: number | null
  engine: string
  npcflag: number
  vehicleId: number
  onOpenConditions?: (scope: ConditionScope) => void
}

function SpellClickVehicleTabInner({
  creatureEntry,
  engine,
  npcflag,
  vehicleId,
  onOpenConditions
}: SpellClickVehicleTabProps & { creatureEntry: number }) {
  const { t } = useTranslation()
  const schema = (resolveSpellclickVehicleSchema(engine))

  const [spellclickRows, setSpellclickRows] = useState<NpcSpellclickRow[]>([])
  const [spellclickSnapshot, setSpellclickSnapshot] = useState('')

  const [vehicleRows, setVehicleRows] = useState<VehicleAccessoryRow[]>([])
  const [vehicleSnapshot, setVehicleSnapshot] = useState('')

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const loadData = async () => {
    setLoading(true)
    setError(null)
    try {
      const [scRes, vaRes] = await Promise.all([
        executeQuery({
          query: spellclickSelectSql(engine),
          values: [creatureEntry],
          limit: 100,
          source: 'creature-spellclick',
          internal: true
        }),
        executeQuery({
          query: vehicleAccessorySelectSql(engine),
          values: [creatureEntry],
          limit: 100,
          source: 'creature-vehicle-accessory',
          internal: true
        })
      ])

      const mappedSc = scRes.rows.map((row) => mapSpellclickRow(row, Boolean(schema.spellclick.verifiedColumn)))
      const mappedVa = vaRes.rows.map((row) => mapVehicleAccessoryRow(row, Boolean(schema.vehicleAccessory.verifiedColumn)))

      setSpellclickRows(mappedSc)
      setSpellclickSnapshot(serializeSpellclick(mappedSc))
      setVehicleRows(mappedVa)
      setVehicleSnapshot(serializeVehicle(mappedVa))
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setLoading(false)
    }
  }

  const loadDataOnChange = useEffectEvent(loadData)

  useEffect(() => {
    void loadDataOnChange()
  }, [creatureEntry, engine])

  const spellclickDirty = (spellclickSnapshot !== '' && serializeSpellclick(spellclickRows) !== spellclickSnapshot)
  const vehicleDirty = (vehicleSnapshot !== '' && serializeVehicle(vehicleRows) !== vehicleSnapshot)

  useRegisterSubTabDirty('creature', 'spellclick-vehicle', spellclickDirty || vehicleDirty)

  const invalidSc = (invalidSpellclickRows(spellclickRows))
  const invalidVa = (invalidVehicleAccessoryRows(vehicleRows))

  const spellclickStatements = invalidSc.length > 0
    ? []
    : spellclickFullSyncStatements(creatureEntry, spellclickRows, engine)

  const vehicleStatements = invalidVa.length > 0
    ? []
    : vehicleAccessoryFullSyncStatements(creatureEntry, vehicleRows, engine)

  useRegisterEntityQuery(
    'creature',
    'spellclick',
    spellclickDirty && creatureEntry !== null && spellclickStatements.length > 0
      ? {
          table: schema.spellclick.table,
          entry: creatureEntry,
          statements: spellclickStatements,
          onCommitted: () => setSpellclickSnapshot(serializeSpellclick(spellclickRows))
        }
      : null
  )

  useRegisterEntityQuery(
    'creature',
    'vehicle-accessory',
    vehicleDirty && creatureEntry !== null && vehicleStatements.length > 0
      ? {
          table: schema.vehicleAccessory.table,
          entry: creatureEntry,
          statements: vehicleStatements,
          onCommitted: () => setVehicleSnapshot(serializeVehicle(vehicleRows))
        }
      : null
  )

  const hasSpellclickFlag = (npcflag & NPC_FLAG_SPELLCLICK) !== 0
  const hasVehicleId = vehicleId > 0

  if (loading) {
    return (
      <div className="p-4 text-body text-text-muted">
        {t('entityTabs.creature.spellclickVehicle.loading', {
          spellclickTable: schema.spellclick.table,
          vehicleTable: schema.vehicleAccessory.table
        })}
      </div>
    )
  }

  if (error) {
    return <EntityTabError title={t('entityTabs.creature.spellclickVehicle.loadError')} error={error} onRetry={() => void loadData()} />
  }

  return (
    <div className="space-y-4 p-4">
      <section className="space-y-3 rounded-xl border border-(--input-border-color) bg-card p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-[14px] font-semibold text-(--color-workbench-foreground)">
              {schema.spellclick.table}
            </h3>
            <p className="mt-0.5 text-label text-text-muted">
              {t('entityTabs.creature.spellclickVehicle.spellclickDesc')}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setSpellclickRows((prev) => [...prev, createEmptySpellclickRow(creatureEntry)])}
              className="inline-flex h-8 items-center gap-1 rounded-md border border-(--input-border-color) bg-(--input-background) px-2.5 text-label font-medium text-text-muted transition-colors hover:text-(--color-workbench-foreground)"
            >
              <PlusIcon className="size-3.5" />
              {t('entityTabs.creature.spellclickVehicle.addSpellclick')}
            </button>
            <RefreshButton
              aria-label={t('entityTabs.creature.spellclickVehicle.refreshAria')}
              refreshing={loading}
              onRefresh={() => void loadData()}
              className="flex size-8 items-center justify-center rounded-md border border-(--input-border-color) bg-(--input-background) text-text-muted transition-colors hover:text-(--color-workbench-foreground)"
              iconClassName="size-3.5"
            />
          </div>
        </div>

        {!hasSpellclickFlag && (
          <div className="rounded-lg border border-amber-500/35 bg-amber-500/10 px-3 py-2 text-label text-amber-200">
            {t('entityTabs.creature.spellclickVehicle.missingFlagBefore')}
            {' '}
            <code className="font-mono">SPELLCLICK</code>
            {' '}
            {t('entityTabs.creature.spellclickVehicle.missingFlagMiddle')}
            {' '}
            <code className="font-mono">npcflag</code>
            {' '}
            {t('entityTabs.creature.spellclickVehicle.missingFlagAfter')}
          </div>
        )}

        {spellclickRows.length === 0
          ? (
              <p className="rounded-lg border border-dashed border-(--input-border-color) px-4 py-5 text-center text-[12.5px] text-text-secondary">
                {t('entityTabs.creature.spellclickVehicle.noSpellclick')}
                {' '}
                <code className="font-mono">{schema.spellclick.table}</code>
                .
              </p>
            )
          : (
              <Scrollable orientation="horizontal" className="rounded-lg border border-(--input-border-color)">
                <table aria-label={schema.spellclick.table} className="w-full min-w-170 border-collapse text-[12.5px]">
                  <thead>
                    <tr className="border-b border-(--input-border-color) bg-background/40 text-left text-caption font-semibold tracking-wider text-text-muted uppercase">
                      <th className="px-3 py-2">{schema.spellclick.spellIdColumn}</th>
                      <th className="px-3 py-2">{schema.spellclick.castFlagsColumn}</th>
                      <th className="px-3 py-2">{schema.spellclick.userTypeColumn}</th>
                      {schema.spellclick.verifiedColumn && (
                        <th className="px-3 py-2">{schema.spellclick.verifiedColumn}</th>
                      )}
                      <th className="w-20 px-3 py-2 text-right">{t('entityTabs.common.actions')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[color-mix(in_srgb,var(--input-border-color)_50%,transparent)]">
                    {spellclickRows.map((row) => (
                      <tr key={row._id}>
                        <td className="px-3 py-2">
                          <NumberField
                            value={row.spell_id}
                            min={1}
                            aria-label={schema.spellclick.spellIdColumn}
                            onChange={(event) => {
                              const val = event.target.value
                              setSpellclickRows((prev) => prev.map((r) => (r._id === row._id ? { ...r, spell_id: val } : r)))
                            }}
                            className="h-8 w-36"
                          />
                        </td>
                        <td className="px-3 py-2">
                          <SelectField
                            size="sm"
                            value={row.cast_flags}
                            options={withFallbackOption(SPELLCLICK_CAST_FLAG_OPTIONS, row.cast_flags, 'CastFlag')}
                            aria-label={schema.spellclick.castFlagsColumn}
                            onValueChange={(val) => {
                              setSpellclickRows((prev) => prev.map((r) => (r._id === row._id ? { ...r, cast_flags: val } : r)))
                            }}
                          />
                        </td>
                        <td className="px-3 py-2">
                          <SelectField
                            size="sm"
                            value={row.user_type}
                            options={withFallbackOption(SPELLCLICK_USER_TYPE_OPTIONS, row.user_type, 'UserType')}
                            aria-label={schema.spellclick.userTypeColumn}
                            onValueChange={(val) => {
                              setSpellclickRows((prev) => prev.map((r) => (r._id === row._id ? { ...r, user_type: val } : r)))
                            }}
                          />
                        </td>
                        {schema.spellclick.verifiedColumn && (
                          <td className="px-3 py-2">
                            <NumberField
                              value={row.VerifiedBuild}
                              aria-label={schema.spellclick.verifiedColumn}
                              onChange={(event) => {
                                const val = event.target.value
                                setSpellclickRows((prev) => prev.map((r) => (r._id === row._id ? { ...r, VerifiedBuild: val } : r)))
                              }}
                              className="h-8 w-28"
                            />
                          </td>
                        )}
                        <td className="px-3 py-2">
                          <div className="flex items-center justify-end gap-1">
                            {onOpenConditions && Number(row.spell_id) > 0 && (
                              <button
                                type="button"
                                onClick={() => onOpenConditions({
                                  sourceType: 18,
                                  sourceGroup: creatureEntry,
                                  sourceEntry: Math.trunc(Number(row.spell_id)),
                                  sourceId: 0
                                })}
                                className="mr-1 rounded border border-(--input-border-color) bg-(--input-background) px-2 py-0.5 text-caption font-medium text-text-muted transition-colors hover:border-accent/45 hover:text-accent"
                              >
                                {t('entityTabs.common.conditions')}
                              </button>
                            )}
                            <button
                              type="button"
                              aria-label={t('entityTabs.creature.spellclickVehicle.duplicateSpellclickAria')}
                              onClick={() => {
                                const copy: NpcSpellclickRow = {
                                  ...row,
                                  _id: `${row._id}-copy-${Date.now()}`
                                }
                                setSpellclickRows((prev) => [...prev, copy])
                              }}
                              className="flex size-7 items-center justify-center rounded border border-transparent text-text-muted transition-colors hover:border-(--input-border-color) hover:text-(--color-workbench-foreground)"
                            >
                              <CopyIcon className="size-3.5" />
                            </button>
                            <button
                              type="button"
                              aria-label={t('entityTabs.creature.spellclickVehicle.removeSpellclickAria')}
                              onClick={() => setSpellclickRows((prev) => prev.filter((r) => r._id !== row._id))}
                              className="flex size-7 items-center justify-center rounded border border-transparent text-text-muted transition-colors hover:border-red-500/40 hover:text-red-400"
                            >
                              <TrashIcon className="size-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </Scrollable>
            )}

        {invalidSc.length > 0 && (
          <p className="text-label text-amber-400">
            {t('entityTabs.creature.spellclickVehicle.invalidSpellclick', {
              column: schema.spellclick.spellIdColumn,
              rows: invalidSc.join(', ')
            })}
          </p>
        )}
      </section>

      <section className="space-y-3 rounded-xl border border-(--input-border-color) bg-card p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-[14px] font-semibold text-(--color-workbench-foreground)">
              {schema.vehicleAccessory.table}
            </h3>
            <p className="mt-0.5 text-label text-text-muted">
              {t('entityTabs.creature.spellclickVehicle.vehicleDesc')}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                const nextSeat = vehicleRows.reduce((max, r) => {
                  const n = Number(r.seat_id)
                  return Number.isFinite(n) ? Math.max(max, n) : max
                }, -1) + 1
                setVehicleRows((prev) => [...prev, createEmptyVehicleAccessoryRow(creatureEntry, nextSeat)])
              }}
              className="inline-flex h-8 items-center gap-1 rounded-md border border-(--input-border-color) bg-(--input-background) px-2.5 text-label font-medium text-text-muted transition-colors hover:text-(--color-workbench-foreground)"
            >
              <PlusIcon className="size-3.5" />
              {t('entityTabs.creature.spellclickVehicle.addAccessory')}
            </button>
          </div>
        </div>

        {!hasVehicleId && (
          <div className="rounded-lg border border-amber-500/35 bg-amber-500/10 px-3 py-2 text-label text-amber-200">
            <code className="font-mono">vehicleid</code>
            {' '}
            {t('entityTabs.creature.spellclickVehicle.missingVehicleBefore')}
            {' '}
            <code className="font-mono">0</code>
            {' '}
            {t('entityTabs.creature.spellclickVehicle.missingVehicleAfter')}
          </div>
        )}

        {vehicleRows.length === 0
          ? (
              <p className="rounded-lg border border-dashed border-(--input-border-color) px-4 py-5 text-center text-[12.5px] text-text-secondary">
                {t('entityTabs.creature.spellclickVehicle.noAccessories')}
                {' '}
                <code className="font-mono">{schema.vehicleAccessory.table}</code>
                .
              </p>
            )
          : (
              <Scrollable orientation="horizontal" className="rounded-lg border border-(--input-border-color)">
                <table aria-label={schema.vehicleAccessory.table} className="w-full min-w-230 border-collapse text-[12.5px]">
                  <thead>
                    <tr className="border-b border-(--input-border-color) bg-background/40 text-left text-caption font-semibold tracking-wider text-text-muted uppercase">
                      <th className="px-3 py-2">{schema.vehicleAccessory.seatIdColumn}</th>
                      <th className="px-3 py-2">{schema.vehicleAccessory.accessoryEntryColumn}</th>
                      <th className="px-3 py-2">{schema.vehicleAccessory.minionColumn}</th>
                      <th className="px-3 py-2">{schema.vehicleAccessory.summonTypeColumn}</th>
                      <th className="px-3 py-2">{schema.vehicleAccessory.summonTimerColumn}</th>
                      <th className="px-3 py-2">{schema.vehicleAccessory.descriptionColumn}</th>
                      {schema.vehicleAccessory.verifiedColumn && (
                        <th className="px-3 py-2">{schema.vehicleAccessory.verifiedColumn}</th>
                      )}
                      <th className="w-20 px-3 py-2 text-right">{t('entityTabs.common.actions')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[color-mix(in_srgb,var(--input-border-color)_50%,transparent)]">
                    {vehicleRows.map((row) => (
                      <tr key={row._id}>
                        <td className="px-3 py-2">
                          <NumberField
                            value={row.seat_id}
                            min={-1}
                            max={127}
                            aria-label={schema.vehicleAccessory.seatIdColumn}
                            onChange={(event) => {
                              const val = event.target.value
                              setVehicleRows((prev) => prev.map((r) => (r._id === row._id ? { ...r, seat_id: val } : r)))
                            }}
                            className="h-8 w-20"
                          />
                        </td>
                        <td className="px-3 py-2">
                          <NumberField
                            value={row.accessory_entry}
                            min={1}
                            aria-label={schema.vehicleAccessory.accessoryEntryColumn}
                            onChange={(event) => {
                              const val = event.target.value
                              setVehicleRows((prev) => prev.map((r) => (r._id === row._id ? { ...r, accessory_entry: val } : r)))
                            }}
                            className="h-8 w-32"
                          />
                        </td>
                        <td className="px-3 py-2">
                          <Checkbox.Root
                            checked={row.minion === '1'}
                            aria-label={schema.vehicleAccessory.minionColumn}
                            onCheckedChange={(checked) => {
                              const val = checked === true ? '1' : '0'
                              setVehicleRows((prev) => prev.map((r) => (r._id === row._id ? { ...r, minion: val } : r)))
                            }}
                          >
                            <Checkbox.Label className="text-label">Minion</Checkbox.Label>
                          </Checkbox.Root>
                        </td>
                        <td className="px-3 py-2">
                          <SelectField
                            size="sm"
                            value={row.summontype}
                            options={withFallbackOption(VEHICLE_SUMMON_TYPE_OPTIONS, row.summontype, 'SummonType')}
                            aria-label={schema.vehicleAccessory.summonTypeColumn}
                            onValueChange={(val) => {
                              setVehicleRows((prev) => prev.map((r) => (r._id === row._id ? { ...r, summontype: val } : r)))
                            }}
                          />
                        </td>
                        <td className="px-3 py-2">
                          <NumberField
                            value={row.summontimer}
                            min={0}
                            aria-label={schema.vehicleAccessory.summonTimerColumn}
                            onChange={(event) => {
                              const val = event.target.value
                              setVehicleRows((prev) => prev.map((r) => (r._id === row._id ? { ...r, summontimer: val } : r)))
                            }}
                            className="h-8 w-28"
                          />
                        </td>
                        <td className="px-3 py-2">
                          <TextField
                            value={row.description}
                            placeholder={t('entityTabs.creature.spellclickVehicle.descriptionPlaceholder')}
                            aria-label={schema.vehicleAccessory.descriptionColumn}
                            onChange={(event) => {
                              const val = event.target.value
                              setVehicleRows((prev) => prev.map((r) => (r._id === row._id ? { ...r, description: val } : r)))
                            }}
                            className="h-8 min-w-48"
                          />
                        </td>
                        {schema.vehicleAccessory.verifiedColumn && (
                          <td className="px-3 py-2">
                            <NumberField
                              value={row.VerifiedBuild}
                              aria-label={schema.vehicleAccessory.verifiedColumn}
                              onChange={(event) => {
                                const val = event.target.value
                                setVehicleRows((prev) => prev.map((r) => (r._id === row._id ? { ...r, VerifiedBuild: val } : r)))
                              }}
                              className="h-8 w-28"
                            />
                          </td>
                        )}
                        <td className="px-3 py-2">
                          <div className="flex justify-end gap-1">
                            <button
                              type="button"
                              aria-label={t('entityTabs.creature.spellclickVehicle.duplicateAccessoryAria')}
                              onClick={() => {
                                const copy: VehicleAccessoryRow = {
                                  ...row,
                                  _id: `${row._id}-copy-${Date.now()}`,
                                  seat_id: String((Number(row.seat_id) || 0) + 1)
                                }
                                setVehicleRows((prev) => [...prev, copy])
                              }}
                              className="flex size-7 items-center justify-center rounded border border-transparent text-text-muted transition-colors hover:border-(--input-border-color) hover:text-(--color-workbench-foreground)"
                            >
                              <CopyIcon className="size-3.5" />
                            </button>
                            <button
                              type="button"
                              aria-label={t('entityTabs.creature.spellclickVehicle.removeAccessoryAria')}
                              onClick={() => setVehicleRows((prev) => prev.filter((r) => r._id !== row._id))}
                              className="flex size-7 items-center justify-center rounded border border-transparent text-text-muted transition-colors hover:border-red-500/40 hover:text-red-400"
                            >
                              <TrashIcon className="size-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </Scrollable>
            )}

        {invalidVa.length > 0 && (
          <p className="text-label text-amber-400">
            {t('entityTabs.creature.spellclickVehicle.invalidVehicle', {
              column: schema.vehicleAccessory.accessoryEntryColumn,
              rows: invalidVa.join(', ')
            })}
          </p>
        )}
      </section>
    </div>
  )
}

export function SpellClickVehicleTab(props: SpellClickVehicleTabProps) {
  const { t } = useTranslation()
  if (props.creatureEntry === null) {
    return (
      <EntityTabEmptySelection
        title={t('entityTabs.creature.spellclickVehicle.emptyTitle')}
        description={t('entityTabs.creature.spellclickVehicle.emptyDesc')}
      />
    )
  }

  return (
    <SpellClickVehicleTabInner
      key={`creature-spellclick-vehicle-${props.creatureEntry}-${props.engine}`}
      {...props}
      creatureEntry={props.creatureEntry}
    />
  )
}
