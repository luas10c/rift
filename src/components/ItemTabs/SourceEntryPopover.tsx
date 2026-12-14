import { useEffect, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { ReactComponent as ChevronDownIcon } from '#/assets/chevron-down.svg'
import { Spinner } from '#/components/Spinner'
import { Popover } from '#/components/Popover'
import { cn } from '#/utils/cn'
import { executeQuery } from '#/bridge/database'
import { DEFAULT_ENGINE, iconBuildForEngine, normalizeEngine } from '#/engines'
import { loadIcons, resolveItemIconUrl } from '#/utils/item-icons'
import { parseWowColorName } from '#/utils/wow-color'
import { qualityColorFromValue, qualityLabelFromValue } from '#/utils/item-quality'
import {
  classLabelFromValue,
  displayNameFrom,
  fetchItemPreview,
  formatWowMoney
} from '#/utils/item-preview'
import { lookupEntryFrom } from '#/utils/entry-lookup'
import { useActiveConnection } from '#/state/connection'

type SourceKind = 'creature' | 'gameobject' | 'item'

function kindForTable(table: string | null | undefined): SourceKind {
  const t = (table ?? '').toLowerCase()
  if (t.startsWith('creature') || t.startsWith('pickpocket') || t.startsWith('skinning')) return 'creature'
  if (t.startsWith('gameobject')) return 'gameobject'
  return 'item'
}

type SourceLine = {
  labelKey?: string
  label?: string
  value: string
}

type SourceModel = {
  kindKey: 'creatureKind' | 'gameobjectKind' | 'itemKind'
  entry: number
  name: string
  nameColor?: string
  subtitle?: string
  lines: Array<SourceLine>
  displayId?: number
}

const RANK_LABELS: Record<string, string> = {
  '0': 'Normal',
  '1': 'Elite',
  '2': 'Rare Elite',
  '3': 'Rare',
  '4': 'World Boss'
}

type SourceState =
  | { status: 'loading' }
  | { status: 'found', model: SourceModel }
  | { status: 'missing' }
  | { status: 'error' }

const cell = (value: unknown): string => (value === null || value === undefined ? '' : String(value))

const creatureCache = new Map<string, SourceModel | 'missing'>()
const gameobjectCache = new Map<string, SourceModel | 'missing'>()

export function __clearSourceCache(): void {
  creatureCache.clear()
  gameobjectCache.clear()
}

async function fetchCreatureSource(engine: string, entry: number): Promise<SourceModel | 'missing'> {
  const key = `${engine}:${entry}`
  const cached = creatureCache.get(key)
  if (cached !== undefined) return cached
  const rankCol = engine === 'skyfire-548' ? '`npc_rank`' : '`rank`'
  const result = await executeQuery({
    query: `SELECT \`name\`, \`subname\`, \`minlevel\`, \`maxlevel\`, ${rankCol}, \`ScriptName\`, \`AIName\` FROM \`creature_template\` WHERE \`entry\` = ?`,
    values: [entry],
    limit: 1
  })
  if (result.rows.length === 0) {
    creatureCache.set(key, 'missing')
    return 'missing'
  }
  const row = result.rows[0]
  const rawName = cell(row[0])
  const parsed = parseWowColorName(rawName)
  const min = cell(row[2])
  const max = cell(row[3])
  const rank = cell(row[4])
  const scriptName = cell(row[5])
  const aiName = cell(row[6])
  const subname = cell(row[1])
  const model: SourceModel = {
    kindKey: 'creatureKind',
    entry,
    name: parsed.text.trim() || `Creature ${entry}`,
    subtitle: subname || undefined,
    lines: [
      { labelKey: 'level', value: min === max ? min : `${min}–${max}` },
      { labelKey: 'rank', value: RANK_LABELS[rank] ?? rank },
      ...(scriptName ? [{ label: 'ScriptName', value: scriptName }] : []),
      ...(aiName ? [{ label: 'AIName', value: aiName }] : [])
    ]
  }
  creatureCache.set(key, model)
  return model
}

async function fetchGameObjectSource(entry: number): Promise<SourceModel | 'missing'> {
  const key = String(entry)
  const cached = gameobjectCache.get(key)
  if (cached !== undefined) return cached
  const result = await executeQuery({
    query: 'SELECT `name`, `type`, `displayId` FROM `gameobject_template` WHERE `entry` = ?',
    values: [entry],
    limit: 1
  })
  if (result.rows.length === 0) {
    gameobjectCache.set(key, 'missing')
    return 'missing'
  }
  const row = result.rows[0]
  const parsed = parseWowColorName(cell(row[0]))
  const model: SourceModel = {
    kindKey: 'gameobjectKind',
    entry,
    name: parsed.text.trim() || `GameObject ${entry}`,
    lines: [
      { label: 'type', value: cell(row[1]) },
      { label: 'displayId', value: cell(row[2]) }
    ]
  }
  gameobjectCache.set(key, model)
  return model
}

async function fetchItemSource(engine: string, entry: number): Promise<SourceModel | 'missing'> {
  const result = await fetchItemPreview(engine as Parameters<typeof fetchItemPreview>[0], entry)
  if (result === 'missing') return 'missing'
  const name = displayNameFrom(result)
  return {
    kindKey: 'itemKind',
    entry,
    name: name.text,
    nameColor: name.color ?? qualityColorFromValue(result.quality),
    subtitle: `${qualityLabelFromValue(result.quality)} · Entry ${result.entry}`,
    displayId: result.displayId,
    lines: [
      { labelKey: 'classLabel', value: classLabelFromValue(result.classId) },
      { labelKey: 'itemLevel', value: result.itemLevel || '—' },
      { labelKey: 'requiredLevel', value: result.requiredLevel || '—' },
      { labelKey: 'sellPrice', value: formatWowMoney(result.sellPrice) }
    ]
  }
}

function SourceItemIcon({ displayId, className }: { displayId: number, className?: string }) {
  const activeConnection = useActiveConnection()
  const engine = normalizeEngine(activeConnection.engine ?? DEFAULT_ENGINE)
  const [iconUrl, setIconUrl] = useState<string | null>(null)

  useEffect(() => {
    if (displayId <= 0) return undefined
    let alive = true
    const build = iconBuildForEngine(engine)
    loadIcons(build, [displayId])
      .then((urls) => {
        if (alive) setIconUrl(urls[displayId] ?? null)
      })
      .catch(() => undefined)
    return () => {
      alive = false
    }
  }, [engine, displayId])

  const resolvedUrl = displayId > 0 ? iconUrl : null

  return (
    <span className={cn('relative flex shrink-0 items-center justify-center overflow-hidden rounded-md border-2 bg-(--input-background)', className)} style={{ borderColor: 'var(--input-border-color)' }}>
      <img src={resolveItemIconUrl(resolvedUrl)} alt="" aria-hidden="true" width={48} height={48} draggable={false} className="size-full object-cover" />
    </span>
  )
}

export function SourceEntryPopover({ table, entry }: { table: string, entry: string }) {
  const { t } = useTranslation()
  const activeConnection = useActiveConnection()
  const engine = normalizeEngine(activeConnection.engine ?? DEFAULT_ENGINE)
  const [opened, setOpened] = useState(false)
  const [nonce, setNonce] = useState(0)
  const entryNumber = lookupEntryFrom(entry)
  const kind = kindForTable(table)

  const [stored, setStored] = useState<{ key: string, state: SourceState }>({ key: '', state: { status: 'loading' } })
  const loadKey = `${engine}:${entryNumber}:${kind}:${nonce}`
  const state: SourceState = stored.key === loadKey
    ? stored.state
    : entryNumber === null || entryNumber <= 0
      ? { status: 'missing' }
      : { status: 'loading' }

  useEffect(() => {
    if (!opened) return undefined
    if (entryNumber === null || entryNumber <= 0) return undefined
    let cancelled = false
    const load = async (): Promise<SourceModel | 'missing'> => {
      if (kind === 'creature') return fetchCreatureSource(engine, entryNumber)
      if (kind === 'gameobject') return fetchGameObjectSource(entryNumber)
      return fetchItemSource(engine, entryNumber)
    }
    load()
      .then((model) => {
        if (cancelled) return
        setStored({ key: loadKey, state: model === 'missing' ? { status: 'missing' } : { status: 'found', model } })
      })
      .catch(() => {
        if (!cancelled) setStored({ key: loadKey, state: { status: 'error' } })
      })
    return () => {
      cancelled = true
    }
  }, [opened, engine, entryNumber, kind, nonce, loadKey])

  const retry = () => setNonce((n) => n + 1)

  const invalidate = () => {
    if (kind === 'creature') creatureCache.delete(String(entryNumber))
    if (kind === 'gameobject') gameobjectCache.delete(String(entryNumber))
    if (kind === 'item' && entryNumber !== null) {
      import('#/utils/item-preview').then(({ __invalidatePreview }) => {
        __invalidatePreview(engine, entryNumber)
      }).catch(() => undefined)
    }
    retry()
  }

  const model = state.status === 'found' ? state.model : null

  let content: ReactNode
  if (state.status === 'loading') {
    content = (
      <div className="flex items-center justify-center gap-2 p-6 text-body text-text-muted">
        <Spinner className="size-4 animate-spin" aria-hidden="true" />
        {t('entityTabs.common.loading')}
      </div>
    )
  } else if (state.status === 'error') {
    content = (
      <div className="flex flex-col items-center gap-2 p-5 text-center">
        <p className="text-body font-semibold text-(--color-workbench-foreground)">{t('entityTabs.common.dbQueryError')}</p>
        <button type="button" onClick={invalidate} className="mt-1 flex h-7 items-center gap-1.5 rounded-md px-2 text-label text-accent hover:bg-(--button-ghost-hover-background)">
          {t('entityTabs.common.retry')}
        </button>
      </div>
    )
  } else if (state.status === 'missing' || !model) {
    content = (
      <div className="flex flex-col items-center gap-2 p-5 text-center">
        <p className="text-body font-semibold text-(--color-workbench-foreground)">
          {t('entityTabs.item.sourcePopover.notFoundTitle', { entry: entryNumber })}
        </p>
        <p className="text-label text-text-secondary">{t('entityTabs.item.sourcePopover.notFoundDesc')}</p>
        <button type="button" onClick={invalidate} className="mt-1 flex h-7 items-center gap-1.5 rounded-md px-2 text-label text-text-muted hover:bg-(--button-ghost-hover-background) hover:text-(--color-workbench-foreground)">
          {t('entityTabs.common.refresh')}
        </button>
      </div>
    )
  } else {
    content = (
      <div>
        <div className="flex items-start gap-3 p-3">
          {kind === 'item' && model.displayId !== undefined
            ? <SourceItemIcon displayId={model.displayId} className="size-14" />
            : (
                <span className="flex size-14 shrink-0 items-center justify-center rounded-md border border-(--input-border-color) bg-(--input-background) text-caption font-semibold text-text-muted uppercase">
                  {kind === 'creature' ? 'NPC' : 'GO'}
                </span>
              )}
          <div className="min-w-0 flex-1">
            <p className="text-[10.5px] font-medium tracking-wide text-text-muted uppercase">{t(`entityTabs.item.sourcePopover.${model.kindKey}`)}</p>
            <p className="text-[14px] leading-snug font-semibold wrap-break-word text-(--color-workbench-foreground)" style={model.nameColor ? { color: model.nameColor } : undefined}>
              {model.name}
            </p>
            {model.subtitle && (
              <p className="mt-0.5 text-label text-text-muted">{model.subtitle}</p>
            )}
          </div>
        </div>
        <div className="grid grid-cols-2 gap-x-4 gap-y-2.5 border-t border-(--input-border-color) px-3 py-2.5">
          {model.lines.map((line) => {
            const label = line.labelKey ? t(`entityTabs.item.sourcePopover.${line.labelKey}`) : (line.label ?? '')
            return (
              <div key={line.labelKey ?? line.label} className="min-w-0">
                <p className="text-[10.5px] font-medium tracking-wide text-text-muted uppercase">{label}</p>
                <p className="truncate text-body text-(--color-workbench-foreground)" title={line.value}>{line.value}</p>
              </div>
            )
          })}
        </div>
      </div>
    )
  }

  return (
    <Popover.Root onOpenChange={(open) => { if (open) setOpened(true) }}>
      <Popover.Trigger
        type="button"
        aria-label={t('entityTabs.item.sourcePopover.viewSource', { entry })}
        className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 font-mono text-label text-accent tabular-nums transition-colors hover:bg-(--button-ghost-hover-background) focus-visible:ring-2 focus-visible:ring-accent/40 focus-visible:outline-none"
      >
        {entry}
        <ChevronDownIcon className="size-3 text-text-muted" />
      </Popover.Trigger>
      <Popover.Content side="bottom" align="start" sideOffset={6} className="w-72 overflow-hidden p-0">
        {content}
      </Popover.Content>
    </Popover.Root>
  )
}
