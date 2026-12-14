import { useTranslation } from 'react-i18next'

import { ReactComponent as CopyLgSvg } from '#/assets/copy.svg'
import { ReactComponent as KeyLgSvg } from '#/assets/key.svg'
import { ReactComponent as CheckIcon } from '#/assets/check.svg'
import { ReactComponent as ServerIcon } from '#/assets/server.svg'
import { CopyButton } from '#/components/CopyButton'
import { cn } from '#/utils/cn'
import { engineShortLabel, listEngines, normalizeEngine, type EngineId } from '#/engines'

import { buildConnectionUrl } from './connection-summary-url'

export type ConnectionSummaryProps = {
  name: string
  host: string
  port: number | string
  username: string
  database: string
  color: string
  engine: EngineId | string
  sshEnabled: boolean
  sslEnabled: boolean
  dirty: boolean
  editingExisting: boolean
  className?: string
}

function ServerGlyph({ className }: { className?: string }) {
  return <ServerIcon className={className} />
}

function KeyGlyph({ className }: { className?: string }) {
  return <KeyLgSvg className={className} aria-hidden="true" />
}

function CopyGlyph({ className }: { className?: string }) {
  return <CopyLgSvg className={className} aria-hidden="true" />
}

function CheckGlyph({ className }: { className?: string }) {
  return <CheckIcon className={className} strokeWidth={2.5} />
}

export function ConnectionSummary({
  name,
  host,
  port,
  username,
  database,
  color,
  engine,
  sshEnabled,
  sslEnabled,
  dirty,
  editingExisting,
  className
}: ConnectionSummaryProps) {
  const { t } = useTranslation()

  const trimmedName = name.trim()
  const displayName = trimmedName || t('connections.preview.untitled')
  const engineLabel = listEngines().find((entry) => entry.id === normalizeEngine(engine))?.label ?? engineShortLabel(engine)
  const engineChip = engineShortLabel(engine)
  const connectionUrl = buildConnectionUrl(username, host, port, database)
  const trimmedDatabase = database.trim()

  return (
    <aside
      aria-label={t('connections.preview.aria')}
      className={cn(
        'hidden w-80 shrink-0 flex-col gap-4 overflow-y-auto border-l border-primary-dark/30 bg-primary-dark/10 p-5 xl:flex',
        className
      )}
    >
      <p className="px-1 text-caption font-semibold tracking-wider text-text-muted uppercase">
        {t('connections.preview.title')}
      </p>

      <div className="flex flex-col gap-3 rounded-xl border border-primary-dark/30 bg-(--color-workbench-background) p-4 shadow-sm">
        <div className="flex items-center gap-3">
          <span
            aria-hidden="true"
            className="flex size-10 shrink-0 items-center justify-center rounded-md"
            style={{ backgroundColor: `${color}1f`, color }}
          >
            <ServerGlyph className="size-5" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-body font-medium text-(--color-workbench-foreground)">
              {displayName}
            </p>
            <div className="mt-1 flex flex-wrap items-center gap-1">
              <span
                title={engineLabel}
                className="rounded border border-primary-dark/40 bg-primary-dark/30 px-1 py-0.5 text-micro font-semibold tracking-wide text-text-muted uppercase"
              >
                {engineChip}
              </span>
              {sshEnabled
                ? (
                    <span className="rounded border border-sky-500/25 bg-sky-500/10 px-1 py-0.5 text-micro font-semibold tracking-wide text-sky-400 uppercase">
                      SSH
                    </span>
                  )
                : null}
              {sslEnabled
                ? (
                    <span className="rounded border border-amber-500/25 bg-amber-500/10 px-1 py-0.5 text-micro font-semibold tracking-wide text-amber-400 uppercase">
                      SSL
                    </span>
                  )
                : null}
            </div>
          </div>
        </div>
        <p className="truncate font-mono text-caption text-text-muted">
          {(host.trim() || '127.0.0.1')}
          :
          {String(port).trim() || '3306'}
          {trimmedDatabase ? ` · ${trimmedDatabase}` : ''}
        </p>
        <p className={cn(
          'flex items-center gap-1.5 text-micro font-semibold tracking-wide uppercase',
          dirty ? 'text-amber-400' : 'text-emerald-400'
        )}
        >
          <span
            aria-hidden="true"
            className={cn('size-1.5 rounded-full', dirty ? 'bg-amber-400' : 'bg-emerald-400')}
          />
          {dirty ? t('connections.preview.dirty') : t('connections.preview.clean')}
        </p>
      </div>

      <div className="flex flex-col gap-1.5">
        <LabelRow>{t('connections.preview.urlLabel')}</LabelRow>
        <div className="flex items-center gap-1.5 rounded-md border border-primary-dark/30 bg-(--input-background) py-1.5 pr-1.5 pl-3">
          <code className="min-w-0 flex-1 truncate font-mono text-[11.5px] text-(--input-foreground) select-all">
            {connectionUrl}
          </code>
          <CopyButton
            value={connectionUrl}
            label={t('connections.preview.copy')}
            copiedAriaLabel={t('connections.preview.copied')}
            title={t('connections.preview.copy')}
            icon={<CopyGlyph className="size-3.5" />}
            copiedIcon={<CheckGlyph className="size-3.5 text-emerald-400" />}
            className="flex size-7 p-0 hover:bg-primary-dark/40"
          />
        </div>
      </div>

      <div className="flex flex-col gap-1.5">
        <LabelRow>{t('connections.preview.credentialsLabel')}</LabelRow>
        <div className="flex items-start gap-2.5 rounded-md border border-primary-dark/30 bg-(--input-background) p-3">
          <KeyGlyph className="mt-0.5 size-4 shrink-0 text-text-muted" />
          <p className="text-[11.5px] leading-relaxed text-text-muted">
            {t('connections.preview.keychainNote')}
          </p>
        </div>
      </div>

      <div className="flex flex-col gap-1.5">
        <LabelRow>{t('connections.preview.shortcutsLabel')}</LabelRow>
        <ul className="flex flex-col gap-1.5 text-[11.5px] text-text-muted">
          <ShortcutRow keys={['Enter']} label={t('connections.preview.shortcutConnectSelected')} />
          <ShortcutRow keys={['Ctrl', 'N']} label={t('connections.preview.shortcutNew')} />
          <ShortcutRow keys={['Ctrl', 'Enter']} label={t('connections.preview.shortcutSaveConnect')} />
          <ShortcutRow keys={['Ctrl', 'S']} label={t('connections.preview.shortcutSave')} />
          <ShortcutRow keys={['Ctrl', 'Shift', 'O']} label={t('connections.preview.shortcutSwitchWorkspace')} />
        </ul>
      </div>

      {editingExisting
        ? (
            <p className="px-1 text-micro text-text-muted">
              {t('connections.preview.editingNote')}
            </p>
          )
        : null}
    </aside>
  )
}

function LabelRow({ children }: { children: React.ReactNode }) {
  return (
    <p className="px-1 text-caption font-semibold tracking-wider text-text-muted uppercase">
      {children}
    </p>
  )
}

function ShortcutRow({ keys, label }: { keys: Array<string>, label: string }) {
  return (
    <li className="flex items-center justify-between gap-2">
      <span className="min-w-0 leading-snug">{label}</span>
      <span className="flex shrink-0 items-center gap-1">
        {keys.map((key) => (
          <kbd
            key={key}
            className="rounded border border-b-2 border-primary-dark/40 bg-primary-dark/30 px-1.5 py-0.5 font-mono text-micro font-semibold text-(--color-workbench-foreground)"
          >
            {key}
          </kbd>
        ))}
      </span>
    </li>
  )
}
