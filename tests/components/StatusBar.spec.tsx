import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { i18n } from '#/i18n'

import { StatusBar } from '#/components/StatusBar'

describe('StatusBar', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('en-US')
  })

  it('renders workspace connection selector, popover menu, and localized labels in English', () => {
    const onSwitchConnection = vi.fn()
    const onDisconnect = vi.fn()

    render(
      <StatusBar
        mode="workspace"
        extensionsLoading
        activeConnectionName="AC 3.3.5a"
        activeConnectionHost="127.0.0.1:3306"
        discordStatus={{ enabled: true, connected: false, reconnectEnabled: true }}
        discordRetryInSeconds={5}
        onSwitchConnection={onSwitchConnection}
        onDisconnect={onDisconnect}
      />
    )

    expect(screen.getByText('Loading extensions...')).toBeInTheDocument()
    expect(screen.getByTestId('statusbar-extensions-loading')).toBeInTheDocument()
    const selector = screen.getByTestId('connection-selector')
    expect(selector).toHaveTextContent('Connected:')
    expect(selector).toHaveTextContent('AC 3.3.5a')
    expect(screen.getByText('Reconnecting to Discord in 5s')).toBeInTheDocument()

    fireEvent.click(selector)
    expect(screen.getByRole('menu', { name: 'Connection menu' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('menuitem', { name: /Switch connection/i }))
    expect(onSwitchConnection).toHaveBeenCalledTimes(1)

    fireEvent.click(selector)
    fireEvent.click(screen.getByRole('menuitem', { name: 'Disconnect' }))
    expect(onDisconnect).toHaveBeenCalledTimes(1)
  })

  it('shows the boot loading label at the left of the status bar', () => {
    render(<StatusBar mode="launcher" loadingStatusLabel="Restoring connection..." />)

    expect(screen.getByTestId('statusbar-boot-status')).toHaveTextContent('Restoring connection...')
  })

  it('renders minimal status bar in launcher mode without connection switcher', async () => {
    await i18n.changeLanguage('pt-BR')

    render(
      <StatusBar
        mode="launcher"
        appVersion="0.3.0"
        discordStatus={{ enabled: true, connected: true, reconnectEnabled: true }}
      />
    )

    expect(screen.getByTestId('statusbar-app-version')).toHaveTextContent('v0.3.0')
    expect(screen.getByText('Conectado ao Discord')).toBeInTheDocument()
    expect(screen.queryByTestId('connection-selector')).not.toBeInTheDocument()
  })

  it('renders update ready indicator and invokes handler when clicked', () => {
    const onOpenUpdate = vi.fn()
    render(
      <StatusBar
        mode="launcher"
        activeConnectionName={null}
        updateReadyVersion="0.2.0"
        onOpenUpdate={onOpenUpdate}
      />
    )

    const button = screen.getByTestId('statusbar-update-ready')
    expect(button).toHaveTextContent('Restart to update (0.2.0)')
    fireEvent.click(button)
    expect(onOpenUpdate).toHaveBeenCalledTimes(1)
  })
})
