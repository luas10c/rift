import { act, fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { i18n } from '#/i18n'
import type { AboutInfo } from '#/utils/about-info'

import { AboutDialog } from '#/components/AboutDialog'

const sampleInfo: AboutInfo = {
  appName: 'Rift',
  version: '0.0.1',
  commit: 'abc1234',
  date: '2026-12-01',
  tauri: '2.x',
  os: 'Linux',
  webview: 'WebKit'
}

describe('AboutDialog i18n', () => {
  const writeTextMock = vi.fn()

  beforeEach(() => {
    writeTextMock.mockReset().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: writeTextMock },
      configurable: true
    })
  })

  it('renders localized labels in en-US and pt-BR and switches copy button state', async () => {
    await i18n.changeLanguage('en-US')
    const { rerender } = render(<AboutDialog open onOpenChange={() => {}} info={sampleInfo} />)

    expect(screen.getByText(/Version\s*:/)).toBeInTheDocument()
    expect(screen.getByText(/Date\s*:/)).toBeInTheDocument()
    expect(screen.getByText(/OS\s*:/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Close' })).toBeInTheDocument()
    const copyBtnEn = screen.getByRole('button', { name: 'Copy' })
    expect(copyBtnEn).toBeInTheDocument()

    fireEvent.click(copyBtnEn)
    await act(() => Promise.resolve())
    expect(copyBtnEn).toHaveTextContent('Copied!')

    await i18n.changeLanguage('pt-BR')
    rerender(<AboutDialog open onOpenChange={() => {}} info={sampleInfo} />)
    expect(screen.getByText(/Versão\s*:/)).toBeInTheDocument()
    expect(screen.getByText(/Data\s*:/)).toBeInTheDocument()
    expect(screen.getByText(/SO\s*:/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Fechar' })).toBeInTheDocument()
  })
})
