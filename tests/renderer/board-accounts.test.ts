// @vitest-environment jsdom
import { createElement } from 'react'
import { beforeEach, expect, it, vi } from 'vitest'
import { defaultState } from '../../src/main/store'
import { BoardAccounts } from '../../src/renderer/src/components/BoardAccounts'
import { useMoly } from '../../src/renderer/src/store'
import { clockTime, resetTime } from '../../src/renderer/src/format'
import { accountLimitReset, boardAccounts } from '../../src/renderer/src/limits'
import { t } from '../../src/renderer/src/strings/t'
import { button, click, flush, mockMoly, render } from '../fixtures/dom'
import type { LimitSnapshot, UsageFailureKind } from '../../src/shared/types'

const initial = useMoly.getState()
beforeEach(() => useMoly.setState(initial, true))

function setup(): { state: ReturnType<typeof defaultState>; snapshots: LimitSnapshot[] } {
  const state = defaultState()
  state.spaces[0].name = 'Personal'
  state.spaces[0].identity.claudeAccountIds = ['claude']
  state.spaces[0].identity.codexAccountIds = ['codex']
  state.spaces.push({ ...structuredClone(state.spaces[0]), id: 'work', name: 'Work' })
  state.projects = [
    {
      id: 'p',
      spaceId: 'work',
      name: 'Repo',
      slug: 'repo',
      repoPath: '/repo',
      secrets: [],
      overrides: { codexAccountIds: ['codex'] }
    }
  ]
  state.aiAccounts = (['claude', 'codex', 'grok'] as const).map((vendor) => ({
    id: vendor,
    vendor,
    label: `${vendor} account`,
    email: `${vendor}@example.com`,
    configDir: `/${vendor}`,
    createdAt: ''
  }))
  const snapshots: LimitSnapshot[] = state.aiAccounts.map((account, index) => ({
    accountId: account.id,
    fiveHour: { usedPct: 20 + index * 35, resetsAt: '2099-11-13T15:00:00Z' },
    weekly: { usedPct: 10, resetsAt: '2099-11-16T15:00:00Z' },
    fetchedAt: new Date().toISOString(),
    source: 'live-event',
    stale: false
  }))
  useMoly.setState({
    state,
    limits: snapshots,
    accountHealth: {
      claude: { id: 'claude', kind: 'claude', checkedAt: '', state: 'ok', detail: null },
      codex: { id: 'codex', kind: 'codex', checkedAt: '', state: 'signed-out', detail: null },
      grok: { id: 'grok', kind: 'grok', checkedAt: '', state: 'ok', detail: null }
    }
  })
  return { state, snapshots }
}

function accountRow(container: ParentNode, name: string): HTMLLIElement {
  const row = [...container.querySelectorAll('li')].find((element) =>
    element.textContent?.includes(name)
  )
  if (!row) throw new Error(`Missing account ${name}`)
  return row
}

it('lists each agent account with its spaces and both windows with percent and reset time', () => {
  const { state } = setup()
  const { container } = render(createElement(BoardAccounts, { state }))
  expect(container.querySelectorAll('li')).toHaveLength(3)
  const claude = accountRow(container, 'claude account')
  expect(claude.textContent).toContain('Personal, Work')
  const meters = [...claude.querySelectorAll('[role="meter"]')]
  expect(meters.map((meter) => meter.getAttribute('aria-label'))).toEqual([
    t('limits.short.fiveHour'),
    t('limits.short.weekly')
  ])
  expect(meters.map((meter) => meter.getAttribute('aria-valuenow'))).toEqual(['20', '10'])
  expect(claude.textContent).toContain('20%')
  expect(claude.textContent).toContain(resetTime('2099-11-13T15:00:00Z'))
  expect(claude.textContent).toContain(resetTime('2099-11-16T15:00:00Z'))
  expect(container.textContent).not.toMatch(/updated/i)
})

