import { useState } from 'react'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { i18n } from '#/i18n'

import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuTrigger
} from '#/components/ContextMenu'

const writeTextMock = vi.fn().mockResolvedValue(undefined)
const readTextMock = vi.fn().mockResolvedValue('pasted text')

// The context menu is a standalone composition (kept for the future SQL
// editor); form fields intentionally do not mount it.
function ControlledInputHarness({ readOnly = false }: { readOnly?: boolean }) {
  const [value, setValue] = useState('hello world')
  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>
        <input
          aria-label="Nome"
          value={value}
          onChange={(event) => setValue(event.target.value)}
          readOnly={readOnly}
        />
      </ContextMenuTrigger>
      <ContextMenuContent />
    </ContextMenu>
  )
}

// Global mode: fields are NOT wrapped in Trigger pairs — the app-level
// provider resolves the editable target from the right-click event itself.
function GlobalHarness() {
  const [inputValue, setInputValue] = useState('hello world')
  const [areaValue, setAreaValue] = useState('lorem ipsum')
  return (
    <ContextMenu global>
      <input
        aria-label="Nome"
        value={inputValue}
        onChange={(event) => setInputValue(event.target.value)}
      />
      <textarea
        aria-label="Descrição"
        value={areaValue}
        onChange={(event) => setAreaValue(event.target.value)}
      />
      <div>static text</div>
      <ContextMenuContent />
    </ContextMenu>
  )
}

function GlobalChromeHarness() {
  const [value, setValue] = useState('hello')
  return (
    <ContextMenu global>
      <div data-slot="input">
        <span>icon</span>
        <input
          aria-label="Nome"
          value={value}
          onChange={(event) => setValue(event.target.value)}
        />
      </div>
      <ContextMenuContent />
    </ContextMenu>
  )
}

function TextareaHarness() {
  const [value, setValue] = useState('abc def')
  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>
        <textarea
          aria-label="Descrição"
          value={value}
          onChange={(event) => setValue(event.target.value)}
        />
      </ContextMenuTrigger>
      <ContextMenuContent />
    </ContextMenu>
  )
}

async function openMenu(element: HTMLElement) {
  element.focus()
  fireEvent.contextMenu(element, { clientX: 24, clientY: 24 })
  return screen.findByRole('menu')
}

function mockExecCommand(returnValue = true) {
  const original = document.execCommand
  const mock = vi.fn().mockReturnValue(returnValue)
  Object.defineProperty(document, 'execCommand', {
    value: mock,
    writable: true,
    configurable: true
  })
  return {
    mock,
    restore() {
      Object.defineProperty(document, 'execCommand', {
        value: original,
        writable: true,
        configurable: true
      })
    }
  }
}

