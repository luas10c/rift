import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { i18n } from '#/i18n'

import { FileDropzone } from '#/components/FileDropzone'

describe('FileDropzone', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('en-US')
  })

  it('triggers onBrowse on click and keyboard activation', () => {
    const onBrowse = vi.fn()
    render(
      <FileDropzone
        id="ssh-key"
        label="Private Key"
        hint="Drop key here"
        onBrowse={onBrowse}
      />
    )

    const dropzone = screen.getByRole('button', { name: 'Private Key' })
    fireEvent.click(dropzone)
    fireEvent.keyDown(dropzone, { key: 'Enter' })
    expect(onBrowse).toHaveBeenCalledTimes(2)
  })

  it('forwards dropped file path to onChange and allows clearing when value is set', () => {
    const onChange = vi.fn()
    const onClear = vi.fn()
    const { rerender } = render(
      <FileDropzone
        id="dbc-file"
        label="ItemDisplayInfo.dbc"
        onChange={onChange}
        onClear={onClear}
      />
    )

    const dropzone = screen.getByRole('button', { name: 'ItemDisplayInfo.dbc' })
    const file = new File(['WDBC'], 'ItemDisplayInfo.dbc')
    Object.defineProperty(file, 'path', { value: '/wow/DBFilesClient/ItemDisplayInfo.dbc' })

    fireEvent.drop(dropzone, {
      dataTransfer: { files: [file] }
    })
    expect(onChange).toHaveBeenCalledWith('/wow/DBFilesClient/ItemDisplayInfo.dbc')

    rerender(
      <FileDropzone
        id="dbc-file"
        label="ItemDisplayInfo.dbc"
        value="/wow/DBFilesClient/ItemDisplayInfo.dbc"
        onChange={onChange}
        onClear={onClear}
      />
    )

    expect(screen.getByText('/wow/DBFilesClient/ItemDisplayInfo.dbc')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Clear ItemDisplayInfo.dbc' }))
    expect(onClear).toHaveBeenCalledTimes(1)
  })
})
