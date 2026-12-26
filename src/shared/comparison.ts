import { t } from '../renderer/src/strings/t'
import { sessionWorking } from './background'
import { byId } from './by-id'
import { messageOf } from './errors'
import { clashFixer, mergesOwnWork } from './local-merge'
import { LocalizedError } from './localized-error'
import { taskSessions } from './sessions'
import { accountName } from './start-accounts'
import {
  AGENT_KINDS,
  type AgentKind,
  type AppState,
  type LocalMergeBar,
  type Session,
  type TurnEnd,
  type WorkItem
} from './types'

export const MIN_COMPARED = 2
export const MAX_COMPARED = AGENT_KINDS.length

// The most of an agent's final message a comparison keeps.
export const MESSAGE_CHARS = 10_000

export const OUTCOMES = ['finished', 'stopped', 'failed'] as const
export type Outcome = (typeof OUTCOMES)[number]

export interface ComparedAgent {
  agent: AgentKind
  accountId: string
}

export interface ComparisonInput {
  projectId: string
  title: string
  text: string
  skillFlowId: string | null
  agents: ComparedAgent[]
}

// Saved at each turn end, so it can still be read once the task is gone.
export interface EndedTurn {
  outcome: Outcome
  // The agent's own final message, and the error when the turn failed.
  message: string
  error?: string
  account: string
  workMs: number
}

export interface ChangedFile {
  path: string
  // Null for a file git counts no lines in, such as a picture.
  added: number | null
  removed: number | null
}

// What the branch changes since the shared base commit, as git counts it.
export interface MemberChanges {
  commit: string
  // At most MAX_LISTED_FILES; total counts them all.
  files: ChangedFile[]
  total: { files: number; added: number; removed: number }
  // Files with work that is in no commit.
  uncommitted: number
}

export const MAX_LISTED_FILES = 200

export const NO_TESTS = ['noCommand', 'dependencies', 'timedOut', 'notStarted'] as const

// How the project's own tests ended; none: they did not run to an end, and why.
export type TestOutcome =
  | { result: 'passed' | 'failed'; passed?: number; failed?: number }
  | { result: 'none'; why: (typeof NO_TESTS)[number] }

export type MemberTests = TestOutcome & { commit: string }

// What the review preset's checks reported.
export interface MemberReview {
  steps: { skill: string; status: WorkItem['steps'][number]['status'] }[]
  // A check stopped before it was done.
  stuck: boolean
  // Remarks the agent acted on, and those it did not.
  fixed: number
  left: number
}

export interface ComparisonMember extends ComparedAgent {
  // Null before the task is made and once it is deleted, so it always names a task that exists.
  taskId: string | null
  // The session the task was started with; it may have been continued in another one since.
  sessionId: string | null
  // Null until the task is made; kept once it is deleted.
  branch: string | null
  // The text has gone to the agent.
  sent?: true
  // Why Moly could not make the task.
  notStarted?: string
  ended?: EndedTurn
  changes?: MemberChanges
  tests?: MemberTests
  // Saved with the decision; until then the session's own work says it.
  review?: MemberReview
}

// merged and kept: the pick went through; otherwise why it could not be merged.
export type PickResult = LocalMergeBar | { kind: 'kept' }

export type Decision =
  | {
      kind: 'pick'
      agent: AgentKind
      // merging: asked of git, answer not saved yet; discarding: merged, the other tasks are going.
      step: 'merging' | 'discarding' | 'done'
      commit?: string
      undone?: boolean
    }
  // In a project with a remote: the branch is kept and goes on by the project's merge policy.
  // asking: the others are gone, the agent has not been told to go on yet.
  | { kind: 'keep'; agent: AgentKind; step: 'discarding' | 'asking' | 'done' }
  | { kind: 'reject'; step: 'discarding' | 'done' }

export interface Comparison {
  id: string
  projectId: string
  title: string
  text: string
  baseCommit: string
  // The project had a remote when the agents started, so the pick is kept instead of merged.
  remote?: true
  createdAt: string
  skillFlowId: string | null
  members: ComparisonMember[]
  // Accounts its agents ran on before they were switched to others.
  leftAccounts?: string[]
  decision: Decision | null
}

export function comparisonOf(state: AppState, taskId: string): Comparison | undefined {
  return state.comparisons.find(({ members }) => members.some((member) => member.taskId === taskId))
}

export function memberOf(
  { members }: Pick<Comparison, 'members'>,
  agent: AgentKind
): ComparisonMember {
  const member = members.find((member) => member.agent === agent)
  if (!member) throw new LocalizedError('compare.notCompared', { agent: t(`vendor.${agent}`) })
  return member
}

function picked(comparison: Comparison, member: ComparisonMember): boolean {
  const { decision } = comparison
  if (!decision || decision.kind === 'reject' || decision.agent !== member.agent) return false
  return decision.kind === 'keep' || decision.step !== 'merging'
}

// Whether a comparison still has a say over the task: nothing but the author's pick may merge it,
// hand it over or clean it up. A picked task is an ordinary one once it is merged or kept.
export function held(state: AppState, taskId: string): boolean {
  const comparison = comparisonOf(state, taskId)
  const member = comparison?.members.find((member) => member.taskId === taskId)
  return comparison !== undefined && member !== undefined && !picked(comparison, member)
}

export type MemberState = 'starting' | 'running' | 'paused' | Outcome | 'removed'

