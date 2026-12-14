export function formatBytes(bytes: number, locale?: string): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB', 'TB']
  let value = bytes
  let idx = 0
  while (value >= 1024 && idx < units.length - 1) {
    value /= 1024
    idx += 1
  }
  const fractionDigits = value >= 10 || idx === 0 ? 0 : 1
  const formatted = locale
    ? new Intl.NumberFormat(locale, {
        minimumFractionDigits: fractionDigits,
        maximumFractionDigits: fractionDigits
      }).format(value)
    : (fractionDigits === 0 ? String(Math.round(value)) : value.toFixed(1))
  return `${formatted} ${units[idx]}`
}
