import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { EntityFormSkeleton } from '#/components/EntityEditor/EntityFormSkeletonSimple'

describe('EntityFormSkeleton', () => {
  it('renders a skeleton placeholder', () => {
    render(<EntityFormSkeleton />)
    expect(screen.getByTestId('entity-form-skeleton')).toBeInTheDocument()
    expect(screen.getByTestId('entity-form-skeleton')).toHaveAttribute('aria-hidden', 'true')
  })

  it('announces loading via role=status when a label is provided', () => {
    render(<EntityFormSkeleton label="Carregando dados do item…" />)
    expect(screen.getByRole('status', { name: 'Carregando dados do item…' })).toBeInTheDocument()
    expect(screen.getByTestId('entity-form-skeleton')).not.toHaveAttribute('aria-hidden')
  })
})
