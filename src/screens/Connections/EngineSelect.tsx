import { useId, useState, type ComponentPropsWithRef } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'

import { ReactComponent as ExternalLinkSvg } from '#/assets/external-link.svg'
import { ReactComponent as CheckIcon } from '#/assets/check.svg'
import { ReactComponent as ChevronDownIcon } from '#/assets/chevron-down.svg'
import { ReactComponent as WarningIcon } from '#/assets/warning.svg'
import { Popover } from '#/components/Popover'
import { isBuiltinEngineId } from '#/engines/registry'
import { useEngines } from '#/engines/use-engines'
import { cn } from '#/utils/cn'

const TRIGGER_SIZE_CLASSES = {
  sm: 'h-9 px-3 text-[13px]',
  md: 'h-10 px-3.5 text-sm'
} as const

const OPTION_SIZE_CLASSES = {
  sm: 'px-2.5 py-1.5 text-[13px]',
  md: 'px-3 py-2 text-sm'
} as const

export interface EngineSelectProps extends Omit<ComponentPropsWithRef<'button'>, 'value' | 'onChange'> {
  value?: string
  defaultValue?: string
  onValueChange?: (value: string) => void
  onChange?: (event: { target: { value: string } }) => void
  size?: keyof typeof TRIGGER_SIZE_CLASSES
  matchTriggerWidth?: boolean
  rootClassName?: string
}

