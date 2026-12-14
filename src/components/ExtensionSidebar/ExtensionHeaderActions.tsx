import { AnimatePresence, domAnimation, LazyMotion, m, useReducedMotion, type Transition } from 'motion/react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { ReactComponent as CheckIcon } from '#/assets/check.svg'
import { ReactComponent as MoreHorizontalIcon } from '#/assets/more-horizontal.svg'
import { ReactComponent as ChevronRightIcon } from '#/assets/chevron-right.svg'
import { Popover } from '#/components/Popover'
import { RefreshButton } from '#/components/RefreshButton'
import { Separator } from '#/components/Separator'
import { Tooltip } from '#/components/Tooltip'
import { cn } from '#/utils/cn'

export type ExtensionHeaderActionsProps = {
  refreshing?: boolean
  onRefresh?: () => void
  installedVisible?: boolean
  onToggleInstalledVisible?: () => void
  onCheckUpdates?: () => void
  onUpdateAll?: () => void
  onToggleAutoUpdateAll?: () => void
  autoUpdateAllDisabled?: boolean
  onEnableAll?: () => void
  onDisableAll?: () => void
}

const HEADER_ICON_BUTTON_CLASS
  = 'flex size-[22px] items-center justify-center rounded-md text-text-muted transition-colors hover:bg-(--button-ghost-hover-background) hover:text-(--color-workbench-foreground) disabled:opacity-50'

const MENU_ITEM_CLASS
  = 'flex h-6 w-full items-center rounded-md px-5 text-left text-[13px] hover:bg-(--button-ghost-hover-background)'

const CHECK_SPRING: Transition = { type: 'spring', bounce: 0, duration: 0.18 }
const REDUCED_MOTION: Transition = { duration: 0.1, ease: 'linear' }

export function ExtensionHeaderActions({
  refreshing = false,
  onRefresh,
  installedVisible = true,
  onToggleInstalledVisible,
  onCheckUpdates,
  onUpdateAll,
  onToggleAutoUpdateAll,
  autoUpdateAllDisabled = false,
  onEnableAll,
  onDisableAll
}: ExtensionHeaderActionsProps) {
  const { t } = useTranslation()
  const prefersReducedMotion = useReducedMotion()
  const [moreOpen, setMoreOpen] = useState(false)
  const [viewsOpen, setViewsOpen] = useState(false)

  return (
    <div className="flex items-center gap-1">
      <Tooltip.Root>
        <Tooltip.Trigger asChild>
          <RefreshButton
            aria-label={t('extensions.refresh')}
            refreshing={refreshing}
            onRefresh={() => onRefresh?.()}
            className={HEADER_ICON_BUTTON_CLASS}
            iconClassName="size-4"
          />
        </Tooltip.Trigger>
        <Tooltip.Content side="bottom" align="center" sideOffset={6}>
          {t('extensions.refresh')}
        </Tooltip.Content>
      </Tooltip.Root>

      <Popover.Root
        open={moreOpen}
        onOpenChange={(next) => {
          setMoreOpen(next)
          if (!next) setViewsOpen(false)
        }}
      >
        <Popover.Trigger asChild>
          <button
            type="button"
            aria-label={t('extensions.sidebar.moreActions', { defaultValue: 'Views and More Actions...' })}
            title={t('extensions.sidebar.moreActions', { defaultValue: 'Views and More Actions...' })}
            className={cn(
              HEADER_ICON_BUTTON_CLASS,
              moreOpen && 'bg-(--button-ghost-hover-background) text-(--color-workbench-foreground)'
            )}
          >
            <MoreHorizontalIcon className="size-4" />
          </button>
        </Popover.Trigger>
        <Popover.Content
          align="end"
          side="bottom"
          sideOffset={4}
          showOverlay={false}
          className="z-50 w-60 rounded-lg border border-(--input-border-color) bg-(--input-background)/95 p-1 text-body text-(--color-workbench-foreground) shadow-(--shadow-menu) backdrop-blur-md outline-none"
        >
          <div role="menu" className="flex flex-col">
            <Popover.Root
              open={viewsOpen}
              onOpenChange={setViewsOpen}
              nested
            >
              <Popover.Trigger asChild>
                <button
                  type="button"
                  role="menuitem"
                  aria-haspopup="menu"
                  aria-expanded={viewsOpen}
                  className="flex min-h-6 w-full items-center justify-between rounded-md px-5 py-1 text-left text-body hover:bg-(--button-ghost-hover-background)"
                >
                  <span>Views</span>
                  <ChevronRightIcon className="size-3.5" />
                </button>
              </Popover.Trigger>
              <Popover.Content
                data-submenu-panel
                align="start"
                side="left"
                sideOffset={4}
                showOverlay={false}
                className="z-50 w-60 rounded-lg border border-(--input-border-color) bg-(--input-background)/95 p-1 text-body text-(--color-workbench-foreground) shadow-(--shadow-menu) backdrop-blur-md outline-none"
              >
                <div role="menu" className="flex flex-col py-1">
                  <button
                    type="button"
                    role="menuitemcheckbox"
                    aria-checked={installedVisible}
                    className="flex h-6 w-full items-center gap-2 rounded-md px-3 text-left text-body hover:bg-(--button-ghost-hover-background)"
                    onClick={() => onToggleInstalledVisible?.()}
                  >
                    <LazyMotion features={domAnimation}>
                      <span className="flex size-3.5 shrink-0 items-center justify-center">
                        <AnimatePresence initial={false} mode="popLayout">
                          {installedVisible && (
                            <m.span
                              key="check"
                              className="flex"
                              initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.5 }}
                              animate={{ opacity: 1, scale: 1 }}
                              exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.5 }}
                              transition={prefersReducedMotion ? REDUCED_MOTION : CHECK_SPRING}
                            >
                              <CheckIcon aria-hidden="true" className="size-3.5 fill-current" />
                            </m.span>
                          )}
                        </AnimatePresence>
                      </span>
                    </LazyMotion>
                    Installed
                  </button>
                </div>
              </Popover.Content>
            </Popover.Root>

            <button
              type="button"
              role="menuitem"
              className={MENU_ITEM_CLASS}
              onClick={() => {
                onCheckUpdates?.()
                setMoreOpen(false)
              }}
            >
              Check for Extension Updates
            </button>
            <button
              type="button"
              role="menuitem"
              className={MENU_ITEM_CLASS}
              onClick={() => {
                onUpdateAll?.()
                setMoreOpen(false)
              }}
            >
              Update All Extensions
            </button>
            <button
              type="button"
              role="menuitem"
              className={MENU_ITEM_CLASS}
              onClick={() => {
                onToggleAutoUpdateAll?.()
                setMoreOpen(false)
              }}
            >
              {autoUpdateAllDisabled ? 'Enable Auto Update for Extensions' : 'Disable Auto Update for Extensions'}
            </button>
            <Separator className="my-1" />
            <button
              type="button"
              role="menuitem"
              className={MENU_ITEM_CLASS}
              onClick={() => {
                onEnableAll?.()
                setMoreOpen(false)
              }}
            >
              Enable All Extensions
            </button>
            <button
              type="button"
              role="menuitem"
              className={MENU_ITEM_CLASS}
              onClick={() => {
                onDisableAll?.()
                setMoreOpen(false)
              }}
            >
              Disable All Installed Extensions
            </button>
          </div>
        </Popover.Content>
      </Popover.Root>
    </div>
  )
}
