import { byId } from '../../shared/by-id'
import { textOf } from '../../shared/content'
import { held } from '../../shared/comparison'
import { sessionWorking } from '../../shared/background'
import type { Run } from '../../shared/orchestrator/builders'
import { handOverCandidate } from '../../shared/orchestrator/hand-over'
import type {
  GoalSource,
  OrchestratorEvent,
  OrchestratorState,
  PlannedTask
} from '../../shared/orchestrator/state'
import { isLiveSession } from '../../shared/sessions'
import type { AppState, ChatItem, Session, Task } from '../../shared/types'
import { t, tEnglish } from '../../renderer/src/strings/t'
import { goalEvent } from './flow'

// The most of a handed-over conversation a fresh builder's first prompt carries.
const HANDED_CONVERSATION_CHARS = 40_000

// What a fresh builder gets of the session it carries on: its transcript while Moly holds it, else
// the summary of its latest messages saved at its last turn end.
export type HandedConversation =
  { kind: 'transcript'; text: string; cut: boolean } | { kind: 'summary'; text: string }

// The session that carries the handed-over worktree's work: the one mid-turn, else the latest used.
export function builderForHandOver(
  state: AppState,
  orchestrator: OrchestratorState,
  taskId: string
): Session {
  assertHandable(state, orchestrator, taskId)
  const builder = handOverCandidate(state.sessions, taskId, null)
  if (!builder) throw new Error(t('orchestrator.handOver.noSession'))
  return builder
}

// A session whose work alone is handed over: live, between turns, so its branch's tip holds what it
// did, and not carried on by the orchestrator already.
export function sessionForHandOver(
  state: AppState,
  orchestrator: OrchestratorState,
  sessionId: string
): Session {
  const session = byId(state.sessions, sessionId, 'session')
  assertHandable(state, orchestrator, session.taskId)
  if (!isLiveSession(session)) throw new Error(t('orchestrator.handOver.noSession'))
  if (sessionWorking(session))
    throw new Error(t('orchestrator.handOver.sessionWorking', { session: session.name }))
  const carried = orchestrator.goals.some(
    (goal) =>
      goal.source.kind === 'session' &&
      goal.source.sessionId === sessionId &&
      orchestrator.tasks.some((task) => task.goalId === goal.id && task.step !== 'merged')
  )
  if (carried) throw new Error(t('orchestrator.handOver.sessionGiven', { session: session.name }))
  return session
}

// The run a session was started on, for a builder that carries its work on.
export function runOf(session: Pick<Session, 'agent' | 'options'>): Run {
  return {
    agent: session.agent,
    model: session.options.model ?? null,
    effort: session.options.effort ?? null
  }
}

function assertHandable(state: AppState, orchestrator: OrchestratorState, taskId: string): void {
  const task = byId(state.tasks, taskId, 'task')
  if (task.orchestratorHome) throw new Error(t('orchestrator.handOver.home'))
  if (held(state, taskId)) throw new Error(t('compare.held'))
  if (orchestrator.tasks.some((led) => led.molyTaskId === taskId && led.step !== 'merged'))
    throw new Error(t('orchestrator.handOver.led'))
}

// A goal with its one task, started in the worktree that holds the work. No planner plans it, so the
// task has no plan of its own and the middle complexity, and goes on with the run given.
export function handOverEvents(
  task: Pick<Task, 'id' | 'title'>,
  builder: Run,
  ids: { goalId: string; taskId: string },
  at: string,
  source?: GoalSource,
  asBuilt = false
): OrchestratorEvent[] {
  const planned: PlannedTask = {
    id: ids.taskId,
    title: task.title,
    dependsOn: [],
    outcome: '',
    approach: '',
    risks: [],
    complexity: 5,
    builder
  }
  return [
    goalEvent({ text: task.title, source }, ids.goalId, at),
    { type: 'tasks-planned', at, goalId: ids.goalId, tasks: [planned] },
    {
      type: 'task-started',
      taskId: ids.taskId,
      molyTaskId: task.id,
      handedOver: true,
      ...(asBuilt ? { asBuilt: true } : {}),
      at
    }
  ]
}

// The author's and the agent's messages, oldest first, as many of the latest as fit in max.
export function handedConversation(
  items: readonly ChatItem[],
  max = HANDED_CONVERSATION_CHARS
): HandedConversation {
  const messages = items.flatMap((item) => {
    const said = item.kind === 'agent' || (item.kind === 'user' && !item.context)
    if (!said) return []
    const text = textOf(item.content).trim()
    return text ? [`${item.kind}: ${text}`] : []
  })
  const kept: string[] = []
  let size = 0
  for (const message of messages.toReversed()) {
    size += message.length + (kept.length > 0 ? 2 : 0)
    if (size > max) break
    kept.unshift(message)
  }
  // A last message longer than max keeps its end, where the session stopped.
  if (kept.length === 0 && messages.length > 0)
    return { kind: 'transcript', text: (messages.at(-1) ?? '').slice(-max), cut: true }
  return { kind: 'transcript', text: kept.join('\n\n'), cut: kept.length < messages.length }
}

// What a fresh builder reads first about the session whose work it carries on.
export function handedContext(
  session: Pick<Session, 'name'>,
  branch: string,
  conversation: HandedConversation
): string {
  const heading =
    conversation.kind === 'summary'
      ? tEnglish('orchestrator.agent.handedSession.summary')
      : [
          conversation.cut && tEnglish('orchestrator.agent.handedSession.cut'),
          tEnglish('orchestrator.agent.handedSession.conversation')
        ]
          .filter((part) => typeof part === 'string')
          .join('\n\n')
  return [
    tEnglish('orchestrator.agent.handedSession.intro', { session: session.name, branch }),
    conversation.text
      ? `${heading}\n\n${conversation.text}`
      : tEnglish('orchestrator.agent.handedSession.none')
  ]
    .filter((part) => typeof part === 'string')
    .join('\n\n')
}
