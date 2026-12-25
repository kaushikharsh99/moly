import { Board } from '../../src/renderer/src/components/Board'
import { taskOf } from '../fixtures/session'
// @vitest-environment jsdom
import { act, createElement, type ReactElement } from 'react'
import { beforeEach, expect, it, vi } from 'vitest'
import { defaultState } from '../../src/main/store'
import { sessionOf } from '../fixtures/session'
import { render, button, click, mockMoly, flush } from '../fixtures/dom'
import { LimitCard } from '../../src/renderer/src/components/LimitCard'
import { AccountsLink, SwitchAccountMenu } from '../../src/renderer/src/components/AccountSwitch'
import { useMoly } from '../../src/renderer/src/store'
import { CLAUDE_USAGE_URL } from '../../src/renderer/src/limits'
import { t } from '../../src/renderer/src/strings/t'
const state = defaultState()
const space = state.spaces[0]
const session = sessionOf('s', {
  accountId: 'a',
  limitHit: {
    limitId: 'a',
    at: '2030-01-01T00:00:00.000Z',
    window: 'fiveHour',
    resetsAt: '2026-11-08T14:00:00Z',
    estimated: false,
    error: 'limit'
  }
})
const api = {
  switchAccount: vi.fn(async () => ({ mode: 'load', sessionId: 's' })),
  resumeNow: vi.fn(async () => {}),
  updateSettings: vi.fn(async () => state),
  transferToVendor: vi.fn(async () => ({ session: sessionOf('next') })),
  openExternal: vi.fn(async () => {})
}
function menu(): ReactElement {
  const props = { session, space, className: 'btn', children: 'Switch account' }
  return createElement(SwitchAccountMenu, props)
}
const initial = useMoly.getState()
beforeEach(() => {
  vi.clearAllMocks()
  useMoly.setState(initial, true)
  state.projects = []
  state.tasks = []
  space.identity.claudeAccountIds = ['a', 'b', 'c']
  space.identity.grokAccountId = null
  state.aiAccounts = ['a', 'b', 'c'].map((id) => ({
    id,
    vendor: 'claude',
    label: id,
    configDir: `/accounts/${id}`,
    email: null,
    createdAt: ''
  }))
  useMoly.setState({
    state,
    limits: [
      {
        accountId: 'c',
        fiveHour: { usedPct: 100, resetsAt: null },
        weekly: null,
        stale: false,
        source: 'live-event',
        fetchedAt: ''
      }
    ]
  })
  mockMoly(api)
})
it('switches only to the selected usable alternate and disables exhausted accounts', async () => {
  const { container } = render(menu())
  await click(button(container, 'Switch account'))
  const items = container.querySelectorAll<HTMLButtonElement>('[role="menu"] button')
  expect(items).toHaveLength(2)
  expect(items[0].disabled).toBe(false)
  expect(items[1].disabled).toBe(true)
  await click(items[1])
  expect(api.switchAccount).not.toHaveBeenCalled()
  await click(items[0])
  expect(api.switchAccount).toHaveBeenCalledWith('s', 'b', false)
  expect(container.querySelector('[role="menu"]')).toBeNull()
})
it('routes retry, handoff and auto-continue to the existing APIs', async () => {
  const { container } = render(createElement(LimitCard, { session, space }))
  await click(button(container, t('limits.continue')))
  await click(button(container, 'Hand off to Codex'))
  await click(button(container, t('limits.autoContinue')))
  expect(api.resumeNow).toHaveBeenCalledWith('s')
  expect(api.transferToVendor).toHaveBeenCalledWith('s', 'codex')
  expect(api.updateSettings).toHaveBeenCalledWith({ switching: { autoContinueAtReset: false } })
})
it('opens Claude usage from a Claude limit card only', async () => {
  const { container } = render(createElement(LimitCard, { session, space }))
  await click(button(container, t('limits.openClaudeUsage')))
  expect(api.openExternal).toHaveBeenCalledExactlyOnceWith(CLAUDE_USAGE_URL)
  for (const agent of ['codex', 'grok'] as const) {
    const other = render(createElement(LimitCard, { session: { ...session, agent }, space }))
    expect(other.container.textContent).not.toContain(t('limits.openClaudeUsage'))
  }
})
it('removes popover listeners on unmount and reacts to store updates', async () => {
  const add = vi.spyOn(document, 'addEventListener')
  const remove = vi.spyOn(document, 'removeEventListener')
  const view = render(menu())
  await click(button(view.container, 'Switch account'))
  act(() => useMoly.setState({ limits: [] }))
  expect(
    [...view.container.querySelectorAll<HTMLButtonElement>('[role="menu"] button')].every(
      (item) => !item.disabled
    )
  ).toBe(true)
  const listeners = add.mock.calls.filter(([type]) => type === 'mousedown' || type === 'keydown')
  expect(listeners.map(([type]) => type)).toEqual(['mousedown', 'keydown'])
  view.unmount()
  for (const [type, listener] of listeners) expect(remove).toHaveBeenCalledWith(type, listener)
  add.mockRestore()
  remove.mockRestore()
})

