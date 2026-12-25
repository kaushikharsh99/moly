// @vitest-environment jsdom
import { act, createElement } from 'react'
import { beforeEach, expect, it, vi } from 'vitest'
import { defaultState } from '../../src/main/store'
import { addProject, createSpace } from '../../src/main/spaces'
import { Sidebar } from '../../src/renderer/src/components/Sidebar'
import * as navigation from '../../src/renderer/src/space-navigation'
import { selectSpace, useMoly } from '../../src/renderer/src/store'
import { t } from '../../src/renderer/src/strings/t'
import {
  button,
  click,
  render,
  mockMoly,
  stubResizeObserver,
  stubScrollIntoView
} from '../fixtures/dom'
import { sessionOf, taskOf } from '../fixtures/session'

const initial = useMoly.getState()
beforeEach(() => {
  useMoly.setState(initial, true)
  stubResizeObserver()
  stubScrollIntoView()
})
type Setup = ReturnType<typeof render> & {
  state: ReturnType<typeof defaultState>
  other: ReturnType<typeof createSpace>
}
function setup(collapsed = false): Setup {
  const state = defaultState()
  state.settings.sidebarCollapsed = collapsed
  const other = createSpace(state, 'Work', { icon: 'paw', color: 8 })
  const own = addProject(state, '/own', state.spaces[0].id)
  const away = addProject(state, '/away', other.id)
  state.tasks = [
    taskOf('own-task', { projectId: own.id }),
    taskOf('away-task', { projectId: away.id })
  ]
  state.sessions = [
    sessionOf('own-session', { taskId: 'own-task' }),
    sessionOf('away-session', { taskId: 'away-task', status: 'error' })
  ]
  useMoly.setState({ state })
  mockMoly({})
  return { state, other, ...render(createElement(Sidebar, { state })) }
}

function spaceTabs(container: ParentNode): ParentNode {
  const tabs = container.querySelector('.space-tabs')
  if (!tabs) throw new Error('Missing space tabs')
  return tabs
}

it('orders Board, divider, colored space icons and create, with no search, switcher or marks', async () => {
  const { container, state } = setup()
  act(() => useMoly.setState({ emptySpaceId: state.spaces[0].id }))
  const row = container.querySelector('.space-tabs')
  expect(
    [...(row?.querySelectorAll('button') ?? [])].map((item) => item.getAttribute('aria-label'))
  ).toEqual([
    t('sidebar.placeNeedsYou', { name: t('sidebar.boardAll') }),
    'Default',
    t('sidebar.placeNeedsYou', { name: 'Work' }),
    t('sidebar.createSpace')
  ])
  expect(row?.children[1].getAttribute('role')).toBe('separator')
  expect(
    button(container, t('sidebar.placeNeedsYou', { name: 'Work' })).querySelector<HTMLElement>(
      '[data-space-icon="paw"]'
    )?.style.color
  ).toContain('--space-8')
  expect(container.querySelector('.sidebar-search, .space-switcher, .space-mark')).toBeNull()
  expect(container.querySelectorAll('[data-space-icon]')).toHaveLength(2)
  expect(button(container, 'Limits · all accounts have room')).toBeTruthy()
  const footer = button(container, t('settings.title')).parentElement
  expect([...(footer?.querySelectorAll('button') ?? [])].map((item) => item.title)).toEqual([
    t('sidebar.work'),
    t('config.title'),
    t('settings.title'),
    'Limits · all accounts have room'
  ])
  await click(button(container, t('sidebar.createSpace')))
  expect(container.querySelector('dialog')).not.toBeNull()
})

it('highlights only the active place and supplies hover names', async () => {
  const { container } = setup()
  mockMoly({ openSession: async () => {}, getOptions: async () => [] })
  expect(
    button(container, t('sidebar.placeNeedsYou', { name: t('sidebar.boardAll') })).getAttribute(
      'aria-current'
    )
  ).toBe('page')
  expect(container.querySelector('h2')?.textContent).toBe(t('boardMenu.filter'))
  await click(button(container, t('sidebar.placeNeedsYou', { name: 'Work' })))
  expect(
    button(container, t('sidebar.placeNeedsYou', { name: 'Work' })).classList.contains(
      'is-selected'
    )
  ).toBe(true)
  expect(container.querySelectorAll('.space-tab.is-selected')).toHaveLength(1)
  expect(button(container, t('sidebar.placeNeedsYou', { name: 'Work' })).title).toBe('Work · ⌘2')
  expect(button(spaceTabs(container), 'Default').title).toBe('Default · ⌘1')
  expect(container.querySelector('h2')?.textContent).toBe('Work')
  expect(container.querySelector('[data-sidebar-id="away-session"]')).not.toBeNull()
  expect(container.querySelector('[data-sidebar-id="own-session"]')).toBeNull()
})

