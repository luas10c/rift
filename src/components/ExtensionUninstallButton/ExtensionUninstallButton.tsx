import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { fetchExtensionVersions, installMarketplaceExtension } from '#/bridge/extension'
import { Button } from '#/components/Button'
import { ReactComponent as ChevronDownIcon } from '#/assets/chevron-down.svg'
import { ReactComponent as TrashIcon } from '#/assets/trash.svg'
import { Popover } from '#/components/Popover'
import { toast } from '#/components/Toaster'
import type { MarketplaceListing } from '#/bridge/extension'
import { cn } from '#/utils/cn'

import { ExtensionVersionPopover, sortVersionsDesc } from './ExtensionVersionPopover'

export type ExtensionUninstallButtonProps = {
  extensionId: string
  extensionName: string
  currentVersion?: string | null
  marketplaceListings: MarketplaceListing[]
  busy?: boolean
  versionDialogOpen?: boolean
  onVersionDialogOpenChange?: (open: boolean) => void
  onLoadVersions?: (extensionId: string) => Promise<MarketplaceListing[]>
  className?: string
  onUninstall: () => void
  onAfterInstallVersion?: () => void | Promise<void>
  onInstallVersion?: (version: string, isLatest: boolean) => void | Promise<void>
}

export function ExtensionUninstallButton({
  extensionId,
  extensionName,
  currentVersion,
  marketplaceListings,
  busy = false,
  versionDialogOpen: controlledVersionDialogOpen,
  onVersionDialogOpenChange,
  onLoadVersions,
  className,
  onUninstall,
  onAfterInstallVersion,
  onInstallVersion
}: ExtensionUninstallButtonProps) {
  const { t } = useTranslation()
  const menuTriggerRef = useRef<HTMLButtonElement | null>(null)
  const openedViaMenuRef = useRef(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const [internalVersionDialogOpen, setInternalVersionDialogOpen] = useState(false)
  const versionDialogOpen = controlledVersionDialogOpen ?? internalVersionDialogOpen
  const setVersionDialogOpen = (open: boolean) => {
    if (controlledVersionDialogOpen === undefined) setInternalVersionDialogOpen(open)
    onVersionDialogOpenChange?.(open)
  }

  const [installingVersion, setInstallingVersion] = useState<string | null>(null)
  const [remoteState, setRemoteState] = useState<{
    extensionId: string
    items: MarketplaceListing[] | null
    loading: boolean
    error: string | null
  }>({
    extensionId,
    items: null,
    loading: false,
    error: null
  })

  const propVersions = sortVersionsDesc(
    marketplaceListings.filter((listing) => listing.id === extensionId)
  )

  const versionLoader = onLoadVersions ?? (
    typeof fetchExtensionVersions === 'function' ? fetchExtensionVersions : undefined
  )

  const loadRemoteVersions = (deferStart = false) => {
    if (!versionLoader) return
    let active = true
    const run = async () => {
      if (deferStart) {
        await Promise.resolve()
        if (!active) return
      }
      setRemoteState({ extensionId, items: null, loading: true, error: null })
      try {
        const results = await versionLoader(extensionId)
        if (!active) return
        setRemoteState({
          extensionId,
          items: sortVersionsDesc(Array.isArray(results) ? results : []),
          loading: false,
          error: null
        })
      } catch (error: unknown) {
        if (!active) return
        setRemoteState({
          extensionId,
          items: [],
          loading: false,
          error: error instanceof Error ? error.message : String(error)
        })
      }
    }
    void run()
    return () => {
      active = false
    }
  }

  const loadRemoteVersionsFromEffect = useEffectEvent(loadRemoteVersions)

  useEffect(() => {
    if (!versionDialogOpen || propVersions.length > 0) return
    return loadRemoteVersionsFromEffect(true)
  }, [versionDialogOpen, propVersions.length])

  const restoreFocusAfterInstallRef = useRef(false)
  const wasDisabledRef = useRef(false)

  useEffect(() => {
    if (!versionDialogOpen) {
      openedViaMenuRef.current = false
    }
  }, [versionDialogOpen])

  const activeRemote = remoteState.extensionId === extensionId ? remoteState : null
  const availableVersions = propVersions.length > 0 ? propVersions : (activeRemote?.items ?? [])
  const loadingVersions = propVersions.length === 0 && Boolean(activeRemote?.loading)
  const versionsError = propVersions.length === 0 ? (activeRemote?.error ?? null) : null
  const disabled = busy || installingVersion !== null

  useEffect(() => {
    if (wasDisabledRef.current && !disabled && restoreFocusAfterInstallRef.current) {
      restoreFocusAfterInstallRef.current = false
      menuTriggerRef.current?.focus()
    }
    wasDisabledRef.current = disabled
  }, [disabled])

  const handleInstallVersion = async (listing: MarketplaceListing) => {
    restoreFocusAfterInstallRef.current = openedViaMenuRef.current
    setInstallingVersion(listing.version)
    try {
      const success = await installMarketplaceExtension(listing)
      if (success) {
        toast(t('extensions.installSpecificVersion.successTitle'), {
          description: t('extensions.installSpecificVersion.successDescription', {
            name: listing.name,
            version: listing.version
          })
        })
        const isLatest = availableVersions[0]?.version === listing.version
        await onInstallVersion?.(listing.version, isLatest)
        await onAfterInstallVersion?.()
      } else {
        toast.error(t('extensions.installSpecificVersion.failedTitle'), {
          description: t('extensions.installSpecificVersion.failedDescription', { name: listing.name })
        })
      }
    } finally {
      setInstallingVersion(null)
    }
  }

  return (
    <>
      <div className={cn('inline-flex h-6 items-stretch', className)}>
        <Button
          type="button"
          variant="secondary"
          size="md"
          className="h-6 gap-1.5 rounded-r-none border-r-0 px-2 text-label hover:text-red-400"
          disabled={disabled}
          onClick={onUninstall}
        >
          <TrashIcon className="size-4" />
          {t('extensions.uninstall')}
        </Button>
        <Popover.Root open={menuOpen} onOpenChange={setMenuOpen}>
          <Popover.Trigger asChild>
            <button
              ref={menuTriggerRef}
              type="button"
              aria-label={t('extensions.uninstallMenuLabel', { name: extensionName })}
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              disabled={disabled}
              className="inline-flex h-6 w-7 items-center justify-center rounded-r-md border border-(--button-secondary-border-color) bg-(--button-secondary-background) text-(--button-secondary-foreground) transition-colors hover:bg-(--button-secondary-hover-background) focus-visible:ring-2 focus-visible:ring-(--focus-ring-color) focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ChevronDownIcon className="size-4" />
            </button>
          </Popover.Trigger>
          <Popover.Content align="end" sideOffset={6} showOverlay={false} className="z-50 w-56 rounded-lg border border-(--input-border-color) bg-(--input-background)/95 p-1 shadow-(--shadow-menu) backdrop-blur-md outline-none">
            <div role="menu" className="flex flex-col">
              <button
                type="button"
                role="menuitem"
                className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-left text-sm text-(--color-workbench-foreground) hover:bg-(--button-ghost-hover-background)"
                onClick={() => {
                  setMenuOpen(false)
                  onUninstall()
                }}
              >
                <TrashIcon className="size-4 opacity-70" />
                {t('extensions.uninstall')}
              </button>
              <button
                type="button"
                role="menuitem"
                className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-left text-sm text-(--color-workbench-foreground) hover:bg-(--button-ghost-hover-background)"
                onClick={() => {
                  openedViaMenuRef.current = true
                  setMenuOpen(false)
                  setVersionDialogOpen(true)
                }}
              >
                {t('extensions.installSpecificVersion.action')}
              </button>
            </div>
          </Popover.Content>
        </Popover.Root>
      </div>

      <ExtensionVersionPopover
        open={versionDialogOpen}
        onOpenChange={setVersionDialogOpen}
        versions={availableVersions}
        currentVersion={currentVersion}
        loading={loadingVersions}
        error={versionsError}
        onRetry={() => loadRemoteVersions()}
        onSelectVersion={(listing) => handleInstallVersion(listing)}
        restoreFocusRef={openedViaMenuRef.current ? menuTriggerRef : undefined}
      />
    </>
  )
}
