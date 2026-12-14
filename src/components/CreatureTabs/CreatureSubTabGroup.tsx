import { useState, type ReactNode } from 'react'

import { Tabs } from '#/components/Tabs'

export interface CreatureSubTabItem {
  value: string
  label: string
  content: ReactNode
}

export function CreatureSubTabGroup({
  defaultTab,
  items
}: {
  defaultTab: string
  items: ReadonlyArray<CreatureSubTabItem>
}) {
  const [subTab, setSubTab] = useState(defaultTab)

  return (
    <Tabs.Root value={subTab} onValueChange={setSubTab} className="flex flex-col">
      <Tabs.List variant="line" className="border-b border-[color-mix(in_srgb,var(--input-border-color)_55%,transparent)] px-4">
        {items.map((item) => (
          <Tabs.Item
            key={item.value}
            value={item.value}
            className="h-10 shrink-0 px-4 text-body data-[state=active]:text-accent"
          >
            {item.label}
          </Tabs.Item>
        ))}
        <Tabs.Indicator variant="bottom" thickness={2} className="overflow-hidden rounded-t-full" />
      </Tabs.List>
      {items.map((item) => (
        <Tabs.Panel key={item.value} value={item.value} keepMounted className="mt-0">
          {item.content}
        </Tabs.Panel>
      ))}
    </Tabs.Root>
  )
}
