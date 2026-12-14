import { useCallback, useEffect, useEffectEvent, useRef, useState } from 'react'
import { useHotkeys } from '@tanstack/react-hotkeys'
import { useTranslation } from 'react-i18next'

import type { DraftEntityType } from '#/bridge/drafts'
import type { EditorDraftActionsProps } from '#/components/EditorDraftActions'
import { toast } from '#/components/Toaster'
import { appHotkeys } from '#/hotkeys'
import {
  applyDraftPayloadToBaseline,
  useEntityDraft
} from '#/hooks/use-entity-draft'
import { useNavigationBlocker } from '#/hooks/use-navigation-blocker'
import {
  consumeDraftRestore,
  consumeNewEntity,
  usePendingDraftRestore,
  usePendingNewEntity
} from '#/state/entity-requests'
import { recordRecentOpen } from '#/state/entity-recents'
import {
  clearDiscordEditorEntity,
  setDiscordEditorEntity
} from '#/state/discord-activity'
import { formIdKeyForType } from '#/utils/explorer-entity-types'
import {
  clearEntitySubTabDirty,
  useSubTabDirtyCount
} from '#/state/editor-dirty'
import {
  clearActiveSession,
  computeFormDiff,
  createNewEntityTempId,
  getActiveSession,
  getDraft,
  isNewEntityDraftId,
  normalizeDraftEntityType,
  type EditorDraftRecord
} from '#/utils/draft-db'
import { changedFormKeys } from '#/utils/update-sql'

export interface UseEntityEditorLifecycleOptions {
  entityType: DraftEntityType
  connectionName: string
  engine: string
  selectedId: number | null
  hasRecord: boolean
  title: string
  sourceTab: string
  form: Record<string, string>
  snapshot: Record<string, string>
  emptyForm: Record<string, string>
  selecting: boolean
  onApplyDraftForm: (
    nextForm: Record<string, string>,
    sourceTab?: string
  ) => void
  onStartNewDraftFromRecord?: (
    draft: EditorDraftRecord,
    nextForm: Record<string, string>
  ) => void
  onRevertToSnapshot: () => void
  onClearUnsavedNew: () => void
  onSelectExistingId: (id: number) => Promise<void>
}

