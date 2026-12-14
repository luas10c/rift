import { describe, expect, it } from 'vitest'

import { parseWowColorName } from '#/utils/wow-color'

describe('parseWowColorName', () => {
  it('returns the plain name unchanged when there is no escape', () => {
    expect(parseWowColorName('Shadowmourne')).toEqual({ text: 'Shadowmourne', color: null })
  })

  it('extracts the color after |cff and strips the escape and the reset', () => {
    expect(parseWowColorName('|cffFF8000Shadowmourne|r')).toEqual({
      text: 'Shadowmourne',
      color: '#FF8000'
    })
  })

  it('is case-insensitive for the escape prefix', () => {
    expect(parseWowColorName('|CffFF8000Item').color).toBe('#FF8000')
    expect(parseWowColorName('|cFFFF8000Item').color).toBe('#FF8000')
    expect(parseWowColorName('|cffff8000Item').color).toBe('#ff8000')
  })

  it('handles escapes anywhere in the string', () => {
    expect(parseWowColorName('Shad|cffFF8000mourne|r')).toEqual({
      text: 'Shadmourne',
      color: '#FF8000'
    })
  })

  it('uses the first color when multiple escapes are present', () => {
    expect(parseWowColorName('|cffFF8000Shad|cff0070DDmourne|r')).toEqual({
      text: 'Shadmourne',
      color: '#FF8000'
    })
  })

  it('strips stray reset escapes without a color', () => {
    expect(parseWowColorName('Item|rName')).toEqual({ text: 'ItemName', color: null })
  })

  it('returns empty text and null color for an empty string', () => {
    expect(parseWowColorName('')).toEqual({ text: '', color: null })
  })
})
