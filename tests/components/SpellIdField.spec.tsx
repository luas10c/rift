import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { __getDbcCacheStats } from '#/state/dbc-records'
import { clearSpellPreviewCache } from '#/utils/spell-preview'

import { SpellIdField } from '#/components/SpellIdField'

const getSpellRecordMock = vi.fn()
const getSharedDbcDataMock = vi.fn()

vi.mock('#/bridge/resources', () => ({
  getSpellRecord: (...args: unknown[]) => getSpellRecordMock(...args),
  getSharedDbcData: (...args: unknown[]) => getSharedDbcDataMock(...args),
  spellIconAssetUrl: (path?: string | null) => path ?? null
}))

describe('SpellIdField', () => {
  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    clearSpellPreviewCache()
    getSpellRecordMock.mockReset()
    getSharedDbcDataMock.mockReset()
    getSharedDbcDataMock.mockResolvedValue({
      castTimes: { 16: 1500 },
      ranges: { 35: [0, 35] },
      durations: { 1: 4000 },
      radii: {},
      spellIcons: { 185: 'spell_fire_fireball02' }
    })
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('loads spell metadata & icon from DBC and shows SpellTooltip on hover', async () => {
    getSpellRecordMock.mockResolvedValueOnce({
      id: 133,
      name: { enUs: 'Fireball' },
      rank: { enUs: 'Rank 1' },
      description: { enUs: 'Hurls a fiery ball that causes $s1 Fire damage over $d.' },
      spellIconId: 185,
      castingTimeIndex: 16,
      durationIndex: 1,
      powerType: 0,
      manaCost: 30,
      rangeIndex: 35,
      schoolMask: 4,
      effectBasePoints: [15, 0, 0],
      effectDieSides: [1, 0, 0],
      effectRadiusIndex: [0, 0, 0],
      effectAmplitude: [0, 0, 0],
      effectChainTarget: [0, 0, 0],
      iconName: 'spell_fire_fireball02',
      iconPath: 'asset://icons/spell_fire_fireball02.jpg',
      source: 'dbc'
    })

    const onChange = vi.fn()
    const view = render(<SpellIdField value="133" onChange={onChange} ariaLabel="SpellID 1" />)

    await vi.advanceTimersByTimeAsync(200)
    await waitFor(() => {
      expect(screen.getByAltText('')).toHaveAttribute('src', 'asset://icons/spell_fire_fireball02.jpg')
    })

    fireEvent.pointerOver(screen.getByAltText(''), { clientX: 100, clientY: 100, pointerType: 'mouse' })
    await vi.advanceTimersByTimeAsync(200)

    let tooltip: HTMLElement | undefined
    await waitFor(() => {
      tooltip = screen.getByTestId('wow-spell-tooltip')
      expect(tooltip).toHaveTextContent('Fireball')
      expect(within(tooltip).queryByRole('img')).toBeNull()
    })
    expect(tooltip).toHaveTextContent(/Hurls a fiery ball that causes 16 Fire damage over 4 (?:s|sec)\./)
    expect(tooltip).toHaveTextContent(/1\.5 (?:sec cast|s para lançar)/)
    expect(tooltip).toHaveTextContent(/(?:35 yd range|Alcance de 35 m)/)
    expect(tooltip).toHaveTextContent('30 Mana')
    expect(tooltip).toHaveTextContent('Rank 1 · #133')

    fireEvent.change(screen.getByLabelText('SpellID 1'), { target: { value: '134' } })
    expect(onChange).toHaveBeenCalledWith('134')

    view.unmount()
    expect(__getDbcCacheStats().spells).toBe(0)
  })

  it('shows missing tooltip title when spell is absent from both DBC and DB', async () => {
    getSpellRecordMock.mockResolvedValue(null)

    render(<SpellIdField value="999999" onChange={vi.fn()} ariaLabel="SpellID 2" />)

    await vi.advanceTimersByTimeAsync(200)
    await waitFor(() => {
      expect(screen.getByTitle('Spell #999999 não encontrada no DBC/banco')).toBeInTheDocument()
    })
  })
})
