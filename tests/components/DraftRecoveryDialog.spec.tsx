import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import { DraftRecoveryDialog } from '#/components/DraftRecoveryDialog'
import type { EditorDraftRecord } from '#/utils/draft-db'

describe('DraftRecoveryDialog', () => {
  const sampleDrafts: EditorDraftRecord[] = [
    {
      id: 'local-ac:default:item:19019',
      connectionName: 'local-ac',
      engine: 'default',
      entityType: 'item',
      entityId: '19019',
      title: 'Thunderfury Draft',
      sourceTab: 'Item Template',
      savedAt: Date.now() - 60_000
    },
    {
      id: 'deleted-conn:default:creature:new:abc',
      connectionName: 'deleted-conn',
      engine: 'default',
      entityType: 'creature',
      entityId: 'new:abc',
      title: 'Custom Boss',
      sourceTab: 'Template',
      isNew: true,
      savedAt: Date.now() - 120_000
    }
  ]

  it('lists active and orphan drafts and confirms before discarding', async () => {
    const user = userEvent.setup()
    const onRestore = vi.fn()
    const onDiscard = vi.fn()
    const onDiscardAll = vi.fn()

    render(
      <DraftRecoveryDialog
        open
        onOpenChange={() => {}}
        drafts={sampleDrafts}
        activeConnectionName="local-ac"
        savedConnectionNames={['local-ac']}
        onRestoreDraft={onRestore}
        onDiscardDraft={onDiscard}
        onDiscardAll={onDiscardAll}
      />
    )

    expect(screen.getByText('Thunderfury Draft')).toBeInTheDocument()
    expect(screen.getByText('Custom Boss')).toBeInTheDocument()
    expect(screen.getByText(/órfão|orphan/i)).toBeInTheDocument()

    // Orphan draft only allows discard, not restore
    expect(screen.getAllByRole('button', { name: /^Restaurar$|^Restore$/i })).toHaveLength(1)

    await user.click(screen.getByRole('button', { name: /^Restaurar$|^Restore$/i }))
    expect(onRestore).toHaveBeenCalledWith(sampleDrafts[0])

    // Discard requires confirmation AlertDialog
    await user.click(screen.getAllByRole('button', { name: /Descartar|Discard/i })[0])
    const confirmDialog = await screen.findByRole('alertdialog')
    await user.click(within(confirmDialog).getByRole('button', { name: /^(Descartar|Discard)$/i }))

    await waitFor(() => {
      expect(onDiscard).toHaveBeenCalledWith(sampleDrafts[0])
    })

    // Discard all also asks for confirmation
    await user.click(screen.getByRole('button', { name: /Descartar tudo|Discard all/i }))
    const allDialog = await screen.findByRole('alertdialog')
    await user.click(within(allDialog).getByRole('button', { name: /^(Descartar|Discard)$/i }))
    expect(onDiscardAll).toHaveBeenCalledTimes(1)
  })
})
