import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import {
  registerEngineTranslations,
  resolveEngineDefinitions,
  unregisterEngineTranslations
} from '#/engines'
import { clearExtensionEngines, registerExtensionEngine } from '#/engines/registry'
import azerothcoreSpec from '../../src-tauri/src/extension/builtin/engine-azerothcore-335a/engine.json'
import { i18n, loadLanguageCatalog } from '#/i18n'

describe('engine-scoped i18n', () => {
  beforeEach(async () => {
    await loadLanguageCatalog('en-US')
    await loadLanguageCatalog('pt-BR')
    await i18n.changeLanguage('pt-BR')
  })

  afterEach(() => {
    clearExtensionEngines()
    unregisterEngineTranslations('custom-test-engine')
  })

  it('translates core select options using the active language while keeping numeric prefixes', () => {
    const defs = resolveEngineDefinitions('azerothcore-335a')
    const qualities = defs.enumOptions('itemQuality')
    expect(qualities.find((o) => o.value === '4')?.label).toBe('4 - Épico')
    expect(qualities.find((o) => o.value === '5')?.label).toBe('5 - Lendário')

    const schools = defs.enumOptions('damageSchool')
    expect(schools.find((o) => o.value === '2')?.label).toBe('2 - Fogo')

    expect(defs.enumOptions('itemClass').find((o) => o.value === '2')?.label).toBe('2 - Arma')
    expect(defs.hierarchicalOptions('itemSubclass', '2').find((o) => o.value === '7')?.label).toBe('7 - Espadas de Uma Mão')
    expect(defs.enumOptions('itemInventoryType').find((o) => o.value === '17')?.label).toBe('17 - Duas Mãos')
    expect(defs.enumOptions('itemMaterial').find((o) => o.value === '6')?.label).toBe('6 - Placas')
    expect(defs.enumOptions('itemSheath').find((o) => o.value === '1')?.label).toBe('1 - Arma de Duas Mãos')
    expect(defs.enumOptions('itemStatType').find((o) => o.value === '4')?.label).toBe('4 - Força')
    expect(defs.enumOptions('itemStatType').find((o) => o.value === '7')?.label).toBe('7 - Vigor')

    const itemFlags = defs.bitmaskFlags('itemFlags')
    expect(itemFlags.find((f) => f.value === 8)?.description).toBe('Exibe etiqueta verde \'Heroico\' no tooltip.')

    const extraFlags = defs.bitmaskFlags('creatureFlagsExtra')
    expect(extraFlags.find((f) => f.value === 256)?.description).toBe('Imune a provocar (Taunt).')
  })

  it('applies engine-specific translations from skyfire-548 without leaking to azerothcore-335a', () => {
    const sf = resolveEngineDefinitions('skyfire-548')
    const sfTypes = sf.enumOptions('creatureType')
    expect(sfTypes.find((o) => o.value === '14')?.label).toBe('14 - Mascote Selvagem')

    const sfClasses = sf.bitmaskFlags('allowableClass')
    expect(sfClasses.find((f) => f.value === 512)?.label).toBe('Monge')
    expect(sf.enumOptions('itemStatType').find((o) => o.value === '49')?.label).toBe('49 - Índice de Maestria')

    const ac = resolveEngineDefinitions('azerothcore-335a')
    const acTypes = ac.enumOptions('creatureType')
    expect(acTypes.find((o) => o.value === '14')).toBeUndefined()
  })

  it('registers and unregisters translations from an extension engine spec', () => {
    const customSpec = {
      ...azerothcoreSpec,
      id: 'custom-test-engine',
      default: false,
      definitions: {
        enums: {
          creatureRank: [
            { value: 0, label: 'Normal' },
            { value: 5, label: 'Mythic' }
          ]
        }
      },
      translations: {
        'pt-BR': {
          enums: {
            creatureRank: {
              5: 'Mítico'
            }
          }
        }
      }
    }

    const res = registerExtensionEngine('ext.custom-test', customSpec)
    expect(res.ok).toBe(true)

    const defs = resolveEngineDefinitions('custom-test-engine')
    expect(defs.enumOptions('creatureRank')).toEqual([
      { value: '0', label: '0 - Normal' },
      { value: '5', label: '5 - Mítico' }
    ])

    // Does not affect AzerothCore
    const acDefs = resolveEngineDefinitions('azerothcore-335a')
    expect(acDefs.enumOptions('creatureRank').find((o) => o.value === '5')).toBeUndefined()

    // Also supports dynamically registered locale bundles (e.g. from locales/*.json)
    registerEngineTranslations('custom-test-engine', {
      'pt-BR': {
        enums: {
          creatureRank: {
            5: 'Mítico+'
          }
        }
      }
    })
    expect(resolveEngineDefinitions('custom-test-engine').enumOptions('creatureRank')[1]?.label).toBe('5 - Mítico+')
  })
})
