import { useTranslation } from 'react-i18next'
import React, { useState } from 'react'

import { ReactComponent as KeyboardSvg } from '#/assets/keyboard.svg'
import { ReactComponent as SettingsSvg } from '#/assets/gear.svg'
import { ReactComponent as ConditionsIcon } from '#/assets/conditions.svg'
import { ReactComponent as CreaturesIcon } from '#/assets/creatures.svg'
import { ReactComponent as DatabaseIcon } from '#/assets/database.svg'
import { ReactComponent as ExtensionsIcon } from '#/assets/extensions.svg'
import { ReactComponent as GameObjectsIcon } from '#/assets/gameobjects.svg'
import { ReactComponent as GossipIcon } from '#/assets/gossip.svg'
import { ReactComponent as HistoryIcon } from '#/assets/clock-counter-clockwise.svg'
import { ReactComponent as ItemsIcon } from '#/assets/items.svg'
import { ReactComponent as PaletteIcon } from '#/assets/palette.svg'
import { ReactComponent as QuestsIcon } from '#/assets/scroll.svg'
import { ReactComponent as ServerIcon } from '#/assets/server.svg'
import { ReactComponent as TimelineIcon } from '#/assets/timeline.svg'
import { ReactComponent as WaypointsIcon } from '#/assets/waypoints.svg'
import { Popover } from '#/components/Popover'
import { Tooltip } from '#/components/Tooltip'
import { SettingsMenu } from '#/components/SettingsMenu'
import { cn } from '#/utils/cn'
import { formatShortcut, isMacosPlatform } from '#/utils/format-shortcut'

export { DatabaseIcon, ExtensionsIcon, PaletteIcon, ServerIcon }

export type ActivityBarItemConfig = {
  id: string
  label: string
  icon: React.ReactNode
  shortcut?: string
  badge?: string | number
  isActive?: boolean
  onClick?: () => void
}

export type ActivityBarProps = {
  currentPath?: string
  onNavigate?: (path: string) => void
  items?: ActivityBarItemConfig[]
  onOpenSettings?: () => void
  onOpenShortcuts?: () => void
  onOpenThemes?: () => void
  onCheckForUpdates?: () => void
  className?: string
}

export function SettingsIcon({ className }: { className?: string }) {
  return <SettingsSvg className={cn('size-5', className)} aria-hidden="true" />
}

export function KeyboardIcon({ className }: { className?: string }) {
  return <KeyboardSvg className={cn('size-4', className)} aria-hidden="true" />
}

function renderNavItem(item: ActivityBarItemConfig) {
  const tooltipText = item.shortcut
    ? `${item.label} (${formatShortcut(item.shortcut, isMacosPlatform())})`
    : item.label
  const ariaLabel = item.badge === undefined ? item.label : `${item.label}, ${item.badge}`

  return (
    <Tooltip.Root key={item.id}>
      <Tooltip.Trigger asChild>
        <button
          type="button"
          onClick={item.onClick}
          data-active={item.isActive ? 'true' : 'false'}
          aria-label={ariaLabel}
          aria-current={item.isActive ? 'page' : undefined}
          data-activitybar-item="true"
          className="relative flex h-9 w-10 touch-manipulation items-center justify-center rounded-field border border-transparent text-(--activitybar-inactive-foreground) transition-[color_var(--duration-base)_ease,background-color_var(--duration-base)_ease,border-color_var(--duration-base)_ease,transform_var(--duration-fast)_ease-out] outline-none hover:bg-[color-mix(in_srgb,var(--activitybar-foreground)_7%,transparent)] hover:text-activitybar focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--activitybar-active-border) active:scale-95 data-[active=true]:border-[color-mix(in_srgb,var(--activitybar-foreground)_12%,transparent)] data-[active=true]:bg-[color-mix(in_srgb,var(--activitybar-foreground)_8%,transparent)] data-[active=true]:text-activitybar"
        >
          {item.icon}
          {item.badge !== undefined && (
            <span className="absolute right-[5px] bottom-[5px] flex h-[13px] min-w-[13px] items-center justify-center rounded-[7px] bg-(--activitybar-badge-background) px-[3px] text-center text-[9px] leading-[13px] font-semibold text-(--activitybar-badge-foreground)">{item.badge}</span>
          )}
        </button>
      </Tooltip.Trigger>
      <Tooltip.Content side="right" sideOffset={8}>
        {tooltipText}
        <Tooltip.Arrow />
      </Tooltip.Content>
    </Tooltip.Root>
  )
}

