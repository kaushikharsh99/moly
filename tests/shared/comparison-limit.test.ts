import { expect, it } from 'vitest'
import { defaultState } from '../../src/main/store'
import { accountsUsed, noteLeftAccount, overAccountLimit } from '../../src/shared/comparison-limit'
import type { AppState } from '../../src/shared/types'
import { comparisonFor, memberFor } from '../fixtures/comparison'
import { sessionOf } from '../fixtures/session'

function comparing(maxAccounts: 2 | 3): AppState {
  const state = defaultState()
  state.settings.compare.maxAccounts = maxAccounts
  state.comparisons = [comparisonFor([memberFor('claude'), memberFor('codex')])]
  state.sessions = (['claude', 'codex'] as const).map((agent) =>
    sessionOf(agent, { agent, accountId: `${agent}-account` })
  )
  return state
}

it('counts the accounts agents run on, moved to and moved off, but none of an agent that never started', () => {
  const state = comparing(3)
  const [comparison] = state.comparisons
  comparison.members.push(memberFor('grok', { taskId: null, notStarted: 'No room' }))
  noteLeftAccount(state, 'claude', 'claude-account')
  state.sessions[0].accountId = 'second'
  noteLeftAccount(state, 'claude', 'second')
  noteLeftAccount(state, 'claude', 'second')
  noteLeftAccount(state, 'claude', null)
  noteLeftAccount(state, 'elsewhere', 'other')
  state.sessions[0].accountId = 'third'
  expect([...accountsUsed(state, comparison)].toSorted()).toEqual([
    'claude-account',
    'codex-account',
    'second',
    'third'
  ])
  expect(comparison.leftAccounts).toEqual(['claude-account', 'second'])
})

it('stops only an undecided comparison, and only at one account more than its limit', () => {
  const state = comparing(2)
  expect(overAccountLimit(state, 'claude', 'second')).toBe(true)
  expect(overAccountLimit(state, 'claude', 'claude-account')).toBe(false)
  expect(overAccountLimit(state, 'own task', 'second')).toBe(false)
  state.settings.compare.maxAccounts = 3
  expect(overAccountLimit(state, 'claude', 'second')).toBe(false)
  state.sessions[1].accountId = 'other'
  expect(overAccountLimit(state, 'claude', 'second')).toBe(true)
  state.comparisons[0].decision = { kind: 'pick', agent: 'claude', step: 'done' }
  expect(overAccountLimit(state, 'claude', 'second')).toBe(false)
})
