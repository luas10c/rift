export function formatRelative(targetMs: number, locale: string): string {
  if (!Number.isFinite(targetMs)) return ''

  const SECOND = 1000
  const MINUTE = 60 * SECOND
  const HOUR = 60 * MINUTE
  const DAY = 24 * HOUR
  const MONTH = 30 * DAY
  const YEAR = 365 * DAY

  const diffMs = targetMs - Date.now()
  const abs = Math.abs(diffMs)
  const sign = diffMs < 0 ? -1 : 1

  const seconds = Math.round(abs / SECOND)
  const minutes = Math.round(abs / MINUTE)
  const hours = Math.round(abs / HOUR)
  const days = Math.round(abs / DAY)
  const months = Math.round(abs / MONTH)

  let value: number
  let unit: Intl.RelativeTimeFormatUnit
  if (seconds < 60) {
    value = sign * seconds
    unit = 'second'
  } else if (minutes < 60) {
    value = sign * minutes
    unit = 'minute'
  } else if (hours < 24) {
    value = sign * hours
    unit = 'hour'
  } else if (days < 30) {
    value = sign * days
    unit = 'day'
  } else if (months < 12) {
    value = sign * months
    unit = 'month'
  } else {
    value = sign * Math.round(abs / YEAR)
    unit = 'year'
  }

  const date = new Date(targetMs)

  let relative: string | null = null
  if (typeof Intl !== 'undefined' && typeof Intl.RelativeTimeFormat === 'function') {
    try {
      relative = new Intl.RelativeTimeFormat(locale || undefined, { numeric: 'auto' }).format(value, unit)
    } catch {
      relative = null
    }
  }
  if (relative !== null) return relative

  try {
    return date.toLocaleString(locale || undefined)
  } catch {
    return date.toISOString()
  }
}
