import { stubScrollIntoView } from '../fixtures/dom'
// @vitest-environment jsdom
import { act, createElement, Fragment } from 'react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { AppState } from '../../src/shared/types'
import App from '../../src/renderer/src/App'
import { CommandPalette } from '../../src/renderer/src/components/CommandPalette'
import { Board } from '../../src/renderer/src/components/Board'
import { SettingsPanel } from '../../src/renderer/src/components/SettingsPanel'
import { ChangelogPanel } from '../../src/renderer/src/components/ChangelogPanel'
import { TitleBar } from '../../src/renderer/src/components/TitleBar'
import { titleSpacerWidth } from '../../src/renderer/src/rail-width'
import { defaultState } from '../../src/main/store'
import { useMoly } from '../../src/renderer/src/store'
import { sessionOf, taskOf } from '../fixtures/session'
import { render, button, mockMoly, click, change } from '../fixtures/dom'
import { t } from '../../src/renderer/src/strings/t'

function addProject(state: AppState): void {
  state.projects.push({
    id: 'project',
    spaceId: state.spaces[0].id,
    name: 'Repo',
    slug: 'repo',
    repoPath: '/repo',
    secrets: [],
    overrides: {}
  })
}

beforeEach(() => {
  useMoly.setState(useMoly.getInitialState(), true)
  mockMoly({})
})
afterEach(() => {
  vi.restoreAllMocks()
})

it('keeps title bar controls without a tab strip', () => {
  const state = defaultState()
  state.settings.sidebarCollapsed = false
  const { container } = render(createElement(TitleBar, { state }))
  expect(container.querySelector('header.title-bar')).not.toBeNull()
  expect(container.querySelector('[role="tablist"]')).toBeNull()
  expect(container.querySelector('[role="tab"]')).toBeNull()
  expect(button(container, t('sidebar.collapse'))).toBeDefined()
})

