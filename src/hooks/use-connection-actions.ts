import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import {
  disconnect,
  getPendingQueriesCount,
  reconnectConnection
} from '#/bridge/connection'
import { flushAllPendingDrafts } from '#/bridge/drafts'
import { toast } from '#/components/Toaster'
import { clearActiveConnection, getConnectionStore } from '#/state/connection'
import { clearAllEditorDirty, isAnyEditorDirty } from '#/state/editor-dirty'

export type DisconnectReason = 'disconnect' | 'switch'

function parsePendingQueriesError(err: unknown): number | null {
  const match = String(err).match(/PENDING_QUERIES:(\d+)/)
  if (!match) return null
  const n = Number(match[1])
  return Number.isFinite(n) && n > 0 ? n : null
}

export function useConnectionActions(options?: {
  onWillLeaveWorkspace?: (reason: DisconnectReason) => void
  onDidLeaveWorkspace?: (reason: DisconnectReason) => void
}) {
  const { t } = useTranslation()
  const [disconnecting, setDisconnecting] = useState(false)
  const [reconnecting, setReconnecting] = useState(false)
  const [pendingReason, setPendingReason] = useState<DisconnectReason | null>(null)
  const [dirtyAlertOpen, setDirtyAlertOpen] = useState(false)
  const [pendingQueriesCount, setPendingQueriesCount] = useState<number | null>(null)

  const finalizeDisconnect = async (reason: DisconnectReason, cancelPending: boolean) => {
    setDisconnecting(true)
    try {
      await flushAllPendingDrafts().catch(() => {})
      options?.onWillLeaveWorkspace?.(reason)
      await disconnect(cancelPending)
      clearAllEditorDirty()
      clearActiveConnection()
      setPendingReason(null)
      setPendingQueriesCount(null)
      toast(
        t(reason === 'switch' ? 'connections.switch.toastTitle' : 'statusBar.disconnectedToast'),
        {
          description: t(
            reason === 'switch'
              ? 'connections.switch.toastDescription'
              : 'statusBar.disconnectedDescription'
          )
        }
      )
      options?.onDidLeaveWorkspace?.(reason)
    } catch (error) {
      const racedCount = parsePendingQueriesError(error)
      if (racedCount !== null && !cancelPending) {
        setPendingQueriesCount(racedCount)
        return
      }
      toast.error(t('statusBar.disconnectError'), {
        description: String(error)
      })
    } finally {
      setDisconnecting(false)
    }
  }

  const proceedAfterDirtyCheck = async (reason: DisconnectReason) => {
    const livePending = Math.max(
      getConnectionStore().inFlightQueries,
      await getPendingQueriesCount()
    )
    if (livePending > 0) {
      setPendingQueriesCount(livePending)
      return
    }
    await finalizeDisconnect(reason, false)
  }

  const beginDisconnectFlow = (reason: DisconnectReason) => {
    setPendingReason(reason)
    if (isAnyEditorDirty()) {
      setDirtyAlertOpen(true)
      return
    }
    void proceedAfterDirtyCheck(reason)
  }

  const confirmDiscardDirty = () => {
    setDirtyAlertOpen(false)
    clearAllEditorDirty()
    const reason = pendingReason ?? 'disconnect'
    void proceedAfterDirtyCheck(reason)
  }

  const cancelDirtyAlert = (open: boolean) => {
    setDirtyAlertOpen(open)
    if (!open) {
      setPendingReason(null)
    }
  }

  const confirmCancelPendingQueries = () => {
    const reason = pendingReason ?? 'disconnect'
    setPendingQueriesCount(null)
    void finalizeDisconnect(reason, true)
  }

  const dismissPendingQueriesAlert = () => {
    setPendingQueriesCount(null)
    setPendingReason(null)
  }

  const triggerReconnect = async () => {
    setReconnecting(true)
    try {
      await reconnectConnection()
    } catch (error) {
      toast.error(t('connections.reconnect.errorToast'), {
        description: String(error)
      })
    } finally {
      setReconnecting(false)
    }
  }

  return {
    disconnecting,
    reconnecting,
    dirtyAlertOpen,
    setDirtyAlertOpen: cancelDirtyAlert,
    confirmDiscardDirty,
    pendingQueriesCount,
    confirmCancelPendingQueries,
    dismissPendingQueriesAlert,
    requestDisconnect: () => beginDisconnectFlow('disconnect'),
    requestSwitchConnection: () => beginDisconnectFlow('switch'),
    triggerReconnect
  }
}
