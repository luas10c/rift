import { useTranslation } from 'react-i18next'

import { SqlPreview } from '#/components/SqlPreview'
import { CopyButton } from '#/components/CopyButton'

import { cn } from '#/utils/cn'

export function ScriptTab({
  sql,
  dirtyCount,
  onCopy,
  className
}: {
  sql: string
  dirtyCount: number
  onCopy: () => void
  className?: string
}) {
  const { t } = useTranslation()
  return (
    <div className={cn('flex h-full min-h-0 flex-col gap-3 p-4', className)}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-[15px] font-semibold text-(--color-workbench-foreground)">{t('entityTabs.creature.script.title')}</h3>
          <p className="text-label text-text-secondary">
            {t('entityTabs.creature.script.subtitle', { count: dirtyCount })}
          </p>
        </div>
        <CopyButton
          value={sql}
          variant="outline"
          size="sm"
          copyAction={async () => {
            onCopy()
          }}
          className="h-9 gap-2 border-(--input-border-color) bg-(--input-background) px-3 text-body font-medium text-(--input-foreground) hover:bg-(--button-ghost-hover-background) hover:text-(--color-workbench-foreground)"
          iconClassName="size-4"
        >
          {t('entityTabs.creature.script.copyButton')}
        </CopyButton>
      </div>

      <div data-scrollable data-scrollbar-theme="thin" className="min-h-0 flex-1 overflow-hidden rounded-xl border border-(--input-border-color) bg-card">
        <pre className="h-full overflow-auto p-4 text-[12.5px] leading-relaxed">
          <SqlPreview code={sql} wrap data-testid="script-preview" />
        </pre>
      </div>
    </div>
  )
}
