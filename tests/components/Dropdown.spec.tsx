import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import { Dropdown } from '#/components/Dropdown'

function renderDropdown(options: {
  onImport?: () => void
  onExport?: () => void
  rootProps?: Partial<React.ComponentProps<typeof Dropdown.Root>>
} = {}) {
  const onImport = options.onImport ?? vi.fn()
  const onExport = options.onExport ?? vi.fn()

  render(
    <Dropdown.Root {...options.rootProps}>
      <Dropdown.Trigger asChild>
        <button type="button">Abrir menu</button>
      </Dropdown.Trigger>
      <Dropdown.Portal>
        <Dropdown.Overlay />
        <Dropdown.Content>
          <Dropdown.Item onSelect={() => onImport()}>Importar</Dropdown.Item>
          <Dropdown.Separator />
          <Dropdown.Item onSelect={() => onExport()}>Exportar</Dropdown.Item>
          <Dropdown.Item disabled>Desativado</Dropdown.Item>
        </Dropdown.Content>
      </Dropdown.Portal>
    </Dropdown.Root>
  )

  return { onImport, onExport }
}

describe('Dropdown', () => {
  it('toggles open state from the trigger', async () => {
    const user = userEvent.setup()
    renderDropdown()

    const trigger = screen.getByRole('button', { name: 'Abrir menu' })
    expect(trigger).toHaveAttribute('aria-haspopup', 'menu')
    expect(trigger).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByRole('menu')).not.toBeInTheDocument()

    await user.click(trigger)

    const menu = await screen.findByRole('menu')
    expect(menu).toBeInTheDocument()
    expect(screen.getByRole('menuitem', { name: 'Importar' })).toBeInTheDocument()
    expect(screen.getByRole('menuitem', { name: 'Exportar' })).toBeInTheDocument()
    expect(screen.getByRole('separator')).toBeInTheDocument()
    expect(trigger).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByRole('menuitem', { name: 'Importar' })).toHaveFocus()

    await user.click(trigger)

    await waitFor(() => {
      expect(screen.queryByRole('menu')).not.toBeInTheDocument()
    })
    expect(trigger).toHaveAttribute('aria-expanded', 'false')
  })

  it('selects items with click and closes the menu returning focus to the trigger', async () => {
    const user = userEvent.setup()
    const { onImport } = renderDropdown()

    const trigger = screen.getByRole('button', { name: 'Abrir menu' })
    await user.click(trigger)
    await user.click(await screen.findByRole('menuitem', { name: 'Importar' }))

    expect(onImport).toHaveBeenCalledTimes(1)
    await waitFor(() => {
      expect(screen.queryByRole('menu')).not.toBeInTheDocument()
    })
    expect(trigger).toHaveFocus()
  })

  it('does not select disabled items', async () => {
    const user = userEvent.setup()
    renderDropdown()

    await user.click(screen.getByRole('button', { name: 'Abrir menu' }))
    const disabledItem = await screen.findByRole('menuitem', { name: 'Desativado' })

    fireEvent.click(disabledItem)

    expect(screen.getByRole('menu')).toBeInTheDocument()
  })

  it('navigates with arrow keys, Home and End, wrapping around', async () => {
    const user = userEvent.setup()
    renderDropdown()

    await user.click(screen.getByRole('button', { name: 'Abrir menu' }))
    const importItem = await screen.findByRole('menuitem', { name: 'Importar' })
    const exportItem = await screen.findByRole('menuitem', { name: 'Exportar' })

    expect(importItem).toHaveFocus()
    await user.keyboard('{ArrowDown}')
    expect(exportItem).toHaveFocus()

    await user.keyboard('{ArrowDown}')
    expect(importItem).toHaveFocus()

    await user.keyboard('{ArrowUp}')
    expect(exportItem).toHaveFocus()

    await user.keyboard('{Home}')
    expect(importItem).toHaveFocus()

    await user.keyboard('{End}')
    expect(exportItem).toHaveFocus()
  })

  it('closes on Escape and returns focus to the trigger', async () => {
    const user = userEvent.setup()
    renderDropdown()

    const trigger = screen.getByRole('button', { name: 'Abrir menu' })
    await user.click(trigger)
    await screen.findByRole('menuitem', { name: 'Importar' })

    await user.keyboard('{Escape}')

    await waitFor(() => {
      expect(screen.queryByRole('menu')).not.toBeInTheDocument()
    })
    expect(trigger).toHaveFocus()
  })

  it('closes when clicking outside', async () => {
    const user = userEvent.setup()
    renderDropdown()

    await user.click(screen.getByRole('button', { name: 'Abrir menu' }))
    await screen.findByRole('menu')

    fireEvent.pointerDown(document.body)

    await waitFor(() => {
      expect(screen.queryByRole('menu')).not.toBeInTheDocument()
    })
  })

  it('opens with ArrowDown focusing the first item and ArrowUp focusing the last enabled item', async () => {
    const user = userEvent.setup()
    renderDropdown()

    const trigger = screen.getByRole('button', { name: 'Abrir menu' })
    trigger.focus()

    await user.keyboard('{ArrowDown}')
    expect(await screen.findByRole('menuitem', { name: 'Importar' })).toHaveFocus()

    await user.keyboard('{Escape}')
    await waitFor(() => {
      expect(screen.queryByRole('menu')).not.toBeInTheDocument()
    })

    await user.keyboard('{ArrowUp}')
    expect(await screen.findByRole('menuitem', { name: 'Exportar' })).toHaveFocus()
  })

  it('selects the focused item with Enter', async () => {
    const user = userEvent.setup()
    const { onExport } = renderDropdown()

    await user.click(screen.getByRole('button', { name: 'Abrir menu' }))
    await user.keyboard('{ArrowDown}')
    await user.keyboard('{Enter}')

    expect(onExport).toHaveBeenCalledTimes(1)
    await waitFor(() => {
      expect(screen.queryByRole('menu')).not.toBeInTheDocument()
    })
  })

  it('jumps to items with typeahead', async () => {
    const user = userEvent.setup()
    renderDropdown()

    await user.click(screen.getByRole('button', { name: 'Abrir menu' }))
    await screen.findByRole('menuitem', { name: 'Importar' })

    await user.keyboard('e')

    expect(screen.getByRole('menuitem', { name: 'Exportar' })).toHaveFocus()
  })

  it('keeps the menu open when onSelect prevents default', async () => {
    const user = userEvent.setup()
    const onSelect = vi.fn((event: { preventDefault: () => void }) => event.preventDefault())

    render(
      <Dropdown.Root>
        <Dropdown.Trigger asChild>
          <button type="button">Abrir menu</button>
        </Dropdown.Trigger>
        <Dropdown.Portal>
          <Dropdown.Content>
            <Dropdown.Item onSelect={onSelect}>Manter aberto</Dropdown.Item>
          </Dropdown.Content>
        </Dropdown.Portal>
      </Dropdown.Root>
    )

    await user.click(screen.getByRole('button', { name: 'Abrir menu' }))
    await user.click(await screen.findByRole('menuitem', { name: 'Manter aberto' }))

    expect(onSelect).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('menu')).toBeInTheDocument()
  })

  it('supports controlled open state through onOpenChange', async () => {
    const user = userEvent.setup()
    const onOpenChange = vi.fn()
    renderDropdown({ rootProps: { open: false, onOpenChange } })

    await user.click(screen.getByRole('button', { name: 'Abrir menu' }))

    expect(onOpenChange).toHaveBeenCalledWith(true)
    expect(screen.queryByRole('menu')).not.toBeInTheDocument()
  })
})
