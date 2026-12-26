// @vitest-environment jsdom
import { act, createElement } from 'react'
import { beforeEach, expect, it, vi } from 'vitest'
import { defaultState } from '../../src/main/store'
import { addProject, createSpace } from '../../src/main/spaces'
import App from '../../src/renderer/src/App'
import { apply, openSettings, useMoly } from '../../src/renderer/src/store'
import { plural, t } from '../../src/renderer/src/strings/t'
import type { AppState, McpSecretStatus, McpServerConfig } from '../../src/shared/types'
import {
  button,
  click,
  flush,
  get,
  mockMoly,
  render,
  stubResizeObserver,
  stubScrollIntoView
} from '../fixtures/dom'
import { NO_READ_ERRORS } from '../fixtures/cli-check'

vi.mock('../../src/renderer/src/components/Board', () => ({
  Board: () => null,
  NewTaskButton: () => null
}))

const runSelfCheck = vi.fn(async () => ({
  current: { claude: '2.1.4', codex: '0.62', grok: null },
  verified: { claude: '2.1.4', codex: '0.62' },
  state: 'verified' as const,
  results: []
}))

function sidebarState(): AppState {
  const state = defaultState()
  const work = createSpace(state, 'Work', { icon: 'paw', color: 8 })
  work.id = 'work'
  addProject(state, '/repo', work.id).id = 'repo'
  state.aiAccounts = [
    {
      id: 'claude-1',
      vendor: 'claude',
      label: 'Claude 1',
      configDir: '/c1',
      email: null,
      createdAt: ''
    }
  ]
  return state
}

beforeEach(() => {
  useMoly.setState(useMoly.getInitialState(), true)
  useMoly.setState({ state: sidebarState() })
  stubResizeObserver()
  stubScrollIntoView()
  runSelfCheck.mockClear()
  mockMoly({
    getAbout: async () => ({
      version: '0.9.42',
      builtAt: '2026-11-18',
      changelog: ''
    }),
    runSelfCheck,
    listPlugins: async () => [],
    getOptions: async () => []
  })
})

async function openApp(): Promise<HTMLElement> {
  const { container } = render(createElement(App))
  await flush()
  return container
}

const sidebar = (container: ParentNode): HTMLElement =>
  get(container, `nav[aria-label="${t('settings.sidebar')}"]`)

const outline = (nav: HTMLElement): string[] =>
  [...nav.querySelectorAll('button, h2, b')].map(
    (element) => element.getAttribute('aria-label') ?? element.textContent?.trim() ?? ''
  )

const current = (nav: HTMLElement): string[] =>
  [...nav.querySelectorAll('[aria-current="page"]')].map((element) => element.textContent ?? '')

it('lists the App pages, every space and every project, with the shared row at the bottom', async () => {
  openSettings()
  const nav = sidebar(await openApp())
  const spaceName = useMoly.getState().state?.spaces[0].name ?? ''
  expect(outline(nav)).toEqual([
    t('settings.close'),
    t('settings.title'),
    t('settings.app'),
    t('settings.general'),
    t('settings.accounts'),
    t('settings.agents'),
    t('compare.settings.title'),
    t('mcp.title'),
    t('apps.title'),
    t('settings.notifications'),
    t('shortcuts.title'),
    t('settings.spaces'),
    spaceName,
    'Work',
    t('settings.projects'),
    'repo',
    t('sidebar.work'),
    t('config.title'),
    t('settings.title'),
    expect.stringContaining('Limits'),
    t('settings.aboutVersion', { version: '0.9.42' })
  ])
  expect(document.querySelector(`nav[aria-label="${t('sidebar.label')}"]`)).toBeNull()
  expect(current(nav)).toEqual([t('settings.general')])
  expect(button(nav, t('settings.title')).classList.contains('is-selected')).toBe(true)
})

it('opens a space or project page from its row, even with one space', async () => {
  const state = defaultState()
  useMoly.setState({ state })
  openSettings('accounts')
  const container = await openApp()
  const nav = sidebar(container)
  await click(button(nav, state.spaces[0].name))
  expect(useMoly.getState()).toMatchObject({
    settingsView: 'general',
    settingsSpaceId: state.spaces[0].id
  })
  expect(current(nav)).toEqual([state.spaces[0].name])
  expect(container.querySelector(`input[aria-label="${t('space.name')}"]`)).not.toBeNull()
  act(() => useMoly.setState({ state: sidebarState() }))
  await click(button(nav, 'repo'))
  expect(useMoly.getState()).toMatchObject({ settingsSpaceId: null, settingsProjectId: 'repo' })
  expect(current(nav)).toEqual(['repo'])
})

