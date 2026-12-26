import { byId } from '../../shared/by-id'
import { held, memberOf, memberSession, pickable, type PickResult } from '../../shared/comparison'
import { messageOf } from '../../shared/errors'
import { sessionWorking } from '../../shared/background'
import { taskSessions } from '../../shared/sessions'
import type { AgentKind, AppState, LocalMergeBar } from '../../shared/types'
import { t, tEnglish } from '../../renderer/src/strings/t'
import { mergePicked } from '../finish/local-merge'
import { defaultBranchOf, effectiveMergePolicy } from '../finish/merge-policy'
import { hasRemote } from '../git'
import { discardWorktreeAndBranch } from '../orchestrator/local-merge'
import { readChanges } from './changes'
import { comparisonIn, saveStep, type CompareDeps } from './deps'
import { keepResults } from './results'
import { resumePick, settlePick } from './settle'

export function pickComparison(d: CompareDeps, id: string, agent: AgentKind): Promise<PickResult> {
  return d.queue.run(id, async () => {
    await resumePick(d, id)
    const state = d.store.get()
    const { decision, members, projectId, remote } = comparisonIn(state, id)
    // A second click finds the first one's pick made, and goes on with whatever is left of it.
    if (decision && decision.kind !== 'reject' && decision.agent === agent) {
      await finishDecision(d, id)
      return { kind: decision.kind === 'pick' ? 'merged' : 'kept' }
    }
    if (decision) throw new Error(t('compare.decided'))
    const member = memberOf({ members }, agent)
    const { taskId } = member
    // An archived chat still names the work it did.
    const sessionId = memberSession(state, member)?.id ?? member.sessionId
    if (!taskId || !sessionId || !pickable(state, member))
      throw new Error(t('compare.notReady', { agent: t(`vendor.${agent}`) }))
    await assertSameRemote(d, id, projectId, remote === true)
    await d.tests.stop(id)
    try {
      await keepResults(d, id)
      return remote
        ? await keepPicked(d, id, agent, taskId)
        : await mergeAndDiscard(d, id, agent, taskId, sessionId)
    } finally {
      // A pick that was refused leaves the results to be compared.
      void d.tests.run(id)
    }
  })
}

// The author agreed to a merge or to a branch that goes on, whichever the remote stood for.
async function assertSameRemote(
  d: CompareDeps,
  id: string,
  projectId: string,
  remote: boolean
): Promise<void> {
  const { repoPath } = byId(d.store.get().projects, projectId, 'project')
  const now = await hasRemote(repoPath, await d.gitEnv(projectId))
  if (now === remote) return
  await saveStep(d, id, (comparison) => {
    if (now) comparison.remote = true
    else delete comparison.remote
  })
  throw new Error(t('compare.remoteChanged'))
}

async function mergeAndDiscard(
  d: CompareDeps,
  id: string,
  agent: AgentKind,
  taskId: string,
  sessionId: string
): Promise<PickResult> {
  await saveStep(d, id, (comparison) => {
    comparison.decision = { kind: 'pick', agent, step: 'merging' }
  })
  let bar: LocalMergeBar
  try {
    bar = await mergePicked(d.localMerge, taskId, sessionId)
  } finally {
    await settlePick(d, id)
  }
  // The bar stops saying merged once the folder moves on; the saved decision does not.
  if (!comparisonIn(d.store.get(), id).decision) {
    if (bar.kind === 'none')
      throw new Error(t('compare.nothingToMerge', { agent: t(`vendor.${agent}`) }))
    return bar
  }
  await discardRest(d, id)
  return { kind: 'merged' }
}

async function keepPicked(
  d: CompareDeps,
  id: string,
  agent: AgentKind,
  taskId: string
): Promise<PickResult> {
  const state = d.store.get()
  const { projectId, baseCommit } = comparisonIn(state, id)
  const { worktreePath } = byId(state.tasks, taskId, 'task')
  // Read here, as the saved changes may outlive the worktree and the others are about to be deleted.
  const { total, uncommitted } = await readChanges(
    worktreePath,
    baseCommit,
    await d.gitEnv(projectId)
  )
  if (total.files === 0 && uncommitted === 0)
    throw new Error(t('compare.nothingToKeep', { agent: t(`vendor.${agent}`) }))
  await saveStep(d, id, (comparison) => {
    comparison.decision = { kind: 'keep', agent, step: 'discarding' }
  })
  await finishDecision(d, id)
  return { kind: 'kept' }
}

