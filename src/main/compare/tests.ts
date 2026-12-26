import { byId } from '../../shared/by-id'
import {
  comparisonOf,
  comparisonPhase,
  type ComparisonMember,
  type MemberChanges,
  type TestOutcome
} from '../../shared/comparison'
import { testable, testsSettled } from '../../shared/comparison-results'
import { messageOf } from '../../shared/errors'
import {
  testOutputReader,
  type TestOutputReader
} from '../../shared/orchestrator/test-output-reader'
import type { HeavyWork } from '../heavy-work'
import { KeyedQueue } from '../keyed-queue'
import { wordsCommand, type CommandShell } from '../orchestrator/command-shell'
import { isMissingCommand } from '../orchestrator/dependency-setup'
import { linkMainModules, readWorktreeDependencies } from '../orchestrator/project-setup'
import type { runProjectTests } from '../orchestrator/project-tests'
import { taskTestPlan } from '../orchestrator/test-command'
import { readInWorktree } from '../worktree-fs'
import { readChanges } from './changes'
import { comparisonIn, type CompareDeps } from './deps'
import { change } from './results'

export interface CompareTestsDeps extends Pick<CompareDeps, 'store' | 'gitEnv' | 'report'> {
  runTests: typeof runProjectTests
  testEnv: () => Promise<NodeJS.ProcessEnv>
  commandShell: () => Promise<CommandShell>
  heavyWork: Pick<HeavyWork, 'enter' | 'whenRoom' | 'share'>
}

interface Run {
  abort: AbortController
  // Asked for once more while it was going, as when a branch moved on or packages were installed.
  again: boolean
}

interface Place {
  cwd: string
  repoPath: string
  baseCommit: string
  env: NodeJS.ProcessEnv
}

// The project's own tests on each compared result, once every agent is at rest: one result at a
// time in the whole app, each when the machine has room.
export class CompareTests {
  private readonly runs = new Map<string, Run>()
  private readonly queue = new KeyedQueue()
  private active: { id: string; ended: Promise<void> } | null = null
  // Tasks whose worktrees are being deleted.
  private readonly leaving = new Set<string>()
  private disposed = false

  constructor(private readonly d: CompareTestsDeps) {}

  async run(id: string): Promise<void> {
    if (this.disposed) return
    const going = this.runs.get(id)
    if (going) {
      going.again = true
      return
    }
    const run: Run = { abort: new AbortController(), again: false }
    const { signal } = run.abort
    this.runs.set(id, run)
    try {
      await this.queue.run('tests', async () => {
        const tested = this.testAll(id, signal)
        this.active = { id, ended: tested.catch(() => undefined) }
        await tested
      })
    } catch (error) {
      if (!signal.aborted) this.d.report(messageOf(error))
    } finally {
      this.runs.delete(id)
    }
    if (run.again) await this.run(id)
  }

  // Before the worktrees change or go.
  async stop(id: string): Promise<void> {
    const run = this.runs.get(id)
    if (run) {
      run.again = false
      run.abort.abort()
    }
    if (this.active?.id === id) await this.active.ended
  }

  // Around work that deletes the worktrees of these tasks. The tests of the results compared with them
  // stop for it too, and start again after it.
  async keepOutOf<T>(taskIds: readonly string[], work: () => Promise<T>): Promise<T> {
    const state = this.d.store.get()
    const ids = new Set(taskIds.flatMap((taskId) => comparisonOf(state, taskId)?.id ?? []))
    for (const taskId of taskIds) this.leaving.add(taskId)
    try {
      await Promise.all([...ids].map((id) => this.stop(id)))
      return await work()
    } finally {
      for (const taskId of taskIds) this.leaving.delete(taskId)
      for (const id of ids) void this.run(id)
    }
  }

  async dispose(): Promise<void> {
    this.disposed = true
    await Promise.all([...this.runs.keys()].map((id) => this.stop(id)))
  }

  private async testAll(id: string, signal: AbortSignal): Promise<void> {
    const seen = new Set<string>()
    for (;;) {
      const member = signal.aborted ? undefined : this.next(id, seen)
      if (!member?.taskId || !member.changes) return
      const { agent, taskId, changes } = member
      const place = await this.placeOf(id, taskId)
      const isAt = async (commit: string): Promise<boolean> => {
        const now = await readChanges(place.cwd, place.baseCommit, place.env)
        if (signal.aborted) return false
        change(this.d, id, agent, (draft) => {
          draft.changes = now
        })
        return now.commit === commit && now.uncommitted === 0
      }
      // A result counts only for a commit the worktree held, with nothing on top, before and after.
      if (!(await isAt(changes.commit))) continue
      seen.add(`${changes.commit}${taskId}`)
      const outcome = await this.test(place, changes, signal)
      if (await isAt(changes.commit))
        change(this.d, id, agent, (draft) => {
          draft.tests = { commit: changes.commit, ...outcome }
        })
    }
  }