it('a removing session on the Board offers no limit actions and shows the unfinished state', async () => {
  const next = defaultState()
  next.projects = [
    {
      id: 'project',
      spaceId: next.spaces[0].id,
      name: 'Repo',
      slug: 'repo',
      repoPath: '/repo',
      secrets: [],
      overrides: {}
    }
  ]
  next.tasks = [taskOf('task')]
  next.sessions = [
    {
      ...session,
      taskId: 'task',
      removing: true,
      status: 'error',
      context: { used: 90, size: 100 }
    }
  ]
  useMoly.setState({ state: next })
  const { container } = render(createElement(Board, { state: next }))
  await flush()
  expect(container.textContent).toContain(t('remove.unfinished'))
  expect(container.textContent).not.toContain(t('limits.continue'))
  expect(container.textContent).not.toContain(t('header.compact'))
})

it.each(['claude', 'codex'] as const)(
  'offers a visible route to space accounts for %s at or near the limit',
  async (agent) => {
    const limited = { ...session, agent, accountId: null }
    space.identity.claudeAccountIds = []
    space.identity.codexAccountIds = []
    const vendor = agent === 'claude' ? 'Claude' : 'Codex'
    const label = `Add a ${vendor} account to this space to switch`
    for (const component of [AccountsLink, LimitCard]) {
      const view = render(createElement(component, { session: limited, space }))
      if (component === LimitCard) {
        expect(button(view.container, t('limits.switch')).parentElement?.textContent).not.toContain(
          label
        )
      }
      await click(button(view.container, label))
      expect(useMoly.getState()).toMatchObject({
        settingsView: 'general',
        settingsSpaceId: space.id,
        settingsProjectId: null,
        settingsFocus: 'identity'
      })
      view.unmount()
    }
    const idle = { ...limited, limitHit: null }
    for (const usedPct of [90, 98, 100]) {
      act(() =>
        useMoly.setState({
          limits: [
            {
              accountId: `default:${agent}`,
              fiveHour: null,
              weekly: { usedPct, resetsAt: null },
              stale: false,
              source: 'live-event',
              fetchedAt: ''
            }
          ]
        })
      )
      const view = render(createElement(AccountsLink, { session: idle, space }))
      expect(button(view.container, label)).toBeDefined()
      view.unmount()
    }
    act(() => useMoly.setState({ limits: [] }))
    const view = render(createElement(AccountsLink, { session: idle, space }))
    expect(view.container.textContent).not.toContain(label)
  }
)

it('hides the add-account escape when a switch target exists', async () => {
  for (const component of [AccountsLink, LimitCard]) {
    const view = render(createElement(component, { session, space }))
    expect(view.container.textContent).not.toContain('to this space to switch')
    view.unmount()
  }
})

