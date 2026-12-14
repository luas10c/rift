import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'

import { getEntityQuerySections } from '#/state/entity-query-registry'

import { TrainerTab, VendorTab } from '#/components/CreatureTabs'

const executeQueryMock = vi.fn()
const executeSqlWithFeedbackMock = vi.fn()

vi.mock('#/bridge/database', () => ({
  executeQuery: (...args: Array<unknown>) => executeQueryMock(...args)
}))

vi.mock('#/utils/execute-sql', () => ({
  executeSqlWithFeedback: (...args: Array<unknown>) => executeSqlWithFeedbackMock(...args),
  copySqlWithFeedback: vi.fn()
}))

const vendorRows = [
  { columns: ['slot', 'item', 'maxcount', 'incrtime', 'ExtendedCost'], rows: [[0, 4856, 0, 0, 0], [1, 17207, 5, 300, 0]], limit: 1000, hasNext: false },
  { columns: ['slot', 'item', 'maxcount', 'incrtime', 'ExtendedCost'], rows: [], limit: 1000, hasNext: false }
]

const trainerRows = [
  { columns: ['TrainerId'], rows: [[17360]], limit: 1000, hasNext: false },
  { columns: ['TrainerId'], rows: [], limit: 1000, hasNext: false }
]

describe('VendorTab', () => {
  beforeEach(() => {
    executeQueryMock.mockReset()
    executeSqlWithFeedbackMock.mockReset()
    executeSqlWithFeedbackMock.mockResolvedValue(true)
  })

  it('shows a hint when no creature is selected', () => {
    render(<VendorTab creatureEntry={null} />)
    expect(screen.getByText(/Selecione uma criatura salva/i)).toBeInTheDocument()
  })

  it('loads vendor rows for the selected creature', async () => {
    executeQueryMock.mockResolvedValue(vendorRows[0])
    render(<VendorTab creatureEntry={2103} />)

    expect(await screen.findByDisplayValue('4856')).toBeInTheDocument()
    expect(screen.getByDisplayValue('17207')).toBeInTheDocument()
    expect(executeQueryMock).toHaveBeenCalledWith(expect.objectContaining({ query: expect.stringContaining('npc_vendor'), values: [2103] }))
  })

  it('registers the full sync in the unified Query tab when there are pending changes', async () => {
    executeQueryMock.mockResolvedValue(vendorRows[0])
    render(<VendorTab creatureEntry={2103} />)

    const itemInput = await screen.findByDisplayValue('4856')
    fireEvent.change(itemInput, { target: { value: '4857' } })

    // Saving happens from the unified Query tab; the sub-tab registers its
    // DELETE + INSERT sync there instead of executing it directly.
    let section: ReturnType<typeof getEntityQuerySections>[number] | undefined
    await waitFor(() => {
      section = getEntityQuerySections('creature').find((s) => s.table === 'npc_vendor')
      expect(section).toBeDefined()
    })
    expect(section!.statements[0]).toBe('DELETE FROM `npc_vendor` WHERE `entry` = 2103;')
    expect(section!.statements[1]).toContain('INSERT INTO `npc_vendor`')
    expect(section!.statements[1]).toContain('4857')
    expect(executeSqlWithFeedbackMock).not.toHaveBeenCalled()
  })

  it('shows an error with retry when loading fails', async () => {
    executeQueryMock.mockRejectedValue(new Error('boom'))
    render(<VendorTab creatureEntry={2103} />)

    expect(await screen.findByText(/Erro ao carregar/i)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Tentar novamente' })).toBeInTheDocument()
  })

  it('shows an empty state when the creature has no vendor rows', async () => {
    executeQueryMock.mockResolvedValue(vendorRows[1])
    render(<VendorTab creatureEntry={2103} />)

    expect(await screen.findByText(/Nenhum item em npc_vendor/i)).toBeInTheDocument()
  })
})

describe('TrainerTab', () => {
  beforeEach(() => {
    executeQueryMock.mockReset()
    executeSqlWithFeedbackMock.mockReset()
    executeSqlWithFeedbackMock.mockResolvedValue(true)
  })

  it('loads trainer rows and registers the full sync in the unified Query tab', async () => {
    executeQueryMock.mockResolvedValue(trainerRows[0])
    render(<TrainerTab creatureEntry={2103} />)

    const input = await screen.findByLabelText('TrainerId')
    expect(input).toHaveValue(17360)
    fireEvent.change(input, { target: { value: '17361' } })

    let section: ReturnType<typeof getEntityQuerySections>[number] | undefined
    await waitFor(() => {
      section = getEntityQuerySections('creature').find((s) => s.table === 'creature_default_trainer')
      expect(section).toBeDefined()
    })
    expect(section!.statements).toEqual([
      'DELETE FROM `creature_default_trainer` WHERE `CreatureId` = 2103;',
      'INSERT INTO `creature_default_trainer` (`CreatureId`, `TrainerId`) VALUES (2103, 17361);'
    ])
    expect(executeSqlWithFeedbackMock).not.toHaveBeenCalled()
  })
})
