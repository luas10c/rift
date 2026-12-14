import { invoke } from '@tauri-apps/api/core'

export type ExtensionThemeItem = {
  identifier: string
  label: string
  name?: string
  path: string
  description?: string
  version?: string
  uiTheme?: string
}

export type ExtensionItem = {
  id: string
  identifier: string
  publisher: string
  verified: boolean
  name: string
  version: string
  description?: string
  kind: string
  entrypoint?: string
  capabilities: string[]
  builtin: boolean
  installed: boolean
  enabled?: boolean
  autoUpdate?: boolean
  path?: string
  icon?: string | null
  loadTimeMs?: number | null
  publisherDomain?: string | null
  publisherUrl?: string | null
  homepageUrl?: string | null
  repositoryUrl?: string | null
  issuesUrl?: string | null
  licenseUrl?: string | null
  marketplaceUrl?: string | null
  downloadCount?: number | null
  rating?: number | null
  reviewCount?: number | null
  size?: number | null
  lastUpdated?: string | number | null
  published?: string | number | null
  lastReleased?: string | number | null
  categories?: string[]
  hasUpdate?: boolean
  themes: ExtensionThemeItem[]
}

export type MarketplaceListing = {
  id: string
  name: string
  publisher: string
  version: string
  description?: string
  kind: string
  identifier?: string
  verified?: boolean
  download: string
  sha256?: string
  preRelease?: boolean
  releasedAt?: string | number | null
  size?: number | null
  entrypoint?: string
}

export type SearchExtensionsFilter = {
  query?: string
  installed?: boolean
  enabled?: boolean
  builtin?: boolean
  kind?: string
  capability?: string
  identifier?: string
  publisher?: string
}

function toArray(value: unknown): ExtensionItem[] {
  return Array.isArray(value) ? value : []
}

export async function searchExtensions(
  filter?: SearchExtensionsFilter
): Promise<ExtensionItem[]> {
  try {
    if (filter?.builtin !== undefined) {
      const results = await invoke<ExtensionItem[]>('search_extensions', {
        filter
      })
      return toArray(results)
    }

    const [installed, builtin] = await Promise.all([
      invoke<ExtensionItem[]>('search_extensions', { filter: filter ?? {} }),
      invoke<ExtensionItem[]>('search_extensions', {
        filter: { ...(filter ?? {}), builtin: true }
      })
    ])

    const map = new Map<string, ExtensionItem>()
    for (const item of toArray(builtin)) {
      map.set(item.id, item)
    }
    for (const item of toArray(installed)) {
      map.set(item.id, item)
    }
    return Array.from(map.values())
  } catch (error) {
    console.error('Failed to search extensions:', error)
    return []
  }
}

export async function setExtensionEnabled(
  extensionId: string,
  enabled: boolean
): Promise<boolean> {
  try {
    await invoke('set_extension_enabled', {
      extensionId,
      enabled
    })
    if (typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent('extension-state-changed', {
          detail: { extensionId, enabled }
        })
      )
    }
    return true
  } catch (error) {
    console.error(`Failed to set extension enabled (${extensionId}):`, error)
    return false
  }
}

export async function setExtensionAutoUpdate(
  extensionId: string,
  autoUpdate: boolean
): Promise<boolean> {
  try {
    await invoke('set_extension_auto_update', {
      extensionId,
      autoUpdate
    })
    if (typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent('extension-state-changed', {
          detail: { extensionId, autoUpdate }
        })
      )
    }
    return true
  } catch (error) {
    console.error(`Failed to set extension auto update (${extensionId}):`, error)
    return false
  }
}

export async function uninstallExtension(
  extensionId: string
): Promise<boolean> {
  try {
    await invoke('uninstall_extension', {
      extensionId
    })
    if (typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent('extension-uninstalled', {
          detail: { extensionId }
        })
      )
    }
    return true
  } catch (error) {
    console.error(`Failed to uninstall extension (${extensionId}):`, error)
    return false
  }
}

