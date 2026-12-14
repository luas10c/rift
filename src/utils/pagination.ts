/**
 * Pagination helpers — shared by the entity listing screens
 * (items, creatures, quests, game objects).
 */

/**
 * Sliding window of at most `windowSize` page numbers, centered on the
 * current page and clamped to the valid range.
 *
 * Examples (totalPages = 10, windowSize = 5):
 * - current = 1   → [1, 2, 3, 4, 5]
 * - current = 3   → [1, 2, 3, 4, 5]
 * - current = 4   → [2, 3, 4, 5, 6]
 * - current = 6   → [4, 5, 6, 7, 8]
 * - current = 9   → [6, 7, 8, 9, 10]
 */
export function visiblePageNumbers(
  current: number,
  totalPages: number,
  windowSize = 5
): number[] {
  const total = Math.max(1, Math.trunc(totalPages) || 1)
  const page = Math.min(Math.max(1, Math.trunc(current) || 1), total)
  const half = Math.floor(windowSize / 2)

  let start = Math.max(1, page - half)
  const end = Math.min(total, start + windowSize - 1)
  start = Math.max(1, end - windowSize + 1)

  const pages: number[] = []
  for (let p = start; p <= end; p += 1) pages.push(p)
  return pages
}
