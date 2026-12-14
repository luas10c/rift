import copperCoinIcon from '#/assets/money/copper.gif'
import goldCoinIcon from '#/assets/money/gold.gif'
import silverCoinIcon from '#/assets/money/silver.gif'
import { cn } from '#/utils/cn'

export interface MoneyDisplayProps {
  amount: number | string | null | undefined
  showZero?: boolean
  emptyFallback?: string
  className?: string
}

export function splitWowMoney(raw: number): { negative: boolean, gold: number, silver: number, copper: number } {
  const truncated = Math.trunc(raw)
  const negative = truncated < 0
  const abs = Math.abs(truncated)
  const gold = Math.floor(abs / 10000)
  const silver = Math.floor((abs % 10000) / 100)
  const copper = abs % 100
  return { negative, gold, silver, copper }
}

export function MoneyDisplay({
  amount,
  showZero = false,
  emptyFallback = '—',
  className
}: MoneyDisplayProps) {
  const num = typeof amount === 'number' ? amount : Number(amount ?? '')
  if (!Number.isFinite(num) || (num === 0 && !showZero)) {
    return <span className={cn('text-text-muted', className)}>{emptyFallback}</span>
  }

  const { negative, gold, silver, copper } = splitWowMoney(num)

  return (
    <span className={cn('inline-flex items-center gap-1.5 font-mono text-body tabular-nums', className)}>
      {negative && <span className="text-red-400">-</span>}
      {gold > 0 && (
        <span className="inline-flex items-center gap-0.5 text-(--color-workbench-foreground)">
          <span>{gold}</span>
          <img src={goldCoinIcon} alt="Gold" width={13} height={13} draggable={false} className="size-3.25 shrink-0" />
        </span>
      )}
      {silver > 0 && (
        <span className="inline-flex items-center gap-0.5 text-(--color-workbench-foreground)">
          <span>{silver}</span>
          <img src={silverCoinIcon} alt="Silver" width={13} height={13} draggable={false} className="size-3.25 shrink-0" />
        </span>
      )}
      {(copper > 0 || (gold === 0 && silver === 0)) && (
        <span className="inline-flex items-center gap-0.5 text-(--color-workbench-foreground)">
          <span>{copper}</span>
          <img src={copperCoinIcon} alt="Copper" width={13} height={13} draggable={false} className="size-3.25 shrink-0" />
        </span>
      )}
    </span>
  )
}
