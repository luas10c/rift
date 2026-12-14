import { afterEach, describe, expect, it } from 'vitest'

import { clearExtensionEngines, registerExtensionEngine } from '#/engines/registry'
import azerothcoreSpec from '../../src-tauri/src/extension/builtin/engine-azerothcore-335a/engine.json'
import {
  broadcastTextSaveStatements,
  broadcastTextSearchQuery,
  createEmptyBroadcastTextRow,
  createEmptyGossipMenuRow,
  createEmptyGossipOptionRow,
  createEmptyNpcTextRecord,
  gossipMenuFullSyncStatements,
  gossipMenuOptionsSelectSql,
  gossipMenuSelectSql,
  invalidGossipMenuRows,
  invalidGossipOptionRows,
  invalidNpcTextRecord,
  isUnknownColumnError,
  mapGossipMenuRow,
  mapGossipOptionRow,
  mapNpcTextRow,
  npcTextSaveStatements,
  npcTextSelectSql,
  resolveGossipSchema,
  runWithVerifiedFallback
} from '#/utils/gossip-sql'

afterEach(() => {
  clearExtensionEngines()
})

describe('gossip-sql', () => {
  it('resolves AC/TC gossip and broadcast schemas from engine extensions', () => {
    const ac = resolveGossipSchema('azerothcore-335a')
    expect(ac.menu.menuIdColumn).toBe('MenuID')
    expect(ac.menu.textIdColumn).toBe('TextID')
    expect(ac.menu.verifiedColumn).toBeNull()
    expect(ac.option.optionBroadcastTextIdColumn).toBe('OptionBroadcastTextID')
    expect(ac.npcText.probabilityPrefix).toBe('Probability')
    expect(ac.npcText.broadcastTextIdPrefix).toBe('BroadcastTextID')
    expect(ac.broadcastText.supported).toBe(true)

    const tc = resolveGossipSchema('trinitycore-335a')
    expect(tc.menu.verifiedColumn).toBe('VerifiedBuild')
    expect(tc.option.optionIdColumn).toBe('OptionID')
    // TrinityCore 3.3.5a npc_text carries lang0..7.
    expect(tc.npcText.languagePrefix).toBe('lang')
    expect(tc.broadcastText.supported).toBe(true)
  })

  it('resolves SkyFire 5.4.8 gossip/npc_text schema and disables broadcast_text', () => {
    const sf = resolveGossipSchema('skyfire-548')
    expect(sf.menu.menuIdColumn).toBe('MenuID')
    expect(sf.menu.textIdColumn).toBe('TextID')
    expect(sf.menu.verifiedColumn).toBe('VerifiedBuild')

    expect(sf.option.menuIdColumn).toBe('MenuID')
    expect(sf.option.optionIdColumn).toBe('OptionID')
    expect(sf.option.optionNpcFlagColumn).toBe('OptionNpcflag')
    expect(sf.option.optionBroadcastTextIdColumn).toBe('OptionBroadcastTextID')
    expect(sf.option.verifiedColumn).toBe('VerifiedBuild')

    expect(sf.npcText.probabilityPrefix).toBe('prob')
    expect(sf.npcText.languagePrefix).toBe('lang')
    expect(sf.npcText.broadcastTextIdPrefix).toBeNull()
    expect(sf.npcText.verifiedColumn).toBe('WDBVerified')

    expect(sf.broadcastText.supported).toBe(false)
    expect(sf.supportsBroadcastText).toBe(false)
  })

  it('resolves CMaNGOS snake_case gossip schema and omits absent optional columns', () => {
    for (const engine of ['cmangos-wotlk', 'cmangos-tbc', 'cmangos-classic'] as const) {
      const schema = resolveGossipSchema(engine)
      expect(schema.menu.menuIdColumn).toBe('entry')
      expect(schema.menu.textIdColumn).toBe('text_id')
      expect(schema.menu.verifiedColumn).toBeNull()

      expect(schema.option.menuIdColumn).toBe('menu_id')
      expect(schema.option.optionIdColumn).toBe('id')
      // CMaNGOS gossip_menu_option carries option_id (type), option_broadcast_text and box_broadcast_text.
      expect(schema.option.optionTypeColumn).toBe('option_id')
      expect(schema.option.optionBroadcastTextIdColumn).toBe('option_broadcast_text')
      expect(schema.option.boxBroadcastTextIdColumn).toBe('box_broadcast_text')
      expect(schema.option.verifiedColumn).toBeNull()

      expect(schema.npcText.probabilityPrefix).toBe('Prob')
      expect(schema.npcText.languagePrefix).toBe('lang')
      expect(schema.npcText.broadcastTextIdPrefix).toBeNull()
      expect(schema.npcText.verifiedColumn).toBeNull()
      expect(schema.broadcastText.supported).toBe(false)
    }

    const menuRow = createEmptyGossipMenuRow(1200)
    menuRow.textId = '4500'
    const optRow = createEmptyGossipOptionRow(1200, 0)
    optRow.optionText = 'Show me what\'s for sale.'
    optRow.optionType = '2'
    optRow.optionNpcFlag = '128'

    const cmgSql = gossipMenuFullSyncStatements(1200, [menuRow], [optRow], 'cmangos-wotlk')
    expect(cmgSql[1]).toBe('INSERT INTO `gossip_menu` (`entry`, `text_id`) VALUES (1200, 4500);')
    expect(cmgSql[3]).toContain('`menu_id`, `id`, `option_icon`, `option_text`, `option_broadcast_text`, `option_id`, `npc_option_npcflag`')
    expect(cmgSql[3]).toContain('`box_broadcast_text`')
    expect(cmgSql[3]).not.toContain('VerifiedBuild')

    const cmgSelect = gossipMenuOptionsSelectSql('cmangos-wotlk')
    expect(cmgSelect).toContain('`menu_id`, `id`, `option_icon`, `option_text`, `option_broadcast_text`, `option_id`')
    expect(cmgSelect).toContain('`box_broadcast_text`')
  })

  it('builds transactional DELETE + INSERT SQL for AzerothCore and SkyFire menus', () => {
    const menuRow = createEmptyGossipMenuRow(1200)
    menuRow.textId = '4500'
    menuRow.verifiedBuild = '12340'

    const optRow = createEmptyGossipOptionRow(1200, 0)
    optRow.optionText = 'Show me what\'s for sale.'
    optRow.optionType = '2'
    optRow.optionNpcFlag = '128'
    optRow.optionBroadcastTextId = '991'
    optRow.verifiedBuild = '12340'

    const acSql = gossipMenuFullSyncStatements(1200, [menuRow], [optRow], 'azerothcore-335a')
    expect(acSql[0]).toBe('DELETE FROM `gossip_menu` WHERE `MenuID` = 1200;')
    expect(acSql[1]).toBe('INSERT INTO `gossip_menu` (`MenuID`, `TextID`) VALUES (1200, 4500);')
    expect(acSql[2]).toBe('DELETE FROM `gossip_menu_option` WHERE `MenuID` = 1200;')
    expect(acSql[3]).toContain('`OptionBroadcastTextID`')
    expect(acSql[3]).toContain('\'Show me what\'\'s for sale.\'')

    const tcSql = gossipMenuFullSyncStatements(1200, [menuRow], [optRow], 'trinitycore-335a')
    expect(tcSql[1]).toBe('INSERT INTO `gossip_menu` (`MenuID`, `TextID`, `VerifiedBuild`) VALUES (1200, 4500, 12340);')

    const sfSql = gossipMenuFullSyncStatements(1200, [menuRow], [optRow], 'skyfire-548')
    expect(sfSql[0]).toBe('DELETE FROM `gossip_menu` WHERE `MenuID` = 1200;')
    expect(sfSql[1]).toBe('INSERT INTO `gossip_menu` (`MenuID`, `TextID`, `VerifiedBuild`) VALUES (1200, 4500, 12340);')
    expect(sfSql[2]).toBe('DELETE FROM `gossip_menu_option` WHERE `MenuID` = 1200;')
    expect(sfSql[3]).toContain('`OptionBroadcastTextID`')
    expect(sfSql[3]).toContain('`VerifiedBuild`')
    expect(sfSql[3]).toContain('`MenuID`, `OptionID`, `OptionIcon`, `OptionText`, `OptionBroadcastTextID`, `OptionType`, `OptionNpcflag`')
  })

  it('builds npc_text select/save statements respecting core slot columns', () => {
    const sfSelect = npcTextSelectSql('skyfire-548')
    expect(sfSelect).toContain('`prob0`')
    expect(sfSelect).toContain('`lang0`')
    expect(sfSelect).toContain('`WDBVerified`')
    expect(sfSelect).not.toContain('BroadcastTextID0')

    const tcSelect = npcTextSelectSql('trinitycore-335a')
    expect(tcSelect).toContain('`Probability0`')
    expect(tcSelect).toContain('`BroadcastTextID0`')
    expect(tcSelect).toContain('`lang0`')

    const rec = createEmptyNpcTextRecord(55, 8)
    rec.slots[0].text0 = 'Greetings, $N.'
    rec.slots[0].broadcastTextId = '700'
    const tcSave = npcTextSaveStatements(rec, 'trinitycore-335a')
    expect(tcSave[0]).toBe('DELETE FROM `npc_text` WHERE `ID` = 55;')
    expect(tcSave[1]).toContain('\'Greetings, $N.\'')
    expect(tcSave[1]).toContain('700')
  })

  it('maps rows and supports runtime-registered custom engine extensions', () => {
    const reg = registerExtensionEngine('ext.custom-gossip', {
      ...azerothcoreSpec,
      id: 'custom-gossip-core',
      label: 'Custom Gossip Core',
      shortLabel: 'CUSTOM',
      default: false,
      tables: {
        ...azerothcoreSpec.tables,
        gossip_menu: {
          table: 'custom_gossip_menu',
          menuIdColumn: 'menu_key',
          textIdColumn: 'text_key',
          verifiedColumn: null
        },
        gossip_menu_option: {
          ...azerothcoreSpec.tables.gossip_menu_option,
          table: 'custom_gossip_option',
          menuIdColumn: 'menu_key'
        }
      }
    })
    expect(reg.ok).toBe(true)

    expect(gossipMenuSelectSql('custom-gossip-core')).toBe(
      'SELECT `menu_key`, `text_key` FROM `custom_gossip_menu` WHERE `menu_key` = ? ORDER BY `text_key` ASC'
    )
    expect(gossipMenuOptionsSelectSql('custom-gossip-core')).toContain('FROM `custom_gossip_option` WHERE `menu_key` = ?')

    const mappedMenu = mapGossipMenuRow([12, 34], false)
    expect(mappedMenu.menuId).toBe('12')
    expect(mappedMenu.textId).toBe('34')

    const mappedOpt = mapGossipOptionRow([12, 0, 1, 'Buy gear', 0, 2, 128, 0, 0, 0, 0, '', 0, 12340])
    expect(mappedOpt.optionText).toBe('Buy gear')
    expect(mappedOpt.optionType).toBe('2')

    const mappedNpc = mapNpcTextRow([77, 'Hello', '', 1, 501, 12340], 'trinitycore-335a')
    expect(mappedNpc.id).toBe('77')
    expect(mappedNpc.slots[0].text0).toBe('Hello')
    expect(mappedNpc.slots[0].broadcastTextId).toBe('501')
  })

  it('validates menu rows, option rows, npc_text records, and builds broadcast_text SQL', () => {
    const badMenu = createEmptyGossipMenuRow(10)
    badMenu.textId = 'abc'
    expect(invalidGossipMenuRows([badMenu])).toEqual([1])

    const badOpt = createEmptyGossipOptionRow(10, 0)
    badOpt.optionId = '-5'
    expect(invalidGossipOptionRows([badOpt])).toEqual([1])

    const badNpc = createEmptyNpcTextRecord(0, 8)
    expect(invalidNpcTextRecord(badNpc)).not.toBeNull()

    const btSearch = broadcastTextSearchQuery({ query: 'Stormwind', limit: 25 }, 'azerothcore-335a')
    expect(btSearch.sql).toContain('FROM `broadcast_text`')
    expect(btSearch.values).toEqual(['%Stormwind%', '%Stormwind%'])

    const btRow = createEmptyBroadcastTextRow(900)
    btRow.maleText = 'For the Alliance!'
    const btSave = broadcastTextSaveStatements(btRow, 'azerothcore-335a')
    expect(btSave[0]).toBe('DELETE FROM `broadcast_text` WHERE `ID` = 900;')
    expect(btSave[1]).toContain('\'For the Alliance!\'')
  })

  it('falls back when an optional verifiedColumn is missing from the live database', async () => {
    expect(
      isUnknownColumnError(
        new Error('MySQL error: MySqlError { ERROR 1054 (42S22): Unknown column \'VerifiedBuild\' in \'field list\' }'),
        'VerifiedBuild'
      )
    ).toBe(true)
    expect(
      isUnknownColumnError(new Error('Connection lost'), 'VerifiedBuild')
    ).toBe(false)

    let calls = 0
    const { result, verifiedDisabled } = await runWithVerifiedFallback('VerifiedBuild', async (col) => {
      calls += 1
      if (col) {
        throw new Error('MySQL error: MySqlError { ERROR 1054 (42S22): Unknown column \'VerifiedBuild\' in \'field list\' }')
      }
      return 'ok-without-verified'
    })
    expect(calls).toBe(2)
    expect(verifiedDisabled).toBe(true)
    expect(result).toBe('ok-without-verified')
    expect(gossipMenuOptionsSelectSql('azerothcore-335a', { optionVerifiedColumn: null })).not.toContain('`VerifiedBuild`')
  })
})
