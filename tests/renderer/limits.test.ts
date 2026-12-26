import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it, vi } from 'vitest'
import { t } from '../../src/renderer/src/strings/t'
import { defaultState } from '../../src/main/store'
import { IDENTITY } from '../fixtures/identity'
import { projectOf, sessionOf, taskOf } from '../fixtures/session'
import { LimitCard } from '../../src/renderer/src/components/LimitCard'
import { resetTime, dayClockTime, clockTime } from '../../src/renderer/src/format'
import { PausedStatus } from '../../src/renderer/src/components/PausedStatus'
import {
  accountTooltip,
  accountsByAgent,
  accountsInSpace,
  agentReserves,
  currentAgentLimit,
  limitsHint,
  limitsRow,
  modelRows,
  windowCell,
  frozenTag,
  showsWeekSpend,
  reachedText,
  withoutElapsed,
  hasFiveHourWindow,
  tightestPercent,
  type BoardAccount,
  nearLimit,
  accountsProject,
  boardAccounts,
  sessionLimitId,
  alternateAccounts,
  tightestWindow,
  limitText,
  accountShortName,
  pauseText
} from '../../src/renderer/src/limits'
import { apply, useMoly } from '../../src/renderer/src/store'
import type {
  AgentKind,
  LimitHit,
  LimitSnapshot,
  LimitWindow,
  Session
} from '../../src/shared/types'

vi.mock('../../src/renderer/src/store', async (original) => {
  const actual = await original<typeof import('../../src/renderer/src/store')>()
  return {
    ...actual,
    useMoly: Object.assign(
      <T>(select: (s: ReturnType<typeof actual.useMoly.getState>) => T) =>
        select(actual.useMoly.getState()),
      actual.useMoly
    )
  }
})
const snapshot: LimitSnapshot = {
  accountId: 'a',
  fiveHour: { usedPct: 37, resetsAt: '2026-11-08T14:05:00Z' },
  weekly: { usedPct: 12, resetsAt: null },
  fetchedAt: '2026-11-08T13:50:00Z',
  source: 'oauth-usage',
  stale: false
}
it('formats used shares and missing usage honestly', () => {
  expect(limitText(snapshot)).toBe(
    `5h 37% used · resets ${resetTime('2026-11-08T14:05:00Z')} · week 12% used`
  )
  expect(limitText(snapshot)).toContain('week 12% used')
  expect(limitText(undefined)).toBe('Usage unavailable')
  expect(limitText({ ...snapshot, fiveHour: null, weekly: null })).toBe('Usage unavailable')
  expect(limitText({ ...snapshot, stale: true })).toContain('as of')
})
it('shortens an account to its name, then the email before the at sign', () => {
  expect(accountShortName('Work', 'a@x.test', 'Claude')).toBe('Work')
  expect(accountShortName(undefined, IDENTITY.accountEmail, 'Claude')).toBe('claude.one')
  expect(accountShortName('', null, 'Claude')).toBe('Claude')
})
it('receives limit snapshots independently of persisted state', () => {
  apply({ type: 'limits', snapshots: [snapshot] })
  expect(useMoly.getState().limits).toEqual([snapshot])
})
it('renders the persisted hit with auto-continue on and no alternate account', () => {
  const state = defaultState()
  useMoly.setState({ state, limits: [] })
  const limitHit: LimitHit = {
    limitId: 'default:claude',
    at: '2030-01-01T00:00:00.000Z',
    window: 'fiveHour',
    resetsAt: '2026-11-08T14:05:00Z',
    estimated: false,
    error: 'limit details'
  }
  const session = sessionOf('s', { pausedUntil: '2026-11-08T14:05:00Z', limitHit })
  const html = renderToStaticMarkup(createElement(LimitCard, { session, space: state.spaces[0] }))
  expect(html).toContain('Claude hit its 5-hour limit. It resets at')
  expect(
    renderToStaticMarkup(
      createElement(LimitCard, {
        session: { ...session, limitHit: { ...limitHit, window: null, family: 'opus' } },
        space: state.spaces[0]
      })
    )
  ).toContain('Claude hit its Opus weekly limit.')
  expect(html).toContain(`${resetTime('2026-11-08T14:05:00Z')}</span>.</span>`)
  expect(
    renderToStaticMarkup(createElement(PausedStatus, { until: '2026-11-08T14:05:00Z' }))
  ).toContain('Paused — continues at')
  expect(html).toContain('aria-checked="true"')
  expect(html).toContain('Continue now')
  expect(html).toContain('Hand off to Codex')
  expect(html).not.toContain('Hand off to another agent')
  expect(html).toContain('No other Claude account to switch to')
  expect(html).not.toContain('limit details')
  expect(html).toContain('aria-expanded="false"')
  expect(pauseText('2026-11-08T14:05:00Z', true)).toContain('Paused — continues at')
  expect(pauseText('2026-11-08T14:05:00Z', false)).toContain('Paused — limit resets at')
  expect(
    renderToStaticMarkup(
      createElement(LimitCard, { session: { ...session, limitHit: null }, space: state.spaces[0] })
    )
  ).toBe('')
})

