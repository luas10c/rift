import { useTranslation } from 'react-i18next'
import { openUrl } from '@tauri-apps/plugin-opener'

import { ReactComponent as DiscordIcon } from '#/assets/discord.svg'
import { ReactComponent as ExternalLinkIcon } from '#/assets/external-link.svg'
import { ReactComponent as GithubLogoIcon } from '#/assets/github-logo.svg'
import { ReactComponent as LogoMinimal } from '#/assets/logo-minimal.svg'
import { ReactComponent as StarIcon } from '#/assets/star.svg'
import { Button } from '#/components/Button'
import { Dialog } from '#/components/Dialog'
import { toast } from '#/components/Toaster'

export const BUY_ME_A_COFFEE_URL = 'https://buymeacoffee.com/luas10c'
export const GITHUB_URL = 'https://github.com/luas10c/rift'
export const DISCORD_URL = 'https://discord.gg/HjM4ZJz6KH'

export type DonationDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
}

export function DonationDialog({ open, onOpenChange }: DonationDialogProps) {
  const { t } = useTranslation()

  const openExternalUrl = async (url: string) => {
    try {
      await openUrl(url)
      return true
    } catch {
      toast.error(t('donation.errorToast'))
      return false
    }
  }

  const handleDonate = async () => {
    if (await openExternalUrl(BUY_ME_A_COFFEE_URL)) {
      onOpenChange(false)
    }
  }

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Overlay />
      <Dialog.Content data-testid="donation-dialog" className="max-w-md p-6">
        <div className="flex items-center gap-2">
          <LogoMinimal className="size-4 shrink-0 text-accent" aria-hidden="true" />
          <span className="text-xs font-semibold tracking-wider text-text-muted uppercase">
            {t('donation.eyebrow')}
          </span>
        </div>

        <Dialog.Title className="mt-2">{t('donation.title')}</Dialog.Title>

        <div className="prose prose-sm mt-2 max-w-none prose-invert">
          <Dialog.Description>{t('donation.description')}</Dialog.Description>
        </div>

        <div className="mt-5 flex flex-col gap-2">
          <button
            type="button"
            onClick={() => void handleDonate()}
            className="flex w-full items-center gap-3 rounded-lg border border-primary-dark/40 bg-primary-dark/20 px-4 py-3 text-left transition-colors hover:border-accent/40 hover:bg-primary-dark/30 focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none"
          >
            <span className="flex size-9 shrink-0 items-center justify-center rounded-md border border-accent/25 bg-accent/10 text-accent">
              <StarIcon className="size-5" aria-hidden="true" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-medium text-(--color-workbench-foreground)">
                {t('donation.donateButton')}
              </span>
              <span className="mt-0.5 block text-xs leading-relaxed text-text-muted">
                {t('donation.note')}
              </span>
            </span>
            <ExternalLinkIcon className="size-4 shrink-0 text-text-muted" aria-hidden="true" />
          </button>

          <a
            href={GITHUB_URL}
            target="_blank"
            rel="noreferrer"
            aria-label={t('donation.githubAriaLabel')}
            title={t('donation.githubAriaLabel')}
            onClick={(event) => {
              event.preventDefault()
              void openExternalUrl(GITHUB_URL)
            }}
            className="flex w-full items-center gap-3 rounded-lg border border-primary-dark/40 px-4 py-3 text-left transition-colors hover:border-primary-dark/60 hover:bg-primary-dark/20 focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none"
          >
            <span className="flex size-9 shrink-0 items-center justify-center rounded-md border border-primary-dark/40 bg-(--input-background) text-(--color-workbench-foreground)">
              <GithubLogoIcon className="size-5" aria-hidden="true" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-medium text-(--color-workbench-foreground)">
                {t('donation.followUs')}
              </span>
              <span className="mt-0.5 block truncate text-xs text-text-muted">github.com/luas10c/rift</span>
            </span>
            <ExternalLinkIcon className="size-4 shrink-0 text-text-muted" aria-hidden="true" />
          </a>

          <a
            href={DISCORD_URL}
            target="_blank"
            rel="noreferrer"
            aria-label={t('donation.discordAriaLabel')}
            title={t('donation.discordAriaLabel')}
            onClick={(event) => {
              event.preventDefault()
              void openExternalUrl(DISCORD_URL)
            }}
            className="flex w-full items-center gap-3 rounded-lg border border-primary-dark/40 px-4 py-3 text-left transition-colors hover:border-primary-dark/60 hover:bg-primary-dark/20 focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none"
          >
            <span className="flex size-9 shrink-0 items-center justify-center rounded-md border border-primary-dark/40 bg-(--input-background) text-(--color-workbench-foreground)">
              <DiscordIcon className="size-5" aria-hidden="true" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-medium text-(--color-workbench-foreground)">
                {t('donation.joinCommunity')}
              </span>
              <span className="mt-0.5 block truncate text-xs text-text-muted">discord.gg/HjM4ZJz6KH</span>
            </span>
            <ExternalLinkIcon className="size-4 shrink-0 text-text-muted" aria-hidden="true" />
          </a>
        </div>

        <div className="mt-4 flex justify-center">
          <Button type="button" variant="ghost" size="sm" onClick={() => onOpenChange(false)}>
            {t('donation.notNow')}
          </Button>
        </div>
      </Dialog.Content>
    </Dialog.Root>
  )
}
