import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { IconPackStatus } from '#/bridge/resources'
import { i18n } from '#/i18n'

const mocks = vi.hoisted(() => ({
  listIconPacks: vi.fn(),
  getTooltipDbcStatus: vi.fn(),
  clearIconPackCache: vi.fn(),
  deleteIconPack: vi.fn(),
  activeConnection: { current: null as { engine: string | null } | null }
}))

vi.mock('#/state/connection', async (importOriginal) => {
  const actual = await importOriginal<typeof import('#/state/connection')>()
  return {
    ...actual,
    useActiveConnection: () => mocks.activeConnection.current
  }
})

vi.mock('#/bridge/resources', async (importOriginal) => {
  const actual = await importOriginal<typeof import('#/bridge/resources')>()
  return {
    ...actual,
    listIconPacks: mocks.listIconPacks,
    getTooltipDbcStatus: mocks.getTooltipDbcStatus,
    clearIconPackCache: mocks.clearIconPackCache,
    deleteIconPack: mocks.deleteIconPack
  }
})

import { IconResources } from '#/components/IconResources/IconResources'
import { computeIconStats } from '#/components/IconResources/LocalIconPacks'

function makePack335(overrides?: Partial<IconPackStatus>): IconPackStatus {
  return {
    build: '12340',
    label: 'Item icons — 3.3.5a (12340) — AzerothCore & TrinityCore',
    engineHint: 'azerothcore-335a,trinitycore-335a',
    imported: false,
    records: 0,
    withIcon: 0,
    distinctIcons: 0,
    downloaded: 0,
    extraIcons: 0,
    bytes: 0,
    dbcBytes: 0,
    updatedAt: null,
    state: 'missing',
    ...overrides
  }
}

function makePack548(overrides?: Partial<IconPackStatus>): IconPackStatus {
  return {
    build: '18414',
    label: 'Item icons — 5.4.8 (18414) — Project SkyFire',
    engineHint: 'skyfire-548',
    imported: false,
    records: 0,
    withIcon: 0,
    distinctIcons: 0,
    downloaded: 0,
    extraIcons: 0,
    bytes: 0,
    dbcBytes: 0,
    updatedAt: null,
    state: 'missing',
    ...overrides
  }
}