it('lists a Grok row only with an account, reads Usage unavailable and offers no retry or switch', () => {
  const state = defaultState()
  state.projects.push({
    id: 'p',
    spaceId: state.spaces[0].id,
    name: 'Repo',
    slug: 'repo',
    repoPath: '/repo',
    secrets: [],
    overrides: {}
  })
  expect(boardAccounts(state, []).map(({ id }) => id)).not.toContain('g')
  state.aiAccounts = [
    { id: 'g', vendor: 'grok', label: 'G', configDir: '/g', email: null, createdAt: '' }
  ]
  state.spaces[0].identity.grokAccountId = 'g'
  const rows = boardAccounts(state, []).filter(({ vendor }) => vendor === 'grok')
  expect(rows).toMatchObject([{ id: 'g', snapshot: undefined }])
  const session = sessionOf('s', {
    agent: 'grok',
    accountId: 'g',
    pausedUntil: '2026-11-08T14:05:00Z',
    limitHit: {
      limitId: 'g',
      at: '2030-01-01T00:00:00.000Z',
      window: null,
      resetsAt: '2026-11-08T14:05:00Z',
      estimated: true,
      error: 'limit'
    }
  })
  useMoly.setState({ state, limits: [] })
  const card = renderToStaticMarkup(createElement(LimitCard, { session, space: state.spaces[0] }))
  expect(card).toContain('Continue now')
  expect(card).not.toContain('Switch account')
  expect(card).not.toContain('Add a Grok account')
})

it('ranks board accounts by usage and retains accounts whose usage is unavailable', () => {
  const state = defaultState()
  state.projects.push({
    id: 'p',
    spaceId: state.spaces[0].id,
    name: 'Repo',
    slug: 'repo',
    repoPath: '/repo',
    secrets: [],
    overrides: {}
  })
  state.spaces[0].identity.claudeAccountIds = ['a', 'b']
  state.aiAccounts = ['a', 'b'].map((id) => ({
    id,
    vendor: 'claude',
    label: id,
    configDir: `/accounts/${id}`,
    email: null,
    createdAt: snapshot.fetchedAt
  }))
  const rows = boardAccounts(state, [snapshot])
  expect(rows[0]).toMatchObject({ id: 'a', vendor: 'claude', snapshot })
  expect(rows.filter(({ id }) => id === 'a')).toHaveLength(1)
  expect(tightestWindow(rows[0].snapshot)).toMatchObject({ window: 'fiveHour', usedPct: 37 })
  expect(rows.some((row) => row.id === 'b' && row.snapshot === undefined)).toBe(true)
})

it('uses the vendor default limit id for a default-login session and offers space accounts as alternates', () => {
  const state = defaultState()
  state.spaces[0].identity.claudeAccountIds = ['b']
  state.aiAccounts = [
    { id: 'b', vendor: 'claude', label: 'B', configDir: '/b', email: null, createdAt: '' }
  ]
  expect(sessionLimitId(sessionOf('s'))).toBe('default:claude')
  expect(alternateAccounts(state, state.spaces[0], sessionOf('s')).map(({ id }) => id)).toEqual([
    'b'
  ])
})

