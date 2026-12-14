import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { Toaster, clearAllToasts, getToastsSnapshot, toast, useSonner } from '#/components/Toaster'

describe('Toaster', () => {
  beforeEach(() => {
    clearAllToasts()
  })

  it('renders toast messages with types and descriptions', async () => {
    render(<Toaster richColors />)

    act(() => {
      toast.success('Salvo com sucesso', { description: 'Registro atualizado.' })
      toast.error('Falha ao conectar', { description: 'Timeout na rede.' })
    })

    expect(await screen.findByText('Salvo com sucesso')).toBeInTheDocument()
    expect(screen.getByText('Registro atualizado.')).toBeInTheDocument()
    expect(await screen.findByText('Falha ao conectar')).toBeInTheDocument()
    expect(screen.getByText('Timeout na rede.')).toBeInTheDocument()

    // eslint-disable-next-line testing-library/no-node-access -- toast items expose state via data attributes
    const errorToast = screen.getByText('Falha ao conectar').closest('[data-sonner-toast]')
    expect(errorToast).toHaveAttribute('data-type', 'error')
    expect(errorToast).toHaveAttribute('data-rich-colors', 'true')
  })

  it('supports action, cancel, and close buttons', async () => {
    const user = userEvent.setup()
    const onAction = vi.fn()
    const onCancel = vi.fn()
    const onDismiss = vi.fn()

    render(<Toaster closeButton />)

    act(() => {
      toast('Confirmar alteracao', {
        action: { label: 'Desfazer', onClick: onAction },
        cancel: { label: 'Ignorar', onClick: onCancel },
        onDismiss
      })
    })

    await user.click(await screen.findByRole('button', { name: 'Desfazer' }))
    expect(onAction).toHaveBeenCalledTimes(1)

    act(() => {
      toast('Outro aviso', {
        cancel: { label: 'Cancelar', onClick: onCancel }
      })
    })

    await user.click(await screen.findByRole('button', { name: 'Cancelar' }))
    expect(onCancel).toHaveBeenCalledTimes(1)

    act(() => {
      toast('Fechar manualmente', { onDismiss })
    })

    await screen.findByText('Fechar manualmente')
    const closeButtons = screen.getAllByRole('button', { name: 'Close toast' })
    await user.click(closeButtons[0])
    expect(onDismiss).toHaveBeenCalledTimes(1)
  })

  it('handles toast.promise for resolved and rejected promises', async () => {
    render(<Toaster />)

    act(() => {
      toast.promise(Promise.resolve('OK'), {
        loading: 'Carregando...',
        success: (val) => `Concluido: ${val}`,
        error: 'Erro inesperado'
      })
    })

    expect(await screen.findByText('Concluido: OK')).toBeInTheDocument()

    act(() => {
      toast.promise(Promise.reject(new Error('boom')), {
        loading: 'Enviando...',
        success: 'Enviado',
        error: 'Falhou ao enviar'
      })
    })

    expect(await screen.findByText('Falhou ao enviar')).toBeInTheDocument()
  })

  it('supports toast.custom, toast.dismiss, and clearAllToasts', async () => {
    render(<Toaster />)

    let id: number | string = ''
    act(() => {
      id = toast.custom(() => <div data-testid="custom-toast">Custom Content</div>)
    })

    expect(await screen.findByTestId('custom-toast')).toBeInTheDocument()
    expect(getToastsSnapshot().length).toBe(1)

    act(() => {
      toast.dismiss(id)
    })

    await waitFor(() => {
      expect(getToastsSnapshot().length).toBe(0)
    })
  })

  it('exposes active toasts via useSonner hook', async () => {
    function Inspector() {
      const { toasts } = useSonner()
      return <span data-testid="count">{toasts.length}</span>
    }

    render(
      <>
        <Toaster />
        <Inspector />
      </>
    )

    expect(screen.getByTestId('count')).toHaveTextContent('0')

    act(() => {
      toast.info('Info 1')
      toast.warning('Warn 2')
    })

    await waitFor(() => {
      expect(screen.getByTestId('count')).toHaveTextContent('2')
    })
  })
})
