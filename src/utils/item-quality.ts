/**
 * WoW item quality helpers shared by the item editor and item preview widgets.
 */

export const QUALITY_COLORS: Record<string, string> = {
  '0': '#9D9D9D', // Poor
  '1': '#FFFFFF', // Common
  '2': '#1EFF00', // Uncommon
  '3': '#0070DD', // Rare
  '4': '#A335EE', // Epic
  '5': '#FF8000', // Legendary
  '6': '#E6CC80', // Artifact
  '7': '#00CCFF' // Heirloom
}

export const QUALITY_LABELS: Record<string, string> = {
  '0': 'Poor',
  '1': 'Common',
  '2': 'Uncommon',
  '3': 'Rare',
  '4': 'Epic',
  '5': 'Legendary',
  '6': 'Artifact',
  '7': 'Heirloom'
}

export function qualityColorFromValue(value: string | null | undefined): string {
  if (!value) return QUALITY_COLORS['1']
  return QUALITY_COLORS[value] ?? QUALITY_COLORS['1']
}

export function qualityLabelFromValue(value: string | null | undefined): string {
  if (!value) return 'Unknown'
  return QUALITY_LABELS[value] ?? 'Unknown'
}
