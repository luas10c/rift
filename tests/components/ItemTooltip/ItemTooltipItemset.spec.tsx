import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { i18n } from '#/i18n'
import { setActiveConnection } from '#/state/connection'
import { __getDbcCacheStats } from '#/state/dbc-records'
import { __clearTooltipCaches } from '#/utils/item-tooltip-data'

import { ItemTooltip } from '#/components/ItemTooltip/ItemTooltip'

const executeQueryMock = vi.fn()
const getItemSetRecordMock = vi.fn()

vi.mock('#/bridge/database', () => ({
  executeQuery: (...args: unknown[]) => executeQueryMock(...args),
  executeCountQuery: vi.fn().mockResolvedValue(0)
}))

vi.mock('#/bridge/resources', () => ({
  getSpellRecord: vi.fn().mockResolvedValue(null),
  getSharedDbcData: vi.fn().mockResolvedValue({
    castTimes: {},
    ranges: {},
    durations: {},
    radii: {},
    spellIcons: {}
  }),
  getEnchantmentRecord: vi.fn().mockResolvedValue(null),
  getItemSetRecord: (...args: unknown[]) => getItemSetRecordMock(...args),
  getItemSetPieces: vi.fn().mockResolvedValue([]),
  isTauriRuntime: () => false,
  getIconAssetUrls: vi.fn().mockResolvedValue({}),
  spellIconAssetUrl: (path?: string | null) => path ?? null
}))

const SET_NAMES: Record<number, string> = {
  899: 'Gladiator\'s Refuge',
  1031: 'Wrathful Gladiator\'s Refuge'
}

function fullRow(entry: string, name: string, itemset: string) {
  return {
    columns: [
      'entry',
      'name',
      'Quality',
      'class',
      'subclass',
      'displayid',
      'ItemLevel',
      'itemset',
      'armor',
      'block',
      'socketcolor_1',
      'socketbonus',
      'sellprice',
      'maxdurability',
      'description'
    ],
    rows: [
      [entry, name, '5', '2', '3', '39067', '264', itemset, '1200', '0', '0', '0', '10000', '100', '']
    ],
    limit: 1,
    hasNext: false,
    nextCursor: null
  }
}

