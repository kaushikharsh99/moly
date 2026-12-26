import { join } from 'node:path'
import { byId } from '../../shared/by-id'
import { messageOf } from '../../shared/errors'
import { pathList } from '../../shared/git-paths'
import { READY_BRANCH, taskLanding, type Landing } from '../../shared/orchestrator/landing'
import { nextMergeBatch, type MergeBatch } from '../../shared/orchestrator/merge-batch'
import { OUTPUT_TAIL } from '../../shared/orchestrator/output-tail'
import type { OrchestratorTask, TaskMerge } from '../../shared/orchestrator/state'
import type { AppState, Task } from '../../shared/types'
import { t } from '../../renderer/src/strings/t'
import type { SessionManager, TaskLock } from '../agents/session-manager'
import { defaultBranchOf, effectiveMergePolicy } from '../finish/merge-policy'
import { branchTip, git } from '../git'
import { isMissingCommand, NODE_MODULES } from './dependency-setup'
import { acceptRefusal } from './flow'
import {
  landBatch,
  readAcceptFacts,
  removeTask,
  stackBatch,
  type BatchLanding,
  type ReadyStart,
  type TipMerge,
  type TipTask
} from './local-merge'
import type { Orchestrators } from './orchestrators'
import { dropFolderLink, linkMainModules, readWorktreeDependencies } from './project-setup'
import type { TestRun } from './project-tests'
import type { TaskTestPlan } from './test-command'
import type { InTurn } from './turn-queue'
import { findTask } from './views'
import type { TestRoom } from './work'

export interface MergeBatchDeps {
  orchestrators: Pick<Orchestrators, 'get' | 'dispatch'>
  state: () => AppState
  sessions: Pick<SessionManager, 'lockTask'>
  gitEnv: (projectId: string) => Promise<NodeJS.ProcessEnv>
  pullRequests: (projectId: string) => Promise<unknown>
  fetchReadyStart: (repoPath: string, main: string, env: NodeJS.ProcessEnv) => Promise<ReadyStart>
  // The test turn's room on the core budget, waited for as a task's test round waits.
  testRoom: (projectId: string, key: string) => TestRoom
  // One command at low priority, stopped by stopTests(key).
  testRun: (key: string, command: string[], cwd: string, room: TestRoom) => Promise<TestRun>
  // The typecheck and the plan's tests; null once holds() failed.
  runPlan: (
    projectId: string,
    key: string,
    plan: TaskTestPlan,
    cwd: string,
    room: TestRoom,
    holds: () => boolean
  ) => Promise<TestRun | null>
  stopTests: (key: string) => void
  testPlanIn: (
    projectId: string,
    cwd: string,
    changedFiles: string[]
  ) => Promise<{ plan: TaskTestPlan }>
  merged: (
    projectId: string,
    taskId: string,
    record: { merge: TaskMerge },
    builderId: string | undefined
  ) => Promise<void>
  inTurn: InTurn
  tell: (projectId: string, line: string) => void
  report: (message: string) => void
  // A run ended on its own, so what it held back may merge now.
  ended: (projectId: string) => void
}

// Where a batch is stacked and lands. targetTip is what landBatch moves the target from.
interface BatchTarget {
  repoPath: string
  env: NodeJS.ProcessEnv
  landing: Landing
  target: string
  start: string
  targetTip: string
}

type Checked =
  { kind: 'passed' } | { kind: 'red' } | { kind: 'not-run'; reason: string } | { kind: 'stopped' }

type Tried = Exclude<Checked, { kind: 'passed' }> | Green

interface Green {
  kind: 'green'
  at: BatchTarget
  commit: string
  merges: TipMerge[]
  tips: TipTask[]
}

interface Run {
  // The tasks under test now, kept here since stopping one drops the recorded batch first.
  taskIds: readonly string[]
  stop: AbortController
  done: Promise<void>
}

