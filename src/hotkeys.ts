import { defineAppHotkeys } from '@tanstack/react-hotkeys'

export const appHotkeys = defineAppHotkeys({
  appReload: { hotkey: 'Mod+R', meta: { group: 'app' } },
  appQuit: { hotkey: 'Mod+Q', meta: { group: 'app' } },
  appFullscreen: { hotkey: 'F11', meta: { group: 'app' } },
  appThemes: { hotkey: 'Mod+Shift+T', meta: { group: 'app' } },
  navSettings: { hotkey: 'Mod+,', meta: { group: 'navigation' } },
  navExplorer: { hotkey: 'Mod+Shift+E', meta: { group: 'navigation' } },
  navExtensions: { hotkey: 'Mod+Shift+X', meta: { group: 'navigation' } },
  navHistory: { hotkey: 'Mod+Shift+H', meta: { group: 'navigation' } },
  navKeyboardShortcuts: { hotkey: 'Mod+Shift+K', meta: { group: 'navigation' } },
  commandPalette: { hotkey: 'Mod+K', meta: { group: 'navigation' } },
  connectionSwitch: { hotkey: 'Mod+Shift+O', meta: { group: 'connection' } },
  editUndo: { hotkey: 'Mod+Z', meta: { group: 'edit' } },
  editRedo: { hotkey: 'Mod+Shift+Z', meta: { group: 'edit' } }
})
