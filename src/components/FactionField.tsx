import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { ReactComponent as CheckIcon } from '#/assets/check.svg'
import { ReactComponent as ChevronDownIcon } from '#/assets/chevron-down.svg'
import { ReactComponent as MagnifyingGlassIcon } from '#/assets/magnifying-glass.svg'
import { Popover } from '#/components/Popover'
import { Scrollable } from '#/components/Scrollable'
import { SELECT_TRIGGER_CLASS } from '#/components/SelectField'
import { TextField } from '#/components/TextField'
import { cn } from '#/utils/cn'

export type FactionEntry = {
  id: number
  label: string
}

/** Common FactionTemplate.dbc entries (creature_template.faction, gameobject_template.faction). */
export const FACTION_TEMPLATE_ENTRIES: ReadonlyArray<FactionEntry> = [
  { id: 0, label: 'None' },
  { id: 7, label: 'Elemental' },
  { id: 14, label: 'Monster (Hostile)' },
  { id: 16, label: 'Monster' },
  { id: 35, label: 'Friendly (All)' },
  { id: 48, label: 'Non-Combat' },
  { id: 54, label: 'Aggressive' },
  { id: 110, label: 'Hardcore' },
  { id: 114, label: 'Treasure' },
  { id: 168, label: 'Human' },
  { id: 1375, label: 'Neutral' },
  { id: 1625, label: 'Alliance' },
  { id: 1629, label: 'Horde' },
  { id: 1731, label: 'Scarlet Crusade' },
  { id: 1993, label: 'Dark Iron Dwarf' },
  { id: 2506, label: 'Orgrimmar' },
  { id: 2613, label: 'Stormwind' },
  { id: 2692, label: 'Ironforge' },
  { id: 2765, label: 'Alterac Horde' },
  { id: 2886, label: 'Dark Iron' },
  { id: 3695, label: 'Gadgetzan' },
  { id: 3804, label: 'Gurubashi' },
  { id: 3948, label: 'Southsea Pirates' },
  { id: 4094, label: 'Blackstone Hive' },
  { id: 4133, label: 'Onyxia Brood' },
  { id: 4800, label: 'Bloodsail Corsairs' }
]

/** Common Faction.dbc entries (quests, item reputation requirements, on-kill reputation). */
export const REPUTATION_FACTION_ENTRIES: ReadonlyArray<FactionEntry> = [
  { id: 0, label: 'None' },
  { id: 21, label: 'Booty Bay' },
  { id: 47, label: 'Ironforge' },
  { id: 54, label: 'Gnomeregan Exiles' },
  { id: 67, label: 'Horde' },
  { id: 68, label: 'Undercity' },
  { id: 69, label: 'Darnassus' },
  { id: 72, label: 'Stormwind' },
  { id: 76, label: 'Orgrimmar' },
  { id: 81, label: 'Thunder Bluff' },
  { id: 87, label: 'Bloodsail Buccaneers' },
  { id: 369, label: 'Gadgetzan' },
  { id: 469, label: 'Alliance' },
  { id: 470, label: 'Ratchet' },
  { id: 509, label: 'The League of Arathor' },
  { id: 510, label: 'The Defilers' },
  { id: 529, label: 'Argent Dawn' },
  { id: 530, label: 'Darkspear Trolls' },
  { id: 576, label: 'Timbermaw Hold' },
  { id: 577, label: 'Everlook' },
  { id: 609, label: 'Cenarion Circle' },
  { id: 729, label: 'Frostwolf Clan' },
  { id: 730, label: 'Stormpike Guard' },
  { id: 749, label: 'Hydraxian Waterlords' },
  { id: 809, label: 'Shen\'dralar' },
  { id: 889, label: 'Warsong Outriders' },
  { id: 890, label: 'Silverwing Sentinels' },
  { id: 909, label: 'Darkmoon Faire' },
  { id: 910, label: 'Brood of Nozdormu' },
  { id: 911, label: 'Silvermoon City' },
  { id: 930, label: 'Exodar' },
  { id: 932, label: 'The Aldor' },
  { id: 934, label: 'The Scryers' },
  { id: 935, label: 'The Sha\'tar' },
  { id: 941, label: 'The Mag\'har' },
  { id: 942, label: 'Cenarion Expedition' },
  { id: 946, label: 'Honor Hold' },
  { id: 947, label: 'Thrallmar' },
  { id: 970, label: 'Sporeggar' },
  { id: 978, label: 'Kurenai' },
  { id: 1011, label: 'Lower City' },
  { id: 1012, label: 'Ashtongue Deathsworn' },
  { id: 1015, label: 'Netherwing' },
  { id: 1031, label: 'Sha\'tari Skyguard' },
  { id: 1037, label: 'Alliance Vanguard' },
  { id: 1038, label: 'Ogri\'la' },
  { id: 1050, label: 'Valiance Expedition' },
  { id: 1052, label: 'Horde Expedition' },
  { id: 1067, label: 'The Hand of Vengeance' },
  { id: 1068, label: 'Explorers\' League' },
  { id: 1073, label: 'The Kalu\'ak' },
  { id: 1077, label: 'Shattered Sun Offensive' },
  { id: 1085, label: 'Warsong Offensive' },
  { id: 1090, label: 'Kirin Tor' },
  { id: 1091, label: 'The Wyrmrest Accord' },
  { id: 1098, label: 'Knights of the Ebon Blade' },
  { id: 1104, label: 'Frenzyheart Tribe' },
  { id: 1105, label: 'The Oracles' },
  { id: 1106, label: 'Argent Crusade' },
  { id: 1119, label: 'The Sons of Hodir' },
  { id: 1156, label: 'The Ashen Verdict' }
]

