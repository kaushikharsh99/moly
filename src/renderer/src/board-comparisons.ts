import {
  comparisonPhase,
  pickable,
  type Comparison,
  type MemberWord
} from '../../shared/comparison'
import { memberTally, verdictOf, type Verdict } from '../../shared/comparison-results'
import type { AgentKind, AppState } from '../../shared/types'
import type { SpaceTagData } from './board-model'
import { wordOf, type Asking } from './comparison-view'

export interface BoardComparison {
  id: string
  title: string
  space: SpaceTagData
  phase: 'running' | 'ready' | 'deciding'
  members: {
    agent: AgentKind
    taskId: string | null
    word: MemberWord
    verdict: Verdict | null
  }[]
  usable: number
  since: string
}

// The comparisons the author has not decided on, or whose decision is still being carried out.
export function boardComparisons(
  state: AppState,
  asking: Asking,
  spaceOf: (projectId: string) => SpaceTagData | null
): BoardComparison[] {
  return state.comparisons.flatMap((comparison) => {
    const phase = comparisonPhase(state, comparison)
    const space = spaceOf(comparison.projectId)
    if (!space || phase === 'decided') return []
    return {
      id: comparison.id,
      title: comparison.title,
      space,
      phase,
      members: comparison.members.map((member) => ({
        agent: member.agent,
        taskId: member.taskId,
        word: wordOf(state, comparison, member, asking),
        verdict: verdictOf(memberTally(state, comparison, member))
      })),
      usable: comparison.members.filter((member) => pickable(state, member)).length,
      since: lastActive(state, comparison)
    }
  })
}

// Their own card speaks for these tasks, so no other row of the Board does.
export function comparedTasks(comparisons: readonly BoardComparison[]): Set<string> {
  return new Set(
    comparisons.flatMap(({ members }) => members.flatMap(({ taskId }) => taskId ?? []))
  )
}

function lastActive(state: AppState, { createdAt, members }: Comparison): string {
  const tasks = new Set(members.map(({ taskId }) => taskId))
  return state.sessions
    .filter(({ taskId }) => tasks.has(taskId))
    .reduce(
      (latest, { lastActiveAt }) => (lastActiveAt > latest ? lastActiveAt : latest),
      createdAt
    )
}
