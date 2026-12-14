import { useState, useEffect } from 'react'
import { getCurrentWindow } from '@tauri-apps/api/window'

import { WindowActionButton } from '#/components/WindowActionButton'

const currentWindow = getCurrentWindow()

export function WindowControls() {
  const [isMaximized, setIsMaximized] = useState(false)
  const [isFullscreen, setIsFullscreen] = useState(false)

  async function syncMaximizedState() {
    try {
      const isMaximized = await currentWindow.isMaximized()
      setIsMaximized(isMaximized)
    } catch (error) {
      console.error(error)
    }
  }

  async function runWindowAction(action: () => Promise<void>) {
    try {
      await action()
    } catch (error) {
      console.error(error)
    }
  }

  async function minimizeWindow() {
    return runWindowAction(() => currentWindow.minimize())
  }

  async function toggleMaximizeWindow() {
    return runWindowAction(async () => {
      await currentWindow.toggleMaximize()
      await syncMaximizedState()
    })
  }

  async function closeWindow() {
    return runWindowAction(() => currentWindow.close())
  }

  useEffect(() => {
    let disposed = false
    let unlisten: (() => void) | undefined
    let rafId: number | null = null

    async function syncWindowFlags() {
      try {
        const [maximized, fullscreen] = await Promise.all([
          currentWindow.isMaximized(),
          currentWindow.isFullscreen()
        ])
        if (disposed) return
        setIsMaximized(maximized)
        setIsFullscreen(fullscreen)
      } catch (error) {
        if (!disposed) console.error(error)
      }
    }

    function scheduleSync() {
      if (disposed || rafId !== null) return
      rafId = window.requestAnimationFrame(() => {
        rafId = null
        void syncWindowFlags()
      })
    }

    async function setup() {
      const fn = await currentWindow.listen('tauri://resize', scheduleSync)
      if (disposed) {
        fn()
        return
      }
      unlisten = fn
      await syncWindowFlags()
    }

    setup().catch(console.error)

    return () => {
      disposed = true
      if (rafId !== null) window.cancelAnimationFrame(rafId)
      unlisten?.()
    }
  }, [])

  if (isFullscreen) return null

  return (
    <div className="flex h-full items-stretch">
      <WindowActionButton
        variant="minimize"
        onClick={() => {
          minimizeWindow().catch(console.error)
        }}
      />

      <WindowActionButton
        variant="maximize"
        isMaximized={isMaximized}
        onClick={() => {
          toggleMaximizeWindow().catch(console.error)
        }}
      />

      <WindowActionButton
        variant="close"
        onClick={() => {
          closeWindow().catch(console.error)
        }}
      />
    </div>
  )
}