it('offers Sign in again on a signed-out account', async () => {
  const { state } = setup()
  const startAccountLogin = vi.fn(async () => ({ loginId: 'login' }))
  mockMoly({ startAccountLogin })
  const { container } = render(createElement(BoardAccounts, { state }))
  const codex = accountRow(container, 'codex account')
  expect(codex.textContent).toContain(t('accounts.signedOut'))
  expect(codex.querySelector('[role="meter"]')).toBeNull()
  await click(button(codex, t('accounts.signInAgain')))
  expect(startAccountLogin).toHaveBeenCalledWith('codex', { accountId: 'codex' })
})

it('Add account offers each agent and starts the same sign-in as Settings, with a pending row', async () => {
  const { state } = setup()
  const startAccountLogin = vi.fn(async () => ({ loginId: 'login' }))
  mockMoly({ startAccountLogin })
  const { container } = render(createElement(BoardAccounts, { state }))
  await click(button(container, t('accounts.add')))
  const items = [...container.querySelectorAll('[role="menuitem"]')]
  expect(items.map((item) => item.textContent)).toEqual([
    t('accountsPage.vendor.claude'),
    t('accountsPage.vendor.codex'),
    t('accountsPage.vendor.grok')
  ])
  await click(button(container, t('accountsPage.vendor.grok')))
  expect(startAccountLogin).toHaveBeenCalledWith('grok', {})
  expect(container.querySelector('[role="menu"]')).toBeNull()
  expect(container.textContent).toContain(t('accounts.starting'))
  expect(button(container, t('accounts.add')).disabled).toBe(true)
})

it('links to the Accounts settings page for everything else', async () => {
  const { state } = setup()
  const { container } = render(createElement(BoardAccounts, { state }))
  expect(container.textContent).toContain(t('accountsPage.settings'))
  await click(button(container, t('accountsPage.openSettings')))
  expect(useMoly.getState().settingsView).toBe('accounts')
})

it('shows unavailable windows without inventing usage', () => {
  const { state } = setup()
  useMoly.setState({ limits: [], accountHealth: {} })
  const { container } = render(createElement(BoardAccounts, { state }))
  const row = accountRow(container, 'codex account')
  expect(row.textContent).toContain(t('limits.unavailable'))
  expect(row.textContent).not.toContain('0%')
  expect(row.querySelector('[role="meter"]')).toBeNull()
})

it.each(['codexMissing', 'unauthorized', 'error'] as const)(
  'Retry on an unavailable account explains %s',
  async (kind) => {
    const { state } = setup()
    useMoly.setState({ limits: [], accountHealth: {} })
    const refreshLimits = vi.fn(async (): Promise<UsageFailureKind | null> => kind)
    mockMoly({ refreshLimits })
    const { container } = render(createElement(BoardAccounts, { state }))
    const row = accountRow(container, 'codex account')
    await click(button(row, t('common.retry')))
    expect(refreshLimits).toHaveBeenCalledWith('codex')
    expect(row.textContent).toContain(t(`errors.usage.${kind}`))
    expect(useMoly.getState().appError).toBeNull()
  }
)

it('disables Retry with a loading indicator while refreshing and re-enables after resolving', async () => {
  const { state } = setup()
  useMoly.setState({ limits: [], accountHealth: {} })
  let finish!: (value: UsageFailureKind | null) => void
  const refreshLimits = vi.fn(
    () =>
      new Promise<UsageFailureKind | null>((resolve) => {
        finish = resolve
      })
  )
  mockMoly({ refreshLimits })
  const { container } = render(createElement(BoardAccounts, { state }))
  const row = accountRow(container, 'codex account')
  const retry = button(row, t('common.retry'))
  expect(retry.disabled).toBe(false)
  expect(retry.getAttribute('aria-busy')).toBeNull()
  expect(retry.querySelector('svg')).toBeNull()

  await click(retry)
  expect(retry.disabled).toBe(true)
  expect(retry.getAttribute('aria-busy')).toBe('true')
  expect(retry.querySelector('svg.animate-spin')).not.toBeNull()

  await click(retry)
  expect(refreshLimits).toHaveBeenCalledTimes(1)

  finish('error')
  await flush()
  const settled = button(row, t('common.retry'))
  expect(settled.disabled).toBe(false)
  expect(settled.getAttribute('aria-busy')).toBeNull()
  expect(settled.querySelector('svg')).toBeNull()
  expect(row.textContent).toContain(t('errors.usage.error'))
})

