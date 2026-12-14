import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { AlertDialog } from '#/components/AlertDialog'
import { Button } from '#/components/Button'
import { Dialog } from '#/components/Dialog'
import { ReactComponent as TrashIcon } from '#/assets/trash.svg'
import { ReactComponent as WarningIcon } from '#/assets/warning.svg'
import { Scrollable } from '#/components/Scrollable'
import { formatDraftClock, type AvailableDraftInfo } from '#/hooks/use-entity-draft'
import { isNewEntityDraftId, normalizeDraftEntityType, type EditorDraftRecord } from '#/utils/draft-db'

export function InlineDraftRecoveryBanner({
  availableDraft,
  onRestore,
  onDiscard
}: {
  availableDraft: AvailableDraftInfo | null
  onRestore: () => void
  onDiscard: () => void
}) {
  const { t, i18n } = useTranslation()
  if (!availableDraft) return null

  const { record, hasConflict } = availableDraft
  const time = formatDraftClock(record.savedAt, i18n.language)

  return (
    <div
      role="region"
      aria-label={t('common.unsavedChanges.inlineBannerLabel')}
      className="mx-4 mt-3 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-500/45 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-100"
    >
      <div className="flex min-w-0 flex-col gap-0.5">
        <div className="flex flex-wrap items-center gap-2">
          <WarningIcon className="size-4 shrink-0 text-amber-400" />
          <span className="font-medium">
            {t('common.unsavedChanges.inlineDraftAvailable', { time })}
          </span>
        </div>
        {hasConflict && (
          <span className="pl-6 text-[11.5px] font-medium text-amber-300">
            {t('common.unsavedChanges.conflictWarning')}
          </span>
        )}
      </div>

      <div className="flex shrink-0 items-center gap-2">
        <Button type="button" size="sm" variant="primary" onClick={onRestore}>
          {hasConflict
            ? t('common.unsavedChanges.restoreAnyway')
            : t('common.unsavedChanges.restoreAction')}
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={onDiscard}>
          {t('common.unsavedChanges.discardAction')}
        </Button>
      </div>
    </div>
  )
}

export interface DraftRecoveryDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  drafts: EditorDraftRecord[]
  activeConnectionName: string | null
  savedConnectionNames: string[]
  onRestoreDraft: (draft: EditorDraftRecord) => void | Promise<void>
  onDiscardDraft: (draft: EditorDraftRecord) => void | Promise<void>
  onDiscardAll: () => void | Promise<void>
}

