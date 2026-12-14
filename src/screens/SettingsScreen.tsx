import { useEffect, useRef, useState, type ComponentType, type ReactNode } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'

import { ReactComponent as ClockIcon } from '#/assets/clock-counter-clockwise.svg'
import { ReactComponent as CodeBracketsIcon } from '#/assets/code-brackets.svg'
import { ReactComponent as DatabaseIcon } from '#/assets/database.svg'
import { ReactComponent as DiscordIcon } from '#/assets/discord.svg'
import { ReactComponent as GlobeIcon } from '#/assets/globe.svg'
import { ReactComponent as GridIcon } from '#/assets/grid.svg'
import { ReactComponent as ListIcon } from '#/assets/list.svg'
import { ReactComponent as PaletteIcon } from '#/assets/palette.svg'
import { ReactComponent as RefreshIcon } from '#/assets/refresh.svg'
import { ReactComponent as SparklesIcon } from '#/assets/sparkles.svg'
import {
  DEFAULT_APPEARANCE_CONFIG,
  DISCORD_ACTIVITY_DETAIL_OPTIONS,
  patchAppConfig,
  SCROLLBAR_DISPLAY_OPTIONS,
  useAppConfig,
  type DiscordActivityDetail,
  type ScrollbarDisplayOption
} from '#/bridge/config'
import { Button } from '#/components/Button'
import { AiSettings } from '#/components/AiSettings'
import { ConnectionSettings } from '#/components/ConnectionSettings'
import { HistorySettings } from '#/components/HistorySettings'
import { IconResources } from '#/components/IconResources'
import { LanguagePicker } from '#/components/LanguagePicker'
import { Scrollable } from '#/components/Scrollable'
import { SearchField } from '#/components/SearchField'
import {
  SegmentedControl,
  SettingsNotice,
  SettingsRow
} from '#/components/SettingsPrimitives'
import * as Switch from '#/components/Switch'
import { ThemeCards } from '#/components/ThemePreview'
import { UpdaterSettings } from '#/components/UpdaterSettings'
import { normalizeLanguageTag, type SupportedLanguageTag } from '#/i18n'
import { useConnectionStore } from '#/state/connection'
import { cn } from '#/utils/cn'

const FONT_SCALE_OPTIONS = [0.9, 1, 1.1, 1.25] as const

type NavId =
  | 'language'
  | 'theme'
  | 'typography'
  | 'scrollbar'
  | 'connections'
  | 'resources'
  | 'ai'
  | 'updates'
  | 'history'
  | 'discord'

type NavItem = {
  id: NavId
  Icon: ComponentType<{ className?: string }>
  group: 'general' | 'workspace' | 'system'
}

const SETTINGS_NAV: readonly NavItem[] = [
  { id: 'language', Icon: GlobeIcon, group: 'general' },
  { id: 'theme', Icon: PaletteIcon, group: 'general' },
  { id: 'typography', Icon: CodeBracketsIcon, group: 'general' },
  { id: 'scrollbar', Icon: ListIcon, group: 'general' },
  { id: 'connections', Icon: DatabaseIcon, group: 'workspace' },
  { id: 'resources', Icon: GridIcon, group: 'workspace' },
  { id: 'ai', Icon: SparklesIcon, group: 'workspace' },
  { id: 'history', Icon: ClockIcon, group: 'workspace' },
  { id: 'updates', Icon: RefreshIcon, group: 'system' },
  { id: 'discord', Icon: DiscordIcon, group: 'system' }
]

const NAV_GROUPS: ReadonlyArray<NavItem['group']> = ['general', 'workspace', 'system']

function fontScaleLabel(scale: number): string {
  return `${Math.round(scale * 100)}%`
}

function SettingsSection({
  sectionId,
  Icon,
  title,
  description,
  children
}: {
  sectionId: NavId
  Icon: ComponentType<{ className?: string }>
  title: string
  description?: string
  children: ReactNode
}) {
  return (
    <section
      id={`settings-section-${sectionId}`}
      data-settings-section={sectionId}
      aria-label={title}
      className="flex flex-col gap-3"
    >
      <header className="flex items-start gap-3 px-0.5">
        <span
          aria-hidden="true"
          className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-line bg-card text-text-muted"
        >
          <Icon className="size-4" />
        </span>
        <div className="min-w-0 pt-0.5">
          <h2 className="text-[15px] font-semibold tracking-tight text-(--color-workbench-foreground)">
            {title}
          </h2>
          {description && (
            <p className="mt-1 max-w-xl text-xs leading-relaxed text-text-muted">
              {description}
            </p>
          )}
        </div>
      </header>
      <div className="overflow-hidden rounded-xl border border-line bg-card">
        <div className="flex flex-col">{children}</div>
      </div>
    </section>
  )
}

