import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  clampDrawerWidth,
  computeResizedDrawerWidth,
  Drawer,
  type DrawerRootProps
} from '#/components/Drawer'

function renderDrawer(props: Partial<DrawerRootProps> = {}) {
  return render(
    <Drawer.Root {...props}>
      <Drawer.Trigger>open</Drawer.Trigger>
      <Drawer.Portal>
        <Drawer.Overlay data-testid="drawer-overlay" />
        <Drawer.Content>
          <Drawer.Handle aria-label="Drag drawer" />
          <Drawer.Title>title</Drawer.Title>
          <Drawer.Description>description</Drawer.Description>
          <button type="button">inside</button>
          <Drawer.Close>close</Drawer.Close>
        </Drawer.Content>
      </Drawer.Portal>
    </Drawer.Root>
  )
}

describe('Drawer', () => {
  beforeEach(() => {
    document.body.innerHTML = ''
    document.documentElement.style.cssText = ''
    document.body.style.cssText = ''
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('renders a trigger that opens the drawer', async () => {
    const user = userEvent.setup()
    renderDrawer()

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'open' }))

    const dialog = screen.getByRole('dialog')
    expect(dialog).toBeInTheDocument()
    expect(dialog).toHaveAttribute('data-drawer-content')
    expect(dialog).toHaveAttribute('data-drawer-direction', 'bottom')
  })

  it('respects defaultOpen and direction', () => {
    renderDrawer({ defaultOpen: true, direction: 'right' })

    const dialog = screen.getByRole('dialog')
    expect(dialog).toBeInTheDocument()
    expect(dialog).toHaveAttribute('data-drawer-direction', 'right')
  })

  it('wires aria-labelledby, aria-describedby, and aria-modal', () => {
    renderDrawer({ defaultOpen: true })

    const dialog = screen.getByRole('dialog')
    expect(dialog).toHaveAttribute('aria-labelledby', screen.getByText('title').id)
    expect(dialog).toHaveAttribute('aria-describedby', screen.getByText('description').id)
    expect(dialog).toHaveAttribute('aria-modal', 'true')
  })

  it('closes on Escape and calls onOpenChange and onClose', async () => {
    const user = userEvent.setup()
    const onOpenChange = vi.fn()
    const onClose = vi.fn()
    renderDrawer({ defaultOpen: true, onOpenChange, onClose })

    await user.keyboard('{Escape}')

    expect(onOpenChange).toHaveBeenCalledWith(false)
    expect(onClose).toHaveBeenCalled()
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })
  })

  it('does not close on Escape when dismissible is false', async () => {
    const user = userEvent.setup()
    const onOpenChange = vi.fn()
    renderDrawer({ defaultOpen: true, dismissible: false, onOpenChange })

    await user.keyboard('{Escape}')

    expect(screen.getByRole('dialog')).toBeInTheDocument()
    expect(onOpenChange).not.toHaveBeenCalledWith(false)
  })

  it('closes on overlay pointerDown when dismissible', async () => {
    const user = userEvent.setup()
    const onClose = vi.fn()
    renderDrawer({ defaultOpen: true, onClose })

    await user.pointer({ keys: '[MouseLeft>]', target: screen.getByTestId('drawer-overlay') })

    expect(onClose).toHaveBeenCalled()
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })
  })

  it('does not close on overlay pointerDown when dismissible is false', async () => {
    const user = userEvent.setup()
    renderDrawer({ defaultOpen: true, dismissible: false })

    await user.pointer({ keys: '[MouseLeft>]', target: screen.getByTestId('drawer-overlay') })

    expect(screen.getByRole('dialog')).toBeInTheDocument()
  })

  it('does not render overlay when modal is false', () => {
    renderDrawer({ defaultOpen: true, modal: false })

    expect(screen.queryByTestId('drawer-overlay')).not.toBeInTheDocument()
    expect(screen.getByRole('dialog')).toHaveAttribute('aria-modal', 'false')
  })

  it('closes via Drawer.Close and supports asChild', async () => {
    const user = userEvent.setup()
    render(
      <Drawer.Root defaultOpen>
        <Drawer.Portal>
          <Drawer.Content>
            <Drawer.Title>Filters</Drawer.Title>
            <Drawer.Close asChild>
              <button type="button">dismiss</button>
            </Drawer.Close>
          </Drawer.Content>
        </Drawer.Portal>
      </Drawer.Root>
    )

    await user.click(screen.getByRole('button', { name: 'dismiss' }))

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })
  })

  it('locks body scroll while open and restores it on close', async () => {
    const user = userEvent.setup()
    renderDrawer({ defaultOpen: true })

    await waitFor(() => {
      expect(document.documentElement.style.overflow).toBe('hidden')
    })
    expect(document.body.style.overflow).toBe('hidden')

    await user.click(screen.getByRole('button', { name: 'close' }))

    await waitFor(() => {
      expect(document.documentElement.style.overflow).toBe('')
    })
    expect(document.body.style.overflow).toBe('')
  })

  it('supports semantic composition slots (Header, Body, Footer) and polymorphic asChild', () => {
    render(
      <Drawer.Root defaultOpen direction="right">
        <Drawer.Portal>
          <Drawer.Content>
            <Drawer.Header>
              <Drawer.Title asChild>
                <h3>Custom Heading</h3>
              </Drawer.Title>
              <Drawer.Description asChild>
                <span>Custom Description</span>
              </Drawer.Description>
            </Drawer.Header>
            <Drawer.Body asChild>
              <section aria-label="Filters body">Body content</section>
            </Drawer.Body>
            <Drawer.Footer data-testid="drawer-footer">
              <Drawer.Close>Done</Drawer.Close>
            </Drawer.Footer>
          </Drawer.Content>
        </Drawer.Portal>
      </Drawer.Root>
    )

    const dialog = screen.getByRole('dialog')
    const heading = screen.getByRole('heading', { level: 3, name: 'Custom Heading' })
    expect(dialog).toHaveAttribute('aria-labelledby', heading.id)
    expect(dialog).toHaveAttribute('aria-describedby', screen.getByText('Custom Description').id)
    expect(screen.getByRole('region', { name: 'Filters body' })).toHaveAttribute('data-drawer-body')
    expect(screen.getByTestId('drawer-footer')).toHaveAttribute('data-drawer-footer')
  })

  it('resizes a right-anchored drawer by dragging its handle and restores body selection on release', () => {
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1200 })
    const storageKey = 'test:drawer-width'
    window.localStorage.removeItem(storageKey)

    renderDrawer({
      defaultOpen: true,
      direction: 'right',
      defaultWidth: 500,
      minWidth: 320,
      storageKey
    })

    const dialog = screen.getByRole('dialog')
    const handle = screen.getByRole('separator', { name: 'Drag drawer' })
    expect(dialog.style.width).toBe('500px')

    vi.spyOn(dialog, 'getBoundingClientRect').mockReturnValue({
      width: 500,
      height: 800,
      top: 40,
      right: 1200,
      bottom: 840,
      left: 700,
      x: 700,
      y: 40,
      toJSON: () => ({})
    })

    fireEvent.pointerDown(handle, { pointerId: 1, button: 0, pointerType: 'mouse', clientX: 700 })
    expect(document.body.style.userSelect).toBe('none')
    expect(dialog).toHaveAttribute('data-drawer-resizing')
    expect(dialog.style.transition).toBe('none')

    fireEvent.pointerMove(handle, { pointerId: 1, clientX: 550 })
    expect(dialog.style.width).toBe('650px')
    expect(dialog.style.maxWidth).toBe('none')

    fireEvent.pointerMove(handle, { pointerId: 1, clientX: -200 })
    expect(dialog.style.width).toBe('1080px')

    fireEvent.pointerMove(handle, { pointerId: 1, clientX: 1150 })
    expect(dialog.style.width).toBe('320px')

    fireEvent.pointerMove(handle, { pointerId: 1, clientX: 600 })
    fireEvent.pointerUp(handle, { pointerId: 1, clientX: 600 })

    expect(dialog.style.width).toBe('600px')
    expect(dialog).not.toHaveAttribute('data-drawer-resizing')
    expect(document.body.style.userSelect).toBe('')
    expect(window.localStorage.getItem(storageKey)).toBe('600')
  })

  it('reclamps persisted and active drawer widths when the viewport shrinks', () => {
    const storageKey = 'test:drawer-width-reclamp'
    window.localStorage.setItem(storageKey, '950')
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 800 })

    renderDrawer({
      defaultOpen: true,
      direction: 'right',
      minWidth: 320,
      storageKey
    })

    const dialog = screen.getByRole('dialog')
    expect(dialog.style.width).toBe('720px')

    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 500 })
    fireEvent(window, new Event('resize'))
    expect(dialog.style.width).toBe('450px')
  })
})

