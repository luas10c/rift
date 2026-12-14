import { useEffect, useEffectEvent, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { executeQuery } from '#/bridge/database'
import { Button } from '#/components/Button'
import { BitmaskField } from '#/components/BitmaskField'
import { EntityTabEmptySelection, EntityTabError } from '#/components/CreatureTabs/CreatureTabShell'
import { NumberField } from '#/components/NumberField'
import { DEFAULT_ENGINE, getEngineSpec, normalizeEngine, useEngineDefinitions } from '#/engines'
import { useActiveConnection } from '#/state/connection'
import { useRegisterSubTabDirty } from '#/state/editor-dirty'
import { useRegisterEntityQuery } from '#/state/entity-query-registry'
import {
  EMPTY_OFFER_REWARD_ROW,
  EMPTY_QUEST_TEMPLATE_ADDON_ROW,
  EMPTY_REQUEST_ITEMS_ROW,
  QUEST_OFFER_REWARD_SELECT_SQL,
  QUEST_TEMPLATE_ADDON_SELECT_SQL,
  buildQuestDialogueAddonStatements,
  questRequestItemsSelectSql,
  mapQuestOfferRewardRow,
  mapQuestRequestItemsRow,
  mapQuestTemplateAddonRow,
  rowsDiffer,
  type QuestOfferRewardRow,
  type QuestRequestItemsRow,
  type QuestTemplateAddonRow
} from '#/utils/quest-dialogue-addon-sql'

const ADDON_NUMBER_FIELDS: ReadonlyArray<{ key: keyof Omit<QuestTemplateAddonRow, 'exists'>, label: string }> = [
  { key: 'maxLevel', label: 'MaxLevel' },
  { key: 'allowableClasses', label: 'AllowableClasses' },
  { key: 'sourceSpellId', label: 'SourceSpellID' },
  { key: 'prevQuestId', label: 'PrevQuestID' },
  { key: 'nextQuestId', label: 'NextQuestID' },
  { key: 'exclusiveGroup', label: 'ExclusiveGroup' },
  { key: 'specialFlags', label: 'SpecialFlags' },
  { key: 'providedItemCount', label: 'ProvidedItemCount' },
  { key: 'requiredSkillId', label: 'RequiredSkillID' },
  { key: 'requiredSkillPoints', label: 'RequiredSkillPoints' },
  { key: 'requiredMinRepFaction', label: 'MinRepFaction' },
  { key: 'requiredMinRepValue', label: 'MinRepValue' },
  { key: 'requiredMaxRepFaction', label: 'MaxRepFaction' },
  { key: 'requiredMaxRepValue', label: 'MaxRepValue' },
  { key: 'rewardMailTemplateId', label: 'RewardMailTemplateID' },
  { key: 'rewardMailDelay', label: 'RewardMailDelay' }
]

export function QuestDialogueAddonTab({ questId }: { questId: number | null }) {
  const { t } = useTranslation()
  const activeConnection = useActiveConnection()
  const engine = normalizeEngine(activeConnection.engine ?? DEFAULT_ENGINE)
  const isInlineQuest = (getEngineSpec(engine)?.features?.questDialogueInline ?? false) || engine.startsWith('cmangos-')
  const defs = useEngineDefinitions(engine)
  const [requestItems, setRequestItems] = useState<QuestRequestItemsRow>({ ...EMPTY_REQUEST_ITEMS_ROW })
  const [requestItemsBase, setRequestItemsBase] = useState<QuestRequestItemsRow>({ ...EMPTY_REQUEST_ITEMS_ROW })

  const [offerReward, setOfferReward] = useState<QuestOfferRewardRow>({ ...EMPTY_OFFER_REWARD_ROW })
  const [offerRewardBase, setOfferRewardBase] = useState<QuestOfferRewardRow>({ ...EMPTY_OFFER_REWARD_ROW })

  const [addon, setAddon] = useState<QuestTemplateAddonRow>({ ...EMPTY_QUEST_TEMPLATE_ADDON_ROW })
  const [addonBase, setAddonBase] = useState<QuestTemplateAddonRow>({ ...EMPTY_QUEST_TEMPLATE_ADDON_ROW })
  const [addonSupported, setAddonSupported] = useState(true)

  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const dirty = (rowsDiffer(requestItems, requestItemsBase)
    || rowsDiffer(offerReward, offerRewardBase)
    || (addonSupported && rowsDiffer(addon, addonBase)))

  useRegisterSubTabDirty('quest', 'dialogue_addon', dirty)

  const load = async () => {
    if (questId === null || isInlineQuest) {
      setRequestItems({ ...EMPTY_REQUEST_ITEMS_ROW })
      setRequestItemsBase({ ...EMPTY_REQUEST_ITEMS_ROW })
      setOfferReward({ ...EMPTY_OFFER_REWARD_ROW })
      setOfferRewardBase({ ...EMPTY_OFFER_REWARD_ROW })
      setAddon({ ...EMPTY_QUEST_TEMPLATE_ADDON_ROW })
      setAddonBase({ ...EMPTY_QUEST_TEMPLATE_ADDON_ROW })
      setAddonSupported(!isInlineQuest)
      setError(null)
      return
    }
    setLoading(true)
    setError(null)
    try {
      const [reqRes, offerRes, addonRes] = await Promise.allSettled([
        executeQuery({ query: questRequestItemsSelectSql(engine), values: [questId], limit: 1 }),
        executeQuery({ query: QUEST_OFFER_REWARD_SELECT_SQL, values: [questId], limit: 1 }),
        executeQuery({ query: QUEST_TEMPLATE_ADDON_SELECT_SQL, values: [questId], limit: 1 })
      ])

      if (reqRes.status === 'rejected' && offerRes.status === 'rejected') {
        throw reqRes.reason instanceof Error ? reqRes.reason : new Error(String(reqRes.reason))
      }

      const nextReq = reqRes.status === 'fulfilled' && reqRes.value.rows[0]
        ? mapQuestRequestItemsRow(reqRes.value.rows[0], engine)
        : { ...EMPTY_REQUEST_ITEMS_ROW }
      setRequestItems(nextReq)
      setRequestItemsBase(nextReq)

      const nextOffer = offerRes.status === 'fulfilled' && offerRes.value.rows[0]
        ? mapQuestOfferRewardRow(offerRes.value.rows[0])
        : { ...EMPTY_OFFER_REWARD_ROW }
      setOfferReward(nextOffer)
      setOfferRewardBase(nextOffer)

      if (addonRes.status === 'fulfilled') {
        setAddonSupported(true)
        const nextAddon = addonRes.value.rows[0]
          ? mapQuestTemplateAddonRow(addonRes.value.rows[0])
          : { ...EMPTY_QUEST_TEMPLATE_ADDON_ROW }
        setAddon(nextAddon)
        setAddonBase(nextAddon)
      } else {
        setAddonSupported(false)
        setAddon({ ...EMPTY_QUEST_TEMPLATE_ADDON_ROW })
        setAddonBase({ ...EMPTY_QUEST_TEMPLATE_ADDON_ROW })
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setLoading(false)
    }
  }

  const loadOnChange = useEffectEvent(load)

  useEffect(() => {
    void loadOnChange()
  }, [questId])

  const statements = (questId === null
    ? []
    : buildQuestDialogueAddonStatements(questId, {
        requestItems: { current: requestItems, baseline: requestItemsBase },
        offerReward: { current: offerReward, baseline: offerRewardBase },
        addon: addonSupported ? { current: addon, baseline: addonBase } : undefined
      }, engine))
  useRegisterEntityQuery(
    'quest',
    'dialogue_addon',
    dirty && questId !== null
      ? { table: 'quest_dialogue_addon', entry: questId, statements, onCommitted: () => load() }
      : null
  )

  if (questId === null) {
    return (
      <EntityTabEmptySelection
        title={t('entityTabs.quest.dialogueAddon.emptyTitle')}
        description={t('entityTabs.quest.dialogueAddon.emptyDesc')}
      />
    )
  }

  if (isInlineQuest) {
    // SkyFire/CMaNGOS keep dialogue texts inline on quest_template — the
    // quest_request_items/quest_offer_reward/quest_template_addon tables do
    // not exist there, so no sections are rendered.
    return (
      <div className="flex flex-col">
        <div className="border-b border-(--input-border-color) bg-card px-4 py-3">
          <h3 className="text-body font-semibold tracking-wider text-text-muted uppercase">{t('entityTabs.quest.dialogueAddon.title')}</h3>
          <p className="mt-0.5 text-label text-text-secondary">
            {t('entityTabs.quest.dialogueAddon.description')}
          </p>
        </div>
        <div className="p-4">
          <p className="text-label text-text-secondary">{t('entityTabs.quest.dialogueAddon.inlineNote')}</p>
        </div>
      </div>
    )
  }

  return (
    <div className="flex flex-col">
      <div className="border-b border-(--input-border-color) bg-card px-4 py-3">
        <h3 className="text-body font-semibold tracking-wider text-text-muted uppercase">{t('entityTabs.quest.dialogueAddon.title')}</h3>
        <p className="mt-0.5 text-label text-text-secondary">
          {t('entityTabs.quest.dialogueAddon.description')}
        </p>
      </div>

      <div className="flex flex-col gap-4 p-4">
        {loading && <p className="py-6 text-center text-body text-text-muted">{t('entityTabs.common.loading')}</p>}
        {!loading && error && <EntityTabError title={t('entityTabs.quest.dialogueAddon.loadError')} error={error} onRetry={() => void load()} />}
        {!loading && !error && (
          <>
            <section className="rounded-md border border-(--input-border-color) bg-card p-4">
              <div className="mb-3 flex items-center justify-between gap-2">
                <div>
                  <h4 className="text-body font-semibold text-(--color-workbench-foreground)">quest_request_items</h4>
                  <p className="text-label text-text-secondary">{t('entityTabs.quest.dialogueAddon.requestItemsDesc')}</p>
                </div>
                {requestItems.exists
                  ? (
                      <Button variant="ghost" size="sm" onClick={() => setRequestItems({ ...EMPTY_REQUEST_ITEMS_ROW, exists: false })}>
                        {t('entityTabs.quest.dialogueAddon.removeRecord')}
                      </Button>
                    )
                  : (
                      <Button variant="primary" size="sm" onClick={() => setRequestItems({ ...EMPTY_REQUEST_ITEMS_ROW, exists: true })}>
                        {t('entityTabs.quest.dialogueAddon.createRecord')}
                      </Button>
                    )}
              </div>

              {requestItems.exists && (
                <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                  <div className="flex flex-col gap-1">
                    <label htmlFor="qri-emote-complete" className="text-label font-medium text-text-muted">EmoteOnComplete</label>
                    <NumberField
                      id="qri-emote-complete"
                      value={requestItems.emoteOnComplete}
                      onChange={(event) => setRequestItems((prev) => ({ ...prev, emoteOnComplete: event.target.value }))}
                      aria-label="EmoteOnComplete"
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <label htmlFor="qri-emote-incomplete" className="text-label font-medium text-text-muted">EmoteOnIncomplete</label>
                    <NumberField
                      id="qri-emote-incomplete"
                      value={requestItems.emoteOnIncomplete}
                      onChange={(event) => setRequestItems((prev) => ({ ...prev, emoteOnIncomplete: event.target.value }))}
                      aria-label="EmoteOnIncomplete"
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <label htmlFor="qri-verified-build" className="text-label font-medium text-text-muted">VerifiedBuild</label>
                    <NumberField
                      id="qri-verified-build"
                      value={requestItems.verifiedBuild}
                      onChange={(event) => setRequestItems((prev) => ({ ...prev, verifiedBuild: event.target.value }))}
                      aria-label="VerifiedBuild quest_request_items"
                    />
                  </div>
                  <div className="flex flex-col gap-1 md:col-span-3">
                    <label htmlFor="qri-completion-text" className="text-label font-medium text-text-muted">CompletionText</label>
                    <textarea
                      id="qri-completion-text"
                      rows={3}
                      value={requestItems.completionText}
                      onChange={(event) => setRequestItems((prev) => ({ ...prev, completionText: event.target.value }))}
                      aria-label="CompletionText"
                      className="min-h-20 w-full resize-y rounded-[7px] border border-(--input-border-color) bg-(--input-background) px-3 py-2 text-body text-(--input-foreground) outline-none focus:border-(--input-focus-border-color)"
                    />
                  </div>
                </div>
              )}
            </section>

            <section className="rounded-md border border-(--input-border-color) bg-card p-4">
              <div className="mb-3 flex items-center justify-between gap-2">
                <div>
                  <h4 className="text-body font-semibold text-(--color-workbench-foreground)">quest_offer_reward</h4>
                  <p className="text-label text-text-secondary">{t('entityTabs.quest.dialogueAddon.offerRewardDesc')}</p>
                </div>
                {offerReward.exists
                  ? (
                      <Button variant="ghost" size="sm" onClick={() => setOfferReward({ ...EMPTY_OFFER_REWARD_ROW, exists: false })}>
                        {t('entityTabs.quest.dialogueAddon.removeRecord')}
                      </Button>
                    )
                  : (
                      <Button variant="primary" size="sm" onClick={() => setOfferReward({ ...EMPTY_OFFER_REWARD_ROW, exists: true })}>
                        {t('entityTabs.quest.dialogueAddon.createRecord')}
                      </Button>
                    )}
              </div>

              {offerReward.exists && (
                <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
                  {([1, 2, 3, 4] as const).map((slot) => (
                    <div key={`emote-${slot}`} className="flex flex-col gap-1">
                      <label htmlFor={`qor-emote-${slot}`} className="text-label font-medium text-text-muted">{`Emote${slot}`}</label>
                      <NumberField
                        id={`qor-emote-${slot}`}
                        value={offerReward[`emote${slot}`]}
                        onChange={(event) => setOfferReward((prev) => ({ ...prev, [`emote${slot}`]: event.target.value }))}
                        aria-label={`Emote${slot}`}
                      />
                    </div>
                  ))}
                  <div className="flex flex-col gap-1">
                    <label htmlFor="qor-verified-build" className="text-label font-medium text-text-muted">VerifiedBuild</label>
                    <NumberField
                      id="qor-verified-build"
                      value={offerReward.verifiedBuild}
                      onChange={(event) => setOfferReward((prev) => ({ ...prev, verifiedBuild: event.target.value }))}
                      aria-label="VerifiedBuild quest_offer_reward"
                    />
                  </div>
                  {([1, 2, 3, 4] as const).map((slot) => (
                    <div key={`delay-${slot}`} className="flex flex-col gap-1">
                      <label htmlFor={`qor-delay-${slot}`} className="text-label font-medium text-text-muted">{`EmoteDelay${slot}`}</label>
                      <NumberField
                        id={`qor-delay-${slot}`}
                        value={offerReward[`emoteDelay${slot}`]}
                        onChange={(event) => setOfferReward((prev) => ({ ...prev, [`emoteDelay${slot}`]: event.target.value }))}
                        aria-label={`EmoteDelay${slot}`}
                      />
                    </div>
                  ))}
                  <div className="col-span-2 flex flex-col gap-1 md:col-span-5">
                    <label htmlFor="qor-reward-text" className="text-label font-medium text-text-muted">RewardText</label>
                    <textarea
                      id="qor-reward-text"
                      rows={3}
                      value={offerReward.rewardText}
                      onChange={(event) => setOfferReward((prev) => ({ ...prev, rewardText: event.target.value }))}
                      aria-label="RewardText"
                      className="min-h-20 w-full resize-y rounded-[7px] border border-(--input-border-color) bg-(--input-background) px-3 py-2 text-body text-(--input-foreground) outline-none focus:border-(--input-focus-border-color)"
                    />
                  </div>
                </div>
              )}
            </section>

            <section className="rounded-md border border-(--input-border-color) bg-card p-4">
              <div className="mb-3 flex items-center justify-between gap-2">
                <div>
                  <h4 className="text-body font-semibold text-(--color-workbench-foreground)">quest_template_addon</h4>
                  <p className="text-label text-text-secondary">{t('entityTabs.quest.dialogueAddon.templateAddonDesc')}</p>
                </div>
                {addonSupported && (
                  addon.exists
                    ? (
                        <Button variant="ghost" size="sm" onClick={() => setAddon({ ...EMPTY_QUEST_TEMPLATE_ADDON_ROW, exists: false })}>
                          {t('entityTabs.quest.dialogueAddon.removeRecord')}
                        </Button>
                      )
                    : (
                        <Button variant="primary" size="sm" onClick={() => setAddon({ ...EMPTY_QUEST_TEMPLATE_ADDON_ROW, exists: true })}>
                          {t('entityTabs.quest.dialogueAddon.createRecord')}
                        </Button>
                      )
                )}
              </div>

              {!addonSupported && (
                <p className="text-label text-text-muted">
                  {t('entityTabs.quest.dialogueAddon.templateAddonUnsupported')}
                </p>
              )}

              {addonSupported && addon.exists && (
                <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                  {ADDON_NUMBER_FIELDS.map(({ key, label }) => {
                    if (key === 'allowableClasses' || key === 'specialFlags') {
                      const flags = key === 'allowableClasses'
                        ? defs.bitmaskFlags('allowableClass')
                        : defs.bitmaskFlags('questSpecialFlags')
                      const numVal = Number(addon[key]) || 0
                      return (
                        <div key={key} className="flex flex-col gap-1">
                          <label htmlFor={`qta-${key}`} className="text-label font-medium text-text-muted">{label}</label>
                          <BitmaskField
                            id={`qta-${key}`}
                            value={numVal}
                            onValueChange={(next) => setAddon((prev) => ({ ...prev, [key]: String(next) }))}
                            flags={flags}
                            dialogTitle={label}
                            aria-label={label}
                          />
                        </div>
                      )
                    }
                    return (
                      <div key={key} className="flex flex-col gap-1">
                        <label htmlFor={`qta-${key}`} className="text-label font-medium text-text-muted">{label}</label>
                        <NumberField
                          id={`qta-${key}`}
                          value={addon[key]}
                          onChange={(event) => setAddon((prev) => ({ ...prev, [key]: event.target.value }))}
                          aria-label={label}
                        />
                      </div>
                    )
                  })}
                </div>
              )}
            </section>
          </>
        )}
      </div>
    </div>
  )
}
