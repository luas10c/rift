import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { TableProgressShimmer, TableSkeletonRows } from '#/components/TableSkeleton'

function renderInTable(ui: React.ReactNode) {
  return render(
    <table>
      <tbody>{ui}</tbody>
    </table>
  )
}

describe('TableSkeletonRows', () => {
  it('renders rowCount skeleton rows', () => {
    renderInTable(<TableSkeletonRows rowCount={5} columns={[{}, {}, {}]} />)
    expect(screen.getAllByTestId('table-skeleton-row')).toHaveLength(5)
  })

  it('renders one skeleton cell per column', () => {
    renderInTable(<TableSkeletonRows rowCount={1} columns={[{}, {}, {}, {}]} />)
    const row = screen.getByTestId('table-skeleton-row')
    expect(within(row).getAllByRole('cell')).toHaveLength(4)
  })

  it('renders at least one row', () => {
    renderInTable(<TableSkeletonRows rowCount={0} columns={[{}]} />)
    expect(screen.getAllByTestId('table-skeleton-row')).toHaveLength(1)
  })
})

describe('TableProgressShimmer', () => {
  it('renders when active and returns null when inactive', () => {
    const { rerender } = render(<TableProgressShimmer active={false} />)
    expect(screen.queryByTestId('table-progress-shimmer')).not.toBeInTheDocument()

    rerender(<TableProgressShimmer active />)
    expect(screen.getByTestId('table-progress-shimmer')).toBeInTheDocument()
  })
})
