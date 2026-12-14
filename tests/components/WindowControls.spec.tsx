import { describe, it, expect } from 'vitest'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import { getTauriMocks } from '~/mocks/tauri'

const tauriMocks = getTauriMocks()

async function renderWindowControls(platform = 'linux') {
  tauriMocks.platform.mockReturnValue(platform)

  const { WindowControls } = await import('#/components/WindowControls')

  return render(<WindowControls />)
}
describe('WindowControls Tests', () => {
  it('should render window control buttons', async () => {
    await renderWindowControls()

    expect(
      screen.getByRole('button', { name: /minimizar janela|minimize window/i })
    ).toBeInTheDocument()

    expect(
      screen.getByRole('button', { name: /maximizar janela|maximize window/i })
    ).toBeInTheDocument()

    expect(
      screen.getByRole('button', { name: /fechar janela|close window/i })
    ).toBeInTheDocument()
  })

  it('should render full-height buttons flush together like VS Code', async () => {
    await renderWindowControls()

    const minimize = screen.getByRole('button', { name: /minimizar janela|minimize window/i })
    expect(minimize.className).toContain('h-full')
    expect(minimize.className).toContain('rounded-none')

    const close = screen.getByRole('button', { name: /fechar janela|close window/i })
    expect(close.className).toContain('h-full')
    expect(close.parentElement?.className).toContain('h-full')
    expect(close.parentElement?.className).not.toContain('gap-4')
  })

  it('should minimize window when clicking minimize button', async () => {
    const user = userEvent.setup()

    await renderWindowControls()

    await user.click(screen.getByRole('button', { name: /minimizar janela|minimize window/i }))

    expect(tauriMocks.currentWindow.minimize).toHaveBeenCalledTimes(1)
  })

  it('should close window when clicking close button', async () => {
    const user = userEvent.setup()

    await renderWindowControls()

    await user.click(screen.getByRole('button', { name: /fechar janela|close window/i }))

    expect(tauriMocks.currentWindow.close).toHaveBeenCalledTimes(1)
  })

  it('should toggle maximize window when clicking maximize button', async () => {
    const user = userEvent.setup()

    await renderWindowControls()

    await user.click(screen.getByRole('button', { name: /maximizar janela|maximize window/i }))

    expect(tauriMocks.currentWindow.toggleMaximize).toHaveBeenCalledTimes(1)
    expect(tauriMocks.currentWindow.isMaximized).toHaveBeenCalled()
  })

  it('should render restore button when window is maximized', async () => {
    tauriMocks.currentWindow.isMaximized.mockResolvedValue(true)

    await renderWindowControls()

    expect(
      await screen.findByRole('button', { name: /restaurar janela|restore window/i })
    ).toBeInTheDocument()
  })

  it('should listen to resize event', async () => {
    await renderWindowControls()

    await waitFor(() => {
      expect(tauriMocks.currentWindow.listen).toHaveBeenCalledWith(
        'tauri://resize',
        expect.any(Function)
      )
    })
  })

  it('should sync maximized state when resize event is emitted', async () => {
    let resizeCallback: (() => void) | undefined

    tauriMocks.currentWindow.listen.mockImplementationOnce(async (_event, callback) => {
      resizeCallback = callback

      return tauriMocks.currentWindow.unlisten
    })

    tauriMocks.currentWindow.isMaximized
      .mockResolvedValueOnce(false)
      .mockResolvedValueOnce(true)

    await renderWindowControls()

    await waitFor(() => {
      expect(tauriMocks.currentWindow.listen).toHaveBeenCalledTimes(1)
    })

    resizeCallback?.()

    expect(
      await screen.findByRole('button', { name: /restaurar janela|restore window/i })
    ).toBeInTheDocument()
  })

  it('should remove listener on unmount', async () => {
    const { unmount } = await renderWindowControls()

    await waitFor(() => {
      expect(tauriMocks.currentWindow.listen).toHaveBeenCalledTimes(1)
    })

    unmount()

    expect(tauriMocks.currentWindow.unlisten).toHaveBeenCalledTimes(1)
  })
})
