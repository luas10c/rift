import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { ExtensionHeaderActions } from '#/components/ExtensionSidebar/ExtensionHeaderActions'
import { ExtensionSidebar } from '#/components/ExtensionSidebar/ExtensionSidebar'

describe('ExtensionHeaderActions', () => {
  it('renders refresh button with RefreshIcon, triggers callback and disables while refreshing', () => {
    const onRefresh = vi.fn()
    const { rerender } = render(<ExtensionHeaderActions onRefresh={onRefresh} />)

    const refreshBtn = screen.getByRole('button', { name: 'Atualizar' })
    expect(refreshBtn).toBeEnabled()

    fireEvent.click(refreshBtn)
    expect(onRefresh).toHaveBeenCalledTimes(1)
    expect(refreshBtn).toBeDisabled()
    expect(refreshBtn).toHaveAttribute('aria-busy', 'true')

    rerender(<ExtensionHeaderActions refreshing onRefresh={onRefresh} />)
    expect(refreshBtn).toBeDisabled()
  })

  it('opens the more-actions popover and triggers menu items and Views -> Installed toggle', () => {
    const onCheckUpdates = vi.fn()
    const onUpdateAll = vi.fn()
    const onToggleAutoUpdateAll = vi.fn()
    const onEnableAll = vi.fn()
    const onDisableAll = vi.fn()
    const onToggleInstalledVisible = vi.fn()

    render(
      <ExtensionHeaderActions
        installedVisible
        onToggleInstalledVisible={onToggleInstalledVisible}
        onCheckUpdates={onCheckUpdates}
        onUpdateAll={onUpdateAll}
        onToggleAutoUpdateAll={onToggleAutoUpdateAll}
        onEnableAll={onEnableAll}
        onDisableAll={onDisableAll}
      />
    )

    const moreBtn = screen.getByRole('button', { name: 'Visualizações e mais ações...' })
    fireEvent.click(moreBtn)

    fireEvent.click(screen.getByRole('menuitem', { name: 'Views' }))
    const installedCheckbox = screen.getByRole('menuitemcheckbox', { name: /Installed/i })
    expect(installedCheckbox).toHaveAttribute('aria-checked', 'true')
    fireEvent.click(installedCheckbox)
    expect(onToggleInstalledVisible).toHaveBeenCalledTimes(1)

    fireEvent.click(screen.getByRole('menuitem', { name: 'Check for Extension Updates' }))
    expect(onCheckUpdates).toHaveBeenCalledTimes(1)

    fireEvent.click(moreBtn)
    fireEvent.click(screen.getByRole('menuitem', { name: 'Update All Extensions' }))
    expect(onUpdateAll).toHaveBeenCalledTimes(1)

    fireEvent.click(moreBtn)
    fireEvent.click(screen.getByRole('menuitem', { name: 'Disable Auto Update for Extensions' }))
    expect(onToggleAutoUpdateAll).toHaveBeenCalledTimes(1)

    fireEvent.click(moreBtn)
    fireEvent.click(screen.getByRole('menuitem', { name: 'Enable All Extensions' }))
    expect(onEnableAll).toHaveBeenCalledTimes(1)

    fireEvent.click(moreBtn)
    fireEvent.click(screen.getByRole('menuitem', { name: 'Disable All Installed Extensions' }))
    expect(onDisableAll).toHaveBeenCalledTimes(1)
  })
})

describe('ExtensionSidebar', () => {
  it('renders search and filter at the top without the duplicate subheader', () => {
    render(
      <ExtensionSidebar
        items={[
          { id: 'rift.test', name: 'Test Ext', publisher: 'rift' }
        ]}
        installedVisible
      />
    )

    expect(screen.queryByText('Extensions')).not.toBeInTheDocument()
    expect(screen.getByRole('searchbox')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Filtro' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Selecionar extensão Test Ext/i })).toBeInTheDocument()
  })

  it('hides installed section when installedVisible is false', () => {
    render(
      <ExtensionSidebar
        items={[
          { id: 'rift.test', name: 'Test Ext', publisher: 'rift' }
        ]}
        installedVisible={false}
      />
    )

    expect(screen.queryByRole('button', { name: /Selecionar extensão Test Ext/i })).not.toBeInTheDocument()
  })
})
