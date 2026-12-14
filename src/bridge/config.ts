import { invoke } from '@tauri-apps/api/core'
import { useEffect, useState } from 'react'

import { setLanguageFromConfig } from '#/i18n'

export type EditorConfig = {
  cursorSmoothCaretAnimation?: string
  cursorBlinking?: string
  fontFamily?: string
  lineHeight?: number
  renderLineHighlight?: string
  smoothScrolling?: boolean
  tabSize?: number
}

export const UPDATE_MODE_OPTIONS = ['default', 'start', 'manual', 'none'] as const
export type UpdateModeOption = (typeof UPDATE_MODE_OPTIONS)[number]

export type UpdateConfig = {
  mode?: UpdateModeOption
  showReleaseNotes?: boolean
  autoDownload?: boolean
  lastCheckedAt?: string | null
  postponedVersion?: string | null
  postponedAt?: string | null
}

export const DISCORD_ACTIVITY_DETAIL_OPTIONS = ['basic', 'detailed', 'minimal'] as const
export type DiscordActivityDetail = (typeof DISCORD_ACTIVITY_DETAIL_OPTIONS)[number]

export type DiscordConfig = {
  enabled?: boolean
  reconnectEnabled?: boolean
  retryDelaysMs?: number[]
  pingIntervalSeconds?: number
  activityDetail?: DiscordActivityDetail
}

export const SCROLLBAR_DISPLAY_OPTIONS = ['auto', 'scroll', 'always'] as const
export type ScrollbarDisplayOption = (typeof SCROLLBAR_DISPLAY_OPTIONS)[number]

export type AppearanceConfig = {
  /** UI font scale as a fraction: 0.9 | 1 | 1.1 | 1.25. Applied as `zoom` on <html>. */
  uiFontScale?: number
  /** Monospace font scale as a fraction: 0.9 | 1 | 1.1 | 1.25. Applied on code surfaces. */
  monoFontScale?: number
  /** Scrollbar visibility mode: 'auto' | 'scroll' | 'always'. */
  scrollbarDisplay?: ScrollbarDisplayOption
  /** Global icon source id: 'wowhead' | 'warcraft_wiki'. */
  iconSource?: string
  /** Show DB column names (mono) next to friendly field labels in editors. */
  showColumnNames?: boolean
}

export type ConnectionsConfig = {
  autoConnect?: boolean
  autoConnectName?: string
  lastConnectionId?: string
  launcherSortKey?: 'name' | 'host' | 'engine' | string
  launcherFilterTab?: 'all' | 'ssh' | 'ssl' | 'direct' | string
}

export type HistoryConfig = {
  enabled?: boolean
  maxRecords?: number
  maxAgeDays?: number
  maskSensitive?: boolean
  maxSqlBytes?: number
  recordReadQueries?: boolean
}

export type ExtensionsConfig = {
  view?: string
  sort?: string
  sortDir?: string
  autoUpdateAllDisabled?: boolean
}

export type ExplorerRecentEntry = {
  connectionName?: string
  entityType?: string
  entityId?: string
  title?: string
  displayId?: number | null
  quality?: string | null
  openedAt?: number
}

export type ExplorerConfig = {
  recents?: ExplorerRecentEntry[]
}

export type AiProviderKind =
  | 'codex-cli'
  | 'claude-cli'
  | 'gemini-cli'
  | 'antigravity-cli'
  | 'custom-cli'
  | 'openai-api'
  | 'anthropic-api'
  | 'gemini-api'
  | 'openai-compatible-api'

export type AiProviderProfile = {
  id: string
  name: string
  kind: AiProviderKind
  model?: string
  binaryPath?: string
  extraArgs?: string[]
  baseUrl?: string
  hasApiKey?: boolean
}

export type AiConfig = {
  enabled?: boolean
  activeProviderId?: string | null
  providers?: AiProviderProfile[]
  timeoutSeconds?: number
}

