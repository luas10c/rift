import type { ReactNode } from 'react'

import { cn } from '#/utils/cn'

export const RESULTS_CARD_CLASS = 'mt-3 overflow-hidden rounded-xl border border-(--input-border-color) bg-card'

export function ResultsCard({ children, className }: { children: ReactNode, className?: string }) {
  return <div className={cn(RESULTS_CARD_CLASS, className)}>{children}</div>
}
