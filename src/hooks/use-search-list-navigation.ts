import { useEffect, useState } from 'react'

export type SearchListNavigationOptions<T> = {
  inputId: string
  rowIdPrefix: string
  onSelect: (item: T, index: number) => void
}

/**
 * Keyboard navigation for a search-results list: ArrowUp/Down move the
 * active row (and focus it), Home/End jump, Enter/Space opens. ArrowUp from
 * the first row returns focus to the search input.
 */
export function useSearchListNavigation<T>(
  items: ReadonlyArray<T>,
  { inputId, rowIdPrefix, onSelect }: SearchListNavigationOptions<T>
) {
  const [activeIndex, setActiveIndex] = useState(0)

  useEffect(() => {
    // eslint-disable-next-line @eslint-react/set-state-in-effect -- a new result page resets the keyboard-active row
    setActiveIndex(0)
  }, [items])

  const focusRow = (index: number) => {
    document.getElementById(`${rowIdPrefix}-${index}`)?.focus()
  }

  const onKeyDown = (event: React.KeyboardEvent<HTMLElement>) => {
    const target = event.target as HTMLElement
    const isSearchInput = target.id === inputId
    const isResultRow = target.hasAttribute('data-result-row')
    if (!isSearchInput && !isResultRow) return
    if (items.length === 0) return

    if (event.key === 'ArrowDown') {
      event.preventDefault()
      const next = Math.min(items.length - 1, activeIndex + 1)
      setActiveIndex(next)
      focusRow(next)
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      if (isResultRow && activeIndex === 0) {
        document.getElementById(inputId)?.focus()
        return
      }
      const prev = Math.max(0, activeIndex - 1)
      setActiveIndex(prev)
      focusRow(prev)
    } else if (event.key === 'Home' && isResultRow) {
      event.preventDefault()
      setActiveIndex(0)
      focusRow(0)
    } else if (event.key === 'End' && isResultRow) {
      event.preventDefault()
      const last = items.length - 1
      setActiveIndex(last)
      focusRow(last)
    } else if ((event.key === 'Enter' || event.key === ' ') && isResultRow) {
      event.preventDefault()
      const item = items[activeIndex]
      if (item) onSelect(item, activeIndex)
    }
  }

  return { activeIndex, setActiveIndex, onKeyDown }
}
