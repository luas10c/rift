import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'

import { ItemEntryField } from '#/components/ItemEntryField'
import { __clearPreviewCache } from '#/utils/item-preview'
import { __clearIconCache, FALLBACK_ITEM_ICON } from '#/utils/item-icons'

const executeQueryMock = vi.fn()
const getIconAssetUrlsMock = vi.fn()

vi.mock('#/bridge/database', () => ({
  executeQuery: (...args: Array<unknown>) => executeQueryMock(...args)
}))

vi.mock('#/bridge/resources', async (importOriginal) => {
  const actual = await importOriginal<typeof import('#/bridge/resources')>()
  return {
    ...actual,
    getIconAssetUrls: (...args: Array<unknown>) => getIconAssetUrlsMock(...args)
  }
})

const IRONFORGE_ROW = {
  columns: ['entry', 'class', 'subclass', 'name', 'displayid', 'Quality', 'ItemLevel', 'RequiredLevel', 'SellPrice'],
  rows: [[4856, '4', '1', '|cff1eff00Armadura de Placa|r', '710001', '2', '25', '10', '150']],
  limit: 1,
  hasNext: false
}

async function flushDebounce(ms = 200) {
  await vi.advanceTimersByTimeAsync(ms)
}

describe('ItemEntryField', () => {
  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    executeQueryMock.mockReset()
    getIconAssetUrlsMock.mockReset()
    executeQueryMock.mockResolvedValue(IRONFORGE_ROW)
    getIconAssetUrlsMock.mockResolvedValue({ '710001': 'asset://localhost/AAA.png' })
    __clearPreviewCache()
    __clearIconCache()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('queries item_template for a preset entry and shows the item in the tooltip', async () => {
    render(<ItemEntryField value="4856" onChange={() => {}} />)

    await flushDebounce()
    await waitFor(() => {
      expect(executeQueryMock).toHaveBeenCalledWith(expect.objectContaining({
        query: expect.stringContaining('item_template'),
        values: [4856]
      }))
    })

    // hover the icon slot to open the item tooltip (ItemTooltip listens to
    // pointerenter on its wrapper span; pointerover bubbles to it)
    fireEvent.pointerOver(await screen.findByRole('presentation'))

    await flushDebounce()
    expect(await screen.findByText('Armadura de Placa')).toBeInTheDocument()
  })

  it('loads the item icon for the resolved displayId', async () => {
    render(<ItemEntryField value="4856" onChange={() => {}} />)

    await flushDebounce()
    await waitFor(() => {
      expect(getIconAssetUrlsMock).toHaveBeenCalledWith(expect.any(String), [710001])
    })
  })

  it('shows the missing state when the entry does not exist', async () => {
    executeQueryMock.mockResolvedValue({ ...IRONFORGE_ROW, rows: [] })
    render(<ItemEntryField value="999999" onChange={() => {}} />)

    await flushDebounce()
    expect(await screen.findByTitle(/não encontrado/i)).toBeInTheDocument()
    expect(executeQueryMock).toHaveBeenCalledWith(expect.objectContaining({
      query: expect.stringContaining('item_template'),
      values: [999999]
    }))
  })

  it('does not query the database for empty or zero entries', async () => {
    render(<ItemEntryField value="0" onChange={() => {}} />)

    await flushDebounce()
    expect(await screen.findByRole('presentation')).toHaveAttribute('src', FALLBACK_ITEM_ICON)
    expect(executeQueryMock).not.toHaveBeenCalled()
  })

  it('shares one query between two fields bound to the same entry', async () => {
    render(
      <>
        <ItemEntryField value="4856" onChange={() => {}} />
        <ItemEntryField value="4856" onChange={() => {}} />
      </>
    )

    await flushDebounce()
    await waitFor(() => {
      const callsForEntry = executeQueryMock.mock.calls.filter((call) =>
        String((call[0] as { query: string }).query).includes('item_template'))
      expect(callsForEntry).toHaveLength(1)
    })
  })

  it('uses inv_misc_questionmark.png when icon resources are not downloaded or displayId is missing', async () => {
    getIconAssetUrlsMock.mockResolvedValue({})
    render(<ItemEntryField value="4856" onChange={() => {}} />)

    await flushDebounce()
    await waitFor(() => {
      expect(getIconAssetUrlsMock).toHaveBeenCalledWith(expect.any(String), [710001])
    })

    const images = screen.getAllByRole('presentation')
    expect(images.length).toBeGreaterThanOrEqual(1)
    for (const img of images) {
      expect(img).toHaveAttribute('src', FALLBACK_ITEM_ICON)
    }
  })
})
