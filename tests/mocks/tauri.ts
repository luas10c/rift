import { vi } from 'vitest'

import azerothcoreSpec from '../../src-tauri/src/extension/builtin/engine-azerothcore-335a/engine.json'
import trinitycoreSpec from '../../src-tauri/src/extension/builtin/engine-trinitycore-335a/engine.json'
import skyfireSpec from '../../src-tauri/src/extension/builtin/engine-skyfire-548/engine.json'
import cmangosWotlkSpec from '../../src-tauri/src/extension/builtin/engine-cmangos-wotlk/engine.json'
import cmangosTbcSpec from '../../src-tauri/src/extension/builtin/engine-cmangos-tbc/engine.json'
import cmangosClassicSpec from '../../src-tauri/src/extension/builtin/engine-cmangos-classic/engine.json'
import baseDefinitions from '../../src-tauri/src/extension/builtin/base-definitions.json'

type DefinitionsSections = Record<string, Record<string, unknown>>

// Mirror of the backend merge (base catalog overridden per section key).
function mergedDefinitions(spec: { definitions?: DefinitionsSections }): DefinitionsSections {
  const base = baseDefinitions as DefinitionsSections
  const override = spec.definitions ?? {}
  const merged: DefinitionsSections = {}
  for (const section of ['enums', 'hierarchicalEnums', 'bitmasks']) {
    merged[section] = { ...(base[section] ?? {}), ...(override[section] ?? {}) }
  }
  return merged
}

const BUILTIN_ENGINE_SPEC_ENTRIES = [
  { extensionId: 'rift.engine-azerothcore-335a', builtin: true, spec: azerothcoreSpec, definitions: mergedDefinitions(azerothcoreSpec), locales: null, error: null },
  { extensionId: 'rift.engine-trinitycore-335a', builtin: true, spec: trinitycoreSpec, definitions: mergedDefinitions(trinitycoreSpec), locales: null, error: null },
  { extensionId: 'rift.engine-skyfire-548', builtin: true, spec: skyfireSpec, definitions: mergedDefinitions(skyfireSpec), locales: null, error: null },
  { extensionId: 'rift.engine-cmangos-wotlk', builtin: true, spec: cmangosWotlkSpec, definitions: mergedDefinitions(cmangosWotlkSpec), locales: null, error: null },
  { extensionId: 'rift.engine-cmangos-tbc', builtin: true, spec: cmangosTbcSpec, definitions: mergedDefinitions(cmangosTbcSpec), locales: null, error: null },
  { extensionId: 'rift.engine-cmangos-classic', builtin: true, spec: cmangosClassicSpec, definitions: mergedDefinitions(cmangosClassicSpec), locales: null, error: null }
]

const tauriMocks = {
  // @tauri-apps/api/core
  invoke: vi.fn(),

  // @tauri-apps/api/app
  getVersion: vi.fn(),

  // @tauri-apps/plugin-os
  platform: vi.fn(),

  // @tauri-apps/api/window
  currentWindow: {
    isAlwaysOnTop: vi.fn(),
    isMaximized: vi.fn(),
    minimize: vi.fn(),
    toggleMaximize: vi.fn(),
    isClosable: vi.fn(),
    close: vi.fn(),
    isFullscreen: vi.fn(),
    isMaximizable: vi.fn(),
    isMinimizable: vi.fn(),
    isMinimized: vi.fn(),
    isResizable: vi.fn(),
    emit: vi.fn(),
    emitTo: vi.fn(),
    listen: vi.fn(),
    once: vi.fn(),
    unlisten: vi.fn(),
    onCloseRequested: vi.fn(),
    onDragDropEvent: vi.fn(),
    onFocusChanged: vi.fn(),
    onResized: vi.fn(),
    onMoved: vi.fn(),
    startDragging: vi.fn(),
    startResizeDragging: vi.fn(),
    requestUserAttention: vi.fn(),
    setFullscreen: vi.fn(),
    setPosition: vi.fn()
  },

  // @tauri-apps/plugin-opener
  openUrl: vi.fn(),
  openPath: vi.fn(),
  revealItemInDir: vi.fn(),

  listen: vi.fn(),
  emit: vi.fn(),

  // @tauri-apps/plugin-positioner
  moveWindow: vi.fn(),
  Position: {
    TopLeft: 'TopLeft',
    TopRight: 'TopRight',
    BottomLeft: 'BottomLeft',
    BottomRight: 'BottomRight',
    Center: 'Center'
  },

  // @tauri-apps/plugin-process
  exit: vi.fn(),
  relaunch: vi.fn(),

  // @tauri-apps/plugin-updater
  check: vi.fn()
}