it('marks Board and the space needing attention, and clears both when resolved', () => {
  const { container, state, rerender } = setup()
  expect(
    button(container, t('sidebar.placeNeedsYou', { name: t('sidebar.boardAll') })).querySelector(
      '.space-attention'
    )
  ).not.toBeNull()
  expect(
    button(container, t('sidebar.placeNeedsYou', { name: 'Work' })).querySelector(
      '.space-attention'
    )
  ).not.toBeNull()
  expect(button(spaceTabs(container), 'Default').querySelector('.space-attention')).toBeNull()
  state.sessions[1].status = 'idle'
  rerender(createElement(Sidebar, { state: structuredClone(state) }))
  expect(container.querySelector('.space-attention')).toBeNull()
  act(() =>
    useMoly.setState({
      requests: [
        {
          type: 'permission-request',
          askedAt: '2026-01-01T00:00:00.000Z',
          toolKind: null,
          acpSessionId: 'root',
          sessionId: 'own-session',
          requestId: 'request',
          title: 'Permission',
          options: []
        }
      ]
    })
  )
  expect(
    button(container, t('sidebar.placeNeedsYou', { name: t('sidebar.boardAll') })).querySelector(
      '.space-attention'
    )
  ).not.toBeNull()
  expect(
    button(container, t('sidebar.placeNeedsYou', { name: 'Default' })).querySelector(
      '.space-attention'
    )
  ).not.toBeNull()
  expect(button(spaceTabs(container), 'Work').querySelector('.space-attention')).toBeNull()
})

it('opens edit and scoped settings from a clicked or right-clicked space heading', async () => {
  const { container, other } = setup()
  mockMoly({ openSession: async () => {}, getOptions: async () => [] })
  await click(button(container, t('sidebar.placeNeedsYou', { name: 'Work' })))
  const heading = button(container, t('space.menu', { name: 'Work' }))
  heading.focus()
  expect(document.activeElement).toBe(heading)
  await click(heading)
  const rename = button(container, t('space.rename'))
  rename.focus()
  expect(document.activeElement).toBe(rename)
  expect(container.querySelector('[role="menu"] [role="separator"]')).not.toBeNull()
  expect(button(container, t('delete.spaceButton')).querySelector('svg')).not.toBeNull()
  act(() => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })))
  expect(container.querySelector('[role="menu"]')).toBeNull()
  expect(document.activeElement).toBe(heading)
  await click(heading)
  await click(button(container, t('space.rename')))
  expect(container.querySelector('dialog')).not.toBeNull()
  await click(button(container, t('common.cancel')))
  act(() =>
    heading.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }))
  )
  await click(button(container.querySelector('[role="menu"]') as HTMLElement, t('settings.title')))
  expect(useMoly.getState()).toMatchObject({ settingsView: 'general', settingsSpaceId: other.id })
})

it('reveals the selected tile on selection, reorder and row resize, and disconnects observers', () => {
  const scroll = stubScrollIntoView()
  const observe = vi.fn()
  const disconnect = vi.fn()
  let resize = (): void => {}
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(callback: () => void) {
        resize = callback
      }
      observe = observe
      disconnect = disconnect
    }
  )
  const { container, state, rerender, unmount } = setup()
  const row = container.querySelector('.space-tabs')
  expect(observe).toHaveBeenLastCalledWith(row)
  expect(scroll.mock.contexts.at(-1)).toBe(container.querySelector('[aria-current="page"]'))
  act(() =>
    useMoly.setState({ selectedSpaceId: state.spaces[1].id, selectedSessionId: 'away-session' })
  )
  const selected = container.querySelector('[aria-current="page"]')
  expect(scroll.mock.contexts.at(-1)).toBe(selected)
  expect(scroll).toHaveBeenLastCalledWith({ block: 'nearest', inline: 'nearest' })
  scroll.mockClear()
  act(() => resize())
  expect(scroll.mock.contexts).toEqual([selected])
  state.spaces[1].sidebarOrder = -1
  rerender(createElement(Sidebar, { state: structuredClone(state) }))
  expect(scroll.mock.contexts.at(-1)).toBe(selected)
  expect(disconnect).toHaveBeenCalledTimes(2)
  unmount()
  expect(disconnect).toHaveBeenCalledTimes(3)
})

it('keeps the collapsed rail ordered Board, spaces, current projects', () => {
  const { container, state } = setup(true)
  const labels = [...container.querySelectorAll('button')].map((item) =>
    item.getAttribute('aria-label')
  )
  expect(labels.slice(0, 4)).toEqual([
    t('sidebar.placeNeedsYou', { name: t('sidebar.board') }),
    'Default',
    t('sidebar.placeNeedsYou', { name: 'Work' }),
    'own'
  ])
  expect(container.querySelector(`[data-sidebar-id="${state.projects[1].id}"]`)).toBeNull()
})

it('edits the open space from the pencil by its name, and offers its menu from its icon', async () => {
  const { container, other } = setup()
  mockMoly({ openSession: async () => {}, getOptions: async () => [] })
  act(() => selectSpace(other.id))
  await click(button(container, t('space.edit')))
  expect(container.querySelector<HTMLInputElement>('dialog input')?.value).toBe('Work')
  act(() => {
    container
      .querySelector('.space-tab [data-space-icon="paw"]')
      ?.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }))
  })
  expect(container.querySelector('[role="menu"]')?.textContent).toContain(t('space.rename'))
})

