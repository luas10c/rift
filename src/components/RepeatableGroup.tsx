import { useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { ReactComponent as DotsSixVerticalIcon } from '#/assets/dots-six-vertical.svg'
import { ReactComponent as PlusIcon } from '#/assets/plus.svg'
import { ReactComponent as CloseIcon } from '#/assets/x.svg'
import { Tooltip } from '#/components/Tooltip'
import { cn } from '#/utils/cn'

export type RepeatableGroupProps = {
  /**
   * Number of rows to render, owned by the caller (initialized from the
   * loaded record's non-empty rows; add/remove adjust it without touching
   * field data until the user types).
   */
  count: number
  max: number
  onAdd: () => void
  /** When provided, rows get a remove (clear) affordance. */
  onRemove?: (index: number) => void
  /** When provided and count > 1, rows get a drag handle and keyboard ↑/↓ reordering. */
  onReorder?: (fromIndex: number, toIndex: number) => void
  /** Overrides when the remove button shows for a row (defaults to count > 1). */
  showRemove?: (index: number) => boolean
  renderRow: (index: number) => ReactNode
  addLabel: string
  /** Accessible label for a row's remove button; receives the zero-based index. */
  removeLabel?: (index: number) => string
  /** Accessible label for a row's reorder handle; receives the zero-based index. */
  reorderLabel?: (index: number) => string
  className?: string
  rowClassName?: string
}

/**
 * Repeatable rows (item stats, spells, sockets…) that only render rows the
 * user actually uses, plus a single empty row so the first entry is
 * discoverable — instead of N fixed empty cards.
 */
export function RepeatableGroup({
  count,
  max,
  onAdd,
  onRemove,
  onReorder,
  showRemove,
  renderRow,
  addLabel,
  removeLabel,
  reorderLabel,
  className,
  rowClassName
}: RepeatableGroupProps) {
  const { t } = useTranslation()
  const visibleCount = Math.min(Math.max(count, 1), Math.max(max, 1))
  const canAdd = visibleCount < max
  const canReorder = Boolean(onReorder) && visibleCount > 1

  const [dragIndex, setDragIndex] = useState<number | null>(null)
  const [overIndex, setOverIndex] = useState<number | null>(null)
  const rowElementsRef = useRef<Array<HTMLDivElement | null>>([])

  const clearDrag = () => {
    setDragIndex(null)
    setOverIndex(null)
  }

  return (
    <div className={cn('flex flex-col gap-2', className)}>
      {Array.from({ length: visibleCount }, (_, index) => {
        const isDragging = dragIndex === index
        const isDropBefore = dragIndex !== null && overIndex === index && dragIndex > index
        const isDropAfter = dragIndex !== null && overIndex === index && dragIndex < index

        return (
          <div
            key={index}
            ref={(el) => {
              rowElementsRef.current[index] = el
            }}
            data-dragging={isDragging ? 'true' : undefined}
            onDragOver={canReorder
              ? (event) => {
                  if (dragIndex === null) return
                  event.preventDefault()
                  event.dataTransfer.dropEffect = 'move'
                  if (overIndex !== index) setOverIndex(index)
                }
              : undefined}
            onDrop={canReorder
              ? (event) => {
                  event.preventDefault()
                  const rawFrom = dragIndex ?? Number(event.dataTransfer.getData('text/plain'))
                  if (Number.isInteger(rawFrom) && rawFrom >= 0 && rawFrom < visibleCount && rawFrom !== index) {
                    onReorder?.(rawFrom, index)
                  }
                  clearDrag()
                }
              : undefined}
            className={cn(
              'relative min-w-0 transition-opacity',
              canReorder && 'flex items-stretch gap-1.5',
              isDragging && 'opacity-45',
              rowClassName
            )}
          >
            {isDropBefore && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 -top-1.5 z-10 h-0.5 rounded-full bg-accent"
              />
            )}
            {isDropAfter && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 -bottom-1.5 z-10 h-0.5 rounded-full bg-accent"
              />
            )}

            {canReorder && (
              <Tooltip.Root>
                <Tooltip.Trigger asChild>
                  <button
                    type="button"
                    draggable
                    onDragStart={(event) => {
                      setDragIndex(index)
                      setOverIndex(index)
                      event.dataTransfer.effectAllowed = 'move'
                      event.dataTransfer.setData('text/plain', String(index))
                      const rowEl = rowElementsRef.current[index]
                      if (rowEl && typeof event.dataTransfer.setDragImage === 'function') {
                        event.dataTransfer.setDragImage(rowEl, 16, 20)
                      }
                    }}
                    onDragEnd={clearDrag}
                    onKeyDown={(event) => {
                      if (event.key === 'ArrowUp' && index > 0) {
                        event.preventDefault()
                        onReorder?.(index, index - 1)
                      } else if (event.key === 'ArrowDown' && index < visibleCount - 1) {
                        event.preventDefault()
                        onReorder?.(index, index + 1)
                      }
                    }}
                    aria-label={reorderLabel ? reorderLabel(index) : t('form.reorderRow', { index: index + 1 })}
                    className="flex w-7 shrink-0 cursor-grab items-center justify-center rounded-md border border-transparent text-fg-secondary transition-colors outline-none hover:border-line hover:bg-surface-elevated hover:text-fg focus-visible:ring-2 focus-visible:ring-accent/40 active:cursor-grabbing"
                  >
                    <DotsSixVerticalIcon className="size-5" aria-hidden="true" />
                  </button>
                </Tooltip.Trigger>
                <Tooltip.Content side="top" sideOffset={6} className="max-w-md">
                  {reorderLabel ? reorderLabel(index) : t('form.reorderRow', { index: index + 1 })}
                  <Tooltip.Arrow />
                </Tooltip.Content>
              </Tooltip.Root>
            )}

            <div className={cn('relative min-w-0', canReorder && 'flex-1')}>
              {renderRow(index)}
              {onRemove && (showRemove ? showRemove(index) : visibleCount > 1) && (
                <Tooltip.Root>
                  <Tooltip.Trigger asChild>
                    <button
                      type="button"
                      onClick={() => onRemove(index)}
                      aria-label={removeLabel ? removeLabel(index) : t('form.removeRow', { index: index + 1 })}
                      className="absolute top-1.5 right-1.5 flex size-6 cursor-pointer items-center justify-center rounded-md text-fg-disabled transition-colors outline-none hover:bg-surface-elevated hover:text-error focus-visible:ring-2 focus-visible:ring-accent/40"
                    >
                      <CloseIcon className="size-3.5" aria-hidden="true" />
                    </button>
                  </Tooltip.Trigger>
                  <Tooltip.Content side="top" sideOffset={6}>
                    {removeLabel ? removeLabel(index) : t('form.removeRow', { index: index + 1 })}
                    <Tooltip.Arrow />
                  </Tooltip.Content>
                </Tooltip.Root>
              )}
            </div>
          </div>
        )
      })}
      {canAdd && (
        <button
          type="button"
          onClick={onAdd}
          className="flex h-8 cursor-pointer items-center justify-center gap-1.5 rounded-field border border-dashed border-line text-body font-medium text-fg-secondary transition-colors outline-none hover:border-accent/60 hover:text-accent focus-visible:ring-2 focus-visible:ring-accent/40"
        >
          <PlusIcon className="size-4" aria-hidden="true" />
          {addLabel}
        </button>
      )}
    </div>
  )
}
