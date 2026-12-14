import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { RefreshButton } from '#/components/RefreshButton'

describe('RefreshButton', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it('stays disabled and busy while the refresh promise is pending and for the minimum spin duration', async () => {
    vi.useFakeTimers()
    let resolveRefresh!: () => void
    const onRefresh = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          resolveRefresh = resolve
        })
    )
    render(<RefreshButton aria-label="Atualizar" onRefresh={onRefresh} />)

    const button = screen.getByRole('button', { name: 'Atualizar' })
    expect(button).toBeEnabled()

    fireEvent.click(button)
    expect(onRefresh).toHaveBeenCalledTimes(1)
    expect(button).toBeDisabled()
    expect(button).toHaveAttribute('aria-busy', 'true')

    fireEvent.click(button)
    expect(onRefresh).toHaveBeenCalledTimes(1)

    await act(async () => {
      resolveRefresh()
    })

    // Still busy just before MIN_REFRESHING_MS (1000ms)
    await act(async () => {
      await vi.advanceTimersByTimeAsync(999)
    })
    expect(button).toBeDisabled()
    expect(button).toHaveAttribute('aria-busy', 'true')

    // Re-enabled right at 1000ms
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1)
    })
    expect(button).toBeEnabled()
    expect(button).not.toHaveAttribute('aria-busy', 'true')
  })

  it('is disabled while the external refreshing prop is true', () => {
    const onRefresh = vi.fn()
    render(<RefreshButton aria-label="Atualizar" refreshing onRefresh={onRefresh} />)

    const button = screen.getByRole('button', { name: 'Atualizar' })
    expect(button).toBeDisabled()
    expect(button).toHaveAttribute('aria-busy', 'true')

    fireEvent.click(button)
    expect(onRefresh).not.toHaveBeenCalled()
  })

  it('renders an optional text label next to the icon', () => {
    render(
      <RefreshButton aria-label="Atualizar item" onRefresh={vi.fn()}>
        Atualizar
      </RefreshButton>
    )

    expect(screen.getByRole('button', { name: 'Atualizar item' })).toBeInTheDocument()
    expect(screen.getByText('Atualizar')).toBeInTheDocument()
  })

  it('does not refresh when the click is prevented by the consumer', () => {
    const onRefresh = vi.fn()
    render(
      <RefreshButton
        aria-label="Atualizar"
        onRefresh={onRefresh}
        onClick={(event) => event.preventDefault()}
      />
    )

    fireEvent.click(screen.getByRole('button', { name: 'Atualizar' }))

    expect(onRefresh).not.toHaveBeenCalled()
  })
})
