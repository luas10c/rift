import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { getTauriMocks, resetTauriMocks } from '~/mocks/tauri'
import { SmartAiEditor } from '#/components/SmartAiEditor'

const tauriMocks = getTauriMocks()

describe('SmartAiEditor', () => {
  beforeEach(() => {
    resetTauriMocks()
    const baseInvoke = tauriMocks.invoke.getMockImplementation()
    tauriMocks.invoke.mockImplementation(async (cmd: string, args?: Record<string, unknown>) => {
      if (cmd === 'execute_query') {
        return {
          columns: ['entryorguid', 'source_type', 'id', 'link', 'event_type', 'event_phase_mask', 'event_chance', 'event_flags', 'event_param1', 'event_param2', 'event_param3', 'event_param4', 'event_param5', 'event_param6', 'action_type', 'action_param1', 'action_param2', 'action_param3', 'action_param4', 'action_param5', 'action_param6', 'target_type', 'target_param1', 'target_param2', 'target_param3', 'target_param4', 'target_x', 'target_y', 'target_z', 'target_o', 'comment'],
          rows: [
            ['2103', '0', '0', '0', '4', '0', '100', '0', '0', '0', '0', '0', '0', '0', '80', '210301', '0', '0', '0', '0', '0', '1', '0', '0', '0', '0', '0', '0', '0', '0', 'Defias - Call ActionList']
          ],
          affected_rows: 1
        }
      }
      return baseInvoke ? baseInvoke(cmd, args) : undefined
    })
  })

  it('loads smart_scripts rows, displays ActionList shortcut, and generates comments', async () => {
    const user = userEvent.setup()
    const onOpenActionList = vi.fn()
    const onOpenFullEditor = vi.fn()

    render(
      <SmartAiEditor
        sourceType={0}
        entry={2103}
        entityName="Defias Pillager"
        onOpenActionList={onOpenActionList}
        onOpenFullEditor={onOpenFullEditor}
      />
    )

    expect(await screen.findByText('Defias - Call ActionList')).toBeInTheDocument()
    expect(screen.getByText('ActionListID (Param1)')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Editar ActionList #210301' }))
    expect(onOpenActionList).toHaveBeenCalledWith(210301)

    await user.click(screen.getByRole('button', { name: 'Abrir no Editor SmartAI' }))
    expect(onOpenFullEditor).toHaveBeenCalledWith(0, 2103)

    await user.click(screen.getByRole('button', { name: 'Gerar comentário' }))
    expect(screen.getByLabelText('Comentário')).toHaveValue('Defias Pillager - On AGGRO - CALL_TIMED_ACTIONLIST (SELF)')
  })

  it('renders empty state when entry is null', async () => {
    render(<SmartAiEditor sourceType={1} entry={null} />)
    await waitFor(() => {
      expect(screen.getByText(/Selecione um registro de GameObject/i)).toBeInTheDocument()
    })
  })
})
