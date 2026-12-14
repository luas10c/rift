import { useEffect, useEffectEvent, useState } from 'react'
import { useDebouncedValue } from '@tanstack/react-pacer'
import { useNavigate, useSearch } from '@tanstack/react-router'

import { useTranslation } from 'react-i18next'

import { ReactComponent as ChevronLeftIcon } from '#/assets/chevron-left.svg'
import { ReactComponent as SparklesIcon } from '#/assets/sparkles.svg'
import { isAiChatAvailable } from '#/bridge/ai'
import { useAppConfig } from '#/bridge/config'
import { Button } from '#/components/Button'
import { EntityAiChatDrawer } from '#/components/EntityAi/EntityAiChatDrawer'
import { EntityWorkspaceShell } from '#/components/EntityEditor/EntityWorkspaceShell'
import { useHotkeys } from '@tanstack/react-hotkeys'
import { ReactComponent as GossipIcon } from '#/assets/gossip.svg'
import { ReactComponent as PlusIcon } from '#/assets/plus.svg'
import { RefreshButton } from '#/components/RefreshButton'
import { Scrollable } from '#/components/Scrollable'
import {
  BroadcastTextPanel,
  GossipMenuEditor,
  NpcTextPanel
} from '#/components/GossipEditor'
import { NumberField } from '#/components/NumberField'
import { SearchField } from '#/components/SearchField'
import { executeQuery } from '#/bridge/database'
import { DEFAULT_ENGINE, normalizeEngine } from '#/engines'
import { useActiveConnection } from '#/state/connection'
import { cn } from '#/utils/cn'
import {
  gossipNextMenuIdSql,
  gossipSearchMenusQuery,
  npcTextNextIdSql,
  npcTextSearchQuery,
  resolveGossipSchema,
  type GossipMenuSummary,
  type NpcTextSummary
} from '#/utils/gossip-sql'

export type GossipSection = 'menus' | 'npc_text' | 'broadcast_text'

type GossipLocationSearch = {
  menuId?: number
  tab?: GossipSection
  textId?: number
  broadcastId?: number
}

function normalizeSection(raw: unknown): GossipSection | undefined {
  if (raw === 'menus' || raw === 'npc_text' || raw === 'broadcast_text') return raw
  return undefined
}

