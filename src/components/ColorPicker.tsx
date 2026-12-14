import {
  useEffect,
  useId,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent
} from 'react'
import { useTranslation } from 'react-i18next'

import { SelectField } from '#/components/SelectField'
import { cn } from '#/utils/cn'

export type ColorFormat =
  | 'hex'
  | 'hex8'
  | 'rgb'
  | 'rgba'
  | 'hsl'
  | 'hsla'
  | 'oklch'
  | 'display-p3'

export interface ParsedColor {
  h: number
  s: number
  v: number
  a: number
  format: ColorFormat
}

export function clamp(val: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, val))
}

export function hsvToRgb(h: number, s: number, v: number): { r: number, g: number, b: number } {
  const sn = s / 100
  const vn = v / 100
  const c = vn * sn
  const sector = h / 60
  const x = c * (1 - Math.abs((sector % 2) - 1))
  let r1 = 0
  let g1 = 0
  let b1 = 0
  if (sector >= 0 && sector < 1) {
    r1 = c
    g1 = x
  } else if (sector >= 1 && sector < 2) {
    r1 = x
    g1 = c
  } else if (sector >= 2 && sector < 3) {
    g1 = c
    b1 = x
  } else if (sector >= 3 && sector < 4) {
    g1 = x
    b1 = c
  } else if (sector >= 4 && sector < 5) {
    r1 = x
    b1 = c
  } else if (sector >= 5 && sector < 6) {
    r1 = c
    b1 = x
  }
  const m = vn - c
  return {
    r: Math.round((r1 + m) * 255),
    g: Math.round((g1 + m) * 255),
    b: Math.round((b1 + m) * 255)
  }
}

export function rgbToHsv(
  r: number,
  g: number,
  b: number,
  fallbackHue = 0
): { h: number, s: number, v: number } {
  const rn = r / 255
  const gn = g / 255
  const bn = b / 255
  const max = Math.max(rn, gn, bn)
  const diff = max - Math.min(rn, gn, bn)
  let h = fallbackHue
  if (diff !== 0) {
    h
      = max === rn
        ? 60 * (((gn - bn) / diff) % 6)
        : max === gn
          ? 60 * ((bn - rn) / diff + 2)
          : 60 * ((rn - gn) / diff + 4)
  }
  if (h < 0) h += 360
  const s = max === 0 ? 0 : (diff / max) * 100
  const v = max * 100
  return { h, s, v }
}

function rgbToHsl(r: number, g: number, b: number) {
  const rn = r / 255
  const gn = g / 255
  const bn = b / 255
  const max = Math.max(rn, gn, bn)
  const min = Math.min(rn, gn, bn)
  const l = (max + min) / 2
  let h = 0
  let s = 0
  if (max !== min) {
    const d = max - min
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
    h = max === rn
      ? (gn - bn) / d + (gn < bn ? 6 : 0)
      : max === gn
        ? (bn - rn) / d + 2
        : (rn - gn) / d + 4
    h *= 60
  }
  return { h, s: s * 100, l: l * 100, a: 1 }
}

function hslToRgb(h: number, s: number, l: number) {
  const sn = s / 100
  const ln = l / 100
  const c = (1 - Math.abs(2 * ln - 1)) * sn
  const sector = h / 60
  const x = c * (1 - Math.abs((sector % 2) - 1))
  let r1 = 0
  let g1 = 0
  let b1 = 0
  if (sector >= 0 && sector < 1) {
    r1 = c
    g1 = x
  } else if (sector >= 1 && sector < 2) {
    r1 = x
    g1 = c
  } else if (sector >= 2 && sector < 3) {
    g1 = c
    b1 = x
  } else if (sector >= 3 && sector < 4) {
    g1 = x
    b1 = c
  } else if (sector >= 4 && sector < 5) {
    r1 = x
    b1 = c
  } else if (sector >= 5 && sector < 6) {
    r1 = c
    b1 = x
  }
  const m = ln - c / 2
  return {
    r: Math.round((r1 + m) * 255),
    g: Math.round((g1 + m) * 255),
    b: Math.round((b1 + m) * 255)
  }
}

