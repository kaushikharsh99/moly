import { defaultState } from '../../src/main/store'
import { describe, expect, it } from 'vitest'
import {
  accountLimits,
  decideSwitch,
  earliestReset,
  noSwitchReason,
  sessionSwitchInput,
  switchOrder,
  type AccountLimits,
  type SwitchInput
} from '../../src/main/limits/switch-policy'
import { defaultLimitId, type LimitSnapshot, type SwitchSettings } from '../../src/shared/types'
import { startState } from '../fixtures/start-accounts'
import { sessionOf, taskOf } from '../fixtures/session'

const settings: SwitchSettings = {
  thresholdPct: 2,
  autoSwitchSameVendor: false,
  autoContinueAtReset: false
}
const reset = new Date(2026, 10, 9, 14, 5).getTime()
const DAY = 86_400_000

const failedAt = (at: Record<string, number>): Pick<SwitchInput, 'failedAt' | 'now'> => ({
  failedAt: (id: string) => at[id] ?? null,
  now: reset
})

const weekly = (resets: Record<string, number>): Pick<SwitchInput, 'weeklyResetAt'> => ({
  weeklyResetAt: (id: string) => resets[id] ?? null
})

function limits(
  remaining: Record<string, number | null> = {},
  paused: Record<string, number> = {},
  frozen: string[] = []
): AccountLimits {
  return {
    remaining: (id) => remaining[id] ?? null,
    exhaustedUntil: (id) => paused[id] ?? null,
    frozen: (id) => frozen.includes(id),
    label: (id) => id
  }
}

function input(overrides: Partial<SwitchInput> = {}): SwitchInput {
  return {
    trigger: 'turn-end',
    currentId: 'A',
    candidates: ['A', 'B'],
    ...limits({ A: 2, B: 50 }),
    weeklyResetAt: () => null,
    needsSignIn: () => false,
    overLimit: () => false,
    failedAt: () => null,
    now: reset,
    settings,
    ...overrides
  }
}