export type AppConfig = {
  language?: string
  theme?: string
  editor?: EditorConfig
  update?: UpdateConfig
  discord?: DiscordConfig
  connections?: ConnectionsConfig
  appearance?: AppearanceConfig
  history?: HistoryConfig
  extensions?: ExtensionsConfig
  explorer?: ExplorerConfig
  ai?: AiConfig
}

export const FONT_SCALE_OPTIONS = [0.9, 1, 1.1, 1.25] as const
export type FontScaleOption = (typeof FONT_SCALE_OPTIONS)[number]
export const DEFAULT_APPEARANCE_CONFIG: Required<AppearanceConfig> = {
  uiFontScale: 1,
  monoFontScale: 1,
  scrollbarDisplay: 'auto',
  iconSource: 'wowhead',
  showColumnNames: false
}

function normalizeFontScale(value: unknown): number {
  const numeric = typeof value === 'number' ? value : Number(value)
  return (FONT_SCALE_OPTIONS as readonly number[]).includes(numeric) ? numeric : 1
}

function normalizeScrollbarDisplay(value: unknown): ScrollbarDisplayOption {
  return value === 'scroll' || value === 'always' ? value : 'auto'
}

export function getAppearanceConfig(): Required<AppearanceConfig> {
  return {
    uiFontScale: normalizeFontScale(activeAppConfig?.appearance?.uiFontScale),
    monoFontScale: normalizeFontScale(activeAppConfig?.appearance?.monoFontScale),
    scrollbarDisplay: normalizeScrollbarDisplay(activeAppConfig?.appearance?.scrollbarDisplay),
    iconSource: activeAppConfig?.appearance?.iconSource ?? 'wowhead',
    showColumnNames: Boolean(activeAppConfig?.appearance?.showColumnNames)
  }
}

export function applyAppearanceConfig(appearance?: AppearanceConfig) {
  if (typeof document === 'undefined') return
  const root = document.documentElement
  const uiFontScale = normalizeFontScale(appearance?.uiFontScale)
  const monoFontScale = normalizeFontScale(appearance?.monoFontScale)
  const scrollbarDisplay = normalizeScrollbarDisplay(appearance?.scrollbarDisplay)
  root.style.setProperty('--ui-font-scale', String(uiFontScale))
  root.style.setProperty('--mono-font-scale', String(monoFontScale))
  root.dataset.scrollbarDisplay = scrollbarDisplay
}

export const DEFAULT_UPDATE_CONFIG: Required<
  Pick<UpdateConfig, 'mode' | 'showReleaseNotes' | 'autoDownload'>
> = {
  mode: 'default',
  showReleaseNotes: true,
  autoDownload: true
}

function normalizeUpdateMode(value: unknown): UpdateModeOption {
  return value === 'start' || value === 'manual' || value === 'none' ? value : 'default'
}

export const DEFAULT_EDITOR_CONFIG: Required<EditorConfig> = {
  cursorSmoothCaretAnimation: 'on',
  cursorBlinking: 'smooth',
  fontFamily:
    'ui-monospace, "SFMono-Regular", Consolas, "Liberation Mono", monospace',
  lineHeight: 1.65,
  renderLineHighlight: 'gutter',
  smoothScrolling: true,
  tabSize: 2
}

let activeAppConfig: AppConfig = {
  theme: 'midnight',
  editor: { ...DEFAULT_EDITOR_CONFIG },
  update: { ...DEFAULT_UPDATE_CONFIG }
}

const listeners = new Set<() => void>()

export function applyEditorConfig(editor?: EditorConfig) {
  if (typeof document === 'undefined') return
  const root = document.documentElement
  const tabSize = editor?.tabSize ?? DEFAULT_EDITOR_CONFIG.tabSize
  const lineHeight = editor?.lineHeight ?? DEFAULT_EDITOR_CONFIG.lineHeight

  root.style.setProperty('--editor-tab-size', String(tabSize))
  root.style.setProperty('--editor-line-height', String(lineHeight))
  if (editor?.fontFamily) {
    root.style.setProperty('--editor-font-family', editor.fontFamily)
  }
}