// Its rules while compared told the agent to leave its branch alone. A quit between the prompt and
// the save asks twice, which an agent that has already gone on can tell.
async function askToGoOn(d: CompareDeps, id: string): Promise<void> {
  const state = d.store.get()
  const { decision, members } = comparisonIn(state, id)
  if (decision?.kind !== 'keep' || decision.step !== 'asking') return
  const member = memberOf({ members }, decision.agent)
  const task = state.tasks.find(({ id }) => id === member.taskId)
  const session = memberSession(state, member)
  const policy = task && effectiveMergePolicy(state, task.id)
  if (session && policy && policy !== 'manual')
    await d.sessions.sendPrompt(
      session.id,
      [
        tEnglish('mergeGuards.kept'),
        tEnglish(`mergeGuards.${policy}`, { branch: defaultBranchOf(task.baseRef) })
      ].join('\n')
    )
  await saveStep(d, id, (comparison) => {
    if (comparison.decision) comparison.decision.step = 'done'
  })
}

export async function finishDecision(d: CompareDeps, id: string): Promise<void> {
  await resumePick(d, id)
  await discardRest(d, id)
  await askToGoOn(d, id)
}

export function rejectComparison(d: CompareDeps, id: string): Promise<void> {
  return d.queue.run(id, async () => {
    await resumePick(d, id)
    const { decision } = comparisonIn(d.store.get(), id)
    if (decision && decision.kind !== 'reject') throw new Error(t('compare.decided'))
    if (!decision) {
      await keepResults(d, id)
      await saveStep(d, id, (comparison) => {
        comparison.decision = { kind: 'reject', step: 'discarding' }
      })
    }
    await discardRest(d, id)
  })
}

export function finishComparison(d: CompareDeps, id: string): Promise<void> {
  return d.queue.run(id, () => finishDecision(d, id))
}

export function removeComparison(d: CompareDeps, id: string): Promise<void> {
  return d.queue.run(id, async () => {
    if (comparisonIn(d.store.get(), id).decision?.step !== 'done')
      throw new Error(t('compare.undecided'))
    d.store.update((draft) => {
      draft.comparisons = draft.comparisons.filter((comparison) => comparison.id !== id)
    })
  })
}

// Deletes every task the comparison still holds, which leaves a picked one. One that fails does not
// keep the others, and trying again goes on with what is left.
async function discardRest(d: CompareDeps, id: string): Promise<void> {
  if (comparisonIn(d.store.get(), id).decision?.step !== 'discarding') return
  // Until the decision was saved, a deletion or a turn that ended could start them.
  await d.tests.stop(id)
  const state = d.store.get()
  const { members } = comparisonIn(state, id)
  const failed: string[] = []
  for (const { taskId, agent } of members) {
    if (!taskId || !held(state, taskId)) continue
    try {
      await discardTask(d, taskId)
    } catch (error) {
      failed.push(
        t('compare.discardFailed', { agent: t(`vendor.${agent}`), message: messageOf(error) })
      )
    }
  }
  if (failed.length > 0) throw new Error(failed.join('\n'))
  await saveStep(d, id, ({ decision }) => {
    if (decision?.kind === 'keep') decision.step = 'asking'
    else if (decision) decision.step = 'done'
  })
}

async function discardTask(d: CompareDeps, taskId: string): Promise<void> {
  const state = d.store.get()
  const task = byId(state.tasks, taskId, 'task')
  const { repoPath } = byId(state.projects, task.projectId, 'project')
  const env = await d.gitEnv(task.projectId)
  for (const { id } of taskSessions(state.sessions, taskId)) {
    // Stopping one session can end another, such as its checker.
    if (!hasWork(d.store.get(), id)) continue
    d.dropLimitWait(id)
    await d.sessions.cancel(id)
    // The step that ends the cancelled turn is over once this one runs, or gone with its session.
    await d.sessions.transition(id, () => undefined).catch(() => undefined)
    // A stopped session keeps its queued prompts, which would count as work.
    d.store.update((draft) => {
      draft.pendingPrompts = draft.pendingPrompts.filter(({ sessionId }) => sessionId !== id)
    })
  }
  const lock = d.sessions.lockTask(taskId, 'compare.discarding', { removesSessions: true })
  try {
    await lock.removeSessions()
    await discardWorktreeAndBranch(repoPath, task, env)
    await lock.forget()
  } finally {
    lock.unlock()
  }
}

function hasWork(state: AppState, id: string): boolean {
  const session = state.sessions.find((session) => session.id === id)
  if (!session || session.removing) return false
  return (
    sessionWorking(session) ||
    session.pausedUntil !== null ||
    state.pendingPrompts.some(({ sessionId }) => sessionId === id)
  )
}
