import { useTranslation } from 'react-i18next'

import { AlertDialog } from '#/components/AlertDialog'

export type UnsavedChangesAlertProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  title?: string
  description?: string
  confirmLabel?: string
  cancelLabel?: string
  onConfirm: () => void
}

export function UnsavedChangesAlert({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  cancelLabel,
  onConfirm
}: UnsavedChangesAlertProps) {
  const { t } = useTranslation()

  return (
    <AlertDialog.Root
      open={open}
      onOpenChange={onOpenChange}
      status="warning"
      closeOnEscape
      closeOnOverlayClick
    >
      <AlertDialog.Content size="md" status="warning" placement="center" className="text-center">
        <AlertDialog.Header className="flex-col items-center px-6 pr-6 text-center">
          <AlertDialog.Icon />
          <div>
            <AlertDialog.Title>{title ?? t('common.unsavedChanges.title')}</AlertDialog.Title>
            <AlertDialog.Description>{description ?? t('common.unsavedChanges.description')}</AlertDialog.Description>
          </div>
        </AlertDialog.Header>
        <AlertDialog.Footer data-testid="unsaved-changes-footer" className="justify-center sm:justify-center">
          <AlertDialog.Cancel>{cancelLabel ?? t('common.unsavedChanges.continueEditing')}</AlertDialog.Cancel>
          <AlertDialog.Action variant="warning" onClick={onConfirm}>
            {confirmLabel ?? t('common.unsavedChanges.discardChanges')}
          </AlertDialog.Action>
        </AlertDialog.Footer>
        <AlertDialog.Close />
      </AlertDialog.Content>
    </AlertDialog.Root>
  )
}
