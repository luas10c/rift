import React from 'react'
import { createRoot } from 'react-dom/client'
import { invoke } from '@tauri-apps/api/core'

import { App } from '#/app'
import { syncEngineExtensions } from '#/bridge/extension-engines'
import { loadAppConfig } from '#/bridge/config'
import {
  applyThemeColors,
  setActiveTheme,
  type ThemeColors
} from '#/theme'

async function bootstrap() {
  let themeIdentifier = 'midnight'

  try {
    try {
      const config = await loadAppConfig()
      if (config?.theme && config.theme !== 'system') {
        themeIdentifier = config.theme
      }
    } catch (err) {
      console.warn('Running outside Tauri environment or failed to load desktop config:', err)
    }

    setActiveTheme(themeIdentifier)

    // Theme colors and engine extensions are fetched in parallel with the
    // first paint instead of blocking it; both apply themselves when ready.
    void invoke<ThemeColors>('load_theme_colors_for_identifier', {
      identifier: themeIdentifier
    })
      .then((colors) => {
        if (colors && (colors.workbench || colors.button || colors.tokens)) {
          applyThemeColors(colors)
        }
      })
      .catch(() => {})

    // Engines are served by the backend (builtin + installed extensions);
    // sync before first paint so screens never render with an empty registry.
    try {
      await syncEngineExtensions()
    } catch (err) {
      console.warn('Failed to sync engine extensions:', err)
    }

    createRoot(document.getElementById('root') as HTMLElement).render(
      <React.StrictMode>
        <App />
      </React.StrictMode>
    )
  } finally {
    // The window must never stay invisible, even if bootstrap above failed.
    await invoke('show_main_window').catch(() => {})
  }
}

document.addEventListener('contextmenu', (event) => {
  event.preventDefault()
  return true
})

bootstrap()
