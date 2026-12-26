import { beforeEach, describe, expect, it } from 'vitest'
import { defaultState } from '../../src/main/store'
import { checksOf } from '../../src/renderer/src/compare-checks'
import { plural, t } from '../../src/renderer/src/strings/t'
import type { Comparison, ComparisonMember, MemberTests } from '../../src/shared/comparison'
import {
  memberTally,
  reviewOf,
  suggestionOf,
  tallyOf,
  verdictOf
} from '../../src/shared/comparison-results'
import type { AppState, SessionWork, WorkItem } from '../../src/shared/types'
import { comparisonFor, memberFor } from '../fixtures/comparison'
import { sessionOf, taskOf } from '../fixtures/session'

type Status = WorkItem['steps'][number]['status']

function workOf(status: Status, patch: Partial<WorkItem> = {}, left = 0): SessionWork {
  return {
    chain: 'c',
    unchecked: [],
    items: [
      {
        id: 'W1',
        title: 'Tags',
        state: 'done',
        steps: [{ skill: 'review', status, findings: 0 }],
        fixes: 'none',
        counts: { found: left, outside: 0, applied: 0, rejected: left },
        nudges: 0,
        ...patch
      }
    ]
  }
}

const passed: MemberTests = { commit: 'tip', result: 'passed', passed: 3 }
const failed: MemberTests = { commit: 'tip', result: 'failed', passed: 2, failed: 1 }
const absent: MemberTests = { commit: 'tip', result: 'none', why: 'noCommand' }
const report = (open: string): string => `## What changed\nTags\n## Left open\n${open}`

function finished(message: string, tests: MemberTests | undefined): Partial<ComparisonMember> {
  return {
    ended: { outcome: 'finished', message, account: 'Work', workMs: 1 },
    changes: {
      commit: 'tip',
      files: [{ path: 'a', added: 1, removed: 0 }],
      total: { files: 1, added: 1, removed: 0 },
      uncommitted: 0
    },
    tests
  }
}

let state: AppState
let comparison: Comparison

function compare(claude: Partial<ComparisonMember>, codex: Partial<ComparisonMember>): void {
  comparison = comparisonFor([memberFor('claude', claude), memberFor('codex', codex)])
  state.comparisons = [comparison]
}

beforeEach(() => {
  state = defaultState()
  state.tasks = [taskOf('claude'), taskOf('codex')]
  state.sessions = [
    sessionOf('claude', { hasRunTurn: true }),
    sessionOf('codex', { hasRunTurn: true })
  ]
})

