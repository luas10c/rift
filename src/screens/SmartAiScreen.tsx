import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useDebouncedValue } from '@tanstack/react-pacer'
import { useNavigate, useSearch } from '@tanstack/react-router'

import { ReactComponent as ChevronLeftIcon } from '#/assets/chevron-left.svg'
import { ReactComponent as SparklesIcon } from '#/assets/sparkles.svg'
import { Button } from '#/components/Button'
import { EntityAiChatDrawer } from '#/components/EntityAi/EntityAiChatDrawer'
import { RefreshButton } from '#/components/RefreshButton'
import { ReactComponent as TimelineIcon } from '#/assets/timeline.svg'
import { Scrollable } from '#/components/Scrollable'
import { NumberField } from '#/components/NumberField'
import { SearchField } from '#/components/SearchField'
import { SelectField } from '#/components/SelectField'
import { SmartAiEditor } from '#/components/SmartAiEditor'
import { EntityWorkspaceShell } from '#/components/EntityEditor/EntityWorkspaceShell'
import { isAiChatAvailable } from '#/bridge/ai'
import { useAppConfig } from '#/bridge/config'
import { executeQuery } from '#/bridge/database'
import { DEFAULT_ENGINE, normalizeEngine } from '#/engines'
import { useActiveConnection } from '#/state/connection'
import { cn } from '#/utils/cn'
import {
  SMART_AI_SOURCE_META,
  normalizeSmartAiSourceType,
  smartAiSearchScriptsQuery,
  type SmartAiScriptSummary,
  type SmartAiSourceType
} from '#/utils/smartai-sql'

type SourceFilter = SmartAiSourceType | 'all'

type SmartAiLocationSearch = {
  sourceType?: number
  entry?: number
}

type HistoryCrumb = {
  sourceType: SmartAiSourceType
  entry: number
}

const SOURCE_TABS: Array<{ value: SourceFilter, label: string }> = [
  { value: 'all', label: 'Todos' },
  { value: 0, label: 'Creature (0)' },
  { value: 1, label: 'GameObject (1)' },
  { value: 2, label: 'AreaTrigger (2)' },
  { value: 9, label: 'ActionList (9)' }
]

const SOURCE_SELECT_OPTIONS = [
  { value: '0', label: '0 · Creature' },
  { value: '1', label: '1 · GameObject' },
  { value: '2', label: '2 · AreaTrigger' },
  { value: '9', label: '9 · Timed ActionList' }
]

