import type { TFunction } from 'i18next'
import { useTranslation } from 'react-i18next'

import copperCoinIcon from '#/assets/money/copper.gif'
import goldCoinIcon from '#/assets/money/gold.gif'
import silverCoinIcon from '#/assets/money/silver.gif'
import blueSocketIcon from '#/assets/sockets/blue.gif'
import metaSocketIcon from '#/assets/sockets/meta.gif'
import prismaticSocketIcon from '#/assets/sockets/prismatic.gif'
import redSocketIcon from '#/assets/sockets/red.gif'
import yellowSocketIcon from '#/assets/sockets/yellow.gif'
import type { ItemTooltipData, ItemTooltipSocket } from '#/utils/item-tooltip-data'

const SOCKET_ICONS: Record<ItemTooltipSocket['type'], string> = {
  meta: metaSocketIcon,
  red: redSocketIcon,
  yellow: yellowSocketIcon,
  blue: blueSocketIcon,
  prismatic: prismaticSocketIcon
}

const SPELL_TRIGGER_I18N: Record<number, readonly [string, string]> = {
  0: ['itemTooltip.triggers.use', 'Use: '],
  1: ['itemTooltip.triggers.equip', 'Equip: '],
  2: ['itemTooltip.triggers.chanceOnHit', 'Chance on hit: '],
  4: ['itemTooltip.triggers.soulstone', 'Soulstone: '],
  5: ['itemTooltip.triggers.cast', 'Cast: '],
  6: ['itemTooltip.triggers.learn', 'Learn: ']
}