export function useEntityEditorLifecycle({
  entityType,
  connectionName,
  engine,
  selectedId,
  hasRecord,
  title,
  sourceTab,
  form,
  snapshot,
  emptyForm,
  selecting,
  onApplyDraftForm,
  onStartNewDraftFromRecord,
  onRevertToSnapshot,
  onClearUnsavedNew,
  onSelectExistingId
}: UseEntityEditorLifecycleOptions) {
  const { t } = useTranslation()
  const [newTempId, setNewTempId] = useState<string | null>(null)
  const [discardNonce, setDiscardNonce] = useState(0)
  const [autoApplyTargetId, setAutoApplyTargetId] = useState<string | null>(
    null
  )
  const [savedDraftSignature, setSavedDraftSignature] = useState<string | null>(null)
  const sessionCheckedRef = useRef(false)

  const connId = connectionName.trim() || 'default'
  const isUnsavedDuplicate = selectedId === null && hasRecord
  const activeEntityId
    = selectedId !== null
      ? String(selectedId)
      : isUnsavedDuplicate
        ? (newTempId ?? null)
        : null

  // Ensure every unsaved new/duplicated entity gets a stable temporary UUID
  if (isUnsavedDuplicate && !newTempId) {
    setNewTempId(createNewEntityTempId())
  } else if (!isUnsavedDuplicate && newTempId) {
    setNewTempId(null)
  }

  const formDirtyCount = changedFormKeys(snapshot, form).length
  const subTabDirtyCount = useSubTabDirtyCount(entityType)
  const dirtyCount = formDirtyCount + subTabDirtyCount
  const hasRealEdits = dirtyCount > 0 || isUnsavedDuplicate

  const draft = useEntityDraft({
    entityType,
    connectionName: connId,
    engine,
    entityId: activeEntityId,
    title,
    sourceTab,
    form,
    snapshot,
    isDirty: dirtyCount > 0,
    hasRecord,
    selecting,
    emptyForm,
    onApplyDraft: onApplyDraftForm
  })

  // --- Undo/redo history over form edits (app hotkeys editUndo/editRedo,
  // rebindable on the Keyboard Shortcuts page; defaults Mod+Z / Mod+Shift+Z).
  // Programmatic loads/saves/discards reset the history: they are detected by
  // snapshot, active entity, or discard nonce changes in the tracking effect.
  const undoStackRef = useRef<Array<Record<string, string>>>([])
  const redoStackRef = useRef<Array<Record<string, string>>>([])
  const lastFormRef = useRef<Record<string, string>>({ ...form })
  const lastEditRef = useRef<{ key: string, at: number } | null>(null)
  const applyingHistoryRef = useRef(false)
  const prevSnapshotRef = useRef(snapshot)
  const prevEntityKeyRef = useRef('')
  const prevDiscardNonceRef = useRef(discardNonce)
  const [historyCounts, setHistoryCounts] = useState({ undo: 0, redo: 0 })

  const syncHistoryCounts = useCallback(() => {
    setHistoryCounts({
      undo: undoStackRef.current.length,
      redo: redoStackRef.current.length
    })
  }, [])

  const clearHistory = useCallback(() => {
    undoStackRef.current = []
    redoStackRef.current = []
    lastEditRef.current = null
    syncHistoryCounts()
  }, [syncHistoryCounts])

  useEffect(() => {
    const entityKey = `${connId}:${entityType}:${activeEntityId ?? ''}`
    const resetSignal = prevEntityKeyRef.current !== entityKey
      || prevSnapshotRef.current !== snapshot
      || prevDiscardNonceRef.current !== discardNonce
    prevEntityKeyRef.current = entityKey
    prevSnapshotRef.current = snapshot
    prevDiscardNonceRef.current = discardNonce

    if (resetSignal) {
      clearHistory()
      lastFormRef.current = { ...form }
      return
    }
    if (applyingHistoryRef.current) {
      // Undo/redo just applied a form; don't record it as a new edit.
      applyingHistoryRef.current = false
      lastFormRef.current = { ...form }
      return
    }

    const prevForm = lastFormRef.current
    if (prevForm === form) return
    const changedKeys = [...new Set([...Object.keys(prevForm), ...Object.keys(form)])]
      .filter((key) => (prevForm[key] ?? '') !== (form[key] ?? ''))
    if (changedKeys.length === 0) {
      lastFormRef.current = { ...form }
      return
    }

    // Coalesce a burst of edits to the same field (typing, toggling flags)
    // into a single history step.
    const now = Date.now()
    const lastEdit = lastEditRef.current
    const coalesce = changedKeys.length === 1
      && lastEdit?.key === changedKeys[0]
      && now - lastEdit.at < 800
    if (!coalesce) {
      undoStackRef.current = [
        ...undoStackRef.current.slice(-99),
        { ...prevForm }
      ]
      redoStackRef.current = []
    }
    lastEditRef.current = {
      key: changedKeys.length === 1 ? changedKeys[0] : '',
      at: now
    }
    lastFormRef.current = { ...form }
    syncHistoryCounts()
  }, [activeEntityId, clearHistory, connId, discardNonce, entityType, form, snapshot, syncHistoryCounts])

  const runUndo = (): boolean => {
    const target = undoStackRef.current[undoStackRef.current.length - 1]
    if (!target) return false
    undoStackRef.current = undoStackRef.current.slice(0, -1)
    redoStackRef.current = [...redoStackRef.current, { ...form }]
    applyingHistoryRef.current = true
    lastEditRef.current = null
    onApplyDraftForm({ ...target })
    syncHistoryCounts()
    return true
  }

  const runRedo = (): boolean => {
    const target = redoStackRef.current[redoStackRef.current.length - 1]
    if (!target) return false
    redoStackRef.current = redoStackRef.current.slice(0, -1)
    undoStackRef.current = [...undoStackRef.current, { ...form }]
    applyingHistoryRef.current = true
    lastEditRef.current = null
    onApplyDraftForm({ ...target })
    syncHistoryCounts()
    return true
  }

  useHotkeys([
    {
      hotkey: appHotkeys.editUndo,
      callback: (event) => {
        const target = event.target
        const inSearchField = target instanceof HTMLElement
          && (target.id.startsWith('search-')
            || target.closest('[data-testid="entity-search-panel"]') !== null)
        if (!inSearchField) runUndo()
      },
      options: { enabled: historyCounts.undo > 0 }
    },
    {
      hotkey: appHotkeys.editRedo,
      callback: (event) => {
        const target = event.target
        const inSearchField = target instanceof HTMLElement
          && (target.id.startsWith('search-')
            || target.closest('[data-testid="entity-search-panel"]') !== null)
        if (!inSearchField) runRedo()
      },
      options: { enabled: historyCounts.redo > 0 }
    }
  ])

  const currentEditSignature = activeEntityId && hasRealEdits
    ? `${activeEntityId}:${subTabDirtyCount}:${JSON.stringify(computeFormDiff(snapshot, form))}`
    : null
  const isSavedAsDraft = currentEditSignature !== null && savedDraftSignature === currentEditSignature
  const shouldBlockNavigation = (hasRealEdits && !isSavedAsDraft) || draft.availableDraft !== null

  const confirmDiscardCallback = async () => {
    clearHistory()
    clearEntitySubTabDirty(entityType)
    setDiscardNonce((n) => n + 1)
    setSavedDraftSignature(null)
    await draft.removeCurrentDraft()
    setAutoApplyTargetId(null)
    if (isUnsavedDuplicate) {
      setNewTempId(null)
      onClearUnsavedNew()
    } else {
      onRevertToSnapshot()
    }
  }

  const saveDraftNow = async () => {
    await draft.flushNow()
    setSavedDraftSignature(currentEditSignature)
    toast.success(t('common.unsavedChanges.savedDraft'), {
      description: t('common.unsavedChanges.savedDraftDescription')
    })
  }

  const navBlocker = useNavigationBlocker({
    isDirty: shouldBlockNavigation,
    blockWindowClose: false,
    onConfirmDiscard: confirmDiscardCallback
  })

  // Handle startup / dialog restore requests queued from MainLayout
  const pendingRestoreRequest = usePendingDraftRestore(entityType)

  const triggerRestoreForId = async (targetConn: string, targetId: string) => {
    if (isNewEntityDraftId(targetId)) {
      const stored = await getDraft(
        targetConn || connId,
        engine,
        entityType,
        targetId
      )
      if (!stored) return
      setNewTempId(targetId)
      const restored = applyDraftPayloadToBaseline(
        stored,
        emptyForm,
        emptyForm
      )
      if (onStartNewDraftFromRecord) {
        onStartNewDraftFromRecord(stored, restored)
      } else {
        onApplyDraftForm(restored, stored.sourceTab || undefined)
      }
      return
    }

    const numId = Number(targetId)
    if (!Number.isFinite(numId) || numId <= 0) return
    setAutoApplyTargetId(String(numId))
    await onSelectExistingId(numId)
  }

  const triggerRestoreForIdFromEffect = useEffectEvent(triggerRestoreForId)

  useEffect(() => {
    if (!pendingRestoreRequest) return
    const req = consumeDraftRestore(entityType)
    if (!req) return
    void triggerRestoreForIdFromEffect(req.connectionName, req.entityId)
  }, [entityType, pendingRestoreRequest])

  // "Criar novo" requests queued from the Explorer with a suggested next free id.
  const pendingNewRequest = usePendingNewEntity(entityType)

  const onClearUnsavedNewFromEffect = useEffectEvent(onClearUnsavedNew)
  const onApplyDraftFormFromEffect = useEffectEvent(onApplyDraftForm)

  useEffect(() => {
    if (!pendingNewRequest) return
    const req = consumeNewEntity(entityType)
    if (!req) return
    clearEntitySubTabDirty(entityType)
    // eslint-disable-next-line @eslint-react/set-state-in-effect -- consumes the queued Explorer "new" request; side effects are the point
    setDiscardNonce((n) => n + 1)
    // eslint-disable-next-line @eslint-react/set-state-in-effect -- same queued-request consumption as above
    setAutoApplyTargetId(null)
    onClearUnsavedNewFromEffect()
    const idKey = formIdKeyForType(entityType)
    onApplyDraftFormFromEffect({
      ...emptyForm,
      [idKey]: req.suggestedId ?? ''
    })
  }, [entityType, pendingNewRequest, emptyForm])

  // Track recently opened entities for the Explorer "Abertos recentemente" list.
  // Use committed `snapshot` values once loading finishes (`!selecting`) so an
  // initial EMPTY_FORM frame (where `quality` defaults to `'0'`) never
  // overwrites the real item quality before the DB row arrives.
  const snapshotName
    = snapshot['name']
      ?? snapshot['Name']
      ?? snapshot['logtitle']
      ?? snapshot['LogTitle']
      ?? ''
  const titleRef = useRef(title)
  titleRef.current = title
  const committedTitle
    = snapshotName.trim() !== '' ? snapshotName : titleRef.current
  const snapshotDisplayIdRaw
    = snapshot['displayid'] ?? snapshot['displayId'] ?? null
  const committedDisplayId
    = snapshotDisplayIdRaw !== null
      && snapshotDisplayIdRaw !== ''
      && Number.isFinite(Number(snapshotDisplayIdRaw))
      ? Number(snapshotDisplayIdRaw)
      : null
  const snapshotQualityRaw = snapshot['quality'] ?? snapshot['Quality'] ?? null
  const hasLoadedItemSnapshot
    = entityType !== 'item'
      || snapshotName.trim() !== ''
      || (snapshot['displayid'] ?? snapshot['displayId'] ?? '').trim() !== ''
  const committedQuality
    = hasLoadedItemSnapshot
      && snapshotQualityRaw !== null
      && String(snapshotQualityRaw).trim() !== ''
      ? String(snapshotQualityRaw).trim()
      : null

  useEffect(() => {
    if (selectedId === null || !hasRecord || selecting) return
    recordRecentOpen({
      connectionName: connId,
      entityType,
      entityId: String(selectedId),
      title: committedTitle,
      displayId: entityType === 'item' ? committedDisplayId : null,
      quality: entityType === 'item' ? committedQuality : null
    })
  }, [
    connId,
    entityType,
    selectedId,
    hasRecord,
    selecting,
    committedTitle,
    committedDisplayId,
    committedQuality
  ])

  useEffect(() => {
    if (selecting) return
    if (!hasRecord) {
      clearDiscordEditorEntity(entityType)
      return
    }
    const cleanTitle = committedTitle.trim() || title.trim()
    setDiscordEditorEntity({
      entityType,
      entityId: selectedId !== null ? String(selectedId) : null,
      entityName: cleanTitle !== '' ? cleanTitle : null,
      isNewEntity: isUnsavedDuplicate
    })
  }, [entityType, selectedId, hasRecord, selecting, committedTitle, title, isUnsavedDuplicate])

  useEffect(() => {
    return () => {
      clearDiscordEditorEntity(entityType)
    }
  }, [entityType])

  // Restore active crash-recovery session if set (supports seamless reopen restore)
  useEffect(() => {
    if (sessionCheckedRef.current) return
    sessionCheckedRef.current = true
    void getActiveSession()
      .then((session) => {
        if (!session) return
        const kind = normalizeDraftEntityType(
          session.entityType ?? session.entityKind ?? ''
        )
        const entry = String(session.entry ?? session.entityId ?? '').trim()
        if (!session.entityType && !session.entityKind) return
        if (kind !== entityType || !entry) return
        void clearActiveSession()
        void triggerRestoreForIdFromEffect(session.connectionName || connId, entry)
      })
      .catch(() => {})
  }, [connId, entityType])

  const restoreAvailableDraftFromEffect = useEffectEvent(draft.restoreAvailableDraft)

  // Auto-apply draft once the requested target entity finishes loading
  useEffect(() => {
    if (
      autoApplyTargetId
      && draft.availableDraft
      && String(
        draft.availableDraft.record.entityId
        ?? draft.availableDraft.record.entry
        ?? ''
      ) === autoApplyTargetId
    ) {
      // eslint-disable-next-line @eslint-react/set-state-in-effect -- consumes the auto-apply handshake once the draft is available
      setAutoApplyTargetId(null)
      restoreAvailableDraftFromEffect()
    }
  }, [autoApplyTargetId, draft.availableDraft])

  const beginDuplicateSession = () => {
    clearEntitySubTabDirty(entityType)
    setDiscardNonce((n) => n + 1)
    setNewTempId(createNewEntityTempId())
  }

  const handleServerSaved = async () => {
    clearHistory()
    clearEntitySubTabDirty(entityType)
    await draft.removeCurrentDraft()
    setNewTempId(null)
  }

  const flushBeforeEntitySwitch = async () => {
    if (dirtyCount > 0) {
      await draft.flushNow()
    }
  }

  const draftActions: EditorDraftActionsProps = {
    dirtyCount,
    hasDraft: draft.hasStoredDraft || draft.availableDraft !== null,
    isUnsavedDuplicate,
    canRestoreDraft: draft.availableDraft !== null && dirtyCount === 0,
    draftStatus: draft.draftStatus,
    lastSavedAt: draft.lastSavedAt,
    draftError: draft.saveError,
    onRestoreDraft: draft.restoreAvailableDraft,
    onSaveDraft: (dirtyCount > 0 || isUnsavedDuplicate) ? () => void saveDraftNow() : undefined,
    onDiscardChanges: () => navBlocker.requestDiscard(async () => {})
  }

  return {
    dirtyCount,
    isDirty: dirtyCount > 0,
    isUnsavedDuplicate,
    activeEntityId,
    discardNonce,
    availableDraft: draft.availableDraft,
    restoreAvailableDraft: draft.restoreAvailableDraft,
    dismissAvailableDraft: draft.removeCurrentDraft,
    saveDraftNow,
    draftActions,
    navBlocker,
    beginDuplicateSession,
    handleServerSaved,
    flushBeforeEntitySwitch,
    canUndo: historyCounts.undo > 0,
    canRedo: historyCounts.redo > 0,
    undo: runUndo,
    redo: runRedo
  }
}