describe('IconResources', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('en-US')
    mocks.activeConnection.current = null
    Object.values(mocks).forEach((fn) => {
      if (typeof fn === 'function' && 'mockReset' in fn) fn.mockReset()
    })
    mocks.listIconPacks.mockResolvedValue([makePack335()])
    mocks.getTooltipDbcStatus.mockResolvedValue({
      build: '12340',
      imported: false,
      spellCount: 0,
      enchantmentCount: 0,
      itemSetCount: 0,
      durationCount: 0,
      radiusCount: 0,
      sourceDir: null
    })
  })

  it('caps icon count at 100% and shows extra icons when cache exceeds distinct icons (pt-BR)', async () => {
    await i18n.changeLanguage('pt-BR')
    mocks.listIconPacks.mockResolvedValue([
      makePack335({
        imported: true,
        records: 19400,
        withIcon: 19400,
        distinctIcons: 8963,
        downloaded: 11192,
        extraIcons: undefined,
        bytes: 25 * 1024 * 1024,
        dbcBytes: 10 * 1024 * 1024,
        updatedAt: Date.UTC(2026, 5, 15, 12, 0, 0),
        state: 'ready'
      })
    ])

    const stats = computeIconStats(makePack335({
      imported: true,
      distinctIcons: 8963,
      downloaded: 11192,
      extraIcons: undefined
    }))
    expect(stats).toEqual({
      distinctIcons: 8963,
      matchedIcons: 8963,
      extraIcons: 2229,
      percent: 100
    })

    render(<IconResources />)

    await screen.findByText('8.963 de 8.963 (100%)')
    expect(screen.getByText('+2.229 extras')).toBeInTheDocument()
    const progressbar = screen.getByRole('progressbar', { name: 'Ícones' })
    expect(progressbar).toHaveAttribute('aria-valuenow', '100')
    expect(progressbar).toHaveAttribute('aria-valuemax', '100')
    expect(screen.getByText(/1 de 4 instalados · 35 MB/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Verificar atualizações' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Limpar cache \(liberar 25 MB\)/ })).toBeInTheDocument()
  })

  it('shows empty state when no version is installed and displays all version cards in a grid', async () => {
    render(<IconResources />)

    expect(await screen.findByText('No packs installed')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Classic 1.12.1' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'TBC 2.4.3' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'WotLK 3.3.5a' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'MoP 5.4.8' })).toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: 'Download resources' })).toHaveLength(4)
  })

  it('marks the active connection build as In use on its card without repeating Installed', async () => {
    mocks.activeConnection.current = { engine: 'azerothcore-335a' }
    mocks.listIconPacks.mockResolvedValue([
      makePack335({
        imported: true,
        records: 19400,
        withIcon: 19400,
        distinctIcons: 6200,
        downloaded: 6200,
        bytes: 25 * 1024 * 1024,
        state: 'ready'
      }),
      makePack548({
        imported: true,
        records: 1000,
        withIcon: 1000,
        distinctIcons: 500,
        downloaded: 500,
        bytes: 10 * 1024 * 1024,
        state: 'ready'
      })
    ])

    render(<IconResources />)

    const wotlkCard = await screen.findByRole('article', { name: 'WotLK 3.3.5a' })
    expect(within(wotlkCard).getByText('In use')).toBeInTheDocument()
    expect(within(wotlkCard).queryByText('Installed')).not.toBeInTheDocument()
    expect(within(wotlkCard).getByText('25 MB')).toBeInTheDocument()
  })

  it('shows downloading progress, speed/ETA and cancel button, and handles error retry state', async () => {
    const onCancel = vi.fn()
    const onDownload = vi.fn()

    mocks.listIconPacks.mockResolvedValue([
      makePack335({
        imported: true,
        distinctIcons: 1000,
        downloaded: 500,
        bytes: 5 * 1024 * 1024,
        state: 'imported'
      }),
      makePack548({
        imported: false,
        state: 'missing'
      })
    ])

    render(
      <IconResources
        initialOperations={{
          12340: {
            status: 'downloading',
            progressPercent: 45,
            downloadedItems: 450,
            totalItems: 1000,
            bytesPerSecond: 1024 * 1024,
            etaSeconds: 18
          },
          18414: {
            status: 'error',
            errorMessage: 'Connection timed out while fetching resource pack.'
          }
        }}
        onCancelDownload={onCancel}
        onDownloadBuild={onDownload}
      />
    )

    const wotlkCard = await screen.findByRole('article', { name: 'WotLK 3.3.5a' })
    const progress = within(wotlkCard).getByRole('progressbar', { name: /Downloading resource assets/i })
    expect(progress).toHaveAttribute('aria-valuenow', '45')
    expect(within(wotlkCard).getByText(/1\.0 MB\/s · ~18s remaining/)).toBeInTheDocument()

    fireEvent.click(within(wotlkCard).getByRole('button', { name: 'Cancel' }))
    expect(onCancel).toHaveBeenCalledWith('12340')

    const mopCard = screen.getByRole('article', { name: 'MoP 5.4.8' })
    expect(await within(mopCard).findByRole('alert')).toHaveTextContent('Connection timed out')
    fireEvent.click(within(mopCard).getByRole('button', { name: 'Try again' }))
    expect(onDownload).toHaveBeenCalledWith('18414')
  })

  it('confirms before deleting an imported local icon pack', async () => {
    mocks.listIconPacks
      .mockResolvedValueOnce([
        makePack335({
          imported: true,
          records: 100,
          withIcon: 100,
          distinctIcons: 50,
          downloaded: 50,
          bytes: 1024 * 50,
          state: 'ready'
        })
      ])
      .mockResolvedValueOnce([makePack335()])
    mocks.deleteIconPack.mockResolvedValue(undefined)

    render(<IconResources />)

    await screen.findByText(/50 of 50 \(100%\)/)
    fireEvent.click(screen.getByRole('button', { name: 'Delete pack' }))

    await screen.findByText('Delete icon pack?')
    expect(screen.getByText(/freeing 50 KB/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Remove' }))

    await waitFor(() => {
      expect(mocks.deleteIconPack).toHaveBeenCalledWith('12340')
    })
  })

  it('clears cached icon images while keeping generated resources mapping', async () => {
    mocks.listIconPacks
      .mockResolvedValueOnce([
        makePack335({
          imported: true,
          records: 100,
          withIcon: 100,
          distinctIcons: 50,
          downloaded: 50,
          bytes: 1024 * 50,
          state: 'ready'
        })
      ])
      .mockResolvedValueOnce([
        makePack335({
          imported: true,
          records: 100,
          withIcon: 100,
          distinctIcons: 50,
          downloaded: 0,
          bytes: 0,
          state: 'imported'
        })
      ])
    mocks.clearIconPackCache.mockResolvedValue(undefined)

    render(<IconResources />)

    await screen.findByText(/50 of 50 \(100%\)/)
    fireEvent.click(screen.getByRole('button', { name: /Clear cache \(free 50 KB\)/ }))

    await screen.findByText('Clear icon cache?')
    expect(screen.getByText(/frees 50 KB/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Clear cache' }))

    await waitFor(() => {
      expect(mocks.clearIconPackCache).toHaveBeenCalledWith('12340')
    })

    await screen.findByText(/0 of 50 \(0%\)/)
    const wotlkCard = screen.getByRole('article', { name: 'WotLK 3.3.5a' })
    expect(within(wotlkCard).getByRole('button', { name: 'Download resources' })).toBeInTheDocument()
  })

  it('formats large numbers in pt-BR and warns on non-matching DBC locales', async () => {
    await i18n.changeLanguage('pt-BR')
    mocks.getTooltipDbcStatus.mockImplementation(async (build: string) => (
      build === '12340'
        ? {
            build: '12340',
            imported: true,
            spellCount: 1234567,
            enchantmentCount: 4000,
            itemSetCount: 1250,
            durationCount: 50,
            radiusCount: 25,
            detectedLocales: ['frFR'],
            sourceDir: '/wow/frFR/DBFilesClient'
          }
        : {
            build,
            imported: false,
            spellCount: 0,
            enchantmentCount: 0,
            itemSetCount: 0,
            durationCount: 0,
            radiusCount: 0,
            sourceDir: null
          }
    ))

    render(<IconResources />)

    await screen.findByText('1.234.567')
    expect(screen.getByText('4.000')).toBeInTheDocument()
    expect(screen.getByText('1.250')).toBeInTheDocument()
    expect(screen.getByText('Idiomas no DBC: frFR')).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('frFR')
  })
})
