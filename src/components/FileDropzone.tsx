import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { ReactComponent as ClearXsSvg } from '#/assets/clear-xs.svg'
import { ReactComponent as FileUpSvg } from '#/assets/file-up.svg'
import { Label } from '#/components/Label'
import { cn } from '#/utils/cn'

export type FileDropzoneProps = {
  id: string
  label?: string
  ariaLabel?: string
  value?: string
  hint?: string
  replaceHint?: string
  description?: string
  error?: string
  disabled?: boolean
  accept?: string
  onBrowse?: () => void
  onChange?: (path: string) => void
  onClear?: () => void
  className?: string
}

export function FileDropzone({
  id,
  label,
  ariaLabel,
  value,
  hint,
  replaceHint,
  description,
  error,
  disabled = false,
  accept,
  onBrowse,
  onChange,
  onClear,
  className
}: FileDropzoneProps) {
  const { t } = useTranslation()
  const inputRef = useRef<HTMLInputElement | null>(null)
  const [dragging, setDragging] = useState(false)
  const hasValue = Boolean(value)
  const accessibleName = ariaLabel ?? label ?? hint ?? 'Selecionar arquivo'

  const triggerPick = () => {
    if (disabled) return
    if (onBrowse) onBrowse()
    else inputRef.current?.click()
  }

  return (
    <div className={cn('flex w-full flex-col gap-1.5', className)}>
      {label && <Label htmlFor={id}>{label}</Label>}
      <div data-slot="attachment" dir="ltr" className="relative flex w-full flex-col gap-2">
        <button
          type="button"
          id={id}
          aria-label={accessibleName}
          disabled={disabled}
          aria-invalid={Boolean(error)}
          aria-describedby={description ? `${id}-description` : undefined}
          data-slot="attachment-dropzone"
          data-dragging={dragging ? '' : undefined}
          data-invalid={error ? '' : undefined}
          data-disabled={disabled ? '' : undefined}
          onClick={triggerPick}
          onKeyDown={(event) => {
            if (event.key === 'Enter' || event.key === ' ') {
              event.preventDefault()
              triggerPick()
            }
          }}
          onDragOver={(event) => {
            event.preventDefault()
            if (!disabled) setDragging(true)
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(event) => {
            event.preventDefault()
            setDragging(false)
            if (disabled) return
            const file = event.dataTransfer.files?.[0]
            if (!file) return
            const path = (file as File & { path?: string }).path || file.name
            onChange?.(path)
          }}
          className={cn(
            'relative flex w-full flex-row items-center justify-center gap-3 rounded-lg border-2 border-dashed px-4 py-3 transition-colors outline-none select-none',
            'focus-visible:border-accent/50',
            !disabled && !error && 'border-primary-dark/50 hover:border-accent/40 hover:bg-accent/8',
            dragging && 'border-accent/40 bg-accent/10',
            error && 'border-red-500/50 bg-red-500/5',
            disabled && 'pointer-events-none opacity-60'
          )}
        >
          <FileUpSvg
            className={cn(
              'size-5 shrink-0',
              hasValue ? 'text-accent' : 'text-text-muted',
              error && 'text-red-400'
            )}
            aria-hidden="true"
          />
          <div className="min-w-0 flex-1 text-left">
            {hasValue
              ? (
                  <>
                    <p className="truncate text-sm font-medium text-(--color-workbench-foreground)">
                      {value}
                    </p>
                    <p className="text-xs text-text-muted">
                      {replaceHint ?? t('common.fileDropzone.replace', 'Clique para substituir o arquivo')}
                    </p>
                  </>
                )
              : (
                  <>
                    <p className="text-sm font-medium text-(--color-workbench-foreground)">
                      {hint || t('common.fileDropzone.prompt', 'Solte o arquivo aqui ou clique para selecionar')}
                    </p>
                    {description && (
                      <p id={`${id}-description`} className="text-xs text-text-muted">
                        {description}
                      </p>
                    )}
                  </>
                )}
          </div>
        </button>

        {hasValue && onClear && !disabled && (
          <button
            type="button"
            aria-label={t('common.fileDropzone.clear', {
              label: accessibleName,
              defaultValue: `Limpar ${accessibleName}`
            })}
            onClick={(event) => {
              event.stopPropagation()
              onClear()
            }}
            className="absolute top-1/2 right-2 flex size-6 -translate-y-1/2 items-center justify-center rounded-md text-text-muted transition-colors hover:bg-(--button-ghost-hover-background) hover:text-(--color-workbench-foreground) focus-visible:ring-2 focus-visible:ring-(--focus-ring-color) focus-visible:outline-none"
          >
            <ClearXsSvg className="size-3" aria-hidden="true" />
          </button>
        )}

        <input
          ref={inputRef}
          type="file"
          accept={accept}
          aria-label={accessibleName}
          tabIndex={-1}
          className="sr-only"
          onChange={(event) => {
            const file = event.target.files?.[0]
            if (!file) return
            const path = (file as File & { path?: string }).path || file.name
            onChange?.(path)
            event.target.value = ''
          }}
        />
      </div>
      {error && (
        <span role="alert" className="text-xs leading-tight text-red-400">
          {error}
        </span>
      )}
    </div>
  )
}
