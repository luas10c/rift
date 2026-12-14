import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import { QueryViewer } from '#/components/QueryViewer'

const baseProps = {
  sql: 'DELETE FROM `creature_template` WHERE `entry` = 15;\nINSERT INTO `creature_template` (`entry`, `name`) VALUES (15, \'x\');',
  sqlMode: 'full' as const,
  onSqlModeChange: vi.fn(),
  dirtyCount: 0,
  canExecute: true,
  executingSql: false,
  onCopy: vi.fn(),
  onExecute: vi.fn()
}

describe('QueryViewer', () => {
  it('renders the trigger button and no badge when there are no pending changes', () => {
    render(<QueryViewer {...baseProps} />)
    expect(screen.getByRole('button', { name: /Query/i })).toBeInTheDocument()
    expect(screen.queryByText('0')).not.toBeInTheDocument()
  })

  it('shows a badge with the number of pending changes', () => {
    render(<QueryViewer {...baseProps} dirtyCount={3} />)
    expect(screen.getByText('3')).toBeInTheDocument()
  })

  it('opens the modal on trigger click and closes it with the close button', async () => {
    const user = userEvent.setup()
    render(<QueryViewer {...baseProps} dirtyCount={2} />)

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /Query/i }))
    const dialog = screen.getByRole('dialog')
    expect(dialog).toBeInTheDocument()
    // SqlPreview splits the statement into highlighted spans, so match on
    // the assembled text content instead of a single text node.
    expect(dialog.textContent).toContain('DELETE FROM `creature_template` WHERE `entry` = 15;')

    await user.click(screen.getByRole('button', { name: 'Fechar' }))
    // Exit animation keeps the dialog mounted briefly.
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })
  })

  it('calls onCopy when Copiar SQL is clicked inside the modal', async () => {
    const onCopy = vi.fn()
    const user = userEvent.setup()
    render(<QueryViewer {...baseProps} onCopy={onCopy} />)

    await user.click(screen.getByRole('button', { name: /Query/i }))
    await user.click(screen.getByRole('button', { name: 'Copiar SQL' }))
    expect(onCopy).toHaveBeenCalledTimes(1)
  })

  it('disables execute when canExecute is false and while executingSql', async () => {
    const user = userEvent.setup()
    const { rerender } = render(<QueryViewer {...baseProps} canExecute={false} />)

    await user.click(screen.getByRole('button', { name: /Query/i }))
    expect(screen.getByRole('button', { name: 'Executar no banco de dados' })).toBeDisabled()

    rerender(<QueryViewer {...baseProps} executingSql />)
    expect(screen.getByRole('button', { name: 'Executar no banco de dados' })).toBeDisabled()
  })
})
