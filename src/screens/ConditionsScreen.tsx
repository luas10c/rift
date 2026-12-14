import { useEffect, useEffectEvent, useState } from 'react'
import { useDebouncedValue } from '@tanstack/react-pacer'
import { useNavigate, useSearch } from '@tanstack/react-router'

import { useTranslation } from 'react-i18next'

import { ReactComponent as ConditionsIcon } from '#/assets/conditions.svg'
import { ReactComponent as SparklesIcon } from '#/assets/sparkles.svg'
import { isAiChatAvailable } from '#/bridge/ai'
import { useAppConfig } from '#/bridge/config'
import { Button } from '#/components/Button'
import { EntityAiChatDrawer } from '#/components/EntityAi/EntityAiChatDrawer'
import { EntityWorkspaceShell } from '#/components/EntityEditor/EntityWorkspaceShell'
import { useHotkeys } from '@tanstack/react-hotkeys'
import { RefreshButton } from '#/components/RefreshButton'
import { Scrollable } from '#/components/Scrollable'
import { ConditionsEditor } from '#/components/ConditionsEditor'
import { NumberField } from '#/components/NumberField'
import { SearchField } from '#/components/SearchField'
import { SelectField, type SelectFieldOption } from '#/components/SelectField'
import { executeQuery } from '#/bridge/database'
import { DEFAULT_ENGINE, normalizeEngine } from '#/engines'
import { useActiveConnection } from '#/state/connection'
import { cn } from '#/utils/cn'
import {
  CONDITION_SOURCE_TYPES,
  getConditionSourceMeta
} from '#/utils/conditions-catalog'
import {
  conditionsSearchScopesQuery,
  resolveConditionsSchema,
  type ConditionScope,
  type ConditionScopeSummary
} from '#/utils/conditions-sql'

type ConditionsLocationSearch = {
  sourceType?: number
  sourceGroup?: number
  sourceEntry?: number
  sourceId?: number
}

const SOURCE_FILTER_OPTIONS: SelectFieldOption[] = [
  { value: 'all', label: 'Todos os SourceTypes' },
  ...CONDITION_SOURCE_TYPES.map((s) => ({
    value: String(s.id),
    label: `${s.id} · ${s.name}`
  }))
]

const QUICK_SOURCE_OPTIONS: SelectFieldOption[] = CONDITION_SOURCE_TYPES.map((s) => ({
  value: String(s.id),
  label: `${s.id} · ${s.name}`
}))

