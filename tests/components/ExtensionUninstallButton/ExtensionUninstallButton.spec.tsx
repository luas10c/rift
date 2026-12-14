import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { i18n } from '#/i18n'
import type { MarketplaceListing } from '#/bridge/extension'

import { ExtensionUninstallButton } from '#/components/ExtensionUninstallButton/ExtensionUninstallButton'

const mockInstallMarketplaceExtension = vi.fn()
const mockFetchExtensionVersions = vi.fn()

vi.mock('#/bridge/extension', () => ({
  installMarketplaceExtension: (...args: unknown[]) => mockInstallMarketplaceExtension(...args),
  fetchExtensionVersions: (...args: unknown[]) => mockFetchExtensionVersions(...args)
}))

function listing(version: string, id = 'acme.tool', releasedAt?: number): MarketplaceListing {
  return {
    id,
    name: 'Acme Tool',
    publisher: 'acme',
    version,
    kind: 'extension',
    releasedAt,
    download: `https://example.com/acme-${version}.zip`
  }
}

async function openVersionSelector(user: ReturnType<typeof userEvent.setup>) {
  const menuTrigger = screen.getByRole('button', { name: /Opções de desinstalação|Uninstall options/i })
  await user.click(menuTrigger)
  const installSpecific = await screen.findByRole('menuitem', {
    name: /Instalar versão específica|Install specific version/i
  })
  await user.click(installSpecific)
  return menuTrigger
}

describe('ExtensionUninstallButton', () => {
  beforeEach(async () => {
    vi.clearAllMocks()
    await i18n.changeLanguage('en-US')
    mockInstallMarketplaceExtension.mockResolvedValue(true)
    mockFetchExtensionVersions.mockResolvedValue([])
  })

  it('opens compact command-palette popover, pre-selects current version, filters, navigates via keyboard/hover, and installs on click/Enter', async () => {
    const user = userEvent.setup()
    const onUninstall = vi.fn()
    const onInstallVersion = vi.fn()
    const onAfterInstallVersion = vi.fn()
    const now = Date.now()

    render(
      <ExtensionUninstallButton
        extensionId="acme.tool"
        extensionName="Acme Tool"
        currentVersion="1.1.0"
        marketplaceListings={[
          listing('1.0.0', 'acme.tool', now - 400 * 86400 * 1000),
          listing('1.2.0', 'acme.tool', now - 15 * 3600 * 1000),
          listing('1.1.0', 'acme.tool', now - 60 * 86400 * 1000),
          listing('9.9.9', 'other.id', now - 3600 * 1000)
        ]}
        onUninstall={onUninstall}
        onInstallVersion={onInstallVersion}
        onAfterInstallVersion={onAfterInstallVersion}
      />
    )

    await user.click(screen.getByRole('button', { name: /^(Desinstalar|Uninstall)$/i }))
    expect(onUninstall).toHaveBeenCalledTimes(1)

    const menuTrigger = await openVersionSelector(user)

    const combobox = await screen.findByRole('combobox', { name: /Select Version to Install/i })
    expect(combobox).toHaveFocus()

    const listbox = screen.getByRole('listbox')
    expect(listbox).toBeInTheDocument()

    const options = screen.getAllByRole('option')
    expect(options).toHaveLength(3)
    expect(options[0]).toHaveTextContent('1.2.0')
    expect(options[1]).toHaveTextContent('1.1.0')
    expect(options[1]).toHaveTextContent('(current)')
    expect(options[2]).toHaveTextContent('1.0.0')
    expect(screen.queryByText('9.9.9')).not.toBeInTheDocument()

    // No per-row Install buttons
    expect(screen.queryByRole('button', { name: /^Install$/i })).not.toBeInTheDocument()

    // Current version is active upon open
    expect(options[1]).toHaveAttribute('aria-selected', 'true')
    expect(options[1]).toHaveAttribute('aria-current', 'true')

    // ArrowUp moves active highlight to 1.2.0
    await user.keyboard('{ArrowUp}')
    expect(options[0]).toHaveAttribute('aria-selected', 'true')

    // Hover syncs active state to 1.0.0
    await user.hover(options[2])
    expect(options[2]).toHaveAttribute('aria-selected', 'true')

    // Real-time search filters down to 1.2.0
    await user.type(combobox, '1.2')
    const filtered = screen.getAllByRole('option')
    expect(filtered).toHaveLength(1)
    expect(filtered[0]).toHaveTextContent('1.2.0')

    // Enter installs active version and closes popover cleanly
    await user.keyboard('{Enter}')

    await waitFor(() => {
      expect(mockInstallMarketplaceExtension).toHaveBeenCalledTimes(1)
    })
    const arg = mockInstallMarketplaceExtension.mock.calls[0][0] as MarketplaceListing
    expect(arg.id).toBe('acme.tool')
    expect(arg.version).toBe('1.2.0')
    await waitFor(() => {
      expect(screen.queryByRole('combobox')).not.toBeInTheDocument()
    })
    expect(onInstallVersion).toHaveBeenCalledWith('1.2.0', true)
    expect(onAfterInstallVersion).toHaveBeenCalledTimes(1)
    await waitFor(() => {
      expect(menuTrigger).toHaveFocus()
    })
  })

  it('closes without reinstalling when selecting the current version or pressing Escape', async () => {
    const user = userEvent.setup()
    render(
      <ExtensionUninstallButton
        extensionId="acme.tool"
        extensionName="Acme Tool"
        currentVersion="1.0.0"
        marketplaceListings={[listing('1.2.0'), listing('1.0.0')]}
        onUninstall={() => {}}
      />
    )

    const menuTrigger = await openVersionSelector(user)
    expect(await screen.findByRole('combobox')).toHaveFocus()

    // Selecting active current version (1.0.0) with Enter closes without reinstalling
    await user.keyboard('{Enter}')
    expect(mockInstallMarketplaceExtension).not.toHaveBeenCalled()
    await waitFor(() => {
      expect(screen.queryByRole('combobox')).not.toBeInTheDocument()
    })
    expect(menuTrigger).toHaveFocus()

    // Reopen and close with Escape
    await openVersionSelector(user)
    expect(await screen.findByRole('combobox')).toHaveFocus()
    await user.keyboard('{Escape}')
    expect(mockInstallMarketplaceExtension).not.toHaveBeenCalled()
    await waitFor(() => {
      expect(screen.queryByRole('combobox')).not.toBeInTheDocument()
    })
    expect(menuTrigger).toHaveFocus()
  })

  it('shows discrete loading, error with retry, and empty states inside the list', async () => {
    const user = userEvent.setup()
    let rejectFetch!: (err: Error) => void
    mockFetchExtensionVersions
      .mockImplementationOnce(() => new Promise((_, reject) => {
        rejectFetch = reject
      }))
      .mockResolvedValueOnce([])

    render(
      <ExtensionUninstallButton
        extensionId="acme.tool"
        extensionName="Acme Tool"
        currentVersion="1.0.0"
        marketplaceListings={[]}
        onUninstall={() => {}}
      />
    )

    await openVersionSelector(user)

    expect(await screen.findByText('Loading versions…')).toBeInTheDocument()

    rejectFetch(new Error('network timeout'))
    expect(await screen.findByText('Could not load versions.')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Try again' }))

    expect(await screen.findByText('No version found')).toBeInTheDocument()
    expect(mockInstallMarketplaceExtension).not.toHaveBeenCalled()
  })
})
