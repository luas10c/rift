import { render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'

import { i18n } from '#/i18n'

import copperCoinIcon from '#/assets/money/copper.gif'
import goldCoinIcon from '#/assets/money/gold.gif'
import silverCoinIcon from '#/assets/money/silver.gif'
import blueSocketIcon from '#/assets/sockets/blue.gif'
import metaSocketIcon from '#/assets/sockets/meta.gif'
import prismaticSocketIcon from '#/assets/sockets/prismatic.gif'
import redSocketIcon from '#/assets/sockets/red.gif'
import yellowSocketIcon from '#/assets/sockets/yellow.gif'
import { formatItemTooltipData } from '#/utils/item-tooltip-data'

import { ItemTooltipContent } from '#/components/ItemTooltip/ItemTooltipContent'

describe('ItemTooltipContent', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('en-US')
  })

  it('renders socket, meta, and money icons from src/assets', () => {
    const data = formatItemTooltipData({
      entry: '19019',
      name: 'Thunderfury',
      quality: '5',
      itemlevel: '80',
      socketcolor_1: '1',
      socketcolor_2: '2',
      socketcolor_3: '14',
      sellprice: '12345'
    })

    render(<ItemTooltipContent data={data} />)

    const decorativeImages = screen.getAllByRole('presentation', { hidden: true })
    const decorativeSrcs = decorativeImages.map((img) => img.getAttribute('src'))
    expect(decorativeSrcs).toContain(metaSocketIcon)
    expect(decorativeSrcs).toContain(redSocketIcon)
    expect(decorativeSrcs).toContain(prismaticSocketIcon)

    expect(screen.getByAltText('Gold')).toHaveAttribute('src', goldCoinIcon)
    expect(screen.getByAltText('Silver')).toHaveAttribute('src', silverCoinIcon)
    expect(screen.getByAltText('Copper')).toHaveAttribute('src', copperCoinIcon)
  })

  it('renders yellow and blue socket icons too', () => {
    const data = formatItemTooltipData({
      entry: '19020',
      name: 'Socket Test',
      quality: '4',
      socketcolor_1: '4',
      socketcolor_2: '8'
    })

    render(<ItemTooltipContent data={data} />)

    const decorativeImages = screen.getAllByRole('presentation', { hidden: true })
    const decorativeSrcs = decorativeImages.map((img) => img.getAttribute('src'))
    expect(decorativeSrcs).toContain(yellowSocketIcon)
    expect(decorativeSrcs).toContain(blueSocketIcon)
  })

  it('renders resolved socket bonus and Equip/Use/Cast spells instead of raw IDs', () => {
    const data = formatItemTooltipData({
      entry: '49623',
      name: 'Shadowmourne',
      quality: '5',
      socketcolor_1: '2',
      socketbonus: '3312',
      spellid_1: '71903',
      spelltrigger_1: '1',
      spellid_2: '43716',
      spelltrigger_2: '0',
      spellcooldown_2: '120000',
      spellid_3: '33829',
      spelltrigger_3: '5'
    })
    // Text resolved from DB/DBC (see item-tooltip-data.spec.ts); the formatter alone no longer hardcodes it.
    data.socketBonusText = '+8 Strength'
    data.spells[0].spellName = 'Item - Shadowmourne Legendary'
    data.spells[0].resolvedDescription
      = 'Your melee attacks have a chance to drain a Soul Fragment granting you 30 Strength.'
    data.spells[1].resolvedDescription = 'Teleports the caster to the Argent Tournament.'
    data.spells[2].resolvedDescription = 'Increases spell power by 84.'

    render(<ItemTooltipContent data={data} />)

    expect(screen.getByText('Socket Bonus: +8 Strength')).toBeInTheDocument()
    expect(screen.queryByText(/bonus #3312/i)).not.toBeInTheDocument()

    expect(screen.getByText(/Equip: Your melee attacks have a chance to drain a Soul Fragment/)).toBeInTheDocument()
    expect(screen.queryByText(/Spell #71903/)).not.toBeInTheDocument()

    expect(screen.getByText('Use: Teleports the caster to the Argent Tournament. (120 sec cooldown)')).toBeInTheDocument()
    expect(screen.getByText('Cast: Increases spell power by 84.')).toBeInTheDocument()
  })

  it('avoids duplicate trigger prefixes and falls back to spellName when description is absent', () => {
    const data = formatItemTooltipData({
      entry: '99999',
      name: 'Resolved Fallback Item'
    })
    data.socketBonusId = 9001
    data.socketBonusText = '+16 Intellect'
    data.spells = [
      {
        spellId: 1001,
        trigger: 'Use: ',
        triggerType: 0,
        charges: 3,
        cooldown: 0,
        text: 'Use: Spell #1001 (3 Charges)',
        spellName: 'Arcane Surge',
        resolvedDescription: 'Use: Restores 500 mana.'
      },
      {
        spellId: 1002,
        trigger: 'Cast: ',
        triggerType: 5,
        charges: 0,
        cooldown: 0,
        text: 'Cast: Spell #1002',
        spellName: 'Instant Bolt',
        resolvedDescription: null
      }
    ]

    render(<ItemTooltipContent data={data} />)

    expect(screen.getByText('Socket Bonus: +16 Intellect')).toBeInTheDocument()
    expect(screen.getByText('Use: Restores 500 mana. (3 Charges)')).toBeInTheDocument()
    expect(screen.getByText('Cast: Instant Bolt')).toBeInTheDocument()
  })

  it('renders fallback Spell #ID trigger lines when spell text is unresolved', () => {
    const data = formatItemTooltipData({
      entry: '105395',
      name: 'Xal\'atoh, Desecrated Image of Gorehowl',
      spellid_1: '147057',
      spelltrigger_1: '1',
      spellid_2: '147084',
      spelltrigger_2: '1'
    })

    render(<ItemTooltipContent data={data} />)

    expect(screen.getByText('Equip: Spell #147057')).toBeInTheDocument()
    expect(screen.getByText('Equip: Spell #147084')).toBeInTheDocument()
  })

  it('translates stats and all tooltip sections into pt-BR when language is pt-BR', async () => {
    await i18n.changeLanguage('pt-BR')

    const data = formatItemTooltipData({
      entry: '49623',
      name: 'Shadowmourne',
      quality: '5',
      class: '2',
      subclass: '1',
      inventorytype: '17',
      itemlevel: '284',
      bonding: '1',
      flags: '8',
      dmg_min1: '954',
      dmg_max1: '1592',
      delay: '3700',
      armor: '200',
      block: '50',
      frost_res: '20',
      stat_type1: '4',
      stat_value1: '223',
      stat_type2: '32',
      stat_value2: '114',
      socketcolor_1: '2',
      socketbonus: '3312',
      maxdurability: '145',
      allowableclass: '1',
      requiredskill: '164',
      requiredskillrank: '450',
      requiredlevel: '80',
      itemset: '899',
      sellprice: '12345',
      spellid_1: '71903',
      spelltrigger_1: '1'
    })
    // Source (DBC) text is preserved verbatim; only the UI chrome is localized.
    data.socketBonusText = '+8 Strength'
    data.spells[0].resolvedDescription
      = 'Your melee attacks have a chance to drain a Soul Fragment granting you 30 Strength.'

    render(<ItemTooltipContent data={data} />)

    expect(screen.getByText('Heroico')).toBeInTheDocument()
    expect(screen.getByText('Nível do Item 284')).toBeInTheDocument()
    expect(screen.getByText('Vincula quando apanhado')).toBeInTheDocument()
    expect(screen.getByText('Duas Mãos')).toBeInTheDocument()
    expect(screen.getByText('Machado (Duas Mãos)')).toBeInTheDocument()
    expect(screen.getByText('954 - 1592 de dano')).toBeInTheDocument()
    expect(screen.getByText('Velocidade 3.70')).toBeInTheDocument()
    expect(screen.getByText('(344.1 de dano por segundo)')).toBeInTheDocument()
    expect(screen.getByText('200 de Armadura')).toBeInTheDocument()
    expect(screen.getByText('50 de Bloqueio')).toBeInTheDocument()
    expect(screen.getByText('+223 de Força')).toBeInTheDocument()
    expect(screen.getByText('+20 de Resistência a Gelo')).toBeInTheDocument()
    expect(screen.getByText('Equipar: Aumenta o seu índice de acerto crítico em 114.')).toBeInTheDocument()
    expect(screen.getByText('Encaixe Vermelho')).toBeInTheDocument()
    expect(screen.getByText('Bônus de Encaixe: +8 Strength')).toBeInTheDocument()
    expect(screen.getByText('Durabilidade 145 / 145')).toBeInTheDocument()
    expect(screen.getByText('Classes: Guerreiro')).toBeInTheDocument()
    expect(screen.getByText('Requer Ferraria (450)')).toBeInTheDocument()
    expect(screen.getByText('Requer Nível 80')).toBeInTheDocument()
    expect(screen.getByText(/Equipar: Your melee attacks have a chance to drain a Soul Fragment/)).toBeInTheDocument()
    expect(screen.getByText('Conjunto: Conjunto de Itens #899')).toBeInTheDocument()
    expect(screen.getByText('Preço de Venda:')).toBeInTheDocument()
    expect(screen.getByAltText('Ouro')).toBeInTheDocument()
    expect(screen.getByAltText('Prata')).toBeInTheDocument()
    expect(screen.getByAltText('Cobre')).toBeInTheDocument()
  })

  it('renders resolved itemSetName and translated mount triggers', async () => {
    await i18n.changeLanguage('pt-BR')
    const data = formatItemTooltipData({
      entry: '50435',
      name: 'Wrathful Gladiator\'s Frost Wyrm',
      quality: '4',
      itemset: '899',
      spellid_1: '55884',
      spelltrigger_1: '0',
      spellid_2: '71810',
      spelltrigger_2: '6'
    })
    data.itemSetName = 'Sanctified Ymirjar Lord\'s Battlegear'
    data.itemSetPieces = [
      { entry: 50817, name: 'Sanctified Ymirjar Lord\'s Battlegear Helm' },
      { entry: 50818, name: 'Sanctified Ymirjar Lord\'s Battlegear Chestpiece' }
    ]
    data.spells[0].resolvedDescription = 'Teaches you how to summon this mount.'
    data.spells[1].resolvedDescription = 'Evoca e dispensa um(a) Crimson Deathcharger montável.'

    render(<ItemTooltipContent data={data} />)

    expect(screen.getByText('Conjunto: Sanctified Ymirjar Lord\'s Battlegear (0/2)')).toBeInTheDocument()
    expect(screen.getByText('Sanctified Ymirjar Lord\'s Battlegear Helm')).toBeInTheDocument()
    expect(screen.getByText('Sanctified Ymirjar Lord\'s Battlegear Chestpiece')).toBeInTheDocument()
    expect(screen.getByText('Usar: Teaches you how to summon this mount.')).toBeInTheDocument()
    expect(screen.getByText('Aprender: Evoca e dispensa um(a) Crimson Deathcharger montável.')).toBeInTheDocument()
  })

  it('renders Heroic Warforged from 5.4.8 flags above Item Level even without DBC nameDescription', () => {
    const data = formatItemTooltipData(
      {
        entry: '105644',
        name: 'Xal\'atoh, Desecrated Image of Gorehowl',
        quality: '4',
        itemlevel: '572',
        flags: '8',
        flagsextra: '1073750016'
      },
      'skyfire-548'
    )

    render(<ItemTooltipContent data={data} />)

    const label = screen.getByText('Heroic Warforged')
    const itemLevel = screen.getByText('Item Level 572')
    expect(label).toBeInTheDocument()
    expect(label).toHaveStyle({ color: '#00FF00' })
    expect(label.compareDocumentPosition(itemLevel) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(screen.queryByText('Heroic')).not.toBeInTheDocument()
  })

  it('renders 5.4.8 ItemNameDescription (e.g. Raid Finder) over flag fallback', () => {
    const data = formatItemTooltipData(
      {
        entry: '105644',
        name: 'Xal\'atoh, Desecrated Image of Gorehowl',
        quality: '4',
        itemlevel: '572',
        flags: '8',
        flagsextra: '1073750016'
      },
      'skyfire-548'
    )
    data.nameDescription = 'Heroic Thunderforged'
    data.nameDescriptionColor = '#00FF00'

    render(<ItemTooltipContent data={data} />)

    const label = screen.getByText('Heroic Thunderforged')
    const itemLevel = screen.getByText('Item Level 572')
    expect(label).toBeInTheDocument()
    expect(label).toHaveStyle({ color: '#00FF00' })
    expect(label.compareDocumentPosition(itemLevel) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(screen.queryByText('Heroic Warforged')).not.toBeInTheDocument()
  })
})
