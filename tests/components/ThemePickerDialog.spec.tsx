import * as React from 'react'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { ThemePickerDialog } from '#/components/ThemePickerDialog'

const listThemesMock = vi.fn()
const selectThemeMock = vi.fn()
const previewThemeColorsMock = vi.fn()
const setActiveThemeMock = vi.fn()
const getActiveThemeIdentifierMock = vi.fn()

vi.mock('#/theme', async () => {
  const actual = await vi.importActual<typeof import('#/theme')>('#/theme')
  return {
    ...actual,
    listThemes: (...args: Array<unknown>) => listThemesMock(...args),
    defineThemeColors: (...args: Array<unknown>) => selectThemeMock(...args),
    previewThemeColors: (...args: Array<unknown>) => previewThemeColorsMock(...args),
    setActiveTheme: (...args: Array<unknown>) => setActiveThemeMock(...args),
    getActiveThemeIdentifier: (...args: Array<unknown>) => getActiveThemeIdentifierMock(...args),
    useThemes: () => {
      const [themes, setThemes] = React.useState([
        { identifier: 'emerald', label: 'Emerald', path: '', selected: true },
        { identifier: 'midnight', label: 'Midnight', path: '', selected: false },
        { identifier: 'dark', label: 'Dark', path: '', selected: false }
      ])
      const refresh = async () => {
        const res = await listThemesMock()
        if (Array.isArray(res)) {
          setThemes(res)
          return res
        }
        return undefined
      }
      return {
        themes,
        loading: false,
        refresh,
        selectTheme: async (id: string) => {
          await selectThemeMock(id)
        },
        removeTheme: vi.fn()
      }
    }
  }
})

describe('ThemePickerDialog', () => {
  beforeEach(() => {
    listThemesMock.mockReset()
    selectThemeMock.mockReset()
    previewThemeColorsMock.mockReset()
    setActiveThemeMock.mockReset()
    getActiveThemeIdentifierMock.mockReset()

    getActiveThemeIdentifierMock.mockReturnValue('emerald')
    previewThemeColorsMock.mockResolvedValue(undefined)
    selectThemeMock.mockResolvedValue(undefined)
    listThemesMock.mockResolvedValue([
      { identifier: 'emerald', label: 'Emerald', path: '', selected: true },
      { identifier: 'midnight', label: 'Midnight', path: '', selected: false },
      { identifier: 'dark', label: 'Dark', path: '', selected: false }
    ])
  })

  it('lists themes, filters by name/id, and applies on click', async () => {
    const user = userEvent.setup()
    const onOpenChange = vi.fn()

    render(<ThemePickerDialog open onOpenChange={onOpenChange} />)

    expect(await screen.findByRole('option', { name: /Emerald/i })).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByRole('option', { name: /Midnight/i })).toBeInTheDocument()

    const search = screen.getByRole('searchbox')
    await user.type(search, 'mid')

    expect(screen.getAllByRole('option')).toHaveLength(1)
    await user.click(screen.getByRole('option', { name: /Midnight/i }))

    await waitFor(() => {
      expect(selectThemeMock).toHaveBeenCalledWith('midnight')
      expect(onOpenChange).toHaveBeenCalledWith(false)
    })
  })

  it('previews with ArrowDown and reverts to initial theme when cancelled via Escape', async () => {
    const user = userEvent.setup()
    let isOpen = true
    const onOpenChange = vi.fn((next: boolean) => {
      isOpen = next
    })

    const { rerender } = render(<ThemePickerDialog open={isOpen} onOpenChange={onOpenChange} />)

    const search = await screen.findByRole('searchbox')
    search.focus()
    await user.keyboard('{ArrowDown}')

    await waitFor(() => {
      expect(previewThemeColorsMock).toHaveBeenCalledWith('midnight')
    })

    await user.keyboard('{Escape}')
    expect(onOpenChange).toHaveBeenCalledWith(false)

    rerender(<ThemePickerDialog open={false} onOpenChange={onOpenChange} />)

    await waitFor(() => {
      expect(setActiveThemeMock).toHaveBeenCalledWith('emerald')
      expect(previewThemeColorsMock).toHaveBeenCalledWith('emerald')
    })
  })
})
