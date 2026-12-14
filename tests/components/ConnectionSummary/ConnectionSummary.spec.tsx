import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { ConnectionSummary } from '#/components/ConnectionSummary/ConnectionSummary'
import { buildConnectionUrl } from '#/components/ConnectionSummary/connection-summary-url'

const baseProps = {
  name: 'AzerothCore Dev',
  host: '192.168.1.10',
  port: 3306,
  username: 'root',
  database: 'acore_world',
  color: '#20e28e',
  engine: 'azerothcore-335a',
  sshEnabled: false,
  sslEnabled: false,
  dirty: false,
  editingExisting: false
}

describe('buildConnectionUrl', () => {
  it('builds a mysql url without password', () => {
    expect(buildConnectionUrl('root', '127.0.0.1', 3306, 'acore_world')).toBe('mysql://root@127.0.0.1:3306/acore_world')
  })

  it('falls back to 127.0.0.1:3306 and root when blank', () => {
    expect(buildConnectionUrl('', '', '', '')).toBe('mysql://root@127.0.0.1:3306')
  })

  it('encodes special characters', () => {
    expect(buildConnectionUrl('user name', 'h.com', 3306, 'db name')).toBe('mysql://user%20name@h.com:3306/db%20name')
  })
})

describe('ConnectionSummary', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('renders the preview with engine and host:port', () => {
    render(<ConnectionSummary {...baseProps} />)
    expect(screen.getByText('AzerothCore Dev')).toBeInTheDocument()
    expect(screen.getByText('AC 3.3.5a')).toBeInTheDocument()
    // host:port appears both in the subtitle and in the connection-string URL.
    expect(screen.getAllByText(/192\.168\.1\.10:3306/).length).toBeGreaterThan(0)
    expect(screen.getAllByText(/acore_world/).length).toBeGreaterThan(0)
  })

  it('shows engine short label for skyfire and trinitycore', () => {
    const { rerender } = render(<ConnectionSummary {...baseProps} engine="skyfire-548" />)
    expect(screen.getByText('SF 5.4.8')).toBeInTheDocument()
    rerender(<ConnectionSummary {...baseProps} engine="trinitycore-335a" />)
    expect(screen.getByText('TC 3.3.5a')).toBeInTheDocument()
  })

  it('shows SSH and SSL chips when enabled', () => {
    render(<ConnectionSummary {...baseProps} sshEnabled sslEnabled />)
    expect(screen.getByText('SSH')).toBeInTheDocument()
    expect(screen.getByText('SSL')).toBeInTheDocument()
  })

  it('flags unsaved changes', () => {
    render(<ConnectionSummary {...baseProps} dirty />)
    expect(screen.getByText(/não salvas|unsaved/i)).toBeInTheDocument()
  })

  it('copies the connection url to clipboard', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true
    })
    render(<ConnectionSummary {...baseProps} />)
    fireEvent.click(screen.getByRole('button', { name: /copiar|copy/i }))
    expect(writeText).toHaveBeenCalledWith('mysql://root@192.168.1.10:3306/acore_world')
  })
})
