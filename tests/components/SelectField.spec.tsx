import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { SelectField, splitSelectOptionLabel } from '#/components/SelectField'

describe('splitSelectOptionLabel', () => {
  it('splits engine "id — label" strings', () => {
    expect(splitSelectOptionLabel('1 — Two-Handed Axe')).toEqual({ id: '1', text: 'Two-Handed Axe' })
    expect(splitSelectOptionLabel('17 - Two-Hand')).toEqual({ id: '17', text: 'Two-Hand' })
  })

  it('leaves labels without a leading id untouched', () => {
    expect(splitSelectOptionLabel('Two-Handed Axe')).toEqual({ id: null, text: 'Two-Handed Axe' })
    expect(splitSelectOptionLabel('Axe (One-Hand)')).toEqual({ id: null, text: 'Axe (One-Hand)' })
  })
})

describe('SelectField closed trigger', () => {
  it('shows the readable text prominently and the id discreetly', () => {
    render(
      <SelectField
        aria-label="Subclass"
        value="1"
        onValueChange={vi.fn()}
        options={[{ value: '1', label: '1 — Two-Handed Axe' }, { value: '0', label: '0 — Axe (One-Hand)' }]}
      />
    )

    expect(screen.getByText('Two-Handed Axe')).toBeInTheDocument()
    expect(screen.getByText('1')).toBeInTheDocument()
  })
})