function parseHex(hex: string): { r: number, g: number, b: number, a: number } | null {
  let clean = hex.replace('#', '').trim()
  if (clean.length === 3 || clean.length === 4) {
    clean = clean
      .split('')
      .map((ch) => ch + ch)
      .join('')
  }
  if (clean.length === 6) {
    const r = Number.parseInt(clean.slice(0, 2), 16)
    const g = Number.parseInt(clean.slice(2, 4), 16)
    const b = Number.parseInt(clean.slice(4, 6), 16)
    return [r, g, b].some(Number.isNaN) ? null : { r, g, b, a: 1 }
  }
  if (clean.length === 8) {
    const r = Number.parseInt(clean.slice(0, 2), 16)
    const g = Number.parseInt(clean.slice(2, 4), 16)
    const b = Number.parseInt(clean.slice(4, 6), 16)
    const a = Number.parseInt(clean.slice(6, 8), 16)
    return [r, g, b, a].some(Number.isNaN)
      ? null
      : { r, g, b, a: a === 255 ? 1 : a === 0 ? 0 : a / 255 }
  }
  return null
}

function roundAlpha(a: number): number {
  const c = clamp(a, 0, 1)
  if (c >= 0.995) return 1
  if (c <= 0.005) return 0
  return Number(c.toFixed(2))
}

function formatHex(r: number, g: number, b: number, a = 1, forceAlpha = false): string {
  const toHex = (n: number) => clamp(Math.round(n), 0, 255).toString(16).padStart(2, '0')
  const base = `#${toHex(r)}${toHex(g)}${toHex(b)}`
  const ac = clamp(a, 0, 1)
  const alphaByte = Math.round((ac >= 0.995 ? 1 : ac <= 0.005 ? 0 : ac) * 255)
  return forceAlpha || alphaByte < 255 ? `${base}${toHex(alphaByte)}` : base
}

