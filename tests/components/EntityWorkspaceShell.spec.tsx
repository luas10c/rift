import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { EntityWorkspaceShell } from '#/components/EntityEditor/EntityWorkspaceShell'

describe('EntityWorkspaceShell', () => {
  it('below 1440px shows the inspector behind a toggle (drawer mode)', async () => {
    render(
      <EntityWorkspaceShell
        searchLabel="Search"
        inspectorLabel="Inspector"
        searchPanel={<div>search content</div>}
        inspector={<div>inspector content</div>}
      >
        <div>editor content</div>
      </EntityWorkspaceShell>
    )

    expect(screen.getByText('search content')).toBeInTheDocument()
    expect(screen.getByText('editor content')).toBeInTheDocument()
    expect(screen.queryByText('inspector content')).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Inspector' }))
    expect(await screen.findByText('inspector content')).toBeInTheDocument()
  })

  it('at desktop width renders search, editor and inspector with resize handles', () => {
    const originalMatchMedia = window.matchMedia
    window.matchMedia = ((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(() => false)
    })) as typeof window.matchMedia

    try {
      render(
        <EntityWorkspaceShell
          searchLabel="Search"
          inspectorLabel="Inspector"
          searchPanel={<div>search content</div>}
          inspector={<div>inspector content</div>}
        >
          <div>editor content</div>
        </EntityWorkspaceShell>
      )

      expect(screen.getByText('search content')).toBeInTheDocument()
      expect(screen.getByText('editor content')).toBeInTheDocument()
      expect(screen.getByText('inspector content')).toBeInTheDocument()
      expect(screen.getAllByRole('separator')).toHaveLength(2)
    } finally {
      window.matchMedia = originalMatchMedia
    }
  })

  it('renders only the editor when panels are omitted', () => {
    render(
      <EntityWorkspaceShell searchLabel="Search" inspectorLabel="Inspector">
        <div>editor content</div>
      </EntityWorkspaceShell>
    )

    expect(screen.getByText('editor content')).toBeInTheDocument()
    expect(screen.queryByRole('separator')).not.toBeInTheDocument()
  })
})
