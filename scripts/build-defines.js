import { execSync } from 'node:child_process'
import { readFileSync } from 'node:fs'

function readPackageJson() {
  return JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf-8'))
}

function readGitCommit() {
  try {
    return execSync('git rev-parse --short HEAD', { stdio: ['ignore', 'pipe', 'ignore'] })
      .toString()
      .trim() || 'unknown'
  } catch {
    return 'unknown'
  }
}

export function getBuildDefines() {
  const pkg = readPackageJson()
  const rawName = String(pkg.name ?? 'Rift')
  const appName = rawName.charAt(0).toUpperCase() + rawName.slice(1)
  const tauriDep = String(pkg.dependencies?.['@tauri-apps/api'] ?? '2.x').replace(/^[\^~]/, '')

  return {
    __APP_NAME__: JSON.stringify(appName),
    __APP_VERSION__: JSON.stringify(String(pkg.version ?? '0.0.0')),
    __APP_DESCRIPTION__: JSON.stringify(String(pkg.description ?? '')),
    __APP_COMMIT__: JSON.stringify(readGitCommit()),
    __APP_BUILD_DATE__: JSON.stringify(new Date().toISOString().slice(0, 10)),
    __TAURI_VERSION__: JSON.stringify(tauriDep)
  }
}
