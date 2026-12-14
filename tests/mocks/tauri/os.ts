import { vi } from 'vitest'

export const tauriOsMocks = vi.hoisted(() => ({
  platform: vi.fn()
}))

vi.mock('@tauri-apps/plugin-os', () => ({
  platform: tauriOsMocks.platform
}))

export function resetTauriOsMocks() {
  tauriOsMocks.platform.mockReturnValue('linux')
}