export interface FactionFieldProps {
  value: string
  onChange: (value: string) => void
  mode?: 'template' | 'reputation'
  ariaLabel?: string
  disabled?: boolean
  className?: string
}

export function FactionField({
  value,
  onChange,
  mode = 'reputation',
  ariaLabel,
  disabled = false,
  className
}: FactionFieldProps) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const [search, setSearch] = useState('')

  const entries = mode === 'template' ? FACTION_TEMPLATE_ENTRIES : REPUTATION_FACTION_ENTRIES
  const trimmed = value.trim()
  const parsedId = trimmed === '' ? 0 : Number(trimmed)
  const selectedEntry = useMemo(
    () => entries.find((item) => String(item.id) === trimmed),
    [entries, trimmed]
  )

  const filtered = useMemo(() => {
    const needle = search.trim().toLowerCase()
    if (!needle) return entries
    return entries.filter(
      (item) => String(item.id).includes(needle) || item.label.toLowerCase().includes(needle)
    )
  }, [entries, search])

  const customNumericSearch = useMemo(() => {
    const s = search.trim()
    if (!/^\d+$/.test(s)) return null
    const id = Number.parseInt(s, 10)
    if (!Number.isFinite(id)) return null
    if (entries.some((item) => item.id === id)) return null
    return id
  }, [entries, search])

  const displayLabel = selectedEntry
    ? selectedEntry.label
    : trimmed !== '' && trimmed !== '0'
      ? `#${trimmed}`
      : t('factionField.none')

  const selectId = (id: number) => {
    onChange(String(id))
    setOpen(false)
    setSearch('')
  }

  return (
    <Popover.Root
      open={open}
      onOpenChange={(next) => {
        setOpen(next)
        if (!next) setSearch('')
      }}
      className="relative inline-block w-full"
    >
      <Popover.Trigger asChild>
        <button
          type="button"
          disabled={disabled}
          aria-label={ariaLabel ?? t('factionField.selectLabel')}
          className={cn(SELECT_TRIGGER_CLASS, 'h-8 px-2.5 text-body', className)}
        >
          <span className="flex min-w-0 flex-1 items-center gap-1.5 truncate">
            <span className={cn('truncate', (!trimmed || trimmed === '0') && 'text-text-muted')}>
              {displayLabel}
            </span>
            {trimmed !== '' && trimmed !== '0' && selectedEntry && (
              <span className="shrink-0 font-mono text-caption text-text-muted tabular-nums">
                {`#${trimmed}`}
              </span>
            )}
          </span>
          <ChevronDownIcon className="ml-1.5 size-3.5 shrink-0 text-text-muted" aria-hidden="true" />
        </button>
      </Popover.Trigger>

      <Popover.Content align="start" sideOffset={4} className="w-76 p-2">
        <div className="flex flex-col gap-2">
          <div className="relative">
            <MagnifyingGlassIcon
              className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-text-muted"
              aria-hidden="true"
            />
            <TextField
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t('factionField.searchPlaceholder')}
              className="h-8 pl-8 text-body"
              autoFocus
            />
          </div>

          <Scrollable orientation="vertical" className="max-h-60" contentClassName="flex flex-col gap-0.5 pr-1">
            {customNumericSearch !== null && (
              <button
                type="button"
                onClick={() => selectId(customNumericSearch)}
                className="flex w-full cursor-pointer items-center justify-between rounded-md px-2 py-1.5 text-left text-body text-accent transition-colors hover:bg-surface-elevated"
              >
                <span>{t('factionField.useCustomId', { id: customNumericSearch })}</span>
                <span className="font-mono text-caption tabular-nums">{`#${customNumericSearch}`}</span>
              </button>
            )}

            {filtered.map((item) => {
              const isSelected = parsedId === item.id && (trimmed !== '' || item.id === 0)
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => selectId(item.id)}
                  className={cn(
                    'flex w-full cursor-pointer items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left text-body transition-colors hover:bg-surface-elevated',
                    isSelected && 'bg-accent/12 text-accent'
                  )}
                >
                  <span className="flex min-w-0 items-center gap-1.5 truncate">
                    <span className="truncate">{item.id === 0 ? t('factionField.none') : item.label}</span>
                  </span>
                  <span className="flex shrink-0 items-center gap-1.5">
                    <span className="font-mono text-caption text-text-muted tabular-nums">{item.id}</span>
                    {isSelected && <CheckIcon className="size-3.5 text-accent" aria-hidden="true" />}
                  </span>
                </button>
              )
            })}

            {filtered.length === 0 && customNumericSearch === null && (
              <p className="py-4 text-center text-caption text-text-muted">
                {t('factionField.noResults')}
              </p>
            )}
          </Scrollable>
        </div>
      </Popover.Content>
    </Popover.Root>
  )
}
