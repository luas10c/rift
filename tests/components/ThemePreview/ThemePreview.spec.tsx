import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { ThemeCards } from '#/components/ThemePreview/ThemeCards'

const selectThemeMock = vi.fn()
const refreshMock = vi.fn()
const loadThemeColorsMock = vi.fn()

vi.mock('#/theme', async (importOriginal) => {
  const actual = await importOriginal<typeof import('#/theme')>()
  return {
    ...actual,
    getActiveThemeIdentifier: () => 'emerald',
    loadThemeColors: (id: string) => loadThemeColorsMock(id),
    useThemes: () => ({
      themes: [
        { identifier: 'emerald', label: 'Emerald', path: '', selected: true, description: 'Default dark green' },
        { identifier: 'midnight', label: 'Midnight', path: '', selected: false, description: 'Deep blue' }
      ],
      loading: false,
      refresh: refreshMock,
      selectTheme: selectThemeMock
    })
  }
})

describe('ThemeCards', () => {
  beforeEach(() => {
    selectThemeMock.mockReset()
    refreshMock.mockReset()
    loadThemeColorsMock.mockReset()
    loadThemeColorsMock.mockResolvedValue(null)
    selectThemeMock.mockResolvedValue(undefined)
  })

  it('renders a card with an Explorer skeleton ThemePreview for each installed theme', async () => {
    render(<ThemeCards />)

    const emeraldCard = screen.getByRole('radio', { name: 'Emerald' })
    const midnightCard = screen.getByRole('radio', { name: 'Midnight' })

    expect(emeraldCard).toHaveAttribute('aria-checked', 'true')
    expect(midnightCard).toHaveAttribute('aria-checked', 'false')
    expect(screen.getAllByTestId('theme-preview')).toHaveLength(2)

    await waitFor(() => {
      expect(loadThemeColorsMock).toHaveBeenCalledWith('emerald')
    })
    expect(loadThemeColorsMock).toHaveBeenCalledWith('midnight')
  })

  it('applies the clicked theme via selectTheme', async () => {
    render(<ThemeCards />)

    fireEvent.click(screen.getByRole('radio', { name: 'Midnight' }))

    await waitFor(() => {
      expect(selectThemeMock).toHaveBeenCalledWith('midnight')
    })
  })
})
