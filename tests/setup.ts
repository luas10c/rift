import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach, beforeEach, vi } from 'vitest'

import '#/i18n'
// Mocks must register before any bridge module imports @tauri-apps/api/*
import { resetTauriMocks } from './mocks/tauri'
import { syncEngineExtensions } from '#/bridge/extension-engines'
import { ensureI18nReady, i18n, loadLanguageCatalog } from '#/i18n'
import { clearAllEntitySearchStates } from '#/state/entity-search-state'

delete (Element.prototype as { animate?: unknown }).animate

beforeEach(async () => {
  vi.resetModules()
  vi.clearAllMocks()
  clearAllEntitySearchStates()

  await ensureI18nReady()
  await loadLanguageCatalog('pt-BR')
  await i18n.changeLanguage('pt-BR')

  resetTauriMocks()
  // Engines are served by the backend; populate the registry the same
  // way app bootstrap does so synchronous consumers see the builtins.
  await syncEngineExtensions()
})

afterEach(() => {
  cleanup()
})

const abortHandler = (reason: unknown) => {
  if (
    reason instanceof Error
    && (reason.name === 'AbortError' || reason.message?.includes('The animation was canceled'))
  ) {
    return
  }
}

declare const process: {
  rawListeners: (event: string) => Array<{ name?: string }>
  on: (event: string, handler: (reason: unknown) => void) => void
}

if (!process.rawListeners('unhandledRejection').some((fn: { name?: string }) => fn.name === 'abortHandler')) {
  process.on('unhandledRejection', abortHandler)
}