it('re-enables Retry and clears the loading indicator if refreshLimits rejects', async () => {
  const { state } = setup()
  useMoly.setState({ limits: [], accountHealth: {} })
  let rejectRequest!: (reason?: unknown) => void
  const refreshLimits = vi.fn(
    () =>
      new Promise<UsageFailureKind | null>((_, reject) => {
        rejectRequest = reject
      })
  )
  mockMoly({ refreshLimits })
  const { container } = render(createElement(BoardAccounts, { state }))
  const row = accountRow(container, 'codex account')
  const retry = button(row, t('common.retry'))

  await click(retry)
  expect(retry.disabled).toBe(true)
  expect(retry.getAttribute('aria-busy')).toBe('true')

  rejectRequest(new Error('network down'))
  await flush()
  const settled = button(row, t('common.retry'))
  expect(settled.disabled).toBe(false)
  expect(settled.getAttribute('aria-busy')).toBeNull()
  expect(settled.querySelector('svg')).toBeNull()
})

it('orders the closest to a limit first using either window, then decreasing usage, with unknown usage last', () => {
  const { state, snapshots } = setup()
  snapshots[0].weekly = { usedPct: 98, resetsAt: null }
  expect(boardAccounts(state, snapshots).map(({ id }) => id)).toEqual(['claude', 'grok', 'codex'])
  expect(boardAccounts(state, snapshots.slice(0, 2)).map(({ id }) => id)).toEqual([
    'claude',
    'codex',
    'grok'
  ])
})

it('uses the latest exhausted window reset and stops reporting a hit after it expires', () => {
  const { snapshots } = setup()
  const snapshot = {
    ...snapshots[0],
    fiveHour: { usedPct: 100, resetsAt: '2099-11-13T15:00:00Z' },
    weekly: { usedPct: 100, resetsAt: '2099-11-16T15:00:00Z' }
  }
  expect(accountLimitReset(snapshot, new Date('2099-11-13'))).toBe('2099-11-16T15:00:00Z')
  expect(accountLimitReset(snapshot, new Date('2099-11-17'))).toBeNull()
  expect(accountLimitReset(undefined, new Date())).toBeNull()
})

it.each([
  { threshold: 2, usage: [98, 70, 20], expected: ['claude', 'codex', 'grok'] },
  { threshold: 20, usage: [40, 81, 90], expected: ['grok', 'codex', 'claude'] },
  { threshold: 2, usage: [0, 45, null], expected: ['codex', 'claude', 'grok'] }
])(
  'orders accounts at threshold $threshold with usage $usage',
  ({ threshold, usage, expected }) => {
    const { state, snapshots } = setup()
    state.settings.switching.thresholdPct = threshold
    const data = snapshots.flatMap((snapshot, index) => {
      const usedPct = usage[index]
      return usedPct === null
        ? []
        : [{ ...snapshot, fiveHour: null, weekly: { usedPct, resetsAt: null } }]
    })
    expect(boardAccounts(state, data).map(({ id }) => id)).toEqual(expected)
  }
)

