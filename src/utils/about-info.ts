export type AboutInfo = {
  appName: string
  version: string
  commit: string
  date: string
  tauri: string
  os: string
  webview: string
  description?: string
}

export function getAboutInfo(): AboutInfo {
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : ''
  const platform = typeof navigator !== 'undefined' ? navigator.platform : ''
  return {
    appName: typeof __APP_NAME__ !== 'undefined' ? __APP_NAME__ : 'Rift',
    version: typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '0.0.0',
    commit: typeof __APP_COMMIT__ !== 'undefined' ? __APP_COMMIT__ : 'unknown',
    date: typeof __APP_BUILD_DATE__ !== 'undefined' ? __APP_BUILD_DATE__ : new Date().toISOString().slice(0, 10),
    tauri: typeof __TAURI_VERSION__ !== 'undefined' ? __TAURI_VERSION__ : '1.x',
    os: platform || 'Linux',
    webview: ua || 'WebKit',
    description: typeof __APP_DESCRIPTION__ !== 'undefined' ? __APP_DESCRIPTION__ : undefined
  }
}

export function formatAboutCopyText(info: AboutInfo): string {
  return [
    `${info.appName} ${info.version}`,
    `Commit: ${info.commit}`,
    `Date: ${info.date}`,
    `Tauri: ${info.tauri}`,
    `OS: ${info.os}`,
    `Webview: ${info.webview}`
  ].join('\n')
}
