import { useSyncExternalStore } from 'react'

export type ConfirmDialogRequest = {
  title: string
  description: string
  confirmLabel: string
  cancelLabel?: string
  danger?: boolean
  /** Production environments get the warning treatment in the dialog. */
  production?: boolean
}

type PendingConfirm = {
  request: ConfirmDialogRequest
  resolve: (confirmed: boolean) => void
}

let current: PendingConfirm | null = null
const listeners = new Set<() => void>()

function emitChange() {
  for (const listener of listeners) listener()
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function confirmAction(request: ConfirmDialogRequest): Promise<boolean> {
  if (current) current.resolve(false)
  return new Promise<boolean>((resolve) => {
    current = { request, resolve }
    emitChange()
  })
}

export function resolveConfirmAction(confirmed: boolean): void {
  if (!current) return
  const pending = current
  current = null
  emitChange()
  pending.resolve(confirmed)
}

export function useConfirmRequest(): ConfirmDialogRequest | null {
  return useSyncExternalStore(
    subscribe,
    () => current?.request ?? null,
    () => null
  )
}
