import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'

import { i18n, loadLanguageCatalog } from '#/i18n'

import { FieldHelp } from '#/components/FieldHelp'

describe('FieldHelp', () => {
  beforeEach(async () => {
    await loadLanguageCatalog('en-US')
    await loadLanguageCatalog('pt-BR')
    await i18n.changeLanguage('en-US')
  })

  it('renders an accessible info icon button and opens tooltip on focus/hover', async () => {
    render(<FieldHelp id="creature_template.faction" />)

    const trigger = screen.getByRole('button', { name: 'Field info: faction' })
    expect(trigger).toBeInTheDocument()
    expect(trigger).toContainHTML('<svg')

    fireEvent.focus(trigger)

    let tooltip: HTMLElement | undefined
    await waitFor(() => {
      tooltip = screen.getByRole('tooltip')
      expect(tooltip).toHaveTextContent('faction')
    })
    expect(tooltip).toHaveTextContent('FactionTemplate.dbc')
  })

  it('falls back to base key for indexed fields like spell1, socketcolor_2, and data12', async () => {
    render(
      <>
        <FieldHelp id="creature_template.spell3" />
        <FieldHelp id="item_template.socketcolor_2" />
        <FieldHelp id="quest_template.requireditemid4" />
        <FieldHelp id="gameobject_template.data12" />
      </>
    )

    expect(screen.getByRole('button', { name: 'Field info: spell' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Field info: socketColor' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Field info: RequiredItemId' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Field info: Data' })).toBeInTheDocument()
  })

  it('prefers exact indexed entries when defined (e.g. resistance1 vs resistance2)', () => {
    render(
      <>
        <FieldHelp id="creature_template.resistance1" />
        <FieldHelp id="creature_template.resistance2" />
      </>
    )

    expect(screen.getByRole('button', { name: 'Field info: resistance1 (Holy)' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Field info: resistance2 (Fire)' })).toBeInTheDocument()
  })

  it('translates field help descriptions when language switches to pt-BR', async () => {
    await i18n.changeLanguage('pt-BR')

    render(<FieldHelp id="item_template.disenchantid" />)

    const trigger = screen.getByRole('button', { name: 'Informações do campo: DisenchantID' })
    fireEvent.focus(trigger)

    let tooltip: HTMLElement | undefined
    await waitFor(() => {
      tooltip = screen.getByRole('tooltip')
      expect(tooltip).toHaveTextContent('disenchant_loot_template.Entry')
    })
    expect(tooltip).toHaveTextContent('desencantar')
  })

  it('uses engine-specific fieldHelp overrides when engine prop is set (e.g. skyfire-548 vs azerothcore-335a)', async () => {
    await i18n.changeLanguage('pt-BR')

    const { rerender } = render(<FieldHelp id="item_template.scriptname" engine="skyfire-548" />)

    const sfTrigger = screen.getByRole('button', { name: 'Informações do campo: ScriptName (item_script_names)' })
    fireEvent.focus(sfTrigger)

    await waitFor(() => {
      expect(screen.getByRole('tooltip')).toHaveTextContent('item_script_names')
    })

    rerender(<FieldHelp id="item_template.scriptname" engine="azerothcore-335a" />)
    expect(screen.getByRole('button', { name: 'Informações do campo: ScriptName' })).toBeInTheDocument()
  })

  it('returns null for unknown field ids', () => {
    const { container } = render(<FieldHelp id="creature_template.nonexistent_xyz" />)
    expect(container).toBeEmptyDOMElement()
  })
})