// Ready tasks tested together on a copy of their target and landed on it together. A failed batch
// is split until its halves pass; a half of one merges as a single task does, outside this run.
export class MergeBatchRuns {
  private readonly runs = new Map<string, Run>()
  // Projects whose last batch could not be tested or landed: their next merge goes alone, so a
  // batch that keeps failing to run never holds the queue up.
  private readonly alone = new Set<string>()

  constructor(private readonly d: MergeBatchDeps) {}

  // The tasks that merge next, from the queue's head: alone when it has passed its tests on the
  // target already, goes to a pull request or waits for a person by the merge policy.
  async next(projectId: string, queue: readonly OrchestratorTask[]): Promise<OrchestratorTask[]> {
    if (this.alone.delete(projectId)) return queue.slice(0, 1)
    const landing = await this.landing(projectId)
    return nextMergeBatch(
      queue,
      (task) =>
        task.retestPassed === true ||
        effectiveMergePolicy(this.d.state(), task.molyTaskId ?? '') === 'manual' ||
        landing(task) === 'pull'
    )
  }

  // Records the batch and starts its run, unless a task cannot merge now: those come back with why,
  // and nothing starts.
  async begin(projectId: string, tasks: readonly OrchestratorTask[]): Promise<Map<string, string>> {
    const at = await this.target(projectId, tasks[0])
    const refused = new Map<string, string>()
    for (const task of tasks) {
      const facts = await readAcceptFacts(
        at.repoPath,
        this.molyTask(task),
        at.target,
        at.env,
        at.start
      )
      const refusal = acceptRefusal(facts, at.landing)
      if (refusal) refused.set(task.id, refusal)
    }
    if (refused.size > 0) return refused
    this.d.orchestrators.dispatch(projectId, {
      type: 'merge-batch-started',
      taskIds: tasks.map(({ id }) => id),
      target: at.target,
      base: at.start,
      at: new Date().toISOString()
    })
    this.resume(projectId)
    return refused
  }

  // Runs the recorded batch unless a run has it already: after a restart it is tested again.
  resume(projectId: string): void {
    const batch = this.d.orchestrators.get(projectId).mergeBatch
    if (this.runs.has(projectId) || !batch || batch.taskIds.length < 2) return
    const run: Run = {
      taskIds: batch.taskIds,
      stop: new AbortController(),
      done: Promise.resolve()
    }
    this.runs.set(projectId, run)
    run.done = this.run(projectId, run)
      .catch((error: unknown) => this.d.report(messageOf(error)))
      .finally(() => {
        this.runs.delete(projectId)
        if (!run.stop.signal.aborted) this.d.ended(projectId)
      })
  }

  // A task under test was stopped, accepted or put aside: its batch's run stops with it.
  stop(taskId: string): void {
    for (const run of this.runs.values()) if (run.taskIds.includes(taskId)) run.stop.abort()
  }

  // Quitting stops the runs and keeps the batches recorded, to be run again after the restart.
  async dispose(): Promise<void> {
    const runs = [...this.runs.values()]
    for (const { stop } of runs) stop.abort()
    await Promise.all(runs.map(({ done }) => done))
  }

  private async run(projectId: string, run: Run): Promise<void> {
    const { signal } = run.stop
    for (;;) {
      const batch = this.d.orchestrators.get(projectId).mergeBatch
      if (!batch || batch.taskIds.length < 2 || signal.aborted) return
      run.taskIds = batch.taskIds
      const tried = await this.tryBatch(projectId, batch, signal)
      if (signal.aborted) return
      if (
        !(await this.d.inTurn('settle-merge-batch', projectId, () =>
          this.settle(projectId, batch, tried, signal)
        ))
      )
        return
    }
  }

