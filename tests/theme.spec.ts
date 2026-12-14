import { describe, expect, it } from 'vitest'

import { applyThemeColors, getActiveTokenColors } from '#/theme'

describe('applyThemeColors resolved tokens', () => {
  it('does nothing without a backend-resolved token map', () => {
    applyThemeColors({ workbench: { background: '#101418', foreground: '#e8ecf1' } })
    expect(document.documentElement.style.getPropertyValue('--color-background')).toBe('')
  })

  it('applies the backend-resolved token map verbatim', () => {
    applyThemeColors({
      resolvedTokens: {
        'color-background': '#101418',
        'color-accent': '#06b6d4',
        'switch-focus-ring-color': '#c8f52a',
        'toaster-error-background': '#3a0d0d',
        'toaster-error-foreground': '#fca5a5',
        'toaster-error-border': '#7f1d1d'
      }
    })

    const root = document.documentElement.style
    expect(root.getPropertyValue('--color-background')).toBe('#101418')
    expect(root.getPropertyValue('--color-accent')).toBe('#06b6d4')
    expect(root.getPropertyValue('--switch-focus-ring-color')).toBe('#c8f52a')
    expect(root.getPropertyValue('--toaster-error-background')).toBe('#3a0d0d')
    expect(root.getPropertyValue('--toaster-error-foreground')).toBe('#fca5a5')
    expect(root.getPropertyValue('--toaster-error-border')).toBe('#7f1d1d')
  })

  it('removes switch focus ring and absent toaster variants from the previous theme', () => {
    applyThemeColors({
      resolvedTokens: {
        'color-background': '#202020',
        'switch-focus-ring-color': '#c8f52a',
        'toaster-success-background': '#052e16'
      }
    })
    expect(document.documentElement.style.getPropertyValue('--switch-focus-ring-color')).toBe('#c8f52a')
    expect(document.documentElement.style.getPropertyValue('--toaster-success-background')).toBe('#052e16')

    applyThemeColors({ resolvedTokens: { 'color-background': '#303030' } })

    const root = document.documentElement.style
    expect(root.getPropertyValue('--color-background')).toBe('#303030')
    expect(root.getPropertyValue('--switch-focus-ring-color')).toBe('')
    expect(root.getPropertyValue('--toaster-success-background')).toBe('')
  })

  it('exposes token colors for syntax highlighting', () => {
    const tokenColors = [
      { scope: 'comment', settings: { foreground: '#8a8a96', fontStyle: 'italic' } }
    ]
    applyThemeColors({ resolvedTokens: { 'color-background': '#101418' }, tokenColors })
    expect(getActiveTokenColors()).toEqual(tokenColors)
  })
})
