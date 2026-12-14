import type { TFunction } from 'i18next'
import { useTranslation } from 'react-i18next'

import type { FoundSpellPreview } from '#/utils/spell-preview'

const POWER_NAMES: Record<number, readonly [string, string]> = {
  0: ['spellTooltip.power.mana', 'Mana'],
  1: ['spellTooltip.power.rage', 'Rage'],
  2: ['spellTooltip.power.focus', 'Focus'],
  3: ['spellTooltip.power.energy', 'Energy'],
  6: ['spellTooltip.power.runicPower', 'Runic Power']
}

const SCHOOL_FLAGS: ReadonlyArray<readonly [number, string, string]> = [
  [1, 'itemTooltip.schools.0', 'Physical'],
  [2, 'itemTooltip.schools.1', 'Holy'],
  [4, 'itemTooltip.schools.2', 'Fire'],
  [8, 'itemTooltip.schools.3', 'Nature'],
  [16, 'itemTooltip.schools.4', 'Frost'],
  [32, 'itemTooltip.schools.5', 'Shadow'],
  [64, 'itemTooltip.schools.6', 'Arcane']
]

function formatSeconds(ms: number): string {
  const sec = ms / 1000
  return Number.isInteger(sec) ? String(sec) : sec.toFixed(1).replace(/\.0$/, '')
}

function formatDuration(ms: number, t: TFunction): string {
  if (ms < 0) return '∞'
  const sec = Math.round(ms / 1000)
  if (sec < 60) {
    return t('spellTooltip.units.sec', { value: sec, defaultValue: `${sec} sec` })
  }
  const min = Math.round(sec / 60)
  if (min < 60) {
    return t('spellTooltip.units.min', { value: min, defaultValue: `${min} min` })
  }
  const hr = Math.round(min / 60)
  return t('spellTooltip.units.hr', { value: hr, defaultValue: `${hr} hr` })
}

export function SpellTooltipContent({
  spell,
  loading = false
}: {
  spell?: FoundSpellPreview | null
  loading?: boolean
}) {
  const { t } = useTranslation()

  if (loading && !spell) {
    return (
      <div className="min-w-50 rounded-[5px] border border-[#2f3b52] bg-[linear-gradient(180deg,rgba(16,20,31,0.96)_0%,rgba(7,9,15,0.98)_100%)] p-3 text-body text-[#9D9D9D] shadow-[0_8px_24px_rgba(0,0,0,0.85),inset_0_0_1px_1px_rgba(255,255,255,0.08)]">
        {t('spellTooltip.loading', { defaultValue: 'Loading spell...' })}
      </div>
    )
  }

  if (!spell) return null

  const powerInfo = spell.powerType !== null ? POWER_NAMES[spell.powerType] : undefined
  const powerLabel = powerInfo
    ? t(powerInfo[0], { defaultValue: powerInfo[1] })
    : t('spellTooltip.power.mana', { defaultValue: 'Mana' })

  const costText = spell.manaCostPercentage && spell.manaCostPercentage > 0
    ? `${spell.manaCostPercentage}% ${powerLabel}`
    : spell.manaCost && spell.manaCost > 0
      ? `${spell.manaCost} ${powerLabel}`
      : null

  const rangeText = spell.rangeMax !== null && spell.rangeMax > 0
    ? spell.rangeMax <= 5
      ? t('spellTooltip.meleeRange', { defaultValue: 'Melee Range' })
      : spell.rangeMin && spell.rangeMin > 0
        ? t('spellTooltip.rangeMinMax', {
            min: Math.round(spell.rangeMin),
            max: Math.round(spell.rangeMax),
            defaultValue: `${Math.round(spell.rangeMin)}–${Math.round(spell.rangeMax)} yd range`
          })
        : t('spellTooltip.rangeMax', {
            max: Math.round(spell.rangeMax),
            defaultValue: `${Math.round(spell.rangeMax)} yd range`
          })
    : null

  const castText = spell.castTimeMs !== null
    ? spell.castTimeMs <= 0
      ? t('spellTooltip.instant', { defaultValue: 'Instant' })
      : t('spellTooltip.castTime', {
          seconds: formatSeconds(spell.castTimeMs),
          defaultValue: `${formatSeconds(spell.castTimeMs)} sec cast`
        })
    : null

  const cooldownText = spell.cooldownMs && spell.cooldownMs > 0
    ? t('spellTooltip.cooldown', {
        duration: formatDuration(spell.cooldownMs, t),
        defaultValue: `${formatDuration(spell.cooldownMs, t)} cooldown`
      })
    : null

  const schools = spell.schoolMask
    ? SCHOOL_FLAGS
        .filter(([bit]) => (spell.schoolMask! & bit) !== 0)
        .map(([, key, fallback]) => t(key, { defaultValue: fallback }))
    : []

  const radiusFormatted = spell.radius !== null && spell.radius > 0
    ? (Number.isInteger(spell.radius) ? String(spell.radius) : spell.radius.toFixed(1))
    : null

  return (
    <div
      className="pointer-events-none flex max-w-85 min-w-65 flex-col gap-1 rounded-[5px] border border-[#2f3b52] bg-[linear-gradient(180deg,rgba(16,20,31,0.97)_0%,rgba(7,9,15,0.98)_100%)] p-3 font-sans text-body leading-snug text-white shadow-[0_8px_24px_rgba(0,0,0,0.85),inset_0_0_1px_1px_rgba(255,255,255,0.08)] select-none"
      data-testid="wow-spell-tooltip"
    >
      <div className="flex items-start justify-between gap-2">
        <h4 className="text-[15px] leading-tight font-bold wrap-break-word text-white">
          {spell.name}
        </h4>
        <span className="shrink-0 font-mono text-caption text-[#9D9D9D] tabular-nums">
          {spell.rank ? `${spell.rank} · #${spell.spellId}` : `#${spell.spellId}`}
        </span>
      </div>

      {(costText || rangeText) && (
        <div className="flex items-center justify-between gap-4 text-[12.5px]">
          <span>{costText ?? ''}</span>
          <span>{rangeText ?? ''}</span>
        </div>
      )}

      {(castText || cooldownText) && (
        <div className="flex items-center justify-between gap-4 text-[12.5px]">
          <span>{castText ?? ''}</span>
          <span>{cooldownText ?? ''}</span>
        </div>
      )}

      {(spell.durationMs !== null || radiusFormatted !== null || schools.length > 0) && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-label text-[#B8C4D8]">
          {schools.length > 0 && <span>{schools.join(' / ')}</span>}
          {spell.durationMs !== null && spell.durationMs !== 0 && (
            <span>
              {t('spellTooltip.duration', { defaultValue: 'Duration' })}
              :
              {' '}
              {formatDuration(spell.durationMs, t)}
            </span>
          )}
          {radiusFormatted !== null && (
            <span>
              {t('spellTooltip.radius', { defaultValue: 'Radius' })}
              :
              {' '}
              {t('spellTooltip.radiusValue', {
                value: radiusFormatted,
                defaultValue: `${radiusFormatted} yd`
              })}
            </span>
          )}
        </div>
      )}

      {spell.description && (
        <p className="mt-0.5 text-[12.5px] leading-relaxed text-[#FFD100]">
          {spell.description}
        </p>
      )}

      {spell.auraDescription && (
        <p className="text-label leading-relaxed text-[#00FF00]">
          {spell.auraDescription}
        </p>
      )}
    </div>
  )
}
