import { byId } from '../../shared/by-id'
import { held, memberOf, type ComparisonMember } from '../../shared/comparison'
import { memberReview } from '../../shared/comparison-results'
import { messageOf } from '../../shared/errors'
import { readChanges } from './changes'
import { comparisonIn, type CompareDeps } from './deps'

// Reads anew what each branch still being compared changes.
async function readResults(d: CompareDeps, id: string): Promise<void> {
  const state = d.store.get()
  const { projectId, baseCommit, members } = comparisonIn(state, id)
  const env = await d.gitEnv(projectId)
  await Promise.all(
    members.map(async ({ agent, taskId }) => {
      if (!taskId || !held(state, taskId)) return
      try {
        const { worktreePath } = byId(state.tasks, taskId, 'task')
        const changes = await readChanges(worktreePath, baseCommit, env)
        change(d, id, agent, (member) => {
          member.changes = changes
        })
      } catch (error) {
        d.report(messageOf(error))
      }
    })
  )
}

// Reads the results and runs the tests that are still to run on them.
export async function refreshComparison(d: CompareDeps, id: string): Promise<void> {
  await d.queue.run(id, () => readResults(d, id))
  void d.tests.run(id)
}

// Before a decision, since the sessions and the worktrees that say it go with it.
export async function keepResults(d: CompareDeps, id: string): Promise<void> {
  await readResults(d, id)
  const state = d.store.get()
  const comparison = comparisonIn(state, id)
  for (const member of comparison.members) {
    const review = memberReview(state, comparison, member)
    if (review)
      change(d, id, member.agent, (draft) => {
        draft.review = review
      })
  }
}

export function change(
  d: Pick<CompareDeps, 'store'>,
  id: string,
  agent: ComparisonMember['agent'],
  apply: (member: ComparisonMember) => void
): void {
  d.store.update((draft) => apply(memberOf(comparisonIn(draft, id), agent)))
}
