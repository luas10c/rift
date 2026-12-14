import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import * as Dialog from '#/components/Dialog'

function Harness({ open = true }: { open?: boolean }) {
  return (
    <div data-testid="harness-root">
      <div data-testid="background">Pagina atras do dialog</div>
      <div
        data-testid="bg-scroller"
        data-overlayscrollbars-viewport=""
        ref={(el) => {
          if (el) mockScrollMetrics(el, 120)
        }}
        style={{ height: 100, overflowY: 'auto' }}
      >
        <div style={{ height: 500 }}>Pagina rolavel</div>
      </div>
      <Dialog.Root open={open}>
        <Dialog.Overlay data-testid="overlay" />
        <Dialog.Content>
          <Dialog.Title>Titulo do dialog</Dialog.Title>
          <Dialog.Description>Descricao do dialog</Dialog.Description>
          <div
            data-testid="scroller"
            data-overlayscrollbars-viewport=""
            style={{ height: 100, overflowY: 'auto' }}
          >
            <div style={{ height: 500 }}>Conteudo rolavel</div>
          </div>
        </Dialog.Content>
      </Dialog.Root>
    </div>
  )
}

function mockScrollMetrics(el: HTMLElement, scrollTop: number) {
  Object.defineProperties(el, {
    scrollHeight: { value: 500, configurable: true },
    clientHeight: { value: 100, configurable: true },
    scrollWidth: { value: 100, configurable: true },
    clientWidth: { value: 100, configurable: true },
    scrollTop: { value: scrollTop, writable: true, configurable: true },
    scrollLeft: { value: 0, writable: true, configurable: true }
  })
}

function dispatchWheel(target: Element, deltaY: number) {
  const event = new Event('wheel', { bubbles: true, cancelable: true }) as WheelEvent
  Object.defineProperties(event, {
    deltaX: { value: 0 },
    deltaY: { value: deltaY }
  })
  target.dispatchEvent(event)
  return event
}

describe('Dialog portal', () => {
  it('renders overlay and content in a portal outside the render tree', () => {
    render(<Harness />)

    const harnessRoot = screen.getByTestId('harness-root')
    expect(harnessRoot).not.toContainElement(screen.getByTestId('overlay'))
    expect(harnessRoot).not.toContainElement(screen.getByRole('dialog'))
    expect(document.body).toContainElement(screen.getByRole('dialog'))
  })
})

describe('Dialog scroll lock', () => {
  it('locks html/body overflow while open', () => {
    render(<Harness />)

    expect(document.body.style.overflow).toBe('hidden')
    expect(document.documentElement.style.overflow).toBe('hidden')
  })

  it('blocks wheel scrolling of the background page while open', () => {
    render(<Harness />)

    const background = screen.getByTestId('background')
    expect(dispatchWheel(background, 120).defaultPrevented).toBe(true)
    expect(dispatchWheel(background, -120).defaultPrevented).toBe(true)
  })

  it('blocks wheel over non-scrollable dialog areas', () => {
    render(<Harness />)

    expect(dispatchWheel(screen.getByText('Titulo do dialog'), 120).defaultPrevented).toBe(true)
  })

  it('allows wheel inside the dialog scrollable area, but stops at its bounds', () => {
    render(<Harness />)

    const scroller = screen.getByTestId('scroller')
    mockScrollMetrics(scroller, 200)
    expect(dispatchWheel(scroller, 120).defaultPrevented).toBe(false)
    expect(dispatchWheel(scroller, -120).defaultPrevented).toBe(false)

    mockScrollMetrics(scroller, 400)
    expect(dispatchWheel(scroller, 120).defaultPrevented).toBe(true)

    mockScrollMetrics(scroller, 0)
    expect(dispatchWheel(scroller, -120).defaultPrevented).toBe(true)
  })

  it('locks scrollable background containers while open and restores them on close', () => {
    const { rerender } = render(<Harness open />)

    const bgScroller = screen.getByTestId('bg-scroller') as HTMLElement
    expect(bgScroller.style.overflowY).toBe('hidden')
    // Scroll position itself is untouched by the lock.
    expect(bgScroller.scrollTop).toBe(120)

    rerender(<Harness open={false} />)
    expect(bgScroller.style.overflowY).toBe('auto')
  })

  it('restores overflow and scrolling when closed', () => {
    const { rerender } = render(<Harness open />)
    expect(document.body.style.overflow).toBe('hidden')

    rerender(<Harness open={false} />)

    expect(document.body.style.overflow).toBe('')
    expect(document.documentElement.style.overflow).toBe('')
    expect(dispatchWheel(screen.getByTestId('background'), 120).defaultPrevented).toBe(false)
  })
})

describe('Dialog interactions', () => {
  it('opens via Trigger and closes via Close button and Escape', async () => {
    const onOpenChange = vi.fn()
    const user = userEvent.setup()

    render(
      <Dialog.Root onOpenChange={onOpenChange}>
        <Dialog.Trigger>Abrir</Dialog.Trigger>
        <Dialog.Overlay data-testid="overlay" />
        <Dialog.Content>
          <Dialog.Title>Confirmacao</Dialog.Title>
          <Dialog.Description>Detalhes</Dialog.Description>
          <input aria-label="Nome" />
          <Dialog.Close>Fechar</Dialog.Close>
        </Dialog.Content>
      </Dialog.Root>
    )

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Abrir' }))
    expect(screen.getByRole('dialog')).toBeInTheDocument()
    expect(screen.getByLabelText('Nome')).toHaveFocus()
    expect(onOpenChange).toHaveBeenCalledWith(true)

    await user.click(screen.getByRole('button', { name: 'Fechar' }))
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })
    expect(onOpenChange).toHaveBeenCalledWith(false)

    await user.click(screen.getByRole('button', { name: 'Abrir' }))
    expect(screen.getByRole('dialog')).toBeInTheDocument()

    await user.keyboard('{Escape}')
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })
  })

  it('closes when clicking the overlay', async () => {
    const user = userEvent.setup()

    render(
      <Dialog.Root defaultOpen>
        <Dialog.Overlay data-testid="overlay" />
        <Dialog.Content>
          <Dialog.Title>Titulo</Dialog.Title>
        </Dialog.Content>
      </Dialog.Root>
    )

    expect(screen.getByRole('dialog')).toBeInTheDocument()
    await user.click(screen.getByTestId('overlay'))
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })
  })

  it('supports asChild on Trigger and Close', async () => {
    const user = userEvent.setup()

    render(
      <Dialog.Root>
        <Dialog.Trigger asChild>
          <a href="#open">Abrir link</a>
        </Dialog.Trigger>
        <Dialog.Content>
          <Dialog.Title>Titulo</Dialog.Title>
          <Dialog.Close asChild>
            <a href="#close">Fechar link</a>
          </Dialog.Close>
        </Dialog.Content>
      </Dialog.Root>
    )

    await user.click(screen.getByRole('link', { name: 'Abrir link' }))
    expect(screen.getByRole('dialog')).toBeInTheDocument()

    await user.click(screen.getByRole('link', { name: 'Fechar link' }))
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })
  })
})
