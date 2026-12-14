import {
  createRootRoute,
  createRoute,
  createRouter,
  lazyRouteComponent,
  redirect
} from '@tanstack/react-router'

import { getConnectionStore } from '#/state/connection'

import { AppLayout } from './layouts/app'

function requireWorkspace() {
  const { shellMode } = getConnectionStore()
  if (shellMode === 'launcher') {
    throw redirect({ to: '/connections/new' })
  }
}

function requireLauncher() {
  const { shellMode } = getConnectionStore()
  if (shellMode === 'workspace') {
    throw redirect({ to: '/' })
  }
}

function validateEntrySearch(search: Record<string, unknown>): { entry?: number } {
  const raw = search.entry
  const parsed = typeof raw === 'number'
    ? raw
    : typeof raw === 'string' && raw.trim() !== ''
      ? Number(raw)
      : undefined
  return {
    entry: parsed !== undefined && Number.isFinite(parsed) && parsed > 0
      ? Math.trunc(parsed)
      : undefined
  }
}

const rootRoute = createRootRoute({
  component: AppLayout
})

const homeRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/',
  beforeLoad: requireWorkspace,
  component: lazyRouteComponent(() => import('./screens/Explorer'), 'Explorer')
})

const connectionsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/connections',
  beforeLoad: () => {
    requireLauncher()
    throw redirect({ to: '/connections/new' })
  }
})

const newConnectionRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/connections/new',
  beforeLoad: requireLauncher,
  component: lazyRouteComponent(() => import('./screens/NewConnectionScreen'), 'NewConnectionScreen')
})

const extensionsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/extensions',
  component: lazyRouteComponent(() => import('./screens/ExtensionsScreen'), 'ExtensionsScreen')
})

const settingsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/settings',
  component: lazyRouteComponent(() => import('./screens/SettingsScreen'), 'SettingsScreen')
})

const historyRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/history',
  beforeLoad: requireWorkspace,
  component: lazyRouteComponent(() => import('./screens/HistoryScreen'), 'HistoryScreen')
})

const itemTemplateRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/items',
  beforeLoad: requireWorkspace,
  validateSearch: validateEntrySearch,
  component: lazyRouteComponent(() => import('./screens/ItemTemplateScreen'), 'ItemTemplateScreen')
})

const questTemplateRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/quests',
  beforeLoad: requireWorkspace,
  validateSearch: validateEntrySearch,
  component: lazyRouteComponent(() => import('./screens/QuestTemplateScreen'), 'QuestTemplateScreen')
})

const gameObjectTemplateRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/gameobjects',
  beforeLoad: requireWorkspace,
  validateSearch: validateEntrySearch,
  component: lazyRouteComponent(() => import('./screens/GameObjectTemplateScreen'), 'GameObjectTemplateScreen')
})

const smartAiRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/smartai',
  beforeLoad: requireWorkspace,
  validateSearch: (search: Record<string, unknown>): { sourceType?: number, entry?: number } => {
    const sourceType = typeof search.sourceType === 'number'
      ? search.sourceType
      : typeof search.sourceType === 'string' && search.sourceType.trim() !== ''
        ? Number(search.sourceType)
        : undefined
    const entry = typeof search.entry === 'number'
      ? search.entry
      : typeof search.entry === 'string' && search.entry.trim() !== ''
        ? Number(search.entry)
        : undefined
    return {
      sourceType: sourceType !== undefined && Number.isFinite(sourceType) ? sourceType : undefined,
      entry: entry !== undefined && Number.isFinite(entry) ? entry : undefined
    }
  },
  component: lazyRouteComponent(() => import('./screens/SmartAiScreen'), 'SmartAiScreen')
})

const creatureTemplateRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/creatures',
  beforeLoad: requireWorkspace,
  validateSearch: validateEntrySearch,
  component: lazyRouteComponent(() => import('./screens/CreatureTemplateScreen'), 'CreatureTemplateScreen')
})

const gossipRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/gossip',
  beforeLoad: requireWorkspace,
  validateSearch: (search: Record<string, unknown>): {
    menuId?: number
    tab?: 'menus' | 'npc_text' | 'broadcast_text'
    textId?: number
    broadcastId?: number
  } => {
    const num = (raw: unknown): number | undefined => {
      const parsed = typeof raw === 'number'
        ? raw
        : typeof raw === 'string' && raw.trim() !== ''
          ? Number(raw)
          : undefined
      return parsed !== undefined && Number.isFinite(parsed) && parsed > 0 ? Math.trunc(parsed) : undefined
    }
    const tab = search.tab === 'menus' || search.tab === 'npc_text' || search.tab === 'broadcast_text'
      ? search.tab
      : undefined
    return {
      menuId: num(search.menuId),
      tab,
      textId: num(search.textId),
      broadcastId: num(search.broadcastId)
    }
  },
  component: lazyRouteComponent(() => import('./screens/GossipScreen'), 'GossipScreen')
})

const waypointsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/waypoints',
  beforeLoad: requireWorkspace,
  validateSearch: (search: Record<string, unknown>): {
    kind?: 'spawn' | 'smart'
    pathId?: number
  } => {
    const kind = search.kind === 'spawn' || search.kind === 'smart' ? search.kind : undefined
    const rawPathId = typeof search.pathId === 'number'
      ? search.pathId
      : typeof search.pathId === 'string' && search.pathId.trim() !== ''
        ? Number(search.pathId)
        : undefined
    return {
      kind,
      pathId: rawPathId !== undefined && Number.isFinite(rawPathId) && rawPathId > 0
        ? Math.trunc(rawPathId)
        : undefined
    }
  },
  component: lazyRouteComponent(() => import('./screens/WaypointsScreen'), 'WaypointsScreen')
})

const conditionsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/conditions',
  beforeLoad: requireWorkspace,
  validateSearch: (search: Record<string, unknown>): {
    sourceType?: number
    sourceGroup?: number
    sourceEntry?: number
    sourceId?: number
  } => {
    const num = (raw: unknown): number | undefined => {
      const parsed = typeof raw === 'number'
        ? raw
        : typeof raw === 'string' && raw.trim() !== ''
          ? Number(raw)
          : undefined
      return parsed !== undefined && Number.isFinite(parsed) ? Math.trunc(parsed) : undefined
    }
    return {
      sourceType: num(search.sourceType),
      sourceGroup: num(search.sourceGroup),
      sourceEntry: num(search.sourceEntry),
      sourceId: num(search.sourceId)
    }
  },
  component: lazyRouteComponent(() => import('./screens/ConditionsScreen'), 'ConditionsScreen')
})

const routeTree = rootRoute.addChildren([
  homeRoute,
  connectionsRoute,
  newConnectionRoute,
  extensionsRoute,
  settingsRoute,
  historyRoute,
  creatureTemplateRoute,
  itemTemplateRoute,
  questTemplateRoute,
  gameObjectTemplateRoute,
  smartAiRoute,
  gossipRoute,
  waypointsRoute,
  conditionsRoute
])

export const router = createRouter({
  routeTree,
  defaultPreload: 'intent'
})

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router
  }
}
