import { describe, expect, it } from 'vitest'

import {
  buildFoundPreview,
  classLabelFromValue,
  displayNameFrom,
  formatWowMoney
} from '#/utils/item-preview'

describe('formatWowMoney', () => {
  it('formats zero and sub-silver amounts as copper only', () => {
    expect(formatWowMoney('0')).toBe('0c')
    expect(formatWowMoney('99')).toBe('99c')
  })

  it('formats silver without gold', () => {
    expect(formatWowMoney('1234')).toBe('12s 34c')
  })

  it('formats gold, silver and copper', () => {
    expect(formatWowMoney('12345')).toBe('1g 23s 45c')
    expect(formatWowMoney('25000')).toBe('2g 50s 0c')
  })

  it('handles invalid input defensively', () => {
    expect(formatWowMoney('abc')).toBe('0c')
    expect(formatWowMoney('-50')).toBe('0c')
  })
})

describe('classLabelFromValue', () => {
  it('maps known class ids to English labels', () => {
    expect(classLabelFromValue('4')).toBe('Armor')
    expect(classLabelFromValue('2')).toBe('Weapon')
  })

  it('falls back to the raw value for unknown classes and dash for empty', () => {
    expect(classLabelFromValue('99')).toBe('99')
    expect(classLabelFromValue('')).toBe('—')
    expect(classLabelFromValue(undefined)).toBe('—')
  })
})

describe('buildFoundPreview', () => {
  it('maps form values into a preview, normalizing displayid/sellprice', () => {
    const preview = buildFoundPreview(4856, {
      name: 'Ironforge Hammer',
      quality: '2',
      class: '2',
      subclass: '4',
      itemlevel: '25',
      requiredlevel: '10',
      displayid: '918',
      sellprice: '150'
    })
    expect(preview.entry).toBe(4856)
    expect(preview.displayId).toBe(918)
    expect(preview.sellPrice).toBe('150')
    expect(preview.itemLevel).toBe('25')
  })

  it('normalizes junk numeric fields to zero instead of NaN', () => {
    const preview = buildFoundPreview(1, { displayid: 'x', sellprice: 'y' })
    expect(preview.displayId).toBe(0)
    expect(preview.sellPrice).toBe('0')
  })
})

describe('displayNameFrom', () => {
  it('parses WoW color escapes and strips them from the text', () => {
    const result = displayNameFrom({
      entry: 1,
      displayId: 0,
      name: '|cff0070DDFeito de Aço|r',
      quality: '3',
      classId: '2',
      subclass: '4',
      itemLevel: '25',
      requiredLevel: '1',
      sellPrice: '0'
    })
    expect(result.text).toBe('Feito de Aço')
    expect(result.color).toBe('#0070DD')
  })

  it('falls back to a generated name for empty names', () => {
    const result = displayNameFrom({
      entry: 42,
      displayId: 0,
      name: '',
      quality: '1',
      classId: '0',
      subclass: '0',
      itemLevel: '',
      requiredLevel: '',
      sellPrice: '0'
    })
    expect(result.text).toBe('Item 42')
    expect(result.color).toBeNull()
  })
})
