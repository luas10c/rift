import { useState } from 'react'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import { Menubar, MenubarCheckIcon, MenubarDotFilledIcon } from '#/components/Menubar'

describe('Menubar', () => {
  it('uses secondary dark-gray hover, not primary accent', () => {
    render(
      <Menubar.Root>
        <Menubar.Menu value="file">
          <Menubar.Trigger>File</Menubar.Trigger>
        </Menubar.Menu>
      </Menubar.Root>
    )

    const trigger = screen.getByRole('menuitem', { name: 'File' })

    expect(trigger.className).toContain('data-highlighted:bg-(--color-button-secondary-hover-background)')
    expect(trigger.className).not.toContain('color-accent')
    expect(trigger.className).not.toContain('selection-background')
    expect(trigger.className).toContain('data-[state=open]:bg-(--color-button-secondary-hover-background)')
  })

  it('opens menu on click, invokes onSelect, and closes automatically', async () => {
    const user = userEvent.setup()
    const onSelect = vi.fn()
    const onDisabled = vi.fn()

    render(
      <Menubar.Root>
        <Menubar.Menu value="file">
          <Menubar.Trigger>File</Menubar.Trigger>
          <Menubar.Portal>
            <Menubar.Content>
              <Menubar.Item onSelect={onSelect}>
                New
                <Menubar.Shortcut>Ctrl+N</Menubar.Shortcut>
              </Menubar.Item>
              <Menubar.Item disabled onSelect={onDisabled}>
                Disabled
              </Menubar.Item>
              <Menubar.Separator />
              <Menubar.Label>Recent</Menubar.Label>
            </Menubar.Content>
          </Menubar.Portal>
        </Menubar.Menu>
      </Menubar.Root>
    )

    await user.click(screen.getByRole('menuitem', { name: 'File' }))
    expect(await screen.findByText('New')).toBeInTheDocument()
    expect(screen.getByText('Ctrl+N')).toBeInTheDocument()

    await user.click(screen.getByText('New'))
    expect(onSelect).toHaveBeenCalledTimes(1)

    await waitFor(() => {
      expect(screen.queryByText('New')).not.toBeInTheDocument()
    })
    expect(onDisabled).not.toHaveBeenCalled()
  })

  it('switches menus via keyboard arrows and closes on Escape', async () => {
    const user = userEvent.setup()

    render(
      <Menubar.Root>
        <Menubar.Menu value="file">
          <Menubar.Trigger>File</Menubar.Trigger>
          <Menubar.Portal>
            <Menubar.Content>
              <Menubar.Item>Open</Menubar.Item>
            </Menubar.Content>
          </Menubar.Portal>
        </Menubar.Menu>
        <Menubar.Menu value="edit">
          <Menubar.Trigger>Edit</Menubar.Trigger>
          <Menubar.Portal>
            <Menubar.Content>
              <Menubar.Item>Undo</Menubar.Item>
            </Menubar.Content>
          </Menubar.Portal>
        </Menubar.Menu>
      </Menubar.Root>
    )

    const fileTrigger = screen.getByRole('menuitem', { name: 'File' })
    await user.click(fileTrigger)
    expect(await screen.findByText('Open')).toBeInTheDocument()

    await user.keyboard('{ArrowRight}')
    expect(await screen.findByText('Undo')).toBeInTheDocument()

    await user.keyboard('{Escape}')
    await waitFor(() => {
      expect(screen.queryByText('Undo')).not.toBeInTheDocument()
    })
  })

  it('supports CheckboxItem, RadioGroup, and Sub menus', async () => {
    const user = userEvent.setup()

    function Demo() {
      const [showToolbar, setShowToolbar] = useState(true)
      const [theme, setTheme] = useState('dark')

      return (
        <Menubar.Root>
          <Menubar.Menu value="view">
            <Menubar.Trigger>View</Menubar.Trigger>
            <Menubar.Portal>
              <Menubar.Content>
                <Menubar.CheckboxItem
                  checked={showToolbar}
                  onCheckedChange={setShowToolbar}
                  onSelect={(e) => e.preventDefault()}
                >
                  <Menubar.ItemIndicator>
                    <MenubarCheckIcon />
                  </Menubar.ItemIndicator>
                  Toolbar
                </Menubar.CheckboxItem>
                <Menubar.RadioGroup value={theme} onValueChange={setTheme}>
                  <Menubar.RadioItem value="dark" onSelect={(e) => e.preventDefault()}>
                    <Menubar.ItemIndicator>
                      <MenubarDotFilledIcon />
                    </Menubar.ItemIndicator>
                    Dark
                  </Menubar.RadioItem>
                  <Menubar.RadioItem value="light" onSelect={(e) => e.preventDefault()}>
                    <Menubar.ItemIndicator>
                      <MenubarDotFilledIcon />
                    </Menubar.ItemIndicator>
                    Light
                  </Menubar.RadioItem>
                </Menubar.RadioGroup>
                <Menubar.Sub>
                  <Menubar.SubTrigger>More</Menubar.SubTrigger>
                  <Menubar.Portal>
                    <Menubar.SubContent>
                      <Menubar.Item>Nested Action</Menubar.Item>
                    </Menubar.SubContent>
                  </Menubar.Portal>
                </Menubar.Sub>
              </Menubar.Content>
            </Menubar.Portal>
          </Menubar.Menu>
        </Menubar.Root>
      )
    }

    render(<Demo />)

    await user.click(screen.getByRole('menuitem', { name: 'View' }))

    const checkbox = await screen.findByRole('menuitemcheckbox', { name: 'Toolbar' })
    expect(checkbox).toHaveAttribute('aria-checked', 'true')
    await user.click(checkbox)
    expect(checkbox).toHaveAttribute('aria-checked', 'false')

    const lightRadio = screen.getByRole('menuitemradio', { name: 'Light' })
    expect(lightRadio).toHaveAttribute('aria-checked', 'false')
    await user.click(lightRadio)
    expect(lightRadio).toHaveAttribute('aria-checked', 'true')

    await user.click(screen.getByRole('menuitem', { name: 'More' }))
    expect(await screen.findByText('Nested Action')).toBeInTheDocument()
  })
  it('renders a VS Code-style check icon automatically on CheckboxItem', async () => {
    const user = userEvent.setup()

    function Demo() {
      const [statusBar, setStatusBar] = useState(true)
      return (
        <Menubar.Root>
          <Menubar.Menu value="view">
            <Menubar.Trigger>View</Menubar.Trigger>
            <Menubar.Portal>
              <Menubar.Content>
                <Menubar.CheckboxItem
                  checked={statusBar}
                  onCheckedChange={setStatusBar}
                  onSelect={(e) => e.preventDefault()}
                >
                  Status Bar
                </Menubar.CheckboxItem>
              </Menubar.Content>
            </Menubar.Portal>
          </Menubar.Menu>
        </Menubar.Root>
      )
    }

    render(<Demo />)
    await user.click(screen.getByRole('menuitem', { name: 'View' }))

    const item = await screen.findByRole('menuitemcheckbox', { name: 'Status Bar' })
    expect(within(item).getByTestId('menubar-item-check-icon')).toBeInTheDocument()

    await user.click(item)
    expect(item).toHaveAttribute('aria-checked', 'false')
    await waitFor(() => {
      expect(within(item).queryByTestId('menubar-item-check-icon')).not.toBeInTheDocument()
    })
  })

  it('supports nested submenus with checkbox items', async () => {
    const user = userEvent.setup()

    render(
      <Menubar.Root>
        <Menubar.Menu value="view">
          <Menubar.Trigger>View</Menubar.Trigger>
          <Menubar.Portal>
            <Menubar.Content>
              <Menubar.Sub>
                <Menubar.SubTrigger>Appearance</Menubar.SubTrigger>
                <Menubar.Portal>
                  <Menubar.SubContent>
                    <Menubar.CheckboxItem checked>Minimap</Menubar.CheckboxItem>
                    <Menubar.Sub>
                      <Menubar.SubTrigger>Panel Position</Menubar.SubTrigger>
                      <Menubar.Portal>
                        <Menubar.SubContent>
                          <Menubar.Item>Bottom</Menubar.Item>
                        </Menubar.SubContent>
                      </Menubar.Portal>
                    </Menubar.Sub>
                  </Menubar.SubContent>
                </Menubar.Portal>
              </Menubar.Sub>
            </Menubar.Content>
          </Menubar.Portal>
        </Menubar.Menu>
      </Menubar.Root>
    )

    await user.click(screen.getByRole('menuitem', { name: 'View' }))
    await user.click(await screen.findByRole('menuitem', { name: 'Appearance' }))
    expect(await screen.findByRole('menuitemcheckbox', { name: 'Minimap' })).toHaveAttribute('aria-checked', 'true')

    await user.click(screen.getByRole('menuitem', { name: 'Panel Position' }))
    expect(await screen.findByText('Bottom')).toBeInTheDocument()
    expect(screen.getByRole('menuitemcheckbox', { name: 'Minimap' })).toBeInTheDocument()
  })
})
