import { toast } from '#/components/Toaster'
import { executeTransaction } from '#/bridge/database'
import { i18n } from '#/i18n'
import { confirmAction } from '#/state/confirm-dialog'
import { isProductionEnvironment } from '#/state/connection-environment'

export type ExecuteSqlLabel = 'Full SQL' | 'Batch SQL' | (string & {})

export type ExecuteSqlOptions = {
  /** Skip the production DELETE confirmation (caller already confirmed). */
  skipDeleteConfirm?: boolean
}

export async function executeSqlWithFeedback(
  statements: Array<string>,
  modeLabel: ExecuteSqlLabel,
  source = 'editor',
  options?: ExecuteSqlOptions
): Promise<boolean> {
  const hasDelete = statements.some((statement) => /^\s*DELETE\s+FROM\b/i.test(statement))
  if (hasDelete && !options?.skipDeleteConfirm && isProductionEnvironment()) {
    const confirmed = await confirmAction({
      title: i18n.t('confirm.deleteTitle'),
      description: i18n.t('confirm.deleteDescription', { label: modeLabel }),
      confirmLabel: i18n.t('confirm.executeAnyway'),
      danger: true,
      production: true
    })
    if (!confirmed) return false
  }

  try {
    const result = await executeTransaction(statements, { source })
    toast.success(i18n.t('sql.execute.successTitle'), {
      description: i18n.t('common.lineAffected', {
        count: result.affected_rows,
        mode: modeLabel
      })
    })
    return true
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    if (message.includes('Not connected')) {
      toast.error(i18n.t('sql.execute.noConnectionTitle'), {
        description: i18n.t('sql.execute.noConnectionDescription')
      })
    } else {
      toast.error(i18n.t('sql.execute.errorTitle'), { description: message })
    }
    return false
  }
}

export async function copySqlWithFeedback(statement: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(statement)
    toast.success(i18n.t('sql.copy.title'), {
      description: i18n.t('sql.copy.description')
    })
  } catch {
    toast.error(i18n.t('sql.copy.errorTitle'), {
      description: i18n.t('sql.copy.errorDescription')
    })
  }
}
