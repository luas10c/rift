import { Skeleton } from '#/components/Skeleton'

export function EntityFormSkeleton({ label }: { label?: string }) {
  return (
    <div
      className="mt-3 shrink-0 overflow-hidden rounded-xl border border-(--input-border-color) bg-card p-4"
      role={label ? 'status' : undefined}
      aria-busy={label ? true : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      data-testid="entity-form-skeleton"
    >
      {label && <span className="sr-only">{label}</span>}
      <div className="flex items-center gap-4">
        <Skeleton className="size-16 shrink-0" />
        <div className="flex-1 space-y-2">
          <Skeleton className="h-6 w-1/3" />
          <Skeleton className="h-4 w-1/2" />
        </div>
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className="space-y-2">
            <Skeleton className="h-3 w-24" />
            <Skeleton className="h-9 w-full" />
          </div>
        ))}
      </div>
      <Skeleton className="h-9 w-24" />
    </div>
  )
}
