import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { i18n } from '#/i18n'
import { setActiveConnection } from '#/state/connection'
import { __getDbcCacheStats } from '#/state/dbc-records'
import { __clearTooltipCaches } from '#/utils/item-tooltip-data'

import { ItemTooltip } from '#/components/ItemTooltip/ItemTooltip'

const executeQueryMock = vi.fn()
const getSpellRecordMock = vi.fn()
const getSharedDbcDataMock = vi.fn()
const getEnchantmentRecordMock = vi.fn()
const getItemSetRecordMock = vi.fn()

vi.mock('#/bridge/database', () => ({
  executeQuery: (...args: unknown[]) => executeQueryMock(...args),
  executeCountQuery: vi.fn().mockResolvedValue(0)
}))

vi.mock('#/bridge/resources', () => ({
  getSpellRecord: (...args: unknown[]) => getSpellRecordMock(...args),
  getSharedDbcData: (...args: unknown[]) => getSharedDbcDataMock(...args),
  getEnchantmentRecord: (...args: unknown[]) => getEnchantmentRecordMock(...args),
  getItemSetRecord: (...args: unknown[]) => getItemSetRecordMock(...args),
  getItemSetPieces: vi.fn().mockResolvedValue([]),
  isTauriRuntime: () => false,
  getIconAssetUrls: vi.fn().mockResolvedValue({}),
  spellIconAssetUrl: (path?: string | null) => path ?? null
}))

describe('ItemTooltip (entry path)', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('en-US')
    __clearTooltipCaches()
    executeQueryMock.mockReset()
    getSpellRecordMock.mockReset()
    getSharedDbcDataMock.mockReset()
    getEnchantmentRecordMock.mockReset()
    getItemSetRecordMock.mockReset()

    setActiveConnection('AC 3.3.5a 12340', 'azerothcore-335a')
    getSharedDbcDataMock.mockResolvedValue({
      castTimes: {},
      ranges: {},
      durations: {},
      radii: {},
      spellIcons: {}
    })
    getSpellRecordMock.mockResolvedValue(null)
    getEnchantmentRecordMock.mockResolvedValue(null)
    getItemSetRecordMock.mockImplementation(
      async (_build: unknown, _lang: unknown, id: unknown) =>
        id === 899 ? 'Lightsworn Garb' : null
    )
    executeQueryMock.mockResolvedValue({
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
        [
          '50817',
          'Sanctified by the Light',
          '5',
          '2',
          '3',
          '39067',
          '264',
          '899',
          '1200',
          '0',
          '0',
          '0',
          '10000',
          '100',
          ''
        ]
      ],
      limit: 1,
      hasNext: false,
      nextCursor: null
    })
  })

  it('shows the resolved item set name for a set armor on hover and releases on unmount', async () => {
    const view = render(
      <ItemTooltip entry={50817} delay={0}>
        <span>item</span>
      </ItemTooltip>
    )

    fireEvent.pointerOver(screen.getByText('item'), {
      clientX: 100,
      clientY: 100,
      pointerType: 'mouse'
    })

    await waitFor(() => {
      expect(screen.getByTestId('wow-item-tooltip')).toHaveTextContent('Set: Lightsworn Garb')
    })
    expect(getItemSetRecordMock).toHaveBeenCalledWith('12340', 'en-US', 899)
    expect(__getDbcCacheStats().itemSets).toBe(1)

    view.unmount()
    expect(__getDbcCacheStats().itemSets).toBe(0)
  })
})
