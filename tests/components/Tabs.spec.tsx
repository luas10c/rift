import { render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { Tabs } from '#/components/Tabs'

function renderTabs(value: string) {
  return render(
    <Tabs.Root value={value}>
      <Tabs.List>
        <Tabs.Item value="one">One</Tabs.Item>
        <Tabs.Item value="two">Two</Tabs.Item>
        <Tabs.Indicator />
      </Tabs.List>
      <Tabs.Panel value="one">First panel</Tabs.Panel>
      <Tabs.Panel value="two">Second panel</Tabs.Panel>
    </Tabs.Root>
  )
}

describe('Tabs.Indicator', () => {
  it('renders without transition until first positioned, then enables it', async () => {
    renderTabs('one')

    const indicator = screen.getByTestId('tab-indicator')
    expect(indicator.className).toContain('transition-none')
    expect(indicator.className).not.toContain('transition-all')

    await waitFor(() => {
      expect(indicator.className).toContain('transition-all')
    })
  })

  it('keeps transition enabled after the initial positioning', async () => {
    const { rerender } = renderTabs('one')

    const indicator = screen.getByTestId('tab-indicator')
    await waitFor(() => {
      expect(indicator.className).toContain('transition-all')
    })

    rerender(
      <Tabs.Root value="two">
        <Tabs.List>
          <Tabs.Item value="one">One</Tabs.Item>
          <Tabs.Item value="two">Two</Tabs.Item>
          <Tabs.Indicator />
        </Tabs.List>
        <Tabs.Panel value="one">First panel</Tabs.Panel>
        <Tabs.Panel value="two">Second panel</Tabs.Panel>
      </Tabs.Root>
    )

    expect(screen.getByTestId('tab-indicator').className).toContain('transition-all')
    expect(screen.getByText('Second panel')).toBeInTheDocument()
  })
})
