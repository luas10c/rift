import './globals.css'

import { RouterProvider } from '@tanstack/react-router'
import { HotkeysProvider, type CustomHotkeys } from '@tanstack/react-hotkeys'
import { LazyMotion, MotionConfig, domAnimation } from 'motion/react'
import { useEffect, useRef, useState } from 'react'

import { loadCustomHotkeys, saveCustomHotkeys } from '#/bridge/keybindings'
import { ContextMenu, ContextMenuContent } from '#/components/ContextMenu'
import { appHotkeys } from '#/hotkeys'
import { router } from './router'

export function App() {
  const [customHotkeys, setCustomHotkeys] = useState<CustomHotkeys>({})
  const customHotkeysDirtyRef = useRef(false)

  useEffect(() => {
    let active = true
    void loadCustomHotkeys().then((loaded) => {
      if (active && !customHotkeysDirtyRef.current && Object.keys(loaded).length > 0) {
        setCustomHotkeys(loaded)
      }
    })
    return () => {
      active = false
    }
  }, [])

  return (
    <MotionConfig reducedMotion="user">
      <HotkeysProvider
        appHotkeys={appHotkeys}
        customHotkeys={customHotkeys}
        onCustomHotkeysChange={(next) => {
          customHotkeysDirtyRef.current = true
          setCustomHotkeys(next)
          void saveCustomHotkeys(next)
        }}
      >
        <LazyMotion features={domAnimation} strict>
          <ContextMenu global>
            <ContextMenuContent />
          </ContextMenu>
          <RouterProvider router={router} />
        </LazyMotion>
      </HotkeysProvider>
    </MotionConfig>
  )
}