export function ActivityBar({
  currentPath = '/',
  onNavigate,
  items: customItems,
  onOpenSettings,
  onOpenShortcuts,
  onOpenThemes,
  onCheckForUpdates,
  className
}: ActivityBarProps) {
  const { t } = useTranslation()
  const [settingsOpen, setSettingsOpen] = useState(false)
  const barRef = React.useRef<HTMLDivElement | null>(null)

  const defaultItems: ActivityBarItemConfig[] = [
    {
      id: 'explorer',
      label: t('activityBar.explorer'),
      icon: <DatabaseIcon className="size-5" />,
      shortcut: 'Mod+Shift+E',
      isActive: currentPath === '/',
      onClick: () => onNavigate?.('/')
    },
    {
      id: 'items',
      label: t('titlebar.screens.items'),
      icon: <ItemsIcon className="size-5" />,
      isActive: currentPath.startsWith('/items'),
      onClick: () => onNavigate?.('/items')
    },
    {
      id: 'creatures',
      label: t('titlebar.screens.creatures'),
      icon: <CreaturesIcon className="size-5" />,
      isActive: currentPath.startsWith('/creatures'),
      onClick: () => onNavigate?.('/creatures')
    },
    {
      id: 'quests',
      label: t('titlebar.screens.quests'),
      icon: <QuestsIcon className="size-5" />,
      isActive: currentPath.startsWith('/quests'),
      onClick: () => onNavigate?.('/quests')
    },
    {
      id: 'gameobjects',
      label: t('titlebar.screens.gameobjects'),
      icon: <GameObjectsIcon className="size-5" />,
      isActive: currentPath.startsWith('/gameobjects'),
      onClick: () => onNavigate?.('/gameobjects')
    },
    {
      id: 'smartai',
      label: t('titlebar.screens.smartai'),
      icon: <TimelineIcon className="size-5" />,
      isActive: currentPath.startsWith('/smartai'),
      onClick: () => onNavigate?.('/smartai')
    },
    {
      id: 'gossip',
      label: t('titlebar.screens.gossip'),
      icon: <GossipIcon className="size-5" />,
      isActive: currentPath.startsWith('/gossip'),
      onClick: () => onNavigate?.('/gossip')
    },
    {
      id: 'waypoints',
      label: t('titlebar.screens.waypoints'),
      icon: <WaypointsIcon className="size-5" />,
      isActive: currentPath.startsWith('/waypoints'),
      onClick: () => onNavigate?.('/waypoints')
    },
    {
      id: 'conditions',
      label: t('titlebar.screens.conditions'),
      icon: <ConditionsIcon className="size-5" />,
      isActive: currentPath.startsWith('/conditions'),
      onClick: () => onNavigate?.('/conditions')
    },
    {
      id: 'history',
      label: t('activityBar.history'),
      icon: <HistoryIcon className="size-5" />,
      shortcut: 'Mod+Shift+H',
      isActive: currentPath === '/history',
      onClick: () => onNavigate?.('/history')
    },
    {
      id: 'extensions',
      label: t('activityBar.extensions'),
      icon: <ExtensionsIcon className="size-5" />,
      shortcut: 'Mod+Shift+X',
      isActive: currentPath.startsWith('/extensions'),
      onClick: () => onNavigate?.('/extensions')
    }
  ]

  const items = customItems ?? defaultItems

  const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (!['ArrowUp', 'ArrowDown', 'Home', 'End'].includes(event.key)) return
    const bar = barRef.current
    if (!bar) return
    const buttons = Array.from(bar.querySelectorAll<HTMLButtonElement>('button[data-activitybar-item]'))
    if (buttons.length === 0) return
    const currentIndex = buttons.indexOf(document.activeElement as HTMLButtonElement)
    event.preventDefault()
    if (event.key === 'Home') {
      buttons[0]?.focus()
    } else if (event.key === 'End') {
      buttons[buttons.length - 1]?.focus()
    } else {
      const nextIndex = (currentIndex + (event.key === 'ArrowDown' ? 1 : -1) + buttons.length) % buttons.length
      ;(buttons[nextIndex] ?? buttons[0])?.focus()
    }
  }

  return (
    <Tooltip.Provider delayDuration={300} skipDelayDuration={150}>
      <div
        ref={barRef}
        role="toolbar"
        aria-orientation="vertical"
        aria-label={t('activityBar.toolbarLabel')}
        onKeyDown={handleKeyDown}
        className={cn('z-20 flex h-full w-14 shrink-0 flex-col items-center justify-between border-r border-activitybar bg-activitybar select-none', className)}
      >
        <div className="flex w-full flex-col items-center gap-0.5 pt-2">
          {items.map(renderNavItem)}
        </div>

        <div className="flex w-full flex-col items-center gap-0.5 border-t border-activitybar pt-1 pb-0">
          <Popover.Root open={settingsOpen} onOpenChange={setSettingsOpen}>
            <Tooltip.Root>
              <Tooltip.Trigger asChild>
                <Popover.Trigger asChild>
                  <button
                    type="button"
                    data-active={settingsOpen || currentPath === '/settings' ? 'true' : 'false'}
                    aria-label={t('activityBar.manage')}
                    aria-haspopup="menu"
                    aria-expanded={settingsOpen}
                    data-activitybar-item="true"
                    className="relative flex h-9 w-10 touch-manipulation items-center justify-center rounded-field border border-transparent text-(--activitybar-inactive-foreground) transition-[color_var(--duration-base)_ease,background-color_var(--duration-base)_ease,border-color_var(--duration-base)_ease,transform_var(--duration-fast)_ease-out] outline-none hover:bg-[color-mix(in_srgb,var(--activitybar-foreground)_7%,transparent)] hover:text-activitybar focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--activitybar-active-border) active:scale-95 data-[active=true]:border-[color-mix(in_srgb,var(--activitybar-foreground)_12%,transparent)] data-[active=true]:bg-[color-mix(in_srgb,var(--activitybar-foreground)_8%,transparent)] data-[active=true]:text-activitybar"
                  >
                    <SettingsIcon />
                  </button>
                </Popover.Trigger>
              </Tooltip.Trigger>
              <Tooltip.Content side="right" sideOffset={8}>
                {t('activityBar.manageWithHint')}
                <Tooltip.Arrow />
              </Tooltip.Content>
            </Tooltip.Root>

            <Popover.Content
              align="start"
              side="right"
              sideOffset={8}
              className="z-50 w-max min-w-64 rounded-xl border border-(--input-border-color) bg-card/95 p-1.5 shadow-(--shadow-menu) backdrop-blur-md outline-none"
            >
              <SettingsMenu
                onClose={() => setSettingsOpen(false)}
                onOpenSettings={() => {
                  if (onOpenSettings) {
                    onOpenSettings()
                  } else {
                    onNavigate?.('/settings')
                  }
                }}
                onOpenExtensions={() => onNavigate?.('/extensions')}
                onOpenShortcuts={onOpenShortcuts}
                onOpenThemes={onOpenThemes}
                onCheckForUpdates={onCheckForUpdates}
              />
            </Popover.Content>
          </Popover.Root>
        </div>
      </div>
    </Tooltip.Provider>
  )
}