  private next(id: string, seen: ReadonlySet<string>): ComparisonMember | undefined {
    const state = this.d.store.get()
    const comparison = state.comparisons.find((comparison) => comparison.id === id)
    if (!comparison || comparisonPhase(state, comparison) !== 'ready') return undefined
    return comparison.members.find(
      (member) =>
        testable(state, member) &&
        !this.leaving.has(member.taskId ?? '') &&
        !testsSettled(member) &&
        !seen.has(`${member.changes?.commit}${member.taskId}`)
    )
  }

  private async placeOf(id: string, taskId: string): Promise<Place> {
    const state = this.d.store.get()
    const { projectId, baseCommit } = comparisonIn(state, id)
    return {
      cwd: byId(state.tasks, taskId, 'task').worktreePath,
      repoPath: byId(state.projects, projectId, 'project').repoPath,
      baseCommit,
      env: await this.d.gitEnv(projectId)
    }
  }

  private async test(
    place: Place,
    { files }: MemberChanges,
    signal: AbortSignal
  ): Promise<TestOutcome> {
    const commands = await testCommands(
      place.cwd,
      files.map(({ path }) => path),
      this.d.heavyWork.share('testRound')
    )
    if (commands.length === 0) return { result: 'none', why: 'noCommand' }
    if (!(await dependenciesReady(place))) return { result: 'none', why: 'dependencies' }
    const release = await this.room(signal)
    try {
      const reader = testOutputReader()
      for (const command of commands) {
        const run = await this.d.runTests(wordsCommand(command, await this.d.commandShell()), {
          cwd: place.cwd,
          env: await this.d.testEnv(),
          signal,
          onLine: (line) => reader.push(`${line}\n`),
          lowPriority: true
        })
        if (run.code === null) return { result: 'none', why: 'timedOut' }
        if (isMissingCommand(run)) return { result: 'none', why: 'dependencies' }
        if (!run.passed) return { result: 'failed', ...countsOf(reader) }
      }
      return { result: 'passed', ...countsOf(reader) }
    } catch (error) {
      signal.throwIfAborted()
      this.d.report(messageOf(error))
      return { result: 'none', why: 'notStarted' }
    } finally {
      release()
    }
  }

  private async room(signal: AbortSignal): Promise<() => void> {
    for (;;) {
      const entry = await this.d.heavyWork.enter('testRound')
      if (entry.admitted) return entry.release
      await new Promise<void>((resolve, reject) => {
        const drop = this.d.heavyWork.whenRoom('compare-tests', 'testRound', () => {
          signal.removeEventListener('abort', stop)
          resolve()
        })
        const stop = (): void => {
          drop()
          reject(signal.reason)
        }
        if (signal.aborted) stop()
        else signal.addEventListener('abort', stop, { once: true })
      })
    }
  }
}

// The tests write this output themselves, and a count the state file does not take would keep Moly
// from starting.
function countsOf(reader: TestOutputReader): { passed?: number; failed?: number } {
  reader.end()
  const { counts } = reader.reading()
  if (!counts) return {}
  const { passed, failed } = counts
  const readable = [passed, failed].every((count) => Number.isSafeInteger(count) && count >= 0)
  return readable ? { passed, failed } : {}
}

// The project's whole suite; none when it has none of its own.
async function testCommands(
  cwd: string,
  changedFiles: string[],
  workers: number
): Promise<string[][]> {
  const [packageJson, goMod] = await Promise.all([
    readInWorktree(cwd, 'package.json'),
    readInWorktree(cwd, 'go.mod')
  ])
  const { tests } = taskTestPlan({
    packageJson: packageJson?.toString('utf8') ?? null,
    changedFiles,
    goPackages: goMod ? new Set() : null,
    testsPerTask: 'all',
    workers,
    customCommand: null
  })
  return tests.kind === 'all' ? tests.commands : []
}

// Installs nothing: the worktree has its own packages, or a link to the project folder's while they
// suit it. The link is made anew, since one that stands may lead to packages that no longer do.
async function dependenciesReady({ cwd, repoPath, env }: Place): Promise<boolean> {
  const { folderPresent, linkMain, staleLink } = await readWorktreeDependencies(cwd, repoPath, null)
  if (linkMain) return linkMainModules(repoPath, cwd, env)
  return folderPresent && !staleLink
}
