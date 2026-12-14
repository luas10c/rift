import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

import { ActivityBar } from '#/components/ActivityBar'

describe('ActivityBar', () => {
  it('navigates to /settings when clicking Configurações in the manage menu without onOpenSettings', async () => {
    const user = userEvent.setup()
    const onNavigate = vi.fn()

    render(<ActivityBar currentPath="/" onNavigate={onNavigate} />)

    await user.click(screen.getByRole('button', { name: /Gerenciar|Manage/i }))
    await user.click(await screen.findByRole('menuitem', { name: /Configurações|Settings/i }))

    expect(onNavigate).toHaveBeenCalledWith('/settings')
  })

  it('prefers onOpenSettings when provided', async () => {
    const user = userEvent.setup()
    const onNavigate = vi.fn()
    const onOpenSettings = vi.fn()

    render(<ActivityBar currentPath="/" onNavigate={onNavigate} onOpenSettings={onOpenSettings} />)

    await user.click(screen.getByRole('button', { name: /Gerenciar|Manage/i }))
    await user.click(await screen.findByRole('menuitem', { name: /Configurações|Settings/i }))

    expect(onOpenSettings).toHaveBeenCalledTimes(1)
    expect(onNavigate).not.toHaveBeenCalled()
  })

  it('calls onOpenThemes when clicking Temas de Cores in the manage menu', async () => {
    const user = userEvent.setup()
    const onOpenThemes = vi.fn()

    render(<ActivityBar currentPath="/" onOpenThemes={onOpenThemes} />)

    await user.click(screen.getByRole('button', { name: /Gerenciar|Manage/i }))
    await user.click(await screen.findByRole('menuitem', { name: /Temas de Cores|Color Themes/i }))

    expect(onOpenThemes).toHaveBeenCalledTimes(1)
  })

  it('navigates to /history when clicking the History button', async () => {
    const user = userEvent.setup()
    const onNavigate = vi.fn()

    render(<ActivityBar currentPath="/" onNavigate={onNavigate} />)

    await user.click(screen.getByRole('button', { name: /Histórico de Queries|Query History|Historial de consultas|История запросов/i }))

    expect(onNavigate).toHaveBeenCalledWith('/history')
  })

  it('orders items, creatures, quests, gameobjects below explorer and extensions below history', async () => {
    const user = userEvent.setup()
    const onNavigate = vi.fn()

    render(<ActivityBar currentPath="/" onNavigate={onNavigate} />)

    const toolbar = screen.getByRole('toolbar')
    const navButtons = within(toolbar).getAllByRole('button')
    const labels = navButtons.map((btn) => btn.getAttribute('aria-label') ?? '')

    const explorerIdx = labels.findIndex((l) => /Explorador|Explorer/i.test(l))
    const itemsIdx = labels.findIndex((l) => /Itens|Items/i.test(l))
    const creaturesIdx = labels.findIndex((l) => /Criaturas|Creatures/i.test(l))
    const questsIdx = labels.findIndex((l) => /Quests|Misiones/i.test(l))
    const gameobjectsIdx = labels.findIndex((l) => /GameObjects/i.test(l))
    const smartaiIdx = labels.findIndex((l) => /SmartAI/i.test(l))
    const historyIdx = labels.findIndex((l) => /Histórico|History/i.test(l))
    const extensionsIdx = labels.findIndex((l) => /Extensões|Extensions/i.test(l))

    expect(explorerIdx).toBeGreaterThanOrEqual(0)
    expect(itemsIdx).toBe(explorerIdx + 1)
    expect(creaturesIdx).toBe(itemsIdx + 1)
    expect(questsIdx).toBe(creaturesIdx + 1)
    expect(gameobjectsIdx).toBe(questsIdx + 1)
    expect(smartaiIdx).toBe(gameobjectsIdx + 1)
    expect(historyIdx).toBeGreaterThan(smartaiIdx)
    expect(extensionsIdx).toBe(historyIdx + 1)

    await user.click(navButtons[itemsIdx])
    await user.click(navButtons[creaturesIdx])
    await user.click(navButtons[questsIdx])
    await user.click(navButtons[gameobjectsIdx])
    await user.click(navButtons[smartaiIdx])
    await user.click(navButtons[extensionsIdx])

    expect(onNavigate.mock.calls.map((c) => c[0])).toEqual([
      '/items',
      '/creatures',
      '/quests',
      '/gameobjects',
      '/smartai',
      '/extensions'
    ])
  })

  it('never renders a Connections button in Workspace ActivityBar', () => {
    render(<ActivityBar currentPath="/" />)
    expect(
      screen.queryByRole('button', { name: /Conexões|Connections/i })
    ).not.toBeInTheDocument()
  })

  it('renders Check for Updates and omits Quit, Fullscreen, About Rift, and trailing separator from the manage menu', async () => {
    const user = userEvent.setup()
    const onCheckForUpdates = vi.fn()

    render(<ActivityBar currentPath="/" onCheckForUpdates={onCheckForUpdates} />)

    await user.click(screen.getByRole('button', { name: /Gerenciar|Manage/i }))
    const menu = await screen.findByRole('menu')
    const menuItems = within(menu).getAllByRole('menuitem')

    expect(menuItems).toHaveLength(5)
    expect(within(menu).queryByRole('menuitem', { name: /Tela Cheia|Fullscreen/i })).not.toBeInTheDocument()
    expect(within(menu).queryByRole('menuitem', { name: /Sair|Quit|Exit/i })).not.toBeInTheDocument()
    expect(within(menu).queryByRole('menuitem', { name: /Sobre o|About/i })).not.toBeInTheDocument()
    expect(within(menu).getAllByRole('separator')).toHaveLength(2)

    await user.click(
      within(menu).getByRole('menuitem', { name: /Verificar atualizações\.\.\.|Check for Updates\.\.\./i })
    )
    expect(onCheckForUpdates).toHaveBeenCalledTimes(1)
  })
})