describe('ContextMenu', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('pt-BR')
    writeTextMock.mockClear()
    readTextMock.mockClear()
    readTextMock.mockResolvedValue('pasted text')
    Object.defineProperty(window.navigator, 'clipboard', {
      value: { writeText: writeTextMock, readText: readTextMock },
      configurable: true
    })
  })

  it('copies the selected text and refocuses the field', async () => {
    render(<ControlledInputHarness />)
    const input = screen.getByLabelText('Nome') as HTMLInputElement

    input.setSelectionRange(0, 5)
    const menu = await openMenu(input)
    expect(menu).toBeInTheDocument()

    fireEvent.click(screen.getByRole('menuitem', { name: /Copiar/ }))

    expect(writeTextMock).toHaveBeenCalledWith('hello')
    expect(input).toHaveValue('hello world')
    expect(input).toHaveFocus()
    await waitFor(() => {
      expect(screen.queryByRole('menu')).not.toBeInTheDocument()
    })
  })

  it('copies the whole value when there is no selection', async () => {
    render(<ControlledInputHarness />)
    const input = screen.getByLabelText('Nome') as HTMLInputElement

    input.setSelectionRange(2, 2)
    await openMenu(input)
    fireEvent.click(screen.getByRole('menuitem', { name: /Copiar/ }))

    expect(writeTextMock).toHaveBeenCalledWith('hello world')
  })

  it('pastes clipboard text over the selection in a controlled input', async () => {
    render(<ControlledInputHarness />)
    const input = screen.getByLabelText('Nome') as HTMLInputElement

    input.setSelectionRange(6, 11)
    await openMenu(input)
    const pasteItem = screen.getByRole('menuitem', { name: /Colar/ })
    await waitFor(() => {
      expect(pasteItem).not.toBeDisabled()
    })

    fireEvent.click(pasteItem)

    await waitFor(() => {
      expect(input).toHaveValue('hello pasted text')
    })
  })

  it('cuts the selection and selects all through the menu', async () => {
    render(<ControlledInputHarness />)
    const input = screen.getByLabelText('Nome') as HTMLInputElement

    input.setSelectionRange(0, 6)
    await openMenu(input)
    fireEvent.click(screen.getByRole('menuitem', { name: /Recortar/ }))

    expect(writeTextMock).toHaveBeenCalledWith('hello ')
    await waitFor(() => {
      expect(input).toHaveValue('world')
    })

    await openMenu(input)
    fireEvent.click(screen.getByRole('menuitem', { name: /Selecionar tudo/ }))
    expect(input.selectionStart).toBe(0)
    expect(input.selectionEnd).toBe(5)
  })

  it('disables paste and cut for read-only fields', async () => {
    render(<ControlledInputHarness readOnly />)
    const input = screen.getByLabelText('Nome') as HTMLInputElement

    await openMenu(input)

    expect(screen.getByRole('menuitem', { name: /Copiar/ })).not.toBeDisabled()
    expect(screen.getByRole('menuitem', { name: /Selecionar tudo/ })).not.toBeDisabled()
    expect(screen.getByRole('menuitem', { name: /Colar/ })).toBeDisabled()
    expect(screen.getByRole('menuitem', { name: /Recortar/ })).toBeDisabled()
  })

  it('works standalone on a raw textarea via composition', async () => {
    readTextMock.mockResolvedValue('XX')
    render(<TextareaHarness />)
    const textarea = screen.getByLabelText('Descrição') as HTMLTextAreaElement

    textarea.setSelectionRange(4, 7)
    await openMenu(textarea)
    const pasteItem = screen.getByRole('menuitem', { name: /Colar/ })
    await waitFor(() => {
      expect(pasteItem).not.toBeDisabled()
    })
    fireEvent.click(pasteItem)

    await waitFor(() => {
      expect(textarea).toHaveValue('abc XX')
    })
  })

  it('preserves the selection on click instead of deselecting', () => {
    render(<ControlledInputHarness />)
    const input = screen.getByLabelText('Nome') as HTMLInputElement
    input.focus()
    input.setSelectionRange(0, 5)

    // First click: native caret placement is suppressed, selection intact.
    expect(fireEvent.mouseDown(input)).toBe(false)
    expect(input.selectionStart).toBe(0)
    expect(input.selectionEnd).toBe(5)
    expect(input).toHaveFocus()

    // Second click on the same selection: native behavior allowed again.
    expect(fireEvent.mouseDown(input)).toBe(true)

    // After re-selecting elsewhere, the next click preserves again.
    input.setSelectionRange(6, 11)
    expect(fireEvent.mouseDown(input)).toBe(false)
    expect(input.selectionStart).toBe(6)
    expect(input.selectionEnd).toBe(11)
  })

  it('does not intercept clicks without selection or with modifiers', () => {
    render(<ControlledInputHarness />)
    const input = screen.getByLabelText('Nome') as HTMLInputElement
    input.focus()

    input.setSelectionRange(2, 2)
    expect(fireEvent.mouseDown(input)).toBe(true)

    // Shift+click extends the selection natively.
    input.setSelectionRange(0, 5)
    expect(fireEvent.mouseDown(input, { shiftKey: true })).toBe(true)
  })

  it('keeps the selection on right-click so Copiar uses it', async () => {
    render(<ControlledInputHarness />)
    const input = screen.getByLabelText('Nome') as HTMLInputElement
    input.focus()
    input.setSelectionRange(0, 5)

    expect(fireEvent.mouseDown(input, { button: 2 })).toBe(false)
    // The menu opens on the press itself and takes focus...
    expect(await screen.findByRole('menu')).toBeInTheDocument()
    expect(input.selectionStart).toBe(0)
    expect(input.selectionEnd).toBe(5)

    fireEvent.contextMenu(input, { clientX: 24, clientY: 24 })
    fireEvent.click(screen.getByRole('menuitem', { name: /Copiar/ }))
    expect(writeTextMock).toHaveBeenCalledWith('hello')
    // ...and acting on it returns focus to the field.
    expect(input).toHaveFocus()
  })

  it('returns focus and selection to the field on Escape', async () => {
    render(<ControlledInputHarness />)
    const input = screen.getByLabelText('Nome') as HTMLInputElement

    input.setSelectionRange(0, 5)
    await openMenu(input)
    expect(input).not.toHaveFocus()

    fireEvent.keyDown(document, { key: 'Escape' })

    expect(input).toHaveFocus()
    expect(input.selectionStart).toBe(0)
    expect(input.selectionEnd).toBe(5)
  })

  it('falls back to native paste when clipboard.readText is denied', async () => {
    readTextMock.mockRejectedValue(new Error('denied'))
    const originalExecCommand = document.execCommand
    const execCommandMock = vi.fn().mockReturnValue(true)
    Object.defineProperty(document, 'execCommand', {
      value: execCommandMock,
      writable: true,
      configurable: true
    })
    try {
      render(<ControlledInputHarness />)
      const input = screen.getByLabelText('Nome') as HTMLInputElement

      input.setSelectionRange(0, 5)
      await openMenu(input)
      fireEvent.click(screen.getByRole('menuitem', { name: /Colar/ }))

      await waitFor(() => {
        expect(execCommandMock).toHaveBeenCalledWith('paste')
      })
    } finally {
      Object.defineProperty(document, 'execCommand', {
        value: originalExecCommand,
        writable: true,
        configurable: true
      })
    }
  })

  it('global mode: right-click on a plain input opens the menu (copy/paste)', async () => {
    render(<GlobalHarness />)
    const input = screen.getByLabelText('Nome') as HTMLInputElement

    input.focus()
    input.setSelectionRange(0, 5)
    const menu = await openMenu(input)
    expect(menu).toBeInTheDocument()

    fireEvent.click(screen.getByRole('menuitem', { name: /Copiar/ }))
    expect(writeTextMock).toHaveBeenCalledWith('hello')

    input.setSelectionRange(6, 11)
    await openMenu(input)
    const pasteItem = screen.getByRole('menuitem', { name: /Colar/ })
    await waitFor(() => {
      expect(pasteItem).not.toBeDisabled()
    })
    fireEvent.click(pasteItem)
    await waitFor(() => {
      expect(input).toHaveValue('hello pasted text')
    })
  })

  it('global mode: right-click on a plain textarea opens the menu', async () => {
    render(<GlobalHarness />)
    const textarea = screen.getByLabelText('Descrição') as HTMLTextAreaElement

    textarea.focus()
    textarea.setSelectionRange(0, 5)
    await openMenu(textarea)
    fireEvent.click(screen.getByRole('menuitem', { name: /Recortar/ }))

    expect(writeTextMock).toHaveBeenCalledWith('lorem')
    await waitFor(() => {
      expect(textarea).toHaveValue(' ipsum')
    })
  })

  it('global mode: right-click on non-editable text does not open the menu', () => {
    render(<GlobalHarness />)

    fireEvent.contextMenu(screen.getByText('static text'), { clientX: 10, clientY: 10 })

    expect(screen.queryByRole('menu')).not.toBeInTheDocument()
  })

  it('global mode: clicking selected text preserves the selection', () => {
    render(<GlobalHarness />)
    const input = screen.getByLabelText('Nome') as HTMLInputElement
    input.focus()
    input.setSelectionRange(0, 5)

    expect(fireEvent.mouseDown(input)).toBe(false)
    expect(input.selectionStart).toBe(0)
    expect(input.selectionEnd).toBe(5)
    expect(input).toHaveFocus()
  })

  it('global mode: right-click on the field chrome resolves the sibling input', async () => {
    render(<GlobalChromeHarness />)

    const menu = await openMenu(screen.getByText('icon'))
    expect(menu).toBeInTheDocument()

    fireEvent.click(screen.getByRole('menuitem', { name: /Copiar/ }))
    expect(writeTextMock).toHaveBeenCalledWith('hello')
  })

  it('global mode: a scroll right after opening does not instantly close the menu', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    try {
      render(<GlobalHarness />)
      const input = screen.getByLabelText('Nome') as HTMLInputElement

      await openMenu(input)
      expect(screen.getByRole('menu')).toBeInTheDocument()

      fireEvent.scroll(window)
      expect(screen.getByRole('menu')).toBeInTheDocument()

      await vi.advanceTimersByTimeAsync(330)
      fireEvent.scroll(window)
      await waitFor(() => {
        expect(screen.queryByRole('menu')).not.toBeInTheDocument()
      })
    } finally {
      vi.useRealTimers()
    }
  })

  it('global mode: right-button mousedown alone opens the menu', async () => {
    render(<GlobalHarness />)
    const input = screen.getByLabelText('Nome') as HTMLInputElement
    input.focus()
    input.setSelectionRange(0, 5)

    fireEvent.mouseDown(input, { button: 2, clientX: 30, clientY: 40 })

    expect(await screen.findByRole('menu')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('menuitem', { name: /Copiar/ }))
    expect(writeTextMock).toHaveBeenCalledWith('hello')
  })

  it('global mode: right-button pointerdown alone opens the menu', async () => {
    render(<GlobalHarness />)
    const input = screen.getByLabelText('Nome') as HTMLInputElement
    input.focus()
    input.setSelectionRange(0, 5)

    fireEvent.pointerDown(input, { button: 2, clientX: 30, clientY: 40 })

    expect(await screen.findByRole('menu')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('menuitem', { name: /Copiar/ }))
    expect(writeTextMock).toHaveBeenCalledWith('hello')
  })

  it('global mode: trailing contextmenu does not restart the open menu', async () => {
    render(<GlobalHarness />)
    const input = screen.getByLabelText('Nome') as HTMLInputElement
    input.focus()
    input.setSelectionRange(0, 5)

    fireEvent.mouseDown(input, { button: 2, clientX: 30, clientY: 40 })
    expect(await screen.findByRole('menu')).toBeInTheDocument()

    fireEvent.contextMenu(input, { clientX: 30, clientY: 40 })
    expect(screen.getByRole('menu')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('menuitem', { name: /Copiar/ }))
    expect(writeTextMock).toHaveBeenCalledWith('hello')
  })

  it('trigger mode: right-button mousedown alone opens the menu', async () => {
    render(<ControlledInputHarness />)
    const input = screen.getByLabelText('Nome') as HTMLInputElement
    input.focus()
    input.setSelectionRange(0, 5)

    fireEvent.mouseDown(input, { button: 2, clientX: 30, clientY: 40 })

    expect(await screen.findByRole('menu')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('menuitem', { name: /Recortar/ }))
    expect(writeTextMock).toHaveBeenCalledWith('hello')
    await waitFor(() => {
      expect(input).toHaveValue(' world')
    })
  })

  it('falls back to execCommand copy when clipboard write is denied', async () => {
    writeTextMock.mockRejectedValue(new Error('denied'))
    const { mock: execCommandMock, restore } = mockExecCommand(true)
    try {
      render(<ControlledInputHarness />)
      const input = screen.getByLabelText('Nome') as HTMLInputElement
      input.focus()
      input.setSelectionRange(0, 5)

      await openMenu(input)
      fireEvent.click(screen.getByRole('menuitem', { name: /Copiar/ }))

      await waitFor(() => {
        expect(execCommandMock).toHaveBeenCalledWith('copy')
      })
      expect(input).toHaveFocus()
    } finally {
      restore()
    }
  })

  it('falls back to execCommand cut when clipboard write is denied', async () => {
    writeTextMock.mockRejectedValue(new Error('denied'))
    const { mock: execCommandMock, restore } = mockExecCommand(true)
    try {
      render(<ControlledInputHarness />)
      const input = screen.getByLabelText('Nome') as HTMLInputElement
      input.focus()
      input.setSelectionRange(0, 5)

      await openMenu(input)
      fireEvent.click(screen.getByRole('menuitem', { name: /Recortar/ }))

      await waitFor(() => {
        expect(execCommandMock).toHaveBeenCalledWith('cut')
      })
    } finally {
      restore()
    }
  })

  it('ignores non-text inputs', async () => {
    render(
      <ContextMenu>
        <ContextMenuTrigger asChild>
          <input type="checkbox" aria-label="Flag" />
        </ContextMenuTrigger>
        <ContextMenuContent />
      </ContextMenu>
    )
    const input = screen.getByLabelText('Flag')

    fireEvent.contextMenu(input, { clientX: 10, clientY: 10 })

    expect(screen.queryByRole('menu')).not.toBeInTheDocument()
  })
})
