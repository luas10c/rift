import { platform } from '@tauri-apps/plugin-os'

export function isMacosPlatform(): boolean {
  try {
    return platform() === 'macos'
  } catch {
    return false
  }
}

/**
 * Formats a TanStack hotkey string (e.g. `Mod+Shift+E`) for display:
 * macOS uses compact symbols (`⇧⌘E`), other platforms use `Ctrl+Shift+E`.
 */
export function formatShortcut(hotkey: string, isMac: boolean): string {
  const mapped = hotkey.split('+').map((part) => {
    switch (part.trim()) {
      case 'Mod':
        return isMac ? '⌘' : 'Ctrl'
      case 'Shift':
        return isMac ? '⇧' : 'Shift'
      case 'Alt':
        return isMac ? '⌥' : 'Alt'
      case 'Ctrl':
        return isMac ? '⌃' : 'Ctrl'
      default:
        return part.trim()
    }
  })

  if (!isMac) return mapped.join('+')

  const cmdIndex = mapped.indexOf('⌘')
  const shiftIndex = mapped.indexOf('⇧')
  if (cmdIndex >= 0 && shiftIndex > cmdIndex) {
    mapped[cmdIndex] = '⇧'
    mapped[shiftIndex] = '⌘'
  }
  return mapped.join('')
}