vi.mock('@tauri-apps/api/core', () => ({
  invoke: tauriMocks.invoke
}))

vi.mock('@tauri-apps/api/app', () => ({
  getVersion: tauriMocks.getVersion
}))

vi.mock('@tauri-apps/plugin-os', () => ({
  platform: tauriMocks.platform
}))

vi.mock('@tauri-apps/api/window', () => ({
  getCurrentWindow: () => tauriMocks.currentWindow,
  Window: {
    getCurrent: () => tauriMocks.currentWindow,
    getAll: vi.fn().mockResolvedValue([tauriMocks.currentWindow]),
    getByLabel: vi.fn().mockResolvedValue(tauriMocks.currentWindow),
    getFocusedWindow: vi.fn().mockResolvedValue(tauriMocks.currentWindow)
  }
}))

vi.mock('@tauri-apps/api/event', () => ({
  listen: tauriMocks.listen,
  emit: tauriMocks.emit,
  once: tauriMocks.listen,
  unlisten: vi.fn()
}))

vi.mock('@tauri-apps/plugin-opener', () => ({
  openUrl: tauriMocks.openUrl,
  openPath: tauriMocks.openPath,
  revealItemInDir: tauriMocks.revealItemInDir
}))

vi.mock('@tauri-apps/plugin-positioner', () => ({
  moveWindow: tauriMocks.moveWindow,
  Position: tauriMocks.Position
}))

vi.mock('@tauri-apps/plugin-process', () => ({
  exit: tauriMocks.exit,
  relaunch: tauriMocks.relaunch
}))

vi.mock('@tauri-apps/plugin-updater', () => ({
  check: tauriMocks.check
}))

export function getTauriMocks() {
  return tauriMocks
}