export function DraftRecoveryDialog({
  open,
  onOpenChange,
  drafts,
  activeConnectionName,
  savedConnectionNames,
  onRestoreDraft,
  onDiscardDraft,
  onDiscardAll
}: DraftRecoveryDialogProps) {
  const { t, i18n } = useTranslation()
  const [confirmDiscardTarget, setConfirmDiscardTarget] = useState<EditorDraftRecord | 'all' | null>(null)
  const [busy, setBusy] = useState(false)

  const handleConfirmDiscard = async () => {
    const target = confirmDiscardTarget
    setConfirmDiscardTarget(null)
    if (!target) return
    setBusy(true)
    try {
      if (target === 'all') {
        await onDiscardAll()
      } else {
        await onDiscardDraft(target)
      }
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <Dialog.Root open={open} onOpenChange={onOpenChange}>
        <Dialog.Overlay />
        <Dialog.Content className="max-w-2xl p-6" data-testid="draft-recovery-dialog">
          <Dialog.Title>{t('common.unsavedChanges.recoveryDialogTitle')}</Dialog.Title>
          <Dialog.Description className="mt-1">
            {t('common.unsavedChanges.recoveryDialogDescription')}
          </Dialog.Description>

          {drafts.length === 0
            ? (
                <p className="py-8 text-center text-sm text-text-muted">
                  {t('common.unsavedChanges.noPendingDrafts')}
                </p>
              )
            : (
                <Scrollable className="mt-4 max-h-80 pr-1">
                  <ul role="list" className="flex flex-col gap-2">
                    {drafts.map((draft) => {
                      const canonicalType = normalizeDraftEntityType(draft.entityType ?? draft.entityKind ?? 'item')
                      const entryId = String(draft.entityId ?? draft.entry ?? '')
                      const isNew = isNewEntityDraftId(entryId)
                      const isOrphan = Boolean(
                        draft.connectionName
                        && draft.connectionName !== 'default'
                        && savedConnectionNames.length > 0
                        && !savedConnectionNames.includes(draft.connectionName)
                      )
                      const isOtherConn = Boolean(
                        activeConnectionName
                        && draft.connectionName
                        && draft.connectionName !== activeConnectionName
                        && !isOrphan
                      )
                      const absTime = new Date(draft.savedAt).toLocaleString(i18n.language)

                      return (
                        <li
                          key={`${draft.connectionName}:${canonicalType}:${entryId}`}
                          className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-(--input-border-color) bg-card p-3"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2 text-xs">
                              <span className="rounded bg-accent/15 px-1.5 py-0.5 font-semibold text-accent uppercase">
                                {t(`common.unsavedChanges.entityTypes.${canonicalType}`)}
                              </span>
                              <span className="font-mono text-text-muted">
                                {isNew ? t('common.unsavedChanges.newEntryBadge') : `#${entryId}`}
                              </span>
                              <span className="rounded bg-(--button-ghost-hover-background) px-1.5 py-0.5 text-(--color-workbench-foreground)">
                                {draft.connectionName}
                              </span>
                              {isOrphan && (
                                <span className="rounded bg-red-500/15 px-1.5 py-0.5 text-red-300">
                                  {t('common.unsavedChanges.orphanConnection')}
                                </span>
                              )}
                              {isOtherConn && (
                                <span className="text-text-muted">
                                  {t('common.unsavedChanges.otherConnectionHint')}
                                </span>
                              )}
                            </div>

                            <p className="mt-1 truncate text-sm font-medium text-(--color-workbench-foreground)">
                              {draft.title || (isNew ? t('common.unsavedChanges.untitledDraft') : `#${entryId}`)}
                            </p>
                            <p className="mt-0.5 text-xs text-text-muted">
                              {absTime}
                              {draft.sourceTab ? ` · ${draft.sourceTab}` : ''}
                            </p>
                          </div>

                          <div className="flex shrink-0 items-center gap-2">
                            {!isOrphan && (
                              <Button
                                type="button"
                                size="sm"
                                variant="primary"
                                disabled={busy}
                                onClick={() => void onRestoreDraft(draft)}
                              >
                                {t('common.unsavedChanges.restoreAction')}
                              </Button>
                            )}
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              aria-label={t('common.unsavedChanges.discardAction')}
                              disabled={busy}
                              className="text-red-400 hover:bg-red-500/10"
                              onClick={() => setConfirmDiscardTarget(draft)}
                            >
                              <TrashIcon className="size-3.5" />
                              <span>{t('common.unsavedChanges.discardAction')}</span>
                            </Button>
                          </div>
                        </li>
                      )
                    })}
                  </ul>
                </Scrollable>
              )}

          <div className="mt-5 flex flex-wrap items-center justify-between gap-2">
            {drafts.length > 0
              ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    disabled={busy}
                    className="text-red-400 hover:bg-red-500/10"
                    onClick={() => setConfirmDiscardTarget('all')}
                  >
                    {t('common.unsavedChanges.discardAllAction')}
                  </Button>
                )
              : <span />}

            <Button type="button" size="sm" variant="secondary" onClick={() => onOpenChange(false)}>
              {t('updaterDialog.close')}
            </Button>
          </div>
        </Dialog.Content>
      </Dialog.Root>

      <AlertDialog.Root
        open={confirmDiscardTarget !== null}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) setConfirmDiscardTarget(null)
        }}
        status="danger"
        closeOnEscape
        closeOnOverlayClick
      >
        <AlertDialog.Content size="sm" status="danger">
          <AlertDialog.Header>
            <AlertDialog.Icon />
            <div>
              <AlertDialog.Title>
                {confirmDiscardTarget === 'all'
                  ? t('common.unsavedChanges.confirmDiscardAllTitle')
                  : t('common.unsavedChanges.confirmDiscardOneTitle')}
              </AlertDialog.Title>
              <AlertDialog.Description>
                {t('common.unsavedChanges.confirmDiscardDescription')}
              </AlertDialog.Description>
            </div>
          </AlertDialog.Header>
          <AlertDialog.Footer>
            <AlertDialog.Cancel onClick={() => setConfirmDiscardTarget(null)}>
              {t('common.cancel')}
            </AlertDialog.Cancel>
            <AlertDialog.Action variant="danger" onClick={() => void handleConfirmDiscard()}>
              {t('common.unsavedChanges.discardAction')}
            </AlertDialog.Action>
          </AlertDialog.Footer>
          <AlertDialog.Close />
        </AlertDialog.Content>
      </AlertDialog.Root>
    </>
  )
}