export function ConditionsScreen() {
  const { t } = useTranslation()
  const appConfig = useAppConfig()
  const aiEnabled = isAiChatAvailable(appConfig.ai)
  const [aiChatOpen, setAiChatOpen] = useState(false)
  const activeConnection = useActiveConnection()
  const hasConnection = activeConnection.connected
  const engine = normalizeEngine(activeConnection.engine ?? DEFAULT_ENGINE)
  const schema = (resolveConditionsSchema(engine))

  const navigate = useNavigate()
  const search = useSearch({ strict: false }) as ConditionsLocationSearch

  let routeScope: ConditionScope | null = null
  if (
    typeof search.sourceType === 'number'
    && Number.isFinite(search.sourceType)
    && typeof search.sourceEntry === 'number'
    && Number.isFinite(search.sourceEntry)
  ) {
    routeScope = {
      sourceType: Math.trunc(search.sourceType),
      sourceGroup: typeof search.sourceGroup === 'number' && Number.isFinite(search.sourceGroup)
        ? Math.trunc(search.sourceGroup)
        : 0,
      sourceEntry: Math.trunc(search.sourceEntry),
      sourceId: typeof search.sourceId === 'number' && Number.isFinite(search.sourceId)
        ? Math.trunc(search.sourceId)
        : 0
    }
  }

  const [fallbackScope, setFallbackScope] = useState<ConditionScope | null>(routeScope)
  const activeScope = routeScope ?? fallbackScope

  const [sourceFilter, setSourceFilter] = useState<string>(
    routeScope ? String(routeScope.sourceType) : 'all'
  )
  const [conditionFilter, setConditionFilter] = useState('')
  const [searchText, setSearchText] = useState('')
  const [debouncedSearch] = useDebouncedValue(searchText, { wait: 200 })

  const [quickSourceType, setQuickSourceType] = useState(
    routeScope ? String(routeScope.sourceType) : '15'
  )
  const [quickGroup, setQuickGroup] = useState(
    routeScope ? String(routeScope.sourceGroup) : '0'
  )
  const [quickEntry, setQuickEntry] = useState(
    routeScope ? String(routeScope.sourceEntry) : '0'
  )
  const [quickId, setQuickId] = useState(
    routeScope ? String(routeScope.sourceId) : '0'
  )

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
          document.getElementById('condition-search')?.focus()
        })
      }
    }
  ])
  const [scopes, setScopes] = useState<ConditionScopeSummary[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const loadScopes = async (
    nextSourceFilter = sourceFilter,
    query = debouncedSearch,
    nextConditionFilter = conditionFilter,
    targetEngine = engine,
    connected = hasConnection
  ) => {
    if (!connected) {
      setScopes([])
      setError(null)
      return
    }
    setLoading(true)
    setError(null)
    try {
      const parsedSource: number | 'all' = nextSourceFilter === 'all'
        ? 'all'
        : Number(nextSourceFilter)
      const { sql, values } = conditionsSearchScopesQuery({
        sourceType: parsedSource,
        query,
        conditionType: nextConditionFilter,
        limit: 100
      }, targetEngine)
      const res = await executeQuery({ query: sql, values, limit: 100, source: 'conditions-list', internal: true })
      setScopes(res.rows.map((row) => ({
        sourceType: Number(row[0] ?? 0),
        sourceGroup: Number(row[1] ?? 0),
        sourceEntry: Number(row[2] ?? 0),
        sourceId: Number(row[3] ?? 0),
        ruleCount: Number(row[4] ?? 0),
        sampleComment: String(row[5] ?? '')
      })))
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setLoading(false)
    }
  }

  const onLoadScopes = useEffectEvent(loadScopes)

  useEffect(() => {
    void onLoadScopes(sourceFilter, debouncedSearch, conditionFilter, engine, hasConnection)
  }, [conditionFilter, debouncedSearch, engine, hasConnection, sourceFilter])

  const selectScope = (next: ConditionScope) => {
    setFallbackScope(next)
    setQuickSourceType(String(next.sourceType))
    setQuickGroup(String(next.sourceGroup))
    setQuickEntry(String(next.sourceEntry))
    setQuickId(String(next.sourceId))
    void navigate({
      to: '/conditions',
      search: {
        sourceType: next.sourceType,
        sourceGroup: next.sourceGroup,
        sourceEntry: next.sourceEntry,
        sourceId: next.sourceId
      },
      replace: true
    })
  }

  const quickMeta = (getConditionSourceMeta(quickSourceType))

  const handleOpenQuick = () => {
    const st = Number(quickSourceType)
    const sg = Number(quickGroup.trim() || '0')
    const se = Number(quickEntry.trim() || '0')
    const si = Number(quickId.trim() || '0')
    if (!Number.isInteger(st) || !Number.isInteger(sg) || !Number.isInteger(se) || !Number.isInteger(si)) return
    selectScope({ sourceType: st, sourceGroup: sg, sourceEntry: se, sourceId: si })
  }

  const handleOpenOwner = (scope: ConditionScope) => {
    if (scope.sourceType === 14 || scope.sourceType === 15) {
      void navigate({ to: '/gossip', search: { tab: 'menus', menuId: scope.sourceGroup } })
      return
    }
    if (scope.sourceType === 22) {
      void navigate({ to: '/smartai', search: { sourceType: scope.sourceId, entry: scope.sourceEntry } })
      return
    }
    if (scope.sourceType === 19 || scope.sourceType === 20) {
      void navigate({ to: '/quests', search: scope.sourceEntry > 0 ? { entry: scope.sourceEntry } : {} })
      return
    }
    if (scope.sourceType === 4) {
      void navigate({ to: '/gameobjects', search: scope.sourceGroup > 0 ? { entry: scope.sourceGroup } : {} })
      return
    }
    if (scope.sourceType === 5) {
      void navigate({ to: '/items', search: scope.sourceGroup > 0 ? { entry: scope.sourceGroup } : {} })
      return
    }
    const creatureEntry = scope.sourceGroup > 0 ? scope.sourceGroup : scope.sourceEntry
    void navigate({ to: '/creatures', search: creatureEntry > 0 ? { entry: creatureEntry } : {} })
  }

  return (
    <div className="flex h-full min-h-0 flex-1 flex-col overflow-hidden bg-(--color-workbench-background)">
      <EntityWorkspaceShell
        searchLabel={schema.table}
        searchCollapsed={searchCollapsed}
        onSearchCollapsedChange={setSearchCollapsed}
        searchPanel={(
          <aside className="flex h-full min-h-0 flex-col bg-surface">
            <div className="space-y-3 border-b border-line p-3.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <ConditionsIcon className="size-4 text-accent" />
                  <h1 className="text-[15px] font-semibold text-(--color-workbench-foreground)">
                    {t('conditionsUi.title')}
                  </h1>
                </div>
                <div className="flex items-center gap-1.5">
                  {aiEnabled && (
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => setAiChatOpen(true)}
                    >
                      <SparklesIcon className="size-3.5 text-accent" aria-hidden="true" />
                      <span>{t('aiChat.button')}</span>
                    </Button>
                  )}
                  <RefreshButton
                    aria-label={t('conditionsUi.refresh')}
                    refreshing={loading}
                    onRefresh={() => void loadScopes()}
                    className="flex size-7 items-center justify-center rounded-md text-text-muted transition-colors hover:bg-(--input-background) hover:text-(--color-workbench-foreground)"
                    iconClassName="size-3.5"
                  />
                </div>
              </div>

              <SelectField
                size="sm"
                value={sourceFilter}
                options={SOURCE_FILTER_OPTIONS}
                aria-label={t('conditionsUi.filterSourceType')}
                onValueChange={setSourceFilter}
              />

              <SearchField
                id="condition-search"
                value={searchText}
                onChange={(event) => setSearchText(event.target.value)}
                placeholder={t('conditionsUi.searchPlaceholder')}
                aria-label={t('conditionsUi.searchLabel')}
                className="h-8"
              />

              <NumberField
                value={conditionFilter}
                placeholder={t('conditionsUi.conditionTypePlaceholder')}
                aria-label={t('conditionsUi.conditionTypeLabel')}
                onChange={(event) => setConditionFilter(event.target.value)}
                className="h-8"
              />

              <div className="space-y-2 rounded-lg border border-line bg-(--input-background)/60 p-2.5">
                <p className="text-caption font-semibold tracking-wider text-text-muted uppercase">
                  {t('conditionsUi.openCreateScope')}
                </p>
                <SelectField
                  id="condition-quick-source"
                  size="sm"
                  value={quickSourceType}
                  options={QUICK_SOURCE_OPTIONS}
                  aria-label={t('conditionsUi.scopeSourceType')}
                  onValueChange={setQuickSourceType}
                />
                <div className="grid grid-cols-3 gap-1.5">
                  <div>
                    <label htmlFor="condition-quick-group" className="mb-0.5 block truncate text-micro text-text-muted">
                      {quickMeta?.groupLabel ?? t('conditionsUi.groupLabel')}
                    </label>
                    <NumberField
                      id="condition-quick-group"
                      value={quickGroup}
                      aria-label={t('conditionsUi.groupLabel')}
                      onChange={(event) => setQuickGroup(event.target.value)}
                      className="h-7"
                    />
                  </div>
                  <div>
                    <label htmlFor="condition-quick-entry" className="mb-0.5 block truncate text-micro text-text-muted">
                      {quickMeta?.entryLabel ?? t('conditionsUi.entryLabel')}
                    </label>
                    <NumberField
                      id="condition-quick-entry"
                      value={quickEntry}
                      aria-label={t('conditionsUi.entryLabel')}
                      onChange={(event) => setQuickEntry(event.target.value)}
                      className="h-7"
                    />
                  </div>
                  <div>
                    <label htmlFor="condition-quick-id" className="mb-0.5 block truncate text-micro text-text-muted">
                      {quickMeta?.idLabel ?? t('conditionsUi.idLabel')}
                    </label>
                    <NumberField
                      id="condition-quick-id"
                      value={quickId}
                      aria-label={t('conditionsUi.idLabel')}
                      onChange={(event) => setQuickId(event.target.value)}
                      className="h-7"
                    />
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleOpenQuick}
                  className="h-8 w-full rounded-md bg-(--button-primary-background) px-3 text-label font-medium text-(--button-primary-foreground) transition-colors hover:bg-(--button-primary-hover-background)"
                >
                  {t('conditionsUi.openScope')}
                </button>
              </div>
            </div>

            <Scrollable className="min-h-0 flex-1">
              {!hasConnection && (
                <p className="p-4 text-center text-label text-text-secondary">
                  {t('conditionsUi.connectHint', { table: schema.table })}
                </p>
              )}
              {hasConnection && loading && (
                <p className="p-4 text-center text-label text-text-muted">{t('conditionsUi.loading')}</p>
              )}
              {hasConnection && !loading && error && (
                <p className="p-3 text-label text-red-400">{error}</p>
              )}
              {hasConnection && !loading && !error && scopes.length === 0 && (
                <p className="p-4 text-center text-label text-text-secondary">
                  {t('conditionsUi.empty')}
                </p>
              )}
              {hasConnection && !loading && !error && scopes.length > 0 && (
                <div className="divide-y divide-line/60">
                  {scopes.map((item) => {
                    const isSelected = activeScope !== null
                      && activeScope.sourceType === item.sourceType
                      && activeScope.sourceGroup === item.sourceGroup
                      && activeScope.sourceEntry === item.sourceEntry
                      && activeScope.sourceId === item.sourceId
                    const meta = getConditionSourceMeta(item.sourceType)
                    return (
                      <button
                        key={`${item.sourceType}-${item.sourceGroup}-${item.sourceEntry}-${item.sourceId}`}
                        type="button"
                        onClick={() => selectScope({
                          sourceType: item.sourceType,
                          sourceGroup: item.sourceGroup,
                          sourceEntry: item.sourceEntry,
                          sourceId: item.sourceId
                        })}
                        className={cn(
                          'flex w-full flex-col gap-1 px-3.5 py-2.5 text-left transition-colors',
                          isSelected
                            ? 'bg-accent/10 shadow-[inset_3px_0_0_var(--color-accent)]'
                            : 'hover:bg-(--input-background)'
                        )}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate rounded border border-primary-dark/40 bg-primary-dark/25 px-1.5 py-0.5 font-mono text-micro font-medium text-accent">
                            {meta ? `${meta.id} · ${meta.name}` : `SourceType #${item.sourceType}`}
                          </span>
                          <span className="shrink-0 font-mono text-caption text-text-muted tabular-nums">
                            {`${item.ruleCount} ${item.ruleCount === 1 ? t('conditionsUi.ruleSingular') : t('conditionsUi.rulePlural')}`}
                          </span>
                        </div>
                        <div className="font-mono text-label font-semibold text-(--color-workbench-foreground) tabular-nums">
                          {`Grp ${item.sourceGroup} · Entry ${item.sourceEntry}${item.sourceId !== 0 ? ` · Id ${item.sourceId}` : ''}`}
                        </div>
                        {item.sampleComment && (
                          <p className="truncate text-label text-text-muted">{item.sampleComment}</p>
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
          <ConditionsEditor
            scope={activeScope}
            engine={engine}
            onSaved={() => void loadScopes()}
            onOpenOwner={handleOpenOwner}
          />
        </Scrollable>
      </EntityWorkspaceShell>
      <EntityAiChatDrawer
        open={aiChatOpen}
        onOpenChange={setAiChatOpen}
        entityType="conditions"
        hasRecord={activeScope !== null}
        entityId={activeScope ? `${activeScope.sourceType}:${activeScope.sourceGroup}:${activeScope.sourceEntry}` : undefined}
        entityTitle={activeScope ? (getConditionSourceMeta(activeScope.sourceType)?.name ?? `SourceType ${activeScope.sourceType}`) : undefined}
        contextNote={
          activeScope
            ? `Active condition scope: SourceType=${activeScope.sourceType} (${getConditionSourceMeta(activeScope.sourceType)?.name ?? 'Unknown'}), SourceGroup=${activeScope.sourceGroup}, SourceEntry=${activeScope.sourceEntry}, SourceId=${activeScope.sourceId}.`
            : 'No condition scope selected yet.'
        }
        engine={engine}
        onSelectHit={(hit) => {
          if (hit.payload) {
            selectScope({
              sourceType: hit.payload.sourceType ?? 0,
              sourceGroup: hit.payload.sourceGroup ?? 0,
              sourceEntry: hit.payload.sourceEntry ?? 0,
              sourceId: hit.payload.sourceId ?? 0
            })
          }
        }}
        onSqlExecuted={async () => {
          await loadScopes()
        }}
      />
    </div>
  )
}