  // Stacks the batch on its target and tests it there, in a worktree removed afterwards.
  private async tryBatch(
    projectId: string,
    batch: MergeBatch,
    signal: AbortSignal
  ): Promise<Tried> {
    const key = batch.taskIds[0]
    const holds = (): boolean =>
      !signal.aborted && sameBatch(this.d.orchestrators.get(projectId).mergeBatch, batch)
    const room = this.d.testRoom(projectId, key)
    const onStop = (): void => this.d.stopTests(key)
    signal.addEventListener('abort', onStop, { once: true })
    try {
      const tasks = batch.taskIds.map((id) => findTask(this.d.orchestrators.get(projectId), id))
      const at = await this.target(projectId, tasks[0])
      const tips = await Promise.all(
        tasks.map(async (task) => {
          const { branch } = this.molyTask(task)
          return { id: task.id, branch, tip: await branchTip(at.repoPath, branch, at.env) }
        })
      )
      const stacked = await stackBatch(at.repoPath, at.start, at.target, tips, at.env, (cwd) =>
        this.check(projectId, key, cwd, at, room, holds)
      )
      if ('conflict' in stacked) return { kind: 'red' }
      if (stacked.tested.kind !== 'passed') return stacked.tested
      return { kind: 'green', at, commit: stacked.commit, merges: stacked.merges, tips }
    } catch (error) {
      return holds() ? { kind: 'not-run', reason: messageOf(error) } : { kind: 'stopped' }
    } finally {
      signal.removeEventListener('abort', onStop)
      room.release()
    }
  }

  // The dependencies are set up in the stacked copy, as a task's own: main's node_modules linked
  // where allowed, else the setup command. A setup that fails is a check that could not run, which
  // blames no task. The typecheck and the tests related to everything the batch changes then run.
  private async check(
    projectId: string,
    key: string,
    cwd: string,
    at: BatchTarget,
    room: TestRoom,
    holds: () => boolean
  ): Promise<Checked> {
    try {
      const { setupCommand } = this.d.orchestrators.get(projectId).settings
      const found = await readWorktreeDependencies(cwd, at.repoPath, setupCommand)
      if (found.command && !(found.linkMain && (await linkMainModules(at.repoPath, cwd, at.env)))) {
        const setup = await this.d.testRun(key, found.command, cwd, room)
        if (!holds()) return { kind: 'stopped' }
        if (!setup.passed)
          return {
            kind: 'not-run',
            reason: t('orchestrator.setupFailed', {
              command: found.command.join(' '),
              output: setup.output.slice(-OUTPUT_TAIL)
            })
          }
      }
      const changed = await git(
        cwd,
        ['diff', '--name-only', '-z', '--no-renames', at.start, 'HEAD'],
        at.env
      )
      const { plan } = await this.d.testPlanIn(projectId, cwd, changed.split('\0').filter(Boolean))
      const run = await this.d.runPlan(projectId, key, plan, cwd, room, holds)
      if (!run) return { kind: 'stopped' }
      if (isMissingCommand(run))
        return {
          kind: 'not-run',
          reason: t('orchestrator.commandNotFound', { output: run.output.slice(-OUTPUT_TAIL) })
        }
      return { kind: run.passed ? 'passed' : 'red' }
    } finally {
      await dropFolderLink(join(cwd, NODE_MODULES))
    }
  }

  // Runs inside a turn. Gives back whether the run goes on with what the batch holds now.
  private async settle(
    projectId: string,
    batch: MergeBatch,
    tried: Tried,
    signal: AbortSignal
  ): Promise<boolean> {
    if (signal.aborted || !sameBatch(this.d.orchestrators.get(projectId).mergeBatch, batch))
      return false
    switch (tried.kind) {
      case 'stopped':
        return false
      case 'red':
        this.d.orchestrators.dispatch(projectId, {
          type: 'merge-batch-split',
          at: new Date().toISOString()
        })
        return true
      case 'not-run':
        this.giveUp(projectId, batch, tried.reason)
        return false
      case 'green':
        return this.land(projectId, batch, tried)
    }
  }

