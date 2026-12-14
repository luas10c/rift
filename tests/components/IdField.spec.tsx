import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { IdField } from '#/components/IdField'

describe('IdField', () => {
  it('renders an id input without steppers', () => {
    render(<IdField ariaLabel="DisplayID" value="4970" onChange={vi.fn()} resolvedStatus="idle" />)

    expect(screen.getByLabelText('DisplayID')).toHaveValue(4970)
    expect(screen.queryByRole('button', { name: /Incrementar valor/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Diminuir valor/ })).not.toBeInTheDocument()
  })

  it('shows the resolved name next to the input when found', () => {
    render(
      <IdField ariaLabel="Item" value="25" onChange={vi.fn()} resolvedStatus="found" resolvedName="Worn Shortsword" />
    )

    expect(screen.getByText('Worn Shortsword')).toBeInTheDocument()
  })

  it('reports missing ids as text, not color alone', () => {
    render(<IdField ariaLabel="Item" value="999999" onChange={vi.fn()} resolvedStatus="missing" />)

    expect(screen.getByText('Não encontrado')).toBeInTheDocument()
  })

  it('calls the picker when the search button is pressed', () => {
    const onPick = vi.fn()
    render(<IdField ariaLabel="SpellID" value="0" onChange={vi.fn()} onPick={onPick} resolvedStatus="idle" />)

    fireEvent.click(screen.getByRole('button', { name: /Consultar SpellID/ }))
    expect(onPick).toHaveBeenCalledOnce()
  })
})