it('opens About from the version, with the build, the CLI check and the changelog', async () => {
  openSettings()
  apply({
    type: 'cli-check',
    check: {
      current: { claude: '2.1.4', codex: '0.62', grok: null },
      readErrors: NO_READ_ERRORS,
      verified: { claude: null, codex: null },
      state: 'unverified',
      results: []
    }
  })
  const container = await openApp()
  await click(button(container, t('settings.aboutVersion', { version: '0.9.42' })))
  expect(useMoly.getState().settingsView).toBe('about')
  await flush()
  const main = get(container, 'main')
  expect(main.textContent).toContain('Moly 0.9.42 · built')
  await click(button(main, t('selfcheck.run')))
  expect(runSelfCheck).toHaveBeenCalledOnce()
  await click(button(main, t('settings.openChangelog')))
  expect(useMoly.getState()).toMatchObject({
    settingsView: 'changelog',
    settingsHistory: [{ settingsView: 'about' }]
  })
  expect(
    button(container, t('settings.aboutVersion', { version: '0.9.42' })).getAttribute(
      'aria-current'
    )
  ).toBe('page')
})

it('marks Accounts with ⚠ and the count of accounts to sign in again until they are signed in', async () => {
  openSettings()
  const nav = sidebar(await openApp())
  const accounts = (): HTMLButtonElement =>
    [...nav.querySelectorAll('button')].find((row) =>
      row.textContent?.startsWith(t('settings.accounts'))
    ) as HTMLButtonElement
  expect(accounts().textContent).toBe(t('settings.accounts'))
  act(() =>
    apply({
      type: 'accounts-health',
      health: [
        {
          kind: 'claude',
          id: 'claude-1',
          state: 'signed-out',
          detail: null,
          checkedAt: ''
        }
      ]
    })
  )
  expect(accounts().querySelector('svg.lucide-triangle-alert')).not.toBeNull()
  expect(accounts().textContent).toBe(
    `${t('settings.accounts')}1${plural('settings.accountsToSignIn', 1)}`
  )
  act(() =>
    apply({
      type: 'accounts-health',
      health: [{ kind: 'claude', id: 'claude-1', state: 'ok', detail: null, checkedAt: '' }]
    })
  )
  expect(accounts().textContent).toBe(t('settings.accounts'))
})

it('marks MCP servers with ⚠ and the count of servers missing a secret until they are stored', async () => {
  const stored: Record<string, boolean> = { a: false, b: false }
  const mcpSecretStatus = vi.fn(async (id: string): Promise<McpSecretStatus> => ({
    header: null,
    env: { TOKEN: stored[id] }
  }))
  mockMoly({ ...window.moly, mcpSecretStatus })
  openSettings()
  const nav = sidebar(await openApp())
  const mcp = (): HTMLButtonElement =>
    [...nav.querySelectorAll('button')].find((row) =>
      row.textContent?.startsWith(t('mcp.title'))
    ) as HTMLButtonElement
  expect(mcp().textContent).toBe(t('mcp.title'))
  const server = (id: string, revision = 0): McpServerConfig => ({
    id,
    name: id,
    transport: 'stdio',
    command: id,
    envSecretRefs: { TOKEN: `ref-${id}` },
    revision
  })
  const withServers = (...mcpServers: McpServerConfig[]): AppState => ({
    ...sidebarState(),
    mcpServers
  })
  act(() => apply({ type: 'state', state: withServers(server('a'), server('b')) }))
  await flush()
  expect(mcp().querySelector('svg.lucide-triangle-alert')).not.toBeNull()
  expect(mcp().textContent).toBe(`${t('mcp.title')}2${plural('settings.mcpSecretsMissing', 2)}`)
  stored.a = true
  stored.b = true
  act(() => apply({ type: 'state', state: withServers(server('a', 1), server('b', 1)) }))
  await flush()
  expect(mcp().textContent).toBe(t('mcp.title'))
})

it('closes from ← Settings, and the collapsed rail never stands in for the Settings sidebar', async () => {
  const state = sidebarState()
  state.settings.sidebarCollapsed = true
  useMoly.setState({ state })
  openSettings('notifications')
  const container = await openApp()
  expect(sidebar(container)).toBeDefined()
  expect(container.querySelector(`nav[aria-label="${t('sidebar.rail')}"]`)).toBeNull()
  await click(button(sidebar(container), t('settings.close')))
  expect(useMoly.getState().settingsView).toBeNull()
  expect(container.querySelector(`nav[aria-label="${t('sidebar.rail')}"]`)).not.toBeNull()
})

it('goes back to work from the bottom row', async () => {
  openSettings('about')
  const container = await openApp()
  await click(button(sidebar(container), t('sidebar.work')))
  expect(useMoly.getState().settingsView).toBeNull()
})
