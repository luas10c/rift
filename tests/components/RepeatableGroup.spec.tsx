import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { RepeatableGroup } from '#/components/RepeatableGroup'

describe('RepeatableGroup', () => {
  it('renders a single empty row when there are no active rows', () => {
    render(
      <RepeatableGroup
        count={0}
        max={10}
        onAdd={vi.fn()}
        renderRow={(index) => (
          <div data-testid={`row-${index}`}>
            row
            {' '}
            {index + 1}
          </div>
        )}
        addLabel="Add stat"
      />
    )

    expect(screen.getByTestId('row-0')).toBeInTheDocument()
    expect(screen.queryByTestId('row-1')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Remover linha/ })).not.toBeInTheDocument()
  })

  it('renders only active rows and offers add/remove affordances', () => {
    const onAdd = vi.fn()
    const onRemove = vi.fn()
    render(
      <RepeatableGroup
        count={2}
        max={10}
        onAdd={onAdd}
        onRemove={onRemove}
        renderRow={(index) => (
          <div data-testid={`row-${index}`}>
            row
            {' '}
            {index + 1}
          </div>
        )}
        addLabel="Add stat"
      />
    )

    expect(screen.getByTestId('row-0')).toBeInTheDocument()
    expect(screen.getByTestId('row-1')).toBeInTheDocument()
    expect(screen.queryByTestId('row-2')).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Add stat' }))
    expect(onAdd).toHaveBeenCalledOnce()

    fireEvent.click(screen.getByRole('button', { name: 'Remover linha 2' }))
    expect(onRemove).toHaveBeenCalledWith(1)
  })

  it('hides the add button at max rows', () => {
    render(
      <RepeatableGroup
        count={3}
        max={3}
        onAdd={vi.fn()}
        renderRow={(index) => (
          <div data-testid={`row-${index}`}>
            row
            {' '}
            {index + 1}
          </div>
        )}
        addLabel="Add stat"
      />
    )

    expect(screen.queryByRole('button', { name: 'Add stat' })).not.toBeInTheDocument()
  })

  it('reorders rows via drag-and-drop and keyboard arrows when onReorder is provided', () => {
    const onReorder = vi.fn()
    render(
      <RepeatableGroup
        count={5}
        max={10}
        onAdd={vi.fn()}
        onReorder={onReorder}
        renderRow={(index) => (
          <div data-testid={`row-${index}`}>
            row
            {' '}
            {index + 1}
          </div>
        )}
        addLabel="Add stat"
      />
    )

    const handle5 = screen.getByRole('button', { name: /Arrastar para reordenar linha 5/ })
    const row1 = screen.getByTestId('row-0')
    const dataTransfer = {
      effectAllowed: '',
      dropEffect: '',
      setData: vi.fn(),
      getData: vi.fn(() => '4'),
      setDragImage: vi.fn()
    }

    fireEvent.dragStart(handle5, { dataTransfer })
    fireEvent.dragOver(row1, { dataTransfer })
    fireEvent.drop(row1, { dataTransfer })
    expect(onReorder).toHaveBeenCalledWith(4, 0)

    fireEvent.keyDown(handle5, { key: 'ArrowUp' })
    expect(onReorder).toHaveBeenCalledWith(4, 3)

    const handle1 = screen.getByRole('button', { name: /Arrastar para reordenar linha 1/ })
    fireEvent.keyDown(handle1, { key: 'ArrowDown' })
    expect(onReorder).toHaveBeenCalledWith(0, 1)
  })

  it('hides the reorder handle when there is only one row', () => {
    render(
      <RepeatableGroup
        count={1}
        max={10}
        onAdd={vi.fn()}
        onReorder={vi.fn()}
        renderRow={(index) => <div data-testid={`row-${index}`}>{index}</div>}
        addLabel="Add stat"
      />
    )

    expect(screen.queryByRole('button', { name: /reordenar/i })).not.toBeInTheDocument()
  })
})