  // Each task is recorded merged with its own merge, then loses its worktree; target moved since it
  // was stacked means stacking and testing again.
  private async land(projectId: string, batch: MergeBatch, green: Green): Promise<boolean> {
    const { at } = green
    const tasks = batch.taskIds.map((id) => findTask(this.d.orchestrators.get(projectId), id))
    const molyTasks = tasks.map((task) => this.molyTask(task))
    const locks: TaskLock[] = []
    try {
      let landing: BatchLanding
      try {
        for (const { id } of molyTasks)
          locks.push(this.d.sessions.lockTask(id, 'orchestrator.acceptLocked'))
        landing = await landBatch(
          at.repoPath,
          at.target,
          {
            targetTip: at.targetTip,
            commit: green.commit,
            branches: molyTasks.map(({ branch }) => branch)
          },
          at.env,
          this.d.report
        )
      } catch (error) {
        this.giveUp(projectId, batch, messageOf(error))
        return false
      }
      if (landing.kind === 'moved') return true
      if (landing.kind === 'in-the-way') {
        this.giveUp(
          projectId,
          batch,
          t('orchestrator.inTheWay.autopilot', { paths: pathList(landing.differing) })
        )
        return false
      }
      for (const [index, { taskId, before, commit }] of green.merges.entries()) {
        const molyTask = molyTasks[index]
        const { tip } = green.tips[index]
        try {
          await this.d.merged(
            projectId,
            taskId,
            {
              merge: {
                branch: molyTask.branch,
                target: at.target,
                before,
                commit,
                tip,
                by: 'autopilot'
              }
            },
            molyTask.builderSessionId
          )
          await removeTask(
            locks[index],
            { repoPath: at.repoPath, molyTask, tip, env: at.env },
            (message) => t('orchestrator.cleanupFailed', { target: at.target, message })
          )
        } catch (error) {
          this.d.report(messageOf(error))
        }
      }
      const landed = batch.taskIds.every(
        (id) => findTask(this.d.orchestrators.get(projectId), id).step === 'merged'
      )
      this.d.orchestrators.dispatch(
        projectId,
        landed
          ? { type: 'merge-batch-landed', base: green.commit, at: new Date().toISOString() }
          : { type: 'merge-batch-dropped', at: new Date().toISOString() }
      )
      return landed
    } finally {
      for (const lock of locks) lock.unlock()
    }
  }

  private giveUp(projectId: string, batch: MergeBatch, reason: string): void {
    const { tasks } = this.d.orchestrators.get(projectId)
    const titles = batch.taskIds.map((id) => byId(tasks, id, 'orchestratorTask').title).join(', ')
    this.d.orchestrators.dispatch(projectId, {
      type: 'merge-batch-dropped',
      at: new Date().toISOString()
    })
    this.alone.add(projectId)
    this.d.tell(projectId, t('orchestrator.mergeBatchAlone', { titles, reason }))
  }

  // Main on this Mac, or the ready-to-send branch read against GitHub's main as it is now.
  private async target(projectId: string, head: OrchestratorTask): Promise<BatchTarget> {
    const { repoPath } = byId(this.d.state().projects, projectId, 'project')
    const env = await this.d.gitEnv(projectId)
    const main = defaultBranchOf(this.molyTask(head).baseRef)
    const landing = (await this.landing(projectId))(head)
    if (landing === 'ready') {
      const start = await this.d.fetchReadyStart(repoPath, main, env)
      return {
        repoPath,
        env,
        landing,
        target: READY_BRANCH,
        start: start.commit,
        targetTip: start.tip
      }
    }
    const tip = await branchTip(repoPath, main, env)
    return { repoPath, env, landing, target: main, start: tip, targetTip: tip }
  }

  // Where each task lands, read once for the project as it is now.
  private async landing(projectId: string): Promise<(task: OrchestratorTask) => Landing> {
    const github = (await this.d.pullRequests(projectId)) !== null
    const { sendEachTask } = this.d.orchestrators.get(projectId).settings
    return (task) => taskLanding({ github, sendEachTask }, task)
  }

  private molyTask(task: OrchestratorTask): Task {
    return byId(this.d.state().tasks, task.molyTaskId ?? '', 'task')
  }
}

// Task ids hold no newline.
function sameBatch(now: MergeBatch | undefined, batch: MergeBatch): boolean {
  return now?.taskIds.join('\n') === batch.taskIds.join('\n')
}
