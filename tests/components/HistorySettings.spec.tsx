import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { HistorySettings } from '#/components/HistorySettings'

const mockHistoryGetSettings = vi.fn()
const mockHistorySetSettings = vi.fn()
const mockHistoryStats = vi.fn()
const mockHistoryExport = vi.fn()
const mockHistoryClear = vi.fn()
const mockLoadAppConfig = vi.fn()

vi.mock('#/bridge/config', () => ({
  loadAppConfig: () => mockLoadAppConfig()
}))

vi.mock('#/bridge/history', () => ({
  historyGetSettings: () => mockHistoryGetSettings(),
  historySetSettings: (...args: unknown[]) => mockHistorySetSettings(...args),
  historyStats: () => mockHistoryStats(),
  historyExport: (...args: unknown[]) => mockHistoryExport(...args),
  historyClear: (...args: unknown[]) => mockHistoryClear(...args),
  listenHistoryChanged: async () => () => {}
}))

const defaultSettings = {
  enabled: true,
  maxRecords: 10_000,
  maxAgeDays: 90,
  maskSensitive: true,
  maxSqlBytes: 102_400,
  recordReadQueries: false
}

describe('HistorySettings', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockLoadAppConfig.mockResolvedValue({})
    mockHistoryGetSettings.mockResolvedValue(defaultSettings)
    mockHistorySetSettings.mockImplementation(async (next) => next)
    mockHistoryStats.mockResolvedValue({
      totalCount: 42,
      favoriteCount: 5,
      fileSizeBytes: 8192,
      dbPath: '/tmp/rift/history.db',
      corruptionWarning: null
    })
    mockHistoryExport.mockResolvedValue(42)
    mockHistoryClear.mockResolvedValue(37)
  })

  it('loads settings/stats and toggles enabled and maskSensitive', async () => {
    const user = userEvent.setup()
    render(<HistorySettings />)

    expect(await screen.findByText('/tmp/rift/history.db')).toBeInTheDocument()
    expect(screen.getByText(/42/)).toBeInTheDocument()
    expect(screen.getByText('Favoritos')).toBeInTheDocument()
    expect(screen.getByText('Tamanho')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Copiar caminho do banco de dados/i })).toBeInTheDocument()

    const enabledBox = screen.getByRole('switch', {
      name: /Registrar histórico de queries|Record query history/i
    })
    await user.click(enabledBox)
    expect(mockHistorySetSettings).toHaveBeenCalledWith({
      ...defaultSettings,
      enabled: false
    })

    const maskBox = screen.getByRole('switch', {
      name: /Mascarar valores sensíveis|Mask sensitive account values/i
    })
    await user.click(maskBox)
    expect(mockHistorySetSettings).toHaveBeenCalledWith({
      ...defaultSettings,
      enabled: false,
      maskSensitive: false
    })
  })

  it('validates retention inputs before saving', async () => {
    const user = userEvent.setup()
    render(<HistorySettings />)
    await screen.findByText('/tmp/rift/history.db')

    expect(screen.getByRole('button', { name: /Salvar retenção|Save retention/i })).toBeDisabled()

    const maxRecordsInput = screen.getByLabelText(/Máximo de registros|Max records/i)
    await user.clear(maxRecordsInput)
    expect(await screen.findByText('Alterações não salvas')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /Salvar retenção|Save retention/i }))
    expect(await screen.findByRole('alert')).toBeInTheDocument()
    expect(mockHistorySetSettings).not.toHaveBeenCalled()

    await user.clear(maxRecordsInput)
    await user.type(maxRecordsInput, '5000')
    await user.click(screen.getByRole('button', { name: /Salvar retenção|Save retention/i }))

    await waitFor(() => {
      expect(mockHistorySetSettings).toHaveBeenCalledWith({
        ...defaultSettings,
        maxRecords: 5000
      })
    })
  })

  it('exports history via native save dialog and clears history keeping favorites', async () => {
    const user = userEvent.setup()
    render(<HistorySettings />)
    await screen.findByText('/tmp/rift/history.db')

    await user.click(screen.getByRole('button', { name: /Exportar CSV|Export CSV/i }))
    await waitFor(() => {
      expect(mockHistoryExport).toHaveBeenCalledWith('csv')
    })

    await user.click(screen.getByRole('button', { name: /Limpar histórico|Clear history/i }))
    const dialog = await screen.findByRole('alertdialog')
    expect(dialog).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /^(Limpar|Clear)$/i }))

    await waitFor(() => {
      expect(mockHistoryClear).toHaveBeenCalledWith(true)
    })
  })

  it('toggles recording of UI search and read SELECT queries', async () => {
    const user = userEvent.setup()
    render(<HistorySettings />)
    await screen.findByText('/tmp/rift/history.db')

    const readQueriesBox = screen.getByRole('switch', {
      name: /Registrar buscas e leituras SELECT|Record UI search and read SELECTs/i
    })
    expect(readQueriesBox).not.toBeChecked()
    await user.click(readQueriesBox)

    expect(mockHistorySetSettings).toHaveBeenCalledWith({
      ...defaultSettings,
      recordReadQueries: true
    })
  })
})