it('offers only project-resolved alternate accounts in the switch control', () => {
  const state = defaultState()
  const space = state.spaces[0]
  space.identity.claudeAccountIds = ['a', 'b']
  state.aiAccounts = ['a', 'b', 'c'].map((id) => ({
    id,
    vendor: 'claude',
    label: id,
    configDir: `/${id}`,
    email: null,
    createdAt: ''
  }))
  state.projects.push({
    id: 'p',
    spaceId: space.id,
    name: 'Repo',
    slug: 'repo',
    repoPath: '/repo',
    secrets: [],
    overrides: { claudeAccountIds: ['a', 'c'] }
  })
  state.tasks.push(taskOf('task', { projectId: 'p' }))
  const session = sessionOf('s', {
    taskId: 'task',
    accountId: 'a',
    limitHit: {
      limitId: 'a',
      at: '2030-01-01T00:00:00.000Z',
      window: 'weekly',
      resetsAt: '2026-11-12T14:00:00Z',
      estimated: false,
      error: ''
    }
  })
  expect(alternateAccounts(state, space, session).map(({ id }) => id)).toEqual(['c'])
  state.projects[0].overrides.claudeAccountIds = ['a']
  useMoly.setState({ state, limits: [] })
  const html = renderToStaticMarkup(createElement(LimitCard, { session, space }))
  expect(html).toMatch(/disabled=""[^>]*title="No other Claude/)
})
it('shows the reset day in the card and paused header only when it is not today', () => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date('2026-11-08T10:00:00Z'))
  try {
    const state = defaultState()
    useMoly.setState({ state })
    for (const until of ['2026-11-08T14:00:00Z', '2026-11-12T14:00:00Z']) {
      const expected = until.includes('11-08') ? clockTime(until) : dayClockTime(until)
      const session = sessionOf('s', {
        limitHit: {
          limitId: 'a',
          at: '2030-01-01T00:00:00.000Z',
          window: 'weekly',
          resetsAt: until,
          estimated: false,
          error: ''
        }
      })
      expect(
        renderToStaticMarkup(createElement(LimitCard, { session, space: state.spaces[0] }))
      ).toContain(`>${expected}</span>`)
      expect(pauseText(until, true)).toBe(t('limits.pausedContinue', { time: expected }))
      expect(pauseText(until, false)).toBe(t('limits.pausedReset', { time: expected }))
    }
  } finally {
    vi.useRealTimers()
  }
})

it('board limits resolve each project override and deduplicate shared accounts', () => {
  const state = defaultState()
  state.spaces[0].identity.claudeAccountIds = ['space']
  state.spaces.push({
    ...state.spaces[0],
    id: 'unused',
    slug: 'unused',
    identity: { ...state.spaces[0].identity, claudeAccountIds: ['unused'] }
  })
  state.projects = ['one', 'two'].map((id) => ({
    id,
    spaceId: state.spaces[0].id,
    name: id,
    slug: id,
    repoPath: '/' + id,
    secrets: [],
    overrides: { claudeAccountIds: ['project'] }
  }))
  expect(
    boardAccounts(state, [])
      .map(({ id }) => id)
      .sort()
  ).toEqual(['default:codex', 'project', 'space', 'unused'])
})

it.each([
  [89, 2, false, false],
  [90, 2, false, true],
  [80, 20, false, true],
  [95, 2, true, true]
] as const)(
  'detects near-limit usage at %s with threshold %s and stale %s',
  (usedPct, threshold, stale, expected) => {
    for (const window of ['fiveHour', 'weekly'] as const) {
      expect(
        nearLimit({ ...snapshot, stale, [window]: { usedPct, resetsAt: null } }, threshold)
      ).toBe(expected)
    }
  }
)
it('has no near-limit warning without a snapshot', () => {
  expect(nearLimit(undefined, 2)).toBe(false)
})
it.each(['claude', 'codex'] as const)('finds the owner of %s switch targets', (agent) => {
  const state = defaultState()
  const session = sessionOf('s', { taskId: 'task', agent })
  expect(accountsProject(state, session)).toBeNull()
  state.tasks = [taskOf('task', { projectId: 'p' })]
  const project = {
    id: 'p',
    spaceId: state.spaces[0].id,
    name: 'Repo',
    slug: 'repo',
    repoPath: '/repo',
    secrets: [],
    overrides: { claudeAccountIds: [], codexAccountIds: [] } as {
      claudeAccountIds: string[]
      codexAccountIds: string[]
    }
  }
  state.projects = [project]
  expect(accountsProject(state, session)).toBeNull()
  project.overrides[agent === 'claude' ? 'claudeAccountIds' : 'codexAccountIds'] = ['a']
  expect(accountsProject(state, session)).toBe(project)
})

it('tags shared Board accounts with every owning space without duplicating the account', () => {
  const state = defaultState()
  state.spaces[0].identity.claudeAccountIds = ['a']
  state.spaces.push({ ...structuredClone(state.spaces[0]), id: 'second', name: 'Second' })
  const rows = boardAccounts(state, [snapshot])
  const shared = rows.filter(({ id }) => id === 'a')
  expect(shared).toHaveLength(1)
  expect(shared[0].spaces.map(({ id }) => id)).toEqual(state.spaces.map(({ id }) => id))
  expect(
    boardAccounts(state, [snapshot])[0]
      .spaces.filter(({ id }) => id === 'second')
      .map(({ id }) => id)
  ).toEqual(['second'])
})