describe('what the checks reported', () => {
  const kindOf = (...input: Parameters<typeof tallyOf>): string | undefined =>
    verdictOf(tallyOf(...input))?.kind

  it('never takes an absent or unfinished check for a pass', () => {
    expect(reviewOf(undefined)).toBeUndefined()
    expect(reviewOf({ chain: 'c', items: [], unchecked: [] })).toBeUndefined()
    expect(kindOf(undefined, undefined)).toBeUndefined()
    expect(kindOf(undefined, absent)).toBeUndefined()
    expect(kindOf(reviewOf(workOf('self-check')), undefined)).toBeUndefined()
    expect(kindOf(reviewOf(workOf('skipped')), absent)).toBeUndefined()
    expect(kindOf(reviewOf(workOf('waiting')), passed)).toBe('waiting')
  })

  it('says the worst first', () => {
    expect(kindOf(reviewOf(workOf('passed')), failed)).toBe('failed')
    expect(kindOf(reviewOf(workOf('waiting', { state: 'stuck' })), passed)).toBe('failed')
    expect(kindOf(reviewOf(workOf('passed', {}, 2)), passed)).toBe('left')
    expect(verdictOf(tallyOf(reviewOf(workOf('passed')), passed))).toEqual({
      kind: 'passed',
      count: 2
    })
  })

  it('takes the weakest status of a step several work items went through', () => {
    const work = workOf('passed')
    work.items.push(...workOf('waiting').items)
    expect(reviewOf(work)?.steps).toEqual([{ skill: 'review', status: 'waiting' }])
  })

  it('goes by the tests of the commit the branch is at, and by the record once decided', () => {
    compare(finished('', { ...passed, commit: 'older' }), finished('', passed))
    expect(memberTally(state, comparison, comparison.members[0]).passed).toBe(0)
    state.sessions[1].work = workOf('passed')
    expect(memberTally(state, comparison, comparison.members[1]).passed).toBe(2)
    comparison.decision = { kind: 'reject', step: 'done' }
    expect(memberTally(state, comparison, comparison.members[1]).passed).toBe(1)
  })

  it('shows a row for a check that ran and a sentence for one that did not', () => {
    const o = { preset: true, runs: false }
    expect(checksOf({}, reviewOf(workOf('passed', {}, 2)), failed, o)).toEqual({
      rows: [
        { name: 'review', glyph: 'done', told: t('compare.result.step.passed') },
        {
          name: t('compare.result.remarks'),
          glyph: 'waiting',
          told: plural('compare.result.left', 2)
        },
        {
          name: t('compare.result.tests'),
          glyph: 'error',
          told: t('compare.result.testsFailed', { failed: 1, total: 3 })
        }
      ],
      notes: []
    })
    expect(checksOf({}, undefined, absent, o)).toEqual({
      rows: [],
      notes: [t('compare.result.noReview'), t('compare.result.noTests.noCommand')]
    })
    expect(checksOf({}, undefined, undefined, { preset: false, runs: false })).toEqual({
      rows: [],
      notes: [t('compare.result.noTests.unknown')]
    })
  })
})

describe('the suggestion', () => {
  const suggested = (): unknown => suggestionOf(state, comparison)

  it('is the only result with a passed check and no failed one', () => {
    compare(finished('', passed), finished('', failed))
    expect(suggested()).toEqual({ agent: 'claude', why: 'only' })
  })

  it('goes by checks passed, then remarks left, never by what the agents say they left open', () => {
    compare(finished('', passed), finished('', passed))
    state.sessions[1].work = workOf('passed')
    expect(suggested()).toEqual({ agent: 'codex', why: 'checks' })
    state.sessions[0].work = workOf('passed', {}, 1)
    expect(suggested()).toEqual({ agent: 'codex', why: 'remarks' })
    state.sessions[0].work = workOf('passed')
    compare(finished(report('- A\n- B'), passed), finished(report('- A'), passed))
    expect(suggested()).toBeNull()
  })

  it('is none on a tie and when no check ran', () => {
    compare(finished(report('- A'), passed), finished(report('- B'), passed))
    expect(suggested()).toBeNull()
    compare(finished(report('Nothing'), absent), finished(report('- B'), absent))
    expect(suggested()).toBeNull()
  })

  it.each([
    ['uncommitted work', { changes: { ...changesOf(), uncommitted: 1 } }],
    ['no change', { changes: { ...changesOf(), total: { files: 0, added: 0, removed: 0 } } }],
    [
      'a failed agent',
      { ended: { outcome: 'failed' as const, message: '', account: '', workMs: 0 } }
    ]
  ])('passes over %s', (_, patch) => {
    compare({ ...finished('', passed), ...patch }, finished('', failed))
    expect(suggested()).toBeNull()
  })

  it('waits for every agent and every test, and goes once decided', () => {
    compare(finished('', passed), finished('', undefined))
    expect(suggested()).toBeNull()
    compare(finished('', passed), finished('', failed))
    state.sessions[1].status = 'running'
    expect(suggested()).toBeNull()
    state.sessions[1].status = 'idle'
    comparison.decision = { kind: 'pick', agent: 'claude', step: 'done' }
    expect(suggested()).toBeNull()
  })
})

function changesOf(): NonNullable<ComparisonMember['changes']> {
  const { changes } = finished('', undefined)
  if (!changes) throw new Error('No changes')
  return changes
}
