import { useTranslation } from 'react-i18next'

import { Button } from '#/components/Button'
import { Spinner } from '#/components/Spinner'
import { connectionErrorCategoryKey } from '#/state/connection'
import { ReactComponent as WarningIcon } from '#/assets/warning.svg'

export type ConnectionLostBannerProps = {
  reconnecting: boolean
  reconnectAttempt: number
  maxReconnectAttempts: number
  lastErrorCategory?: string | null
  disconnecting?: boolean
  onReconnect: () => void
  onDisconnect: () => void
}

export function ConnectionLostBanner({
  reconnecting,
  reconnectAttempt,
  maxReconnectAttempts,
  lastErrorCategory,
  disconnecting = false,
  onReconnect,
  onDisconnect
}: ConnectionLostBannerProps) {
  const { t } = useTranslation()
  const exhausted = !reconnecting && reconnectAttempt >= maxReconnectAttempts

  const title = reconnecting
    ? t('connections.lostBanner.reconnectingTitle', {
        attempt: Math.max(1, reconnectAttempt),
        max: maxReconnectAttempts
      })
    : t('connections.lostBanner.title')

  const subtitle = exhausted
    ? t('connections.lostBanner.exhaustedHint')
    : lastErrorCategory
      ? t(connectionErrorCategoryKey(lastErrorCategory), {
          defaultValue: t('connections.errorCategory.unknown')
        })
      : t('connections.lostBanner.description')

  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="connection-lost-banner"
      className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-amber-500/35 bg-amber-500/12 px-4 py-2 text-xs text-amber-100"
    >
      <div className="flex min-w-0 flex-1 items-center gap-2.5">
        {reconnecting
          ? <Spinner className="size-4 shrink-0 animate-spin text-amber-400" />
          : <WarningIcon className="size-4 shrink-0 text-amber-400" />}
        <div className="min-w-0">
          <span className="font-semibold text-amber-200">{title}</span>
          <span className="mx-1.5 text-amber-400/60" aria-hidden="true">—</span>
          <span className="truncate text-amber-100/85" title={subtitle}>{subtitle}</span>
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <Button
          type="button"
          size="sm"
          variant="secondary"
          disabled={reconnecting || disconnecting}
          onClick={onReconnect}
          className="h-7 px-2.5 text-xs"
        >
          {t('connections.lostBanner.reconnect')}
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={disconnecting}
          onClick={onDisconnect}
          className="h-7 px-2.5 text-xs"
        >
          {t('connections.lostBanner.disconnect')}
        </Button>
      </div>
    </div>
  )
}