describe('decideSwitch', () => {
  it.each([null, 3])('does nothing at turn end with current remaining %s', (remaining) => {
    expect(decideSwitch(input({ ...limits({ A: remaining, B: 50 }) }))).toEqual({ kind: 'none' })
  })

  it.each([2, 1, 0])('offers an alternate at turn end with %s remaining', (remaining) => {
    expect(decideSwitch(input({ ...limits({ A: remaining, B: 50 }) }))).toEqual({
      kind: 'offer',
      toAccountId: 'B'
    })
  })

  it('automatically switches at threshold without continuing', () => {
    expect(decideSwitch(input({ settings: { ...settings, autoSwitchSameVendor: true } }))).toEqual({
      kind: 'switch',
      toAccountId: 'B',
      thenContinue: false
    })
  })

  it('never offers or switches to a frozen account', () => {
    const frozen = limits({ A: 2, B: 50, C: 40 }, {}, ['B'])
    expect(decideSwitch(input({ ...frozen, candidates: ['A', 'B', 'C'] }))).toEqual({
      kind: 'offer',
      toAccountId: 'C'
    })
    expect(
      decideSwitch(
        input({
          ...frozen,
          candidates: ['A', 'B'],
          settings: { ...settings, autoSwitchSameVendor: true }
        })
      )
    ).toEqual({ kind: 'none' })
  })

  it.each([false, true])('skips accounts needing sign-in (auto=%s)', (autoSwitchSameVendor) => {
    const blocked = input({
      candidates: ['A', 'B', 'C'],
      needsSignIn: (id) => id === 'B',
      settings: { ...settings, autoSwitchSameVendor }
    })
    expect(decideSwitch(blocked)).toMatchObject({
      kind: autoSwitchSameVendor ? 'switch' : 'offer',
      toAccountId: 'C'
    })
    expect(decideSwitch({ ...blocked, candidates: ['A', 'B'] })).toEqual({ kind: 'none' })
  })

  it('does nothing at turn end without an alternate', () => {
    expect(decideSwitch(input({ candidates: ['A'] }))).toEqual({ kind: 'none' })
  })

  it('switches and continues after exhaustion when automatic switching is enabled', () => {
    expect(
      decideSwitch(
        input({
          trigger: 'exhausted',
          ...limits({ A: null, B: 50 }),
          settings: { ...settings, autoSwitchSameVendor: true }
        })
      )
    ).toEqual({ kind: 'switch', toAccountId: 'B', thenContinue: true })
  })

  it('leaves exhaustion to the pause when switching is manual or no alternate is usable', () => {
    expect(decideSwitch(input({ trigger: 'exhausted' }))).toEqual({ kind: 'none' })
    expect(
      decideSwitch(
        input({
          trigger: 'exhausted',
          candidates: ['A'],
          ...limits({ A: null }),
          settings: { ...settings, autoSwitchSameVendor: true }
        })
      )
    ).toEqual({ kind: 'none' })
  })

  it('chooses an unknown-limits alternate only when no known one is usable', () => {
    const candidates = ['A', 'unknown', 'paused', 'threshold', 'known']
    expect(
      decideSwitch(
        input({
          candidates,
          ...limits({ A: 2, paused: 80, threshold: 2, known: 3 }, { paused: reset })
        })
      )
    ).toEqual({ kind: 'offer', toAccountId: 'known' })
    expect(
      decideSwitch(
        input({
          candidates,
          ...limits({ A: 2, paused: 80, threshold: 2, known: 1 }, { paused: reset })
        })
      )
    ).toEqual({ kind: 'offer', toAccountId: 'unknown' })
  })

  it('prefers the account whose weekly limit resets soonest over the one with more left', () => {
    expect(
      decideSwitch(
        input({
          currentId: 'X',
          candidates: ['A', 'B'],
          ...limits({ X: 2, A: 80, B: 30 }),
          ...weekly({ A: 5 * DAY, B: DAY })
        })
      )
    ).toEqual({ kind: 'offer', toAccountId: 'B' })
  })

  it('does not prefer a sooner reset on an account at the threshold', () => {
    expect(
      decideSwitch(
        input({
          candidates: ['A', 'B', 'C'],
          ...limits({ A: 2, B: 80, C: 2 }),
          ...weekly({ B: 5 * DAY, C: DAY })
        })
      )
    ).toEqual({ kind: 'offer', toAccountId: 'B' })
  })

  it('preserves candidate order among known usable accounts', () => {
    expect(
      decideSwitch(input({ candidates: ['B', 'C'], ...limits({ A: 2, B: 3, C: 90 }) }))
    ).toEqual({ kind: 'offer', toAccountId: 'B' })
  })

  it('preserves candidate order among unknown usable accounts', () => {
    expect(decideSwitch(input({ candidates: ['B', 'C'], ...limits({ A: 2 }) }))).toEqual({
      kind: 'offer',
      toAccountId: 'B'
    })
  })

  it('does nothing for the default login at threshold with no candidates', () => {
    const currentId = defaultLimitId('codex')
    expect(
      decideSwitch(input({ currentId, candidates: [], ...limits({ [currentId]: 2 }) }))
    ).toEqual({ kind: 'none' })
  })
})

