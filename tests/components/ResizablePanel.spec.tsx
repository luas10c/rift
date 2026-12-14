import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { ResizablePanel } from '#/components/ResizablePanel'

function setup(overrides: Partial<React.ComponentProps<typeof ResizablePanel>> = {}) {
  const onWidthChange = vi.fn()
  const onCollapsedChange = vi.fn()
  render(
    <ResizablePanel
      side="left"
      ariaLabel="Search results"
      width={320}
      defaultWidth={320}
      minWidth={240}
      maxWidth={480}
      onWidthChange={onWidthChange}
      onCollapsedChange={onCollapsedChange}
      {...overrides}
    >
      <div>panel content</div>
    </ResizablePanel>
  )
  return { onWidthChange, onCollapsedChange }
}

describe('ResizablePanel', () => {
  it('resizes with the keyboard separator (arrows, shift, home/end, clamped)', () => {
    const { onWidthChange } = setup()
    const handle = screen.getByRole('separator', { name: 'Search results' })

    expect(handle).toHaveAttribute('aria-valuenow', '320')
    fireEvent.keyDown(handle, { key: 'ArrowRight' })
    expect(onWidthChange).toHaveBeenLastCalledWith(328)

    fireEvent.keyDown(handle, { key: 'ArrowLeft', shiftKey: true })
    expect(onWidthChange).toHaveBeenLastCalledWith(296)

    fireEvent.keyDown(handle, { key: 'Home' })
    expect(onWidthChange).toHaveBeenLastCalledWith(240)

    fireEvent.keyDown(handle, { key: 'End' })
    expect(onWidthChange).toHaveBeenLastCalledWith(480)
  })

  it('resizes by dragging the handle with the pointer', () => {
    const { onWidthChange } = setup()
    const handle = screen.getByRole('separator')

    fireEvent.pointerDown(handle, { clientX: 320, pointerId: 1, button: 0 })
    fireEvent.pointerMove(handle, { clientX: 360, pointerId: 1 })
    expect(onWidthChange).toHaveBeenLastCalledWith(360)

    fireEvent.pointerMove(handle, { clientX: 900, pointerId: 1 })
    expect(onWidthChange).toHaveBeenLastCalledWith(480)

    fireEvent.pointerUp(handle, { clientX: 900, pointerId: 1 })
  })

  it('inverts drag direction for right-side panels', () => {
    const { onWidthChange } = setup({ side: 'right', width: 360, minWidth: 280, maxWidth: 560, defaultWidth: 360 })
    const handle = screen.getByRole('separator')

    fireEvent.pointerDown(handle, { clientX: 500, pointerId: 1, button: 0 })
    fireEvent.pointerMove(handle, { clientX: 460, pointerId: 1 })
    expect(onWidthChange).toHaveBeenLastCalledWith(400)
  })

  it('renders a slim expand rail when collapsed', () => {
    const { onCollapsedChange } = setup({ collapsed: true })

    expect(screen.queryByText('panel content')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Search results' }))
    expect(onCollapsedChange).toHaveBeenCalledWith(false)
  })
})