describe('ItemTooltip item set sequencing', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('en-US')
    __clearTooltipCaches()
    executeQueryMock.mockReset()
    getItemSetRecordMock.mockReset()
    setActiveConnection('AC 3.3.5a 12340', 'azerothcore-335a')
    getItemSetRecordMock.mockImplementation(
      async (_build: unknown, _lang: unknown, id: unknown) => SET_NAMES[id as number] ?? null
    )
    executeQueryMock.mockImplementation(async ({ query, values }: { query: string, values?: unknown[] }) => {
      if (query.includes('WHERE `itemset` =')) {
        const setId = Number(query.match(/`itemset` = (\d+)/)?.[1] ?? 0)
        const pieces
          = setId === 899
            ? [
                ['50817', 'Gladiator\'s Refuge Helm'],
                ['50818', 'Gladiator\'s Refuge Chestpiece']
              ]
            : [
                ['60554', 'Wrathful Gladiator\'s Refuge Helm'],
                ['60555', 'Wrathful Gladiator\'s Refuge Chestpiece']
              ]
        return {
          columns: ['entry', 'name'],
          rows: pieces,
          limit: 100,
          hasNext: false,
          nextCursor: null
        }
      }
      if (query.includes('FROM `item_template`')) {
        const entry = Number(values?.[0] ?? 0)
        const isWrathful = entry === 60554
        return fullRow(
          String(entry),
          isWrathful ? 'Wrathful Gladiator\'s Refuge Helm' : 'Gladiator\'s Refuge Helm',
          isWrathful ? '1031' : '899'
        )
      }
      if (query.includes('`itemset` = 899')) {
        return {
          columns: ['entry', 'name'],
          rows: [
            ['50817', 'Gladiator\'s Refuge Helm'],
            ['50818', 'Gladiator\'s Refuge Chestpiece']
          ],
          limit: 100,
          hasNext: false,
          nextCursor: null
        }
      }
      if (query.includes('`itemset` = 1031')) {
        return {
          columns: ['entry', 'name'],
          rows: [
            ['60554', 'Wrathful Gladiator\'s Refuge Helm'],
            ['60555', 'Wrathful Gladiator\'s Refuge Chestpiece']
          ],
          limit: 100,
          hasNext: false,
          nextCursor: null
        }
      }
      return { columns: [], rows: [], limit: 1, hasNext: false, nextCursor: null }
    })
  })

  it('shows each item own set when hovering two different set items in sequence', async () => {
    const view = render(
      <>
        <ItemTooltip entry={50817} delay={0}>
          <span>gladiator-old</span>
        </ItemTooltip>
        <ItemTooltip entry={60554} delay={0}>
          <span>wrathful</span>
        </ItemTooltip>
      </>
    )

    fireEvent.pointerOver(screen.getByText('gladiator-old'), {
      clientX: 100,
      clientY: 100,
      pointerType: 'mouse'
    })
    await waitFor(() => {
      expect(screen.getByTestId('wow-item-tooltip')).toHaveTextContent('Set: Gladiator\'s Refuge (0/2)')
    })

    fireEvent.pointerOut(screen.getByText('gladiator-old'))
    fireEvent.pointerOver(screen.getByText('wrathful'), {
      clientX: 100,
      clientY: 100,
      pointerType: 'mouse'
    })
    await waitFor(() => {
      expect(screen.getByTestId('wow-item-tooltip')).toHaveTextContent(
        'Set: Wrathful Gladiator\'s Refuge (0/2)'
      )
    })
    expect(screen.getByTestId('wow-item-tooltip')).not.toHaveTextContent('Set: Gladiator\'s Refuge (0/2)')

    view.unmount()
    expect(__getDbcCacheStats().itemSets).toBe(0)
  })

  it('filters a shared 30-piece PvP itemset down to the hovered Wrathful 5-piece tier (0/5 instead of 0/30)', async () => {
    const seasons = [
      { prefix: 'Savage Gladiator\'s Plate', ilvl: '200', base: 40700 },
      { prefix: 'Hateful Gladiator\'s Plate', ilvl: '200', base: 40800 },
      { prefix: 'Deadly Gladiator\'s Plate', ilvl: '213', base: 40900 },
      { prefix: 'Furious Gladiator\'s Plate', ilvl: '232', base: 41000 },
      { prefix: 'Relentless Gladiator\'s Plate', ilvl: '251', base: 41100 },
      { prefix: 'Wrathful Gladiator\'s Plate', ilvl: '270', base: 51500 }
    ]
    const slots = [
      { label: 'Helm', inv: '1' },
      { label: 'Shoulders', inv: '3' },
      { label: 'Chestpiece', inv: '5' },
      { label: 'Gauntlets', inv: '10' },
      { label: 'Legguards', inv: '7' }
    ]
    const allThirtyRows = seasons.flatMap((s) =>
      slots.map((slot, idx) => [String(s.base + idx), `${s.prefix} ${slot.label}`, slot.inv, s.ilvl]))

    getItemSetRecordMock.mockResolvedValue('Gladiator\'s Battlegear')
    executeQueryMock.mockImplementation(async ({ query }: { query: string }) => {
      if (query.includes('WHERE `itemset` =')) {
        return {
          columns: ['entry', 'name', 'InventoryType', 'ItemLevel'],
          rows: allThirtyRows,
          limit: 200,
          hasNext: false,
          nextCursor: null
        }
      }
      return {
        columns: [
          'entry',
          'name',
          'Quality',
          'class',
          'subclass',
          'displayid',
          'ItemLevel',
          'InventoryType',
          'itemset',
          'armor',
          'block',
          'socketcolor_1',
          'socketbonus',
          'sellprice',
          'maxdurability',
          'description'
        ],
        rows: [
          ['51500', 'Wrathful Gladiator\'s Plate Helm', '4', '4', '4', '65000', '270', '1', '763', '2000', '0', '0', '0', '10000', '100', '']
        ],
        limit: 1,
        hasNext: false,
        nextCursor: null
      }
    })

    const view = render(
      <ItemTooltip entry={51500} delay={0}>
        <span>wrathful-helm</span>
      </ItemTooltip>
    )

    fireEvent.pointerOver(screen.getByText('wrathful-helm'), {
      clientX: 100,
      clientY: 100,
      pointerType: 'mouse'
    })

    await waitFor(() => {
      expect(screen.getByTestId('wow-item-tooltip')).toHaveTextContent('Set: Gladiator\'s Battlegear (0/5)')
    })
    const tooltip = screen.getByTestId('wow-item-tooltip')
    expect(tooltip).toHaveTextContent('Wrathful Gladiator\'s Plate Helm')
    expect(tooltip).toHaveTextContent('Wrathful Gladiator\'s Plate Legguards')
    expect(tooltip).not.toHaveTextContent('Deadly Gladiator\'s Plate Helm')
    expect(tooltip).not.toHaveTextContent('Savage Gladiator\'s Plate Helm')

    view.unmount()
  })
})
