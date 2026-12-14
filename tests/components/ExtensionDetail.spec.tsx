import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { i18n } from '#/i18n'
import type { ExtensionItem } from '#/bridge/extension'

import { ExtensionDetail } from '#/components/ExtensionDetail'

const sampleExtension: ExtensionItem = {
  id: 'dracula-theme.theme-dracula',
  identifier: 'dracula-theme.theme-dracula',
  publisher: 'dracula-theme',
  verified: false,
  name: 'Dracula Official',
  version: '2.25.0',
  description: 'Official Dracula theme',
  kind: 'theme',
  capabilities: ['theme'],
  builtin: false,
  installed: true,
  enabled: true,
  themes: []
}

describe('ExtensionDetail copy identifier button', () => {
  const writeTextMock = vi.fn()

  beforeEach(async () => {
    vi.useFakeTimers()
    await i18n.changeLanguage('en-US')
    writeTextMock.mockReset().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: writeTextMock },
      configurable: true
    })
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('copies the extension identifier and displays check state temporarily', async () => {
    render(
      <ExtensionDetail
        extension={sampleExtension}
        installed
        themes={[]}
      />
    )

    const copyBtn = screen.getByRole('button', { name: 'Identifier' })
    expect(copyBtn).toHaveAttribute('data-copied', 'false')

    fireEvent.click(copyBtn)
    await act(() => Promise.resolve())

    expect(writeTextMock).toHaveBeenCalledWith('dracula-theme.theme-dracula')
    expect(copyBtn).toHaveAttribute('data-copied', 'true')

    act(() => {
      vi.advanceTimersByTime(2000)
    })
    expect(copyBtn).toHaveAttribute('data-copied', 'false')
  })
})
