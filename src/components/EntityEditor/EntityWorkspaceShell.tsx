import { useState, type ReactNode } from 'react'

import { ReactComponent as EyeIcon } from '#/assets/eye.svg'
import { Drawer } from '#/components/Drawer'
import { ResizablePanel } from '#/components/ResizablePanel'
import { INSPECTOR_DRAWER_QUERY, readPersistedWidth, useMediaQuery, writePersistedWidth } from '#/hooks/use-media-query'
import { cn } from '#/utils/cn'

export type EntityWorkspaceShellProps = {
  /** Left search/results panel (320px default, resizable, collapsible). */
  searchPanel?: ReactNode
  /** Right inspector (360px default); becomes a drawer below 1440px. */
  inspector?: ReactNode
  children: ReactNode
  /** Accessible label for the search panel resize handle (when a search panel is given). */
  searchLabel?: string
  /** Accessible label for the inspector panel resize handle (when an inspector is given). */
  inspectorLabel?: string
  /** Localized toggle labels (inspector drawer button). */
  inspectorToggleLabel?: string
  searchWidthStorageKey?: string
  inspectorWidthStorageKey?: string
  defaultSearchWidth?: number
  defaultInspectorWidth?: number
  searchCollapsed?: boolean
  onSearchCollapsedChange?: (collapsed: boolean) => void
  inspectorCollapsed?: boolean
  onInspectorCollapsedChange?: (collapsed: boolean) => void
  inspectorOpen?: boolean
  onInspectorOpenChange?: (open: boolean) => void
  className?: string
}

function clampWidth(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

export function EntityWorkspaceShell({
  searchPanel,
  inspector,
  children,
  searchLabel,
  inspectorLabel,
  inspectorToggleLabel,
  searchWidthStorageKey = 'rift:workspace:search-width',
  inspectorWidthStorageKey = 'rift:workspace:inspector-width',
  defaultSearchWidth = 320,
  defaultInspectorWidth = 360,
  searchCollapsed: searchCollapsedProp,
  onSearchCollapsedChange,
  inspectorCollapsed: inspectorCollapsedProp,
  onInspectorCollapsedChange,
  inspectorOpen: inspectorOpenProp,
  onInspectorOpenChange,
  className
}: EntityWorkspaceShellProps) {
  const isNarrow = useMediaQuery(INSPECTOR_DRAWER_QUERY)

  const [searchWidth, setSearchWidth] = useState(() =>
    clampWidth(readPersistedWidth(searchWidthStorageKey) ?? defaultSearchWidth, 240, 480))
  const [inspectorWidth, setInspectorWidth] = useState(() =>
    clampWidth(readPersistedWidth(inspectorWidthStorageKey) ?? defaultInspectorWidth, 280, 560))
  const [searchCollapsedUncontrolled, setSearchCollapsedUncontrolled] = useState(false)
  const [inspectorCollapsedUncontrolled, setInspectorCollapsedUncontrolled] = useState(false)
  const [inspectorOpenUncontrolled, setInspectorOpenUncontrolled] = useState(false)

  const searchCollapsed = searchCollapsedProp ?? searchCollapsedUncontrolled
  const inspectorCollapsed = inspectorCollapsedProp ?? inspectorCollapsedUncontrolled
  const inspectorOpen = inspectorOpenProp ?? inspectorOpenUncontrolled

  const setSearchCollapsed = (collapsed: boolean) => {
    if (searchCollapsedProp === undefined) setSearchCollapsedUncontrolled(collapsed)
    onSearchCollapsedChange?.(collapsed)
  }

  const setInspectorCollapsed = (collapsed: boolean) => {
    if (inspectorCollapsedProp === undefined) setInspectorCollapsedUncontrolled(collapsed)
    onInspectorCollapsedChange?.(collapsed)
  }

  const setInspectorOpen = (open: boolean) => {
    if (inspectorOpenProp === undefined) setInspectorOpenUncontrolled(open)
    onInspectorOpenChange?.(open)
  }

  const handleSearchWidth = (width: number) => {
    setSearchWidth(width)
    writePersistedWidth(searchWidthStorageKey, width)
  }

  const handleInspectorWidth = (width: number) => {
    setInspectorWidth(width)
    writePersistedWidth(inspectorWidthStorageKey, width)
  }

  return (
    <div data-testid="entity-workspace-shell" className={cn('flex h-full min-h-0 min-w-0 flex-1', className)}>
      {searchPanel && (
        <ResizablePanel
          side="left"
          ariaLabel={searchLabel ?? ''}
          width={searchWidth}
          defaultWidth={defaultSearchWidth}
          minWidth={240}
          maxWidth={480}
          onWidthChange={handleSearchWidth}
          collapsed={searchCollapsed}
          onCollapsedChange={setSearchCollapsed}
        >
          {searchPanel}
        </ResizablePanel>
      )}

      <div className="relative flex h-full min-h-0 min-w-0 flex-1 flex-col">
        {children}
        {inspector && isNarrow && (
          <button
            type="button"
            aria-expanded={inspectorOpen}
            aria-label={inspectorToggleLabel ?? inspectorLabel}
            title={inspectorToggleLabel ?? inspectorLabel}
            onClick={() => setInspectorOpen(!inspectorOpen)}
            className="absolute top-2 right-2 z-20 flex size-8 cursor-pointer items-center justify-center rounded-field border border-line bg-surface text-fg-secondary shadow-(--shadow-menu) transition-colors outline-none hover:text-fg focus-visible:ring-2 focus-visible:ring-accent/40"
          >
            <EyeIcon className="size-4" aria-hidden="true" />
          </button>
        )}
      </div>

      {inspector && !isNarrow && (
        <ResizablePanel
          side="right"
          ariaLabel={inspectorLabel ?? ''}
          width={inspectorWidth}
          defaultWidth={defaultInspectorWidth}
          minWidth={280}
          maxWidth={560}
          onWidthChange={handleInspectorWidth}
          collapsed={inspectorCollapsed}
          onCollapsedChange={setInspectorCollapsed}
        >
          {inspector}
        </ResizablePanel>
      )}

      {inspector && isNarrow && (
        <Drawer.Root direction="right" open={inspectorOpen} onOpenChange={setInspectorOpen}>
          <Drawer.Portal>
            <Drawer.Overlay />
            <Drawer.Content>
              <Drawer.Title className="sr-only">{inspectorLabel}</Drawer.Title>
              <Drawer.Handle aria-label={inspectorToggleLabel ?? inspectorLabel} />
              <div className="flex h-full min-h-0 flex-col">{inspector}</div>
            </Drawer.Content>
          </Drawer.Portal>
        </Drawer.Root>
      )}
    </div>
  )
}
