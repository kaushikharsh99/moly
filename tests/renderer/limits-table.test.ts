// @vitest-environment jsdom
import { createElement } from 'react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { defaultState } from '../../src/main/store'
import { LimitsTable } from '../../src/renderer/src/components/LimitsTable'
import { useMoly } from '../../src/renderer/src/store'
import { clockTime, resetTime } from '../../src/renderer/src/format'
import { t } from '../../src/renderer/src/strings/t'
import { render } from '../fixtures/dom'
import type { AgentKind, LimitSnapshot } from '../../src/shared/types'

const NOW = Date.parse('2026-11-17T12:00:00Z')
const at = (minutes: number): string => new Date(NOW + minutes * 60_000).toISOString()
const initial = useMoly.getState()
beforeEach(() => {
  vi.useFakeTimers({ now: NOW })
  useMoly.setState(initial, true)
})
afterEach(() => vi.useRealTimers())

function cells(container: ParentNode, id: string): string[] {
  const row = container.querySelector(`tr[data-limits-row="${id}"]`)
  if (!row) throw new Error(`Missing row ${id}`)
  return [...row.querySelectorAll('td')].map((cell) => cell.textContent ?? '')
}

function table(prepare: (limits: LimitSnapshot[]) => void = () => {}): HTMLElement {
  const state = defaultState()
  state.spaces[0].name = 'Personal'
  state.spaces[0].identity.claudeAccountIds = ['claude', 'full']
  state.spaces[0].identity.codexAccountIds = ['codex']
  state.spaces[0].identity.grokAccountId = 'grok'
  state.spaces.push({ ...structuredClone(state.spaces[0]), id: 'work', name: 'Work' })
  state.spaces[1].identity.codexAccountIds = []
  state.spaces[1].identity.claudeAccountIds = ['claude']
  const accounts: [string, AgentKind][] = [
    ['claude', 'claude'],
    ['full', 'claude'],
    ['codex', 'codex'],
    ['spare', 'claude'],
    ['grok', 'grok'],
    ['grokFull', 'grok']
  ]
  state.aiAccounts = accounts.map(([id, vendor]) => ({
    id,
    vendor,
    label: `${id} account`,
    email: null,
    configDir: `/${id}`,
    createdAt: ''
  }))
  const snapshot = (
    accountId: string,
    fiveHour: number | null,
    weekly: number,
    reset: number
  ): LimitSnapshot => ({
    accountId,
    fiveHour: fiveHour === null ? null : { usedPct: fiveHour, resetsAt: at(reset) },
    weekly: { usedPct: weekly, resetsAt: at(reset * 10) },
    fetchedAt: new Date(NOW).toISOString(),
    source: 'live-event',
    stale: false
  })
  const limits = [
    snapshot('claude', 20, 10, 90),
    snapshot('full', 100, 40, 30),
    snapshot('codex', null, 55, 120),
    snapshot('grokFull', null, 100, 6)
  ]
  prepare(limits)
  useMoly.setState({ state, limits })
  state.grokUsage = [
    { accountId: 'grok', endedAt: new Date(NOW).toISOString(), costUsdTicks: 5e9, tokens: 5 }
  ]
  return render(createElement(LimitsTable, { state })).container
}

it('shows each account with both windows, its reset and the spaces that use it', () => {
  const container = table()
  expect([...container.querySelectorAll('th')].map((th) => th.textContent)).toEqual([
    'Account',
    '5 hours',
    'Week',
    'Reset',
    'Spaces'
  ])
  expect(cells(container, 'claude')).toEqual([
    'claude accountClaude',
    '20%',
    '10%',
    'resets in 1h',
    'PersonalWork'
  ])
  expect(cells(container, 'full')[3]).toBe(`Limit reached · resets ${resetTime(at(30))}`)
})

it('shows a sub-row per model under its account, marking a used-up model by shape and word', () => {
  const container = table((limits) => {
    limits[0].weeklyModels = [
      { family: 'sonnet', usedPct: 41, resetsAt: at(60) },
      { family: 'opus', usedPct: 100, resetsAt: at(120) }
    ]
  })
  const models = [...container.querySelectorAll('tr[data-limits-model]')]
  expect(models.map((row) => row.getAttribute('data-limits-model'))).toEqual([
    'claude:opus',
    'claude:sonnet'
  ])
  const opus = models[0]
  expect(opus.previousElementSibling?.getAttribute('data-limits-row')).toBe('claude')
  expect(opus.textContent).toContain('Opus weekly')
  expect(opus.textContent).toContain('Full')
  expect(opus.textContent).toContain('100%')
  expect(opus.querySelector('svg[aria-hidden]')).not.toBeNull()
  expect(models[1].querySelector('svg')).toBeNull()
  expect(container.querySelector('tr[data-limits-model^="codex"]')).toBeNull()
  expect(opus.querySelector('.bar.patterned.full')).not.toBeNull()
})

it('shows no model rows for an account that is signed out', () => {
  useMoly.setState({
    accountHealth: {
      claude: { id: 'claude', kind: 'claude', checkedAt: '', state: 'signed-out', detail: null }
    }
  })
  const container = table((limits) => {
    limits[0].weeklyModels = [{ family: 'opus', usedPct: 100, resetsAt: at(120) }]
  })
  expect(container.querySelector('tr[data-limits-model]')).toBeNull()
})

it('shows a dash for every limit that is not measured', () => {
  const container = table()
  expect(cells(container, 'codex').slice(1, 3)).toEqual(['—', '55%'])
  expect(cells(container, 'spare')).toEqual(['spare accountClaude', '—', '—', '—', '—'])
})

it('shows a Grok account its week spend until it reaches its limit, then the reset', () => {
  const container = table()
  expect(cells(container, 'grok')[3]).toBe('$0.50 this week')
  expect(cells(container, 'grokFull')[3]).toBe(`Limit reached · resets ${resetTime(at(60))}`)
})

it('marks a stale reading with its time and a signed-out account instead of its numbers', () => {
  useMoly.setState({
    accountHealth: {
      codex: { id: 'codex', kind: 'codex', checkedAt: '', state: 'signed-out', detail: null }
    }
  })
  const container = table((limits) => {
    limits[0].stale = true
  })
  expect(cells(container, 'claude')[0]).toBe(
    `claude accountClaude${t('limits.asOf', { time: clockTime(new Date(NOW).toISOString()) })}`
  )
  expect(cells(container, 'codex')).toEqual(['codex accountCodex', 'Signed out', 'Personal'])
})

it('says so when there are no agent accounts', () => {
  const state = { ...defaultState(), spaces: [] }
  useMoly.setState({ state, limits: [] })
  const { container } = render(createElement(LimitsTable, { state }))
  expect(container.querySelector('table')).toBeNull()
  expect(container.textContent).toBe('No agent accounts yet.')
})
