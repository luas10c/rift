import { beforeEach, describe, expect, it, vi } from 'vitest'

import { loadIcons, __clearIconCache, FALLBACK_ITEM_ICON, resolveItemIconUrl } from '#/utils/item-icons'

vi.mock('#/bridge/resources', () => ({
  ICONS_PROGRESS_EVENT: 'ressources:icons-progress',
  listIconPacks: vi.fn(),
  importItemDisplayInfo: vi.fn(),
  downloadIconPack: vi.fn(),
  cancelIconPack: vi.fn(),
  deleteIconPack: vi.fn(),
  getIconAssetUrls: vi.fn().mockResolvedValue({}),
  listenIconsProgress: vi.fn()
}))

import { getIconAssetUrls } from '#/bridge/resources'

describe('loadIcons', () => {
  beforeEach(() => {
    __clearIconCache()
    vi.mocked(getIconAssetUrls).mockReset()
    vi.mocked(getIconAssetUrls).mockResolvedValue({})
  })

  it('fetches missing icons in one batch and caches them', async () => {
    vi.mocked(getIconAssetUrls).mockResolvedValue({
      '10': 'asset://localhost/AAA.jpg',
      '20': 'asset://localhost/BBB.jpg'
    })

    const first = await loadIcons('12340', [10, 20])
    expect(first).toEqual({ 10: 'asset://localhost/AAA.jpg', 20: 'asset://localhost/BBB.jpg' })
    expect(getIconAssetUrls).toHaveBeenCalledTimes(1)
    expect(getIconAssetUrls).toHaveBeenCalledWith('12340', [10, 20])

    const second = await loadIcons('12340', [10, 20])
    expect(second).toEqual(first)
    expect(getIconAssetUrls).toHaveBeenCalledTimes(1)
  })

  it('caches negative lookups and does not refetch them within the TTL', async () => {
    vi.mocked(getIconAssetUrls).mockResolvedValue({ '10': 'asset://localhost/AAA.jpg' })

    const result = await loadIcons('12340', [10, 99])
    expect(result).toEqual({ 10: 'asset://localhost/AAA.jpg' })

    await loadIcons('12340', [99])
    expect(getIconAssetUrls).toHaveBeenCalledTimes(1)
  })

  it('retries negative lookups after the TTL expires', async () => {
    vi.useFakeTimers()
    try {
      vi.setSystemTime(1_000_000)
      vi.mocked(getIconAssetUrls).mockResolvedValue({})

      await loadIcons('12340', [99])
      expect(getIconAssetUrls).toHaveBeenCalledTimes(1)

      // 59 seconds later — still cached
      vi.setSystemTime(1_000_000 + 59_000)
      await loadIcons('12340', [99])
      expect(getIconAssetUrls).toHaveBeenCalledTimes(1)

      // 61 seconds later — retried (the icon may have finished downloading)
      vi.setSystemTime(1_000_000 + 61_000)
      vi.mocked(getIconAssetUrls).mockResolvedValue({ '99': 'asset://localhost/BBB.jpg' })
      const result = await loadIcons('12340', [99])
      expect(getIconAssetUrls).toHaveBeenCalledTimes(2)
      expect(result).toEqual({ 99: 'asset://localhost/BBB.jpg' })
    } finally {
      vi.useRealTimers()
    }
  })

  it('keeps caches separated per build', async () => {
    vi.mocked(getIconAssetUrls).mockResolvedValue({ '10': 'asset://localhost/CCC.jpg' })

    await loadIcons('12340', [10])
    await loadIcons('18414', [10])

    expect(getIconAssetUrls).toHaveBeenCalledTimes(2)
  })

  it('ignores invalid display ids', async () => {
    const result = await loadIcons('12340', [0, -1, Number.NaN])
    expect(result).toEqual({})
    expect(getIconAssetUrls).not.toHaveBeenCalled()
  })

  it('does not poison the cache when the batch call fails', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    try {
      vi.mocked(getIconAssetUrls).mockRejectedValue(new Error('IPC unavailable'))

      const result = await loadIcons('12340', [10])
      expect(result).toEqual({})
      expect(errorSpy).toHaveBeenCalledTimes(1)

      vi.mocked(getIconAssetUrls).mockResolvedValue({ '10': 'asset://localhost/AAA.jpg' })
      const retry = await loadIcons('12340', [10])
      expect(retry).toEqual({ 10: 'asset://localhost/AAA.jpg' })
    } finally {
      errorSpy.mockRestore()
    }
  })

  it('resolves missing or empty icon URLs to inv_misc_questionmark.png', () => {
    expect(FALLBACK_ITEM_ICON).toContain('inv_misc_questionmark.png')
    expect(resolveItemIconUrl(undefined)).toBe(FALLBACK_ITEM_ICON)
    expect(resolveItemIconUrl(null)).toBe(FALLBACK_ITEM_ICON)
    expect(resolveItemIconUrl('')).toBe(FALLBACK_ITEM_ICON)
    expect(resolveItemIconUrl('data:image/jpeg;base64,AAA')).toBe('data:image/jpeg;base64,AAA')
  })
})
