import { describe, expect, it } from 'vitest'

import {
  buildEntityChatPrompts,
  extractJsonFromAiText,
  parseAndSanitizeEntityReply
} from '#/ai/entity-ai-adapter'

describe('entity-ai-adapter', () => {
  it('extracts JSON from raw text, markdown fences, or prose', () => {
    expect(extractJsonFromAiText('{"reply":"ok","patch":{}}')).toEqual({ reply: 'ok', patch: {} })
    expect(extractJsonFromAiText('Result:\n```json\n{"reply":"done","patch":{"name":"Boss"}}\n```')).toEqual({
      reply: 'done',
      patch: { name: 'Boss' }
    })
  })

  it('handles conversational replies without forcing a patch', () => {
    const form = { entry: '1234', name: 'Guard', minlevel: '60', maxlevel: '60' }
    const res = parseAndSanitizeEntityReply({
      rawText: 'The npcflag field is a bitmask that controls vendor, gossip, and trainer flags.',
      entityType: 'creature',
      engine: 'azerothcore-335a',
      currentForm: form
    })
    expect(res.reply).toContain('npcflag')
    expect(res.diff).toHaveLength(0)
    expect(res.patch).toEqual({})
  })

  it('sanitizes creature, gameobject, and quest patches and protects primary keys', () => {
    const creatureRes = parseAndSanitizeEntityReply({
      rawText: JSON.stringify({
        reply: 'Adjusted creature rank and level.',
        patch: { entry: '99999', name: 'Archon Boss', minlevel: 80, maxlevel: 83, rank: 3, bogus_col: 1 }
      }),
      entityType: 'creature',
      engine: 'azerothcore-335a',
      currentForm: { entry: '500', name: 'Guard', minlevel: '60', maxlevel: '60', rank: '0' }
    })
    expect(creatureRes.patch.entry).toBeUndefined()
    expect(creatureRes.patch.name).toBe('Archon Boss')
    expect(creatureRes.patch.rank).toBe('3')
    expect(creatureRes.warnings.some((w) => w.includes('entry'))).toBe(true)
    expect(creatureRes.warnings.some((w) => w.includes('bogus_col'))).toBe(true)

    const goRes = parseAndSanitizeEntityReply({
      rawText: JSON.stringify({
        reply: 'Resized chest.',
        patch: { entry: '1', name: 'Ancient Chest', size: '1.5' }
      }),
      entityType: 'gameobject',
      engine: 'azerothcore-335a',
      currentForm: { entry: '200', name: 'Chest', size: '1' }
    })
    expect(goRes.patch.entry).toBeUndefined()
    expect(goRes.patch.size).toBe('1.5')

    const questRes = parseAndSanitizeEntityReply({
      rawText: JSON.stringify({
        reply: 'Rewrote quest title and description.',
        patch: { id: '1', logtitle: 'Into the Abyss', questlevel: 80 }
      }),
      entityType: 'quest',
      engine: 'azerothcore-335a',
      currentForm: { id: '300', logtitle: 'Old Quest', questlevel: '70' }
    })
    expect(questRes.patch.id).toBeUndefined()
    expect(questRes.patch.logtitle).toBe('Into the Abyss')
    expect(questRes.patch.questlevel).toBe('80')
  })

  it('includes conversation history and active engine extension in prompts', () => {
    const prompts = buildEntityChatPrompts({
      entityType: 'quest',
      engine: 'trinitycore-335a',
      hasRecord: true,
      currentForm: { id: '100', logtitle: 'Test Quest', questdescription: 'Do something' },
      history: [{ role: 'user', content: 'Make it sound darker' }],
      userMessage: 'Also raise the level to 80'
    })
    expect(prompts.systemPrompt).toContain('quest_template')
    expect(prompts.systemPrompt).toContain('trinitycore-335a')
    expect(prompts.userPrompt).toContain('Make it sound darker')
    expect(prompts.userPrompt).toContain('Also raise the level to 80')
  })

  it('parses search and load actions when no record is open yet', () => {
    const prompts = buildEntityChatPrompts({
      entityType: 'item',
      engine: 'azerothcore-335a',
      hasRecord: false,
      currentForm: { entry: '', name: '' },
      history: [],
      userMessage: 'Search for Shadowmourne'
    })
    expect(prompts.userPrompt).toContain('NONE')

    const searchReply = parseAndSanitizeEntityReply({
      rawText: JSON.stringify({
        reply: 'Searching for Shadowmourne...',
        action: { type: 'search', query: 'Shadowmourne' },
        patch: {}
      }),
      entityType: 'item',
      engine: 'azerothcore-335a',
      currentForm: { entry: '', name: '' }
    })
    expect(searchReply.action).toEqual({ type: 'search', query: 'Shadowmourne' })

    const loadReply = parseAndSanitizeEntityReply({
      rawText: JSON.stringify({
        reply: 'Opening item #49623.',
        action: { type: 'load', id: 49623 },
        patch: {}
      }),
      entityType: 'item',
      engine: 'azerothcore-335a',
      currentForm: { entry: '', name: '' }
    })
    expect(loadReply.action).toEqual({ type: 'load', id: 49623 })
  })

  it('builds SQL-capable prompts and parses SQL replies for gossip, waypoints, and conditions', () => {
    const gossipPrompt = buildEntityChatPrompts({
      entityType: 'gossip',
      engine: 'azerothcore-335a',
      hasRecord: true,
      currentForm: {},
      contextNote: 'MenuID: 5000',
      history: [],
      userMessage: 'Add a vendor option to menu 5000'
    })
    expect(gossipPrompt.systemPrompt).toContain('gossip_menu')
    expect(gossipPrompt.userPrompt).toContain('MenuID: 5000')

    const condReply = parseAndSanitizeEntityReply({
      rawText: JSON.stringify({
        reply: 'Generated quest completion condition.',
        sql: [
          'INSERT INTO conditions (SourceTypeOrReferenceId, SourceGroup, SourceEntry, ConditionTypeOrReference, ConditionValue1) VALUES (15, 5000, 0, 8, 12345);'
        ]
      }),
      entityType: 'conditions',
      engine: 'azerothcore-335a',
      currentForm: {}
    })
    expect(condReply.sql).toHaveLength(1)
    expect(condReply.sql[0]).toContain('INSERT INTO conditions')

    const wpPrompt = buildEntityChatPrompts({
      entityType: 'waypoints',
      engine: 'trinitycore-335a',
      hasRecord: false,
      currentForm: {},
      history: [],
      userMessage: 'Search patrol path 1001'
    })
    expect(wpPrompt.systemPrompt).toContain('waypoint_data')
  })
})
