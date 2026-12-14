import { vi } from 'vitest'

export const tauriWindowMocks = vi.hoisted(() => ({
  currentWindow: {
    minimize: vi.fn(),
    toggleMaximize: vi.fn(),
    close: vi.fn(),
    isMaximized: vi.fn(),
    listen: vi.fn(),
    unlisten: vi.fn()
  }
}))

vi.mock('@tauri-apps/api/window', () => ({
  getCurrentWindow: () => tauriWindowMocks.currentWindow
}))

export function resetTauriWindowMocks() {
  tauriWindowMocks.currentWindow.minimize.mockResolvedValue(undefined)
  tauriWindowMocks.currentWindow.toggleMaximize.mockResolvedValue(undefined)
  tauriWindowMocks.currentWindow.close.mockResolvedValue(undefined)
  tauriWindowMocks.currentWindow.isMaximized.mockResolvedValue(false)
  tauriWindowMocks.currentWindow.listen.mockResolvedValue(
    tauriWindowMocks.currentWindow.unlisten
  )
}
