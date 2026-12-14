import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import { PasswordField } from '#/components/PasswordField'

describe('PasswordField', () => {
  it('renders a password input by default', () => {
    render(<PasswordField aria-label="Password" defaultValue="secret" />)

    const input = screen.getByLabelText('Password')

    expect(input).toHaveAttribute('type', 'password')
    expect(input).toHaveValue('secret')
    expect(
      screen.getByRole('button', { name: 'Mostrar senha' })
    ).toBeInTheDocument()
  })

  it('toggles visibility from the icon button', async () => {
    render(<PasswordField aria-label="Password" defaultValue="secret" />)

    const input = screen.getByLabelText('Password')
    const button = screen.getByRole('button', { name: 'Mostrar senha' })

    await userEvent.click(button)

    expect(input).toHaveAttribute('type', 'text')
    expect(
      screen.getByRole('button', { name: 'Ocultar senha' })
    ).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Ocultar senha' }))

    expect(input).toHaveAttribute('type', 'password')
  })

  it('does not toggle when disabled', async () => {
    render(
      <PasswordField aria-label="Password" defaultValue="secret" disabled />
    )

    const input = screen.getByLabelText('Password')
    const button = screen.getByRole('button', { name: 'Mostrar senha' })

    expect(button).toBeDisabled()

    await userEvent.click(button)

    expect(input).toHaveAttribute('type', 'password')
  })

  it('forwards ref to the input element', () => {
    const ref = vi.fn()

    render(<PasswordField aria-label="Password" ref={ref} />)

    expect(ref).toHaveBeenCalledWith(expect.any(HTMLInputElement))
  })
})
