import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import * as Switch from '#/components/Switch'

describe('Switch', () => {
  it('renders an accessible switch with a default thumb', () => {
    render(<Switch.Root aria-label="Sound" />)

    const root = screen.getByRole('switch', { name: 'Sound' })
    // eslint-disable-next-line testing-library/no-node-access -- thumb has no accessible role
    const thumb = root.querySelector('span')

    expect(root).toHaveAttribute('aria-checked', 'false')
    expect(root).toHaveAttribute('data-state', 'unchecked')
    expect(thumb).toHaveAttribute('data-state', 'unchecked')
  })

  it('supports composition with Switch.Thumb', () => {
    render(
      <Switch.Root aria-label="Sound" checked>
        <Switch.Thumb data-testid="thumb" className="opacity-50" />
      </Switch.Root>
    )

    const root = screen.getByRole('switch', { name: 'Sound' })
    const thumb = screen.getByTestId('thumb')

    expect(root).toHaveAttribute('data-state', 'checked')
    expect(thumb).toHaveAttribute('data-state', 'checked')
    expect(thumb).toHaveClass('opacity-50')
  })

  it('toggles uncontrolled state on click', async () => {
    render(<Switch.Root aria-label="Sound" defaultChecked={false} />)

    const root = screen.getByRole('switch', { name: 'Sound' })

    expect(root).toHaveAttribute('aria-checked', 'false')

    await userEvent.click(root)

    expect(root).toHaveAttribute('aria-checked', 'true')
  })

  it('calls onCheckedChange when controlled', async () => {
    const handleChange = vi.fn()

    render(
      <Switch.Root
        aria-label="Sound"
        checked={false}
        onCheckedChange={handleChange}
      />
    )

    await userEvent.click(screen.getByRole('switch', { name: 'Sound' }))

    expect(handleChange).toHaveBeenCalledWith(true)
  })

  it('toggles with keyboard', async () => {
    render(<Switch.Root aria-label="Sound" />)

    const root = screen.getByRole('switch', { name: 'Sound' })
    root.focus()

    await userEvent.keyboard('[Space]')

    expect(root).toHaveAttribute('aria-checked', 'true')
  })

  it('does not toggle when disabled', async () => {
    const handleChange = vi.fn()

    render(
      <Switch.Root aria-label="Sound" disabled onCheckedChange={handleChange} />
    )

    const root = screen.getByRole('switch', { name: 'Sound' })

    await userEvent.click(root)

    expect(root).toHaveAttribute('aria-disabled', 'true')
    expect(root).toHaveAttribute('tabindex', '-1')
    expect(root).toHaveAttribute('aria-checked', 'false')
    expect(handleChange).not.toHaveBeenCalled()
  })

  it('renders a native input for form submission', () => {
    render(
      <Switch.Root aria-label="Sound" name="sound" value="enabled" checked />
    )

    const input = screen.getByRole('checkbox', { hidden: true })

    expect(input).toHaveAttribute('type', 'checkbox')
    expect(input).toHaveAttribute('value', 'enabled')
    expect(input).toBeChecked()
  })

  it('associates label with the switch id', async () => {
    render(
      <div>
        <Switch.Root id="sound" />
        <Switch.Label htmlFor="sound">Sound</Switch.Label>
      </div>
    )

    const root = screen.getByRole('switch')

    await userEvent.click(screen.getByText('Sound'))

    expect(root).toHaveAttribute('aria-checked', 'true')
  })

  it('supports grouped switches', async () => {
    const handleValueChange = vi.fn()

    render(
      <Switch.Group
        name="features"
        value={['audio']}
        onValueChange={handleValueChange}
      >
        <Switch.Root aria-label="Audio" value="audio" />
        <Switch.Root aria-label="Video" value="video" />
      </Switch.Group>
    )

    expect(screen.getByRole('group', { name: 'features' })).toBeInTheDocument()
    expect(screen.getByRole('switch', { name: 'Audio' })).toHaveAttribute(
      'aria-checked',
      'true'
    )

    await userEvent.click(screen.getByRole('switch', { name: 'Video' }))

    expect(handleValueChange).toHaveBeenCalledWith(['audio', 'video'])
  })
})