export function parseColor(input: string, fallbackHue = 0): ParsedColor | null {
  const trimmed = input.trim()
  if (/^#(?:[0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/.test(trimmed)) {
    const hex = parseHex(trimmed)
    if (!hex) return null
    const hsv = rgbToHsv(hex.r, hex.g, hex.b, fallbackHue)
    return { h: hsv.h, s: hsv.s, v: hsv.v, a: hex.a, format: 'hex' }
  }

  let match = trimmed.match(
    /^rgba?\(\s*([\d.]+%?)\s*(?:,\s*|\s+)\s*([\d.]+%?)\s*(?:,\s*|\s+)\s*([\d.]+%?)(?:\s*(?:,|\/)\s*([\d.]+%?))?\s*\)$/i
  )
  if (match) {
    const comp = (raw: string) =>
      raw.endsWith('%') ? Math.round((Number.parseFloat(raw) / 100) * 255) : Number.parseInt(raw, 10)
    const r = comp(match[1])
    const g = comp(match[2])
    const b = comp(match[3])
    let a = 1
    if (match[4] !== undefined) {
      const rawA = match[4].trim()
      a = rawA.endsWith('%') ? Number.parseFloat(rawA) / 100 : Number.parseFloat(rawA)
    }
    const hsv = rgbToHsv(r, g, b, fallbackHue)
    return { h: hsv.h, s: hsv.s, v: hsv.v, a: clamp(a, 0, 1), format: 'rgb' }
  }

  match = trimmed.match(
    /^(?:hsla?|hlsa)\(\s*([\d.]+(?:deg|turn|rad|grad)?)\s*(?:,\s*|\s+)\s*([\d.]+)%?\s*(?:,\s*|\s+)\s*([\d.]+)%?(?:\s*(?:,|\/)\s*([\d.]+%?))?\s*\)$/i
  )
  if (match) {
    let hue = Number.parseFloat(match[1])
    if (match[1].endsWith('turn')) hue = Number.parseFloat(match[1]) * 360
    else if (match[1].endsWith('rad')) hue = (Number.parseFloat(match[1]) * 180) / Math.PI
    else if (match[1].endsWith('grad')) hue = (Number.parseFloat(match[1]) * 360) / 400
    const normalizedH = ((hue % 360) + 360) % 360
    const s = Number.parseFloat(match[2])
    const l = Number.parseFloat(match[3])
    let a = 1
    if (match[4] !== undefined) {
      const rawA = match[4].trim()
      a = rawA.endsWith('%') ? Number.parseFloat(rawA) / 100 : Number.parseFloat(rawA)
    }
    const resolvedH
      = (s === 0 || l === 0 || l === 100) && normalizedH === 0 && fallbackHue !== 0
        ? fallbackHue
        : normalizedH
    const rgb = hslToRgb(normalizedH, s, l)
    const hsv = rgbToHsv(rgb.r, rgb.g, rgb.b, resolvedH)
    return { h: hsv.h, s: hsv.s, v: hsv.v, a: clamp(a, 0, 1), format: 'hsl' }
  }

  match = trimmed.match(
    /^oklch\(\s*([\d.]+%?)\s*(?:,\s*|\s+)\s*([\d.]+%?)\s*(?:,\s*|\s+)\s*([\d.]+(?:deg|turn|rad|grad)?)(?:\s*(?:,|\/)\s*([\d.]+%?))?\s*\)$/i
  )
  if (match) {
    const l = match[1].endsWith('%') ? Number.parseFloat(match[1]) / 100 : Number.parseFloat(match[1])
    const c = match[2].endsWith('%') ? Number.parseFloat(match[2]) / 100 : Number.parseFloat(match[2])
    let h = Number.parseFloat(match[3])
    if (match[3].endsWith('turn')) h = Number.parseFloat(match[3]) * 360
    else if (match[3].endsWith('rad')) h = (Number.parseFloat(match[3]) * 180) / Math.PI
    else if (match[3].endsWith('grad')) h = (Number.parseFloat(match[3]) * 360) / 400
    let a = 1
    if (match[4] !== undefined) {
      const rawA = match[4].trim()
      a = rawA.endsWith('%') ? Number.parseFloat(rawA) / 100 : Number.parseFloat(rawA)
    }
    const normalizedH = ((h % 360) + 360) % 360
    const rgb = hslToRgb(normalizedH, clamp(c * 250, 0, 100), clamp(l * 100, 0, 100))
    const hsv = rgbToHsv(rgb.r, rgb.g, rgb.b, normalizedH)
    return { h: hsv.h, s: hsv.s, v: hsv.v, a: clamp(a, 0, 1), format: 'oklch' }
  }

  if (/^(?:lab|color)\(/i.test(trimmed)) {
    return { h: fallbackHue, s: 0, v: 100, a: 1, format: 'hex' }
  }
  return null
}

export function formatColor(h: number, s: number, v: number, a: number, format: ColorFormat): string {
  const rgb = hsvToRgb(h, s, v)
  const alpha = roundAlpha(a)
  switch (format) {
    case 'hex':
      return formatHex(rgb.r, rgb.g, rgb.b, alpha, alpha < 1)
    case 'hex8':
      return formatHex(rgb.r, rgb.g, rgb.b, alpha, true)
    case 'rgb':
      return alpha < 1
        ? `rgba(${Math.round(rgb.r)}, ${Math.round(rgb.g)}, ${Math.round(rgb.b)}, ${alpha})`
        : `rgb(${Math.round(rgb.r)}, ${Math.round(rgb.g)}, ${Math.round(rgb.b)})`
    case 'rgba':
      return `rgba(${Math.round(rgb.r)}, ${Math.round(rgb.g)}, ${Math.round(rgb.b)}, ${alpha})`
    case 'hsl': {
      const hsl = rgbToHsl(rgb.r, rgb.g, rgb.b)
      return alpha < 1
        ? `hsla(${Math.round(hsl.h)}, ${Math.round(hsl.s)}%, ${Math.round(hsl.l)}%, ${alpha})`
        : `hsl(${Math.round(hsl.h)}, ${Math.round(hsl.s)}%, ${Math.round(hsl.l)}%)`
    }
    case 'hsla': {
      const hsl = rgbToHsl(rgb.r, rgb.g, rgb.b)
      return `hsla(${Math.round(hsl.h)}, ${Math.round(hsl.s)}%, ${Math.round(hsl.l)}%, ${alpha})`
    }
    case 'oklch': {
      const hsl = rgbToHsl(rgb.r, rgb.g, rgb.b)
      return alpha < 1
        ? `oklch(${(hsl.l / 100).toFixed(2)} ${(hsl.s / 100).toFixed(2)} ${Math.round(hsl.h)} / ${alpha})`
        : `oklch(${(hsl.l / 100).toFixed(2)} ${(hsl.s / 100).toFixed(2)} ${Math.round(hsl.h)})`
    }
    case 'display-p3':
      return alpha < 1
        ? `color(display-p3 ${(rgb.r / 255).toFixed(3)} ${(rgb.g / 255).toFixed(3)} ${(rgb.b / 255).toFixed(3)} / ${alpha})`
        : `color(display-p3 ${(rgb.r / 255).toFixed(3)} ${(rgb.g / 255).toFixed(3)} ${(rgb.b / 255).toFixed(3)})`
    default:
      return formatHex(rgb.r, rgb.g, rgb.b, alpha, alpha < 1)
  }
}

const FORMAT_OPTIONS: { value: ColorFormat, label: string }[] = [
  { value: 'hex', label: 'HEX' },
  { value: 'hex8', label: 'HEX8' },
  { value: 'rgb', label: 'RGB' },
  { value: 'rgba', label: 'RGBA' },
  { value: 'hsl', label: 'HSL' },
  { value: 'hsla', label: 'HSLA' },
  { value: 'oklch', label: 'OKLCH' }
]

const PADDING = 12
const copyTimers = new Map<string, ReturnType<typeof setTimeout>>()

function sliderOffset(value: number, max: number): string {
  const ratio = value / max
  const offsetPx = PADDING * (1 - 2 * ratio)
  return `calc(${(ratio * 100).toFixed(4)}% + ${offsetPx.toFixed(2)}px)`
}

interface Hsva {
  h: number
  s: number
  v: number
  a: number
}

function toHsva(parsed: ParsedColor | null, fallback: Hsva): Hsva {
  if (!parsed) return fallback
  const next: Hsva = {
    h: Math.round(parsed.h),
    s: Math.round(parsed.s),
    v: Math.round(parsed.v),
    a: Math.round(parsed.a * 100) / 100
  }
  const preserveBase = next.a === 0 && (next.h === 0 || next.s === 0 || next.v === 0)
  return preserveBase ? { ...fallback, a: 0 } : next
}

function isSameHsva(a: Hsva, b: Hsva): boolean {
  const hueDiff = Math.min(Math.abs(a.h - b.h), 360 - Math.abs(a.h - b.h))
  return (
    hueDiff < 0.5
    && Math.abs(a.s - b.s) < 0.5
    && Math.abs(a.v - b.v) < 0.5
    && Math.abs(a.a - b.a) < 0.01
  )
}

export interface ColorPickerProps {
  color: string
  onChange?: (next: string) => void
  className?: string
}

export function ColorPicker({ color, onChange, className }: ColorPickerProps) {
  const { t } = useTranslation()
  const pickerId = useId()
  const satId = `${pickerId}-sat`
  const hueId = `${pickerId}-hue`
  const alphaId = `${pickerId}-alpha`

  const initialParsed = parseColor(color)
  const [format, setFormat] = useState<ColorFormat>(initialParsed?.format ?? 'hex')
  const [hsva, setHsva] = useState<Hsva>(() =>
    toHsva(initialParsed, { h: 320, s: 80, v: 95, a: 1 }))
  const [prevColorProp, setPrevColorProp] = useState(color)
  const [lastEmitted, setLastEmitted] = useState<string | null>(null)
  const [isInputFocused, setIsInputFocused] = useState(false)
  const [draftInput, setDraftInput] = useState(color)
  const [copied, setCopied] = useState(false)

  if (color !== prevColorProp) {
    setPrevColorProp(color)
    if (color !== lastEmitted) {
      const parsed = parseColor(color)
      if (parsed) {
        const next = toHsva(parsed, hsva)
        if (!isSameHsva(next, hsva)) {
          setHsva(next)
        }
      }
      setDraftInput(color)
    }
  }

  useEffect(() => {
    return () => {
      const timer = copyTimers.get(pickerId)
      if (timer !== undefined) {
        clearTimeout(timer)
        copyTimers.delete(pickerId)
      }
    }
  }, [pickerId])

  const currentFormatted = formatColor(hsva.h, hsva.s, hsva.v, hsva.a, format)
  const displayedInput = isInputFocused ? draftInput : currentFormatted

  function commitHsva(next: Hsva, nextFormat: ColorFormat = format) {
    setHsva(next)
    const formatted = formatColor(next.h, next.s, next.v, next.a, nextFormat)
    if (formatted !== prevColorProp) {
      setLastEmitted(formatted)
      onChange?.(formatted)
    }
  }

  function handleFormatChange(nextFormat: ColorFormat) {
    setFormat(nextFormat)
    const formatted = formatColor(hsva.h, hsva.s, hsva.v, hsva.a, nextFormat)
    if (formatted !== prevColorProp) {
      setLastEmitted(formatted)
      onChange?.(formatted)
    }
  }

  function handleInputChange(val: string) {
    setDraftInput(val)
    const parsed = parseColor(val)
    if (!parsed) return
    const next = toHsva(parsed, hsva)
    if (isSameHsva(next, hsva)) return
    setHsva(next)
    setLastEmitted(val)
    onChange?.(val)
  }

  async function handleCopy() {
    const existing = copyTimers.get(pickerId)
    if (existing !== undefined) clearTimeout(existing)

    try {
      await navigator.clipboard.writeText(currentFormatted)
      setCopied(true)
      copyTimers.set(
        pickerId,
        setTimeout(() => {
          setCopied(false)
          copyTimers.delete(pickerId)
        }, 2000)
      )
    } catch {
      setCopied(false)
    }
  }

  function updateSatFromPoint(el: HTMLElement, clientX: number, clientY: number) {
    const rect = el.getBoundingClientRect()
    const x = clamp(clientX - rect.left, 0, rect.width)
    const y = clamp(clientY - rect.top, 0, rect.height)
    const s = Math.round((x / (rect.width || 1)) * 100)
    const v = Math.round(100 - (y / (rect.height || 1)) * 100)
    if (Math.abs(s - hsva.s) < 1 && Math.abs(v - hsva.v) < 1) return
    commitHsva({ ...hsva, s, v })
  }

  function updateHueFromPoint(el: HTMLElement, clientX: number) {
    const rect = el.getBoundingClientRect()
    const usableWidth = Math.max(1, rect.width - PADDING * 2)
    const x = clamp(clientX - rect.left - PADDING, 0, usableWidth)
    const h = clamp(Math.round((x / usableWidth) * 360), 0, 359)
    if (Math.abs(h - hsva.h) < 1) return
    commitHsva({ ...hsva, h })
  }

  function updateAlphaFromPoint(el: HTMLElement, clientX: number) {
    const rect = el.getBoundingClientRect()
    const usableWidth = Math.max(1, rect.width - PADDING * 2)
    const x = clamp(clientX - rect.left - PADDING, 0, usableWidth)
    const a = clamp(x / usableWidth, 0, 1)
    if (Math.abs(a - hsva.a) < 0.01) return
    commitHsva({ ...hsva, a })
  }

  function startDrag(
    elementId: string,
    onPoint: (el: HTMLElement, clientX: number, clientY: number) => void
  ) {
    return (event: ReactPointerEvent<HTMLElement>) => {
      event.preventDefault()
      event.stopPropagation()
      const el = document.getElementById(elementId)
      if (!el) return

      const captureTarget = event.currentTarget
      captureTarget.setPointerCapture?.(event.pointerId)
      onPoint(el, event.clientX, event.clientY)

      const controller = new AbortController()
      window.addEventListener(
        'pointermove',
        (moveEvent) => {
          moveEvent.preventDefault()
          onPoint(el, moveEvent.clientX, moveEvent.clientY)
        },
        { passive: false, signal: controller.signal }
      )
      window.addEventListener(
        'pointerup',
        (upEvent) => {
          captureTarget.releasePointerCapture?.(upEvent.pointerId)
          controller.abort()
        },
        { signal: controller.signal }
      )
    }
  }

  function handleSatKeyDown(event: ReactKeyboardEvent<HTMLDivElement>) {
    const step = event.shiftKey ? 5 : 1
    let ds = 0
    let dv = 0
    switch (event.key) {
      case 'ArrowRight':
        ds = step
        break
      case 'ArrowLeft':
        ds = -step
        break
      case 'ArrowUp':
        dv = step
        break
      case 'ArrowDown':
        dv = -step
        break
      case 'Home':
        event.preventDefault()
        commitHsva({ ...hsva, s: 0, v: 100 })
        return
      case 'End':
        event.preventDefault()
        commitHsva({ ...hsva, s: 100, v: 0 })
        return
      default:
        return
    }
    event.preventDefault()
    commitHsva({
      ...hsva,
      s: clamp(Math.round(hsva.s + ds), 0, 100),
      v: clamp(Math.round(hsva.v + dv), 0, 100)
    })
  }

  const hueColor = `hsl(${hsva.h}, 100%, 50%)`
  const currentHex = formatColor(hsva.h, hsva.s, hsva.v, 1, 'hex')
  const previewBg = `linear-gradient(${currentFormatted}, ${currentFormatted}), repeating-conic-gradient(#ccc 0% 25%, #fff 0% 50%) 0 0 / 12px 12px`

  return (
    <div
      data-slot="color-picker"
      className={cn(
        'flex w-80 flex-col overflow-hidden rounded-xl border border-(--color-input-border-color) bg-(--color-code-background) shadow-xl',
        className
      )}
    >
      <div
        id={satId}
        onPointerDown={startDrag(satId, updateSatFromPoint)}
        className="relative h-45 w-full cursor-crosshair touch-none overflow-hidden select-none"
        style={{ backgroundColor: hueColor }}
      >
        <div className="absolute inset-0 overflow-hidden rounded-t-xl">
          <div
            className="absolute inset-0"
            style={{ background: 'linear-gradient(to right, #fff, transparent)' }}
          />
          <div
            className="absolute inset-0"
            style={{ background: 'linear-gradient(to top, #000, transparent)' }}
          />
        </div>
        <div
          role="slider"
          tabIndex={0}
          aria-label={t('common.colorPicker.saturation')}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(hsva.s)}
          aria-valuetext={t('common.colorPicker.saturationValue', { value: Math.round(hsva.s) })}
          aria-orientation="horizontal"
          data-testid="sat-thumb"
          onKeyDown={handleSatKeyDown}
          onPointerDown={startDrag(satId, updateSatFromPoint)}
          className="absolute flex size-11 -translate-1/2 cursor-crosshair touch-none items-center justify-center rounded-full outline-none select-none focus-visible:ring-2 focus-visible:ring-white"
          style={{
            left: `calc(10px + (${hsva.s}% - 20px * (${hsva.s} / 100)))`,
            top: `calc(10px + (${100 - hsva.v}% - 20px * (${100 - hsva.v} / 100)))`
          }}
        >
          <div
            className="pointer-events-none size-5 rounded-full border-2 border-white shadow-md"
            style={{
              backgroundColor: currentHex,
              boxShadow: '0 1px 6px rgba(0,0,0,0.35), 0 0 0 1px rgba(0,0,0,0.12)'
            }}
          />
        </div>
        <div
          role="slider"
          tabIndex={0}
          data-testid="sat-thumb-value"
          aria-label={t('common.colorPicker.value')}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(hsva.v)}
          aria-valuetext={t('common.colorPicker.brightnessValue', { value: Math.round(hsva.v) })}
          className="sr-only"
        />
        <div
          role="slider"
          tabIndex={0}
          data-testid="sat-thumb-brilho"
          aria-label={t('common.colorPicker.brightness')}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(hsva.v)}
          aria-valuetext={t('common.colorPicker.brightnessValue', { value: Math.round(hsva.v) })}
          className="sr-only"
        />
      </div>

      <div className="space-y-2">
        <div
          id={hueId}
          onPointerDown={startDrag(hueId, updateHueFromPoint)}
          className="relative h-6 w-full cursor-pointer touch-none px-3 py-1 select-none"
        >
          <div
            className="absolute inset-x-3 inset-y-1 overflow-hidden rounded-full"
            style={{
              background:
                'linear-gradient(to right, hsl(0,100%,50%) 0%, hsl(60,100%,50%) 17%, hsl(120,100%,50%) 33%, hsl(180,100%,50%) 50%, hsl(240,100%,50%) 67%, hsl(300,100%,50%) 83%, hsl(360,100%,50%) 100%)'
            }}
          />
          <div
            className="pointer-events-none absolute top-1/2 size-6 -translate-1/2 rounded-full border-2 border-white shadow-md"
            style={{
              left: sliderOffset(hsva.h, 360),
              backgroundColor: hueColor,
              boxShadow: '0 1px 6px rgba(0,0,0,0.35), 0 0 0 1px rgba(0,0,0,0.12)'
            }}
          />
        </div>

        <div
          id={alphaId}
          onPointerDown={startDrag(alphaId, updateAlphaFromPoint)}
          className="relative h-5 w-full cursor-pointer touch-none px-3 pb-1 select-none"
        >
          <div
            className="absolute inset-0 mx-3 overflow-hidden rounded-full"
            style={{
              background: `linear-gradient(to right, transparent, ${currentHex}), repeating-conic-gradient(#d1d5db 0% 25%, #fff 0% 50%) 0 0 / 14px 14px`
            }}
          />
          <div
            className="pointer-events-none absolute top-1/2 size-6 -translate-1/2 rounded-full border-2 border-white shadow-md"
            style={{
              left: sliderOffset(hsva.a, 1),
              backgroundColor: currentHex,
              boxShadow: '0 1px 6px rgba(0,0,0,0.35), 0 0 0 1px rgba(0,0,0,0.12)'
            }}
          />
        </div>
      </div>

      <div className="flex flex-col gap-3 bg-(--color-code-background) p-3">
        <div className="flex items-center gap-3">
          <div
            className="size-9 shrink-0 rounded-lg border border-(--color-input-border-color) shadow-sm"
            style={{ background: previewBg }}
            aria-hidden
          />
          <div className="flex min-w-0 flex-1 flex-col justify-center">
            <span
              className="truncate font-mono text-xs font-semibold tracking-tight text-(--color-code-foreground) select-all"
              title={currentFormatted}
            >
              {currentFormatted}
            </span>
            <span className="text-caption text-(--color-code-comment)">
              {`H ${Math.round(hsva.h)}° · S ${Math.round(hsva.s)}% · V ${Math.round(hsva.v)}%`}
            </span>
          </div>
          <button
            type="button"
            onClick={() => void handleCopy()}
            className="shrink-0 rounded-full bg-(--color-button-secondary-background) px-2.5 py-1 text-xs font-medium text-(--color-button-secondary-foreground) transition-colors hover:bg-(--color-button-secondary-hover-background)"
          >
            {copied ? '✓ Copiado' : 'Copiar'}
          </button>
        </div>

        <div className="flex min-w-0 items-center gap-2">
          <SelectField
            value={format}
            onValueChange={(value) => handleFormatChange(value as ColorFormat)}
            options={FORMAT_OPTIONS}
            size="sm"
            rootClassName="w-28 shrink-0"
            className="w-full min-w-0"
            aria-label={t('common.colorPicker.format')}
          />
          <input
            type="text"
            value={displayedInput}
            onFocus={() => {
              setDraftInput(currentFormatted)
              setIsInputFocused(true)
            }}
            onBlur={() => {
              setIsInputFocused(false)
              setDraftInput(currentFormatted)
            }}
            onChange={(event) => handleInputChange(event.target.value)}
            className="h-8 min-w-0 flex-1 rounded-md border border-(--color-input-border-color) bg-(--color-input-background) px-2.5 font-mono text-xs text-(--color-input-foreground) shadow-xs outline-none focus:border-(--color-input-focus-border-color)"
            aria-label={t('common.colorPicker.code')}
            spellCheck={false}
          />
        </div>
      </div>
    </div>
  )
}
