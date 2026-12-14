import { describe, expect, it } from 'vitest'

import { visiblePageNumbers } from '#/utils/pagination'

describe('visiblePageNumbers', () => {
  it('returns a single page when there is only one page', () => {
    expect(visiblePageNumbers(1, 1)).toEqual([1])
  })

  it('returns fewer than 5 pages when the total is small', () => {
    expect(visiblePageNumbers(1, 3)).toEqual([1, 2, 3])
    expect(visiblePageNumbers(3, 3)).toEqual([1, 2, 3])
    expect(visiblePageNumbers(2, 4)).toEqual([1, 2, 3, 4])
  })

  it('shows the first 5 pages at the start of the range', () => {
    expect(visiblePageNumbers(1, 10)).toEqual([1, 2, 3, 4, 5])
    expect(visiblePageNumbers(2, 10)).toEqual([1, 2, 3, 4, 5])
    expect(visiblePageNumbers(3, 10)).toEqual([1, 2, 3, 4, 5])
  })

  it('slides the window to the right as the page advances', () => {
    expect(visiblePageNumbers(4, 10)).toEqual([2, 3, 4, 5, 6])
    expect(visiblePageNumbers(5, 10)).toEqual([3, 4, 5, 6, 7])
    expect(visiblePageNumbers(6, 10)).toEqual([4, 5, 6, 7, 8])
    expect(visiblePageNumbers(7, 10)).toEqual([5, 6, 7, 8, 9])
  })

  it('clamps the window at the end of the range', () => {
    expect(visiblePageNumbers(8, 10)).toEqual([6, 7, 8, 9, 10])
    expect(visiblePageNumbers(9, 10)).toEqual([6, 7, 8, 9, 10])
    expect(visiblePageNumbers(10, 10)).toEqual([6, 7, 8, 9, 10])
  })

  it('centers the active page with two pages on each side', () => {
    for (let current = 3; current <= 8; current += 1) {
      const pages = visiblePageNumbers(current, 10)
      expect(pages).toHaveLength(5)
      expect(pages.indexOf(current)).toBe(2)
    }
  })

  it('clamps out-of-range input', () => {
    expect(visiblePageNumbers(-3, 10)).toEqual([1, 2, 3, 4, 5])
    expect(visiblePageNumbers(999, 10)).toEqual([6, 7, 8, 9, 10])
    expect(visiblePageNumbers(Number.NaN, 10)).toEqual([1, 2, 3, 4, 5])
  })
})
