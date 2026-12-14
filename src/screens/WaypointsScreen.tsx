import { useEffect, useEffectEvent, useState } from 'react'
import { useDebouncedValue } from '@tanstack/react-pacer'
import { useNavigate, useSearch } from '@tanstack/react-router'

import { useTranslation } from 'react-i18next'

import { ReactComponent as PlusIcon } from '#/assets/plus.svg'
import { ReactComponent as SparklesIcon } from '#/assets/sparkles.svg'
import { isAiChatAvailable } from '#/bridge/ai'
import { useAppConfig } from '#/bridge/config'
import { Button } from '#/components/Button'
import { EntityAiChatDrawer } from '#/components/EntityAi/EntityAiChatDrawer'
import { RefreshButton } from '#/components/RefreshButton'
import { ReactComponent as WaypointsIcon } from '#/assets/waypoints.svg'
import { EntityWorkspaceShell } from '#/components/EntityEditor/EntityWorkspaceShell'
import { useHotkeys } from '@tanstack/react-hotkeys'
import { Scrollable } from '#/components/Scrollable'
import { NumberField } from '#/components/NumberField'
import { SearchField } from '#/components/SearchField'
import { WaypointEditor } from '#/components/WaypointEditor'
import { executeQuery } from '#/bridge/database'
import { DEFAULT_ENGINE, normalizeEngine } from '#/engines'
import { useActiveConnection } from '#/state/connection'
import { cn } from '#/utils/cn'
import {
  resolveWaypointSchema,
  waypointNextIdSql,
  waypointSearchPathsQuery,
  type WaypointKind,
  type WaypointPathSummary
} from '#/utils/waypoint-sql'

type WaypointsLocationSearch = {
  kind?: WaypointKind
  pathId?: number
}

function normalizeKind(raw: unknown): WaypointKind | undefined {
  if (raw === 'spawn' || raw === 'smart') return raw
  return undefined
}

