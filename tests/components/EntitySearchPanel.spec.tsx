import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { EntitySearchPanel } from '#/components/EntityEditor/EntitySearchPanel'

function setup(overrides: Partial<React.ComponentProps<typeof EntitySearchPanel>> = {}) {
  const props = {
    query: '',
    onQueryChange: vi.fn(),
    onSubmit: vi.fn(),
    filtersOpen: false,
    onFiltersOpenChange: vi.fn(),
    filtersLabel: 'Filters',
    ...overrides
  }
  render(
    <EntitySearchPanel {...props}>
      <div>results body</div>
    </EntitySearchPanel>
  )
  return props
}

describe('EntitySearchPanel', () => {
  it('emits query changes and submits on Enter', () => {
    const props = setup({ searchPlaceholder: 'Search by name or entry' })
    const input = screen.getByPlaceholderText('Search by name or entry')

    fireEvent.change(input, { target: { value: 'thunder' } })
    expect(props.onQueryChange).toHaveBeenCalledWith('thunder')

    fireEvent.keyDown(input, { key: 'Enter' })
    expect(props.onSubmit).toHaveBeenCalledOnce()
  })

  it('renders removable filter chips and clear-all affordance content', () => {
    const onRemove = vi.fn()
    setup({
      activeFilterCount: 1,
      chips: [{ id: 'quality', label: 'Epic', onRemove }],
      filtersPanel: <div>advanced filters</div>
    })

    expect(screen.getByText('Epic')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Epic/ }))
    expect(onRemove).toHaveBeenCalledOnce()
  })

  it('opens the filters popover from the funnel button', () => {
    const props = setup({ filtersPanel: <div>advanced filters</div> })

    fireEvent.click(screen.getByRole('button', { name: 'Filters' }))
    expect(props.onFiltersOpenChange).toHaveBeenCalledWith(true)
  })

  it('toggles to the full-table view and collapses the panel', () => {
    const onViewModeChange = vi.fn()
    const onCollapse = vi.fn()
    setup({
      viewMode: 'list',
      onViewModeChange,
      tableViewLabel: 'Full table',
      onCollapse,
      collapseLabel: 'Collapse search panel'
    })

    fireEvent.click(screen.getByRole('button', { name: 'Full table' }))
    expect(onViewModeChange).toHaveBeenCalledWith('table')

    fireEvent.click(screen.getByRole('button', { name: 'Collapse search panel' }))
    expect(onCollapse).toHaveBeenCalledOnce()
  })

  it('renders the top layout and reports collapse through onCollapsedChange', () => {
    const onCollapsedChange = vi.fn()
    setup({
      layout: 'top',
      searchPlaceholder: 'Search by name or entry',
      collapseLabel: 'Collapse search panel',
      onCollapsedChange
    })

    expect(screen.getByTestId('entity-search-panel')).toHaveAttribute('data-layout', 'top')
    fireEvent.click(screen.getByRole('button', { name: 'Collapse search panel' }))
    expect(onCollapsedChange).toHaveBeenCalledWith(true)
  })

  it('renders a slim expand rail instead of the panel when the top layout is collapsed', () => {
    const onCollapsedChange = vi.fn()
    setup({
      layout: 'top',
      collapsed: true,
      searchPlaceholder: 'Search by name or entry',
      expandLabel: 'Expand search panel',
      onCollapsedChange
    })

    expect(screen.queryByText('results body')).not.toBeInTheDocument()
    expect(screen.queryByPlaceholderText('Search by name or entry')).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Expand search panel' }))
    expect(onCollapsedChange).toHaveBeenCalledWith(false)
  })
})
