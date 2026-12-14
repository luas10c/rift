import { invoke } from '@tauri-apps/api/core'
import { useEffect, useEffectEvent, useState, type CSSProperties } from 'react'

export type ThemeTokenMap = Partial<Record<string, string>>

export type ToastVariantColors = Partial<{
  background: string
  foreground: string
  border: string
}>

export type ThemeColors = {
  workbench?: Partial<{
    background: string
    foreground: string
  }> | null
  button?: Partial<{
    primaryBackground: string
    primaryForeground: string
    primaryHoverBackground: string
    primaryActiveBackground: string
    primaryBorderColor: string
    secondaryBackground: string
    secondaryForeground: string
    secondaryHoverBackground: string
    secondaryActiveBackground: string
    secondaryBorderColor: string
    outlineForeground: string
    outlineHoverBackground: string
    outlineActiveBackground: string
    outlineBorderColor: string
    outlineHoverBorderColor: string
    ghostForeground: string
    ghostHoverBackground: string
    ghostActiveBackground: string
  }> | null
  checkbox?: Partial<{
    background: string
    foreground: string
    checkedBackground: string
    checkedForeground: string
    border: string
    checkedBorder: string
  }> | null
  switch?: Partial<{
    background: string
    foreground: string
    borderColor: string
    thumbBackground: string
    activeBackground: string
    activeForeground: string
    activeBorderColor: string
    activeThumbBackground: string
    focusRingColor: string
  }> | null
  radio?: Partial<{
    background: string
    foreground: string
    borderColor: string
    activeBackground: string
    activeForeground: string
    activeBorderColor: string
  }> | null
  input?: Partial<{
    background: string
    foreground: string
    placeholder: string
    borderColor: string
    focusBorderColor: string
    borderRadius?: string
  }> | null
  selection?: Partial<{
    background: string
    foreground: string
    borderColor: string
  }> | null
  scrollbar?: Partial<{
    track: string
    thumb: string
    thumbHover: string
    thumbActive: string
  }> | null
  statusBar?: Partial<{
    background: string
    foreground: string
    borderColor: string
  }> | null
  code?: Partial<{
    background: string
    foreground: string
    comment: string
    string: string
    number: string
    keyword: string
    operator: string
    punctuation: string
    property: string
    constant: string
    function?: string
    modifier?: string
    tag?: string
  }> | null
  editor?: {
    background?: string
    foreground?: string
  } | null
  toaster?: {
    background?: string
    foreground?: string
    border?: string
    default?: ToastVariantColors | null
    success?: ToastVariantColors | null
    error?: ToastVariantColors | null
    info?: ToastVariantColors | null
    warning?: ToastVariantColors | null
  } | null
  tokenColors?: {
    name?: string
    scope: string | string[]
    settings: {
      foreground?: string
      background?: string
      fontStyle?: string
    }
  }[] | null
  tokens?: ThemeTokenMap | null
  /** Fully derived CSS token map resolved by the backend; when present, applying it is a plain setProperty loop. */
  resolvedTokens?: ThemeTokenMap | null
  previewPalette?: ThemePreviewPalette | null
}

let activeTokenColors: NonNullable<ThemeColors['tokenColors']> = []

function getGlobalTokenColors(): NonNullable<ThemeColors['tokenColors']> {
  if (typeof window !== 'undefined') {
    const win = window as unknown as { __RIFT_ACTIVE_TOKEN_COLORS__?: NonNullable<ThemeColors['tokenColors']> }
    if (win.__RIFT_ACTIVE_TOKEN_COLORS__) return win.__RIFT_ACTIVE_TOKEN_COLORS__
  }
  return activeTokenColors
}

export function getActiveTokenColors() {
  return getGlobalTokenColors()
}

