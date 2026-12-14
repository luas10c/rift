import { useEffect, useId, useRef, useState } from 'react'
import { useBlocker } from '@tanstack/react-router'

import { useRegisterDirtyEditor } from '#/state/editor-dirty'

export interface UseNavigationBlockerOptions {
  isDirty: boolean
  onConfirmDiscard?: () => void | Promise<void>
  /**
   * Whether closing the browser tab/app window should trigger `beforeunload`.
   * Template editors leave this false because autosaved drafts persist on disk.
   */
  blockWindowClose?: boolean
}

export function useNavigationBlocker({
  isDirty,
  onConfirmDiscard,
  blockWindowClose = false
}: UseNavigationBlockerOptions) {
  const dirtyId = useId()
  useRegisterDirtyEditor(`nav:${dirtyId}`, isDirty)
  const [openManual, setOpenManual] = useState(false)
  const confirmingRef = useRef(false)
  const isDirtyRef = useRef(isDirty)
  const blockWindowCloseRef = useRef(blockWindowClose)
  const pendingActionRef = useRef<(() => void | Promise<void>) | null>(null)

  useEffect(() => {
    isDirtyRef.current = isDirty
  }, [isDirty])

  useEffect(() => {
    blockWindowCloseRef.current = blockWindowClose
  }, [blockWindowClose])

  const blocker = useBlocker({
    shouldBlockFn: () => isDirtyRef.current,
    withResolver: true,
    enableBeforeUnload: () => blockWindowCloseRef.current && isDirtyRef.current
  })

  const isBlocked = blocker.status === 'blocked'
  const open = isBlocked || openManual

  const confirmDiscard = async () => {
    confirmingRef.current = true
    const pendingAction = pendingActionRef.current
    pendingActionRef.current = null
    setOpenManual(false)
    try {
      await onConfirmDiscard?.()
      isDirtyRef.current = false
      await pendingAction?.()
    } finally {
      if (blocker.status === 'blocked') {
        blocker.proceed?.()
      }
      setTimeout(() => {
        confirmingRef.current = false
      }, 100)
    }
  }

  const cancelDiscard = () => {
    if (confirmingRef.current) return
    pendingActionRef.current = null
    setOpenManual(false)
    if (blocker.status === 'blocked') {
      blocker.reset?.()
    }
  }

  const requestDiscard = (action: () => void | Promise<void>) => {
    if (isDirty) {
      pendingActionRef.current = action
      setOpenManual(true)
    } else {
      void action()
    }
  }

  const setOpen = (nextOpen: boolean) => {
    if (nextOpen) {
      setOpenManual(true)
    } else if (!confirmingRef.current) {
      cancelDiscard()
    }
  }

  return {
    isBlocked,
    open,
    setOpen,
    confirmDiscard,
    cancelDiscard,
    requestDiscard
  }
}
