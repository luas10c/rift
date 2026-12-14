import { useTranslation } from 'react-i18next'
import { openUrl } from '@tauri-apps/plugin-opener'

import { Dialog } from '#/components/Dialog'
import { Button } from '#/components/Button'
import { ReactComponent as CloseIcon } from '#/assets/x.svg'
import { ReactComponent as LogoMinimal } from '#/assets/logo-minimal.svg'
import { getAboutInfo, formatAboutCopyText, type AboutInfo } from '#/utils/about-info'
import { CopyButton } from '#/components/CopyButton'
import { GITHUB_URL } from '#/components/DonationDialog'
import { toast } from '#/components/Toaster'

export type AboutDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  info?: AboutInfo
}

export function AboutDialog({ open, onOpenChange, info: customInfo }: AboutDialogProps) {
  const { t } = useTranslation()
  const info = customInfo ?? getAboutInfo()

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Overlay />
      <Dialog.Content
        anchor="center"
        data-testid="about-dialog"
        className="w-full max-w-120 border border-(--input-border-color) bg-(--color-workbench-background) p-6 shadow-2xl"
      >
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex size-11 shrink-0 items-center justify-center rounded-xl border border-accent/25 bg-accent/10 text-accent shadow-xs">
              <LogoMinimal className="size-6 text-accent" aria-label={t('titlebar.about.logoAlt')} />
            </div>
            <div>
              <Dialog.Title className="text-xl font-bold tracking-tight text-(--workbench-foreground)">
                {info.appName}
              </Dialog.Title>
              <Dialog.Description className="mt-0.5 text-xs text-text-muted">
                {t('titlebar.about.description')}
              </Dialog.Description>
            </div>
          </div>

          <Dialog.Close
            className="flex size-8 items-center justify-center rounded-md text-text-muted transition-colors hover:bg-(--button-ghost-hover-background) hover:text-(--workbench-foreground) focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none"
            aria-label={t('titlebar.about.closeAriaLabel')}
          >
            <CloseIcon className="size-4" />
          </Dialog.Close>
        </div>

        <div className="mt-5 rounded-lg border border-(--input-border-color) bg-(--input-background)/70 p-3.5 text-xs">
          <dl className="grid grid-cols-[minmax(80px,auto)_1fr] gap-x-2 gap-y-1.5 font-mono">
            <dt className="font-sans font-medium text-text-muted">
              {t('titlebar.about.version')}
              :
            </dt>
            <dd className="font-semibold text-(--workbench-foreground) select-text">{info.version}</dd>

            <dt className="font-sans font-medium text-text-muted">
              {t('titlebar.about.commit')}
              :
            </dt>
            <dd className="truncate text-(--workbench-foreground) select-text" title={info.commit}>{info.commit}</dd>

            <dt className="font-sans font-medium text-text-muted">
              {t('titlebar.about.date')}
              :
            </dt>
            <dd className="text-(--workbench-foreground) select-text">{info.date}</dd>

            <dt className="font-sans font-medium text-text-muted">
              {t('titlebar.about.tauri')}
              :
            </dt>
            <dd className="text-(--workbench-foreground) select-text">{info.tauri}</dd>

            <dt className="font-sans font-medium text-text-muted">
              {t('titlebar.about.os')}
              :
            </dt>
            <dd className="truncate text-(--workbench-foreground) select-text" title={info.os}>{info.os}</dd>

            <dt className="font-sans font-medium text-text-muted">
              {t('titlebar.about.webview')}
              :
            </dt>
            <dd className="truncate text-caption text-text-muted/80 select-text" title={info.webview}>{info.webview}</dd>
          </dl>
        </div>

        <div className="mt-6 flex items-center justify-between gap-3">
          <a
            href={GITHUB_URL}
            onClick={(event) => {
              event.preventDefault()
              void openUrl(GITHUB_URL).catch(() => toast.error(t('titlebar.about.openGithubError')))
            }}
            className="text-xs text-text-muted transition-colors hover:text-accent hover:underline"
          >
            {t('titlebar.about.github')}
          </a>

          <div className="flex items-center gap-2">
            <CopyButton
              value={formatAboutCopyText(info)}
              variant="outline"
              size="sm"
              className="gap-1.5 text-xs"
              copiedLabel={t('titlebar.about.copiedBtn')}
              onCopied={() => toast.success(t('titlebar.about.copied'))}
              onCopyError={() => toast.error(t('titlebar.about.copyError'))}
            >
              {t('titlebar.about.copy')}
            </CopyButton>
            <Button
              type="button"
              variant="primary"
              size="sm"
              onClick={() => onOpenChange(false)}
              className="px-5 text-xs"
            >
              {t('titlebar.about.close')}
            </Button>
          </div>
        </div>
      </Dialog.Content>
    </Dialog.Root>
  )
}
