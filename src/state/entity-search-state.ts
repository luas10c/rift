export interface EntitySearchState {
  query: Record<string, string>
  filters: Record<string, string | boolean>
  searched?: boolean
  selectedEntry?: number | null
  activeTab?: string
}

const searchStateByType = new Map<string, EntitySearchState>()

export function getEntitySearchState(entityType: string): EntitySearchState | undefined {
  return searchStateByType.get(entityType)
}

export function setEntitySearchState(entityType: string, state: EntitySearchState): void {
  searchStateByType.set(entityType, state)
}

export function clearAllEntitySearchStates(): void {
  searchStateByType.clear()
}

export function hasActiveEntitySearch(state: EntitySearchState | undefined): boolean {
  if (!state || state.searched !== true) return false
  const queryActive = Object.values(state.query).some((value) => value.trim() !== '')
  const filterActive = Object.values(state.filters).some(
    (value) => value === true || (typeof value === 'string' && value !== '' && value !== 'All')
  )
  return queryActive || filterActive
}