export function setAppConfig(config: Partial<AppConfig> = {}) {
  const nextEditor = {
    ...DEFAULT_EDITOR_CONFIG,
    ...activeAppConfig?.editor,
    ...(config?.editor ?? {})
  }
  const nextAppearance = {
    ...DEFAULT_APPEARANCE_CONFIG,
    ...activeAppConfig?.appearance,
    ...(config?.appearance ?? {})
  }
  nextAppearance.uiFontScale = normalizeFontScale(nextAppearance.uiFontScale)
  nextAppearance.monoFontScale = normalizeFontScale(nextAppearance.monoFontScale)
  nextAppearance.scrollbarDisplay = normalizeScrollbarDisplay(nextAppearance.scrollbarDisplay)
  const nextUpdate: UpdateConfig = {
    ...DEFAULT_UPDATE_CONFIG,
    ...activeAppConfig?.update,
    ...(config?.update ?? {}),
    mode: normalizeUpdateMode(config?.update?.mode ?? activeAppConfig?.update?.mode),
    showReleaseNotes:
      config?.update?.showReleaseNotes
      ?? activeAppConfig?.update?.showReleaseNotes
      ?? DEFAULT_UPDATE_CONFIG.showReleaseNotes,
    autoDownload:
      config?.update?.autoDownload
      ?? activeAppConfig?.update?.autoDownload
      ?? DEFAULT_UPDATE_CONFIG.autoDownload
  }
  activeAppConfig = {
    ...activeAppConfig,
    ...config,
    editor: nextEditor,
    appearance: nextAppearance,
    update: nextUpdate
  }
  applyEditorConfig(activeAppConfig.editor)
  applyAppearanceConfig(activeAppConfig.appearance)
  if (activeAppConfig.language) {
    setLanguageFromConfig(activeAppConfig.language)
  }
  listeners.forEach((listener) => listener())
}

export function getAppConfig(): AppConfig {
  return activeAppConfig
}

export function getEditorConfig(): Required<EditorConfig> {
  return {
    ...DEFAULT_EDITOR_CONFIG,
    ...activeAppConfig.editor
  }
}

export async function loadAppConfig(): Promise<AppConfig> {
  try {
    const config = await invoke<AppConfig>('load_config')
    if (config) {
      setAppConfig(config)
      return config
    }
  } catch (err) {
    console.warn(
      'Running outside Tauri environment, skipping desktop config load:',
      err
    )
  }
  applyEditorConfig(activeAppConfig.editor)
  return activeAppConfig
}

