import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { UpdaterSnapshot } from '#/bridge/updater'
import { i18n } from '#/i18n'

import { UpdateAvailableDialog } from '#/components/UpdateAvailableDialog'

function makeSnapshot(overrides?: Partial<UpdaterSnapshot>): UpdaterSnapshot {
  return {
    phase: 'available',
    currentVersion: '0.0.1',
    mode: 'default',
    showReleaseNotes: true,
    autoDownload: false,
    available: {
      version: '0.0.2',
      currentVersion: '0.0.1',
      notes: '## Highlights\n- Safe script link\n- [Click](javascript:alert(1))\n<script>alert("xss")</script>',
      pubDate: '2026-11-27T00:00:00Z'
    },
    downloadedVersion: null,
    progress: null,
    lastCheckedAt: null,
    postponedVersion: null,
    postponedAt: null,
    shouldPromptUser: true,
    upToDate: false,
    manualCheck: false,
    error: null,
    retryAttempt: 0,
    nextRetryAt: null,
    ...overrides
  }
}

describe('UpdateAvailableDialog', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('en-US')
  })

  it('renders available update, sanitizes release notes, and handles Download now & Remind later', () => {
    const onDownloadNow = vi.fn()
    const onRemindLater = vi.fn()
    const onOpenChange = vi.fn()

    render(
      <UpdateAvailableDialog
        open
        snapshot={makeSnapshot()}
        onOpenChange={onOpenChange}
        onDownloadNow={onDownloadNow}
        onRemindLater={onRemindLater}
        onRestartNow={vi.fn()}
        onRestartLater={vi.fn()}
      />
    )

    expect(screen.getByText('New update available')).toBeInTheDocument()
    expect(screen.getByText(/v0\.0\.2.*v0\.0\.1/)).toBeInTheDocument()
    expect(screen.getByText('Highlights')).toBeInTheDocument()
    expect(screen.queryByText(/alert\("xss"\)/)).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Click' })).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Download now' }))
    expect(onDownloadNow).toHaveBeenCalledTimes(1)

    fireEvent.click(screen.getByRole('button', { name: 'Remind me later' }))
    expect(onRemindLater).toHaveBeenCalledTimes(1)

    fireEvent.keyDown(document, { key: 'Escape' })
    expect(onRemindLater).toHaveBeenCalledTimes(2)
    expect(onOpenChange).toHaveBeenCalledWith(false)
  })

  it('displays download progress and allows closing without cancelling', () => {
    const onOpenChange = vi.fn()

    render(
      <UpdateAvailableDialog
        open
        snapshot={makeSnapshot({
          phase: 'downloading',
          progress: {
            version: '0.0.2',
            downloadedBytes: 5 * 1024 * 1024,
            totalBytes: 10 * 1024 * 1024,
            percent: 50
          }
        })}
        onOpenChange={onOpenChange}
        onDownloadNow={vi.fn()}
        onRemindLater={vi.fn()}
        onRestartNow={vi.fn()}
        onRestartLater={vi.fn()}
      />
    )

    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '50')
    expect(screen.getByText('Downloading 50%')).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Continue in background' }))
    expect(onOpenChange).toHaveBeenCalledWith(false)
  })

  it('offers Restart now / Restart later when ready and Retry on error', () => {
    const onRestartNow = vi.fn()
    const onRestartLater = vi.fn()
    const onRetry = vi.fn()

    const { rerender } = render(
      <UpdateAvailableDialog
        open
        snapshot={makeSnapshot({
          phase: 'ready',
          downloadedVersion: '0.0.2'
        })}
        onOpenChange={vi.fn()}
        onDownloadNow={vi.fn()}
        onRemindLater={vi.fn()}
        onRestartNow={onRestartNow}
        onRestartLater={onRestartLater}
        onRetry={onRetry}
      />
    )

    fireEvent.click(screen.getByRole('button', { name: 'Restart now' }))
    expect(onRestartNow).toHaveBeenCalledTimes(1)

    fireEvent.click(screen.getByRole('button', { name: 'Restart later' }))
    expect(onRestartLater).toHaveBeenCalledTimes(1)

    rerender(
      <UpdateAvailableDialog
        open
        snapshot={makeSnapshot({
          phase: 'error',
          error: 'Signature mismatch'
        })}
        onOpenChange={vi.fn()}
        onDownloadNow={vi.fn()}
        onRemindLater={vi.fn()}
        onRestartNow={onRestartNow}
        onRestartLater={onRestartLater}
        onRetry={onRetry}
      />
    )

    expect(screen.getByRole('alert')).toHaveTextContent('Signature mismatch')
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(onRetry).toHaveBeenCalledTimes(1)
  })
})
