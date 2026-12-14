import { useTranslation } from 'react-i18next'

import { ReactComponent as CheckBadgeSvg } from '#/assets/seal-check.svg'
import { cn } from '#/utils/cn'

import type { ExtensionItem } from '#/bridge/extension'

import { renderExtensionArtwork } from './ExtensionCardArtwork'

function CheckBadgeIcon({ className }: { className?: string }) {
  return <CheckBadgeSvg className={className} aria-hidden="true" />
}

export type ExtensionCardProps = {
  extension: ExtensionItem
  selected?: boolean
  onSelect?: () => void
  className?: string
}

export function ExtensionCard({
  extension,
  selected = false,
  onSelect,
  className
}: ExtensionCardProps) {
  const { t } = useTranslation()
  const isEnabled = extension.enabled !== false

  return (
    // composed accessible name below (name + publisher)
    <button
      type="button"
      onClick={onSelect}
      aria-label={`${t('extensions.selectExtension', { name: extension.name })} — ${extension.publisher}`}
      aria-pressed={selected}
      className={cn(
        'group flex w-full origin-left cursor-pointer items-center gap-2.5 rounded-lg border px-2.5 py-2 text-left transition-all duration-150 ease-out active:scale-95',
        'focus-visible:border-accent/50 focus-visible:outline-none',
        selected
          ? 'border-accent/50 bg-accent/10'
          : 'border-transparent hover:border-primary-dark/50 hover:bg-primary-dark/25',
        className
      )}
    >
      {renderExtensionArtwork(extension, 'size-11 rounded-lg ring-1 ring-(--input-border-color)')}
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <div className="flex items-center gap-1.5">
          <span className="truncate text-body leading-tight font-medium text-(--color-workbench-foreground)">
            {extension.name}
          </span>
          {extension.verified && (
            <CheckBadgeIcon className="size-3.5 shrink-0 text-accent" />
          )}
        </div>
        <span className="truncate text-caption leading-tight text-text-muted">
          {extension.publisher}
          <span aria-hidden="true" className="px-1 text-text-muted/50">·</span>
          v
          {extension.version}
        </span>
      </div>
      <span
        title={isEnabled ? t('extensions.enabled') : t('extensions.disabled')}
        aria-label={isEnabled ? t('extensions.enabled') : t('extensions.disabled')}
        className={cn(
          'size-1.5 shrink-0 rounded-full transition-colors',
          isEnabled ? 'bg-emerald-400' : 'bg-zinc-500/70'
        )}
      />
    </button>
  )
}
