import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { ResultsCard, RESULTS_CARD_CLASS } from '#/components/ResultsCard'

describe('ResultsCard', () => {
  it('renders children inside a non-stretching card', () => {
    render(<ResultsCard>content</ResultsCard>)
    const card = screen.getByText('content')
    expect(card?.className).toContain('rounded-xl')
    expect(card?.className).toContain('bg-card')
  })

  it('does not force full-height layout', () => {
    expect(RESULTS_CARD_CLASS).not.toContain('flex-1')
    expect(RESULTS_CARD_CLASS).not.toContain('h-full')
    expect(RESULTS_CARD_CLASS).not.toContain('min-h-0')
    expect(RESULTS_CARD_CLASS).not.toContain('min-h-full')
    expect(RESULTS_CARD_CLASS).not.toContain('min-h-screen')
    expect(RESULTS_CARD_CLASS).not.toContain('min-h-70')
  })
})
