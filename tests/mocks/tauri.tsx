import { vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  platform: vi.fn(),

  minimize: vi.fn(),
  toggleMaximize: vi.fn(),
  close: vi.fn(),
  isMaximized: vi.fn(),
  listen: vi.fn(),
  unlisten: vi.fn()
}))

vi.mock('@tauri-apps/plugin-os', () => ({
  platform: mocks.platform
}))

vi.mock('@tauri-apps/api/window', () => ({
  getCurrentWindow: () => ({
    minimize: mocks.minimize,
    toggleMaximize: mocks.toggleMaximize,
    close: mocks.close,
    isMaximized: mocks.isMaximized,
    listen: mocks.listen
  })
}))