it('opens search from the title-bar magnifier and Command-K, with the shortcut only in its tooltip', async () => {
  const state = defaultState()
  const { container } = render(createElement(TitleBar, { state }))
  const sidebarTitle = container.querySelector('header > div')
  if (!sidebarTitle) throw new Error('Missing sidebar title bar')
  const search = button(sidebarTitle, t('sidebar.search'))
  expect(search.querySelector('svg')).not.toBeNull()
  expect(search.textContent).toBe('')
  expect(search.title).toBe(t('shortcuts.nameKey', { name: t('sidebar.search'), key: '⌘K' }))
  await click(search)
  expect(useMoly.getState().paletteOpen).toBe(true)
  act(() => useMoly.setState({ paletteOpen: false }))
  render(createElement(App))
  act(() => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', metaKey: true })))
  expect(useMoly.getState().paletteOpen).toBe(true)
})

it('reserves Command-0 for Board outside dialogs', () => {
  mockMoly({ openSession: vi.fn(async () => {}), getOptions: vi.fn(async () => []) })
  render(createElement(App))
  act(() => useMoly.setState({ selectedSessionId: 'a' }))
  for (const key of ['2', '3', '4', '5', '6', '7', '8', '9']) {
    const event = new KeyboardEvent('keydown', { key, metaKey: true, cancelable: true })
    act(() => window.dispatchEvent(event))
    expect(event.defaultPrevented).toBe(false)
    expect(useMoly.getState().selectedSessionId).toBe('a')
  }
  const board = new KeyboardEvent('keydown', { key: '0', metaKey: true, cancelable: true })
  act(() => window.dispatchEvent(board))
  expect(board.defaultPrevented).toBe(true)
  expect(useMoly.getState().selectedSessionId).toBeNull()
})

it.each(['1', '2', '3', '4', '5', '6', '7', '8', '9'])(
  'keeps Command-%s for Needs you inside the palette',
  async (key) => {
    const state = defaultState()
    state.projects = [
      {
        id: 'project',
        spaceId: state.spaces[0].id,
        name: 'Project',
        slug: 'project',
        repoPath: '/repo',
        secrets: [],
        overrides: {}
      }
    ]
    state.sessions = Array.from({ length: 9 }, (_, index) =>
      sessionOf(String(index), { status: 'error' })
    )
    state.tasks = state.sessions.map(({ id }) => taskOf(id))
    const openSession = vi.fn(async () => {})
    mockMoly({
      openSession,
      getOptions: vi.fn(async () => []),
      getSessionIdentity: vi.fn(async () => null)
    })
    stubScrollIntoView()
    render(createElement(App))
    const { container } = render(createElement(CommandPalette, { state }))
    const dialog = container.querySelector('dialog')
    if (!dialog) throw new Error('Missing palette')
    await act(async () =>
      dialog.dispatchEvent(
        new KeyboardEvent('keydown', { key, metaKey: true, bubbles: true, cancelable: true })
      )
    )
    expect(openSession).toHaveBeenCalledWith(String(Number(key) - 1))
    expect(useMoly.getState().selectedSessionId).toBe(String(Number(key) - 1))
  }
)

it.each([
  ['mac', { metaKey: true }, '⌘1'],
  ['windows', { ctrlKey: true }, 'Ctrl+1']
] as const)(
  'on %s the palette opens a Needs you row with its modifier and shows it',
  async (platform, held, hint) => {
    const state = defaultState()
    addProject(state)
    state.sessions = [sessionOf('first', { status: 'error' })]
    state.tasks = [taskOf('first')]
    const openSession = vi.fn(async () => {})
    mockMoly({
      platform,
      openSession,
      getOptions: vi.fn(async () => []),
      getSessionIdentity: vi.fn(async () => null)
    })
    stubScrollIntoView()
    useMoly.setState({ state })
    const { container } = render(createElement(CommandPalette, { state }))
    const dialog = container.querySelector('dialog')
    if (!dialog) throw new Error('Missing palette')
    expect(dialog.querySelector('.num')?.textContent).toBe(hint)
    await act(async () =>
      dialog.dispatchEvent(
        new KeyboardEvent('keydown', { key: '1', ...held, bubbles: true, cancelable: true })
      )
    )
    expect(openSession).toHaveBeenCalledWith('first')
  }
)

it.each([false, true])('names first run and Board in the title row (rail: %s)', async (rail) => {
  const state = defaultState()
  state.settings.sidebarCollapsed = rail
  mockMoly({})
  const { container, rerender } = render(createElement(TitleBar, { state }))
  expect(container.querySelector('.title-bar h1')?.textContent).toBe(t('board.title'))
  addProject(state)
  mockMoly({})
  rerender(createElement(TitleBar, { state: { ...state } }))
  expect(container.querySelector('.title-bar h1')?.textContent).toBe(t('board.title'))
  expect(container.querySelectorAll('.lucide-search')).toHaveLength(1)
  await click(button(container, t(rail ? 'board.search' : 'sidebar.search')))
  expect(useMoly.getState().paletteOpen).toBe(true)
})

it('keeps the session title, worktree name and header controls in one title row', async () => {
  const state = defaultState()
  state.tasks = [taskOf('task', { title: 'Export reports' })]
  state.sessions = [sessionOf('s', { taskId: 'task' })]
  mockMoly({})
  useMoly.setState({ state, selectedSessionId: 's' })
  const { container } = render(createElement(TitleBar, { state }))
  expect(container.querySelector('.title-bar h1')?.textContent).toBe('New session')
  expect(container.querySelector('.title-bar h1 .agent-logo')?.getAttribute('aria-label')).toBe(
    'Claude'
  )
  expect(container.querySelector('.title-bar h1 button.session-name')).not.toBeNull()
  expect(container.textContent).toContain('Export reports')
  expect(container.querySelector('[role="dialog"]')).toBeNull()
  expect(container.querySelector(`[aria-label="${t('preview.title')}"]`)).not.toBeNull()
  expect(container.querySelector('[aria-label="Session actions"]')).toBeNull()
  expect(container.textContent).not.toContain('Stop session')
  expect(container.textContent).not.toContain(t('header.restart'))
})

it('titles the Board with its page and space filter', () => {
  const state = defaultState()
  addProject(state)
  state.spaces.push({ ...state.spaces[0], id: 'second', name: 'Second' })
  mockMoly({})
  const { container } = render(createElement(TitleBar, { state }))
  expect(container.querySelector('h1')?.textContent).toBe(t('board.title'))
  expect(container.querySelector('h1 + span')?.textContent).toBe(`·${t('boardMenu.now')}`)
  act(() => useMoly.setState({ boardView: { page: 'idle', spaceId: 'second' } }))
  expect(container.querySelector('h1 + span')?.textContent).toBe(`·${t('boardMenu.idle')}·Second`)
  act(() => useMoly.setState({ boardView: { page: 'accounts', spaceId: 'second' } }))
  expect(container.querySelector('h1 + span')?.textContent).toBe(`·${t('boardMenu.accounts')}`)
  expect(container.querySelector('[role="group"]')).toBeNull()
  const board = render(createElement(Board, { state }))
  expect(board.container.querySelector('.toolbar')).toBeNull()
})

it('shows the session name without the linked ticket', async () => {
  const state = defaultState()
  addProject(state)
  state.tasks = [
    taskOf('task', {
      ticket: {
        provider: 'github',
        id: '#12',
        title: 'Export',
        url: 'https://github.com/example/repo/issues/12'
      }
    })
  ]
  state.sessions = [sessionOf('s', { taskId: 'task', status: 'running' })]
  mockMoly({})
  useMoly.setState({ state, selectedSessionId: 's' })
  const { container } = render(createElement(TitleBar, { state }))
  expect(container.querySelector('h1')?.textContent).toBe('New session')
  expect(container.textContent).not.toContain('#12')
  expect(container.querySelector('[role=dialog]')).toBeNull()
})

it.each([false, true])(
  'keeps Settings and Changelog in the title row without New task (rail: %s)',
  async (rail) => {
    const state = defaultState()
    addProject(state)
    state.settings.sidebarCollapsed = rail
    mockMoly({})
    state.spaces.push({ ...state.spaces[0], id: 'second', name: 'Second' })
    state.tasks = [taskOf('task')]
    state.sessions = [sessionOf('s', { taskId: 'task' })]
    mockMoly({
      listPlugins: vi.fn(async () => []),
      checkAccounts: vi.fn(async () => {}),
      getAbout: vi.fn(async () => ({ version: '0.1.0', builtAt: '2026-11-08', changelog: '' }))
    })
    useMoly.setState({ state, selectedSessionId: 's', settingsView: 'general' })
    const screen = (changelog = false): React.ReactElement =>
      createElement(
        Fragment,
        null,
        createElement(TitleBar, { state }),
        changelog ? createElement(ChangelogPanel) : createElement(SettingsPanel, { state })
      )
    const { container, rerender } = render(screen())
    for (const [settingsSpaceId, settingsProjectId, title] of [
      [null, null, t('settings.general')],
      ['second', null, t('settings.scopeTitle', { name: 'Second' })],
      [null, 'project', t('settings.scopeTitle', { name: 'Repo' })],
      [null, 'missing', t('settings.general')]
    ]) {
      await act(async () => useMoly.setState({ settingsSpaceId, settingsProjectId }))
      expect(container.querySelectorAll('h1')).toHaveLength(1)
      const heading = container.querySelector('.title-bar h1')
      expect(heading?.textContent).toBe(title)
      expect(document.activeElement).toBe(heading)
      expect(container.querySelector('section[aria-label]')?.getAttribute('aria-label')).toBe(title)
    }
    await act(async () => useMoly.setState({ settingsView: 'changelog' }))
    rerender(screen(true))
    expect(container.querySelectorAll('h1')).toHaveLength(1)
    expect(container.querySelector('.title-bar h1')?.textContent).toBe(t('settings.changelog'))
    expect(document.activeElement).toBe(container.querySelector('.title-bar h1'))
    expect(container.textContent).not.toContain(t('board.newTask'))
  }
)

it('the palette finds an archived session and opens it through the restoring openSession path', async () => {
  const state = defaultState()
  addProject(state)
  state.tasks = [taskOf('task', { title: 'Archived work' })]
  state.sessions = [sessionOf('s', { taskId: 'task', archivedAt: '2026-11-10T12:00:00Z' })]
  useMoly.setState({ state })
  const openSession = vi.fn(async () => {})
  mockMoly({
    openSession,
    getOptions: vi.fn(async () => []),
    getSessionIdentity: vi.fn(async () => null)
  })
  stubScrollIntoView()
  const { container } = render(createElement(CommandPalette, { state }))
  const input = container.querySelector('input')
  if (!input) throw new Error('Missing search')
  await change(input, 'Archived work')
  expect(container.querySelector('li svg.lucide-archive')?.parentElement?.textContent).toBe(
    t('palette.archived')
  )
  const row = container.querySelector('li svg.lucide-archive')?.closest('li')
  expect([...(row?.querySelectorAll('strong') ?? [])].map((bold) => bold.textContent)).toEqual([
    'Archived',
    'work'
  ])
  expect(row?.querySelector('.italic')?.textContent).toBe(t('palette.untitled'))
  await click(
    button(
      container,
      `${t('palette.untitled')} · Claude · Archived work · ${t('palette.archived')}`
    )
  )
  expect(openSession).toHaveBeenCalledExactlyOnceWith('s')
  expect(useMoly.getState().selectedSessionId).toBe('s')
})

it.each(['palette', 'Idle'])('%s task clicks reopen the last opened session', async (surface) => {
  const state = defaultState()
  addProject(state)
  state.tasks = [taskOf('task', { title: 'Saved task' })]
  state.sessions = [
    sessionOf('first', { taskId: 'task', lastActiveAt: '2020-01-01' }),
    sessionOf('last', { taskId: 'task', lastActiveAt: '2020-01-01' })
  ]
  const openSession = vi.fn(async () => {})
  mockMoly({
    openSession,
    getOptions: async () => [],
    getSessionIdentity: async () => null
  })
  stubScrollIntoView()
  state.settings.openedSessions = ['last', 'first']
  useMoly.setState({ state, boardView: { page: 'idle', spaceId: null } })
  const { container } = render(
    createElement(surface === 'palette' ? CommandPalette : Board, { state })
  )
  if (surface === 'palette') {
    const input = container.querySelector('input')
    if (!input) throw new Error('Missing search')
    await change(input, 'Saved task')
    await click(button(container, 'Saved task'))
  } else await click(button(container, t('idle.open')))
  expect(openSession).toHaveBeenCalledExactlyOnceWith('last')
})

it('keeps one sidebar toggle in place, naming what it does next', async () => {
  const state = defaultState()
  state.settings.sidebarCollapsed = false
  const updateSettings = vi.fn(async () => state.settings)
  mockMoly({ updateSettings })
  useMoly.setState({ state })
  const { container, rerender } = render(createElement(TitleBar, { state }))
  const toggle = button(container, t('sidebar.collapse'))
  const { left } = toggle.style
  const collapsed = structuredClone(state)
  collapsed.settings.sidebarCollapsed = true
  useMoly.setState({ state: collapsed })
  rerender(createElement(TitleBar, { state: collapsed }))
  expect(button(container, t('sidebar.expand'))).toBe(toggle)
  expect(toggle.style.left).toBe(left)
  await click(toggle)
  expect(updateSettings).toHaveBeenCalledWith({ sidebarCollapsed: false })
})

it('sizes the title bar spacer to the rail, and removes it in full screen', () => {
  const state = defaultState()
  state.settings.sidebarCollapsed = true
  const { container } = render(createElement(TitleBar, { state }))
  const spacer = (): HTMLElement | null => container.querySelector<HTMLElement>('header > div')
  expect(spacer()?.style.width).toBe(`${titleSpacerWidth(false, 'mac')}px`)
  act(() => useMoly.setState({ fullScreen: true }))
  expect(spacer()?.style.width).toBe('0px')
  act(() => useMoly.setState({ fullScreen: false }))
  expect(spacer()?.style.width).toBe(`${titleSpacerWidth(false, 'mac')}px`)
})

it('the palette space row switches to the space and opens its session', async () => {
  const state = defaultState()
  state.spaces[0].hidden = false
  state.spaces[0].name = 'Personal'
  addProject(state)
  state.tasks = [taskOf('task')]
  state.sessions = [sessionOf('s', { taskId: 'task' })]
  useMoly.setState({ state, paletteOpen: true })
  const openSession = vi.fn(async () => {})
  mockMoly({
    openSession,
    getOptions: vi.fn(async () => []),
    getSessionIdentity: vi.fn(async () => null)
  })
  stubScrollIntoView()
  const { container } = render(createElement(CommandPalette, { state }))
  const input = container.querySelector('input')
  if (!input) throw new Error('Missing search')
  await change(input, 'Personal')
  await click(button(container, 'Personal'))
  expect(useMoly.getState().selectedSpaceId).toBe(state.spaces[0].id)
  expect(useMoly.getState().selectedSessionId).toBe('s')
  expect(useMoly.getState().paletteOpen).toBe(false)
  expect(openSession).toHaveBeenCalledExactlyOnceWith('s')
})

it('shows the current search binding in the Board title and updates it live', () => {
  const state = defaultState()
  state.settings.sidebarCollapsed = true
  state.settings.shortcuts.palette = 'Control+arrowleft'
  const { container, rerender } = render(createElement(TitleBar, { state }))
  expect(button(container, t('board.search')).querySelector('kbd')?.textContent).toBe('⌃←')
  expect(button(container, t('board.search')).getAttribute('aria-keyshortcuts')).toBe(
    'Control+arrowleft'
  )
  state.settings.shortcuts.palette = 'Meta+space'
  rerender(createElement(TitleBar, { state: { ...state } }))
  expect(button(container, t('board.search')).querySelector('kbd')?.textContent).toBe('⌘Space')
})