export function resetTauriMocks() {
  const installedMarketplaceListings = new Map<string, Record<string, unknown>>()

  tauriMocks.invoke.mockReset()
  tauriMocks.invoke.mockImplementation(async (cmd: string, args?: Record<string, unknown>) => {
    if (cmd === 'list_engine_specs') {
      return BUILTIN_ENGINE_SPEC_ENTRIES
    }
    if (cmd === 'list_themes') {
      return [
        { identifier: 'emerald', label: 'Emerald', path: 'emerald.theme.toml', selected: false },
        { identifier: 'midnight', label: 'Midnight', path: 'midnight.theme.toml', selected: false },
        { identifier: 'dark', label: 'Dark', path: 'dark.theme.toml', selected: false }
      ]
    }
    if (cmd === 'load_theme_colors_for_identifier' || cmd === 'load_theme_colors') {
      const id = (args?.identifier as string) || 'emerald'
      if (id === 'emerald') {
        return {
          workbench: { background: '#171717', foreground: '#ebe9e1' },
          button: {
            primaryBackground: '#20e28e',
            primaryForeground: '#121212',
            primaryHoverBackground: '#69e7b0',
            primaryActiveBackground: '#20e28e',
            primaryBorderColor: '#00000000',
            secondaryBackground: '#1f1f1f',
            secondaryBorderColor: '#2e2e2e'
          },
          input: {
            background: '#272727',
            foreground: '#ebe9e1',
            placeholder: '#bdbdbd',
            borderColor: '#2e2e2e',
            focusBorderColor: '#20e28e',
            borderRadius: '6px'
          },
          editor: { background: '#171717', foreground: '#ebe9e1' },
          code: {
            background: '#1f1f1f',
            foreground: '#ebe9e1',
            comment: '#bdbab0',
            string: '#6ee7b7',
            number: '#facc15',
            keyword: '#20e28e',
            operator: '#d5d7d8',
            punctuation: '#bdbdbd',
            property: '#f9a8d4',
            constant: '#d8b4fe'
          },
          tokenColors: [
            { scope: 'comment', settings: { foreground: '#bdbab0', fontStyle: 'italic' } },
            { scope: 'keyword', settings: { foreground: '#20e28e', fontStyle: 'bold' } },
            { scope: ['entity.name.function', 'entity.name.method', 'support.function'], settings: { foreground: '#38bdf8' } },
            { scope: ['constant.numeric', 'number'], settings: { foreground: '#facc15' } },
            { scope: 'string', settings: { foreground: '#6ee7b7' } },
            { scope: ['variable.other.property', 'entity.name.tag', 'meta.property-name'], settings: { foreground: '#f9a8d4' } }
          ],
          tokens: {
            'color-background': '#171717',
            'color-accent': '#20e28e',
            'color-text-muted': '#bdbdbd'
          }
        }
      }
      if (id === 'midnight') {
        return {
          workbench: { background: '#1b1b24', foreground: '#ebe9e1' },
          button: {
            primaryBackground: '#a9a6ff',
            primaryForeground: '#12122e',
            primaryHoverBackground: '#c4bdff',
            primaryActiveBackground: '#a9a6ff',
            secondaryBackground: '#24242e',
            secondaryBorderColor: '#2e2e38'
          },
          input: {
            background: '#2a2a33',
            foreground: '#ebe9e1',
            placeholder: '#bdbab0',
            borderRadius: '6px'
          },
          editor: { background: '#1b1b24', foreground: '#ebe9e1' },
          scrollbar: { track: '#2a2a33' },
          code: {
            background: '#24242e',
            foreground: '#ebe9e1',
            comment: '#bdbab0',
            string: '#4ade80',
            number: '#ffd166',
            keyword: '#b3b0ff',
            operator: '#d3cfc7',
            punctuation: '#bdbab0',
            property: '#d8b4fe',
            constant: '#fca85c'
          },
          tokenColors: [
            { scope: 'comment', settings: { foreground: '#bdbab0', fontStyle: 'italic' } },
            { scope: 'keyword', settings: { foreground: '#b3b0ff', fontStyle: 'bold' } },
            { scope: ['entity.name.function', 'entity.name.method', 'support.function'], settings: { foreground: '#8bbeff' } },
            { scope: ['constant.numeric', 'number'], settings: { foreground: '#ffd166' } },
            { scope: 'string', settings: { foreground: '#4ade80' } },
            { scope: ['variable.other.property', 'entity.name.tag', 'meta.property-name'], settings: { foreground: '#d8b4fe' } }
          ],
          tokens: {
            'color-background': '#1b1b24',
            'color-accent': '#a9a6ff',
            'color-text-muted': '#bdbab0',
            'color-scrollbar-track': '#2a2a33'
          }
        }
      }
      if (id === 'dark') {
        return {
          workbench: { background: '#1f2020', foreground: '#e4e4e7' },
          button: {
            primaryBackground: '#22d3ee',
            primaryForeground: '#0a0a0a'
          },
          input: {
            background: '#202220',
            foreground: '#e4e4e7',
            borderRadius: '6px'
          },
          editor: { background: '#202220', foreground: '#e4e4e7' },
          code: {
            background: '#141416',
            foreground: '#e4e4e7',
            comment: '#8a8a96',
            string: '#86efac',
            number: '#fcd34d',
            keyword: '#22d3ee'
          },
          tokenColors: [
            { scope: 'comment', settings: { foreground: '#8a8a96', fontStyle: 'italic' } },
            { scope: 'keyword', settings: { foreground: '#22d3ee', fontStyle: 'bold' } },
            { scope: ['entity.name.function', 'entity.name.method', 'support.function'], settings: { foreground: '#818cf8' } },
            { scope: ['constant.numeric', 'number'], settings: { foreground: '#fcd34d' } },
            { scope: ['string'], settings: { foreground: '#86efac' } },
            { scope: ['variable.other.property', 'entity.name.tag', 'meta.property-name'], settings: { foreground: '#f472b6' } }
          ],
          tokens: {
            'color-background': '#1f2020',
            'color-accent': '#22d3ee',
            'workbench-background': '#1f2020'
          }
        }
      }
      return null
    }
    if (cmd === 'search_extensions') {
      const filter = args?.filter as { query?: string, kind?: string, installed?: boolean, builtin?: boolean } | undefined
      let list = [
        {
          id: 'rift.discord-presence',
          identifier: 'discord-presence',
          publisher: 'rift',
          verified: true,
          name: 'Discord Presence',
          version: '1.0.0',
          description: 'Discord Rich Presence for Keira4.',
          kind: 'discordPresence',
          entrypoint: 'extension.js',
          capabilities: ['discordPresence'],
          builtin: true,
          installed: true,
          enabled: true,
          icon: 'asset://localhost/rift.discord-presence/icon.png',
          themes: []
        },
        {
          id: 'rift.theme-emerald',
          identifier: 'theme-emerald',
          publisher: 'rift',
          verified: true,
          name: 'Emerald Theme',
          version: '1.0.0',
          description: 'Dark Mode theme for Keira4 with lime accents.',
          kind: 'theme',
          capabilities: ['theme'],
          builtin: true,
          installed: true,
          enabled: true,
          themes: [{ identifier: 'emerald', label: 'Emerald', path: 'emerald.theme.toml' }]
        },
        {
          id: 'rift.theme-midnight',
          identifier: 'theme-midnight',
          publisher: 'rift',
          verified: true,
          name: 'Midnight Theme',
          version: '1.0.0',
          description: 'Midnight dark theme for Keira4.',
          kind: 'theme',
          capabilities: ['theme'],
          builtin: true,
          installed: true,
          enabled: false,
          themes: [{ identifier: 'midnight', label: 'Midnight', path: 'midnight.theme.toml' }]
        },
        {
          id: 'rift.theme-dark',
          identifier: 'theme-dark',
          publisher: 'rift',
          verified: true,
          name: 'Dark Theme',
          version: '1.0.0',
          description: 'Dark theme for Keira4 with cyan accents.',
          kind: 'theme',
          capabilities: ['theme'],
          builtin: true,
          installed: true,
          enabled: true,
          themes: [{ identifier: 'dark', label: 'Dark', path: 'dark.theme.toml' }]
        },
        {
          id: 'community.custom-tool',
          identifier: 'custom-tool',
          publisher: 'community',
          verified: false,
          name: 'Custom Tool',
          version: '0.1.0',
          description: 'A third-party community plugin.',
          kind: 'functionality',
          entrypoint: 'extension.js',
          capabilities: ['functionality'],
          builtin: false,
          installed: true,
          enabled: true,
          themes: []
        },
        {
          id: 'demo.exemplo-hello',
          identifier: 'exemplo-hello',
          publisher: 'demo',
          verified: true,
          name: 'Exemplo Hello',
          version: '1.0.0',
          description: 'Extensão de exemplo para testes de versão.',
          kind: 'functionality',
          capabilities: ['functionality'],
          builtin: false,
          installed: false,
          enabled: true,
          themes: []
        }
      ]
      if (filter?.query) {
        const q = filter.query.toLowerCase()
        list = list.filter((item) => item.name.toLowerCase().includes(q) || item.id.toLowerCase().includes(q))
      }
      if (filter?.kind) {
        list = list.filter((item) => item.kind === filter.kind)
      }
      if (filter?.builtin !== undefined) {
        list = list.filter((item) => item.builtin === filter.builtin)
      } else {
        list = list.filter((item) => !item.builtin)
      }
      list = [
        ...list,
        ...(installedMarketplaceListings.values() as unknown as typeof list)
      ]
      return list
    }
    if (cmd === 'set_extension_enabled') {
      return true
    }
    if (cmd === 'fetch_marketplace_index') {
      return [
        {
          id: 'community.market-theme',
          name: 'Market Theme',
          publisher: 'community',
          version: '1.0.0',
          description: 'A theme distributed through the marketplace.',
          kind: 'theme',
          identifier: 'market',
          verified: false,
          download: 'https://example.com/market.theme.toml',
          sha256: ''
        },
        {
          id: 'community.market-tool',
          name: 'Market Tool',
          publisher: 'community',
          version: '0.2.0',
          description: 'A functionality extension from the marketplace.',
          kind: 'functionality',
          verified: false,
          download: 'https://example.com/market-tool.zip',
          entrypoint: 'extension.js'
        },
        {
          id: 'demo.exemplo-hello',
          name: 'Exemplo Hello',
          publisher: 'demo',
          version: '1.2.0',
          description: 'Extensão de exemplo para testes de versão.',
          kind: 'functionality',
          verified: true,
          download: 'https://example.com/exemplo-hello-1.2.0.zip',
          entrypoint: 'extension.js',
          releasedAt: Date.now() - 86400000,
          preRelease: false
        },
        {
          id: 'demo.exemplo-hello',
          name: 'Exemplo Hello',
          publisher: 'demo',
          version: '1.1.0',
          description: 'Extensão de exemplo para testes de versão.',
          kind: 'functionality',
          verified: true,
          download: 'https://example.com/exemplo-hello-1.1.0.zip',
          entrypoint: 'extension.js',
          releasedAt: Date.now() - 172800000,
          preRelease: true
        },
        {
          id: 'demo.exemplo-hello',
          name: 'Exemplo Hello',
          publisher: 'demo',
          version: '1.0.0',
          description: 'Extensão de exemplo para testes de versão.',
          kind: 'functionality',
          verified: true,
          download: 'https://example.com/exemplo-hello-1.0.0.zip',
          entrypoint: 'extension.js',
          releasedAt: Date.now() - 259200000,
          preRelease: false
        }
      ]
    }
    if (cmd === 'install_marketplace_extension') {
      const listing = (args?.listing ?? {}) as { id?: string, name?: string, publisher?: string, version?: string, description?: string, kind?: string, entrypoint?: string }
      if (listing.id) {
        installedMarketplaceListings.set(listing.id, {
          id: listing.id,
          identifier: listing.id,
          publisher: listing.publisher ?? 'community',
          verified: false,
          name: listing.name ?? listing.id,
          version: listing.version ?? '1.0.0',
          description: listing.description,
          kind: listing.kind ?? 'theme',
          entrypoint: listing.entrypoint,
          capabilities: [listing.kind ?? 'theme'],
          builtin: false,
          installed: true,
          enabled: true,
          themes: []
        })
      }
      return []
    }
    if (cmd === 'get_extension_readme') {
      const extensionId = args?.extensionId as string | undefined
      const readmes: Record<string, string> = {
        'rift.discord-presence': [
          '# Discord Presence',
          '',
          'Exibe o status do Keira4 no Discord Rich Presence.',
          '',
          '## Recursos',
          '',
          '- Mostra a conexão ativa no Discord',
          '- Ativação sem reiniciar o app'
        ].join('\n'),
        'rift.theme-emerald': [
          '# Emerald Theme',
          '',
          'Tema escuro com acentos esmeralda.',
          '',
          '## Como usar',
          '',
          '1. Abra **Extensões**',
          '2. Selecione **Emerald Theme**',
          '3. Clique em **Aplicar tema**'
        ].join('\n'),
        'rift.theme-midnight': [
          '# Midnight Theme',
          '',
          'Tema meia-noite para sessões longas de edição.',
          '',
          '## Identificador',
          '',
          '`midnight`'
        ].join('\n'),
        'rift.theme-dark': [
          '# Dark Theme',
          '',
          'Tema escuro padrão do Keira4.',
          '',
          '## Identificador',
          '',
          '`dark`'
        ].join('\n'),
        'community.custom-tool': [
          '# Custom Tool',
          '',
          'Ferramenta de terceiros da comunidade.',
          '',
          '- `functionality` kind com `extension.js`'
        ].join('\n'),
        'demo.exemplo-hello': [
          '# Exemplo Hello',
          '',
          'Extensão de exemplo.',
          '',
          '## Changelog',
          '',
          'Veja CHANGELOG.md'
        ].join('\n')
      }
      return readmes[extensionId ?? ''] ?? ''
    }
    if (cmd === 'get_extension_changelog') {
      const extensionId = args?.extensionId as string | undefined
      if (extensionId === 'demo.exemplo-hello') {
        return '# Changelog\n\n## 1.2.0\n- Nova versão'
      }
      return null
    }
    if (cmd === 'uninstall_extension') {
      return []
    }
    if (cmd === 'list_connections') {
      return [
        {
          name: 'AzerothCore Local',
          host: '127.0.0.1',
          port: 3306,
          username: 'root',
          database: 'acore_world',
          color: '#20e28e',
          ssh: null,
          ssl: null
        },
        {
          name: 'TrinityCore Remote (SSH)',
          host: '127.0.0.1',
          port: 3306,
          username: 'trinity',
          database: 'world',
          color: '#38bdf8',
          ssh: {
            host: 'ssh.trinitycore.org',
            port: 22,
            username: 'ubuntu',
            private_key_path: '~/.ssh/id_rsa',
            has_password: false
          },
          ssl: null
        },
        {
          name: 'Production Server (SSL)',
          host: 'db.wowserver.com',
          port: 3306,
          username: 'admin',
          database: 'auth',
          color: '#f43f5e',
          ssh: null,
          ssl: {
            ca_cert: '/certs/ca.pem',
            client_cert: '/certs/client-cert.pem',
            client_key: '/certs/client-key.pem',
            accept_invalid_certs: false
          }
        }
      ]
    }
    if (cmd === 'execute_mutation' || cmd === 'execute_transaction') {
      return { affected_rows: 2, last_insert_id: 0 }
    }
    if (cmd === 'save_connection') {
      return undefined
    }
    if (cmd === 'delete_connection') {
      return undefined
    }
    if (cmd === 'test_connection' || cmd === 'test_saved_connection') {
      return undefined
    }
    if (cmd === 'connect' || cmd === 'connect_saved' || cmd === 'disconnect') {
      return undefined
    }
    if (cmd === 'is_connected') {
      return false
    }
    return undefined
  })

  tauriMocks.platform.mockReturnValue('linux')

  // --- //

  const unlisten = vi.fn()

  for (const value of Object.values(tauriMocks.currentWindow)) {
    if (vi.isMockFunction(value)) {
      value.mockReset()
      value.mockResolvedValue(undefined)
    }
  }

  tauriMocks.currentWindow.isAlwaysOnTop.mockResolvedValue(false)
  tauriMocks.currentWindow.isMaximized.mockResolvedValue(false)
  tauriMocks.currentWindow.isClosable.mockResolvedValue(true)
  tauriMocks.currentWindow.isFullscreen.mockResolvedValue(false)
  tauriMocks.currentWindow.isMaximizable.mockResolvedValue(true)
  tauriMocks.currentWindow.isMaximized.mockResolvedValue(false)
  tauriMocks.currentWindow.isMinimizable.mockResolvedValue(true)
  tauriMocks.currentWindow.isMinimized.mockResolvedValue(false)
  tauriMocks.currentWindow.isResizable.mockResolvedValue(true)
  tauriMocks.currentWindow.listen.mockResolvedValue(unlisten)
  tauriMocks.currentWindow.once.mockResolvedValue(unlisten)
  tauriMocks.currentWindow.listen.mockResolvedValue(
    tauriMocks.currentWindow.unlisten
  )
  tauriMocks.currentWindow.onCloseRequested.mockResolvedValue(unlisten)
  tauriMocks.currentWindow.onDragDropEvent.mockResolvedValue(unlisten)
  tauriMocks.currentWindow.onFocusChanged.mockResolvedValue(unlisten)
  tauriMocks.currentWindow.onResized.mockResolvedValue(unlisten)
  tauriMocks.currentWindow.onMoved.mockResolvedValue(unlisten)

  // ---- //

  tauriMocks.openUrl.mockReset()
  tauriMocks.openPath.mockReset()
  tauriMocks.revealItemInDir.mockReset()

  tauriMocks.listen.mockReset()
  tauriMocks.emit.mockReset()
  tauriMocks.listen.mockResolvedValue(vi.fn())
  tauriMocks.emit.mockResolvedValue(undefined)

  tauriMocks.openUrl.mockResolvedValue(undefined)
  tauriMocks.openPath.mockResolvedValue(undefined)
  tauriMocks.revealItemInDir.mockResolvedValue(undefined)

  tauriMocks.moveWindow.mockReset()
  tauriMocks.moveWindow.mockResolvedValue(undefined)

  tauriMocks.exit.mockReset()
  tauriMocks.relaunch.mockReset()

  tauriMocks.exit.mockResolvedValue(undefined)
  tauriMocks.relaunch.mockResolvedValue(undefined)

  tauriMocks.check.mockReset()
  tauriMocks.check.mockResolvedValue(null)

  tauriMocks.getVersion.mockReset()
  tauriMocks.getVersion.mockResolvedValue('0.0.1')
}