it('clamps remaining percentages in account tooltips to the ring scale', () => {
  const text = accountTooltip(
    {
      ...snapshot,
      fiveHour: { usedPct: -20, resetsAt: null },
      weekly: { usedPct: 150, resetsAt: null }
    },
    new Date()
  )
  expect(text).toContain('5-hour: 100% left')
  expect(text).toContain('weekly: 0% left')
  expect(accountTooltip(undefined, new Date())).toContain(t('limits.unavailable'))
})

it('gives every agent but Codex a five-hour window', () => {
  expect(
    ['claude', 'codex', 'grok'].map((vendor) => hasFiveHourWindow(vendor as AgentKind))
  ).toEqual([true, false, true])
})

it('reads only the weekly window for Codex under the ring', () => {
  const both = {
    ...snapshot,
    fiveHour: { usedPct: 99, resetsAt: null },
    weekly: { usedPct: 40, resetsAt: null }
  }
  const used = [both.fiveHour.usedPct, both.weekly.usedPct] as const
  expect(tightestPercent('codex', ...used)).toBe(40)
  expect(tightestPercent('claude', ...used)).toBe(99)
  expect(tightestPercent('codex', undefined, undefined)).toBeUndefined()
})

function ringAccount(id: string, fiveHour?: number, weekly?: number): BoardAccount {
  return {
    id,
    vendor: 'claude',
    label: id,
    accountLabel: id,
    email: null,
    spaces: [],
    snapshot: {
      ...snapshot,
      accountId: id,
      fiveHour: fiveHour === undefined ? null : { usedPct: fiveHour, resetsAt: null },
      weekly: weekly === undefined ? null : { usedPct: weekly, resetsAt: null }
    }
  }
}

const NOW = new Date('2026-11-16T15:30:00Z')
const REACHED = { usedPct: 100, resetsAt: '2026-11-16T17:10:00Z' }
const ELAPSED = { usedPct: 100, resetsAt: '2026-11-16T15:02:00Z' }

function limitedAccount(id: string, resetsAt: string, vendor: AgentKind = 'claude'): BoardAccount {
  const account = ringAccount(id)
  return {
    ...account,
    vendor,
    snapshot: account.snapshot && { ...account.snapshot, weekly: { usedPct: 100, resetsAt } }
  }
}
const grokUnknown: BoardAccount = { ...ringAccount('grok'), vendor: 'grok' }

it('says a window is reached until its reset and not started after it', () => {
  expect(reachedText(REACHED, NOW)).toBe(
    t('limits.reachedReset', { time: resetTime(REACHED.resetsAt) })
  )
  expect(reachedText({ usedPct: 100, resetsAt: null }, NOW)).toBeNull()
  expect(reachedText(ELAPSED, NOW)).toBe(t('limits.resetAt', { time: resetTime(ELAPSED.resetsAt) }))
  expect(reachedText({ usedPct: 80, resetsAt: ELAPSED.resetsAt }, NOW)).toBeNull()
  expect(reachedText(null, NOW)).toBeNull()
})

it('drops only windows whose reached limit has already reset', () => {
  const kept = { usedPct: 40, resetsAt: '2026-11-16T15:02:00Z' }
  expect(withoutElapsed({ ...snapshot, fiveHour: ELAPSED, weekly: kept }, NOW)).toMatchObject({
    fiveHour: null,
    weekly: kept
  })
  expect(withoutElapsed({ ...snapshot, fiveHour: REACHED }, NOW)?.fiveHour).toEqual(REACHED)
  expect(withoutElapsed(undefined, NOW)).toBeUndefined()
})

it('shows the reached limit and the stale reading in the tooltip', () => {
  const text = accountTooltip({ ...snapshot, fiveHour: REACHED, weekly: ELAPSED, stale: true }, NOW)
  expect(text).toContain(
    `5-hour: ${t('limits.reachedReset', { time: resetTime(REACHED.resetsAt) })}`
  )
  expect(text).toContain(`weekly: ${t('limits.resetAt', { time: resetTime(ELAPSED.resetsAt) })}`)
  expect(text).toContain(t('limits.asOf', { time: clockTime(snapshot.fetchedAt) }))
})