function ScrollbarPreview({ mode }: { mode: ScrollbarDisplayOption }) {
  const thumbOpacity = mode === 'always' ? 'opacity-100' : mode === 'scroll' ? 'opacity-70' : 'opacity-35'
  const trackOpacity = mode === 'always' ? 'opacity-100' : mode === 'scroll' ? 'opacity-70' : 'opacity-40'
  return (
    <div
      aria-hidden="true"
      className="flex w-full max-w-56 items-center gap-2 rounded-lg border border-(--input-border-color)/75 bg-(--input-background)/65 px-2.5 py-2"
    >
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="h-1.5 w-3/4 rounded-full bg-(--color-workbench-foreground)/35" />
        <span className="h-1.5 w-1/2 rounded-full bg-(--color-workbench-foreground)/20" />
      </div>
      <span
        className={cn(
          'flex h-6 w-2 shrink-0 items-start justify-center rounded-full bg-(--input-background) py-0.5 transition-opacity duration-200',
          trackOpacity
        )}
      >
        <span className={cn('block h-3 w-1 rounded-full bg-text-muted transition-opacity duration-200', thumbOpacity)} />
      </span>
    </div>
  )
}

function DiscordPreview({ detail }: { detail: DiscordActivityDetail }) {
  const { t } = useTranslation()
  return (
    <div
      aria-hidden="true"
      className="flex w-full max-w-56 flex-col gap-1.5 rounded-lg border border-(--input-border-color)/75 bg-(--input-background)/65 px-2.5 py-2"
    >
      <span className="flex items-center gap-1.5 text-caption font-medium text-(--color-workbench-foreground)">
        <span className="size-1.5 shrink-0 rounded-full bg-accent" />
        {t('discordPresence.usingRift')}
      </span>
      {detail !== 'minimal' && (
        <span className="h-1.5 w-4/5 rounded-full bg-(--color-workbench-foreground)/35" />
      )}
      {detail === 'detailed' && (
        <span className="h-1.5 w-3/5 rounded-full bg-(--color-workbench-foreground)/20" />
      )}
    </div>
  )
}