export function EngineSelect({
  id,
  value,
  defaultValue,
  onValueChange,
  onChange,
  disabled = false,
  size = 'md',
  matchTriggerWidth = true,
  rootClassName,
  className,
  style,
  ref,
  ...rest
}: EngineSelectProps) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { engines } = useEngines()
  const fallbackId = useId()
  const triggerId = id || fallbackId

  const [open, setOpen] = useState(false)
  const [uncontrolledValue, setUncontrolledValue] = useState(defaultValue ?? value ?? engines[0]?.id ?? '')
  const currentValue = value === undefined ? uncontrolledValue : value
  const selectedEngine = engines.find((entry) => entry.id === currentValue)
  const isMissingEngine = Boolean(currentValue && !selectedEngine)

  const handleSelect = (engineId: string) => {
    if (disabled) return
    setUncontrolledValue(engineId)
    onValueChange?.(engineId)
    onChange?.({ target: { value: engineId } })
    setOpen(false)
  }

  const handleManageExtensions = (event: React.MouseEvent<HTMLButtonElement>) => {
    event.preventDefault()
    event.stopPropagation()
    setOpen(false)
    try {
      void navigate({ to: '/extensions' })
    } catch {
      // ignore navigation outside router
    }
  }

  return (
    <Popover.Root open={open} onOpenChange={(nextOpen) => !disabled && setOpen(nextOpen)} className={cn('relative inline-block w-full', rootClassName)}>
      <Popover.Trigger asChild>
        <button
          ref={ref}
          id={triggerId}
          type="button"
          disabled={disabled}
          data-state={open ? 'open' : 'closed'}
          aria-haspopup="listbox"
          aria-expanded={open}
          className={cn(
            'group relative inline-flex w-full min-w-0 items-center justify-between overflow-hidden rounded-field border text-left shadow-xs transition-colors outline-none select-none',
            'border-(--input-border-color) bg-(--input-background) text-(--input-foreground)',
            'hover:border-(--input-focus-border-color)/50',
            'focus:border-(--input-focus-border-color)',
            open && 'border-(--input-focus-border-color)',
            isMissingEngine && 'border-amber-500/50 bg-amber-500/5 text-amber-300',
            engines.length === 0 && 'border-red-500/40 text-text-muted',
            disabled && 'cursor-not-allowed opacity-60',
            TRIGGER_SIZE_CLASSES[size],
            className
          )}
          style={{
            borderRadius: 'var(--field-border-radius, var(--input-border-radius, 0.5rem))',
            ...style
          }}
          {...rest}
        >
          <div className="flex min-w-0 flex-1 items-center gap-2">
            {isMissingEngine
              ? (
                  <>
                    <WarningIcon className="size-4 shrink-0 text-amber-400" />
                    <span className="truncate font-medium text-amber-300">{currentValue}</span>
                    <span className="shrink-0 rounded bg-amber-500/20 px-1.5 py-0.5 text-caption font-medium text-amber-300">
                      {t('connections.engineSelect.missingWarningTitle', 'Extensão desativada ou não instalada')}
                    </span>
                  </>
                )
              : selectedEngine
                ? (
                    <>
                      <span className="truncate font-normal text-(--input-foreground)">{selectedEngine.label}</span>
                      {selectedEngine.build && (
                        <span className="shrink-0 rounded border border-(--input-border-color) bg-(--button-ghost-hover-background) px-1.5 py-0.5 text-caption font-medium text-text-muted">
                          Build
                          {' '}
                          {selectedEngine.build}
                        </span>
                      )}
                    </>
                  )
                : (
                    <span className="truncate text-(--input-placeholder)">
                      {t('connections.engineSelect.emptyTitle', 'Nenhuma engine ativa')}
                    </span>
                  )}
          </div>
          <ChevronDownIcon
            className={cn(
              'size-4 shrink-0 text-(--input-placeholder) transition-transform duration-200 group-hover:text-(--input-foreground)',
              open && 'rotate-180 text-(--input-foreground)'
            )}
          />
        </button>
      </Popover.Trigger>

      <Popover.Content
        matchTriggerWidth={matchTriggerWidth}
        sideOffset={4}
        maxHeightCap={320}
        align="start"
        className="z-50 flex flex-col overflow-hidden rounded-field border border-(--input-border-color) bg-(--input-background) text-(--input-foreground) shadow-md outline-none"
        style={{
          minWidth: '18rem',
          borderRadius: 'var(--field-border-radius, var(--input-border-radius, 0.5rem))'
        }}
      >
        {isMissingEngine && (
          <div className="border-b border-amber-500/20 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
            <div className="flex items-center gap-1.5 font-medium text-amber-300">
              <WarningIcon className="size-3.5 shrink-0" />
              <span>{t('connections.engineSelect.missingWarningTitle', 'Extensão Indisponível')}</span>
            </div>
            <p className="mt-1 text-caption leading-relaxed text-amber-200/80">
              {t('connections.engineSelect.missingWarningDesc', {
                engine: currentValue,
                defaultValue: `A engine "${currentValue}" desta conexão está desativada ou não está instalada.`
              })}
            </p>
          </div>
        )}

        <div role="listbox" tabIndex={0} aria-label={t('connections.engineSelect.title', 'Engines')} className="max-h-60 space-y-0.5 overflow-y-auto p-1">
          {engines.length > 0
            ? (
                engines.map((entry) => {
                  const selected = entry.id === currentValue
                  const builtin = isBuiltinEngineId(entry.id)
                  return (
                    <div
                      key={entry.id}
                      role="option"
                      tabIndex={0}
                      aria-label={entry.label}
                      aria-selected={selected}
                      onClick={() => handleSelect(entry.id)}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter' || event.key === ' ') {
                          event.preventDefault()
                          handleSelect(entry.id)
                        }
                      }}
                      style={{ borderRadius: 'calc(var(--field-border-radius, 0.5rem) - 3px)' }}
                      className={cn(
                        'group relative flex w-full cursor-pointer items-center justify-between gap-2.5 text-left transition-colors outline-none select-none',
                        OPTION_SIZE_CLASSES[size],
                        selected
                          ? 'bg-[color-mix(in_srgb,var(--color-accent)_14%,transparent)] font-medium text-(--color-workbench-foreground)'
                          : 'text-(--input-foreground) hover:bg-(--button-ghost-hover-background)'
                      )}
                    >
                      <div className="flex min-w-0 flex-1 items-center gap-2">
                        <span className="truncate">{entry.label}</span>
                        {entry.build && (
                          <span className="shrink-0 text-caption text-text-muted">
                            (
                            {entry.build}
                            )
                          </span>
                        )}
                        {!builtin && (
                          <span className="shrink-0 rounded border border-purple-500/20 bg-purple-500/15 px-1 py-0.5 text-micro font-medium text-purple-300">
                            {t('connections.engineSelect.extension', 'Extensão')}
                          </span>
                        )}
                        {entry.default && (
                          <span className="shrink-0 rounded bg-(--button-ghost-hover-background) px-1 py-0.5 text-micro font-medium text-text-muted">
                            {t('connections.engineSelect.default', 'Padrão')}
                          </span>
                        )}
                      </div>
                      <CheckIcon
                        className={cn(
                          'size-4 shrink-0 transition-opacity',
                          selected ? 'text-accent opacity-100' : 'opacity-0'
                        )}
                      />
                    </div>
                  )
                })
              )
            : (
                <div className="p-3 text-center text-xs text-text-muted">
                  <p>{t('connections.engineSelect.emptyTitle', 'Nenhuma engine ativa')}</p>
                  <button
                    type="button"
                    onClick={handleManageExtensions}
                    className="mt-2 inline-flex items-center gap-1 font-medium text-accent hover:underline"
                  >
                    <span>{t('connections.engineSelect.emptyAction', 'Gerenciar Extensões')}</span>
                    <ExternalLinkSvg className="size-3" aria-hidden="true" />
                  </button>
                </div>
              )}
        </div>

        <div className="border-t border-[color-mix(in_srgb,var(--input-border-color)_55%,transparent)] p-1">
          <button
            type="button"
            onClick={handleManageExtensions}
            style={{ borderRadius: 'calc(var(--field-border-radius, 0.5rem) - 3px)' }}
            className="flex w-full items-center justify-between gap-2 px-2.5 py-1.5 text-xs text-text-muted transition-colors hover:bg-(--button-ghost-hover-background) hover:text-(--color-workbench-foreground)"
          >
            <span>{t('connections.engineSelect.manage', 'Gerenciar Extensões...')}</span>
            <ExternalLinkSvg className="size-3 shrink-0 opacity-70" aria-hidden="true" />
          </button>
        </div>
      </Popover.Content>
    </Popover.Root>
  )
}
