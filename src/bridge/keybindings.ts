import { invoke } from '@tauri-apps/api/core'
import type { CustomHotkeys } from '@tanstack/react-hotkeys'

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export async function loadCustomHotkeys(): Promise<CustomHotkeys> {
  try {
    const loaded = await invoke<unknown>('load_keybindings')
    return isRecord(loaded) ? (loaded as CustomHotkeys) : {}
  } catch {
    return {}
  }
}

export async function saveCustomHotkeys(next: CustomHotkeys): Promise<void> {
  await invoke('save_keybindings', { bindings: next }).catch(() => undefined)
}
