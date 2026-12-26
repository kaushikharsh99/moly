import { beforeEach, describe, expect, it } from 'vitest'
import { defaultState, parseState } from '../../src/main/store'
import {
  comparisonPhase,
  dropBrokenComparisons,
  endedTurn,
  followPickedMerge,
  forgetComparedTask,
  held,
  linkMember,
  memberState,
  memberWord,
  pickable,
  unsent,
  type Comparison,
  type ComparisonMember,
  type Decision
} from '../../src/shared/comparison'
import type { AppState, Session } from '../../src/shared/types'
import { t } from '../../src/renderer/src/strings/t'
import { comparisonFor, memberFor } from '../fixtures/comparison'
import { sessionOf, taskOf } from '../fixtures/session'

const FINISHED = {
  ended: { outcome: 'finished' as const, message: 'Done', account: 'Work', workMs: 5 }
}
let state: AppState
let comparison: Comparison

const sessionAt = (index: number): Session => state.sessions[index]

function addProject(): void {
  state.projects.push({
    id: 'project',
    spaceId: state.spaces[0].id,
    repoPath: '/repo',
    name: 'repo',
    slug: 'repo',
    secrets: [],
    overrides: {}
  })
}

beforeEach(() => {
  state = defaultState()
  addProject()
  state.tasks = [taskOf('claude'), taskOf('codex')]
  state.sessions = [
    sessionOf('claude', { hasRunTurn: true }),
    sessionOf('codex', { agent: 'codex', hasRunTurn: true })
  ]
  comparison = comparisonFor([memberFor('claude', FINISHED), memberFor('codex', FINISHED)])
  state.comparisons = [comparison]
})

describe('what a comparison holds', () => {
  const decided = (decision: Decision): boolean[] => {
    comparison.decision = decision
    return ['claude', 'codex'].map((id) => held(state, id))
  }

  it('holds every task until the pick is merged, then only the ones on their way out', () => {
    expect([held(state, 'claude'), held(state, 'codex'), held(state, 'other')]).toEqual([
      true,
      true,
      false
    ])
    expect(decided({ kind: 'pick', agent: 'claude', step: 'merging' })).toEqual([true, true])
    expect(decided({ kind: 'pick', agent: 'claude', step: 'discarding' })).toEqual([false, true])
    expect(decided({ kind: 'pick', agent: 'claude', step: 'done' })).toEqual([false, true])
    expect(decided({ kind: 'keep', agent: 'claude', step: 'discarding' })).toEqual([false, true])
    expect(decided({ kind: 'reject', step: 'discarding' })).toEqual([true, true])
  })
})

describe('the state of a member', () => {
  const stateOf = (session: Partial<Session>, member: Partial<ComparisonMember> = {}): string => {
    Object.assign(sessionAt(0), session)
    return memberState(state, { ...comparison.members[0], ...member })
  }

  it.each([
    ['running', { status: 'running' as const }, {}],
    ['running', { status: 'queued' as const }, {}],
    ['failed', { status: 'error' as const }, {}],
    ['failed', {}, { taskId: null, branch: null, notStarted: 'No account' }],
    ['paused', { pausedUntil: '2026-11-08T13:00:00Z' }, {}],
    ['paused', { status: 'error' as const, pausedUntil: '2026-11-08T13:00:00Z' }, {}],
    ['paused', { quitWork: [] }, {}],
    ['finished', {}, {}],
    ['starting', { hasRunTurn: false }, { ended: undefined }],
    ['stopped', {}, { ended: undefined }],
    ['starting', {}, { taskId: null, branch: null }],
    ['removed', {}, { taskId: null }]
  ])('is %s', (expected, session, member) => {
    expect(stateOf(session, member)).toBe(expected)
  })

  it('goes by a second session of the worktree that still works', () => {
    state.sessions.push(sessionOf('more', { taskId: 'claude', status: 'running' }))
    expect(memberState(state, comparison.members[0])).toBe('running')
  })

  it('follows the session it was continued in', () => {
    Object.assign(sessionAt(0), { supersededBy: 'next', status: 'error' })
    state.sessions.push(sessionOf('next', { taskId: 'claude', hasRunTurn: true }))
    expect(memberState(state, comparison.members[0])).toBe('finished')
  })

  it('can be picked only at rest and once its agent did some work', () => {
    const [member] = comparison.members
    expect(pickable(state, member)).toBe(true)
    sessionAt(0).hasRunTurn = false
    expect(pickable(state, member)).toBe(false)
    Object.assign(sessionAt(0), { hasRunTurn: true, status: 'running' })
    expect(pickable(state, member)).toBe(false)
    expect(pickable(state, { ...member, taskId: null })).toBe(false)
  })
})

describe('the phase of a comparison', () => {
  it('is ready once every agent finished, failed or was stopped, and running while one is not', () => {
    expect(comparisonPhase(state, comparison)).toBe('ready')
    sessionAt(0).status = 'error'
    comparison.members[1] = memberFor('codex', {
      ended: { outcome: 'stopped', message: '', account: 'Lab', workMs: 1 }
    })
    expect(comparisonPhase(state, comparison)).toBe('ready')
    sessionAt(1).status = 'running'
    expect(comparisonPhase(state, comparison)).toBe('running')
    comparison.decision = { kind: 'reject', step: 'discarding' }
    expect(comparisonPhase(state, comparison)).toBe('deciding')
    comparison.decision = { kind: 'reject', step: 'done' }
    expect(comparisonPhase(state, comparison)).toBe('decided')
  })

  it('says in words what the decision made of each agent', () => {
    const word = (index: number, waits = false): string =>
      memberWord(state, comparison, comparison.members[index], waits)
    expect(word(0)).toBe('finished')
    sessionAt(0).status = 'running'
    expect(word(0, true)).toBe('waiting')
    sessionAt(0).status = 'idle'
    comparison.decision = { kind: 'pick', agent: 'claude', step: 'done', commit: 'c' }
    comparison.members[1].taskId = null
    expect([word(0), word(1)]).toEqual(['merged', 'discarded'])
    comparison.decision.undone = true
    expect(word(0)).toBe('undone')
  })
})