const KNOWN_TRIGGER_PREFIX_RE = /^(?:use|equip|chance on hit|soulstone|cast|learn|usar|equipar|chance ao acertar|pedra da alma|lan[çc]ar|aprender|uso|probabilidad al golpear|piedra de alma|lanzar|utiliser|[ée]quip[ée]|chances quand vous touchez|pierre d'[âa]me|apprend|при использовании|если на персонаже|при ударе|камень души|применение|обучение)\s*:\s*/i

function formatTooltipSpellLine(
  spell: ItemTooltipData['spells'][number],
  t: TFunction
): string {
  if (spell.spellId === undefined || spell.triggerType === undefined) {
    return spell.resolvedDescription?.trim() || spell.text
  }

  const [triggerKey, triggerDefault] = SPELL_TRIGGER_I18N[spell.triggerType] ?? SPELL_TRIGGER_I18N[0]
  const triggerPrefix = t(triggerKey, { defaultValue: triggerDefault })

  const chargeText = (spell.charges ?? 0) > 0
    ? t('itemTooltip.spellCharges', { count: spell.charges, defaultValue: ` (${spell.charges} Charges)` })
    : ''
  const cooldownText = (spell.cooldown ?? 0) > 0
    ? t('itemTooltip.spellCooldown', {
        seconds: Math.round((spell.cooldown ?? 0) / 1000),
        defaultValue: ` (${Math.round((spell.cooldown ?? 0) / 1000)} sec cooldown)`
      })
    : ''

  const resolvedDesc = spell.resolvedDescription?.trim()
  const resolvedName = spell.spellName?.trim()
  const isSyntheticSpellName = resolvedName !== undefined && new RegExp(`^Spell #${spell.spellId}$`, 'i').test(resolvedName)
  const rawBody = resolvedDesc || (!isSyntheticSpellName ? resolvedName : '')
  const spellBody = rawBody
    ? rawBody.replace(KNOWN_TRIGGER_PREFIX_RE, '')
    : t('itemTooltip.spell', { id: spell.spellId, defaultValue: `Spell #${spell.spellId}` })

  return `${triggerPrefix}${spellBody}${chargeText}${cooldownText}`
}

const RATING_KEY_ALIAS: Record<number, number> = {
  16: 31,
  17: 31,
  18: 31,
  19: 32,
  20: 32,
  21: 32,
  28: 36,
  29: 36,
  30: 36,
  33: 31,
  34: 32,
  39: 38,
  41: 45,
  42: 45
}

function getRatingTranslationKey(statType: number): number {
  return RATING_KEY_ALIAS[statType] ?? statType
}

const MONEY_COINS = [
  { key: 'gold', icon: goldCoinIcon, label: 'Gold' },
  { key: 'silver', icon: silverCoinIcon, label: 'Silver' },
  { key: 'copper', icon: copperCoinIcon, label: 'Copper' }
] as const

export function ItemTooltipContent({
  data,
  loading = false
}: {
  data?: ItemTooltipData | null
  loading?: boolean
}) {
  const { t } = useTranslation()

  if (loading && !data) {
    return (
      <div className="min-w-50 rounded-[5px] border border-[#2f3b52] bg-[linear-gradient(180deg,rgba(16,20,31,0.96)_0%,rgba(7,9,15,0.98)_100%)] p-3 text-body text-[#9D9D9D] shadow-[0_8px_24px_rgba(0,0,0,0.85),inset_0_0_1px_1px_rgba(255,255,255,0.08)]">
        {t('itemTooltip.loading', { defaultValue: 'Loading item...' })}
      </div>
    )
  }

  if (!data) return null

  return (
    <div
      className="pointer-events-none flex w-fit max-w-120 min-w-65 flex-col gap-1 rounded-[5px] border border-[#2f3b52] bg-[linear-gradient(180deg,rgba(16,20,31,0.97)_0%,rgba(7,9,15,0.98)_100%)] p-3 font-sans text-body leading-snug text-white shadow-[0_8px_24px_rgba(0,0,0,0.85),inset_0_0_1px_1px_rgba(255,255,255,0.08)] select-none"
      data-testid="wow-item-tooltip"
    >
      <h4
        className="text-[15px] leading-tight font-bold wrap-break-word"
        style={{ color: data.qualityColor }}
      >
        {data.name}
      </h4>

      {(data.nameDescription || data.isHeroicWarforged || data.isHeroic) && (
        <div
          className="text-label font-semibold"
          style={{ color: data.nameDescription ? (data.nameDescriptionColor || '#00FF00') : '#00FF00' }}
        >
          {data.nameDescription
            ?? (data.isHeroicWarforged
              ? t('itemTooltip.heroicWarforged', 'Heroic Warforged')
              : t('itemTooltip.heroic', 'Heroic'))}
        </div>
      )}

      {data.itemLevel > 0 && (
        <div className="font-medium text-[#FFD100]">
          {t('itemTooltip.itemLevel', { level: data.itemLevel, defaultValue: `Item Level ${data.itemLevel}` })}
        </div>
      )}

      {(data.i18n?.bondingKey || data.bondingText) && (
        <div>
          {data.i18n?.bondingKey
            ? t(`itemTooltip.bonding.${data.i18n.bondingKey}`, { defaultValue: data.bondingText ?? '' })
            : data.bondingText}
        </div>
      )}
      {(data.i18n?.uniqueKey || data.uniqueText) && (
        <div>
          {data.i18n?.uniqueKey
            ? t(`itemTooltip.unique.${data.i18n.uniqueKey}`, { defaultValue: data.uniqueText ?? '' })
            : data.uniqueText}
        </div>
      )}

      {(data.i18n?.containerSlots || data.containerSlotsText) && (
        <div>
          {data.i18n?.containerSlots
            ? t('itemTooltip.containerSlots', { count: data.i18n.containerSlots, defaultValue: data.containerSlotsText ?? '' })
            : data.containerSlotsText}
        </div>
      )}

      {(data.slotText || data.subtypeText) && (
        <div className="flex items-center justify-between gap-4">
          <span>
            {data.i18n?.slotId && data.slotText
              ? t(`itemTooltip.slots.${data.i18n.slotId}`, { defaultValue: data.slotText })
              : data.slotText}
          </span>
          {data.subtypeText && (
            <span>
              {data.i18n?.classId !== undefined && data.i18n?.subclassId !== undefined
                ? t(`itemTooltip.subclasses.${data.i18n.classId}.${data.i18n.subclassId}`, { defaultValue: data.subtypeText })
                : data.subtypeText}
            </span>
          )}
        </div>
      )}

      {data.weapon && (
        <div className="flex flex-col gap-0.5">
          <div className="flex items-center justify-between gap-4">
            <span>
              {data.weapon.damageType === 'Physical'
                ? t('itemTooltip.weapon.damage', {
                    min: data.weapon.minDamage,
                    max: data.weapon.maxDamage,
                    defaultValue: `${data.weapon.minDamage} - ${data.weapon.maxDamage} Damage`
                  })
                : t('itemTooltip.weapon.damageSchool', {
                    min: data.weapon.minDamage,
                    max: data.weapon.maxDamage,
                    school: data.i18n?.weaponDamageTypeId !== undefined
                      ? t(`itemTooltip.schools.${data.i18n.weaponDamageTypeId}`, { defaultValue: data.weapon.damageType })
                      : data.weapon.damageType,
                    defaultValue: `${data.weapon.minDamage} - ${data.weapon.maxDamage} ${data.weapon.damageType} Damage`
                  })}
            </span>
            <span>
              {t('itemTooltip.weapon.speed', {
                speed: data.weapon.speed,
                defaultValue: `Speed ${data.weapon.speed}`
              })}
            </span>
          </div>
          {data.weapon.secondaryDamage && (
            <div>
              {t('itemTooltip.weapon.secondaryDamage', {
                min: data.weapon.secondaryDamage.min,
                max: data.weapon.secondaryDamage.max,
                school: data.i18n?.secondaryDamageTypeId !== undefined
                  ? t(`itemTooltip.schools.${data.i18n.secondaryDamageTypeId}`, { defaultValue: data.weapon.secondaryDamage.type })
                  : data.weapon.secondaryDamage.type,
                defaultValue: `+${data.weapon.secondaryDamage.min} - ${data.weapon.secondaryDamage.max} ${data.weapon.secondaryDamage.type} Damage`
              })}
            </div>
          )}
          <div>
            {t('itemTooltip.weapon.dps', {
              dps: data.weapon.dps,
              defaultValue: `(${data.weapon.dps} damage per second)`
            })}
          </div>
        </div>
      )}

      {(data.i18n?.armor || data.armorText) && (
        <div>
          {data.i18n?.armor
            ? t('itemTooltip.armor', { value: data.i18n.armor, defaultValue: data.armorText ?? '' })
            : data.armorText}
        </div>
      )}
      {(data.i18n?.block || data.blockText) && (
        <div>
          {data.i18n?.block
            ? t('itemTooltip.block', { value: data.i18n.block, defaultValue: data.blockText ?? '' })
            : data.blockText}
        </div>
      )}

      {data.primaryStats.map((stat, i) => {
        const meta = data.i18n?.primaryStats?.[i]
        const text = meta
          ? t('itemTooltip.primaryStatFormat', {
              signed: meta.value > 0 ? `+${meta.value}` : `${meta.value}`,
              stat: t(`itemTooltip.primaryStats.${meta.statType}`, { defaultValue: stat.text.replace(/^[+-]?\d+\s+/, '') }),
              defaultValue: stat.text
            })
          : stat.text
        return <div key={text} className="whitespace-nowrap">{text}</div>
      })}

      {data.resistances.map((res, i) => {
        const meta = data.i18n?.resistances?.[i]
        const text = meta
          ? t('itemTooltip.resistanceFormat', {
              value: meta.value,
              school: t(`itemTooltip.resistanceSchools.${meta.key}`, { defaultValue: meta.key }),
              defaultValue: res
            })
          : res
        return <div key={text} className="whitespace-nowrap">{text}</div>
      })}

      {data.sockets.length > 0 && (
        <div className="flex flex-col gap-0.5 py-0.5">
          {data.sockets.map((socket, i) => (
            // eslint-disable-next-line @eslint-react/no-array-index-key -- sockets repeat by type (max 3); position is identity
            <div key={i} className="flex items-center gap-1.5 text-[#9D9D9D]">
              <img
                src={SOCKET_ICONS[socket.type]}
                alt=""
                aria-hidden="true"
                width={14}
                height={14}
                draggable={false}
                className="size-3.5 shrink-0 object-contain"
              />
              <span>{t(`itemTooltip.sockets.${socket.type}`, { defaultValue: socket.label })}</span>
            </div>
          ))}
        </div>
      )}

      {(data.socketBonusText || data.socketBonusId || data.socketBonus) && (
        <div className="text-[#00FF00]">
          {data.socketBonusText
            ? t('itemTooltip.socketBonus', {
                bonus: data.socketBonusText.replace(/^Socket Bonus:\s*/i, '').trim(),
                defaultValue: `Socket Bonus: ${data.socketBonusText.replace(/^Socket Bonus:\s*/i, '').trim()}`
              })
            : data.socketBonusId
              ? t('itemTooltip.socketBonus', {
                  bonus: t('itemTooltip.socketBonusId', { id: data.socketBonusId, defaultValue: `(bonus #${data.socketBonusId})` }),
                  defaultValue: `Socket Bonus: (bonus #${data.socketBonusId})`
                })
              : data.socketBonus}
        </div>
      )}

      {(data.durability || data.durabilityText) && (
        <div>
          {data.durability
            ? t('itemTooltip.durability', { current: data.durability, max: data.durability, defaultValue: `Durability ${data.durability} / ${data.durability}` })
            : data.durabilityText}
        </div>
      )}

      {data.allowableClasses && (
        <div>
          {data.i18n?.allowableClassMasks
            ? t('itemTooltip.allowableClasses', {
                list: data.i18n.allowableClassMasks.map((mask) => t(`itemTooltip.classes.${mask}`, { defaultValue: String(mask) })).join(', '),
                defaultValue: data.allowableClasses
              })
            : data.allowableClasses}
        </div>
      )}
      {data.allowableRaces && (
        <div>
          {data.i18n?.allowableRaceMasks
            ? t('itemTooltip.allowableRaces', {
                list: data.i18n.allowableRaceMasks.map((mask) => t(`itemTooltip.races.${mask}`, { defaultValue: String(mask) })).join(', '),
                defaultValue: data.allowableRaces
              })
            : data.allowableRaces}
        </div>
      )}
      {data.requiredSkill && (
        <div>
          {data.i18n?.requiredSkillId
            ? t(data.i18n.requiredSkillRank ? 'itemTooltip.requiresSkillRank' : 'itemTooltip.requiresSkill', {
                skill: t(`itemTooltip.skills.${data.i18n.requiredSkillId}`, { defaultValue: `Skill #${data.i18n.requiredSkillId}` }),
                rank: data.i18n.requiredSkillRank,
                defaultValue: data.requiredSkill
              })
            : data.requiredSkill}
        </div>
      )}
      {data.requiredLevel && (
        <div>
          {t('itemTooltip.requiresLevel', { level: data.requiredLevel, defaultValue: `Requires Level ${data.requiredLevel}` })}
        </div>
      )}

      {data.secondaryStats.map((stat, i) => {
        const meta = data.i18n?.secondaryStats?.[i]
        const text = meta
          ? t(`itemTooltip.ratings.${getRatingTranslationKey(meta.statType)}`, {
              value: meta.value,
              defaultValue: stat.text
            })
          : stat.text
        return (
          <div key={text} className="whitespace-nowrap text-[#00FF00]">
            {text}
          </div>
        )
      })}

      {data.spells.map((spell) => {
        const line = formatTooltipSpellLine(spell, t)
        return (
          <div key={line} className="text-[#00FF00]">
            {line}
          </div>
        )
      })}

      {data.description && (
        <div className="text-[#FFD100] italic">{data.description}</div>
      )}

      {(data.itemSetName || data.itemSet) && (
        <div>
          <div className="text-[#FFD100]">
            {data.itemSetName
              ? t('itemTooltip.itemSetNamed', {
                  name: data.itemSetName,
                  defaultValue: `Set: ${data.itemSetName}`
                })
              : data.i18n?.itemSetId
                ? t('itemTooltip.itemSet', { id: data.i18n.itemSetId, defaultValue: data.itemSet ?? '' })
                : data.itemSet}
            {data.itemSetPieces && data.itemSetPieces.length > 0 && ` (0/${data.itemSetPieces.length})`}
          </div>
          {data.itemSetPieces?.map((piece) => (
            <div key={piece.entry} className="text-[#9D9D9D]">
              {piece.name}
            </div>
          ))}
        </div>
      )}

      {data.sellPrice && (
        <div className="mt-0.5 flex items-center gap-2 pt-0.5 text-[#CDD6F4]">
          <span className="text-[#9D9D9D]">{t('itemTooltip.sellPrice', 'Sell Price:')}</span>
          <div className="flex items-center gap-2 font-mono tabular-nums">
            {MONEY_COINS.map(({ key, icon, label }) => {
              const value = data.sellPrice![key]
              const visible
                = key === 'copper'
                  || value > 0
                  || (key === 'silver' && data.sellPrice!.gold > 0)
              if (!visible) return null
              const localizedLabel = t(`itemTooltip.money.${key}`, { defaultValue: label })
              return (
                <span key={key} className="flex items-center gap-1">
                  <span>{value}</span>
                  <img
                    src={icon}
                    alt={localizedLabel}
                    title={localizedLabel}
                    width={12}
                    height={12}
                    draggable={false}
                    className="size-3 shrink-0 object-contain"
                  />
                </span>
              )
            })}
          </div>
        </div>
      )}

      {data.noSellPrice && (
        <div className="text-[#9D9D9D]">{t('itemTooltip.noSellPrice', 'No sell price')}</div>
      )}
    </div>
  )
}
