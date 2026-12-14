import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'

import { MetaList, MetaItem, MetaDivider, metaOptionLabel } from '#/components/MetaList'

describe('MetaList', () => {
  it('renders a label and a value for each meta group', () => {
    render(
      <MetaList>
        <MetaItem label="Zone" value="Rift Forest" />
      </MetaList>
    )

    expect(screen.getByText('Zone')).toBeInTheDocument()
    expect(screen.getByText('Rift Forest')).toBeInTheDocument()
  })

  it('renders a vertical separator between meta groups', () => {
    render(
      <MetaList>
        <MetaItem label="Zone" value="Rift Forest" />
        <MetaDivider />
        <MetaItem label="Faction" value="Alliance" />
        <MetaDivider />
        <MetaItem label="Type" value="Normal" />
      </MetaList>
    )

    expect(screen.getByText('Rift Forest')).toBeInTheDocument()
    expect(screen.getByText('Alliance')).toBeInTheDocument()
    expect(screen.getAllByRole('separator')).toHaveLength(2)
  })

  it('accepts a ReactNode value (colored values)', () => {
    render(
      <MetaList>
        <MetaItem label="Type" value={<span style={{ color: '#1EFF00' }}>Normal</span>} />
      </MetaList>
    )

    expect(screen.getByText('Normal')).toHaveStyle({ color: '#1EFF00' })
  })

  it('metaOptionLabel extracts the label part from "value — Label" options', () => {
    const options = [
      { value: '0', label: '0 — None' },
      { value: '7', label: '7 — Hands' }
    ]

    expect(metaOptionLabel(options, '7')).toBe('Hands')
    expect(metaOptionLabel(options, '999')).toBe('Unknown')
  })
})
