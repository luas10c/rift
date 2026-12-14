import { useTranslation } from 'react-i18next'

import { ReactComponent as KeyboardSvg } from '#/assets/keyboard.svg'
import { ReactComponent as SettingsSvg } from '#/assets/gear.svg'
import { ReactComponent as ExtensionsIcon } from '#/assets/extensions.svg'
import { ReactComponent as PaletteIcon } from '#/assets/palette.svg'
import { ReactComponent as RefreshIcon } from '#/assets/refresh.svg'
import { formatShortcut, isMacosPlatform } from '#/utils/format-shortcut'

export type SettingsMenuProps = {
  onClose: () => void
  onOpenSettings?: () => void
  onOpenExtensions?: () => void
  onOpenShortcuts?: () => void
  onOpenThemes?: () => void
  onCheckForUpdates?: () => void
}

export function SettingsMenu({
  onClose,
  onOpenSettings,
  onOpenExtensions,
  onOpenShortcuts,
  onOpenThemes,
  onCheckForUpdates
}: SettingsMenuProps) {
  const { t } = useTranslation()

  return (
    <div
      role="menu"
      aria-label={t('activityBar.settingsMenuLabel')}
      tabIndex={-1}
      className="flex flex-col whitespace-nowrap"
    >
      <button
        type="button"
        role="menuitem"
        onClick={() => {
          onClose()
          onOpenSettings?.()
        }}
        className="flex w-full cursor-pointer items-center gap-2 rounded-md px-2.5 py-1.5 text-body text-(--color-workbench-foreground) transition-[background-color_var(--duration-base)_ease,color_var(--duration-base)_ease] outline-none hover:bg-(--button-secondary-hover-background) hover:text-(--color-workbench-foreground) focus-visible:bg-(--button-secondary-hover-background) focus-visible:text-(--color-workbench-foreground)"
      >
        <SettingsSvg className="size-4 opacity-70" aria-hidden="true" />
        <span className="flex-1 text-left">{t('activityBar.settings')}</span>
        <span className="text-micro opacity-50">{formatShortcut('Mod+,', isMacosPlatform())}</span>
      </button>
      <button
        type="button"
        role="menuitem"
        onClick={() => {
          onClose()
          onOpenExtensions?.()
        }}
        className="flex w-full cursor-pointer items-center gap-2 rounded-md px-2.5 py-1.5 text-body text-(--color-workbench-foreground) transition-[background-color_var(--duration-base)_ease,color_var(--duration-base)_ease] outline-none hover:bg-(--button-secondary-hover-background) hover:text-(--color-workbench-foreground) focus-visible:bg-(--button-secondary-hover-background) focus-visible:text-(--color-workbench-foreground)"
      >
        <ExtensionsIcon className="size-4 opacity-70" />
        <span className="flex-1 text-left">{t('titlebar.menu.extensions')}</span>
        <span className="text-micro opacity-50">{formatShortcut('Mod+Shift+X', isMacosPlatform())}</span>
      </button>
      <button
        type="button"
        role="menuitem"
        onClick={() => {
          onClose()
          onOpenShortcuts?.()
        }}
        className="flex w-full cursor-pointer items-center gap-2 rounded-md px-2.5 py-1.5 text-body text-(--color-workbench-foreground) transition-[background-color_var(--duration-base)_ease,color_var(--duration-base)_ease] outline-none hover:bg-(--button-secondary-hover-background) hover:text-(--color-workbench-foreground) focus-visible:bg-(--button-secondary-hover-background) focus-visible:text-(--color-workbench-foreground)"
      >
        <KeyboardSvg className="size-4 opacity-70" aria-hidden="true" />
        <span className="flex-1 text-left">{t('activityBar.shortcuts')}</span>
        <span className="text-micro opacity-50">
          {formatShortcut('Mod+Shift+K', isMacosPlatform())}
        </span>
      </button>
      <div role="separator" className="my-1 h-px bg-(--input-border-color)" />
      <button
        type="button"
        role="menuitem"
        onClick={() => {
          onClose()
          onOpenThemes?.()
        }}
        className="flex w-full cursor-pointer items-center gap-2 rounded-md px-2.5 py-1.5 text-body text-(--color-workbench-foreground) transition-[background-color_var(--duration-base)_ease,color_var(--duration-base)_ease] outline-none hover:bg-(--button-secondary-hover-background) hover:text-(--color-workbench-foreground) focus-visible:bg-(--button-secondary-hover-background) focus-visible:text-(--color-workbench-foreground)"
      >
        <PaletteIcon className="size-4 opacity-70" aria-hidden="true" />
        <span className="flex-1 text-left">{t('activityBar.themes')}</span>
        <span className="text-micro opacity-50">{formatShortcut('Mod+Shift+T', isMacosPlatform())}</span>
      </button>
      <div role="separator" className="my-1 h-px bg-(--input-border-color)" />
      <button
        type="button"
        role="menuitem"
        onClick={() => {
          onClose()
          onCheckForUpdates?.()
        }}
        className="flex w-full cursor-pointer items-center gap-2 rounded-md px-2.5 py-1.5 text-body text-(--color-workbench-foreground) transition-[background-color_var(--duration-base)_ease,color_var(--duration-base)_ease] outline-none hover:bg-(--button-secondary-hover-background) hover:text-(--color-workbench-foreground) focus-visible:bg-(--button-secondary-hover-background) focus-visible:text-(--color-workbench-foreground)"
      >
        <RefreshIcon className="size-4 opacity-70" />
        <span className="flex-1 text-left">{t('activityBar.checkForUpdates')}</span>
      </button>
    </div>
  )
}
