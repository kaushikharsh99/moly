import { byId } from '../../shared/by-id'
import type { Comparison } from '../../shared/comparison'
import type { AppState, CreateSessionOptions, NewTaskInput } from '../../shared/types'
import type { SessionManager } from '../agents/session-manager'
import type { LocalMergeDeps } from '../finish/local-merge'
import type { KeyedQueue } from '../keyed-queue'
import type { StateStore } from '../store'
import type { CompareTests } from './tests'

export interface CompareDeps {
  store: Pick<StateStore, 'get' | 'update' | 'flush'>
  sessions: Pick<SessionManager, 'createTask' | 'sendPrompt' | 'lockTask' | 'cancel' | 'transition'>
  localMerge: LocalMergeDeps
  startOptions: (input: Omit<NewTaskInput, 'title'>) => CreateSessionOptions
  dropLimitWait: (sessionId: string) => void
  gitEnv: (projectId: string) => Promise<NodeJS.ProcessEnv>
  report: (message: string) => void
  tests: Pick<CompareTests, 'run' | 'stop' | 'keepOutOf'>
  // By comparison: starting, deciding and recovering wait for one another.
  queue: KeyedQueue
}

export function comparisonIn(state: AppState, id: string): Comparison {
  return byId(state.comparisons, id, 'comparison')
}

// Saved before the caller goes on, so a quit finds the step it was at.
export async function saveStep(
  d: CompareDeps,
  id: string,
  change: (comparison: Comparison) => void
): Promise<void> {
  d.store.update((draft) => change(comparisonIn(draft, id)))
  await d.store.flush()
}