describe('noSwitchReason', () => {
  const auto = { ...settings, autoSwitchSameVendor: true }
  const exhausted = (overrides: Partial<SwitchInput> = {}): SwitchInput =>
    input({ trigger: 'exhausted', settings: auto, candidates: ['A', 'B', 'C'], ...overrides })
  const never = (): boolean => false

  it('names automatic switching off before anything else', () => {
    expect(noSwitchReason(input({ trigger: 'exhausted', candidates: ['A'] }), never)).toBe(
      'autoOff'
    )
  })

  it('names a space with no other account', () => {
    expect(noSwitchReason(exhausted({ candidates: ['A'] }), never)).toBe('noOther')
  })

  it('names all others exhausted only when every other is at its limit', () => {
    const reason = (frozen: string[]): ReturnType<typeof noSwitchReason> =>
      noSwitchReason(exhausted(limits({ A: 0, B: 1, C: 50 }, { C: reset }, frozen)), never)
    expect(reason([])).toBe('allExhausted')
    expect(reason(['B', 'C'])).toBe('allExhausted')
  })

  it('counts each account under its first blocker, then names frozen, sign-in, failure in turn', () => {
    const reason = (o: {
      frozen?: string[]
      signIn?: string[]
      failed?: string[]
    }): ReturnType<typeof noSwitchReason> =>
      noSwitchReason(
        exhausted({
          ...limits({ A: 0, B: 0, C: 50 }, {}, o.frozen ?? []),
          needsSignIn: (id) => (o.signIn ?? []).includes(id)
        }),
        (id) => (o.failed ?? []).includes(id)
      )
    expect(reason({ frozen: ['C'], signIn: ['C'], failed: ['C'] })).toBe('frozen')
    expect(reason({ signIn: ['C'], failed: ['C'] })).toBe('needSignIn')
    expect(reason({ failed: ['C'] })).toBe('failedRecently')
    expect(reason({ frozen: ['B'], failed: ['C'] })).toBe('failedRecently')
  })

  it('gives no reason while another account could still take the session', () => {
    expect(noSwitchReason(exhausted(limits({ A: 0, B: 0, C: 50 })), never)).toBeNull()
  })
})

describe('switchOrder', () => {
  it.each([
    [
      'soonest weekly reset first',
      ['A', 'B'],
      { A: 5 * DAY, B: DAY },
      { A: 80, B: 30 },
      ['B', 'A']
    ],
    ['list order for equal resets', ['A', 'B'], { A: DAY, B: DAY }, { A: 80, B: 30 }, ['A', 'B']],
    ['no reset after a known one', ['A', 'B'], { B: 9 * DAY }, { A: 80, B: 30 }, ['B', 'A']],
    ['list order when no reset is known', ['B', 'A'], {}, { A: 80, B: 30 }, ['B', 'A']],
    ['unknown usage after known', ['U', 'A'], { U: DAY, A: 5 * DAY }, { A: 80 }, ['A', 'U']]
  ])('%s', (_name, ids, resets, remaining, expected) => {
    expect(switchOrder(ids, { ...limits(remaining), ...weekly(resets), ...failedAt({}) })).toEqual(
      expected
    )
  })

  it.each([
    ['failed just now goes last', { B: reset }, ['A', 'B']],
    ['failed 59 s ago goes last', { B: reset - 59_000 }, ['A', 'B']],
    ['failed 60 s ago is ranked normally', { B: reset - 60_000 }, ['B', 'A']]
  ])('%s', (_name, failures, expected) => {
    expect(
      switchOrder(['A', 'B'], {
        ...limits({ A: 80, B: 30 }),
        ...weekly({ A: 5 * DAY, B: DAY }),
        ...failedAt(failures)
      })
    ).toEqual(expected)
  })
})

describe('earliestReset', () => {
  it('picks B (+1h) over A (+2h), ignoring accounts without a reset', () => {
    expect(
      earliestReset(
        ['unknown', 'A', 'B'],
        limits(
          {},
          {
            A: reset + 7_200_000,
            B: reset + 3_600_000
          }
        ).exhaustedUntil
      )
    ).toEqual({ id: 'B', at: reset + 3_600_000 })
  })

  it('returns null without a known reset', () => {
    expect(earliestReset([], limits().exhaustedUntil)).toBeNull()
    expect(earliestReset(['A'], limits().exhaustedUntil)).toBeNull()
  })
})

