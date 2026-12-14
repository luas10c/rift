import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { ReactComponent as ChevronDownIcon } from '#/assets/chevron-down.svg'
import copperCoinIcon from '#/assets/money/copper.gif'
import goldCoinIcon from '#/assets/money/gold.gif'
import silverCoinIcon from '#/assets/money/silver.gif'
import { MoneyDisplay, splitWowMoney } from '#/components/MoneyDisplay'
import { NumberField } from '#/components/NumberField'
import { Popover } from '#/components/Popover'
import { SELECT_TRIGGER_CLASS } from '#/components/SelectField'
import { cn } from '#/utils/cn'

export interface MoneyFieldProps {
  value: string
  onChange: (nextCopper: string) => void
  allowNegative?: boolean
  disabled?: boolean
  ariaLabel?: string
  className?: string
}

function parseNonNegativeInt(raw: string): number {
  const digits = raw.replace(/\D/g, '')
  if (digits === '') return 0
  const parsed = Number.parseInt(digits, 10)
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0
}

export function MoneyField({
  value,
  onChange,
  allowNegative = false,
  disabled = false,
  ariaLabel = 'Money',
  className
}: MoneyFieldProps) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)

  const numeric = Number(value)
  const safeNum = Number.isFinite(numeric) ? Math.trunc(numeric) : 0
  const { negative, gold, silver, copper } = splitWowMoney(safeNum)

  const emitParts = (nextGold: number, nextSilver: number, nextCopper: number, nextNegative = negative) => {
    const absTotal = Math.max(0, nextGold) * 10000 + Math.max(0, nextSilver) * 100 + Math.max(0, nextCopper)
    const signed = allowNegative && nextNegative && absTotal > 0 ? -absTotal : absTotal
    onChange(String(signed))
  }

  return (
    <Popover.Root open={open} onOpenChange={setOpen} className="relative inline-block w-full">
      <Popover.Trigger asChild>
        <button
          type="button"
          disabled={disabled}
          aria-label={ariaLabel}
          className={cn(SELECT_TRIGGER_CLASS, 'h-8 px-2.5 text-body', className)}
        >
          <span className="flex min-w-0 flex-1 items-center truncate">
            <MoneyDisplay
              amount={safeNum}
              showZero
              className={cn(safeNum === 0 && 'opacity-60')}
            />
          </span>
          <ChevronDownIcon className="ml-1.5 size-3.5 shrink-0 text-text-muted" aria-hidden="true" />
        </button>
      </Popover.Trigger>

      <Popover.Content align="start" sideOffset={4} className="w-76 p-3">
        <div className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <MoneyDisplay amount={safeNum} showZero className="text-[13.5px] font-medium" />
            {safeNum !== 0 && (
              <button
                type="button"
                onClick={() => onChange('0')}
                className="cursor-pointer rounded px-1.5 py-0.5 text-caption font-medium text-text-muted transition-colors hover:bg-surface-elevated hover:text-fg"
              >
                {t('moneyField.clear')}
              </button>
            )}
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div className="flex flex-col gap-1">
              <span className="flex items-center gap-1 text-caption font-medium text-text-muted">
                <img src={goldCoinIcon} alt="" width={12} height={12} draggable={false} className="size-3 shrink-0" />
                {t('moneyField.gold')}
              </span>
              <NumberField
                value={String(gold)}
                min={0}
                stepper={false}
                onFocus={(e) => e.currentTarget.select()}
                onChange={(e) => emitParts(parseNonNegativeInt(e.target.value), silver, copper)}
                aria-label={`${ariaLabel} (${t('moneyField.gold')})`}
                className="h-8"
              />
            </div>

            <div className="flex flex-col gap-1">
              <span className="flex items-center gap-1 text-caption font-medium text-text-muted">
                <img src={silverCoinIcon} alt="" width={12} height={12} draggable={false} className="size-3 shrink-0" />
                {t('moneyField.silver')}
              </span>
              <NumberField
                value={String(silver)}
                min={0}
                max={99}
                stepper={false}
                onFocus={(e) => e.currentTarget.select()}
                onChange={(e) => emitParts(gold, parseNonNegativeInt(e.target.value), copper)}
                aria-label={`${ariaLabel} (${t('moneyField.silver')})`}
                className="h-8"
              />
            </div>

            <div className="flex flex-col gap-1">
              <span className="flex items-center gap-1 text-caption font-medium text-text-muted">
                <img src={copperCoinIcon} alt="" width={12} height={12} draggable={false} className="size-3 shrink-0" />
                {t('moneyField.copper')}
              </span>
              <NumberField
                value={String(copper)}
                min={0}
                max={99}
                stepper={false}
                onFocus={(e) => e.currentTarget.select()}
                onChange={(e) => emitParts(gold, silver, parseNonNegativeInt(e.target.value))}
                aria-label={`${ariaLabel} (${t('moneyField.copper')})`}
                className="h-8"
              />
            </div>
          </div>

          <div className="flex items-end gap-2 border-t border-(--input-border-color)/60 pt-2.5">
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              <span className="text-caption font-medium text-text-muted">
                {t('moneyField.rawCopper')}
              </span>
              <NumberField
                value={String(safeNum)}
                min={allowNegative ? undefined : 0}
                stepper={false}
                onFocus={(e) => e.currentTarget.select()}
                onChange={(e) => {
                  const raw = e.target.value.trim()
                  if (raw === '' || raw === '-') {
                    onChange('0')
                    return
                  }
                  const parsed = Number.parseInt(raw, 10)
                  if (Number.isFinite(parsed)) {
                    onChange(String(allowNegative ? parsed : Math.max(0, parsed)))
                  }
                }}
                aria-label={`${ariaLabel} (${t('moneyField.rawCopper')})`}
                className="h-8"
              />
            </div>

            {allowNegative && (
              <button
                type="button"
                onClick={() => emitParts(gold, silver, copper, !negative)}
                aria-pressed={negative}
                className={cn(
                  'h-8 shrink-0 cursor-pointer rounded-field border px-2.5 text-caption font-medium transition-colors',
                  negative
                    ? 'border-red-500/40 bg-red-500/15 text-red-300 hover:bg-red-500/25'
                    : 'border-(--input-border-color) bg-(--input-background) text-text-muted hover:text-fg'
                )}
              >
                {negative ? t('moneyField.negative') : t('moneyField.positive')}
              </button>
            )}
          </div>
        </div>
      </Popover.Content>
    </Popover.Root>
  )
}
