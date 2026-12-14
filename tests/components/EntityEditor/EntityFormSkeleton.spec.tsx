import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { EntityFormSkeleton, EntityRecordLoadError } from '#/components/EntityEditor/EntityFormSkeleton'

describe('EntityFormSkeleton', () => {
  it('renders sections layout with accessible busy status', () => {
    render(
      <EntityFormSkeleton
        label="Carregando item..."
        sections={[
          { id: 'basic', fields: 4 },
          { id: 'pricing', fields: 6 }
        ]}
      />
    )

    const status = screen.getByRole('status', { name: 'Carregando item...' })
    expect(status).toHaveAttribute('aria-busy', 'true')
    expect(screen.getByText('Carregando item...')).toBeInTheDocument()
  })

  it('renders two-column-cards layout for creature-style editors', () => {
    render(
      <EntityFormSkeleton
        variant="two-column-cards"
        label="Carregando criatura..."
      />
    )

    const status = screen.getByRole('status', { name: 'Carregando criatura...' })
    expect(status).toHaveAttribute('aria-busy', 'true')
    expect(within(status).getAllByTestId('entity-skeleton-section')).toHaveLength(6)
  })
})

describe('EntityRecordLoadError', () => {
  it('renders error alert and calls onRetry when clicked', () => {
    const onRetry = vi.fn()
    render(<EntityRecordLoadError message="Timeout" onRetry={onRetry} />)

    expect(screen.getByRole('alert')).toHaveTextContent('Timeout')
    fireEvent.click(screen.getByRole('button', { name: 'Tentar novamente' }))
    expect(onRetry).toHaveBeenCalledTimes(1)
  })
})
