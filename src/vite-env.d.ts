/// <reference types="vite/client" />

declare module '*.toml?raw' {
  const content: string
  export default content
}

declare const __APP_NAME__: string
declare const __APP_VERSION__: string
declare const __APP_DESCRIPTION__: string
declare const __APP_COMMIT__: string
declare const __APP_BUILD_DATE__: string
declare const __TAURI_VERSION__: string
