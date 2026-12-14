/**
 * Parses a WoW color escape (|cffRRGGBB, case-insensitive) and the reset
 * escape (|r) out of a display name.
 *
 * WoW databases (and many localized name tables) store item/creature names
 * with embedded color sequences, e.g. "|cffFF8000Shadowmourne|r".
 * The first color found is used as the display color; all escapes are
 * stripped from the returned text.
 */
export interface WowColorName {
  /** The name with all color/reset escapes removed. */
  text: string
  /** Hex color (including the leading #) extracted from the escape, or null when absent. */
  color: string | null
}

const COLOR_ESCAPE = /\|[cC][fF]{2}([0-9a-fA-F]{6})/
const COLOR_ESCAPE_GLOBAL = /\|[cC][fF]{2}[0-9a-fA-F]{6}/gi
const RESET_ESCAPE_GLOBAL = /\|r/gi

export function parseWowColorName(name: string): WowColorName {
  if (name === '') return { text: '', color: null }
  const match = COLOR_ESCAPE.exec(name)
  const color = match ? `#${match[1]}` : null
  const text = name.replace(COLOR_ESCAPE_GLOBAL, '').replace(RESET_ESCAPE_GLOBAL, '')
  return { text, color }
}
