import { expect, it } from 'vitest'
import { defaultState } from '../../src/main/store'
import {
  startAccounts,
  bestAccount,
  chooseAccount,
  remainingPct,
  liveUsedPct,
  weeklyResetAt
} from '../../src/shared/start-accounts'
import type { LimitSnapshot } from '../../src/shared/types'

const snapshot = (accountId: string, five: number, week: number): LimitSnapshot => ({
  accountId,
  fiveHour: { usedPct: five, resetsAt: null },
  weekly: { usedPct: week, resetsAt: null },
  fetchedAt: '',
  source: 'live-event',
  stale: false
})
it('ranks by the tighter window, preserves list order on ties, and handles unknown usage', () => {
  const limits = [snapshot('a', 10, 80), snapshot('b', 30, 10), snapshot('c', 30, 20)]
  expect(remainingPct(limits[0], 0)).toBe(20)
  expect(bestAccount(['a', 'b', 'c'], limits, 0)).toBe('b')
  expect(bestAccount(['c', 'b'], limits, 0)).toBe('c')
  expect(bestAccount(['unknown', 'a'], limits, 0)).toBe('a')
  expect(bestAccount(['unknown'], [], 0)).toBe('unknown')
})
it('lists only assigned accounts of the agent, including a single exhausted account', () => {
  const state = defaultState()
  const space = state.spaces[0]
  space.identity.claudeAccountIds = ['a']
  state.projects = [
    { id: 'p', spaceId: space.id, name: 'P', slug: 'p', repoPath: '/p', secrets: [], overrides: {} }
  ]
  state.aiAccounts = [
    { id: 'a', vendor: 'claude', label: 'A', configDir: '/a', email: null, createdAt: '' }
  ]
  expect(startAccounts(state, 'p', 'claude').map((a) => a.id)).toEqual(['a'])
  expect(startAccounts(state, 'p', 'codex')).toEqual([
    { id: 'default:codex', vendor: 'codex', label: 'Default login' }
  ])
  expect(remainingPct(snapshot('a', 100, 2), 0)).toBe(0)
})

it('offers default logins for Claude and Codex on a fresh install, but none for Grok', () => {
  const state = defaultState()
  state.projects = [
    {
      id: 'p',
      spaceId: state.spaces[0].id,
      name: 'P',
      slug: 'p',
      repoPath: '/p',
      secrets: [],
      overrides: {}
    }
  ]
  for (const agent of ['claude', 'codex'] as const)
    expect(startAccounts(state, 'p', agent)).toEqual([
      { id: `default:${agent}`, vendor: agent, label: 'Default login' }
    ])
  expect(startAccounts(state, 'p', 'grok')).toEqual([])
})
it('ignores an exhausted window after its reset when choosing Best', () => {
  const reset = snapshot('reset', 100, 10)
  reset.fiveHour = { usedPct: 100, resetsAt: '2026-01-01T00:00:00Z' }
  const now = Date.parse('2026-01-02T00:00:00Z')
  expect(remainingPct(reset, now)).toBe(90)
  expect(bestAccount(['other', 'reset'], [snapshot('other', 50, 50), reset], now)).toBe('reset')
  expect(bestAccount([], [], now)).toBeUndefined()
  expect(remainingPct(undefined, now)).toBeNull()
})

it.each([
  [undefined, undefined],
  [null, undefined],
  [{ usedPct: 100, resetsAt: '2026-01-01T00:00:00Z' }, undefined],
  [{ usedPct: 100, resetsAt: '2026-01-02T00:00:00Z' }, undefined],
  [{ usedPct: 30, resetsAt: '2026-01-03T00:00:00Z' }, 30],
  [{ usedPct: 40, resetsAt: null }, 40]
] as const)('returns only live usage for %j', (window, expected) => {
  expect(liveUsedPct(window, Date.parse('2026-01-02T00:00:00Z'))).toBe(expected)
})

it('counts the weekly window of the asked family while it is live', () => {
  const account = snapshot('a', 10, 20)
  account.weeklyModels = [
    { family: 'opus', usedPct: 95, resetsAt: '2026-01-03T00:00:00Z' },
    { family: 'sonnet', usedPct: 99, resetsAt: '2026-01-01T00:00:00Z' }
  ]
  const now = Date.parse('2026-01-02T00:00:00Z')
  expect(remainingPct(account, now)).toBe(80)
  expect(remainingPct(account, now, 'opus')).toBe(5)
  expect(remainingPct(account, now, 'sonnet')).toBe(80)
  expect(remainingPct(account, now, 'haiku')).toBe(80)
  expect(remainingPct(account, now, null)).toBe(80)
})

it.each([
  [undefined, null],
  [null, null],
  [{ usedPct: 10, resetsAt: null }, null],
  [{ usedPct: 100, resetsAt: '2026-01-01T00:00:00Z' }, null],
  [{ usedPct: 30, resetsAt: '2026-01-03T00:00:00Z' }, Date.parse('2026-01-03T00:00:00Z')]
])('reads the weekly reset of %j as %s only while it is ahead', (weekly, expected) => {
  const now = Date.parse('2026-01-02T00:00:00Z')
  expect(weeklyResetAt(weekly && { ...snapshot('a', 0, 0), weekly }, now)).toBe(expected)
})

it('prefers the weekly allowance that resets first while every window stays above the threshold', () => {
  const at = (ms: number): string => new Date(ms).toISOString()
  const withReset = (id: string, five: number, week: number, reset: number): LimitSnapshot => ({
    ...snapshot(id, five, week),
    weekly: { usedPct: week, resetsAt: at(reset) }
  })
  const now = Date.parse('2026-01-01T00:00:00Z')
  const limits = [withReset('a', 10, 60, now + 2000), withReset('b', 10, 10, now + 1000)]
  expect(chooseAccount(['a', 'b'], limits, now, 10)).toBe('b')
  expect(chooseAccount(['a'], limits, now, 10)).toBe('a')
})

it('falls back to the account with the most left when a window is at the threshold or no reset is known', () => {
  const at = (ms: number): string => new Date(ms).toISOString()
  const now = Date.parse('2026-01-01T00:00:00Z')
  const tight = [
    snapshot('a', 5, 60),
    { ...snapshot('b', 90, 10), weekly: { usedPct: 10, resetsAt: at(now + 1000) } }
  ]
  expect(chooseAccount(['a', 'b'], tight, now, 10)).toBe('a')
  expect(chooseAccount(['a', 'b'], [snapshot('a', 1, 1), snapshot('b', 2, 2)], now, 10)).toBe('a')
})