describe('keeping the record in step with the tasks', () => {
  it('links a made task and forgets a deleted one, dropping an undecided comparison with its last', () => {
    comparison.members[0] = memberFor('claude', { taskId: null, sessionId: null, branch: null })
    linkMember(state, 'comparison', 'claude', { taskId: 't', sessionId: 's', branch: 'moly/t' })
    expect(comparison.members[0]).toMatchObject({ taskId: 't', sessionId: 's', branch: 'moly/t' })
    expect(() =>
      linkMember(state, 'comparison', 'grok', { taskId: 't', sessionId: 's', branch: 'b' })
    ).toThrow(t('compare.notCompared', { agent: t('vendor.grok') }))
    forgetComparedTask(state, 't')
    expect(comparison.members[0].taskId).toBeNull()
    forgetComparedTask(state, 'codex')
    expect(state.comparisons).toEqual([])
  })

  it('keeps a decided comparison to read once every task is gone', () => {
    comparison.decision = { kind: 'reject', step: 'discarding' }
    forgetComparedTask(state, 'claude')
    forgetComparedTask(state, 'codex')
    expect(state.comparisons).toEqual([comparison])
  })

  it('follows an undo and a second merge of the picked task only', () => {
    comparison.decision = { kind: 'pick', agent: 'claude', step: 'done', commit: 'one' }
    followPickedMerge(state, 'codex')
    expect(comparison.decision.undone).toBeUndefined()
    followPickedMerge(state, 'claude')
    expect(comparison.decision).toMatchObject({ commit: 'one', undone: true })
    state.tasks[0].localMerge = { merge: { before: 'a', commit: 'two', tip: 'b' } }
    followPickedMerge(state, 'claude')
    expect(comparison.decision).toMatchObject({ commit: 'two', undone: false })
  })

  it('knows a text that was never sent from one that waits or ran', () => {
    const member = memberFor('claude', { sent: undefined })
    expect(unsent(state, member)).toBe(false)
    sessionAt(0).hasRunTurn = false
    expect(unsent(state, member)).toBe(true)
    expect(unsent(state, { ...member, sent: true })).toBe(false)
    state.pendingPrompts = [{ id: 'p', sessionId: 'claude' } as AppState['pendingPrompts'][number]]
    expect(unsent(state, member)).toBe(false)
  })
})

it('keeps how a turn ended with its account and the time all of its turns took', () => {
  sessionAt(0).cost = { workMs: 40, reported: 0, todayUsd: 0, day: '2026-11-08' }
  const turn = { finalMessage: 'Done', stopReason: 'end_turn', error: null }
  const account = t('accounts.defaultLogin')
  expect(endedTurn(state, sessionAt(0), turn)).toEqual({
    outcome: 'finished',
    message: 'Done',
    account,
    workMs: 40
  })
  expect(endedTurn(state, sessionAt(0), { ...turn, stopReason: 'cancelled' }).outcome).toBe(
    'stopped'
  )
  expect(endedTurn(state, sessionAt(0), { ...turn, error: new Error('Gone') })).toMatchObject({
    outcome: 'failed',
    error: 'Gone'
  })
})

describe('the saved comparisons', () => {
  const loaded = (): AppState | null => parseState(JSON.stringify(state))

  it('load as they were, and a file from before them loads with none', () => {
    expect(loaded()?.comparisons).toEqual([comparison])
    Reflect.deleteProperty(state, 'comparisons')
    expect(loaded()?.comparisons).toEqual([])
  })

  it('drop links to tasks that are gone and comparisons without a project', () => {
    state.tasks = [state.tasks[0]]
    dropBrokenComparisons(state)
    expect(state.comparisons[0].members.map(({ taskId }) => taskId)).toEqual(['claude', null])
    state.projects = []
    dropBrokenComparisons(state)
    expect(state.comparisons).toEqual([])
  })

  it('keep what each result changed and what its checks said', () => {
    Object.assign(comparison.members[0], {
      changes: {
        commit: 'c',
        files: [{ path: 'a.png', added: null, removed: null }],
        total: { files: 1, added: 0, removed: 0 },
        uncommitted: 0
      },
      tests: { commit: 'c', result: 'none', why: 'noCommand' },
      review: { steps: [{ skill: 'review', status: 'passed' }], stuck: false, fixed: 1, left: 0 }
    })
    expect(loaded()?.comparisons).toEqual([comparison])
    Reflect.set(comparison.members[0], 'tests', { commit: 'c', result: 'fine' })
    expect(loaded()).toBeNull()
  })

  it.each([
    ['an unknown agent', (): void => void Reflect.set(comparison.members[0], 'agent', 'gpt')],
    ['one agent twice', (): void => void (comparison.members[1].agent = 'claude')],
    ['a single member', (): void => void comparison.members.pop()],
    ['an unknown step', (): void => void Reflect.set(comparison, 'decision', { kind: 'pick' })],
    [
      'a pick of an agent that was not compared',
      (): void => void (comparison.decision = { kind: 'pick', agent: 'grok', step: 'done' })
    ],
    ['a missing text', (): void => void Reflect.deleteProperty(comparison, 'text')]
  ])('with %s refuse the file', (_, spoil) => {
    spoil()
    expect(loaded()).toBeNull()
  })
})
