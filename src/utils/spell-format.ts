import type { LocalizedTextFields } from '#/bridge/resources'

export type SpellRefMeta = {
  description?: string | null
  effect1?: number
  effectDieSides1?: number
  effect2?: number
  effectDieSides2?: number
  effect3?: number
  effectDieSides3?: number
  durationMs?: number
  radius?: number
  charges?: number
}

export type SpellInterpolationCtx = SpellRefMeta & {
  tickMs?: number
  procChance?: number
  chainTargets?: number
  referencedSpells?: Record<number, SpellRefMeta>
}

type LangBucket = 'en' | 'pt' | 'es' | 'ru'

function langBucket(lang?: string): LangBucket {
  const eff = (lang ?? 'en-US').toLowerCase()
  if (eff.startsWith('pt')) return 'pt'
  if (eff.startsWith('es')) return 'es'
  if (eff.startsWith('ru')) return 'ru'
  return 'en'
}

function durationUnits(lang?: string): { sec: string, min: string, hr: string } {
  switch (langBucket(lang)) {
    case 'pt':
    case 'es':
      return { sec: 's', min: 'min', hr: 'h' }
    case 'ru':
      return { sec: 'сек.', min: 'мин.', hr: 'ч.' }
    default:
      return { sec: 'sec', min: 'min', hr: 'hr' }
  }
}

export function formatSpellDuration(ms?: number | null, lang?: string): string {
  const units = durationUnits(lang)
  if (ms === null || ms === undefined || ms <= 0) return `0 ${units.sec}`
  const sec = Math.round(ms / 1000)
  if (sec >= 3600) return `${Math.round(sec / 3600)} ${units.hr}`
  if (sec >= 60) return `${Math.round(sec / 60)} ${units.min}`
  return `${sec} ${units.sec}`
}

function formatNumber(value: number): string {
  if (Number.isInteger(value)) return String(Math.trunc(value))
  return value.toFixed(2).replace(/0+$/, '').replace(/\.$/, '')
}

function formatRange(base?: number, dieSides?: number, rangeJoin = 'to'): string {
  if (base === undefined) return '0'
  const min = Math.abs(base + 1)
  const max = dieSides !== undefined && dieSides > 1 ? Math.abs(base + dieSides) : min
  const lo = Math.min(min, max)
  const hi = Math.max(min, max)
  return lo === hi ? `${lo}` : `${lo} ${rangeJoin} ${hi}`
}

const CROSS_REF_RE = /\$(\d+)([sdahtuxm])(\d*)/gi
const SPELL_DESC_REF_RE = /\$@spelldesc(\d+)/gi

/** Extracts referenced spell IDs from cross-spell tokens like `$71905s1`, `$73422d`, `$@spelldesc146646`. */
export function extractCrossSpellRefIds(...texts: Array<string | null | undefined>): number[] {
  const seen = new Set<number>()
  const ids: number[] = []
  for (const text of texts) {
    if (!text) continue
    for (const match of text.matchAll(CROSS_REF_RE)) {
      const refId = Number(match[1])
      if (Number.isInteger(refId) && refId > 0 && !seen.has(refId)) {
        seen.add(refId)
        ids.push(refId)
      }
    }
    for (const match of text.matchAll(SPELL_DESC_REF_RE)) {
      const refId = Number(match[1])
      if (Number.isInteger(refId) && refId > 0 && !seen.has(refId)) {
        seen.add(refId)
        ids.push(refId)
      }
    }
  }
  return ids
}

/** Pick the closest localized string, mirroring the Rust `pick_lang` order. */
export function pickLocalizedText(
  fields: LocalizedTextFields | null | undefined,
  lang?: string
): string | null {
  if (!fields) return null
  const bucket = langBucket(lang)
  const eff = (lang ?? 'en-US').toLowerCase()
  const candidates: Array<string | undefined> = eff.startsWith('pt')
    ? [fields.ptBr, fields.enUs, fields.fallback, fields.esEs, fields.esMx, fields.ruRu]
    : (eff.startsWith('es-mx') || eff.startsWith('es-ar'))
        ? [fields.esMx, fields.esEs, fields.enUs, fields.fallback, fields.ptBr, fields.ruRu]
        : bucket === 'es'
          ? [fields.esEs, fields.esMx, fields.enUs, fields.fallback, fields.ptBr, fields.ruRu]
          : bucket === 'ru'
            ? [fields.ruRu, fields.enUs, fields.fallback, fields.esEs, fields.esMx, fields.ptBr]
            : [fields.enUs, fields.fallback, fields.ptBr, fields.esEs, fields.esMx, fields.ruRu]
  for (const candidate of candidates) {
    if (candidate !== undefined && candidate.trim() !== '') return candidate
  }
  return null
}