it('includes default logins in use and snapshot-only defaults with their spaces', () => {
  const state = defaultState()
  const rows = boardAccounts(state, [])
  expect(rows.map(({ id }) => id)).toEqual(['default:claude', 'default:codex'])
  expect(rows.every((row) => row.spaces[0].id === state.spaces[0].id)).toBe(true)
  const { snapshots } = setup()
  state.spaces = []
  const snapshot = { ...snapshots[0], accountId: 'default:claude' }
  expect(boardAccounts(state, [snapshot])).toEqual([
    {
      id: 'default:claude',
      accountLabel: t('limits.account', { vendor: 'Claude', label: t('accounts.defaultLogin') }),
      vendor: 'claude',
      label: t('accounts.defaultLogin'),
      email: null,
      spaces: [],
      snapshot
    }
  ])
})

it('clamps over-limit usage', () => {
  const { state, snapshots } = setup()
  snapshots[0].fiveHour = { usedPct: 104, resetsAt: null }
  useMoly.setState({ limits: snapshots })
  const { container } = render(createElement(BoardAccounts, { state }))
  expect(container.textContent).toContain('100%')
  expect(container.textContent).not.toContain('104%')
})

it('a Grok account without limit data shows its turns this week', () => {
  const { state } = setup()
  useMoly.setState({ limits: [] })
  const now = Date.now()
  state.grokUsage = [
    { accountId: 'grok', endedAt: new Date(now).toISOString(), costUsdTicks: 5.7e9, tokens: 5 },
    { accountId: 'grok', endedAt: new Date(now).toISOString(), costUsdTicks: 1e9, tokens: 5 },
    { accountId: 'claude', endedAt: new Date(now).toISOString(), costUsdTicks: 9e10, tokens: 9 }
  ]
  const { container } = render(createElement(BoardAccounts, { state }))
  const row = accountRow(container, 'grok account')
  expect(row.textContent).toContain(t('accountsPage.grokTurns.many', { count: 2 }))
  expect(row.textContent).not.toContain(t('limits.unavailable'))
})

it('a Grok account after a limit error shows the reached windows again', () => {
  const { state, snapshots } = setup()
  useMoly.setState({
    limits: snapshots.map((snapshot) =>
      snapshot.accountId === 'grok'
        ? {
            ...snapshot,
            fiveHour: { usedPct: 100, resetsAt: '2099-11-13T15:00:00Z' },
            weekly: null
          }
        : snapshot
    )
  })
  const { container } = render(createElement(BoardAccounts, { state }))
  const row = accountRow(container, 'grok account')
  expect(row.querySelector('[role="meter"]')).not.toBeNull()
  expect(row.textContent).not.toContain(t('accountsPage.grokTurns.many', { count: 0 }))
})

it('shows a reached limit, a reset that passed and the stale reading in an account row', () => {
  vi.useFakeTimers()
  try {
    vi.setSystemTime(new Date('2099-11-16T15:30:00Z'))
    const { state, snapshots } = setup()
    snapshots[0].fiveHour = { usedPct: 100, resetsAt: '2099-11-16T17:10:00Z' }
    snapshots[0].weekly = { usedPct: 100, resetsAt: '2099-11-16T15:02:00Z' }
    snapshots[0].stale = true
    snapshots[0].fetchedAt = '2099-11-16T13:40:00Z'
    useMoly.setState({ limits: snapshots })
    const { container } = render(createElement(BoardAccounts, { state }))
    const claude = accountRow(container, 'claude account')
    const text = claude.textContent
    expect(text).toContain(t('limits.reachedReset', { time: resetTime('2099-11-16T17:10:00Z') }))
    expect(text).toContain(t('limits.resetAt', { time: resetTime('2099-11-16T15:02:00Z') }))
    expect(text).toContain(t('limits.asOf', { time: clockTime('2099-11-16T13:40:00Z') }))
    expect(text).not.toContain('100%')
    const meters = [...claude.querySelectorAll('[role="meter"]')]
    expect(meters.map((meter) => meter.getAttribute('aria-valuenow'))).toEqual(['100', '0'])
  } finally {
    vi.useRealTimers()
  }
})
