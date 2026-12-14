import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { __clearResolvedItemIconCache, ItemIcon } from '#/components/ItemIcon'

const getIconAssetUrlsMock = vi.fn()
const isTauriRuntimeMock = vi.fn()

vi.mock('#/bridge/resources', () => ({
  isTauriRuntime: () => isTauriRuntimeMock(),
  getIconAssetUrls: (build: string, displayIds: number[]) => getIconAssetUrlsMock(build, displayIds)
}))

import { FALLBACK_ITEM_ICON } from '#/utils/item-icons'

describe('ItemIcon', () => {
  beforeEach(() => {
    __clearResolvedItemIconCache()
    getIconAssetUrlsMock.mockReset()
    isTauriRuntimeMock.mockReset()
  })

  it('uses inv_misc_questionmark.png fallback when icon is missing from local pack', async () => {
    isTauriRuntimeMock.mockReturnValue(true)
    getIconAssetUrlsMock.mockResolvedValue({})

    render(<ItemIcon displayId={999999} />)

    await waitFor(() => {
      expect(getIconAssetUrlsMock).toHaveBeenCalledWith('12340', [999999])
    })
    expect(screen.getByRole('presentation')).toHaveAttribute('src', FALLBACK_ITEM_ICON)
  })

  it('resolves local pack asset URL and refreshes when cache is cleared', async () => {
    isTauriRuntimeMock.mockReturnValue(true)
    getIconAssetUrlsMock
      .mockResolvedValueOnce({ 1234: 'asset://localhost/AAA.jpg' })
      .mockResolvedValueOnce({ 1234: 'asset://localhost/BBB.jpg' })

    render(<ItemIcon displayId={1234} />)

    await waitFor(() => {
      expect(screen.getByRole('presentation')).toHaveAttribute(
        'src',
        'asset://localhost/AAA.jpg'
      )
    })

    __clearResolvedItemIconCache()

    await waitFor(() => {
      expect(screen.getByRole('presentation')).toHaveAttribute(
        'src',
        'asset://localhost/BBB.jpg'
      )
    })
  })

  it('falls back to inv_misc_questionmark.png if resolved image fails to load', async () => {
    isTauriRuntimeMock.mockReturnValue(true)
    getIconAssetUrlsMock.mockResolvedValue({ 77: 'asset://localhost/BROKEN.jpg' })

    render(<ItemIcon displayId={77} />)

    const img = await screen.findByRole('presentation')
    await waitFor(() => {
      expect(img).toHaveAttribute('src', 'asset://localhost/BROKEN.jpg')
    })

    fireEvent.error(img)
    expect(img).toHaveAttribute('src', FALLBACK_ITEM_ICON)
  })

  it('forwards optional build prop to getIconAssetUrls when provided', async () => {
    isTauriRuntimeMock.mockReturnValue(true)
    getIconAssetUrlsMock.mockResolvedValue({ 555: 'asset://localhost/CCC.jpg' })

    render(<ItemIcon displayId={555} build="18414" />)

    await waitFor(() => {
      expect(getIconAssetUrlsMock).toHaveBeenCalledWith('18414', [555])
    })
    expect(screen.getByRole('presentation')).toHaveAttribute(
      'src',
      'asset://localhost/CCC.jpg'
    )
  })
})
