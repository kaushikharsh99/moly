import { messageOf } from '../../shared/errors'
import type { InTurn } from './turn-queue'

export interface TaskInstallsDeps {
  inTurn: InTurn
  report: (message: string) => void
}

interface GoingInstall {
  stop: AbortController
  // Resolves once its process has ended. It never needs the turn, so a turn may wait for it.
  ended: Promise<void>
  // Resolves once the task went on or was left alone. That takes a turn, so no turn may wait for it.
  done: Promise<void>
}

// The dependency installs going on outside the orchestrator's turn, by orchestrator task id. Two
// never write into one task's worktree: a stopped one ends before the next begins.
export class TaskInstalls {
  private readonly going = new Map<string, GoingInstall>()

  constructor(private readonly d: TaskInstallsDeps) {}

  taskIds(): string[] {
    return [...this.going.keys()]
  }

  has(taskId: string): boolean {
    return this.going.has(taskId)
  }

  // Once the install has ended, goOn runs in a turn with why it failed, or null. An install that was
  // stopped or replaced meanwhile never goes on; a new one stops the one it replaces.
  start(
    projectId: string,
    taskId: string,
    install: (signal: AbortSignal) => Promise<void>,
    goOn: (error: unknown) => Promise<void>
  ): void {
    this.stop(taskId)
    const stop = new AbortController()
    const run = this.runAfter(this.ended(taskId), install, stop.signal)
    this.going.set(taskId, {
      stop,
      ended: run.catch(() => undefined),
      done: this.goOnAfter(projectId, taskId, run, stop, goOn)
    })
  }

  stop(taskId: string): void {
    this.going.get(taskId)?.stop.abort()
  }

  async ended(taskId: string): Promise<void> {
    await this.going.get(taskId)?.ended
  }

  async dispose(): Promise<void> {
    const going = [...this.going.values()]
    for (const { stop } of going) stop.abort()
    await Promise.all(going.map(({ done }) => done))
  }

  private async runAfter(
    earlier: Promise<void>,
    install: (signal: AbortSignal) => Promise<void>,
    signal: AbortSignal
  ): Promise<void> {
    await earlier
    signal.throwIfAborted()
    await install(signal)
  }

  // Never rejects.
  private async goOnAfter(
    projectId: string,
    taskId: string,
    run: Promise<void>,
    stop: AbortController,
    goOn: (error: unknown) => Promise<void>
  ): Promise<void> {
    const error = await run.then(
      () => null,
      (cause: unknown) => cause
    )
    try {
      await this.d.inTurn('finish-setup', projectId, async () => {
        if (this.going.get(taskId)?.stop !== stop) return
        try {
          if (!stop.signal.aborted) await goOn(error)
        } finally {
          this.going.delete(taskId)
        }
      })
    } catch (failure) {
      this.d.report(messageOf(failure))
    }
  }
}
