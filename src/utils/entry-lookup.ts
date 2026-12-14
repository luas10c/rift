/**
 * Form value → entry integer: positive integer, or null when empty/invalid.
 * Used by the lookup tabs (loot / looted-from / involved-in) which mirror the
 * form field of the entity being edited.
 */
export function lookupEntryFrom(raw: string | undefined): number | null {
  const trimmed = (raw ?? '').trim()
  if (trimmed === '') return null
  const n = Number(trimmed)
  return Number.isFinite(n) && Number.isInteger(n) && n >= 0 ? n : null
}
