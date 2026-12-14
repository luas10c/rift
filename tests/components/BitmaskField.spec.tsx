import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { BitmaskField, type BitmaskFlag } from '#/components/BitmaskField'

const SAMPLE_FLAGS: BitmaskFlag[] = [
  { label: 'Warrior', value: 1, description: 'WARRIOR' },
  { label: 'Paladin', value: 2, description: 'PALADIN' },
  { label: 'Hunter', value: 4, description: 'HUNTER' }
]

function openEditor() {
  fireEvent.click(screen.getByRole('button', { name: 'Abrir editor de flags' }))
}

describe('BitmaskField', () => {
  it('checks all flags when value is -1 (All Classes / All Races) and unchecking emits remaining known flags', () => {
    const onValueChange = vi.fn()
    render(
      <BitmaskField
        aria-label="AllowableClass"
        flags={SAMPLE_FLAGS}
        value={-1}
        format="decimal"
        onValueChange={onValueChange}
      />
    )

    // Closed state shows flag chips plus the numeric value as secondary text.
    expect(screen.getByText('-1')).toBeInTheDocument()
    expect(screen.getByText('Warrior')).toBeInTheDocument()
    expect(screen.getByText('Paladin')).toBeInTheDocument()
    expect(screen.getByText('Hunter')).toBeInTheDocument()

    openEditor()

    const warrior = screen.getByRole('checkbox', { name: 'Warrior' })
    const paladin = screen.getByRole('checkbox', { name: 'Paladin' })
    const hunter = screen.getByRole('checkbox', { name: 'Hunter' })
    expect(warrior).toHaveAttribute('aria-checked', 'true')
    expect(paladin).toHaveAttribute('aria-checked', 'true')
    expect(hunter).toHaveAttribute('aria-checked', 'true')

    fireEvent.click(warrior)
    // Remaining known flags: Paladin (2) + Hunter (4) = 6
    expect(onValueChange).toHaveBeenCalledWith(6)
  })

  it('checks matching flags even when unknown/reserved bits are present in value', () => {
    render(
      <BitmaskField
        aria-label="AllowableRace"
        flags={SAMPLE_FLAGS}
        value={1 + 4 + 2048}
        format="decimal"
      />
    )

    openEditor()

    expect(screen.getByRole('checkbox', { name: 'Warrior' })).toHaveAttribute('aria-checked', 'true')
    expect(screen.getByRole('checkbox', { name: 'Paladin' })).toHaveAttribute('aria-checked', 'false')
    expect(screen.getByRole('checkbox', { name: 'Hunter' })).toHaveAttribute('aria-checked', 'true')
    // Reserved bit 11 (0x800) is surfaced instead of being silently hidden.
    expect(screen.getByText(/Não mapeados 0x800/)).toBeInTheDocument()
  })

  it('preserves unknown bits when toggling a known flag', () => {
    const onValueChange = vi.fn()
    render(
      <BitmaskField
        aria-label="AllowableRace"
        flags={SAMPLE_FLAGS}
        value={1 + 4 + 2048}
        format="decimal"
        onValueChange={onValueChange}
      />
    )

    openEditor()
    fireEvent.click(screen.getByRole('checkbox', { name: 'Hunter' }))
    // Warrior (1) + unknown bit 2048
    expect(onValueChange).toHaveBeenCalledWith(2049)
  })

  it('supports Selected-only filter, Select All, and Clear actions', () => {
    const onValueChange = vi.fn()
    render(
      <BitmaskField
        aria-label="Flags"
        flags={SAMPLE_FLAGS}
        value={5}
        format="decimal"
        onValueChange={onValueChange}
      />
    )

    // Closed state: selected flags as chips, unselected hidden, numeric value secondary.
    expect(screen.getAllByText('Warrior').length).toBeGreaterThan(0)
    expect(screen.getAllByText('Hunter').length).toBeGreaterThan(0)
    expect(screen.queryByText('Paladin')).not.toBeInTheDocument()
    expect(screen.getByText('5')).toBeInTheDocument()

    openEditor()

    fireEvent.click(screen.getByRole('button', { name: 'Selecionadas (2)' }))
    expect(screen.getByRole('checkbox', { name: 'Warrior' })).toBeInTheDocument()
    expect(screen.getByRole('checkbox', { name: 'Hunter' })).toBeInTheDocument()
    expect(screen.queryByRole('checkbox', { name: 'Paladin' })).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Selecionar tudo' }))
    expect(onValueChange).toHaveBeenCalledWith(7)

    fireEvent.click(screen.getByRole('button', { name: 'Inverter' }))
    // Controlled value is still 5 (Warrior + Hunter), so inverting gives Paladin (2)
    expect(onValueChange).toHaveBeenCalledWith(2)

    fireEvent.click(screen.getByRole('button', { name: 'Limpar' }))
    expect(onValueChange).toHaveBeenCalledWith(0)
  })

  it('emits the plain sum of bits (never -1) when every flag ends up selected', () => {
    const onValueChange = vi.fn()
    render(
      <BitmaskField
        aria-label="AllowableClass"
        flags={SAMPLE_FLAGS}
        value={6}
        format="decimal"
        onValueChange={onValueChange}
      />
    )

    openEditor()
    const warrior = screen.getByRole('checkbox', { name: 'Warrior' })
    // Checked rows are not tinted: no persistent accent background.
    expect(warrior.className).not.toContain('bg-accent')
    expect(screen.getByRole('checkbox', { name: 'Paladin' }).className).not.toContain('bg-accent')
    // Checking the last remaining flag completes the mask: 1 + 2 + 4 = 7, not -1.
    fireEvent.click(warrior)
    expect(onValueChange).toHaveBeenCalledWith(7)
    expect(onValueChange).not.toHaveBeenCalledWith(-1)
  })

  it('accepts typing decimal and 0x-hex values directly in the field', () => {
    const onValueChange = vi.fn()
    render(
      <BitmaskField
        aria-label="Flags"
        flags={SAMPLE_FLAGS}
        value={0}
        format="decimal"
        onValueChange={onValueChange}
      />
    )

    openEditor()
    const input = screen.getByLabelText('Flags')
    fireEvent.change(input, { target: { value: '6' } })
    expect(onValueChange).toHaveBeenCalledWith(6)

    fireEvent.change(input, { target: { value: '0xFF' } })
    expect(onValueChange).toHaveBeenCalledWith(255)

    fireEvent.change(input, { target: { value: '-1' } })
    expect(onValueChange).toHaveBeenCalledWith(-1)
  })

  it('flags invalid typed text without emitting, and reverts on blur', () => {
    const onValueChange = vi.fn()
    render(
      <BitmaskField
        aria-label="Flags"
        flags={SAMPLE_FLAGS}
        value={5}
        format="decimal"
        onValueChange={onValueChange}
      />
    )

    openEditor()
    const input = screen.getByLabelText('Flags')
    fireEvent.change(input, { target: { value: 'abc' } })
    expect(onValueChange).not.toHaveBeenCalled()
    expect(input).toHaveAttribute('aria-invalid', 'true')

    fireEvent.blur(input)
    expect(input).toHaveValue('5')
  })

  it('filters flags from the dialog search', () => {
    render(
      <BitmaskField
        aria-label="Flags"
        flags={SAMPLE_FLAGS}
        value={0}
        format="decimal"
      />
    )

    openEditor()
    fireEvent.change(screen.getByLabelText('Buscar flags'), { target: { value: 'pal' } })
    expect(screen.getByRole('checkbox', { name: 'Paladin' })).toBeInTheDocument()
    expect(screen.queryByRole('checkbox', { name: 'Warrior' })).not.toBeInTheDocument()
  })

  it('moves focus with the keyboard: search ArrowDown reaches rows and arrows walk the list', () => {
    render(
      <BitmaskField
        aria-label="Flags"
        flags={SAMPLE_FLAGS}
        value={0}
        format="decimal"
      />
    )

    openEditor()
    const search = screen.getByLabelText('Buscar flags')
    const warrior = screen.getByRole('checkbox', { name: 'Warrior' })
    const paladin = screen.getByRole('checkbox', { name: 'Paladin' })

    fireEvent.keyDown(search, { key: 'ArrowDown' })
    expect(warrior).toHaveFocus()

    fireEvent.keyDown(warrior, { key: 'ArrowDown' })
    expect(paladin).toHaveFocus()

    fireEvent.keyDown(paladin, { key: 'ArrowUp' })
    // ArrowUp from the second row goes back to the first row
    expect(warrior).toHaveFocus()
  })

  it('closes the popover via the Done button', () => {
    render(
      <BitmaskField
        aria-label="Flags"
        flags={SAMPLE_FLAGS}
        value={1}
        format="decimal"
      />
    )

    openEditor()
    const trigger = screen.getByRole('button', { name: 'Abrir editor de flags' })
    expect(trigger).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByRole('checkbox', { name: 'Warrior' })).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Concluir' }))
    expect(trigger).toHaveAttribute('aria-expanded', 'false')
  })

  it('shows None plus the numeric 0 for a zero value, with a full-width trigger', () => {
    const { rerender } = render(
      <BitmaskField
        aria-label="Flags"
        flags={SAMPLE_FLAGS}
        value={0}
        format="decimal"
      />
    )

    expect(screen.getByText('Nenhum')).toBeInTheDocument()
    expect(screen.getByText('0')).toBeInTheDocument()
    const trigger = screen.getByRole('button', { name: 'Abrir editor de flags' })
    expect(trigger).toHaveClass('w-full')

    rerender(
      <BitmaskField
        aria-label="Flags"
        flags={SAMPLE_FLAGS}
        value={2}
        format="decimal"
      />
    )
    expect(screen.getByText('Paladin')).toBeInTheDocument()
    expect(screen.getByText('2')).toBeInTheDocument()
  })

  it('works uncontrolled via defaultValue', () => {
    const onValueChange = vi.fn()
    render(
      <BitmaskField
        aria-label="Flags"
        flags={SAMPLE_FLAGS}
        defaultValue={1}
        format="decimal"
        onValueChange={onValueChange}
      />
    )

    openEditor()
    const input = screen.getByLabelText('Flags')
    expect(input).toHaveValue('1')

    fireEvent.click(screen.getByRole('checkbox', { name: 'Paladin' }))
    expect(onValueChange).toHaveBeenCalledWith(3)
    expect(input).toHaveValue('3')
  })

  it('handles bit 31 (0x80000000) selection and deselection without int32 sign issues', () => {
    const onValueChange = vi.fn()
    const flagsWithBit31: BitmaskFlag[] = [
      { value: 1, label: 'Bit Zero' },
      { value: 2 ** 31, label: 'Hard Reset' }
    ]

    const { rerender } = render(
      <BitmaskField
        aria-label="Flags"
        flags={flagsWithBit31}
        value={2 ** 31}
        format="decimal"
        onValueChange={onValueChange}
      />
    )

    openEditor()
    const bit31Checkbox = screen.getByRole('checkbox', { name: 'Hard Reset' })
    expect(bit31Checkbox).toHaveAttribute('aria-checked', 'true')

    fireEvent.click(bit31Checkbox)
    expect(onValueChange).toHaveBeenCalledWith(0)

    rerender(
      <BitmaskField
        aria-label="Flags"
        flags={flagsWithBit31}
        value={0}
        format="decimal"
        onValueChange={onValueChange}
      />
    )
    expect(screen.getByRole('checkbox', { name: 'Hard Reset' })).toHaveAttribute('aria-checked', 'false')

    fireEvent.click(screen.getByRole('checkbox', { name: 'Hard Reset' }))
    expect(onValueChange).toHaveBeenCalledWith(2 ** 31)
  })
})
