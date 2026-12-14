import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { CopyButton } from '#/components/CopyButton'

describe('CopyButton', () => {
  const writeTextMock = vi.fn()

  beforeEach(() => {
    vi.useFakeTimers()
    writeTextMock.mockReset().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: writeTextMock },
      configurable: true
    })
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('copies value to clipboard and toggles check state for durationMs', async () => {
    const onCopied = vi.fn()
    render(
      <CopyButton
        value="dracula-theme.theme-dracula"
        label="Identifier"
        copiedAriaLabel="Copied"
        durationMs={2000}
        onCopied={onCopied}
      />
    )

    const button = screen.getByRole('button', { name: 'Identifier' })
    expect(button).toHaveAttribute('data-copied', 'false')

    fireEvent.click(button)
    await act(() => Promise.resolve())

    expect(writeTextMock).toHaveBeenCalledWith('dracula-theme.theme-dracula')
    expect(onCopied).toHaveBeenCalledTimes(1)
    expect(button).toHaveAttribute('data-copied', 'true')
    expect(button).toHaveAccessibleName('Copied')

    act(() => {
      vi.advanceTimersByTime(1999)
    })
    expect(button).toHaveAttribute('data-copied', 'true')

    act(() => {
      vi.advanceTimersByTime(1)
    })
    expect(button).toHaveAttribute('data-copied', 'false')
    expect(button).toHaveAccessibleName('Identifier')
  })

  it('renders labeled button variant and updates copiedLabel temporarily', async () => {
    render(
      <CopyButton
        value="hello"
        variant="outline"
        copiedLabel="Copied!"
        durationMs={1500}
      >
        Copy
      </CopyButton>
    )

    const button = screen.getByRole('button', { name: 'Copy' })
    fireEvent.click(button)
    await act(() => Promise.resolve())

    expect(button).toHaveTextContent('Copied!')
    expect(button).toHaveAttribute('data-copied', 'true')

    act(() => {
      vi.advanceTimersByTime(1500)
    })
    expect(button).toHaveTextContent('Copy')
    expect(button).toHaveAttribute('data-copied', 'false')
  })

  it('invokes onCopyError and keeps idle state when clipboard write fails', async () => {
    writeTextMock.mockRejectedValueOnce(new Error('denied'))
    const onCopyError = vi.fn()

    render(
      <CopyButton
        value="secret"
        label="Copy identifier"
        onCopyError={onCopyError}
      />
    )

    const button = screen.getByRole('button', { name: 'Copy identifier' })
    fireEvent.click(button)
    await act(() => Promise.resolve())

    expect(onCopyError).toHaveBeenCalledTimes(1)
    expect(button).toHaveAttribute('data-copied', 'false')
  })

  it('defaults copied text to Copied! when compact is false and hides text when compact is true', async () => {
    const { rerender } = render(
      <CopyButton value="SELECT 1" variant="outline">
        Copiar SQL
      </CopyButton>
    )

    const fullButton = screen.getByRole('button', { name: 'Copiar SQL' })
    expect(fullButton).toHaveTextContent('Copiar SQL')
    fireEvent.click(fullButton)
    await act(() => Promise.resolve())
    expect(fullButton).toHaveTextContent('Copied!')

    rerender(
      <CopyButton value="SELECT 1" variant="outline" compact>
        Copiar SQL
      </CopyButton>
    )

    const compactButton = screen.getByRole('button', { name: 'Copiar SQL' })
    expect(compactButton).toHaveTextContent('')
  })
})