export function WaypointsScreen() {
  const { t } = useTranslation()
  const appConfig = useAppConfig()
  const aiEnabled = isAiChatAvailable(appConfig.ai)
  const [aiChatOpen, setAiChatOpen] = useState(false)
  const activeConnection = useActiveConnection()
  const hasConnection = activeConnection.connected
  const engine = normalizeEngine(activeConnection.engine ?? DEFAULT_ENGINE)
  const schema = (resolveWaypointSchema(engine))

  const navigate = useNavigate()
  const search = useSearch({ strict: false }) as WaypointsLocationSearch

  const routeKind = normalizeKind(search.kind)
  const routePathId = typeof search.pathId === 'number' && Number.isFinite(search.pathId) && search.pathId > 0
    ? Math.trunc(search.pathId)
    : null

  const [fallbackKind, setFallbackKind] = useState<WaypointKind>(routeKind ?? 'spawn')
  const [fallbackPathId, setFallbackPathId] = useState<number | null>(routePathId)

  const activeKind = routeKind ?? fallbackKind
  const activePathId = routePathId ?? fallbackPathId

  const [searchText, setSearchText] = useState('')
  const [debouncedSearch] = useDebouncedValue(searchText, { wait: 200 })
  const [quickInput, setQuickInput] = useState('')
  const [searchCollapsed, setSearchCollapsed] = useState(false)

  useHotkeys([
    {
      hotkey: 'Mod+B',
      callback: (event) => {
        event.preventDefault()
        setSearchCollapsed((collapsed) => !collapsed)
      }
    },
    {
      hotkey: 'Mod+F',
      callback: (event) => {
        event.preventDefault()
        setSearchCollapsed(false)
        window.requestAnimationFrame(() => {
          document.getElementById('waypoint-search')?.focus()
        })
      }
    }
  ])
  const [paths, setPaths] = useState<WaypointPathSummary[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const loadPaths = async (
    kind = activeKind,
    query = debouncedSearch,
    targetEngine = engine,
    connected = hasConnection
  ) => {
    if (!connected) {
      setPaths([])
      setError(null)
      return
    }
    setLoading(true)
    setError(null)
    try {
      const { sql, values } = waypointSearchPathsQuery(kind, { query, limit: 80 }, targetEngine)
      const res = await executeQuery({ query: sql, values, limit: 80, source: 'waypoints-list', internal: true })
      setPaths(res.rows.map((row) => ({
        pathId: Number(row[0] ?? 0),
        pointCount: Number(row[1] ?? 0),
        sampleComment: String(row[2] ?? ''),
        refCount: Number(row[3] ?? 0)
      })))
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setLoading(false)
    }
  }

  const onLoadPaths = useEffectEvent(loadPaths)

  useEffect(() => {
    void onLoadPaths(activeKind, debouncedSearch, engine, hasConnection)
  }, [activeKind, debouncedSearch, engine, hasConnection])

  const selectKind = (nextKind: WaypointKind) => {
    setFallbackKind(nextKind)
    setFallbackPathId(null)
    void navigate({
      to: '/waypoints',
      search: { kind: nextKind },
      replace: true
    })
  }

  const selectPath = (nextPathId: number) => {
    setFallbackPathId(nextPathId)
    void navigate({
      to: '/waypoints',
      search: { kind: activeKind, pathId: nextPathId },
      replace: true
    })
  }

  const handleCreatePath = async () => {
    if (!hasConnection) return
    try {
      const res = await executeQuery({
        query: waypointNextIdSql(activeKind, engine),
        limit: 1,
        source: 'waypoints-next-id',
        internal: true
      })
      const nextId = Math.max(1, Number(res.rows[0]?.[0] ?? 1))
      selectPath(nextId)
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    }
  }

  const parsedQuick = Number(quickInput.trim())
  const canQuickOpen = Number.isInteger(parsedQuick) && parsedQuick > 0

  return (
    <div className="flex h-full min-h-0 flex-1 flex-col overflow-hidden bg-(--color-workbench-background)">
      <div className="flex h-12 shrink-0 flex-wrap items-center justify-between gap-3 border-b border-line bg-surface px-4">
        <div className="flex items-center gap-2">
          <WaypointsIcon className="size-4 text-accent" />
          <h1 className="text-[15px] font-semibold text-(--color-workbench-foreground)">
            {t('waypointsUi.title')}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'spawn', label: t('waypointsUi.spawnPaths', { table: schema.spawn.table }) },
              { id: 'smart', label: t('waypointsUi.smartPaths', { table: schema.smart.table }) }
            ] as const
          ).map((item) => {
            const active = activeKind === item.id
            return (
              <button
                key={item.id}
                type="button"
                aria-pressed={active}
                onClick={() => selectKind(item.id)}
                className={cn(
                  'h-8 rounded-md border px-3 text-[12.5px] font-medium transition-colors',
                  active
                    ? 'border-accent/55 bg-accent/15 text-accent'
                    : 'border-line bg-(--input-background) text-text-muted hover:text-(--color-workbench-foreground)'
                )}
              >
                {item.label}
              </button>
            )
          })}
          {aiEnabled && (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              className="ml-1"
              onClick={() => setAiChatOpen(true)}
            >
              <SparklesIcon className="size-3.5 text-accent" aria-hidden="true" />
              <span>{t('aiChat.button')}</span>
            </Button>
          )}
        </div>
      </div>

      <EntityWorkspaceShell
        searchLabel={activeKind === 'spawn' ? schema.spawn.table : schema.smart.table}
        searchCollapsed={searchCollapsed}
        onSearchCollapsedChange={setSearchCollapsed}
        searchPanel={(
          <aside className="flex h-full min-h-0 flex-col bg-surface">
            <div className="space-y-2.5 border-b border-line p-3.5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-body font-semibold text-(--color-workbench-foreground)">
                  {activeKind === 'spawn' ? schema.spawn.table : schema.smart.table}
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={!hasConnection}
                    onClick={() => void handleCreatePath()}
                    className="inline-flex h-7 items-center gap-1 rounded-md border border-line bg-(--input-background) px-2 text-[11.5px] font-medium text-text-muted transition-colors hover:text-(--color-workbench-foreground) disabled:opacity-50"
                  >
                    <PlusIcon className="size-3.5" />
                    {t('waypointsUi.new')}
                  </button>
                  <RefreshButton
                    aria-label={t('waypointsUi.refresh')}
                    refreshing={loading}
                    onRefresh={() => void loadPaths()}
                    className="flex size-7 items-center justify-center rounded-md border border-line bg-(--input-background) text-text-muted transition-colors hover:text-(--color-workbench-foreground)"
                    iconClassName="size-3.5"
                  />
                </div>
              </div>

              <SearchField
                id="waypoint-search"
                value={searchText}
                onChange={(event) => setSearchText(event.target.value)}
                placeholder={activeKind === 'spawn' ? t('waypointsUi.searchSpawnPlaceholder') : t('waypointsUi.searchCommentPlaceholder')}
                aria-label={t('waypointsUi.searchLabel')}
                className="h-8"
              />

              <div className="flex items-center gap-1.5">
                <NumberField
                  value={quickInput}
                  min={1}
                  placeholder={t('waypointsUi.openPathPlaceholder')}
                  aria-label={t('waypointsUi.openPathLabel')}
                  onChange={(event) => setQuickInput(event.target.value)}
                  className="h-8 flex-1"
                />
                <button
                  type="button"
                  disabled={!canQuickOpen}
                  onClick={() => {
                    if (canQuickOpen) selectPath(parsedQuick)
                  }}
                  className="h-8 shrink-0 rounded-md bg-(--button-primary-background) px-2.5 text-label font-medium text-(--button-primary-foreground) disabled:opacity-50"
                >
                  {t('waypointsUi.open')}
                </button>
              </div>
            </div>

            <Scrollable className="min-h-0 flex-1">
              {!hasConnection && (
                <p className="p-4 text-center text-label text-text-secondary">
                  {t('waypointsUi.connectHint')}
                </p>
              )}
              {hasConnection && loading && (
                <p className="p-4 text-center text-label text-text-muted">{t('waypointsUi.loading')}</p>
              )}
              {hasConnection && !loading && error && (
                <p className="p-3 text-label text-red-400">{error}</p>
              )}
              {hasConnection && !loading && !error && paths.length === 0 && (
                <p className="p-4 text-center text-label text-text-secondary">
                  {t('waypointsUi.empty')}
                </p>
              )}
              {hasConnection && !loading && !error && paths.length > 0 && (
                <div className="divide-y divide-line/60">
                  {paths.map((item) => {
                    const isSelected = activePathId === item.pathId
                    return (
                      <button
                        key={item.pathId}
                        type="button"
                        onClick={() => selectPath(item.pathId)}
                        className={cn(
                          'flex w-full flex-col gap-0.5 px-3.5 py-2.5 text-left transition-colors',
                          isSelected
                            ? 'bg-accent/10 shadow-[inset_3px_0_0_var(--color-accent)]'
                            : 'hover:bg-(--input-background)'
                        )}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono font-semibold text-(--color-workbench-foreground)">
                            {t('waypointsUi.pathLabel', { id: item.pathId })}
                          </span>
                          <span className="font-mono text-caption text-text-muted tabular-nums">
                            {t('waypointsUi.pointsRefs', { points: item.pointCount, refs: item.refCount })}
                          </span>
                        </div>
                        {item.sampleComment && (
                          <p className="truncate text-label text-text-muted">
                            {item.sampleComment}
                          </p>
                        )}
                      </button>
                    )
                  })}
                </div>
              )}
            </Scrollable>
          </aside>
        )}
      >
        <Scrollable orientation="vertical" className="min-w-0 flex-1">
          <WaypointEditor
            kind={activeKind}
            pathId={activePathId}
            engine={engine}
            onSaved={() => void loadPaths()}
            onOpenReference={(ref) => {
              if (ref.targetKind === 'smartai') {
                void navigate({
                  to: '/smartai',
                  search: { sourceType: ref.sourceType ?? 0, entry: ref.entry }
                })
                return
              }
              void navigate({ to: '/creatures', search: ref.entry > 0 ? { entry: ref.entry } : {} })
            }}
          />
        </Scrollable>
      </EntityWorkspaceShell>
      <EntityAiChatDrawer
        open={aiChatOpen}
        onOpenChange={setAiChatOpen}
        entityType="waypoints"
        hasRecord={activePathId !== null}
        entityId={activePathId ? String(activePathId) : undefined}
        entityTitle={activePathId ? `${activeKind === 'spawn' ? 'Spawn' : 'SmartAI'} Path #${activePathId}` : undefined}
        contextNote={`Active waypoint kind: ${activeKind} (${activeKind === 'spawn' ? schema.spawn.table : schema.smart.table}). PathID: ${activePathId ?? 'none'}.`}
        engine={engine}
        onSelectRecord={(id) => selectPath(id)}
        onSqlExecuted={async () => {
          await loadPaths()
        }}
      />
    </div>
  )
}