export function SettingsScreen() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { shellMode, isServerUnavailable } = useConnectionStore()
  const config = useAppConfig()
  const appearance = config.appearance
  const uiFontScale
    = appearance?.uiFontScale ?? DEFAULT_APPEARANCE_CONFIG.uiFontScale
  const monoFontScale
    = appearance?.monoFontScale ?? DEFAULT_APPEARANCE_CONFIG.monoFontScale
  const scrollbarDisplay
    = appearance?.scrollbarDisplay ?? DEFAULT_APPEARANCE_CONFIG.scrollbarDisplay
  const showColumnNames
    = appearance?.showColumnNames ?? DEFAULT_APPEARANCE_CONFIG.showColumnNames
  const discordActivityDetail: DiscordActivityDetail
    = config.discord?.activityDetail ?? 'basic'
  const language = normalizeLanguageTag(config.language)

  const viewportRef = useRef<HTMLDivElement | null>(null)
  const [activeSection, setActiveSection] = useState<NavId>(SETTINGS_NAV[0].id)
  const [navSearch, setNavSearch] = useState('')

  const handleNavClick = (id: NavId) => {
    setActiveSection(id)
    const viewport = viewportRef.current
    if (!viewport || typeof viewport.scrollTo !== 'function') return
    const target = viewport.querySelector<HTMLElement>(`[data-settings-section="${id}"]`)
    if (!target) return
    const top = target.getBoundingClientRect().top
      - viewport.getBoundingClientRect().top
      + viewport.scrollTop
      - 24
    const reduceMotion = typeof window.matchMedia === 'function'
      && window.matchMedia('(prefers-reduced-motion: reduce)').matches
    viewport.scrollTo({ top: Math.max(top, 0), behavior: reduceMotion ? 'auto' : 'smooth' })
  }

  useEffect(() => {
    const viewport = viewportRef.current
    if (!viewport) return
    const syncActiveSection = () => {
      const viewportTop = viewport.getBoundingClientRect().top
      let current: NavId = SETTINGS_NAV[0].id
      for (const item of SETTINGS_NAV) {
        const target = viewport.querySelector<HTMLElement>(`[data-settings-section="${item.id}"]`)
        if (!target) continue
        if (target.getBoundingClientRect().top - viewportTop <= 64) current = item.id
      }
      setActiveSection(current)
    }
    viewport.addEventListener('scroll', syncActiveSection, { passive: true })
    return () => viewport.removeEventListener('scroll', syncActiveSection)
  }, [])

  const handleUiFontScale = async (value: number) => {
    await patchAppConfig([{ key: 'appearance.uiFontScale', value }])
  }

  const handleMonoFontScale = async (value: number) => {
    await patchAppConfig([{ key: 'appearance.monoFontScale', value }])
  }

  const handleScrollbarDisplay = async (value: ScrollbarDisplayOption) => {
    await patchAppConfig([{ key: 'appearance.scrollbarDisplay', value }])
  }

  const handleShowColumnNames = async (value: boolean) => {
    await patchAppConfig([{ key: 'appearance.showColumnNames', value }])
  }

  const handleDiscordActivityDetail = async (value: DiscordActivityDetail) => {
    await patchAppConfig([{ key: 'discord.activityDetail', value }])
  }

  const handleLanguage = async (value: SupportedLanguageTag) => {
    if (value === language) return
    await patchAppConfig([{ key: 'language', value }])
  }

  const normalizedSearch = navSearch.trim().toLowerCase()
  const filteredNav = normalizedSearch === ''
    ? SETTINGS_NAV
    : SETTINGS_NAV.filter((item) => {
        const title = t(`settings.sections.${item.id}.title`).toLowerCase()
        const description = t(`settings.sections.${item.id}.description`).toLowerCase()
        return title.includes(normalizedSearch) || description.includes(normalizedSearch)
      })

  const typography = 'settings.sections.typography'
  const showLauncherReturn = shellMode === 'launcher'

  return (
    <div className="flex size-full flex-1 flex-col overflow-hidden bg-(--color-workbench-background) text-(--color-workbench-foreground) md:flex-row">
      <nav
        aria-label={t('settings.navLabel')}
        data-testid="settings-nav"
        className="flex w-full shrink-0 flex-col gap-3 border-b border-line bg-surface p-4 md:w-64 md:border-r md:border-b-0 md:px-3 md:py-5 md:pb-3"
      >
        <div className="flex flex-col gap-3 px-1 md:px-2">
          <div>
            <h1 className="text-base type-title font-semibold text-(--color-workbench-foreground)">
              {t('settings.title')}
            </h1>
            <p className="mt-1 hidden text-xs leading-relaxed text-text-muted sm:block">
              {t('settings.subtitle')}
            </p>
          </div>
          <SearchField
            value={navSearch}
            onChange={(event) => setNavSearch(event.target.value)}
            onClear={() => setNavSearch('')}
            placeholder={t('form.searchOptions')}
            size="sm"
          />
        </div>

        <div className="flex min-h-0 gap-4 overflow-x-auto px-1 pb-1 md:flex-1 md:flex-col md:overflow-x-visible md:overflow-y-auto md:px-2 md:pb-0">
          {filteredNav.length === 0 && (
            <p className="px-2 py-1 text-xs leading-relaxed text-text-muted">
              {t('settings.navSearchEmpty')}
            </p>
          )}
          {NAV_GROUPS.map((group) => {
            const items = filteredNav.filter((item) => item.group === group)
            if (items.length === 0) return null
            return (
              <div key={group} className="flex shrink-0 flex-col gap-1.5 md:shrink">
                <p className="hidden px-2 text-micro font-semibold tracking-[0.08em] text-fg-disabled uppercase md:block">
                  {t(`settings.navGroups.${group}`)}
                </p>
                <ul className="flex gap-1 md:flex-col">
                  {items.map((item) => {
                    const active = item.id === activeSection
                    const Icon = item.Icon
                    return (
                      <li key={item.id} className="shrink-0">
                        <button
                          type="button"
                          data-testid={`settings-nav-${item.id}`}
                          aria-current={active ? 'location' : undefined}
                          onClick={() => handleNavClick(item.id)}
                          className={cn(
                            'relative flex h-8.5 w-full cursor-pointer items-center gap-2.5 rounded-lg pr-3 pl-2.5 text-left text-body whitespace-nowrap transition-colors outline-none focus-visible:ring-2 focus-visible:ring-accent/40',
                            active
                              ? 'bg-accent/12 font-medium text-accent'
                              : 'text-text-muted hover:bg-(--button-ghost-hover-background) hover:text-(--color-workbench-foreground)'
                          )}
                        >
                          <span
                            aria-hidden="true"
                            className={cn(
                              'absolute top-1/2 left-0 hidden h-4 w-0.5 -translate-y-1/2 rounded-full bg-accent md:block',
                              active ? 'opacity-100' : 'opacity-0'
                            )}
                          />
                          <Icon className={cn('size-4 shrink-0', active ? 'opacity-100' : 'opacity-70')} />
                          <span className="truncate">{t(`settings.sections.${item.id}.title`)}</span>
                        </button>
                      </li>
                    )
                  })}
                </ul>
              </div>
            )
          })}
        </div>

        {showLauncherReturn && (
          <div className="px-1 md:border-t md:border-line md:px-2 md:pt-3">
            <Button
              type="button"
              size="sm"
              variant="secondary"
              className="w-full"
              data-testid="settings-back-to-launcher"
              onClick={() => void navigate({ to: '/connections/new' })}
            >
              {t('settings.backToLauncher')}
            </Button>
          </div>
        )}
      </nav>

      <Scrollable
        scrollRef={viewportRef}
        className="min-w-0 flex-1"
        aria-label={t('settings.contentLabel')}
      >
        <div className="mx-auto flex w-full max-w-4xl flex-col gap-9 px-5 py-7 pb-14 sm:px-8">
          {(showLauncherReturn || isServerUnavailable) && (
            <SettingsNotice tone="info" role="note" className="rounded-xl px-4 py-3">
              <span data-testid="settings-offline-note">
                {t('settings.offlineAvailabilityNote')}
              </span>
            </SettingsNotice>
          )}

          <SettingsSection
            sectionId="language"
            Icon={GlobeIcon}
            title={t('settings.sections.language.title')}
            description={t('settings.sections.language.description')}
          >
            <div className="grid w-full grid-cols-1 gap-3 px-5 py-4 sm:grid-cols-[minmax(0,3fr)_minmax(13rem,2fr)] sm:items-center sm:gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(15rem,1fr)]">
              <div className="min-w-0">
                <p className="text-body font-medium text-(--color-workbench-foreground)">
                  {t('settings.sections.language.rowTitle')}
                </p>
                <p className="mt-1 text-xs leading-relaxed text-text-muted">
                  {t('settings.sections.language.rowDescription')}
                </p>
              </div>
              <div className="w-full min-w-0">
                <LanguagePicker
                  value={language}
                  aria-label={t('settings.sections.language.rowTitle')}
                  className="h-12 w-full text-base"
                  onValueChange={(value) => void handleLanguage(value)}
                />
              </div>
            </div>
          </SettingsSection>

          <SettingsSection
            sectionId="theme"
            Icon={PaletteIcon}
            title={t('settings.sections.theme.title')}
            description={t('settings.sections.theme.description')}
          >
            <div className="p-4 sm:px-5">
              <ThemeCards />
            </div>
          </SettingsSection>

          <SettingsSection
            sectionId="typography"
            Icon={CodeBracketsIcon}
            title={t(`${typography}.title`)}
            description={t(`${typography}.description`)}
          >
            <div className="divide-y divide-line/60">
              <SettingsRow
                title={t(`${typography}.uiFontScale.title`)}
                description={t(`${typography}.uiFontScale.description`)}
                meta={(
                  <div className="overflow-hidden rounded-lg border border-(--input-border-color)/75 bg-(--input-background)/65 px-3 py-2">
                    <p className="text-[14px] leading-snug text-(--color-workbench-foreground)">
                      {t(`${typography}.uiPreview`)}
                    </p>
                  </div>
                )}
              >
                <SegmentedControl
                  value={uiFontScale}
                  options={FONT_SCALE_OPTIONS.map((scale) => ({ value: scale, label: fontScaleLabel(scale) }))}
                  onValueChange={(value) => void handleUiFontScale(value)}
                  name="ui-font-scale"
                  legend={t(`${typography}.uiFontScale.legend`)}
                />
              </SettingsRow>

              <SettingsRow
                title={t(`${typography}.monoFontScale.title`)}
                description={t(`${typography}.monoFontScale.description`)}
                meta={(
                  <div className="overflow-hidden rounded-lg border border-(--input-border-color)/75 bg-(--input-background)/65 px-3 py-2">
                    <code
                      className="block font-mono leading-relaxed break-all text-(--color-code-foreground)"
                      style={{ fontSize: 'var(--mono-font-size, 13.5px)' }}
                    >
                      SELECT entry, name FROM creature_template WHERE rank = 3;
                    </code>
                  </div>
                )}
              >
                <SegmentedControl
                  value={monoFontScale}
                  options={FONT_SCALE_OPTIONS.map((scale) => ({ value: scale, label: fontScaleLabel(scale) }))}
                  onValueChange={(value) => void handleMonoFontScale(value)}
                  name="mono-font-scale"
                  legend={t(`${typography}.monoFontScale.legend`)}
                />
              </SettingsRow>

              <SettingsRow
                title={t(`${typography}.showColumnNames.title`)}
                description={t(`${typography}.showColumnNames.description`)}
              >
                <Switch.Root
                  checked={showColumnNames}
                  onCheckedChange={(checked) => void handleShowColumnNames(checked)}
                  aria-label={t(`${typography}.showColumnNames.title`)}
                >
                  <Switch.Thumb />
                </Switch.Root>
              </SettingsRow>
            </div>
          </SettingsSection>

          <SettingsSection
            sectionId="scrollbar"
            Icon={ListIcon}
            title={t('settings.sections.scrollbar.title')}
            description={t('settings.sections.scrollbar.description')}
          >
            <SettingsRow
              title={t('settings.sections.scrollbar.rowTitle')}
              description={t('settings.sections.scrollbar.rowDescription')}
              meta={<ScrollbarPreview mode={scrollbarDisplay} />}
            >
              <SegmentedControl
                value={scrollbarDisplay}
                options={SCROLLBAR_DISPLAY_OPTIONS.map((mode) => ({
                  value: mode,
                  label: t(`settings.sections.scrollbar.options.${mode}`)
                }))}
                onValueChange={(value) => void handleScrollbarDisplay(value)}
                name="scrollbar-display"
                legend={t('settings.sections.scrollbar.legend')}
              />
            </SettingsRow>
          </SettingsSection>

          <SettingsSection
            sectionId="connections"
            Icon={DatabaseIcon}
            title={t('settings.sections.connections.title')}
            description={t('settings.sections.connections.description')}
          >
            <ConnectionSettings />
          </SettingsSection>

          <SettingsSection
            sectionId="resources"
            Icon={GridIcon}
            title={t('settings.sections.resources.title')}
            description={t('settings.sections.resources.description')}
          >
            <IconResources />
          </SettingsSection>

          <SettingsSection
            sectionId="ai"
            Icon={SparklesIcon}
            title={t('settings.sections.ai.title')}
            description={t('settings.sections.ai.description')}
          >
            <AiSettings />
          </SettingsSection>

          <SettingsSection
            sectionId="updates"
            Icon={RefreshIcon}
            title={t('settings.sections.updates.title')}
            description={t('settings.sections.updates.description')}
          >
            <UpdaterSettings
              onOpenUpdateDialog={() => {
                window.dispatchEvent(new CustomEvent('rift:open-update-dialog'))
              }}
            />
          </SettingsSection>

          <SettingsSection
            sectionId="history"
            Icon={ClockIcon}
            title={t('settings.sections.history.title')}
            description={t('settings.sections.history.description')}
          >
            <HistorySettings />
          </SettingsSection>

          <SettingsSection
            sectionId="discord"
            Icon={DiscordIcon}
            title={t('settings.sections.discord.title')}
            description={t('settings.sections.discord.description')}
          >
            <SettingsRow
              title={t('settings.sections.discord.rowTitle')}
              description={t('settings.sections.discord.rowDescription')}
              meta={<DiscordPreview detail={discordActivityDetail} />}
            >
              <SegmentedControl
                value={discordActivityDetail}
                options={DISCORD_ACTIVITY_DETAIL_OPTIONS.map((mode) => ({
                  value: mode,
                  label: t(`settings.sections.discord.options.${mode}`)
                }))}
                onValueChange={(value) => void handleDiscordActivityDetail(value)}
                name="discord-activity-detail"
                legend={t('settings.sections.discord.legend')}
              />
            </SettingsRow>
          </SettingsSection>
        </div>
      </Scrollable>
    </div>
  )
}
