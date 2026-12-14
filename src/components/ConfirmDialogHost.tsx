import { useTranslation } from 'react-i18next'

import { AlertDialog } from '#/components/AlertDialog'
import { resolveConfirmAction, useConfirmRequest } from '#/state/confirm-dialog'

export function ConfirmDialogHost() {
  const { t } = useTranslation()
  const request = useConfirmRequest()

  return (
    <AlertDialog.Root
      open={request !== null}
      status={request?.production ? 'warning' : request?.danger ? 'danger' : 'default'}
      closeOnEscape
      closeOnOverlayClick
      onOpenChange={(open) => {
        if (!open) resolveConfirmAction(false)
      }}
    >
      <AlertDialog.Content size="md" status={request?.production ? 'warning' : request?.danger ? 'danger' : 'default'} placement="center" className="text-center">
        <AlertDialog.Header className="flex-col items-center px-6 pr-6 text-center">
          <AlertDialog.Icon />
          <div>
            <AlertDialog.Title>{request?.title}</AlertDialog.Title>
            <AlertDialog.Description>
              {request?.description}
            </AlertDialog.Description>
          </div>
        </AlertDialog.Header>
        {request?.production && (
          <p className="mx-6 mb-1 rounded-md border border-warning/50 bg-warning/10 px-3 py-2 text-center text-label font-semibold tracking-wider text-warning uppercase">
            {t('statusBar.production')}
          </p>
        )}
        <AlertDialog.Footer className="justify-center sm:justify-center">
          <AlertDialog.Cancel onClick={() => resolveConfirmAction(false)}>
            {request?.cancelLabel ?? t('common.cancel')}
          </AlertDialog.Cancel>
          <AlertDialog.Action
            variant={request?.danger ? 'danger' : 'warning'}
            onClick={() => resolveConfirmAction(true)}
          >
            {request?.confirmLabel}
          </AlertDialog.Action>
        </AlertDialog.Footer>
        <AlertDialog.Close />
      </AlertDialog.Content>
    </AlertDialog.Root>
  )
}
