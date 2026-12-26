import { comparisonOf, endedTurn, held, memberSession } from '../../shared/comparison'
import { messageOf } from '../../shared/errors'
import type { TurnEnd } from '../../shared/types'
import type { CompareDeps } from './deps'
import { refreshComparison } from './results'

// Keeps how each compared agent's last turn ended; once decided, the comparison stays as it was.
function noteComparedTurn(d: Pick<CompareDeps, 'store'>, turn: TurnEnd): void {
  if (turn.retrying || turn.shutdown || (!turn.started && turn.error === null)) return
  const state = d.store.get()
  const session = state.sessions.find(({ id }) => id === turn.sessionId)
  if (!session || !held(state, session.taskId)) return
  const isMembers = comparisonOf(state, session.taskId)?.members.some(
    (member) => member.taskId === session.taskId && memberSession(state, member)?.id === session.id
  )
  if (!isMembers) return
  d.store.update((draft) => {
    const member = comparisonOf(draft, session.taskId)?.members.find(
      ({ taskId }) => taskId === session.taskId
    )
    if (member) member.ended = endedTurn(state, session, turn)
  })
}

export async function comparedTurnEnded(d: CompareDeps, turn: TurnEnd): Promise<void> {
  noteComparedTurn(d, turn)
  if (turn.shutdown) return
  // The turn's own last step is over once this one runs, so the agent counts as at rest.
  await d.sessions.transition(turn.sessionId, () => undefined).catch(() => undefined)
  const state = d.store.get()
  const taskId = state.sessions.find(({ id }) => id === turn.sessionId)?.taskId
  const comparison = taskId === undefined ? undefined : comparisonOf(state, taskId)
  if (!comparison || comparison.decision) return
  await refreshComparison(d, comparison.id).catch((error: unknown) => d.report(messageOf(error)))
}