export function memberSession(state: AppState, member: ComparisonMember): Session | undefined {
  if (!member.taskId) return undefined
  const { sessionId } = clashFixer(state.sessions, member.taskId, member.sessionId ?? undefined)
  return state.sessions.find(({ id }) => id === sessionId)
}

export function memberState(state: AppState, member: ComparisonMember): MemberState {
  if (member.notStarted !== undefined) return 'failed'
  const { taskId } = member
  if (!taskId) return member.branch === null ? 'starting' : 'removed'
  if (taskSessions(state.sessions, taskId).some(sessionWorking)) return 'running'
  const session = memberSession(state, member)
  // A turn that ended on a limit failed too, but goes on by itself at the reset.
  if (session?.pausedUntil || session?.quitWork) return 'paused'
  if (session?.status === 'error') return 'failed'
  if (member.ended) return member.ended.outcome
  return session && !session.hasRunTurn ? 'starting' : 'stopped'
}

function settled(state: MemberState): boolean {
  return state === 'removed' || OUTCOMES.some((outcome) => outcome === state)
}

export type MemberWord = MemberState | 'waiting' | 'merged' | 'undone' | 'kept' | 'discarded'

// The state as the author reads it. waits: a session of the member's task asks for something.
export function memberWord(
  state: AppState,
  comparison: Comparison,
  member: ComparisonMember,
  waits: boolean
): MemberWord {
  const { decision } = comparison
  if (picked(comparison, member)) {
    if (decision?.kind === 'keep') return 'kept'
    return decision?.kind === 'pick' && decision.undone ? 'undone' : 'merged'
  }
  if (decision && member.taskId === null && member.notStarted === undefined) return 'discarded'
  const now = memberState(state, member)
  return waits && (now === 'running' || now === 'stopped' || now === 'finished') ? 'waiting' : now
}

export type Phase = 'running' | 'ready' | 'deciding' | 'decided'

export function comparisonPhase(state: AppState, comparison: Comparison): Phase {
  const { decision, members } = comparison
  if (decision) return decision.step === 'done' ? 'decided' : 'deciding'
  return members.every((member) => settled(memberState(state, member))) ? 'ready' : 'running'
}

// Work can be used once its agent did some and is at rest, whatever the others still do.
export function pickable(state: AppState, member: ComparisonMember): boolean {
  const { taskId } = member
  return (
    taskId !== null &&
    settled(memberState(state, member)) &&
    taskSessions(state.sessions, taskId).some(({ hasRunTurn }) => hasRunTurn)
  )
}

// Cut off between making the task and sending the text, which a prompt still queued disproves.
export function unsent(state: AppState, { sent, taskId, sessionId }: ComparisonMember): boolean {
  const session = state.sessions.find(({ id }) => id === sessionId)
  return (
    !sent &&
    taskId !== null &&
    session !== undefined &&
    !session.hasRunTurn &&
    !state.pendingPrompts.some((prompt) => prompt.sessionId === sessionId)
  )
}

export function workMsOf(state: AppState, taskId: string): number {
  return taskSessions(state.sessions, taskId)
    .filter(mergesOwnWork)
    .reduce((sum, { cost }) => sum + (cost?.workMs ?? 0), 0)
}

export function endedTurn(
  state: AppState,
  session: Session,
  turn: Pick<TurnEnd, 'error' | 'stopReason' | 'finalMessage'>
): EndedTurn {
  const failed = turn.error !== null
  return {
    outcome: failed ? 'failed' : turn.stopReason === 'end_turn' ? 'finished' : 'stopped',
    message: turn.finalMessage.slice(0, MESSAGE_CHARS),
    ...(failed && { error: messageOf(turn.error) }),
    account: accountName(state, session.accountId),
    workMs: workMsOf(state, session.taskId)
  }
}

export function linkMember(
  draft: AppState,
  comparisonId: string,
  agent: AgentKind,
  link: { taskId: string; sessionId: string; branch: string }
): void {
  Object.assign(memberOf(byId(draft.comparisons, comparisonId, 'comparison'), agent), link)
}

// Nobody decided, and no task is left to decide on or still to come.
function abandoned({ decision, members }: Comparison): boolean {
  return (
    !decision &&
    members.every(
      ({ taskId, branch, notStarted }) =>
        taskId === null && (branch !== null || notStarted !== undefined)
    )
  )
}

export function forgetComparedTask(draft: AppState, taskId: string): void {
  const comparison = comparisonOf(draft, taskId)
  if (!comparison) return
  for (const member of comparison.members) if (member.taskId === taskId) member.taskId = null
  draft.comparisons = draft.comparisons.filter((comparison) => !abandoned(comparison))
}

// The picked task's merge can be undone and made again from its own chat.
export function followPickedMerge(draft: AppState, taskId: string): void {
  const comparison = comparisonOf(draft, taskId)
  const decision = comparison?.decision
  if (!comparison || decision?.kind !== 'pick' || held(draft, taskId)) return
  const merge = byId(draft.tasks, taskId, 'task').localMerge?.merge
  if (merge) decision.commit = merge.commit
  decision.undone = merge === undefined
}

export function dropBrokenComparisons(state: AppState): void {
  const tasks = new Set(state.tasks.map(({ id }) => id))
  const projects = new Set(state.projects.map(({ id }) => id))
  for (const { members } of state.comparisons)
    for (const member of members)
      if (member.taskId && !tasks.has(member.taskId)) member.taskId = null
  state.comparisons = state.comparisons.filter(
    (comparison) => projects.has(comparison.projectId) && !abandoned(comparison)
  )
}
