import { fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { AlertDialog } from '#/components/AlertDialog'
import { Popover } from '#/components/Popover'
import { Tooltip } from '#/components/Tooltip'
import { UnsavedChangesAlert } from '#/components/UnsavedChangesAlert'

describe('AlertDialog and Popover default centering', () => {
  const originalInnerWidth = window.innerWidth
  const originalInnerHeight = window.innerHeight

  beforeEach(() => {
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1200 })
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: 800 })
  })

  afterEach(() => {
    vi.restoreAllMocks()
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: originalInnerWidth })
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: originalInnerHeight })
  })

  it('centers AlertDialog.Content in the viewport by default without OverlayScrollbars breaking flex positioning', () => {
    render(
      <AlertDialog.Root open>
        <AlertDialog.Content>
          <AlertDialog.Header>
            <AlertDialog.Title>Descartar alterações?</AlertDialog.Title>
            <AlertDialog.Description>As mudanças pendentes serão descartadas.</AlertDialog.Description>
          </AlertDialog.Header>
          <AlertDialog.Footer>
            <AlertDialog.Cancel>Continuar editando</AlertDialog.Cancel>
            <AlertDialog.Action>Descartar mudanças</AlertDialog.Action>
          </AlertDialog.Footer>
        </AlertDialog.Content>
      </AlertDialog.Root>
    )

    const positioner = screen.getByTestId('alert-dialog-positioner')
    const dialog = within(positioner).getByRole('alertdialog')
    expect(dialog).toHaveClass('my-auto')
    expect(positioner).toHaveClass('items-center', 'justify-center', 'overflow-y-auto')
    expect(positioner).not.toHaveAttribute('data-overlayscrollbars')
  })

  it('allows overriding AlertDialog.Content placement when a specific position is requested', () => {
    render(
      <AlertDialog.Root open>
        <AlertDialog.Content placement="top">
          <AlertDialog.Title>Topo</AlertDialog.Title>
        </AlertDialog.Content>
      </AlertDialog.Root>
    )

    const positioner = screen.getByTestId('alert-dialog-positioner')
    const dialog = within(positioner).getByRole('alertdialog')
    expect(dialog).not.toHaveClass('my-auto')
    expect(positioner).toHaveClass('items-start', 'justify-center')
  })

  it('centers Popover.Content relative to its trigger by default and allows overriding align', () => {
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function mockRect(this: HTMLElement) {
      if (this.tagName === 'BUTTON') {
        return {
          x: 400,
          y: 100,
          left: 400,
          top: 100,
          right: 500,
          bottom: 140,
          width: 100,
          height: 40,
          toJSON: () => ({})
        } as DOMRect
      }
      return {
        x: 0,
        y: 0,
        left: 0,
        top: 0,
        right: 200,
        bottom: 100,
        width: 200,
        height: 100,
        toJSON: () => ({})
      } as DOMRect
    })

    const { unmount } = render(
      <Popover.Root open>
        <Popover.Trigger>Abrir</Popover.Trigger>
        <Popover.Content aria-label="Default Popover">Conteúdo</Popover.Content>
      </Popover.Root>
    )

    const centered = screen.getByRole('dialog', { name: 'Default Popover' })
    // Trigger [400..500] (center 450), Popover width 200 -> left = 450 - 100 = 350px
    expect(centered.style.left).toBe('350px')
    unmount()

    render(
      <Popover.Root open>
        <Popover.Trigger>Abrir</Popover.Trigger>
        <Popover.Content align="start" aria-label="Start Popover">Conteúdo</Popover.Content>
      </Popover.Root>
    )

    const alignedStart = screen.getByRole('dialog', { name: 'Start Popover' })
    expect(alignedStart.style.left).toBe('400px')
  })

  it('centers standalone Popover.Content in the viewport when rendered without a trigger', () => {
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(() => ({
      x: 0,
      y: 0,
      left: 0,
      top: 0,
      right: 300,
      bottom: 160,
      width: 300,
      height: 160,
      toJSON: () => ({})
    } as DOMRect))

    render(
      <Popover.Root open>
        <Popover.Content aria-label="Standalone Popover">Conteúdo central</Popover.Content>
      </Popover.Root>
    )

    const dialog = screen.getByRole('dialog', { name: 'Standalone Popover' })
    expect(dialog.style.left).toBe('450px')
    expect(dialog.style.top).toBe('320px')
  })

  it('anchors Popover.Content to the right of trigger when nested inside Tooltip.Trigger asChild', () => {
    Object.defineProperty(window, 'innerWidth', { value: 1200, configurable: true })
    Object.defineProperty(window, 'innerHeight', { value: 800, configurable: true })

    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      if (this.tagName === 'BUTTON') {
        return {
          x: 8,
          y: 720,
          left: 8,
          top: 720,
          right: 48,
          bottom: 756,
          width: 40,
          height: 36,
          toJSON: () => ({})
        } as DOMRect
      }
      return {
        x: 0,
        y: 0,
        left: 0,
        top: 0,
        right: 260,
        bottom: 220,
        width: 260,
        height: 220,
        toJSON: () => ({})
      } as DOMRect
    })

    render(
      <Tooltip.Provider>
        <Popover.Root open>
          <Tooltip.Root>
            <Tooltip.Trigger asChild>
              <Popover.Trigger asChild>
                <button type="button" id="activity-settings-btn">
                  Configurações
                </button>
              </Popover.Trigger>
            </Tooltip.Trigger>
            <Tooltip.Content side="right">Gerenciar</Tooltip.Content>
          </Tooltip.Root>
          <Popover.Content side="right" align="start" sideOffset={8} aria-label="Settings Popover">
            Menu de configurações
          </Popover.Content>
        </Popover.Root>
      </Tooltip.Provider>
    )

    const dialog = screen.getByRole('dialog', { name: 'Settings Popover' })
    // Trigger right is 48 + sideOffset 8 => left = 56px (not centered at ~470px)
    expect(dialog.style.left).toBe('56px')
  })

  it('renders UnsavedChangesAlert with non-wrapping footer buttons, responsive max-width, centered copy, and close button/ESC parity', () => {
    const onOpenChange = vi.fn()
    const onConfirm = vi.fn()

    render(
      <UnsavedChangesAlert
        open
        onOpenChange={onOpenChange}
        onConfirm={onConfirm}
        title="Отменить изменения?"
        description="Изменения, внесённые в этот элемент, будут отменены."
        cancelLabel="Продолжить редактирование"
        confirmLabel="Отменить изменения"
      />
    )

    const dialog = screen.getByRole('alertdialog')
    expect(dialog).toHaveClass('w-full', 'max-w-md', 'sm:max-w-lg', 'text-center')

    const title = within(dialog).getByRole('heading', { name: 'Отменить изменения?' })
    const description = within(dialog).getByText('Изменения, внесённые в этот элемент, будут отменены.')
    expect(title).toHaveClass('text-balance')
    expect(description).toHaveClass('text-pretty')

    const footer = within(dialog).getByTestId('unsaved-changes-footer')
    expect(footer).toHaveClass('flex-col-reverse', 'gap-2', 'sm:flex-row', 'justify-center', 'sm:justify-center')

    const cancelBtn = within(dialog).getByRole('button', { name: 'Продолжить редактирование' })
    const confirmBtn = within(dialog).getByRole('button', { name: 'Отменить изменения' })
    expect(cancelBtn).toHaveClass('h-10', 'px-4', 'whitespace-nowrap', 'shrink-0', 'w-full', 'sm:w-auto')
    expect(confirmBtn).toHaveClass('h-10', 'px-4', 'whitespace-nowrap', 'shrink-0', 'w-full', 'sm:w-auto')
    expect(confirmBtn).toHaveAttribute('data-variant', 'warning')

    const closeBtn = within(dialog).getByRole('button', { name: 'Fechar' })
    expect(closeBtn).toHaveClass('size-9')
    fireEvent.click(closeBtn)
    expect(onOpenChange).toHaveBeenCalledWith(false)

    fireEvent.keyDown(document, { key: 'Escape' })
    expect(onOpenChange).toHaveBeenCalledTimes(2)
    expect(onConfirm).not.toHaveBeenCalled()
  })
})