const NONE = new Set<string>()
const NO_FREEZE = new Map<string, string | null>()
const at = (usedPct: number, resetsAt: string | null): LimitWindow => ({ usedPct, resetsAt })
function windowsAccount(
  id: string,
  fiveHour: LimitWindow | null,
  weekly: LimitWindow | null,
  vendor: AgentKind = 'claude'
): BoardAccount {
  const account = ringAccount(id)
  return {
    ...account,
    vendor,
    snapshot: account.snapshot && { ...account.snapshot, fiveHour, weekly }
  }
}
const reserves = (
  accounts: BoardAccount[],
  frozen: ReadonlyMap<string, string | null> = NO_FREEZE,
  inUse: ReadonlySet<string> = NONE
): ReturnType<typeof agentReserves> => agentReserves(accounts, frozen, inUse, NOW)
const states = (accounts: BoardAccount[], frozen?: ReadonlyMap<string, string | null>): string[] =>
  reserves(accounts, frozen).map(({ vendor, state }) => `${vendor}:${state}`)

it('says an agent with two accounts with room has room, even while another rests', () => {
  expect(
    states([ringAccount('a', 10), ringAccount('b', 20), limitedAccount('c', REACHED.resetsAt)])
  ).toEqual(['claude:room'])
})

it('says an agent is running low on its last account with room, frozen ones not counted', () => {
  expect(states([ringAccount('a', 10), limitedAccount('b', REACHED.resetsAt)])).toEqual([
    'claude:low'
  ])
  expect(states([ringAccount('a', 10), ringAccount('b', 10)], new Map([['b', null]]))).toEqual([
    'claude:low'
  ])
})

it('says an agent is running low when every account with room is at a fixed 80% of the window closest to its end', () => {
  const soon = '2026-11-16T16:00:00Z'
  const later = '2026-11-20T16:00:00Z'
  const closingHigh = windowsAccount('a', at(80, soon), at(10, later))
  const closingLow = windowsAccount('b', at(10, soon), at(95, later))
  expect(states([closingHigh, windowsAccount('c', at(85, soon), null)])).toEqual(['claude:low'])
  expect(states([closingHigh, closingLow])).toEqual(['claude:room'])
  expect(states([windowsAccount('d', at(79, soon), null), closingHigh])).toEqual(['claude:room'])
})

it('warns about a lone account by the 80% rule only', () => {
  expect(states([ringAccount('a', 50)])).toEqual(['claude:room'])
  expect(states([ringAccount('a', 85)])).toEqual(['claude:low'])
})

it('counts an account with no reading yet as room, not as blocked', () => {
  const unread = { ...ringAccount('a'), snapshot: undefined }
  expect(states([unread, { ...unread, id: 'b' }])).toEqual(['claude:room'])
})

it('says an agent with no account with room is blocked until the first account frees up', () => {
  const later = '2026-11-16T19:00:00Z'
  const blocked = (
    accounts: BoardAccount[],
    frozen: ReadonlyMap<string, string | null>
  ): ReturnType<typeof agentReserves> => reserves(accounts, frozen)
  expect(
    blocked(
      [limitedAccount('a', later), limitedAccount('b', REACHED.resetsAt), ringAccount('c', 10)],
      new Map([['c', null]])
    )
  ).toEqual([{ vendor: 'claude', state: 'blocked', freesAt: REACHED.resetsAt }])
  const thaw = '2026-11-16T16:00:00Z'
  expect(
    blocked([limitedAccount('a', later), ringAccount('b', 10)], new Map([['b', thaw]]))
  ).toEqual([{ vendor: 'claude', state: 'blocked', freesAt: thaw }])
  expect(blocked([limitedAccount('a', later)], new Map([['a', thaw]]))).toEqual([
    { vendor: 'claude', state: 'blocked', freesAt: later }
  ])
  expect(blocked([ringAccount('a', 10)], new Map([['a', null]]))).toEqual([
    { vendor: 'claude', state: 'blocked', freesAt: null }
  ])
  expect(states([limitedAccount('a', ELAPSED.resetsAt), ringAccount('b', 10)])).toEqual([
    'claude:room'
  ])
})

it('marks two agents at once and never Grok', () => {
  const codex = windowsAccount('x', null, at(90, null), 'codex')
  const grok = limitedAccount('g', REACHED.resetsAt, 'grok')
  expect(states([limitedAccount('a', REACHED.resetsAt), codex, grok])).toEqual([
    'claude:blocked',
    'codex:low'
  ])
})