export function GossipScreen() {
  const { t } = useTranslation()
  const appConfig = useAppConfig()
  const aiEnabled = isAiChatAvailable(appConfig.ai)
  const [aiChatOpen, setAiChatOpen] = useState(false)
  const activeConnection = useActiveConnection()
  const hasConnection = activeConnection.connected
  const engine = normalizeEngine(activeConnection.engine ?? DEFAULT_ENGINE)
  const schema = (resolveGossipSchema(engine))

  const navigate = useNavigate()
  const search = useSearch({ strict: false }) as GossipLocationSearch

  const routeMenuId = typeof search.menuId === 'number' && Number.isFinite(search.menuId) && search.menuId > 0
    ? Math.trunc(search.menuId)
    : null
  const routeSection = normalizeSection(search.tab)
  const routeTextId = typeof search.textId === 'number' && Number.isFinite(search.textId) && search.textId > 0
    ? Math.trunc(search.textId)
    : null
  const routeBroadcastId = typeof search.broadcastId === 'number' && Number.isFinite(search.broadcastId) && search.broadcastId > 0
    ? Math.trunc(search.broadcastId)
    : null

  const [fallbackSection, setFallbackSection] = useState<GossipSection>(routeSection ?? 'menus')
  const [fallbackMenuId, setFallbackMenuId] = useState<number | null>(routeMenuId)
  const [fallbackTextId, setFallbackTextId] = useState<number | null>(routeTextId)
  const [fallbackBroadcastId, setFallbackBroadcastId] = useState<number | null>(routeBroadcastId)
  const [menuBreadcrumbs, setMenuBreadcrumbs] = useState<number[]>([])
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
          const inputId = activeSection === 'npc_text' ? 'gossip-npc-text-search' : 'gossip-menu-search'
          document.getElementById(inputId)?.focus()
        })
      }
    }
  ])

  const activeSection = routeSection ?? fallbackSection
  const activeMenuId = routeMenuId ?? fallbackMenuId
  const activeTextId = routeTextId ?? fallbackTextId
  const activeBroadcastId = routeBroadcastId ?? fallbackBroadcastId

  const [menuSearch, setMenuSearch] = useState('')
  const [debouncedMenuSearch] = useDebouncedValue(menuSearch, { wait: 200 })
  const [quickMenuInput, setQuickMenuInput] = useState('')
  const [menus, setMenus] = useState<GossipMenuSummary[]>([])
  const [loadingMenus, setLoadingMenus] = useState(false)
  const [menusError, setMenusError] = useState<string | null>(null)

  const [npcTextSearch, setNpcTextSearch] = useState('')
  const [debouncedNpcTextSearch] = useDebouncedValue(npcTextSearch, { wait: 200 })
  const [quickNpcTextInput, setQuickNpcTextInput] = useState('')
  const [npcTexts, setNpcTexts] = useState<NpcTextSummary[]>([])
  const [loadingNpcTexts, setLoadingNpcTexts] = useState(false)
  const [npcTextsError, setNpcTextsError] = useState<string | null>(null)

  const loadMenus = async (query = debouncedMenuSearch, targetEngine = engine, connected = hasConnection) => {
    if (!connected) {
      setMenus([])
      setMenusError(null)
      return
    }
    setLoadingMenus(true)
    setMenusError(null)
    try {
      const { sql, values } = gossipSearchMenusQuery({ query, limit: 80 }, targetEngine)
      const res = await executeQuery({ query: sql, values, limit: 80, source: 'gossip-list', internal: true })
      setMenus(res.rows.map((row) => ({
        menuId: Number(row[0] ?? 0),
        textId: Number(row[1] ?? 0),
        sampleText: String(row[2] ?? ''),
        optionCount: Number(row[3] ?? 0),
        creatureCount: Number(row[4] ?? 0)
      })))
    } catch (err) {
      setMenusError(err instanceof Error ? err.message : String(err))
    } finally {
      setLoadingMenus(false)
    }
  }

  const loadNpcTexts = async (query = debouncedNpcTextSearch, targetEngine = engine, connected = hasConnection) => {
    if (!connected) {
      setNpcTexts([])
      setNpcTextsError(null)
      return
    }
    setLoadingNpcTexts(true)
    setNpcTextsError(null)
    try {
      const { sql, values } = npcTextSearchQuery({ query, limit: 80 }, targetEngine)
      const res = await executeQuery({ query: sql, values, limit: 80, source: 'gossip-npc-list', internal: true })
      setNpcTexts(res.rows.map((row) => ({
        id: Number(row[0] ?? 0),
        sampleText: String(row[1] ?? '')
      })))
    } catch (err) {
      setNpcTextsError(err instanceof Error ? err.message : String(err))
    } finally {
      setLoadingNpcTexts(false)
    }
  }

  const onLoadMenus = useEffectEvent(loadMenus)
  const onLoadNpcTexts = useEffectEvent(loadNpcTexts)

  useEffect(() => {
    if (activeSection === 'menus') void onLoadMenus(debouncedMenuSearch, engine, hasConnection)
  }, [activeSection, debouncedMenuSearch, engine, hasConnection])

  useEffect(() => {
    if (activeSection === 'npc_text') void onLoadNpcTexts(debouncedNpcTextSearch, engine, hasConnection)
  }, [activeSection, debouncedNpcTextSearch, engine, hasConnection])

  const selectSection = (nextSection: GossipSection, extra?: { broadcastId?: number }) => {
    setFallbackSection(nextSection)
    if (extra?.broadcastId !== undefined) setFallbackBroadcastId(extra.broadcastId)
    void navigate({
      to: '/gossip',
      search: {
        tab: nextSection,
        menuId: nextSection === 'menus' ? (activeMenuId ?? undefined) : undefined,
        textId: nextSection === 'npc_text' ? (activeTextId ?? undefined) : undefined,
        broadcastId: nextSection === 'broadcast_text' ? (extra?.broadcastId ?? activeBroadcastId ?? undefined) : undefined
      },
      replace: true
    })
  }

  const selectMenu = (nextMenuId: number, pushCrumb = false) => {
    if (pushCrumb && activeMenuId !== null && activeMenuId !== nextMenuId) {
      setMenuBreadcrumbs((prev) => [...prev, activeMenuId])
    } else if (!pushCrumb) {
      setMenuBreadcrumbs([])
    }
    setFallbackSection('menus')
    setFallbackMenuId(nextMenuId)
    void navigate({
      to: '/gossip',
      search: { tab: 'menus', menuId: nextMenuId },
      replace: true
    })
  }

  const handlePopBreadcrumb = () => {
    if (menuBreadcrumbs.length === 0) return
    const parent = menuBreadcrumbs[menuBreadcrumbs.length - 1]
    setMenuBreadcrumbs((prev) => prev.slice(0, -1))
    setFallbackMenuId(parent)
    void navigate({
      to: '/gossip',
      search: { tab: 'menus', menuId: parent },
      replace: true
    })
  }

  const selectNpcText = (nextId: number) => {
    setFallbackSection('npc_text')
    setFallbackTextId(nextId)
    void navigate({
      to: '/gossip',
      search: { tab: 'npc_text', textId: nextId },
      replace: true
    })
  }

  const handleCreateMenu = async () => {
    if (!hasConnection) return
    try {
      const res = await executeQuery({
        query: gossipNextMenuIdSql(engine),
        limit: 1,
        source: 'gossip-new-menu',
        internal: true
      })
      const nextId = Math.max(1, Number(res.rows[0]?.[0] ?? 1))
      selectMenu(nextId, false)
    } catch (err) {
      setMenusError(err instanceof Error ? err.message : String(err))
    }
  }

  const handleCreateNpcText = async () => {
    if (!hasConnection) return
    try {
      const res = await executeQuery({
        query: npcTextNextIdSql(engine),
        limit: 1,
        source: 'gossip-new-npctext',
        internal: true
      })
      const nextId = Math.max(1, Number(res.rows[0]?.[0] ?? 1))
      selectNpcText(nextId)
    } catch (err) {
      setNpcTextsError(err instanceof Error ? err.message : String(err))
    }
  }

  const parsedQuickMenu = Number(quickMenuInput.trim())
  const canQuickOpenMenu = Number.isInteger(parsedQuickMenu) && parsedQuickMenu > 0

  const parsedQuickText = Number(quickNpcTextInput.trim())
  const canQuickOpenText = Number.isInteger(parsedQuickText) && parsedQuickText > 0

  const lastCrumb = menuBreadcrumbs.length > 0 ? menuBreadcrumbs[menuBreadcrumbs.length - 1] : null

  return (
    <div className="flex h-full min-h-0 flex-1 flex-col overflow-hidden bg-(--color-workbench-background)">
      <div className="flex h-12 shrink-0 flex-wrap items-center justify-between gap-3 border-b border-line bg-surface px-4">
        <div className="flex items-center gap-2">
          <GossipIcon className="size-4 text-accent" />
          <h1 className="text-[15px] font-semibold text-(--color-workbench-foreground)">
            {t('gossipUi.title')}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'menus', label: t('gossipUi.menusTab') },
              { id: 'npc_text', label: t('gossipUi.npcTextTab', { table: schema.npcText.table }) },
              {
                id: 'broadcast_text',
                label: schema.broadcastText.supported
                  ? t('gossipUi.broadcastTab', { table: schema.broadcastText.table })
                  : t('gossipUi.broadcastOff')
              }
            ] as const
          ).map((item) => {
            const active = activeSection === item.id
            return (
              <button
                key={item.id}
                type="button"
                aria-pressed={active}
                onClick={() => selectSection(item.id)}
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

      {activeSection === 'broadcast_text'
        ? (
            <Scrollable className="min-h-0 flex-1">
              <BroadcastTextPanel
                engine={engine}
                initialId={activeBroadcastId}
                hasConnection={hasConnection}
              />
            </Scrollable>
          )
        : activeSection === 'npc_text'
          ? (
              <EntityWorkspaceShell
                searchLabel={schema.npcText.table}
                searchCollapsed={searchCollapsed}
                onSearchCollapsedChange={setSearchCollapsed}
                searchPanel={(
                  <aside className="flex h-full min-h-0 flex-col bg-surface">
                    <div className="space-y-2.5 border-b border-line p-3.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-body font-semibold text-(--color-workbench-foreground)">
                          {schema.npcText.table}
                        </span>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            disabled={!hasConnection}
                            onClick={() => void handleCreateNpcText()}
                            className="inline-flex h-7 items-center gap-1 rounded-md border border-line bg-(--input-background) px-2 text-[11.5px] font-medium text-text-muted transition-colors hover:text-(--color-workbench-foreground) disabled:opacity-50"
                          >
                            <PlusIcon className="size-3.5" />
                            {t('gossipUi.new')}
                          </button>
                          <RefreshButton
                            aria-label={t('gossipUi.refreshNpcText')}
                            refreshing={loadingNpcTexts}
                            onRefresh={() => void loadNpcTexts()}
                            className="flex size-7 items-center justify-center rounded-md border border-line bg-(--input-background) text-text-muted transition-colors hover:text-(--color-workbench-foreground)"
                            iconClassName="size-3.5"
                          />
                        </div>
                      </div>

                      <SearchField
                        id="gossip-npc-text-search"
                        value={npcTextSearch}
                        onChange={(event) => setNpcTextSearch(event.target.value)}
                        placeholder={t('gossipUi.searchNpcTextPlaceholder')}
                        aria-label={t('gossipUi.searchNpcTextLabel')}
                        className="h-8"
                      />

                      <div className="flex items-center gap-1.5">
                        <NumberField
                          value={quickNpcTextInput}
                          min={1}
                          placeholder={t('gossipUi.openIdPlaceholder')}
                          aria-label={t('gossipUi.openNpcTextLabel')}
                          onChange={(event) => setQuickNpcTextInput(event.target.value)}
                          className="h-8 flex-1"
                        />
                        <button
                          type="button"
                          disabled={!canQuickOpenText}
                          onClick={() => {
                            if (canQuickOpenText) selectNpcText(parsedQuickText)
                          }}
                          className="h-8 shrink-0 rounded-md bg-(--button-primary-background) px-2.5 text-label font-medium text-(--button-primary-foreground) disabled:opacity-50"
                        >
                          {t('gossipUi.open')}
                        </button>
                      </div>
                    </div>

                    <Scrollable className="min-h-0 flex-1">
                      {!hasConnection && (
                        <p className="p-4 text-center text-label text-text-secondary">
                          {t('gossipUi.connectNpcText')}
                        </p>
                      )}
                      {hasConnection && loadingNpcTexts && (
                        <p className="p-4 text-center text-label text-text-muted">{t('gossipUi.loading')}</p>
                      )}
                      {hasConnection && !loadingNpcTexts && npcTextsError && (
                        <p className="p-3 text-label text-red-400">{npcTextsError}</p>
                      )}
                      {hasConnection && !loadingNpcTexts && !npcTextsError && npcTexts.length === 0 && (
                        <p className="p-4 text-center text-label text-text-secondary">
                          {t('gossipUi.emptyNpcText')}
                        </p>
                      )}
                      {hasConnection && !loadingNpcTexts && !npcTextsError && npcTexts.length > 0 && (
                        <div className="divide-y divide-line/60">
                          {npcTexts.map((item) => {
                            const isSelected = activeTextId === item.id
                            return (
                              <button
                                key={item.id}
                                type="button"
                                onClick={() => selectNpcText(item.id)}
                                className={cn(
                                  'flex w-full flex-col gap-0.5 px-3.5 py-2.5 text-left transition-colors',
                                  isSelected
                                    ? 'bg-accent/10 shadow-[inset_3px_0_0_var(--color-accent)]'
                                    : 'hover:bg-(--input-background)'
                                )}
                              >
                                <span className="font-mono font-semibold text-(--color-workbench-foreground) tabular-nums">
                                  {`#${item.id}`}
                                </span>
                                <p className="truncate text-label text-text-muted">
                                  {item.sampleText || t('gossipUi.emptyValue')}
                                </p>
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
                  {activeTextId !== null && activeTextId > 0
                    ? (
                        <NpcTextPanel
                          textId={activeTextId}
                          engine={engine}
                          onCreatedId={(nextId) => selectNpcText(nextId)}
                          onSaved={() => void loadNpcTexts()}
                        />
                      )
                    : (
                        <div className="p-6 text-body text-text-muted">
                          {t('gossipUi.selectNpcTextHint', { table: schema.npcText.table })}
                        </div>
                      )}
                </Scrollable>
              </EntityWorkspaceShell>
            )
          : (
              <EntityWorkspaceShell
                searchLabel={schema.menu.table}
                searchCollapsed={searchCollapsed}
                onSearchCollapsedChange={setSearchCollapsed}
                searchPanel={(
                  <aside className="flex h-full min-h-0 flex-col bg-surface">
                    <div className="space-y-2.5 border-b border-line p-3.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-body font-semibold text-(--color-workbench-foreground)">
                          {schema.menu.table}
                        </span>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            disabled={!hasConnection}
                            onClick={() => void handleCreateMenu()}
                            className="inline-flex h-7 items-center gap-1 rounded-md border border-line bg-(--input-background) px-2 text-[11.5px] font-medium text-text-muted transition-colors hover:text-(--color-workbench-foreground) disabled:opacity-50"
                          >
                            <PlusIcon className="size-3.5" />
                            {t('gossipUi.new')}
                          </button>
                          <RefreshButton
                            aria-label={t('gossipUi.refreshMenus')}
                            refreshing={loadingMenus}
                            onRefresh={() => void loadMenus()}
                            className="flex size-7 items-center justify-center rounded-md border border-line bg-(--input-background) text-text-muted transition-colors hover:text-(--color-workbench-foreground)"
                            iconClassName="size-3.5"
                          />
                        </div>
                      </div>

                      <SearchField
                        id="gossip-menu-search"
                        value={menuSearch}
                        onChange={(event) => setMenuSearch(event.target.value)}
                        placeholder={t('gossipUi.searchMenuPlaceholder')}
                        aria-label={t('gossipUi.searchMenuLabel')}
                        className="h-8"
                      />

                      <div className="flex items-center gap-1.5">
                        <NumberField
                          value={quickMenuInput}
                          min={1}
                          placeholder={t('gossipUi.openMenuIdPlaceholder')}
                          aria-label={t('gossipUi.openMenuLabel')}
                          onChange={(event) => setQuickMenuInput(event.target.value)}
                          className="h-8 flex-1"
                        />
                        <button
                          type="button"
                          disabled={!canQuickOpenMenu}
                          onClick={() => {
                            if (canQuickOpenMenu) selectMenu(parsedQuickMenu, false)
                          }}
                          className="h-8 shrink-0 rounded-md bg-(--button-primary-background) px-2.5 text-label font-medium text-(--button-primary-foreground) disabled:opacity-50"
                        >
                          {t('gossipUi.open')}
                        </button>
                      </div>
                    </div>

                    <Scrollable className="min-h-0 flex-1">
                      {!hasConnection && (
                        <p className="p-4 text-center text-label text-text-secondary">
                          {t('gossipUi.connectMenus')}
                        </p>
                      )}
                      {hasConnection && loadingMenus && (
                        <p className="p-4 text-center text-label text-text-muted">{t('gossipUi.loadingMenus')}</p>
                      )}
                      {hasConnection && !loadingMenus && menusError && (
                        <p className="p-3 text-label text-red-400">{menusError}</p>
                      )}
                      {hasConnection && !loadingMenus && !menusError && menus.length === 0 && (
                        <p className="p-4 text-center text-label text-text-secondary">
                          {t('gossipUi.emptyMenus')}
                        </p>
                      )}
                      {hasConnection && !loadingMenus && !menusError && menus.length > 0 && (
                        <div className="divide-y divide-line/60">
                          {menus.map((item) => {
                            const isSelected = activeMenuId === item.menuId
                            return (
                              <button
                                key={item.menuId}
                                type="button"
                                onClick={() => selectMenu(item.menuId, false)}
                                className={cn(
                                  'flex w-full flex-col gap-1 px-3.5 py-2.5 text-left transition-colors',
                                  isSelected
                                    ? 'bg-accent/10 shadow-[inset_3px_0_0_var(--color-accent)]'
                                    : 'hover:bg-(--input-background)'
                                )}
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span className="font-mono font-semibold text-(--color-workbench-foreground) tabular-nums">
                                    {t('gossipUi.menuLabel', { id: item.menuId })}
                                  </span>
                                  <span className="font-mono text-caption text-text-muted tabular-nums">
                                    {`${item.optionCount} op · ${item.creatureCount} npc`}
                                  </span>
                                </div>
                                <p className="truncate text-label text-text-muted">
                                  {item.sampleText || `TextID #${item.textId}`}
                                </p>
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
                  {lastCrumb !== null && (
                    <div className="border-b border-line bg-surface px-4 py-2">
                      <button
                        type="button"
                        onClick={handlePopBreadcrumb}
                        className="inline-flex h-7 items-center gap-1 rounded-md border border-line bg-(--input-background) px-2.5 text-label font-medium text-text-muted transition-colors hover:text-(--color-workbench-foreground)"
                      >
                        <ChevronLeftIcon className="size-3.5" />
                        {t('gossipUi.backToMenu', { id: lastCrumb })}
                      </button>
                    </div>
                  )}

                  <GossipMenuEditor
                    menuId={activeMenuId}
                    engine={engine}
                    onOpenSubMenu={(targetId) => selectMenu(targetId, true)}
                    onOpenBroadcastCatalog={(btId) => selectSection('broadcast_text', { broadcastId: btId })}
                    onOpenCreature={(entry) => {
                      void navigate({ to: '/creatures', search: { entry } })
                    }}
                    onOpenConditions={(scope) => {
                      void navigate({ to: '/conditions', search: scope })
                    }}
                  />
                </Scrollable>
              </EntityWorkspaceShell>
            )}
      <EntityAiChatDrawer
        open={aiChatOpen}
        onOpenChange={setAiChatOpen}
        entityType="gossip"
        hasRecord={activeSection === 'menus' ? activeMenuId !== null : activeTextId !== null}
        entityId={activeSection === 'menus' ? (activeMenuId ? String(activeMenuId) : undefined) : (activeTextId ? String(activeTextId) : undefined)}
        entityTitle={activeSection === 'menus' ? (activeMenuId ? `Menu #${activeMenuId}` : undefined) : (activeTextId ? `NPC Text #${activeTextId}` : undefined)}
        contextNote={`Active section: ${activeSection}. MenuID: ${activeMenuId ?? 'none'}, TextID: ${activeTextId ?? 'none'}, BroadcastID: ${activeBroadcastId ?? 'none'}.`}
        engine={engine}
        onSelectHit={(hit) => {
          if (hit.subtitle === 'npc_text') {
            selectNpcText(hit.id)
          } else {
            selectMenu(hit.id, false)
          }
        }}
        onSelectRecord={(id) => {
          if (activeSection === 'npc_text') selectNpcText(id)
          else selectMenu(id, false)
        }}
        onSqlExecuted={async () => {
          await loadMenus()
          await loadNpcTexts()
        }}
      />
    </div>
  )
}
