import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import { SUPPORTED_LANGUAGES } from '#/i18n'
import { LanguagePicker } from '#/components/LanguagePicker'

describe('LanguagePicker', () => {
  it('shows the current language on the trigger', () => {
    render(<LanguagePicker value="pt-BR" onValueChange={() => {}} aria-label="Idioma da interface" />)

    const trigger = screen.getByRole('button', { name: 'Idioma da interface' })
    expect(trigger).toHaveTextContent('Português (Brasil)')
    expect(trigger).toHaveAttribute('aria-haspopup', 'listbox')
    expect(trigger).toHaveAttribute('aria-expanded', 'false')
  })

  it('shows the selected language flag on the trigger', () => {
    render(<LanguagePicker value="pt-BR" onValueChange={() => {}} aria-label="Idioma da interface" />)

    expect(screen.getByTestId('language-flag')).toHaveAttribute('data-flag-tag', 'pt-BR')
  })

  it('shows a flag for each option in the list', async () => {
    const user = userEvent.setup()
    render(<LanguagePicker value="en-US" onValueChange={() => {}} aria-label="Idioma da interface" />)

    await user.click(screen.getByRole('button', { name: 'Idioma da interface' }))

    const mexicoOption = screen.getByRole('option', { name: /Español \(México\)/ })
    expect(within(mexicoOption).getByTestId('language-flag')).toHaveAttribute('data-flag-tag', 'es-MX')
    const spainOption = screen.getByRole('option', { name: /Español \(España\)/ })
    expect(within(spainOption).getByTestId('language-flag')).toHaveAttribute('data-flag-tag', 'es-ES')
  })

  it('lists all supported languages when opened', async () => {
    const user = userEvent.setup()
    render(<LanguagePicker value="en-US" onValueChange={() => {}} aria-label="Idioma da interface" />)

    await user.click(screen.getByRole('button', { name: 'Idioma da interface' }))

    const options = screen.getAllByRole('option')
    // Virtualized: only a window of the supported languages is rendered.
    expect(options.length).toBeLessThan(SUPPORTED_LANGUAGES.length)
    expect(options.length).toBeGreaterThanOrEqual(6)
    expect(screen.getByRole('option', { name: /Português \(Brasil\)/ })).toBeInTheDocument()
    expect(screen.getByRole('option', { name: /Русский/ })).toBeInTheDocument()
    expect(screen.getByRole('option', { name: /Español \(México\)/ })).toBeInTheDocument()
    expect(screen.getByRole('option', { name: /Español \(Argentina\)/ })).toBeInTheDocument()
  })

  it('marks the selected language with aria-selected', async () => {
    const user = userEvent.setup()
    render(<LanguagePicker value="es-MX" onValueChange={() => {}} aria-label="Idioma da interface" />)

    await user.click(screen.getByRole('button', { name: 'Idioma da interface' }))

    expect(screen.getByRole('option', { name: /Español \(México\)/ })).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByRole('option', { name: /Español \(España\)/ })).toHaveAttribute('aria-selected', 'false')
  })

  it('filters the list with the search input', async () => {
    const user = userEvent.setup()
    render(<LanguagePicker value="pt-BR" onValueChange={() => {}} aria-label="Idioma da interface" />)

    await user.click(screen.getByRole('button', { name: 'Idioma da interface' }))
    await user.type(screen.getByRole('searchbox'), 'russ')

    const options = screen.getAllByRole('option')
    expect(options).toHaveLength(1)
    expect(options[0]).toHaveTextContent('Русский')
  })

  it('calls onValueChange and closes when an option is clicked', async () => {
    const user = userEvent.setup()
    const onValueChange = vi.fn()
    render(<LanguagePicker value="pt-BR" onValueChange={onValueChange} aria-label="Idioma da interface" />)

    await user.click(screen.getByRole('button', { name: 'Idioma da interface' }))
    await user.click(screen.getByRole('option', { name: /Русский/ }))

    expect(onValueChange).toHaveBeenCalledWith('ru-RU')
    await waitFor(() => {
      expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
    })
  })

  it('selects the active option with the keyboard', async () => {
    const user = userEvent.setup()
    const onValueChange = vi.fn()
    render(<LanguagePicker value="pt-BR" onValueChange={onValueChange} aria-label="Idioma da interface" />)

    await user.click(screen.getByRole('button', { name: 'Idioma da interface' }))
    const listbox = screen.getByRole('listbox')
    await user.type(listbox, '{ArrowDown}{Enter}')

    expect(onValueChange).toHaveBeenCalledWith('en-US')
  })

  it('virtualizes the list window for long language lists', async () => {
    const user = userEvent.setup()
    const manyLanguages = Array.from({ length: 40 }, (_, index) => ({
      tag: 'pt-BR' as const,
      label: `Idioma ${index}`
    }))
    render(<LanguagePicker value="pt-BR" onValueChange={() => {}} options={manyLanguages} aria-label="Idioma da interface" />)

    await user.click(screen.getByRole('button', { name: 'Idioma da interface' }))

    // 40 options, 6 rows visible + overscan — never renders them all.
    const rendered = screen.getAllByRole('option')
    expect(rendered.length).toBeLessThan(40)
    expect(rendered.length).toBeGreaterThanOrEqual(6)
  })

  it('keeps focus in the search input while filtering and selects via portal', async () => {
    const user = userEvent.setup()
    const onValueChange = vi.fn()
    render(
      <div data-testid="picker-host">
        <LanguagePicker value="en-US" onValueChange={onValueChange} aria-label="Idioma da interface" />
      </div>
    )

    await user.click(screen.getByRole('button', { name: 'Idioma da interface' }))

    const searchbox = screen.getByRole('searchbox')
    expect(searchbox).toHaveFocus()
    expect(within(screen.getByTestId('picker-host')).queryByRole('listbox')).not.toBeInTheDocument()
    expect(screen.getByRole('listbox')).toBeInTheDocument()

    await user.type(searchbox, 'brasil')
    expect(searchbox).toHaveFocus()
    expect(screen.getAllByRole('option')).toHaveLength(1)

    await user.keyboard('{Enter}')
    expect(onValueChange).toHaveBeenCalledWith('pt-BR')
  })

  it('shows an empty state when the filter matches nothing', async () => {
    const user = userEvent.setup()
    render(<LanguagePicker value="pt-BR" onValueChange={() => {}} aria-label="Idioma da interface" />)

    await user.click(screen.getByRole('button', { name: 'Idioma da interface' }))
    await user.type(screen.getByRole('searchbox'), 'zzzzzzz')

    expect(screen.queryAllByRole('option')).toHaveLength(0)
    expect(screen.getByText('Nenhum idioma encontrado')).toBeInTheDocument()
  })
})