it('names the account the space runs on, else the least used one with room', () => {
  const unread = { ...ringAccount('unread'), snapshot: undefined }
  const accounts = [
    ringAccount('busy', 60),
    unread,
    ringAccount('quiet', 5),
    ringAccount('idle', 10)
  ]
  const inUse = (ids: string[]): string | undefined => {
    const [reserve] = reserves(accounts, NO_FREEZE, new Set(ids))
    return reserve.state === 'blocked' ? undefined : reserve.inUse.label
  }
  expect(inUse([])).toBe('quiet')
  expect(inUse(['busy'])).toBe('busy')
  expect(inUse(['busy', 'idle'])).toBe('idle')
})

function currentOf(...sessions: Partial<Session>[]): ReturnType<typeof currentAgentLimit> {
  const state = defaultState()
  const spaceId = state.spaces[0].id
  state.projects = [projectOf('here', spaceId), projectOf('there', 'other')]
  state.tasks = [taskOf('here', { projectId: 'here' }), taskOf('there', { projectId: 'there' })]
  state.sessions = sessions.map((patch, index) =>
    sessionOf(`s${index}`, { taskId: 'here', hasRunTurn: true, ...patch })
  )
  const accounts = [
    ringAccount('low', 14),
    { ...ringAccount('full', undefined, 96), vendor: 'codex' as const },
    ringAccount('unread')
  ]
  return currentAgentLimit(state, accounts, spaceId, NOW)
}
const LATER = '2026-11-09T12:00:00.000Z'

it('gives the number to the sessions answering now, the fullest of them when several are', () => {
  expect(currentOf({ accountId: 'low', status: 'running' }, { accountId: 'full' })).toEqual({
    vendor: 'claude',
    percent: 14
  })
  expect(
    currentOf({ accountId: 'low', status: 'running' }, { accountId: 'full', status: 'running' })
  ).toEqual({ vendor: 'codex', percent: 96 })
})

it('keeps the number with the session that answered last while none answers', () => {
  expect(
    currentOf(
      { accountId: 'full' },
      { accountId: 'low', lastActiveAt: LATER, archivedAt: LATER },
      { accountId: 'full', hasRunTurn: false, lastActiveAt: '2026-11-10T12:00:00.000Z' }
    )
  ).toEqual({ vendor: 'claude', percent: 14 })
})

it('has no number for another space’s session, for none yet, or without a reading', () => {
  expect(currentOf({ taskId: 'there', accountId: 'low', status: 'running' })).toBeUndefined()
  expect(currentOf()).toBeUndefined()
  expect(currentOf({ accountId: 'unread', status: 'running' })).toBeUndefined()
})

it('writes the hover sentence for each case', () => {
  const resting = limitedAccount('resting', REACHED.resetsAt)
  const time = resetTime(REACHED.resetsAt)
  const hint = (accounts: BoardAccount[], frozen?: ReadonlyMap<string, string | null>): string =>
    limitsHint(reserves(accounts, frozen, new Set(['work'])))
  expect(hint([ringAccount('work', 10), ringAccount('spare', 5)])).toBe(
    'Limits · all accounts have room'
  )
  expect(hint([resting, ringAccount('work', 10), ringAccount('spare', 5)])).toBe(
    `Limits · resting rests until ${time}, Moly uses work`
  )
  expect(hint([resting, ringAccount('work', 82)])).toBe(
    'Limits · Claude running low: last account with room (work, 82%)'
  )
  expect(hint([resting, ringAccount('work', 10)], new Map([['work', null]]))).toBe(
    `Limits · Claude blocked until ${time} — no account left`
  )
  expect(hint([ringAccount('work', 85), ringAccount('spare', 90)])).toBe(
    'Limits · Claude running low: every account with room is at 80% or more (work, 85%)'
  )
})

it('keeps the accounts a space uses and groups them by agent in Claude, Codex, Grok order', () => {
  const space = { ...defaultState().spaces[0], id: 's1' }
  const inSpace = (account: BoardAccount): BoardAccount => ({ ...account, spaces: [space] })
  const accounts = [
    inSpace(grokUnknown),
    inSpace({ ...ringAccount('x'), vendor: 'codex' }),
    inSpace(ringAccount('a')),
    ringAccount('elsewhere'),
    inSpace(ringAccount('b'))
  ]
  const groups = accountsByAgent(accountsInSpace(accounts, 's1'))
  expect(groups.map(({ vendor, accounts }) => [vendor, accounts.map(({ id }) => id)])).toEqual([
    ['claude', ['a', 'b']],
    ['codex', ['x']],
    ['grok', ['grok']]
  ])
  expect(accountsByAgent([ringAccount('a')]).map(({ vendor }) => vendor)).toEqual(['claude'])
})