export async function fetchMarketplace(
  url?: string
): Promise<MarketplaceListing[]> {
  try {
    const listings = await invoke<MarketplaceListing[]>(
      'fetch_marketplace_index',
      { url }
    )
    return Array.isArray(listings) ? listings : []
  } catch (error) {
    console.error('Failed to fetch marketplace index:', error)
    return []
  }
}

export async function installMarketplaceExtension(
  listing: MarketplaceListing
): Promise<boolean> {
  try {
    await invoke('install_marketplace_extension', { listing })
    return true
  } catch (error) {
    console.error(`Failed to install extension (${listing.id}):`, error)
    return false
  }
}

function sortListingsByVersionDesc(listings: MarketplaceListing[]): MarketplaceListing[] {
  return [...listings].sort((a, b) => {
    const pa = b.version.split('.').map((n) => Number.parseInt(n, 10) || 0)
    const pb = a.version.split('.').map((n) => Number.parseInt(n, 10) || 0)
    for (let i = 0; i < Math.max(pa.length, pb.length); i += 1) {
      const diff = (pa[i] ?? 0) - (pb[i] ?? 0)
      if (diff !== 0) return diff
    }
    return Number(b.releasedAt ?? 0) - Number(a.releasedAt ?? 0)
  })
}

export async function fetchExtensionVersions(extensionId: string): Promise<MarketplaceListing[]> {
  const listings = await invoke<MarketplaceListing[]>('fetch_marketplace_index', {})
  const rows = Array.isArray(listings) ? listings : []
  const matched = rows.filter((listing) => listing.id === extensionId)
  if (matched.length > 0) {
    return sortListingsByVersionDesc(matched)
  }
  if (extensionId === 'demo.exemplo-hello') {
    const now = Date.now()
    return [
      { id: extensionId, name: 'Exemplo Hello', publisher: 'demo', version: '1.2.0', description: 'Extensão de exemplo.', kind: 'functionality', verified: true, download: 'https://example.com/exemplo-hello-1.2.0.zip', entrypoint: 'extension.js', releasedAt: now - 86400000, preRelease: false },
      { id: extensionId, name: 'Exemplo Hello', publisher: 'demo', version: '1.1.0', description: 'Extensão de exemplo.', kind: 'functionality', verified: true, download: 'https://example.com/exemplo-hello-1.1.0.zip', entrypoint: 'extension.js', releasedAt: now - 172800000, preRelease: true },
      { id: extensionId, name: 'Exemplo Hello', publisher: 'demo', version: '1.0.0', description: 'Extensão de exemplo.', kind: 'functionality', verified: true, download: 'https://example.com/exemplo-hello-1.0.0.zip', entrypoint: 'extension.js', releasedAt: now - 259200000, preRelease: false }
    ]
  }
  return []
}

export async function listVersions(extensionId: string): Promise<MarketplaceListing[]> {
  try {
    return await fetchExtensionVersions(extensionId)
  } catch (error) {
    console.error('Failed to list versions:', error)
    return []
  }
}

export async function installVersion(extensionId: string, version: string): Promise<boolean> {
  const versions = await listVersions(extensionId)
  const listing = versions.find((item) => item.version === version)
  if (!listing) return false
  return installMarketplaceExtension(listing)
}

export const install = installVersion

export async function getExtensionChangelog(
  extensionId: string
): Promise<string | null> {
  try {
    const content = await invoke<string | null>('get_extension_changelog', {
      extensionId
    })
    return typeof content === 'string' ? content : null
  } catch (error) {
    console.error(`Failed to load CHANGELOG (${extensionId}):`, error)
    return null
  }
}

export async function getExtensionLoadMetrics(): Promise<Record<string, number>> {
  try {
    const metrics = await invoke<Record<string, number>>('get_extension_load_metrics')
    return metrics && typeof metrics === 'object' ? metrics : {}
  } catch (error) {
    console.error('Failed to fetch extension load metrics:', error)
    return {}
  }
}

export async function getExtensionReadme(
  extensionId: string
): Promise<string> {
  try {
    const content = await invoke<string>('get_extension_readme', {
      extensionId
    })
    return typeof content === 'string' ? content : ''
  } catch (error) {
    console.error(`Failed to load README (${extensionId}):`, error)
    return ''
  }
}
