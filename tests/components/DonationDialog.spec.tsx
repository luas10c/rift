import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import { getTauriMocks } from '~/mocks/tauri'
import { BUY_ME_A_COFFEE_URL, DISCORD_URL, DonationDialog, GITHUB_URL } from '#/components/DonationDialog'

const tauriMocks = getTauriMocks()

describe('DonationDialog', () => {
  it('renders the donation call to action when open', () => {
    render(<DonationDialog open onOpenChange={vi.fn()} />)

    expect(screen.getByRole('dialog')).toBeInTheDocument()
    expect(screen.getByText('Apoie o projeto')).toBeInTheDocument()
    expect(screen.getByText('Um café mantém o Rift vivo')).toBeInTheDocument()
    expect(screen.getByText('Nos acompanhe')).toBeInTheDocument()
    expect(screen.getByText('Entre na comunidade')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Doar pelo Buy Me a Coffee/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Agora não' })).toBeInTheDocument()
  })

  it('does not render when closed', () => {
    render(<DonationDialog open={false} onOpenChange={vi.fn()} />)

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('opens the Buy Me a Coffee profile with the opener plugin and closes', async () => {
    const user = userEvent.setup()
    const onOpenChange = vi.fn()
    render(<DonationDialog open onOpenChange={onOpenChange} />)

    await user.click(screen.getByRole('button', { name: /Doar pelo Buy Me a Coffee/ }))

    expect(tauriMocks.openUrl).toHaveBeenCalledWith('https://buymeacoffee.com/luas10c')
    expect(BUY_ME_A_COFFEE_URL).toBe('https://buymeacoffee.com/luas10c')
    expect(onOpenChange).toHaveBeenCalledWith(false)
  })

  it('closes without opening the browser from the not-now button', async () => {
    const user = userEvent.setup()
    const onOpenChange = vi.fn()
    render(<DonationDialog open onOpenChange={onOpenChange} />)

    await user.click(screen.getByRole('button', { name: 'Agora não' }))

    expect(tauriMocks.openUrl).not.toHaveBeenCalled()
    expect(onOpenChange).toHaveBeenCalledWith(false)
  })

  it('opens the project GitHub from the icon link below the description', async () => {
    const user = userEvent.setup()
    const onOpenChange = vi.fn()
    render(<DonationDialog open onOpenChange={onOpenChange} />)

    const githubLink = screen.getByRole('link', { name: 'Abrir o GitHub do projeto' })
    expect(githubLink).toHaveAttribute('href', 'https://github.com/luas10c/rift')
    expect(GITHUB_URL).toBe('https://github.com/luas10c/rift')

    await user.click(githubLink)

    expect(tauriMocks.openUrl).toHaveBeenCalledWith('https://github.com/luas10c/rift')
    expect(onOpenChange).not.toHaveBeenCalled()
  })

  it('opens the Rift Discord invite from the community link and keeps the dialog open', async () => {
    const user = userEvent.setup()
    const onOpenChange = vi.fn()
    render(<DonationDialog open onOpenChange={onOpenChange} />)

    const discordLink = screen.getByRole('link', { name: 'Abrir o Discord do Rift' })
    expect(discordLink).toHaveAttribute('href', 'https://discord.gg/HjM4ZJz6KH')
    expect(DISCORD_URL).toBe('https://discord.gg/HjM4ZJz6KH')

    await user.click(discordLink)

    expect(tauriMocks.openUrl).toHaveBeenCalledWith('https://discord.gg/HjM4ZJz6KH')
    expect(onOpenChange).not.toHaveBeenCalled()
  })

  it('keeps the dialog open when opening the browser fails', async () => {
    const user = userEvent.setup()
    const onOpenChange = vi.fn()
    tauriMocks.openUrl.mockRejectedValueOnce(new Error('no browser available'))
    render(<DonationDialog open onOpenChange={onOpenChange} />)

    await user.click(screen.getByRole('button', { name: /Doar pelo Buy Me a Coffee/ }))

    expect(onOpenChange).not.toHaveBeenCalled()
  })
})