it('gives a limits row its 5-hour and week figures and leaves unmeasured windows empty', () => {
  const account = ringAccount('a', 37.4, 0)
  expect(limitsRow(account, NOW)).toEqual({
    account,
    fiveHour: 37,
    weekly: 0,
    reached: false,
    resetsAt: null
  })
  expect(limitsRow(ringAccount('none'), NOW)).toMatchObject({
    fiveHour: undefined,
    weekly: undefined,
    resetsAt: null
  })
  expect(limitsRow({ ...ringAccount('n'), snapshot: undefined }, NOW)).toMatchObject({
    fiveHour: undefined,
    weekly: undefined,
    reached: false
  })
  const codex = { ...ringAccount('c', 50, 20), vendor: 'codex' as const }
  expect(limitsRow(codex, NOW)).toMatchObject({ fiveHour: undefined, weekly: 20 })
})

it('dates a limits row by its limit reset, else by its tightest window, and drops elapsed limits', () => {
  expect(limitsRow(limitedAccount('full', REACHED.resetsAt), NOW)).toMatchObject({
    weekly: 100,
    reached: true,
    resetsAt: REACHED.resetsAt
  })
  const dated = (fiveHour: LimitWindow, weekly: LimitWindow): BoardAccount => ({
    ...ringAccount('dated'),
    snapshot: { ...snapshot, accountId: 'dated', fiveHour, weekly }
  })
  const week = { usedPct: 30, resetsAt: '2026-11-20T00:00:00Z' }
  expect(
    limitsRow(dated({ usedPct: 60, resetsAt: '2026-11-16T18:00:00Z' }, week), NOW).resetsAt
  ).toBe('2026-11-16T18:00:00Z')
  expect(
    limitsRow(dated({ usedPct: 60, resetsAt: '2026-11-16T14:30:00Z' }, week), NOW).resetsAt
  ).toBe(week.resetsAt)
  expect(limitsRow(dated({ usedPct: 60, resetsAt: null }, week), NOW).resetsAt).toBe(week.resetsAt)
  expect(limitsRow(limitedAccount('reset', ELAPSED.resetsAt), NOW)).toMatchObject({
    weekly: undefined,
    reached: false,
    resetsAt: null
  })
})

it("does not borrow another window's reset for a reached limit without a reset time", () => {
  const base = ringAccount('undated', 100, 40)
  const account = {
    ...base,
    snapshot: base.snapshot && {
      ...base.snapshot,
      weekly: { usedPct: 40, resetsAt: '2026-11-20T15:30:00Z' }
    }
  }
  expect(limitsRow(account, NOW)).toMatchObject({ reached: true, resetsAt: null })
})

// Local times, so weekdays and clock times read the same in every time zone.
const MONDAY_NOON = new Date(2026, 10, 16, 12, 0)
const localAt = (day: number, hour: number, minute = 0): string =>
  new Date(2026, 10, day, hour, minute).toISOString()

function cellAccount(fiveHour: LimitWindow | null, weekly: LimitWindow | null): BoardAccount {
  const account = ringAccount('cell')
  return {
    ...account,
    snapshot: account.snapshot && { ...account.snapshot, fiveHour, weekly }
  }
}

it('gives a table cell its percentage, a 5-hour countdown and a week day and time', () => {
  const account = cellAccount(
    { usedPct: 29.6, resetsAt: localAt(16, 14, 10) },
    { usedPct: 78, resetsAt: localAt(23, 9) }
  )
  expect(windowCell(account, 'fiveHour', MONDAY_NOON)).toEqual({
    percent: 30,
    tone: 'room',
    reset: 'in 2h 10m'
  })
  expect(windowCell(account, 'weekly', MONDAY_NOON)).toEqual({
    percent: 78,
    tone: 'room',
    reset: 'Mon 09:00'
  })
  const today = cellAccount(null, { usedPct: 10, resetsAt: localAt(16, 18, 40) })
  expect(windowCell(today, 'weekly', MONDAY_NOON)?.reset).toBe('18:40')
  const soon = cellAccount({ usedPct: 10, resetsAt: localAt(16, 12) }, null)
  expect(windowCell(soon, 'fiveHour', new Date(2026, 10, 16, 11, 59, 30))?.reset).toBe('in 1m')
})