it('focuses the chat box on a click on a space tab, and leaves the keys to the menu on a right-click', async () => {
  const { container } = setup()
  mockMoly({ openSession: async () => {}, getOptions: async () => [] })
  const tab = button(container, 'Default')
  await click(tab)
  expect(useMoly.getState().composerFocusFor).toBe('own-session')
  act(() => {
    tab.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }))
  })
  expect(container.querySelector('[role="menu"]')).not.toBeNull()
  expect(useMoly.getState().composerFocusFor).toBeNull()
})

it('keeps Config and Settings at the bottom of the rail', () => {
  const { container } = setup(true)
  const config = button(container, t('config.title'))
  const settings = button(container, t('settings.title'))
  expect(config.parentElement).toBe(settings.parentElement)
  expect(
    [...(config.parentElement?.querySelectorAll('button') ?? [])].map((item) => item.title)
  ).toEqual([t('config.title'), 'Limits · all accounts have room', t('settings.title')])
})

it.each([false, true])(
  'opens existing usage data with both windows from the limits button (collapsed: %s)',
  async (collapsed) => {
    const state = defaultState()
    state.settings.sidebarCollapsed = collapsed
    state.aiAccounts.push({
      id: 'login',
      vendor: 'claude',
      label: 'Personal',
      email: null,
      configDir: '/login',
      createdAt: '2026-01-01'
    })
    state.spaces[0].identity.claudeAccountIds = ['login']
    useMoly.setState({
      state,
      emptySpaceId: state.spaces[0].id,
      limits: [
        {
          accountId: 'login',
          fiveHour: { usedPct: 110, resetsAt: null },
          weekly: { usedPct: 42, resetsAt: null },
          fetchedAt: '2026-01-01',
          source: 'oauth-usage',
          stale: false
        }
      ]
    })
    const { container } = render(createElement(Sidebar, { state }))
    await click(button(container, 'Limits · Claude blocked — no account left'))
    expect(
      [...container.querySelectorAll('[role="dialog"] [role="meter"]')].map((meter) => [
        meter.getAttribute('aria-label'),
        meter.getAttribute('aria-valuenow')
      ])
    ).toEqual([
      [
        t('limits.table.meter', {
          account: 'Personal',
          window: t('limits.shortWindow.fiveHour')
        }),
        '100'
      ],
      [
        t('limits.table.meter', { account: 'Personal', window: t('limits.shortWindow.weekly') }),
        '42'
      ]
    ])
  }
)

it('passes live session text when switching spaces', () => {
  const { other } = setup()
  const lastLine = { 'away-session': 'Stopped with an error' }
  const before = useMoly.getState().state
  const target = vi.spyOn(navigation, 'spaceSwitchTarget')
  mockMoly({ openSession: async () => {}, getOptions: async () => [] })
  try {
    act(() => {
      useMoly.setState({ lastLine })
      selectSpace(other.id)
    })
    expect(target).toHaveBeenCalledWith(before, [], other.id, {
      requests: [],
      quickReplies: {},
      lastLine,
      background: {},
      orchestrators: {}
    })
    expect(useMoly.getState().selectedSessionId).toBe('away-session')
  } finally {
    target.mockRestore()
  }
})

it.each([false, true])(
  'Board attention includes errors and permissions, but ignores archived sessions (collapsed: %s)',
  (collapsed) => {
    const { container, state, rerender } = setup(collapsed)
    const indicator = (): Element | null =>
      container.querySelector(collapsed ? '.badge' : '.space-tab .space-attention')
    expect(indicator()?.getAttribute('aria-hidden')).toBe('true')
    state.sessions[1].archivedAt = '2026-01-01'
    rerender(createElement(Sidebar, { state: structuredClone(state) }))
    expect(indicator()).toBeNull()
    act(() =>
      useMoly.setState({
        requests: [
          {
            type: 'permission-request',
            askedAt: '2026-01-01T00:00:00.000Z',
            toolKind: null,
            acpSessionId: 'root',
            sessionId: 'own-session',
            requestId: 'r',
            title: 'Permission',
            options: []
          }
        ]
      })
    )
    expect(indicator()).not.toBeNull()
    act(() => useMoly.setState({ requests: [] }))
    expect(indicator()).toBeNull()
  }
)

it('keeps the collapsed Board waiting count in its shortcut tooltip', () => {
  const { container } = setup(true)
  expect(button(container, t('sidebar.placeNeedsYou', { name: t('sidebar.board') })).title).toBe(
    `${t('sidebar.waiting', { count: 1 })} · ⌘0`
  )
})

it('uses sidebar props for tab bindings even when the store has older settings', () => {
  const { container, state, rerender } = setup()
  const updated = structuredClone(state)
  updated.settings.shortcuts.board = 'Control+b'
  updated.settings.shortcuts.space1 = 'Control+arrowleft'
  rerender(createElement(Sidebar, { state: updated }))
  expect(button(spaceTabs(container), 'Default').title).toBe('Default · ⌃←')
  expect(button(container, t('sidebar.placeNeedsYou', { name: t('sidebar.boardAll') })).title).toBe(
    `${t('sidebar.boardAll')} · ⌃B`
  )
})