export async function patchAppConfig(
  patches: Array<{ key: string, value: unknown }>
): Promise<AppConfig> {
  try {
    const config = await invoke<AppConfig>('patch_config', { patches })
    if (config) {
      setAppConfig(config)
      return config
    }
  } catch (err) {
    console.warn(
      'Running outside Tauri environment, applying config patch locally:',
      err
    )
  }

  const nextEditor = { ...activeAppConfig.editor }
  const nextConnections = { ...activeAppConfig.connections }
  const nextAppearance = { ...activeAppConfig.appearance }
  const nextUpdate = { ...activeAppConfig.update }
  const nextExtensions = { ...activeAppConfig.extensions }
  const nextExplorer = { ...activeAppConfig.explorer }
  const nextAi = { ...activeAppConfig.ai }
  let nextTheme = activeAppConfig.theme
  let nextLanguage = activeAppConfig.language
  for (const patch of patches) {
    if (patch.key === 'theme') {
      nextTheme = String(patch.value)
    } else if (patch.key === 'language') {
      nextLanguage = String(patch.value)
    } else if (patch.key === 'editor.tabSize') {
      nextEditor.tabSize = Number(patch.value)
    } else if (patch.key === 'editor.lineHeight') {
      nextEditor.lineHeight = Number(patch.value)
    } else if (patch.key === 'connections.autoConnect') {
      nextConnections.autoConnect = Boolean(patch.value)
    } else if (patch.key === 'connections.autoConnectName') {
      nextConnections.autoConnectName = String(patch.value)
    } else if (patch.key === 'connections.lastConnectionId') {
      nextConnections.lastConnectionId = String(patch.value)
    } else if (patch.key === 'connections.launcherSortKey') {
      nextConnections.launcherSortKey = String(patch.value)
    } else if (patch.key === 'connections.launcherFilterTab') {
      nextConnections.launcherFilterTab = String(patch.value)
    } else if (patch.key === 'appearance.uiFontScale') {
      nextAppearance.uiFontScale = normalizeFontScale(patch.value)
    } else if (patch.key === 'appearance.monoFontScale') {
      nextAppearance.monoFontScale = normalizeFontScale(patch.value)
    } else if (patch.key === 'appearance.scrollbarDisplay') {
      nextAppearance.scrollbarDisplay = normalizeScrollbarDisplay(patch.value)
    } else if (patch.key === 'appearance.iconSource') {
      nextAppearance.iconSource = String(patch.value)
    } else if (patch.key === 'appearance.showColumnNames') {
      nextAppearance.showColumnNames = Boolean(patch.value)
    } else if (patch.key === 'update.mode') {
      nextUpdate.mode = normalizeUpdateMode(patch.value)
    } else if (patch.key === 'update.showReleaseNotes') {
      nextUpdate.showReleaseNotes = Boolean(patch.value)
    } else if (patch.key === 'update.autoDownload') {
      nextUpdate.autoDownload = Boolean(patch.value)
    } else if (patch.key === 'update.lastCheckedAt') {
      const value = String(patch.value).trim()
      nextUpdate.lastCheckedAt = value || null
    } else if (patch.key === 'update.postponedVersion') {
      const value = String(patch.value).trim()
      nextUpdate.postponedVersion = value || null
    } else if (patch.key === 'update.postponedAt') {
      const value = String(patch.value).trim()
      nextUpdate.postponedAt = value || null
    } else if (patch.key === 'extensions.view') {
      nextExtensions.view = String(patch.value)
    } else if (patch.key === 'extensions.sort') {
      nextExtensions.sort = String(patch.value)
    } else if (patch.key === 'extensions.sortDir') {
      nextExtensions.sortDir = String(patch.value)
    } else if (patch.key === 'extensions.autoUpdateAllDisabled') {
      nextExtensions.autoUpdateAllDisabled = Boolean(patch.value)
    } else if (patch.key === 'explorer.recents') {
      nextExplorer.recents = patch.value as ExplorerRecentEntry[]
    } else if (patch.key === 'ai.enabled') {
      nextAi.enabled = Boolean(patch.value)
    } else if (patch.key === 'ai.activeProviderId') {
      const value = String(patch.value).trim()
      nextAi.activeProviderId = value || null
    } else if (patch.key === 'ai.providers') {
      nextAi.providers = patch.value as AiProviderProfile[]
    } else if (patch.key === 'ai.timeoutSeconds') {
      nextAi.timeoutSeconds = Number(patch.value)
    }
  }
  const nextConfig = {
    ...activeAppConfig,
    theme: nextTheme,
    language: nextLanguage,
    editor: nextEditor,
    update: nextUpdate,
    connections: nextConnections,
    appearance: nextAppearance,
    extensions: nextExtensions,
    explorer: nextExplorer,
    ai: nextAi
  }
  setAppConfig(nextConfig)
  return nextConfig
}

export function useAppConfig(): AppConfig {
  const [config, setConfig] = useState<AppConfig>(activeAppConfig)

  useEffect(() => {
    const handler = () => setConfig(activeAppConfig)
    listeners.add(handler)
    return () => {
      listeners.delete(handler)
    }
  }, [])

  return config
}

export function useEditorConfig(): Required<EditorConfig> {
  const [editor, setEditor] = useState<Required<EditorConfig>>(getEditorConfig)

  useEffect(() => {
    const handler = () => setEditor(getEditorConfig())
    listeners.add(handler)
    return () => {
      listeners.delete(handler)
    }
  }, [])

  return editor
}
