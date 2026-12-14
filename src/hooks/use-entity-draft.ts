import { useEffect, useEffectEvent, useRef, useState } from 'react'

import { FLUSH_DRAFTS_EVENT, type DraftEntityType } from '#/bridge/drafts'
import {
  computeBaseHash,
  computeFormDiff,
  deleteDraft,
  getDraft,
  isNewEntityDraftId,
  saveDraft,
  type EditorDraftRecord
} from '#/utils/draft-db'

export type DraftSaveStatus = 'idle' | 'saving' | 'saved' | 'error'

export interface AvailableDraftInfo {
  record: EditorDraftRecord
  hasConflict: boolean
}

export interface UseEntityDraftOptions {
  entityType: DraftEntityType
  connectionName: string
  engine: string
  entityId: string | null
  title: string
  sourceTab: string
  form: Record<string, string>
  snapshot: Record<string, string>
  isDirty: boolean
  hasRecord: boolean
  selecting: boolean
  emptyForm: Record<string, string>
  onApplyDraft: (restoredForm: Record<string, string>, sourceTab?: string) => void
  onDiscardApplied?: () => void
  debounceMs?: number
  maxWaitMs?: number
}

export function formatDraftClock(timestamp: number, locale?: string): string {
  try {
    return new Intl.DateTimeFormat(locale || undefined, {
      hour: '2-digit',
      minute: '2-digit'
    }).format(new Date(timestamp))
  } catch {
    const d = new Date(timestamp)
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
  }
}

export function applyDraftPayloadToBaseline(
  draft: EditorDraftRecord,
  currentSnapshot: Record<string, string>,
  emptyForm: Record<string, string>
): Record<string, string> {
  const base = { ...emptyForm, ...currentSnapshot }
  if (draft.changes && Object.keys(draft.changes).length > 0) {
    return { ...base, ...draft.changes }
  }
  if (draft.form && Object.keys(draft.form).length > 0) {
    return { ...base, ...draft.form }
  }
  if (draft.formValues && Object.keys(draft.formValues).length > 0) {
    return { ...base, ...draft.formValues }
  }
  return base
}

