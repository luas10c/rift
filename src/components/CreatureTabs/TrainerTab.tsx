import { useEffect, useEffectEvent, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { ReactComponent as PlusIcon } from '#/assets/plus.svg'
import { FormField } from '#/components/FormField'
import { MoneyField } from '#/components/MoneyField'
import { NumberField } from '#/components/NumberField'
import { Popover } from '#/components/Popover'
import { RepeatableGroup } from '#/components/RepeatableGroup'
import { Scrollable } from '#/components/Scrollable'
import { SpellIdField } from '#/components/SpellIdField'

import { executeQuery } from '#/bridge/database'
import { getEngineSpec } from '#/engines/registry'
import { useRegisterSubTabDirty } from '#/state/editor-dirty'
import { useRegisterEntityQuery } from '#/state/entity-query-registry'
import {
  NPC_TRAINER_MODERN_SELECT_SQL,
  TRAINER_SELECT_SQL,
  creatureTrainerStatements,
  invalidNpcTrainerRows,
  mapNpcTrainerRow,
  mapTrainerRow,
  npcTrainerFullSyncStatements,
  npcTrainerSelectSql,
  trainerIdProblem,
  type NpcTrainerRow,
  type NpcTrainerSchema
} from '#/utils/creature-trainer-sql'
import { EntityTabEmptySelection, EntityTabError } from './CreatureTabShell'
import { useCreatureRows } from './use-creature-rows'

export interface TrainerTabProps {
  creatureEntry: number | null
  engine?: string
}

const COMMON_TRAINERS = [
  { id: '1', label: 'Warrior' },
  { id: '3', label: 'Paladin' },
  { id: '7', label: 'Hunter' },
  { id: '9', label: 'Rogue' },
  { id: '11', label: 'Priest' },
  { id: '13', label: 'Death Knight' },
  { id: '14', label: 'Shaman' },
  { id: '16', label: 'Mage' },
  { id: '31', label: 'Warlock' },
  { id: '33', label: 'Druid' },
  { id: '36', label: 'Mount & Fly' }
] as const

function LegacyNpcTrainerTab({ creatureEntry, engine }: { creatureEntry: number | null, engine: string }) {
  const { t } = useTranslation()
  const [detectedSchema, setDetectedSchema] = useState<NpcTrainerSchema>('legacy')
  const tab = useCreatureRows<NpcTrainerRow>(creatureEntry, {
    query: npcTrainerSelectSql(engine, 'legacy'),
    fallbackQuery: NPC_TRAINER_MODERN_SELECT_SQL,
    onQueryResolved: (usedFallback) => setDetectedSchema(usedFallback ? 'modern' : 'legacy'),
    mapRow: mapNpcTrainerRow,
    validate: (rows) => invalidNpcTrainerRows(rows),
    buildStatements: (id, rows) => npcTrainerFullSyncStatements(id, rows, engine, detectedSchema),
    feedbackLabel: 'npc_trainer',
    dirtyScope: { editor: 'creature', tabId: 'trainer' },
    createRow: () => ({
      SpellID: '0',
      MoneyCost: '0',
      ReqSkillLine: '0',
      ReqSkillRank: '0',
      ReqLevel: '1'
    })
  })

  if (creatureEntry === null) {
    return (
      <EntityTabEmptySelection
        title={t('entityTabs.creature.trainer.emptyTitle')}
        description={t('entityTabs.creature.trainer.emptyDesc')}
      />
    )
  }

  return (
    <div className="p-4">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-[15px] font-semibold text-(--color-workbench-foreground)">npc_trainer</h3>
          <p className="text-[12.5px] text-text-secondary">
            {t('entityTabs.creature.trainer.legacyDesc')}
          </p>
        </div>
      </div>

      {tab.loading && (
        <p className="py-6 text-center text-body text-text-muted">
          {t('entityTabs.creature.trainer.loading')}
        </p>
      )}

      {tab.error && (
        <EntityTabError
          title={t('entityTabs.creature.trainer.loadError')}
          error={tab.error}
          onRetry={tab.retry}
        />
      )}

      {!tab.loading && !tab.error && (
        <>
          {tab.rows.length === 0
            ? (
                <div className="flex flex-col items-center gap-3 rounded-lg border border-dashed border-(--input-border-color) p-6 text-center">
                  <p className="text-body text-text-secondary">
                    {t('entityTabs.creature.trainer.legacyEmpty')}
                  </p>
                  <button
                    type="button"
                    onClick={tab.addRow}
                    className="flex h-8 cursor-pointer items-center gap-1.5 rounded-field border border-dashed border-line px-3 text-body font-medium text-fg-secondary transition-colors outline-none hover:border-accent/60 hover:text-accent focus-visible:ring-2 focus-visible:ring-accent/40"
                  >
                    <PlusIcon className="size-4" aria-hidden="true" />
                    {t('itemEditor.addSpell')}
                  </button>
                </div>
              )
            : (
                <Scrollable maxHeight={520} contentClassName="pr-2">
                  <RepeatableGroup
                    count={tab.rows.length}
                    max={1000}
                    addLabel={t('itemEditor.addSpell')}
                    onAdd={tab.addRow}
                    onRemove={(index) => {
                      const target = tab.rows[index]
                      if (target) tab.deleteRow(target._id)
                    }}
                    showRemove={() => true}
                    renderRow={(index) => {
                      const row = tab.rows[index]
                      if (!row) return null
                      return (
                        <div className="flex flex-wrap items-start gap-2 rounded-lg border border-line bg-(--input-background) p-2.5 pr-9">
                          <div className="min-w-52 flex-1">
                            <FormField label={t('trainerTab.spellId')}>
                              <SpellIdField
                                value={row.SpellID}
                                onChange={(next) => tab.updateField(row._id, 'SpellID', next)}
                                ariaLabel={t('trainerTab.spellId')}
                              />
                            </FormField>
                          </div>
                          <div className="w-44">
                            <FormField label={t('trainerTab.moneyCost')}>
                              <MoneyField
                                value={row.MoneyCost}
                                onChange={(next) => tab.updateField(row._id, 'MoneyCost', next)}
                                ariaLabel={t('trainerTab.moneyCost')}
                              />
                            </FormField>
                          </div>
                          <div className="w-24">
                            <FormField label={t('trainerTab.reqLevel')}>
                              <NumberField
                                value={row.ReqLevel}
                                min={0}
                                onChange={(event) => tab.updateField(row._id, 'ReqLevel', event.target.value)}
                                aria-label={t('trainerTab.reqLevel')}
                              />
                            </FormField>
                          </div>
                          <div className="w-28">
                            <FormField label={t('trainerTab.reqSkillLine')}>
                              <NumberField
                                value={row.ReqSkillLine}
                                min={0}
                                onChange={(event) => tab.updateField(row._id, 'ReqSkillLine', event.target.value)}
                                aria-label={t('trainerTab.reqSkillLine')}
                              />
                            </FormField>
                          </div>
                          <div className="w-28">
                            <FormField label={t('trainerTab.reqSkillRank')}>
                              <NumberField
                                value={row.ReqSkillRank}
                                min={0}
                                onChange={(event) => tab.updateField(row._id, 'ReqSkillRank', event.target.value)}
                                aria-label={t('trainerTab.reqSkillRank')}
                              />
                            </FormField>
                          </div>
                        </div>
                      )
                    }}
                  />
                </Scrollable>
              )}

          <div className="mt-3 flex flex-wrap items-center gap-2">
            {tab.dirty && (
              <span className="text-label font-medium text-amber-400">
                {t('entityTabs.common.pendingReviewInQuery')}
              </span>
            )}
            <span className="text-label text-text-muted">
              {t('entityTabs.common.rowCount', { count: tab.rows.length })}
            </span>
          </div>
        </>
      )}
    </div>
  )
}

export function TrainerTab({ creatureEntry, engine = 'azerothcore-335a' }: TrainerTabProps) {
  const specMode = getEngineSpec(engine)?.features?.trainer?.mode
  const isNpcTrainer = specMode
    ? specMode === 'npc_trainer'
    : engine.toLowerCase().startsWith('skyfire')

  if (isNpcTrainer) {
    return <LegacyNpcTrainerTab creatureEntry={creatureEntry} engine={engine} />
  }

  return <DefaultTrainerTab creatureEntry={creatureEntry} />
}

function DefaultTrainerTab({ creatureEntry }: { creatureEntry: number | null }) {
  const { t } = useTranslation()
  const [trainerId, setTrainerId] = useState('')
  const [loadedSnapshot, setLoadedSnapshot] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [reloadNonce, setReloadNonce] = useState(0)

  const dirty = trainerId !== loadedSnapshot
  useRegisterSubTabDirty('creature', 'trainer', dirty)

  useRegisterEntityQuery(
    'creature',
    'trainer',
    dirty && creatureEntry !== null && trainerIdProblem(trainerId) === null
      ? {
          table: 'creature_default_trainer',
          entry: creatureEntry,
          statements: creatureTrainerStatements(creatureEntry, trainerId),
          onCommitted: () => setLoadedSnapshot(trainerId)
        }
      : null
  )

  const load = async () => {
    if (creatureEntry === null) return
    setLoading(true)
    setError(null)
    try {
      const result = await executeQuery({ query: TRAINER_SELECT_SQL, values: [creatureEntry], limit: 1 })
      const first = result.rows[0]
      const value = first ? mapTrainerRow(first).TrainerId : ''
      setTrainerId(value)
      setLoadedSnapshot(value)
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
      setTrainerId('')
      setLoadedSnapshot('')
    } finally {
      setLoading(false)
    }
  }

  const loadFromEffect = useEffectEvent(load)

  useEffect(() => {
    void loadFromEffect()
  }, [creatureEntry, reloadNonce])

  if (creatureEntry === null) {
    return (
      <div className="flex flex-col items-center justify-center gap-2 p-10 text-center">
        <p className="text-[14px] font-medium text-text-muted">{t('entityTabs.creature.trainer.emptyTitle')}</p>
        <p className="max-w-md text-[12.5px] text-text-secondary">{t('entityTabs.creature.trainer.emptyDesc')}</p>
      </div>
    )
  }

  return (
    <div className="p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-[15px] font-semibold text-(--color-workbench-foreground)">creature_default_trainer</h3>
          <p className="text-label text-text-secondary">
            {t('entityTabs.creature.trainer.description')}
          </p>
        </div>
        {dirty && <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/40 bg-amber-500/10 px-2.5 py-1 text-caption font-medium text-amber-400">{t('entityTabs.common.unsavedChanges')}</span>}
      </div>

      {loading && <p className="py-6 text-center text-body text-text-muted">{t('entityTabs.creature.trainer.loading')}</p>}

      {!loading && error && (
        <div className="rounded-lg border border-red-500/30 bg-red-500/5 p-4">
          <p className="text-body font-medium text-red-400">{t('entityTabs.creature.trainer.loadError')}</p>
          <p className="mt-1 text-label break-all text-text-muted">{error}</p>
          <button type="button" onClick={() => setReloadNonce((nonce) => nonce + 1)} className="mt-2 rounded-md border border-(--input-border-color) bg-(--input-background) px-3 py-1.5 text-label text-text-muted transition-colors hover:text-(--color-workbench-foreground)">
            {t('entityTabs.common.retry')}
          </button>
        </div>
      )}

      {!loading && !error && (
        <>
          <div className="flex flex-wrap items-end gap-4">
            <div className="w-56">
              <div className="mb-1.5 flex items-center gap-1.5">
                <label htmlFor="trainer-id" className="text-body font-medium text-text-muted">{t('entityTabs.creature.trainer.idLabel')}</label>
                <Popover.Root>
                  <Popover.Trigger type="button" aria-label={t('entityTabs.creature.trainer.aboutAria')} className="flex size-5 items-center justify-center rounded-full border border-(--input-border-color) text-caption font-semibold text-text-muted transition-colors hover:border-accent/40 hover:text-accent focus-visible:ring-2 focus-visible:ring-accent/40 focus-visible:outline-none">
                    ?
                  </Popover.Trigger>
                  <Popover.Content side="bottom" align="start" sideOffset={6} className="w-80 p-3">
                    <p className="text-[10.5px] font-medium tracking-wide text-text-muted uppercase">{t('entityTabs.creature.trainer.aboutHeading')}</p>
                    {(() => {
                      const known = COMMON_TRAINERS.find((trainer) => trainer.id === trainerId.trim())
                      return (
                        <>
                          <p className="mt-1 text-body font-semibold text-(--color-workbench-foreground)">
                            {known
                              ? t('entityTabs.creature.trainer.knownTitle', { id: known.id, label: known.label })
                              : trainerId.trim() === ''
                                ? t('entityTabs.creature.trainer.noneAssigned')
                                : t('entityTabs.creature.trainer.unknownTitle', { id: trainerId.trim() })}
                          </p>
                          <p className="mt-1.5 text-label leading-relaxed text-text-secondary">
                            {known
                              ? t('entityTabs.creature.trainer.knownDesc', { label: known.label })
                              : t('entityTabs.creature.trainer.unknownDesc')}
                          </p>
                          <p className="mt-1.5 text-caption leading-relaxed text-text-muted">
                            {t('entityTabs.creature.trainer.classicExamples')}
                          </p>
                        </>
                      )
                    })()}
                  </Popover.Content>
                </Popover.Root>
              </div>
              <NumberField
                id="trainer-id"
                value={trainerId}
                onChange={(event) => setTrainerId(event.target.value)}
                min={0}
                className="h-10"
                aria-label={t('entityTabs.creature.trainer.idLabel')}
                placeholder={t('entityTabs.creature.trainer.placeholder')}
              />
            </div>
            <span className="text-label text-text-muted">{trainerId.trim() === '' ? t('entityTabs.creature.trainer.noTrainerStatus') : `${t('entityTabs.creature.trainer.idLabel')} ${trainerId.trim()}`}</span>
          </div>
          <p className="mt-4 max-w-2xl text-[11.5px] leading-relaxed text-text-secondary">
            {t('entityTabs.creature.trainer.commonValuesHelp')}
          </p>
          <div className="mt-3 flex flex-wrap gap-1.5">
            {COMMON_TRAINERS.map((trainer) => (
              <button key={trainer.id} type="button" onClick={() => setTrainerId(trainer.id)} className="inline-flex h-7 items-center gap-1.5 rounded-md border border-(--input-border-color) bg-(--input-background) px-2 text-[11.5px] text-text-muted transition-colors hover:border-accent/40 hover:text-accent">
                <span className="font-mono tabular-nums">{trainer.id}</span>
                {trainer.label}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  )
}
