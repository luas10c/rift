import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { EditorActionBar } from '#/components/EntityEditor/EditorActionBar'

describe('EditorActionBar', () => {
  it('shows the pending change count and wires discard/review/execute', () => {
    const onDiscard = vi.fn()
    const onReviewSql = vi.fn()
    const onExecute = vi.fn()
    render(
      <EditorActionBar
        dirtyCount={3}
        onDiscard={onDiscard}
        onReviewSql={onReviewSql}
        onExecute={onExecute}
        canExecute
        executeShortcut="Ctrl+S"
      />
    )

    expect(screen.getByText('3 alterações pendentes')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Descartar mudanças' }))
    expect(onDiscard).toHaveBeenCalledOnce()

    fireEvent.click(screen.getByRole('button', { name: 'Revisar SQL' }))
    expect(onReviewSql).toHaveBeenCalledOnce()

    fireEvent.click(screen.getByRole('button', { name: 'Executar' }))
    expect(onExecute).toHaveBeenCalledOnce()
  })

  it('disables discard and execute when clean / cannot execute', () => {
    render(
      <EditorActionBar
        dirtyCount={0}
        onDiscard={vi.fn()}
        onReviewSql={vi.fn()}
        onExecute={vi.fn()}
        canExecute={false}
      />
    )

    expect(screen.getByText('Sem alterações')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Descartar mudanças' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Executar' })).toBeDisabled()
  })

  it('header variant renders only review + execute (status/discard live in the draft actions)', () => {
    const onReviewSql = vi.fn()
    const onExecute = vi.fn()
    render(
      <EditorActionBar
        variant="header"
        dirtyCount={2}
        onDiscard={vi.fn()}
        onReviewSql={onReviewSql}
        onExecute={onExecute}
        canExecute
        executeShortcut="Ctrl+S"
      />
    )

    expect(screen.queryByRole('button', { name: 'Descartar mudanças' })).not.toBeInTheDocument()
    expect(screen.queryByText('2 alterações pendentes')).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Revisar SQL' }))
    expect(onReviewSql).toHaveBeenCalledOnce()

    fireEvent.click(screen.getByRole('button', { name: 'Executar' }))
    expect(onExecute).toHaveBeenCalledOnce()

    // Shortcut chip on the primary Execute button uses the on-primary variant
    expect(screen.getByText('Ctrl+S')).toHaveClass('kbd-chip-primary')
  })
})
