import { HotkeysProvider, defineAppHotkeys } from '@tanstack/react-hotkeys'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'

import { KeyboardShortcutsDialog } from '#/components/KeyboardShortcutsDialog'

const appHotkeys = defineAppHotkeys({
  appReload: { hotkey: 'Mod+R', meta: { group: 'app' } },
  appFullscreen: { hotkey: 'F11', meta: { group: 'app' } }
})

function renderDialog() {
  return render(
    <HotkeysProvider appHotkeys={appHotkeys}>
      <KeyboardShortcutsDialog open onOpenChange={() => {}} />
    </HotkeysProvider>
  )
}

describe('KeyboardShortcutsDialog', () => {
  it('lists commands with formatted keybindings', () => {
    renderDialog()

    expect(
      screen.getByRole('heading', { name: /Atalhos de Teclado|Keyboard Shortcuts/i })
    ).toBeInTheDocument()

    // appReload default 'Mod+R' renders as Ctrl+R / ⌘R
    expect(screen.getByText(/Recarregar aplicativo|Reload app/i)).toBeInTheDocument()
    expect(screen.getByText(/Ctrl\+R|⌘R|Mod\+R/i)).toBeInTheDocument()
  })

  it('does not allow removing default keybindings and removes only custom ones', async () => {
    const user = userEvent.setup()
    renderDialog()

    const removeButtons = screen.getAllByRole('button', { name: /Remover atalho|Remove keybinding/i })
    expect(removeButtons[0]).toBeDisabled()

    const addBtn = screen.getAllByRole('button', { name: /Adicionar atalho|Add keybinding/i })[0]
    await user.click(addBtn)
    fireEvent.keyDown(document, { key: 'J', code: 'KeyJ', ctrlKey: true, bubbles: true })

    await waitFor(() => {
      expect(screen.getByText(/Ctrl\+J|⌘J|Mod\+J/i)).toBeInTheDocument()
    })

    const updatedRemoveButtons = screen.getAllByRole('button', { name: /Remover atalho|Remove keybinding/i })
    expect(updatedRemoveButtons[0]).toBeEnabled()
    await user.click(updatedRemoveButtons[0])

    await waitFor(() => {
      expect(screen.getByText(/Ctrl\+R|⌘R|Mod\+R/i)).toBeInTheDocument()
    })
    expect(screen.queryByText(/Ctrl\+J|⌘J|Mod\+J/i)).not.toBeInTheDocument()
  })

  it('records a custom keybinding for a command', async () => {
    const user = userEvent.setup()
    renderDialog()

    const addBtn = screen.getAllByRole('button', { name: /Adicionar atalho|Add keybinding/i })[0]
    await user.click(addBtn)

    fireEvent.keyDown(document, { key: 'J', code: 'KeyJ', ctrlKey: true, bubbles: true })

    await waitFor(() => {
      expect(screen.getByText(/Ctrl\+J|⌘J|Mod\+J/i)).toBeInTheDocument()
    })
  })

  it('filters commands by search query', async () => {
    const user = userEvent.setup()
    renderDialog()

    const search = screen.getByRole('searchbox', { name: /Pesquisar atalhos|Search shortcuts/i })
    await user.type(search, 'fullscreen')

    expect(screen.getByText(/Tela cheia|Toggle fullscreen/i)).toBeInTheDocument()
    expect(screen.queryByText(/Recarregar aplicativo|Reload app/i)).not.toBeInTheDocument()
  })
})