describe('clampDrawerWidth & computeResizedDrawerWidth', () => {
  it('clamps between minWidth and 90% of viewport width', () => {
    expect(clampDrawerWidth(500, 1200)).toBe(500)
    expect(clampDrawerWidth(150, 1200, 320, 0.9)).toBe(320)
    expect(clampDrawerWidth(1150, 1200, 320, 0.9)).toBe(1080)
  })

  it('never exceeds viewport cap when viewport is narrower than minWidth', () => {
    expect(clampDrawerWidth(400, 300, 320, 0.9)).toBe(270)
    expect(clampDrawerWidth(100, 300, 320, 0.9)).toBe(270)
  })

  it('handles non-finite values safely', () => {
    expect(clampDrawerWidth(Number.NaN, 1200, 320, 0.9)).toBe(320)
  })

  it('computes resized width correctly for right and left drawers', () => {
    expect(
      computeResizedDrawerWidth({
        direction: 'right',
        startWidth: 500,
        startClientX: 700,
        clientX: 580,
        viewportWidth: 1200
      })
    ).toBe(620)

    expect(
      computeResizedDrawerWidth({
        direction: 'right',
        startWidth: 500,
        startClientX: 700,
        clientX: 950,
        viewportWidth: 1200
      })
    ).toBe(320)

    expect(
      computeResizedDrawerWidth({
        direction: 'left',
        startWidth: 400,
        startClientX: 400,
        clientX: 520,
        viewportWidth: 1200
      })
    ).toBe(520)
  })
})