export function useEntityDraft({
  entityType,
  connectionName,
  engine,
  entityId,
  title,
  sourceTab,
  form,
  snapshot,
  isDirty,
  hasRecord,
  selecting,
  emptyForm,
  onApplyDraft,
  debounceMs = 700,
  maxWaitMs = 5000
}: UseEntityDraftOptions) {
  const connId = connectionName.trim() || 'default'

  const [draftStatus, setDraftStatus] = useState<DraftSaveStatus>('idle')
  const [lastSavedAt, setLastSavedAt] = useState<number | null>(null)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [hasStoredDraft, setHasStoredDraft] = useState(false)
  const [availableDraft, setAvailableDraft] = useState<AvailableDraftInfo | null>(null)
  const selectionKey = hasRecord && entityId && !selecting ? `${connId}:${entityType}:${entityId}` : null
  const [prevSelectionKey, setPrevSelectionKey] = useState(selectionKey)
  if (prevSelectionKey !== selectionKey) {
    setPrevSelectionKey(selectionKey)
    if (selectionKey === null && availableDraft !== null) setAvailableDraft(null)
  }

  const debounceTimerRef = useRef<number | null>(null)
  const maxWaitTimerRef = useRef<number | null>(null)
  const firstDirtyAtRef = useRef<number | null>(null)
  const dismissedIdsRef = useRef<Set<string>>(new Set())

  const latestRef = useRef({
    entityType,
    connId,
    engine,
    entityId,
    title,
    sourceTab,
    form,
    snapshot,
    isDirty,
    hasRecord,
    selecting,
    hasStoredDraft
  })

  useEffect(() => {
    latestRef.current = {
      entityType,
      connId,
      engine,
      entityId,
      title,
      sourceTab,
      form,
      snapshot,
      isDirty,
      hasRecord,
      selecting,
      hasStoredDraft
    }
  })

  const clearTimers = () => {
    if (debounceTimerRef.current !== null) {
      window.clearTimeout(debounceTimerRef.current)
      debounceTimerRef.current = null
    }
    if (maxWaitTimerRef.current !== null) {
      window.clearTimeout(maxWaitTimerRef.current)
      maxWaitTimerRef.current = null
    }
    firstDirtyAtRef.current = null
  }

  const persistNow = async () => {
    clearTimers()
    const cur = latestRef.current
    if (!cur.hasRecord || !cur.entityId || cur.selecting) return

    const diff = computeFormDiff(cur.snapshot, cur.form)
    const hasDiff = Object.keys(diff).length > 0

    if (!cur.isDirty && !hasDiff) {
      if (cur.hasStoredDraft) {
        try {
          await deleteDraft(cur.connId, cur.engine, cur.entityType, cur.entityId)
          setHasStoredDraft(false)
          setDraftStatus('idle')
        } catch {
          /* ignore delete failures */
        }
      }
      return
    }

    setDraftStatus('saving')
    setSaveError(null)
    const now = Date.now()
    const isNew = isNewEntityDraftId(cur.entityId)
    try {
      await saveDraft({
        id: `${cur.connId}:${cur.engine}:${cur.entityType}:${cur.entityId}`,
        connectionName: cur.connId,
        engine: cur.engine,
        entityKind: cur.entityType,
        entityType: cur.entityType,
        entityId: cur.entityId,
        entry: cur.entityId,
        title: cur.title || cur.entityId,
        sourceTab: cur.sourceTab,
        schemaVersion: 1,
        baseHash: isNew ? null : computeBaseHash(cur.snapshot),
        isNew,
        changes: diff,
        savedAt: now
      })
      setHasStoredDraft(true)
      setLastSavedAt(now)
      setDraftStatus('saved')
    } catch (error) {
      setDraftStatus('error')
      setSaveError(error instanceof Error ? error.message : String(error))
    }
  }

  const clearTimersFromEffect = useEffectEvent(clearTimers)
  const persistNowFromEffect = useEffectEvent(persistNow)

  // Debounced autosave + maxWait guarantee during continuous typing
  useEffect(() => {
    if (!hasRecord || !entityId || selecting) {
      clearTimersFromEffect()
      return undefined
    }

    const diff = computeFormDiff(snapshot, form)
    const hasDiff = Object.keys(diff).length > 0

    if (!isDirty && !hasDiff) {
      clearTimersFromEffect()
      if (hasStoredDraft) {
        void deleteDraft(connId, engine, entityType, entityId)
          .then(() => {
            setHasStoredDraft(false)
            setDraftStatus('idle')
          })
          .catch(() => {})
      }
      return undefined
    }

    if (firstDirtyAtRef.current === null) {
      firstDirtyAtRef.current = Date.now()
    }

    if (debounceTimerRef.current !== null) {
      window.clearTimeout(debounceTimerRef.current)
    }
    debounceTimerRef.current = window.setTimeout(() => {
      void persistNowFromEffect()
    }, debounceMs)

    if (maxWaitTimerRef.current === null) {
      const elapsed = Date.now() - firstDirtyAtRef.current
      const remaining = Math.max(50, maxWaitMs - elapsed)
      maxWaitTimerRef.current = window.setTimeout(() => {
        void persistNowFromEffect()
      }, remaining)
    }

    return () => {
      if (debounceTimerRef.current !== null) {
        window.clearTimeout(debounceTimerRef.current)
        debounceTimerRef.current = null
      }
      if (maxWaitTimerRef.current !== null) {
        window.clearTimeout(maxWaitTimerRef.current)
        maxWaitTimerRef.current = null
      }
    }
  }, [
    connId,
    debounceMs,
    engine,
    entityId,
    entityType,
    form,
    hasRecord,
    hasStoredDraft,
    isDirty,
    maxWaitMs,
    selecting,
    snapshot
  ])

  // Check drafts.db whenever the selected entity settles and is clean
  useEffect(() => {
    if (!hasRecord || !entityId || selecting) {
      return undefined
    }
    let cancelled = false
    const checkKey = `${connId}:${entityType}:${entityId}`
    if (dismissedIdsRef.current.has(checkKey)) {
      return undefined
    }

    void getDraft(connId, engine, entityType, entityId)
      .then((found) => {
        if (cancelled) return
        if (!found) {
          setHasStoredDraft(false)
          setAvailableDraft(null)
          return
        }
        const changeCount = Object.keys(found.changes ?? found.form ?? found.formValues ?? {}).length
        if (changeCount === 0 && !found.isNew) {
          setHasStoredDraft(false)
          setAvailableDraft(null)
          return
        }
        setHasStoredDraft(true)
        setLastSavedAt(found.savedAt)
        const currentHash = isNewEntityDraftId(entityId) ? null : computeBaseHash(snapshot)
        const hasConflict = Boolean(
          !found.isNew
          && found.baseHash
          && currentHash
          && found.baseHash !== currentHash
        )
        if (!latestRef.current.isDirty) {
          setAvailableDraft({ record: found, hasConflict })
        }
      })
      .catch(() => {})

    return () => {
      cancelled = true
    }
  }, [connId, engine, entityId, entityType, hasRecord, selecting, snapshot])

  // Immediate flush on blur, hidden visibility, global flush event, or unmount cleanup timers
  useEffect(() => {
    const handleVisibility = () => {
      if (document.visibilityState === 'hidden' && latestRef.current.isDirty) {
        void persistNowFromEffect()
      }
    }
    const handleBlur = () => {
      if (latestRef.current.isDirty) {
        void persistNowFromEffect()
      }
    }
    const handleGlobalFlush = (ev: Event) => {
      const custom = ev as CustomEvent<{ register?: (p: Promise<unknown>) => void }>
      if (latestRef.current.isDirty) {
        const p = persistNowFromEffect()
        custom.detail?.register?.(p)
      }
    }

    document.addEventListener('visibilitychange', handleVisibility)
    window.addEventListener('blur', handleBlur)
    window.addEventListener(FLUSH_DRAFTS_EVENT, handleGlobalFlush)

    return () => {
      document.removeEventListener('visibilitychange', handleVisibility)
      window.removeEventListener('blur', handleBlur)
      window.removeEventListener(FLUSH_DRAFTS_EVENT, handleGlobalFlush)
      clearTimersFromEffect()
    }
  }, [])

  const restoreAvailableDraft = () => {
    if (!availableDraft) return
    const nextForm = applyDraftPayloadToBaseline(
      availableDraft.record,
      snapshot,
      emptyForm
    )
    const tab = availableDraft.record.sourceTab
    setAvailableDraft(null)
    onApplyDraft(nextForm, tab || undefined)
  }

  const removeCurrentDraft = async () => {
    clearTimers()
    const targetId = latestRef.current.entityId
    if (targetId) {
      dismissedIdsRef.current.delete(`${connId}:${entityType}:${targetId}`)
      try {
        await deleteDraft(connId, engine, entityType, targetId)
      } catch {
        /* ignore */
      }
    }
    setAvailableDraft(null)
    setHasStoredDraft(false)
    setDraftStatus('idle')
    setSaveError(null)
  }

  const dismissPromptOnly = () => {
    if (entityId) {
      dismissedIdsRef.current.add(`${connId}:${entityType}:${entityId}`)
    }
    setAvailableDraft(null)
  }

  return {
    draftStatus,
    lastSavedAt,
    saveError,
    hasStoredDraft,
    availableDraft,
    flushNow: persistNow,
    restoreAvailableDraft,
    removeCurrentDraft,
    dismissPromptOnly
  }
}