it('marks a cell near from 80% and full at the limit, where the reset says when it is back', () => {
  const tone = (usedPct: number): string | undefined =>
    windowCell(
      cellAccount({ usedPct, resetsAt: localAt(16, 18, 40) }, null),
      'fiveHour',
      MONDAY_NOON
    )?.tone
  expect([79.9, 80, 99.9, 100].map(tone)).toEqual(['room', 'near', 'near', 'full'])
  const full = cellAccount(
    { usedPct: 100, resetsAt: localAt(16, 18, 40) },
    {
      usedPct: 100,
      resetsAt: localAt(17, 9)
    }
  )
  expect(windowCell(full, 'fiveHour', MONDAY_NOON)).toEqual({
    percent: 100,
    tone: 'full',
    reset: '⏸ back 18:40'
  })
  expect(windowCell(full, 'weekly', MONDAY_NOON)?.reset).toBe('⏸ back Tue 09:00')
})

it('leaves a cell empty for a window the agent lacks, an unread one or a limit that already reset', () => {
  const both = cellAccount(
    { usedPct: 50, resetsAt: localAt(16, 14) },
    { usedPct: 20, resetsAt: null }
  )
  expect(windowCell({ ...both, vendor: 'codex' }, 'fiveHour', MONDAY_NOON)).toBeNull()
  expect(windowCell({ ...both, vendor: 'codex' }, 'weekly', MONDAY_NOON)?.percent).toBe(20)
  expect(windowCell({ ...both, snapshot: undefined }, 'weekly', MONDAY_NOON)).toBeNull()
  expect(windowCell(cellAccount(null, null), 'fiveHour', MONDAY_NOON)).toBeNull()
  const elapsed = cellAccount({ usedPct: 100, resetsAt: localAt(16, 11) }, null)
  expect(windowCell(elapsed, 'fiveHour', MONDAY_NOON)).toBeNull()
})

it('gives a cell no reset line when the reset time is unknown or already past, and a full one says so', () => {
  const account = cellAccount(
    { usedPct: 40, resetsAt: localAt(16, 11) },
    { usedPct: 100, resetsAt: null }
  )
  expect(windowCell(account, 'fiveHour', MONDAY_NOON)).toEqual({
    percent: 40,
    tone: 'room',
    reset: null
  })
  expect(windowCell(account, 'weekly', MONDAY_NOON)).toEqual({
    percent: 100,
    tone: 'full',
    reset: t('limits.reached')
  })
})

it('lists the live weekly window of each model in family order, with its tone and reset', () => {
  const base = cellAccount(null, { usedPct: 62, resetsAt: localAt(19, 9) })
  const account = {
    ...base,
    snapshot: base.snapshot && {
      ...base.snapshot,
      weeklyModels: [
        { family: 'sonnet' as const, usedPct: 41.4, resetsAt: localAt(23, 9) },
        { family: 'opus' as const, usedPct: 100, resetsAt: localAt(17, 11) },
        { family: 'fable' as const, usedPct: 86, resetsAt: localAt(23, 9) },
        { family: 'haiku' as const, usedPct: 100, resetsAt: localAt(16, 11) }
      ]
    }
  }
  expect(modelRows(account, MONDAY_NOON)).toEqual([
    { family: 'fable', percent: 86, tone: 'near', reset: 'Mon 09:00' },
    { family: 'opus', percent: 100, tone: 'full', reset: '⏸ back Tue 11:00' },
    { family: 'sonnet', percent: 41, tone: 'room', reset: 'Mon 09:00' }
  ])
  expect(modelRows({ ...account, snapshot: undefined }, MONDAY_NOON)).toEqual([])
})

it('shows a Grok account its week spend until one of its limits is reached', () => {
  const grok = { ...cellAccount({ usedPct: 60, resetsAt: null }, null), vendor: 'grok' as const }
  expect(showsWeekSpend(grok, MONDAY_NOON)).toBe(true)
  expect(showsWeekSpend({ ...grok, vendor: 'claude' }, MONDAY_NOON)).toBe(false)
  const blocked = cellAccount({ usedPct: 100, resetsAt: localAt(16, 18) }, null)
  expect(showsWeekSpend({ ...blocked, vendor: 'grok' }, MONDAY_NOON)).toBe(false)
})

it('says until when a frozen account is back: the day, the time today, or plain frozen', () => {
  expect(frozenTag(localAt(23, 9), MONDAY_NOON)).toBe('❄ until Mon')
  expect(frozenTag(localAt(16, 18, 40), MONDAY_NOON)).toBe('❄ until 18:40')
  expect(frozenTag(null, MONDAY_NOON)).toBe('❄ frozen')
})
