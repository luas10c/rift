import { beforeEach, describe, expect, it } from 'vitest'

import { getTauriMocks } from '~/mocks/tauri'
import { loadCustomHotkeys, saveCustomHotkeys } from '#/bridge/keybindings'

const tauriMocks = getTauriMocks()

describe('bridge/keybindings', () => {
  beforeEach(() => {
    const baseInvoke = tauriMocks.invoke.getMockImplementation()
    tauriMocks.invoke.mockImplementation(async (cmd: string, args?: Record<string, unknown>) => {
      if (cmd === 'load_keybindings') return { appQuit: 'Mod+Shift+Q' }
      if (cmd === 'save_keybindings') return undefined
      return baseInvoke ? baseInvoke(cmd, args) : undefined
    })
  })

  it('loads customized hotkeys from the backend file', async () => {
    await expect(loadCustomHotkeys()).resolves.toEqual({ appQuit: 'Mod+Shift+Q' })
    expect(tauriMocks.invoke).toHaveBeenCalledWith('load_keybindings')
  })

  it('returns empty bindings when loading fails', async () => {
    tauriMocks.invoke.mockImplementation(async () => {
      throw new Error('outside tauri')
    })

    await expect(loadCustomHotkeys()).resolves.toEqual({})
  })

  it('saves customized hotkeys through the backend command', async () => {
    await saveCustomHotkeys({ appQuit: 'Mod+Shift+Q', appReload: null })

    expect(tauriMocks.invoke).toHaveBeenCalledWith('save_keybindings', {
      bindings: { appQuit: 'Mod+Shift+Q', appReload: null }
    })
  })
})
