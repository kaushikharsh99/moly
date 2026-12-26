import {
  comparisonPhase,
  memberSession,
  memberState,
  type Comparison,
  type ComparisonMember,
  type MemberReview,
  type MemberTests
} from './comparison'
import type { AgentKind, AppState, SessionWork, WorkItem } from './types'

type StepStatus = WorkItem['steps'][number]['status']

// The weakest status counts when several work items took the same step.
const WEAKEST: readonly StepStatus[] = ['waiting', 'skipped', 'self-check', 'passed']

// What the review preset's checks reported. Undefined when none ran, which is never a pass.
export function reviewOf(work: SessionWork | undefined): MemberReview | undefined {
  const items = work?.items.filter(({ steps }) => steps.length > 0) ?? []
  if (items.length === 0) return undefined
  const steps = new Map<string, StepStatus>()
  for (const { skill, status } of items.flatMap((item) => item.steps)) {
    const known = steps.get(skill)
    if (known === undefined || WEAKEST.indexOf(status) < WEAKEST.indexOf(known))
      steps.set(skill, status)
  }
  const sum = (count: 'applied' | 'rejected'): number =>
    items.reduce((total, { counts }) => total + counts[count], 0)
  return {
    steps: [...steps].map(([skill, status]) => ({ skill, status })),
    stuck: items.some(({ state }) => state === 'stuck'),
    fixed: sum('applied'),
    left: sum('rejected')
  }
}

// Live until the decision, which saves what it found, as the sessions go after it.
export function memberReview(
  state: AppState,
  { decision }: Comparison,
  member: ComparisonMember
): MemberReview | undefined {
  return decision ? member.review : reviewOf(memberSession(state, member)?.work)
}

// The tests that ran on the commit the branch is at now.
export function currentTests({ changes, tests }: ComparisonMember): MemberTests | undefined {
  return changes && tests?.commit === changes.commit ? tests : undefined
}

// Whether that result stands. One that never got going is tried again, as what stopped it may have
// been put right since.
export function testsSettled(member: ComparisonMember): boolean {
  const tests = currentTests(member)
  if (!tests) return false
  return tests.result !== 'none' || (tests.why !== 'dependencies' && tests.why !== 'notStarted')
}

export interface Tally {
  passed: number
  failed: number
  // Checks that have not reported yet.
  waiting: number
  // Remarks the agent did not act on.
  left: number
}

// Counts only what a real run reported: a check the agent did on its own work or skipped is neither
// a pass nor a failure.
export function tallyOf(review: MemberReview | undefined, tests: MemberTests | undefined): Tally {
  const steps = (status: StepStatus): number =>
    review?.steps.filter((step) => step.status === status).length ?? 0
  const count = (yes: boolean | undefined): number => (yes ? 1 : 0)
  return {
    passed: steps('passed') + count(tests?.result === 'passed'),
    failed: count(review?.stuck) + count(tests?.result === 'failed'),
    waiting: review?.stuck ? 0 : steps('waiting'),
    left: review?.left ?? 0
  }
}

export function memberTally(
  state: AppState,
  comparison: Comparison,
  member: ComparisonMember
): Tally {
  return tallyOf(memberReview(state, comparison, member), currentTests(member))
}

export type Verdict = { kind: keyof Tally; count: number }

// The one thing to say first about a result's checks; null when none ran.
export function verdictOf(tally: Tally): Verdict | null {
  const kind = (['failed', 'waiting', 'left', 'passed'] as const).find((kind) => tally[kind] > 0)
  return kind ? { kind, count: tally[kind] } : null
}

// Its tests can be run: the agent is at rest and all it did is in commits.
export function testable(state: AppState, member: ComparisonMember): boolean {
  const { changes } = member
  return (
    changes !== undefined &&
    changes.uncommitted === 0 &&
    changes.total.files > 0 &&
    memberState(state, member) === 'finished'
  )
}

export interface Suggestion {
  agent: AgentKind
  // What set it apart: no other result qualifies, or it is ahead on this.
  why: 'only' | (typeof AHEAD)[number]
}

// In the order they count.
const AHEAD = ['checks', 'remarks'] as const

type Candidate = { agent: AgentKind } & Record<(typeof AHEAD)[number], number>

// Only a finished, committed result that passed a check and failed none can be suggested. None is
// while anything still runs, or when no result is ahead of the rest. What the agents
// say of their own work counts for nothing: the one that admits less would win.
export function suggestionOf(state: AppState, comparison: Comparison): Suggestion | null {
  if (comparisonPhase(state, comparison) !== 'ready') return null
  const finished = comparison.members.filter((member) => testable(state, member))
  if (finished.some((member) => !currentTests(member))) return null
  const [best, next] = finished
    .flatMap((member): Candidate[] => {
      const { passed, failed, waiting, left } = memberTally(state, comparison, member)
      if (passed === 0 || failed > 0 || waiting > 0) return []
      return [
        {
          agent: member.agent,
          checks: -passed,
          remarks: left
        }
      ]
    })
    .sort(byLead)
  if (!best) return null
  if (!next) return { agent: best.agent, why: 'only' }
  const why = AHEAD.find((key) => best[key] !== next[key])
  return why ? { agent: best.agent, why } : null
}

function byLead(a: Candidate, b: Candidate): number {
  const key = AHEAD.find((key) => a[key] !== b[key])
  return key ? a[key] - b[key] : 0
}