const TOKEN_TYPE_SCOPES: Record<string, string[]> = {
  comment: ['comment', 'punctuation.definition.comment', 'string.comment'],
  string: ['string', 'punctuation.definition.string', 'string.quoted'],
  number: ['constant.numeric', 'number'],
  keyword: ['keyword', 'keyword.control', 'storage.type', 'storage'],
  operator: ['keyword.operator', 'operator'],
  punctuation: ['punctuation', 'punctuation.separator', 'punctuation.terminator'],
  property: ['variable.other.property', 'entity.name.tag', 'entity.other.attribute-name', 'meta.property-name', 'support.type'],
  constant: ['constant.language', 'constant'],
  function: ['entity.name.function', 'entity.name.method', 'support.function'],
  modifier: ['storage.modifier'],
  tag: ['entity.name.tag']
}

export function getTokenStyleForType(type: string): CSSProperties | undefined {
  if (type === 'plain') return undefined
  const scopes = TOKEN_TYPE_SCOPES[type] ?? [type]
  const effectiveTokens = getActiveTokenColors()
  let bestMatch: (typeof effectiveTokens)[number] | null = null
  let bestScore = -1

  for (const rule of effectiveTokens) {
    const ruleScopes = Array.isArray(rule.scope) ? rule.scope : [rule.scope]
    for (const rs of ruleScopes) {
      for (const ts of scopes) {
        if (ts === rs) {
          const score = 1000 + rs.length
          if (score > bestScore) {
            bestScore = score
            bestMatch = rule
          }
        } else if (ts.startsWith(`${rs}.`)) {
          const score = 100 + rs.length
          if (score > bestScore) {
            bestScore = score
            bestMatch = rule
          }
        }
      }
    }
  }

  if (!bestMatch) return undefined
  const style: CSSProperties = {}
  if (bestMatch.settings.foreground) style.color = bestMatch.settings.foreground
  if (bestMatch.settings.background) style.backgroundColor = bestMatch.settings.background
  if (bestMatch.settings.fontStyle) {
    const fs = bestMatch.settings.fontStyle
    if (fs.includes('italic')) style.fontStyle = 'italic'
    if (fs.includes('bold')) style.fontWeight = 'bold'
    if (fs.includes('underline')) style.textDecoration = 'underline'
  }
  return Object.keys(style).length ? style : undefined
}

let appliedTokenNames: string[] = []

export function applyThemeColors(themeColors: ThemeColors) {
  const resolvedTokens = themeColors?.resolvedTokens
  if (!resolvedTokens) {
    return
  }
  const root = document.documentElement

  activeTokenColors = themeColors.tokenColors ?? []
  if (typeof window !== 'undefined') {
    const win = window as unknown as { __RIFT_ACTIVE_TOKEN_COLORS__?: NonNullable<ThemeColors['tokenColors']> }
    win.__RIFT_ACTIVE_TOKEN_COLORS__ = activeTokenColors
  }

  // Keys the previous theme set but this one doesn't define fall back
  // to the stylesheet defaults instead of leaking the old values.
  for (const tokenName of appliedTokenNames) {
    if (!(tokenName in resolvedTokens)) {
      root.style.removeProperty(`--${tokenName}`)
    }
  }
  for (const [tokenName, value] of Object.entries(resolvedTokens)) {
    root.style.setProperty(`--${tokenName}`, value ?? '')
  }
  appliedTokenNames = Object.keys(resolvedTokens)

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(THEME_CHANGE_EVENT))
  }
}

let activeSelectedTheme = 'midnight'

export function getActiveThemeIdentifier(): string {
  return activeSelectedTheme
}

export function setActiveTheme(identifier: string) {
  activeSelectedTheme = identifier
}

export const THEME_CHANGE_EVENT = 'rift-theme-change'

/**
 * Applies a theme's colors immediately for live preview without persisting the
 * selection.
 */
export type ThemePreviewPalette = {
  background: string
  surface: string
  inputBackground: string
  border: string
  foreground: string
  muted: string
  accent: string
  accentForeground: string
  selectionBackground: string
  statusBarBackground: string
  statusBarBorder: string
}

