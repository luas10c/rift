import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'

import { ReferenceEntryField, ReferenceValuePopover } from '#/components/ReferenceEntryField'
import { __clearReferencePreviewCache } from '#/utils/reference-preview'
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

const referenceRows = {
  columns: ['Item', 'Chance', 'MinCount', 'MaxCount', 'GroupId', 'Comment'],
  rows: [
    [884, '50', '1', '2', '0', 'Ghoul Rib'],
    [885, '10', '1', '1', '0', 'Black Metal Axe'],
    [887, '100', '2', '4', '1', '']
  ],
  limit: 500,
  hasNext: false
}

const itemRows = {
  columns: ['entry', 'name', 'Quality', 'displayid'],
  rows: [
    [884, 'Ghoul Rib', '1', '6368'],
    [885, 'Black Metal Axe', '2', '8494'],
    [887, 'Pound of Flesh', '0', '6680']
  ],
  limit: 4,
  hasNext: false
}

describe('ReferenceEntryField', () => {
  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    executeQueryMock.mockReset()
    getIconAssetUrlsMock.mockReset()
    executeQueryMock.mockImplementation((args: { query: string }) => {
      if (args.query.includes('reference_loot_template')) return Promise.resolve(referenceRows)
      return Promise.resolve(itemRows)
    })
    getIconAssetUrlsMock.mockResolvedValue({ 6368: 'asset://localhost/A.png', 8494: 'asset://localhost/B.png', 6680: 'asset://localhost/C.png' })
    __clearReferencePreviewCache()
    __clearPreviewCache()
    __clearIconCache()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('shows the group contents in the popover', async () => {
    render(<ReferenceEntryField value="990001" onChange={() => {}} />)

    await vi.advanceTimersByTimeAsync(200)
    fireEvent.click(screen.getByLabelText('Ver detalhes da referência'))

    expect(await screen.findByText(/Referência/)).toBeInTheDocument()
    expect(await screen.findByText('Ghoul Rib')).toBeInTheDocument()
    expect(screen.getByText('50%')).toBeInTheDocument()
    expect(screen.getByText('Black Metal Axe')).toBeInTheDocument()
    // items resolved with one batched IN query
    const itemQueries = executeQueryMock.mock.calls.filter((call) =>
      String((call[0] as { query: string }).query).includes('item_template'))
    expect(itemQueries).toHaveLength(1)
  })

  it('shows the missing state when the entry has no rows', async () => {
    executeQueryMock.mockImplementation((args: { query: string }) => {
      if (args.query.includes('reference_loot_template')) {
        return Promise.resolve({ ...referenceRows, rows: [] })
      }
      return Promise.resolve(itemRows)
    })
    render(<ReferenceEntryField value="424242" onChange={() => {}} />)

    await vi.advanceTimersByTimeAsync(200)
    fireEvent.click(screen.getByLabelText('Ver detalhes da referência'))
    expect(await screen.findByText(/não encontrada/i)).toBeInTheDocument()
  })

  it('does not query for empty or zero entries', async () => {
    render(<ReferenceEntryField value="0" onChange={() => {}} />)
    await vi.advanceTimersByTimeAsync(200)
    fireEvent.click(screen.getByLabelText('Ver detalhes da referência'))
    expect(await screen.findByText(/Digite o entry/i)).toBeInTheDocument()
    expect(executeQueryMock).not.toHaveBeenCalled()
  })

  it('loads icons for the resolved displayIds', async () => {
    render(<ReferenceEntryField value="990001" onChange={() => {}} />)
    await vi.advanceTimersByTimeAsync(200)
    fireEvent.click(screen.getByLabelText('Ver detalhes da referência'))

    await waitFor(() => {
      expect(getIconAssetUrlsMock).toHaveBeenCalledWith(expect.any(String), [6368, 8494, 6680])
    })
  })
})

describe('ReferenceValuePopover', () => {
  beforeEach(() => {
    executeQueryMock.mockReset()
    getIconAssetUrlsMock.mockReset()
    executeQueryMock.mockImplementation((args: { query: string }) => {
      if (args.query.includes('reference_loot_template')) return Promise.resolve(referenceRows)
      return Promise.resolve(itemRows)
    })
    getIconAssetUrlsMock.mockResolvedValue({})
    __clearReferencePreviewCache()
    __clearIconCache()
  })

  it('fetches lazily on first open and falls back to inv_misc_questionmark.png when icons are missing', async () => {
    render(<ReferenceValuePopover value="990001" />)
    expect(executeQueryMock).not.toHaveBeenCalled()

    fireEvent.click(screen.getByLabelText('Ver referência 990001'))
    expect(await screen.findByText('Ghoul Rib')).toBeInTheDocument()
    expect(executeQueryMock).toHaveBeenCalled()

    const fallbackIcons = screen.getAllByRole('presentation', { hidden: true })
    expect(fallbackIcons.length).toBeGreaterThan(0)
    for (const img of fallbackIcons) {
      expect(img).toHaveAttribute('src', FALLBACK_ITEM_ICON)
    }
  })
})