it('checks account freezes in the session space and observes expiry', () => {
  const state = defaultState()
  state.aiAccounts.push({
    id: 'a',
    vendor: 'claude',
    label: 'A',
    email: null,
    configDir: '/a',
    createdAt: '',
    freeze: { spaceId: 'first', until: new Date(2000).toISOString() }
  })
  let now = 1000
  const service = { snapshot: () => null, exhaustedUntil: () => null }
  const first = accountLimits(state, service, () => now, 'first')
  const second = accountLimits(state, service, () => now, 'second')
  expect(first.frozen('a')).toBe(true)
  expect(second.frozen('a')).toBe(false)
  state.aiAccounts[0].freeze = { spaceId: null, until: new Date(2000).toISOString() }
  expect(second.frozen('a')).toBe(true)
  now = 2000
  expect(first.frozen('a')).toBe(false)
  expect(second.frozen('a')).toBe(false)
})

it("weighs each candidate by the session model's own weekly limit", () => {
  const now = Date.parse('2026-01-02T00:00:00Z')
  const state = startState()
  state.tasks = [taskOf('task', { projectId: 'p' })]
  const snapshot: LimitSnapshot = {
    accountId: 'a',
    fiveHour: { usedPct: 10, resetsAt: null },
    weekly: null,
    weeklyModels: [{ family: 'opus', usedPct: 100, resetsAt: null }],
    fetchedAt: '',
    source: 'live-event',
    stale: false
  }
  const limits = {
    snapshot: () => snapshot,
    exhaustedUntil: (_id: string, family: string | null = null) =>
      family === 'opus' ? now + DAY : null
  }
  const on = (model: string): SwitchInput =>
    sessionSwitchInput(
      state,
      limits,
      () => now,
      sessionOf('s', { taskId: 'task', accountId: 'b', options: { model } }),
      'exhausted',
      () => false
    )
  expect([on('opus').exhaustedUntil('a'), on('opus').remaining('a')]).toEqual([now + DAY, 0])
  expect([on('sonnet').exhaustedUntil('a'), on('sonnet').remaining('a')]).toEqual([null, 90])
  const hitOnDefault = sessionSwitchInput(
    state,
    limits,
    () => now,
    sessionOf('s', {
      taskId: 'task',
      accountId: 'b',
      options: { model: 'default' },
      limitHit: {
        limitId: 'b',
        at: '2030-01-01T00:00:00.000Z',
        window: null,
        family: 'opus',
        resetsAt: '',
        estimated: false,
        error: ''
      }
    }),
    'exhausted',
    () => false
  )
  expect([hitOnDefault.exhaustedUntil('a'), hitOnDefault.remaining('a')]).toEqual([now + DAY, 0])
})

it('fills the weekly reset of each candidate from its limit snapshot', () => {
  const now = Date.parse('2026-01-02T00:00:00Z')
  const state = startState()
  state.tasks = [taskOf('task', { projectId: 'p' })]
  const snapshots: Record<string, LimitSnapshot> = {
    a: {
      accountId: 'a',
      fiveHour: null,
      weekly: { usedPct: 10, resetsAt: '2026-01-03T00:00:00Z' },
      fetchedAt: '',
      source: 'live-event',
      stale: false
    },
    b: {
      accountId: 'b',
      fiveHour: null,
      weekly: { usedPct: 10, resetsAt: '2026-01-01T00:00:00Z' },
      fetchedAt: '',
      source: 'live-event',
      stale: false
    }
  }
  const limits = { snapshot: (id: string) => snapshots[id] ?? null, exhaustedUntil: () => null }
  const { weeklyResetAt, failedAt } = sessionSwitchInput(
    state,
    limits,
    () => now,
    sessionOf('s', { taskId: 'task', accountId: 'a' }),
    'turn-end',
    () => false
  )
  expect(weeklyResetAt('a')).toBe(Date.parse('2026-01-03T00:00:00Z'))
  expect(weeklyResetAt('b')).toBeNull()
  expect(weeklyResetAt('missing')).toBeNull()
  expect(failedAt('a')).toBeNull()
})