/** Interpolates WoW spell description tokens (`$s1`, `$d`, `$71905s1`, `$l...`, `|c...|r`, etc.). */
export function interpolateSpellDescription(
  raw: string,
  ctx: SpellInterpolationCtx,
  lang?: string
): string {
  if (!raw) return ''
  const bucket = langBucket(lang)
  const rangeJoin = bucket === 'pt' || bucket === 'es' ? 'a' : bucket === 'ru' ? '–' : 'to'
  let text = raw

  // 0. MoP/Cata inline spell description redirects ($@spelldesc<spellId>)
  text = text.replace(SPELL_DESC_REF_RE, (_full, idRaw: string) => {
    const refId = Number(idRaw)
    const ref = ctx.referencedSpells?.[refId]
    if (!ref?.description) return ''
    return interpolateSpellDescription(ref.description, ref, lang)
  })

  // 1. Cross-spell references ($<spellId><code[index]>)
  text = text.replace(/\$(\d+)([sdahtuxm])(\d*)/gi, (_full, idRaw: string, codeRaw: string, effIdx: string) => {
    const refId = Number(idRaw)
    const ref = ctx.referencedSpells?.[refId]
    if (!ref) return ''
    const code = codeRaw.toLowerCase()
    if (code === 's' || code === 'm') {
      if (effIdx === '2') return formatRange(ref.effect2, ref.effectDieSides2, rangeJoin)
      if (effIdx === '3') return formatRange(ref.effect3, ref.effectDieSides3, rangeJoin)
      return formatRange(ref.effect1, ref.effectDieSides1, rangeJoin)
    }
    if (code === 'd') return formatSpellDuration(ref.durationMs, lang)
    if (code === 'a') return ref.radius !== undefined ? formatNumber(ref.radius) : '0'
    if (code === 'u') return String(ref.charges ?? 0)
    return ''
  })

  // 2. Strip WoW color codes and resolve plural/gender grammar tokens
  text = text
    .replace(/\|c[0-9a-fA-F]{8}/g, '')
    .replace(/\|r/g, '')
    .replace(/\$l([^:;]+):([^;]+);/gi, '$2')
    .replace(/\$g([^:;]+):([^;]+);/gi, '$1')

  // 3. Local spell tokens ($s1..3, $m1..3, $d, $t*, $h, $u, $a*, $x*) and strip unknown $tokens
  text = text.replace(/\$([0-9a-z_]+)/gi, (_full, tokRaw: string) => {
    const tok = tokRaw.toLowerCase()
    switch (tok) {
      case 's1':
        return formatRange(ctx.effect1, ctx.effectDieSides1, rangeJoin)
      case 's2':
        return formatRange(ctx.effect2, ctx.effectDieSides2, rangeJoin)
      case 's3':
        return formatRange(ctx.effect3, ctx.effectDieSides3, rangeJoin)
      case 'm1':
        return String(Math.abs((ctx.effect1 ?? 0) + 1))
      case 'm2':
        return String(Math.abs((ctx.effect2 ?? 0) + 1))
      case 'm3':
        return String(Math.abs((ctx.effect3 ?? 0) + 1))
      case 'd':
        return formatSpellDuration(ctx.durationMs, lang)
      case 'h':
        return `${ctx.procChance ?? 0}%`
      case 'u':
        return String(ctx.charges ?? 0)
      default:
        if (/^t\d*$/.test(tok)) return formatSpellDuration(ctx.tickMs ?? 1000, lang)
        if (/^a\d*$/.test(tok)) return ctx.radius !== undefined ? formatNumber(ctx.radius) : '0'
        if (/^x\d*$/.test(tok)) return String(ctx.chainTargets ?? 0)
        return ''
    }
  })

  // 4. Collapse whitespace and trim
  return text.replace(/\s{2,}/g, ' ').trim()
}
