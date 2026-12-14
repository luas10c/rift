import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { ReactComponent as FilterBarsSvg } from '#/assets/funnel.svg'
import { Button } from '#/components/Button'
import { ReactComponent as CloseIcon } from '#/assets/x.svg'
import { Scrollable } from '#/components/Scrollable'
import { Drawer } from '#/components/Drawer'

export type TableFiltersDrawerProps = {

  open: boolean

  onOpenChange: (open: boolean) => void

  title?: string

  description?: string

  activeCount: number

  onClear: () => void

  clearLabel?: string

  children: ReactNode
}

function FilterIcon({ className }: { className?: string }) {
  return <FilterBarsSvg className={className} aria-hidden="true" />
}

export function TableFiltersDrawer({
  open,
  onOpenChange,
  title,
  description,
  activeCount,
  onClear,
  clearLabel,
  children
}: TableFiltersDrawerProps) {
  const { t } = useTranslation()

  const resolvedTitle = title ?? t('filtersDrawer.title')
  const resolvedDescription = description ?? t('filtersDrawer.description')
  const resolvedClearLabel = clearLabel ?? t('filtersDrawer.clear')

  return (

    <Drawer.Root direction="right" open={open} onOpenChange={onOpenChange} handleOnly>
      <Drawer.Portal>
        <Drawer.Overlay />
        <Drawer.Content>
          <Drawer.Handle aria-label={t('filtersDrawer.handleLabel')} />

          <Drawer.Header className="border-primary-dark/30">
            <div className="flex min-w-0 items-start gap-3">
              <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-md border border-(--input-border-color) bg-(--input-background) text-text-muted">
                <FilterIcon className="size-4" />
              </span>
              <div className="min-w-0">
                <Drawer.Title className="text-[15px] text-(--color-workbench-foreground)">
                  {resolvedTitle}
                </Drawer.Title>
                <Drawer.Description className="text-[12.5px]">
                  {resolvedDescription}
                </Drawer.Description>
              </div>
            </div>
            <Drawer.Close asChild>
              <button
                type="button"
                aria-label={t('filtersDrawer.close')}
                className="flex size-8 shrink-0 items-center justify-center rounded-md border border-transparent text-text-muted transition-colors hover:border-(--input-border-color) hover:bg-(--button-ghost-hover-background) hover:text-(--color-workbench-foreground) focus-visible:ring-2 focus-visible:ring-(--focus-ring-color) focus-visible:outline-none"
              >
                <CloseIcon className="size-4" />
              </button>
            </Drawer.Close>
          </Drawer.Header>

          <Drawer.Body asChild className="overflow-visible">
            <Scrollable aria-label={t('filtersDrawer.contentLabel')}>
              <div className="flex flex-col gap-5 pb-1">
                {children}
              </div>
            </Scrollable>
          </Drawer.Body>

          <Drawer.Footer className="border-primary-dark/30">
            <span className="text-[12.5px] text-text-muted">
              {activeCount === 0
                ? t('filtersDrawer.noActive')
                : activeCount === 1
                  ? t('filtersDrawer.oneActive')
                  : t('filtersDrawer.manyActive', { count: activeCount })}
            </span>
            <Button variant="outline" size="sm" onClick={onClear} disabled={activeCount === 0}>
              {resolvedClearLabel}
            </Button>
          </Drawer.Footer>
        </Drawer.Content>
      </Drawer.Portal>
    </Drawer.Root>
  )
}
