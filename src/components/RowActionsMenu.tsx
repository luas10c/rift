import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { AlertDialog } from '#/components/AlertDialog'
import { ReactComponent as MoreHorizontalIcon } from '#/assets/more-horizontal.svg'
import { Popover, usePopoverContext } from '#/components/Popover'
import { cn } from '#/utils/cn'
import { executeSqlWithFeedback } from '#/utils/execute-sql'
import { isProductionEnvironment } from '#/state/connection-environment'

export interface RowActionsMenuProps {
  table: string
  whereColumn: string
  id: number
  onEdit: () => void
  onDuplicate: () => void
  onResetForm: () => void
  onDeleted?: () => void
  className?: string
}

function MenuItem({
  label,
  danger,
  onSelect
}: {
  label: string
  danger?: boolean
  onSelect: () => void
}) {
  const { setOpen } = usePopoverContext()

  function handleClick() {
    setOpen(false)
    onSelect()
  }

  return (
    // WAI-ARIA menu pattern
    <button
      type="button"
      role="menuitem"
      onClick={handleClick}
      className={cn(
        'block w-full rounded-md px-3 py-2 text-left text-body transition-colors focus-visible:ring-2 focus-visible:ring-accent/40 focus-visible:outline-none',
        danger
          ? 'text-red-400 hover:bg-red-500/10'
          : 'text-(--color-workbench-foreground) hover:bg-(--button-ghost-hover-background)'
      )}
    >
      {label}
    </button>
  )
}

export function RowActionsMenu({
  table,
  whereColumn,
  id,
  onEdit,
  onDuplicate,
  onResetForm,
  onDeleted,
  className
}: RowActionsMenuProps) {
  const { t } = useTranslation()
  const production = isProductionEnvironment()
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [deleting, setDeleting] = useState(false)

  const handleDelete = async () => {
    if (deleting) return
    setDeleting(true)
    const ok = await executeSqlWithFeedback(
      [`DELETE FROM \`${table}\` WHERE \`${whereColumn}\` = ${Math.trunc(id)}`],
      'Delete',
      'editor',
      // This menu already confirmed the delete above.
      { skipDeleteConfirm: true }
    )
    setDeleting(false)
    if (ok) {
      setConfirmOpen(false)
      onDeleted?.()
    }
  }

  return (
    <>
      <Popover.Root className="inline-block">
        <Popover.Trigger
          aria-label="Row actions"
          aria-haspopup="menu"
          onClick={(event) => event.stopPropagation()}
          className={cn(
            'inline-flex size-8 items-center justify-center rounded-md text-text-muted transition-colors hover:bg-(--button-ghost-hover-background) hover:text-(--color-workbench-foreground) focus-visible:ring-2 focus-visible:ring-accent/40 focus-visible:outline-none',
            className
          )}
        >
          <MoreHorizontalIcon className="size-4" />
        </Popover.Trigger>

        <Popover.Content align="end" sideOffset={6} aria-label="Row actions" className="min-w-44 rounded-lg border-0 bg-(--input-background)/95 p-1 shadow-(--shadow-menu) backdrop-blur-md outline-none">
          {/* WAI-ARIA menu: focus lives on the menuitem buttons, not the container */}
          <div role="menu" aria-label="Row actions" tabIndex={-1} className="flex flex-col">
            <MenuItem label="Edit" onSelect={onEdit} />
            <MenuItem label="Duplicate" onSelect={onDuplicate} />
            <MenuItem label="Reset form" onSelect={onResetForm} />
            <div role="separator" className="my-1 h-px bg-(--input-border-color)" />
            <MenuItem label="Delete…" danger onSelect={() => setConfirmOpen(true)} />
          </div>
        </Popover.Content>
      </Popover.Root>

      <AlertDialog.Root open={confirmOpen} status="danger" onOpenChange={setConfirmOpen}>
        <AlertDialog.Content>
          <AlertDialog.Header>
            <AlertDialog.Icon />
            <div>
              <AlertDialog.Title>Delete entry</AlertDialog.Title>
              <AlertDialog.Description>
                This will permanently delete this row from
                {' '}
                <code className="font-mono">{table}</code>
                . This action cannot be undone.
                {production && (
                  <span className="mt-2 block font-semibold tracking-wider text-warning uppercase">
                    {t('statusBar.production')}
                  </span>
                )}
              </AlertDialog.Description>
            </div>
          </AlertDialog.Header>
          <AlertDialog.Footer>
            <AlertDialog.Cancel onClick={() => setConfirmOpen(false)}>Cancel</AlertDialog.Cancel>
            <AlertDialog.Action variant="danger" disabled={deleting} onClick={() => void handleDelete()}>
              {deleting ? 'Deleting…' : 'Delete'}
            </AlertDialog.Action>
          </AlertDialog.Footer>
        </AlertDialog.Content>
      </AlertDialog.Root>
    </>
  )
}
