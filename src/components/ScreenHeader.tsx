import type { ReactNode } from 'react'

import { cn } from '#/utils/cn'

export type ScreenHeaderProps = {
  icon: ReactNode
  title: string
  actions?: ReactNode
  className?: string
}

export function ScreenHeader({ icon, title, actions, className }: ScreenHeaderProps) {
  return (
    <div
      className={cn(
        'flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-(--input-border-color) bg-card/40 px-4 py-2.5',
        className
      )}
    >
      <div className="flex items-center gap-2">
        {icon}
        <h1 className="text-[15px] font-semibold text-(--color-workbench-foreground)">
          {title}
        </h1>
      </div>
      {actions && (
        <div className="flex flex-wrap items-center gap-1.5">
          {actions}
        </div>
      )}
    </div>
  )
}
