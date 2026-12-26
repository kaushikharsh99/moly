import { KeyedQueue } from '../keyed-queue'

const LONG_TURN_MINUTES = 2

// The only names a job may be logged under, so no title, path or prompt reaches the log.
export type TurnJob =
  | 'accept'
  | 'accept-or-wait'
  | 'assign-pull-fix'
  | 'brief-builder'
  | 'cancel-goal'
  | 'change-plan'
  | 'close-unchanged'
  | 'connection-back'
  | 'delete-aside-tasks'
  | 'delete-goal'
  | 'delete-task'
  | 'finish-setup'
  | 'follow-pulls'
  | 'hand-over-session'
  | 'hand-over-task'
  | 'hold-goals'
  | 'hold-plan'
  | 'merge-pull'
  | 'move-goal'
  | 'open-chat'
  | 'plan-again'
  | 'plan-goals'
  | 'planner-ended'
  | 'pull-fix-ended'
  | 'put-aside'
  | 'reconcile-tasks'
  | 'record-full-run'
  | 'resolve-stop'
  | 'resume-goals'
  | 'resume-task'
  | 'retry-stuck'
  | 'retry-task'
  | 'run-all-tests'
  | 'send-back-unchanged'
  | 'send-pulls'
  | 'settle-merge-batch'
  | 'settle-plan-checks'
  | 'stall-watch'
  | 'start-plan-check'
  | 'start-queued'
  | 'submit-plan'
  | 'undo-merge'

export type InTurn = <T>(job: TurnJob, projectId: string, work: () => Promise<T>) => Promise<T>

// Runs one job at a time, in the order asked. A job that holds its turn too long is logged once and
// left to run.
export class TurnQueue {
  private readonly queue = new KeyedQueue()

  constructor(private readonly log: (line: string) => void) {}

  run<T>(job: TurnJob, projectId: string, work: () => Promise<T>): Promise<T> {
    return this.queue.run('turn', async () => {
      const longTurnTimer = setTimeout(
        () =>
          this.log(
            `Orchestrator job ${job} of project ${projectId} has held the turn for ${LONG_TURN_MINUTES} minutes`
          ),
        LONG_TURN_MINUTES * 60_000
      )
      try {
        return await work()
      } finally {
        clearTimeout(longTurnTimer)
      }
    })
  }

  // Resolves once the jobs asked for so far have ended.
  settled(): Promise<void> {
    return this.queue.drain()
  }
}
