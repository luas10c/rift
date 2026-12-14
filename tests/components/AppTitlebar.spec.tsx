import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import { getTauriMocks } from '~/mocks/tauri'

const tauriMocks = getTauriMocks()

const navigateMock = vi.fn()

vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => navigateMock,
  useRouterState: (options: {
    select: (state: { location: { pathname: string } }) => unknown
  }) => options.select({ location: { pathname: '/' } })
}))

import { AppTitlebar } from '#/components/AppTitlebar'

describe('AppTitlebar Tests', () => {
  it('should render the logo, breadcrumb, menus and window controls', async () => {
    render(<AppTitlebar />)

    expect(screen.getByLabelText('Rift')).toBeInTheDocument()
    expect(screen.getByText('Rift')).toBeInTheDocument()
    expect(screen.getByText('Início')).toBeInTheDocument()
    expect(screen.getByRole('menuitem', { name: 'Arquivo' })).toBeInTheDocument()
    expect(screen.getByRole('menuitem', { name: 'Exibir' })).toBeInTheDocument()
    expect(screen.getByRole('menuitem', { name: 'Ajuda' })).toBeInTheDocument()
    expect(
      await screen.findByRole('button', { name: /Minimizar janela/i })
    ).toBeInTheDocument()
    expect(
      await screen.findByRole('button', { name: /Maximizar janela/i })
    ).toBeInTheDocument()
    expect(
      await screen.findByRole('button', { name: /Fechar janela/i })
    ).toBeInTheDocument()
  })

  it('sits on the titlebar layer, above drawers and dialogs', () => {
    render(<AppTitlebar />)

    const titlebar = screen.getByTestId('app-titlebar')
    expect(titlebar.className).toContain('relative')
    expect(titlebar.className).toContain('z-(--z-titlebar)')
  })

  it('should not show the active connection in the titlebar (it lives in the statusbar)', () => {
    render(<AppTitlebar />)

    expect(screen.queryByTestId('app-titlebar-state')).not.toBeInTheDocument()
  })

  it('should open the file menu with switch connection, disconnect and quit actions', async () => {
    const user = userEvent.setup()

    render(<AppTitlebar />)

    await user.click(screen.getByRole('menuitem', { name: 'Arquivo' }))

    expect(await screen.findByText('Trocar conexão…')).toBeInTheDocument()
    expect(screen.getByText('Desconectar')).toBeInTheDocument()
    expect(screen.getByText('Sair')).toBeInTheDocument()
  })

  it('should invoke onSwitchConnection and onDisconnect from the file menu', async () => {
    const user = userEvent.setup()
    const onSwitchConnection = vi.fn()
    const onDisconnect = vi.fn()

    render(
      <AppTitlebar
        onSwitchConnection={onSwitchConnection}
        onDisconnect={onDisconnect}
      />
    )

    await user.click(screen.getByRole('menuitem', { name: 'Arquivo' }))
    await user.click(await screen.findByText('Trocar conexão…'))
    expect(onSwitchConnection).toHaveBeenCalledTimes(1)

    await user.click(screen.getByRole('menuitem', { name: 'Arquivo' }))
    await user.click(await screen.findByText('Desconectar'))
    expect(onDisconnect).toHaveBeenCalledTimes(1)
  })

  it('should hide file/view menus but keep help in launcher mode', () => {
    render(<AppTitlebar mode="launcher" />)

    expect(screen.queryByRole('menuitem', { name: 'Arquivo' })).not.toBeInTheDocument()
    expect(screen.queryByRole('menuitem', { name: 'Exibir' })).not.toBeInTheDocument()
    expect(screen.getByRole('menuitem', { name: 'Ajuda' })).toBeInTheDocument()
    expect(screen.queryByTestId('launcher-settings-button')).not.toBeInTheDocument()
  })

  it('should exit the app from the file menu', async () => {
    const user = userEvent.setup()

    render(<AppTitlebar />)

    await user.click(screen.getByRole('menuitem', { name: 'Arquivo' }))
    await user.click(await screen.findByText('Sair'))

    expect(tauriMocks.exit).toHaveBeenCalledTimes(1)
  })

  it('should open the view menu with only extensions and fullscreen actions', async () => {
    const user = userEvent.setup()

    render(<AppTitlebar />)

    await user.click(screen.getByRole('menuitem', { name: 'Exibir' }))

    expect(await screen.findByText('Extensões')).toBeInTheDocument()
    expect(screen.getByText('Tela cheia')).toBeInTheDocument()
    expect(screen.queryByText('Criaturas')).not.toBeInTheDocument()
    expect(screen.queryByText('Itens')).not.toBeInTheDocument()
    expect(screen.queryByText('Missões')).not.toBeInTheDocument()
  })

  it('should toggle fullscreen from the view menu', async () => {
    const user = userEvent.setup()
    tauriMocks.currentWindow.isFullscreen.mockResolvedValue(false)

    render(<AppTitlebar />)

    await user.click(screen.getByRole('menuitem', { name: 'Exibir' }))
    await user.click(await screen.findByText('Tela cheia'))

    expect(tauriMocks.currentWindow.setFullscreen).toHaveBeenCalledWith(true)
  })

  it('should navigate to the extensions screen from the view menu', async () => {
    const user = userEvent.setup()

    render(<AppTitlebar />)

    await user.click(screen.getByRole('menuitem', { name: 'Exibir' }))
    await user.click(await screen.findByText('Extensões'))

    expect(navigateMock).toHaveBeenCalledWith({ to: '/extensions' })
  })

  it('should open the about dialog from the help menu', async () => {
    const user = userEvent.setup()

    render(<AppTitlebar />)

    await user.click(screen.getByRole('menuitem', { name: 'Ajuda' }))
    await user.click(await screen.findByText('Sobre o Rift'))

    expect(await screen.findByTestId('about-dialog')).toBeInTheDocument()
  })

  it('should mark the container as a tauri drag region', () => {
    render(<AppTitlebar />)

    expect(screen.getByTestId('app-titlebar')).toHaveAttribute('data-tauri-drag-region')
  })

  it('should minimize the window when clicking the minimize button', async () => {
    const user = userEvent.setup()

    render(<AppTitlebar />)

    await user.click(
      await screen.findByRole('button', { name: /Minimizar janela/i })
    )

    expect(tauriMocks.currentWindow.minimize).toHaveBeenCalledTimes(1)
  })

  it('should close the window when clicking the close button', async () => {
    const user = userEvent.setup()

    render(<AppTitlebar />)

    await user.click(
      await screen.findByRole('button', { name: /Fechar janela/i })
    )

    expect(tauriMocks.currentWindow.close).toHaveBeenCalledTimes(1)
  })

  it('should show the custom window controls on macos (custom titlebar everywhere)', () => {
    tauriMocks.platform.mockReturnValue('macos')

    render(<AppTitlebar />)

    expect(screen.getByTestId('app-titlebar-left')).not.toHaveClass('pl-20')
    expect(
      screen.getByRole('button', { name: /Fechar janela/i })
    ).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: /Minimizar janela/i })
    ).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: /Maximizar janela/i })
    ).toBeInTheDocument()
  })
})
