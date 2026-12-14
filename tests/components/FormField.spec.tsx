import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

import { FormField } from '#/components/FormField'

describe('FormField', () => {
  it('shows friendly label and mono column name when column names are enabled', () => {
    render(
      <FormField label="Display" columnName="displayid" showColumnNames>
        <input aria-label="Display" />
      </FormField>
    )

    expect(screen.getByText('Display')).toBeInTheDocument()
    expect(screen.getByText('displayid')).toBeInTheDocument()
  })

  it('marks dirty fields with a revert button that exposes the original value', () => {
    const onRevert = vi.fn()
    render(
      <FormField label="Name" dirty originalValue="Old name" onRevert={onRevert}>
        <input aria-label="Name" defaultValue="New name" />
      </FormField>
    )

    const revert = screen.getByRole('button', { name: /Reverter para o valor original.*Original: Old name/ })
    expect(screen.getByText('(alterado)')).toBeInTheDocument()
    fireEvent.click(revert)
    expect(onRevert).toHaveBeenCalledOnce()
  })

  it('shows the default hint for dimmed default values', () => {
    render(
      <FormField label="Quality" isDefaultValue defaultHint="Nenhum">
        <input aria-label="Quality" defaultValue="0" />
      </FormField>
    )

    expect(screen.getByText('Nenhum')).toBeInTheDocument()
    expect(screen.getByLabelText('Quality')).toHaveValue('0')
  })
})
