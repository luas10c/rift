import { describe, expect, it } from 'vitest'

import {
  EMPTY_OFFER_REWARD_ROW,
  EMPTY_QUEST_TEMPLATE_ADDON_ROW,
  EMPTY_REQUEST_ITEMS_ROW,
  buildQuestDialogueAddonStatements,
  mapQuestOfferRewardRow,
  mapQuestRequestItemsRow,
  mapQuestTemplateAddonRow
} from '#/utils/quest-dialogue-addon-sql'

describe('quest-dialogue-addon-sql', () => {
  it('maps request_items, offer_reward, and template_addon rows', () => {
    const req = mapQuestRequestItemsRow([1, 2, 'Bring me the orb.', 12340])
    expect(req).toEqual({
      exists: true,
      emoteOnComplete: '1',
      emoteOnIncomplete: '2',
      emoteOnCompleteDelay: '0',
      emoteOnIncompleteDelay: '0',
      completionText: 'Bring me the orb.',
      verifiedBuild: '12340'
    })

    // TrinityCore 3.3.5a carries the delay columns.
    const tcReq = mapQuestRequestItemsRow([1, 2, 3, 4, 'Bring me the orb.', 12340], 'trinitycore-335a')
    expect(tcReq.emoteOnComplete).toBe('1')
    expect(tcReq.emoteOnIncomplete).toBe('2')
    expect(tcReq.emoteOnCompleteDelay).toBe('3')
    expect(tcReq.emoteOnIncompleteDelay).toBe('4')

    const offer = mapQuestOfferRewardRow([5, 0, 0, 0, 100, 0, 0, 0, 'Well done!', 12340])
    expect(offer.exists).toBe(true)
    expect(offer.emote1).toBe('5')
    expect(offer.emoteDelay1).toBe('100')
    expect(offer.rewardText).toBe('Well done!')

    const addon = mapQuestTemplateAddonRow([80, 0, 0, 100, 102, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 2])
    expect(addon.exists).toBe(true)
    expect(addon.prevQuestId).toBe('100')
    expect(addon.nextQuestId).toBe('102')
    expect(addon.breadcrumbForQuestId).toBe('0')
    expect(addon.specialFlags).toBe('2')
  })

  it('emits statements only for dirty sections', () => {
    const statements = buildQuestDialogueAddonStatements(900, {
      requestItems: {
        baseline: { ...EMPTY_REQUEST_ITEMS_ROW },
        current: {
          exists: true,
          emoteOnComplete: '1',
          emoteOnIncomplete: '0',
          completionText: 'It\'s ready.',
          verifiedBuild: '0'
        }
      },
      offerReward: {
        baseline: { ...EMPTY_OFFER_REWARD_ROW },
        current: { ...EMPTY_OFFER_REWARD_ROW }
      },
      addon: {
        baseline: { ...EMPTY_QUEST_TEMPLATE_ADDON_ROW, exists: true },
        current: { ...EMPTY_QUEST_TEMPLATE_ADDON_ROW, exists: false }
      }
    })

    expect(statements).toHaveLength(3)
    expect(statements[0]).toBe('DELETE FROM `quest_request_items` WHERE `ID` = 900;')
    expect(statements[1]).toContain('INSERT INTO `quest_request_items`')
    expect(statements[1]).toContain('\'It\'\'s ready.\'')
    expect(statements[2]).toBe('DELETE FROM `quest_template_addon` WHERE `ID` = 900;')
  })
})