it('shows the space escape for a stale near-limit reading without a limit hit', () => {
  space.identity.claudeAccountIds = ['a']
  useMoly.setState({
    limits: [
      {
        accountId: 'a',
        fiveHour: { usedPct: 95, resetsAt: null },
        weekly: null,
        stale: true,
        source: 'live-event',
        fetchedAt: ''
      }
    ]
  })
  const { container } = render(
    createElement(AccountsLink, { session: { ...session, limitHit: null }, space })
  )
  expect(button(container, 'Add a Claude account to this space to switch')).toBeDefined()
})
it('opens the project that owns the switch targets', async () => {
  state.projects = [
    {
      id: 'p',
      spaceId: space.id,
      name: 'Repo',
      slug: 'repo',
      repoPath: '/repo',
      secrets: [],
      overrides: { claudeAccountIds: ['a'] }
    }
  ]
  state.tasks = [taskOf('task', { projectId: 'p' })]
  const { container } = render(
    createElement(AccountsLink, { session: { ...session, taskId: 'task' }, space })
  )
  await click(button(container, 'Add a Claude account to this project to switch'))
  expect(useMoly.getState()).toMatchObject({
    settingsProjectId: 'p',
    settingsSpaceId: null,
    settingsFocus: null
  })
})

it('with two targets the hand-off is a menu and choosing Grok transfers to Grok', async () => {
  space.identity.grokAccountId = 'g'
  state.projects = [
    {
      id: 'project',
      spaceId: space.id,
      name: 'Repo',
      slug: 'repo',
      repoPath: '/repo',
      secrets: [],
      overrides: {}
    }
  ]
  state.tasks = [taskOf('s')]
  const { container } = render(createElement(LimitCard, { session, space }))
  await click(button(container, t('limits.handoff')))
  const items = [...container.querySelectorAll('[role="menuitem"]')]
  expect(items.map((item) => item.textContent)).toEqual(['Codex', 'Grok'])
  await click(items[1] as HTMLButtonElement)
  expect(api.transferToVendor).toHaveBeenCalledWith('s', 'grok')
})

it('updates names in an open account switcher when account state changes', async () => {
  const { container } = render(menu())
  await click(button(container, 'Switch account'))
  const next = structuredClone(state)
  next.aiAccounts[1].label = 'Renamed alternate'
  next.aiAccounts[1].email = 'alternate@x.test'
  act(() => useMoly.setState({ state: next }))
  expect(container.querySelector('[role="menu"] button')?.textContent).toContain(
    'Renamed alternate'
  )
  expect(container.querySelector('[role="menu"] button')?.getAttribute('title')).toBe(
    next.aiAccounts[1].email
  )
})

function workingMenu(working: Partial<typeof session>): ReactElement {
  const props = {
    session: { ...session, ...working },
    space,
    className: 'btn',
    children: 'Switch account'
  }
  return createElement(SwitchAccountMenu, props)
}
async function pickB(container: HTMLElement): Promise<void> {
  await click(button(container, 'Switch account'))
  await click(container.querySelectorAll<HTMLButtonElement>('[role="menu"] button')[0])
}

it('an idle session switches without the question', async () => {
  const view = render(workingMenu({ status: 'idle', backgroundWork: false }))
  await pickB(view.container)
  expect(view.container.querySelector('dialog')).toBeNull()
  expect(api.switchAccount).toHaveBeenCalledWith('s', 'b', false)
})
it.each([{ status: 'running' as const }, { backgroundWork: true }])(
  'the limit card menu asks before switching a working session (%o)',
  async (working) => {
    const { container } = render(workingMenu(working))
    await pickB(container)
    const question = container.querySelector('dialog')
    if (!question) throw new Error('Missing question')
    expect(container.querySelector('[role="menu"]')).toBeNull()
    expect(question.getAttribute('aria-label')).toBe('This session is working')
    expect(question.textContent).toContain('Stop the current work and continue on b?')
    await click(button(question, 'Cancel'))
    expect(container.querySelector('dialog')).toBeNull()
    expect(api.switchAccount).not.toHaveBeenCalled()
    await pickB(container)
    const again = container.querySelector('dialog')
    if (!again) throw new Error('Missing question')
    await click(button(again, 'Switch'))
    expect(api.switchAccount).toHaveBeenCalledWith('s', 'b', true)
    expect(container.querySelector('dialog')).toBeNull()
    expect(container.querySelector('[role="menu"]')).toBeNull()
  }
)
