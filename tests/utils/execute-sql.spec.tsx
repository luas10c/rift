import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { ConfirmDialogHost } from '#/components/ConfirmDialogHost'
import { setActiveConnection, clearActiveConnection } from '#/state/connection'
import { setConnectionEnvironment } from '#/state/connection-environment'
import { executeSqlWithFeedback } from '#/utils/execute-sql'

const executeTransactionMock = vi.fn()

vi.mock('#/bridge/database', () => ({
  executeTransaction: (...args: Array<unknown>) => executeTransactionMock(...args)
}))

describe('executeSqlWithFeedback production DELETE confirmation', () => {
  beforeEach(() => {
    clearActiveConnection()
    window.localStorage.clear()
    executeTransactionMock.mockReset()
    executeTransactionMock.mockResolvedValue({ affected_rows: 1, last_insert_id: 0 })
    setActiveConnection('Local Dev', 'azerothcore-335a')
  })

  it('executes DELETE without confirmation outside production', async () => {
    render(<ConfirmDialogHost />)

    const ok = await executeSqlWithFeedback(['DELETE FROM `item_template` WHERE `entry` = 1'], 'Full SQL')
    expect(ok).toBe(true)
    expect(executeTransactionMock).toHaveBeenCalledOnce()
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
  })

  it('asks for confirmation before DELETE in production and aborts on cancel', async () => {
    render(<ConfirmDialogHost />)
    setConnectionEnvironment('production')

    const pending = executeSqlWithFeedback(['DELETE FROM `item_template` WHERE `entry` = 1'], 'Full SQL')
    const dialog = await screen.findByRole('alertdialog')
    expect(dialog).toHaveTextContent(/Produção|Production/)

    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }))
    await expect(pending).resolves.toBe(false)
    expect(executeTransactionMock).not.toHaveBeenCalled()
  })

  it('executes after confirming in production', async () => {
    render(<ConfirmDialogHost />)
    setConnectionEnvironment('production')

    const pending = executeSqlWithFeedback(['DELETE FROM `item_template` WHERE `entry` = 1'], 'Full SQL')
    await screen.findByRole('alertdialog')

    fireEvent.click(screen.getByRole('button', { name: 'Executar mesmo assim' }))
    await expect(pending).resolves.toBe(true)
    expect(executeTransactionMock).toHaveBeenCalledOnce()
  })

  it('does not confirm plain UPDATEs in production', async () => {
    render(<ConfirmDialogHost />)
    setConnectionEnvironment('production')

    const ok = await executeSqlWithFeedback(['UPDATE `item_template` SET `name` = \'x\' WHERE `entry` = 1'], 'Batch SQL')
    expect(ok).toBe(true)
    await waitFor(() => expect(executeTransactionMock).toHaveBeenCalledOnce())
  })
})
