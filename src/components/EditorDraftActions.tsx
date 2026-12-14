import { useTranslation } from 'react-i18next'

import { ReactComponent as DiscardSvg } from '#/assets/discard.svg'
import { ReactComponent as RestoreDraftSvg } from '#/assets/restore-draft.svg'
import { ReactComponent as ScrollSvg } from '#/assets/scroll.svg'
import { formatDraftClock, type DraftSaveStatus } from '#/hooks/use-entity-draft'
import { cn } from '#/utils/cn'

function DiscardIcon({ className }: { className?: string }) {
  return <DiscardSvg className={className} aria-hidden="true" />
}

function RestoreIcon({ className }: { className?: string }) {
  return <RestoreDraftSvg className={className} aria-hidden="true" />
}

export type EditorDraftActionsProps = {
  dirtyCount: number
  hasDraft: boolean
  isUnsavedDuplicate: boolean
  canRestoreDraft?: boolean
  draftStatus?: DraftSaveStatus
  lastSavedAt?: number | null
  draftError?: string | null
  onRestoreDraft?: () => void
  onSaveDraft?: () => void
  onDiscardChanges: () => void
  className?: string
}

export function EditorDraftActions({
  dirtyCount,
  hasDraft,
  isUnsavedDuplicate,
  canRestoreDraft = false,
  draftStatus = 'idle',
  lastSavedAt = null,
  draftError = null,
  onRestoreDraft,
  onSaveDraft,
  onDiscardChanges,
  className
}: EditorDraftActionsProps) {
  const { t, i18n } = useTranslation()

  if (!(dirtyCount > 0 || hasDraft || isUnsavedDuplicate || draftStatus === 'error')) return null

  const label
    = dirtyCount > 0
      ? t('common.unsavedChanges.pendingChanges', { count: dirtyCount })
      : t(isUnsavedDuplicate ? 'common.unsavedChanges.unsavedDraft' : 'common.unsavedChanges.savedDraft')

  const autosaveBadge
    = draftStatus === 'saving'
      ? t('common.unsavedChanges.autosaving')
      : draftStatus === 'error'
        ? t('common.unsavedChanges.autosaveError')
        : draftStatus === 'saved' && lastSavedAt
          ? t('common.unsavedChanges.autosavedAt', {
              time: formatDraftClock(lastSavedAt, i18n.language)
            })
          : null

  return (
    <div className={cn('flex flex-wrap items-center gap-1.5', className)}>
      {(dirtyCount > 0 || hasDraft || isUnsavedDuplicate) && (
        <span className="mr-1 inline-flex items-center gap-1.5 text-xs font-medium text-[#FFB020]">
          <span className="size-1.5 rounded-full bg-[#FFB020]" aria-hidden="true" />
          {label}
        </span>
      )}
      {autosaveBadge && (
        <span
          role={draftStatus === 'error' ? 'status' : undefined}
          title={draftError ?? undefined}
          className={cn(
            'text-xs',
            draftStatus === 'error' ? 'text-amber-300' : 'text-text-muted'
          )}
        >
          {autosaveBadge}
        </span>
      )}
      {canRestoreDraft && onRestoreDraft
        ? (
            <button
              type="button"
              onClick={onRestoreDraft}
              className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-md border border-[#FFB020]/40 bg-[#FFB020]/10 px-2.5 text-xs font-medium text-[#FFB020] transition-colors hover:bg-[#FFB020]/15 focus-visible:ring-2 focus-visible:ring-(--focus-ring-color) focus-visible:outline-none"
            >
              <RestoreIcon className="size-3.5" />
              <span>{t('common.unsavedChanges.restoreDraft')}</span>
            </button>
          )
        : null}
      {onSaveDraft && (dirtyCount > 0 || isUnsavedDuplicate)
        ? (
            <button
              type="button"
              onClick={onSaveDraft}
              disabled={draftStatus === 'saving'}
              className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-md border border-(--button-secondary-border-color) bg-(--button-secondary-background) px-2.5 text-xs font-medium text-(--button-secondary-foreground) transition-colors hover:bg-(--button-secondary-hover-background) focus-visible:ring-2 focus-visible:ring-(--focus-ring-color) focus-visible:outline-none active:bg-(--button-secondary-active-background) disabled:pointer-events-none disabled:opacity-50"
            >
              <ScrollSvg className="size-3.5 text-text-muted" aria-hidden="true" />
              <span>{t('common.unsavedChanges.saveDraft')}</span>
            </button>
          )
        : null}
      {(dirtyCount > 0 || hasDraft || isUnsavedDuplicate) && (
        <button
          type="button"
          onClick={onDiscardChanges}
          className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-md border border-red-500/35 bg-red-500/10 px-2.5 text-xs font-medium text-red-400 transition-colors hover:bg-red-500/15 focus-visible:ring-2 focus-visible:ring-red-400/40 focus-visible:outline-none"
        >
          <DiscardIcon className="size-3.5" />
          <span>{t('common.unsavedChanges.discardChanges')}</span>
        </button>
      )}
    </div>
  )
}
