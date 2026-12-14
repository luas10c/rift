import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { CommandPalette, type CommandPaletteCommand } from '#/components/CommandPalette'

const commands: CommandPaletteCommand[] = [
  { id: 'items', label: 'Items', group: 'Navigate', onSelect: vi.fn() },
  { id: 'creatures', label: 'Creatures', group: 'Navigate', onSelect: vi.fn() },
  { id: 'themes', label: 'Color Themes', group: 'Application', shortcut: 'Ctrl+Shift+T', onSelect: vi.fn() }
]

describe('CommandPalette', () => {
  it('filters commands by typing and selects with Enter', () => {
    const onOpenChange = vi.fn()
    render(<CommandPalette open onOpenChange={onOpenChange} commands={commands} />)

    const input = screen.getByRole('combobox')
    fireEvent.change(input, { target: { value: 'creat' } })
    expect(screen.queryByText('Items')).not.toBeInTheDocument()
    expect(screen.getByText('Creatures')).toBeInTheDocument()

    fireEvent.keyDown(input, { key: 'Enter' })
    expect(commands[1].onSelect).toHaveBeenCalledOnce()
    expect(onOpenChange).toHaveBeenCalledWith(false)
  })

  it('moves the active command with arrow keys and closes on Escape', () => {
    const onOpenChange = vi.fn()
    render(<CommandPalette open onOpenChange={onOpenChange} commands={commands} />)

    const input = screen.getByRole('combobox')
    expect(screen.getByRole('option', { name: /Items/ })).toHaveAttribute('aria-selected', 'true')

    fireEvent.keyDown(input, { key: 'ArrowDown' })
    expect(screen.getByRole('option', { name: /Creatures/ })).toHaveAttribute('aria-selected', 'true')

    fireEvent.keyDown(input, { key: 'Escape' })
    expect(onOpenChange).toHaveBeenCalledWith(false)
  })

  it('renders nothing when closed', () => {
    render(<CommandPalette open={false} onOpenChange={vi.fn()} commands={commands} />)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })
})