export function SmartAiScreen() {
  const { t } = useTranslation()
  const appConfig = useAppConfig()
  const aiEnabled = isAiChatAvailable(appConfig.ai)
  const [aiChatOpen, setAiChatOpen] = useState(false)
  const activeConnection = useActiveConnection()
  const hasConnection = activeConnection.connected
  const engine = normalizeEngine(activeConnection.engine ?? DEFAULT_ENGINE)
  const navigate = useNavigate()
  const search = useSearch({ strict: false }) as SmartAiLocationSearch

  const routeSourceType = search.sourceType !== undefined
    ? normalizeSmartAiSourceType(search.sourceType)
    : undefined
  const routeEntry = typeof search.entry === 'number' && Number.isFinite(search.entry) && search.entry !== 0
    ? Math.trunc(search.entry)
    : null

  const [sourceFilter, setSourceFilter] = useState<SourceFilter>(
    routeSourceType !== undefined ? routeSourceType : 'all'
  )
  const [searchText, setSearchText] = useState('')
  const [debouncedSearch] = useDebouncedValue(searchText, { wait: 200 })
  const [eventFilter, setEventFilter] = useState('')
  const [actionFilter, setActionFilter] = useState('')

  const [fallbackSourceType, setFallbackSourceType] = useState<SmartAiSourceType>(routeSourceType ?? 0)
  const [fallbackEntry, setFallbackEntry] = useState<number | null>(routeEntry)
  const [crumbStack, setCrumbStack] = useState<HistoryCrumb[]>([])

  const activeSourceType = routeSourceType ?? fallbackSourceType
  const activeEntry = routeEntry ?? fallbackEntry

  const [quickSourceOverride, setQuickSourceOverride] = useState<string | null>(null)
  const [quickEntryOverride, setQuickEntryOverride] = useState<string | null>(null)
  const quickSourceType = quickSourceOverride ?? String(activeSourceType)
  const quickEntryInput = quickEntryOverride ?? (activeEntry !== null ? String(activeEntry) : '')

  const [scripts, setScripts] = useState<SmartAiScriptSummary[]>([])
  const [loadingList, setLoadingList] = useState(false)
  const [listError, setListError] = useState<string | null>(null)
  const [reloadNonce, setReloadNonce] = useState(0)

  useEffect(() => {
    let active = true

    const loadScriptsList = async () => {
      if (!hasConnection) {
        setScripts([])
        setListError(null)
        return
      }
      setLoadingList(true)
      setListError(null)
      try {
        const { query, values } = smartAiSearchScriptsQuery({
          sourceType: sourceFilter,
          query: debouncedSearch,
          eventType: eventFilter,
          actionType: actionFilter,
          limit: 100
        })
        const result = await executeQuery({ query, values, limit: 100 })
        if (!active) return
        const mapped: SmartAiScriptSummary[] = result.rows.map((row) => ({
          entryorguid: Number(row[0] ?? 0),
          source_type: normalizeSmartAiSourceType(row[1]),
          rowCount: Number(row[2] ?? 0),
          sampleComment: String(row[3] ?? '')
        }))
        setScripts(mapped)
      } catch (err) {
        if (active) setListError(err instanceof Error ? err.message : String(err))
      } finally {
        if (active) setLoadingList(false)
      }
    }

    void loadScriptsList()
    return () => {
      active = false
    }
  }, [actionFilter, debouncedSearch, eventFilter, hasConnection, reloadNonce, sourceFilter])

  const selectTarget = (nextSource: SmartAiSourceType, nextEntry: number, pushCrumb = false) => {
    if (pushCrumb && activeEntry !== null && (activeSourceType !== nextSource || activeEntry !== nextEntry)) {
      setCrumbStack((prev) => [...prev, { sourceType: activeSourceType, entry: activeEntry }])
    } else if (!pushCrumb) {
      setCrumbStack([])
    }
    setFallbackSourceType(nextSource)
    setFallbackEntry(nextEntry)
    setQuickSourceOverride(null)
    setQuickEntryOverride(null)
    void navigate({
      to: '/smartai',
      search: { sourceType: nextSource, entry: nextEntry },
      replace: true
    })
  }

  const handlePopCrumb = () => {
    if (crumbStack.length === 0) return
    const previous = crumbStack[crumbStack.length - 1]
    setCrumbStack((prev) => prev.slice(0, -1))
    setFallbackSourceType(previous.sourceType)
    setFallbackEntry(previous.entry)
    setQuickSourceOverride(null)
    setQuickEntryOverride(null)
    void navigate({
      to: '/smartai',
      search: { sourceType: previous.sourceType, entry: previous.entry },
      replace: true
    })
  }

  const parsedQuickEntry = Number(quickEntryInput.trim())
  const canOpenQuick = quickEntryInput.trim() !== '' && Number.isInteger(parsedQuickEntry) && parsedQuickEntry !== 0

  const activeMeta = (SMART_AI_SOURCE_META[activeSourceType])
  const lastCrumb = crumbStack.length > 0 ? crumbStack[crumbStack.length - 1] : null

  return (
    <div className="flex size-full min-h-0 flex-1 overflow-hidden bg-(--color-workbench-background) text-(--color-workbench-foreground)">
      <EntityWorkspaceShell
        searchLabel="SmartAI scripts"
        inspectorLabel="SmartAI"
        searchPanel={(
          <aside className="flex h-full min-h-0 flex-col bg-card/40">
            <div className="space-y-3 border-b border-(--input-border-color) p-3.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <TimelineIcon className="size-4 text-accent" />
                  <h1 className="text-[13.5px] font-semibold text-(--color-workbench-foreground)">
                    {t('smartAiUi.title')}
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
                    aria-label={t('smartAiUi.refresh')}
                    refreshing={loadingList}
                    onRefresh={() => setReloadNonce((n) => n + 1)}
                    className="flex size-7 items-center justify-center rounded-md text-text-muted transition-colors hover:bg-(--button-ghost-hover-background) hover:text-(--color-workbench-foreground)"
                    iconClassName="size-3.5"
                  />
                </div>
              </div>

              <div className="flex flex-wrap gap-1">
                {SOURCE_TABS.map((tab) => {
                  const active = sourceFilter === tab.value
                  return (
                    <button
                      key={String(tab.value)}
                      type="button"
                      onClick={() => setSourceFilter(tab.value)}
                      className={cn(
                        'rounded-md border px-2 py-1 text-caption font-medium transition-colors',
                        active
                          ? 'border-accent/50 bg-accent/15 text-accent'
                          : 'border-(--input-border-color) bg-(--input-background) text-text-muted hover:text-(--color-workbench-foreground)'
                      )}
                    >
                      {tab.label}
                    </button>
                  )
                })}
              </div>

              <SearchField
                value={searchText}
                onChange={(event) => setSearchText(event.target.value)}
                placeholder={t('smartAiUi.searchPlaceholder')}
                aria-label={t('smartAiUi.searchLabel')}
                className="h-8"
              />

              <div className="grid grid-cols-2 gap-2">
                <NumberField
                  value={eventFilter}
                  min={0}
                  placeholder={t('smartAiUi.eventId')}
                  aria-label={t('smartAiUi.eventIdFilter')}
                  onChange={(event) => setEventFilter(event.target.value)}
                  className="h-8"
                />
                <NumberField
                  value={actionFilter}
                  min={0}
                  placeholder={t('smartAiUi.actionId')}
                  aria-label={t('smartAiUi.actionIdFilter')}
                  onChange={(event) => setActionFilter(event.target.value)}
                  className="h-8"
                />
              </div>

              {/* Abrir / Criar por Entry ou GUID */}
              <div className="space-y-1.5 rounded-lg border border-(--input-border-color) bg-(--input-background)/60 p-2.5">
                <p className="text-caption font-semibold tracking-wider text-text-muted uppercase">
                  {t('smartAiUi.openCreateScript')}
                </p>
                <SelectField
                  size="sm"
                  value={quickSourceType}
                  onValueChange={setQuickSourceOverride}
                  options={SOURCE_SELECT_OPTIONS}
                  aria-label={t('smartAiUi.sourceTypeLabel')}
                  matchTriggerWidth
                />
                <div className="flex gap-1.5">
                  <NumberField
                    value={quickEntryInput}
                    placeholder={t('smartAiUi.entryOrGuid')}
                    aria-label={t('smartAiUi.entryOrGuidLabel')}
                    onChange={(event) => setQuickEntryOverride(event.target.value)}
                    className="h-8 flex-1"
                  />
                  <button
                    type="button"
                    disabled={!canOpenQuick}
                    onClick={() => {
                      if (canOpenQuick) {
                        selectTarget(normalizeSmartAiSourceType(quickSourceType), parsedQuickEntry)
                      }
                    }}
                    className="h-8 shrink-0 rounded-md bg-(--button-primary-background) px-3 text-label font-medium text-(--button-primary-foreground) transition-colors hover:bg-(--button-primary-hover-background) disabled:pointer-events-none disabled:opacity-50"
                  >
                    {t('smartAiUi.open')}
                  </button>
                </div>
              </div>
            </div>

            <Scrollable className="min-h-0 flex-1">
              {!hasConnection && (
                <div className="p-4 text-center text-[12.5px] text-text-secondary">
                  {t('smartAiUi.connectHint')}
                </div>
              )}

              {hasConnection && loadingList && (
                <p className="p-4 text-center text-[12.5px] text-text-muted">{t('smartAiUi.loading')}</p>
              )}

              {hasConnection && !loadingList && listError && (
                <p className="p-4 text-label text-red-400">{listError}</p>
              )}

              {hasConnection && !loadingList && !listError && scripts.length === 0 && (
                <p className="p-4 text-center text-[12.5px] text-text-secondary">
                  {t('smartAiUi.empty')}
                </p>
              )}

              {hasConnection && !loadingList && !listError && scripts.length > 0 && (
                <div className="divide-y divide-[color-mix(in_srgb,var(--input-border-color)_55%,transparent)]">
                  {scripts.map((item) => {
                    const isSelected = activeEntry === item.entryorguid && activeSourceType === item.source_type
                    const meta = SMART_AI_SOURCE_META[item.source_type]
                    return (
                      <button
                        key={`${item.source_type}-${item.entryorguid}`}
                        type="button"
                        onClick={() => selectTarget(item.source_type, item.entryorguid)}
                        className={cn(
                          'flex w-full flex-col gap-1 px-3.5 py-2.5 text-left transition-colors',
                          isSelected ? 'bg-accent/10' : 'hover:bg-(--input-background)'
                        )}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="rounded border border-primary-dark/40 bg-primary-dark/25 px-1.5 py-0.5 font-mono text-[10.5px] font-medium text-accent">
                            {meta.shortLabel}
                          </span>
                          <span className="font-mono text-caption text-text-secondary">
                            {item.rowCount}
                            {' '}
                            {item.rowCount === 1 ? t('smartAiUi.stepSingular') : t('smartAiUi.stepPlural')}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono text-body font-semibold text-(--color-workbench-foreground)">
                            {item.entryorguid < 0 ? `GUID ${item.entryorguid}` : `#${item.entryorguid}`}
                          </span>
                        </div>
                        {item.sampleComment && (
                          <p className="truncate text-[11.5px] text-text-muted">{item.sampleComment}</p>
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
        {/* Editor principal */}
        <Scrollable className="min-w-0 flex-1">
          <div className="border-b border-(--input-border-color) bg-card/30 px-4 py-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                {lastCrumb && (
                  <button
                    type="button"
                    onClick={handlePopCrumb}
                    className="inline-flex h-7 items-center gap-1 rounded-md border border-(--input-border-color) bg-(--input-background) px-2.5 text-label font-medium text-text-muted transition-colors hover:text-(--color-workbench-foreground)"
                  >
                    <ChevronLeftIcon className="size-3.5" />
                    {t('smartAiUi.backTo', { type: SMART_AI_SOURCE_META[lastCrumb.sourceType].shortLabel, entry: lastCrumb.entry })}
                  </button>
                )}
                <h2 className="text-title-sm font-semibold text-(--color-workbench-foreground)">
                  {activeEntry !== null
                    ? `${activeMeta.label} ${activeEntry < 0 ? `GUID ${activeEntry}` : `#${activeEntry}`}`
                    : t('smartAiUi.editorTitle')}
                </h2>
              </div>

              {activeEntry !== null && activeEntry > 0 && (activeSourceType === 0 || activeSourceType === 1) && (
                <button
                  type="button"
                  onClick={() => {
                    void navigate({
                      to: activeSourceType === 0 ? '/creatures' : '/gameobjects',
                      search: { entry: activeEntry }
                    })
                  }}
                  className="h-7 rounded-md border border-(--input-border-color) bg-(--input-background) px-2.5 text-label text-text-muted transition-colors hover:text-(--color-workbench-foreground)"
                >
                  {t('smartAiUi.goTo', { target: activeSourceType === 0 ? t('smartAiUi.creatures') : t('smartAiUi.gameobjects') })}
                </button>
              )}
            </div>
          </div>

          <SmartAiEditor
            sourceType={activeSourceType}
            entry={activeEntry}
            onOpenActionList={(actionListId) => selectTarget(9, actionListId, true)}
            onOpenWaypoint={(pathId) => {
              void navigate({ to: '/waypoints', search: { kind: 'smart', pathId } })
            }}
            onOpenConditions={(scope) => {
              void navigate({ to: '/conditions', search: scope })
            }}
            nullMessage={{
              title: t('smartAiUi.emptyTitle'),
              description: t('smartAiUi.emptyDesc')
            }}
          />
        </Scrollable>
      </EntityWorkspaceShell>
      <EntityAiChatDrawer
        open={aiChatOpen}
        onOpenChange={setAiChatOpen}
        entityType="smartai"
        hasRecord={activeEntry !== null}
        entityId={activeEntry !== null ? `${activeSourceType}:${activeEntry}` : undefined}
        entityTitle={activeEntry !== null ? `${activeMeta.shortLabel} #${activeEntry}` : undefined}
        contextNote={
          activeEntry !== null
            ? `Active SmartAI script: source_type=${activeSourceType} (${activeMeta.label}), entryorguid=${activeEntry}.`
            : 'No SmartAI script selected yet.'
        }
        engine={engine}
        onSelectHit={(hit) => {
          const nextEntry = hit.payload?.entry ?? hit.id
          const nextSourceType = normalizeSmartAiSourceType(hit.payload?.sourceType ?? activeSourceType)
          selectTarget(nextSourceType, nextEntry, true)
        }}
        onSqlExecuted={() => {
          setReloadNonce((n) => n + 1)
        }}
      />
    </div>
  )
}