const DEFAULT_PREVIEW_PALETTE: ThemePreviewPalette = {
  background: '#191a19',
  surface: '#212221',
  inputBackground: '#2a2b2a',
  border: '#353735',
  foreground: '#eceeec',
  muted: '#adb1ad',
  accent: '#c5f32c',
  accentForeground: '#141600',
  selectionBackground: 'rgba(197, 243, 44, 0.16)',
  statusBarBackground: '#191a19',
  statusBarBorder: '#353735'
}

const themeColorsCache = new Map<string, ThemeColors>()

/** Clears cached theme color payloads (e.g. after installing/updating a theme extension). */
export function invalidateThemeColorsCache(identifier?: string): void {
  if (identifier) {
    themeColorsCache.delete(identifier)
  } else {
    themeColorsCache.clear()
  }
}

/** Loads a theme's raw color payload without mutating the active document styles. */
export async function loadThemeColors(identifier: string): Promise<ThemeColors | null> {
  const cached = themeColorsCache.get(identifier)
  if (cached) return cached
  try {
    const colors = await invoke<ThemeColors>('load_theme_colors_for_identifier', { identifier })
    if (colors && (colors.workbench || colors.button || colors.tokens || colors.code)) {
      themeColorsCache.set(identifier, colors)
      return colors
    }
  } catch {
    // outside Tauri or disabled theme — fall back to neutral default palette
  }
  return null
}

/** Resolves a normalized palette for rendering an isolated theme preview card. */
export function resolveThemePreviewPalette(
  colors: ThemeColors | null | undefined
): ThemePreviewPalette {
  return colors?.previewPalette ?? DEFAULT_PREVIEW_PALETTE
}

export async function previewThemeColors(identifier: string) {
  const colors = await invoke<ThemeColors>('load_theme_colors_for_identifier', { identifier })
  if (colors && (colors.workbench || colors.button || colors.tokens)) {
    applyThemeColors(colors)
  }
}

export async function defineThemeColors(identifier: string) {
  activeSelectedTheme = identifier
  if (typeof window !== 'undefined') {
    const win = window as unknown as { __RIFT_ACTIVE_THEME__?: string }
    win.__RIFT_ACTIVE_THEME__ = identifier
  }

  try {
    await invoke('select_theme', { identifier })
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    if (message.includes('disabled') || message.includes('cannot apply theme')) {
      throw new Error(message, { cause: error })
    }
  }

  try {
    const colors = await invoke<ThemeColors>('load_theme_colors_for_identifier', { identifier })
    if (colors && (colors.workbench || colors.button || colors.tokens)) {
      applyThemeColors(colors)
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    if (message.includes('disabled') || message.includes('cannot apply theme')) {
      throw new Error(message, { cause: error })
    }
  }

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(THEME_CHANGE_EVENT, { detail: identifier }))
  }
}

export const applyTheme = defineThemeColors

export type InstalledTheme = {
  identifier: string
  label: string
  path: string
  selected: boolean
  isCustom?: boolean
  name?: string
  description?: string
  version?: string
}

export async function listThemes(): Promise<InstalledTheme[]> {
  try {
    const backendThemes = await invoke<InstalledTheme[]>('list_themes')
    if (Array.isArray(backendThemes)) {
      return backendThemes.map((t) => ({
        ...t,
        selected: activeSelectedTheme === t.identifier
      }))
    }
  } catch {
    // outside Tauri runtime
  }

  return []
}

export async function list_themes(): Promise<InstalledTheme[]> {
  return await listThemes()
}

export function useThemes() {
  const [themes, setThemes] = useState<InstalledTheme[]>([])
  const [loading, setLoading] = useState(true)

  const refresh = async () => {
    try {
      const result = await listThemes()
      setThemes(result)
      return result
    } finally {
      setLoading(false)
    }
  }

  const onInitialRefresh = useEffectEvent(refresh)

  useEffect(() => {
    void onInitialRefresh()
  }, [])

  const selectTheme = async (identifier: string) => {
    await defineThemeColors(identifier)
    await refresh()
  }

  return { themes, loading, refresh, selectTheme }
}
