import { byId } from '../../shared/by-id'
import { memberOf } from '../../shared/comparison'
import { splitLines } from '../../shared/lines'
import { record } from '../finish/local-merge'
import { defaultBranchOf } from '../finish/merge-policy'
import { branchTip, git } from '../git'
import { comparisonIn, saveStep, type CompareDeps } from './deps'

// A pick cut short while merging: git says whether the merge was made, and without one the pick is
// taken back.
export async function resumePick(d: CompareDeps, id: string): Promise<void> {
  const { decision } = comparisonIn(d.store.get(), id)
  if (decision?.kind !== 'pick' || decision.step !== 'merging') return
  await findMerge(d, id)
  await settlePick(d, id)
}

// Goes by the merge saved on the picked task, so an error after git's merge does not lose it.
export async function settlePick(d: CompareDeps, id: string): Promise<void> {
  const state = d.store.get()
  const { decision, members } = comparisonIn(state, id)
  if (decision?.kind !== 'pick' || decision.step !== 'merging') return
  const { agent } = decision
  const { taskId } = memberOf({ members }, agent)
  const commit = state.tasks.find(({ id }) => id === taskId)?.localMerge?.merge?.commit
  // The author has just dealt with this result, so the Board does not report it as finished.
  if (commit)
    d.store.update((draft) => {
      for (const session of draft.sessions) if (session.taskId === taskId) session.unread = false
    })
  await saveStep(d, id, (comparison) => {
    comparison.decision = commit ? { kind: 'pick', agent, step: 'discarding', commit } : null
  })
}

// A merge git made but Moly had no time to save: the one that took in the picked branch's tip.
async function findMerge(d: CompareDeps, id: string): Promise<void> {
  const state = d.store.get()
  const comparison = comparisonIn(state, id)
  if (comparison.decision?.kind !== 'pick') return
  const { taskId, sessionId } = memberOf(comparison, comparison.decision.agent)
  if (!taskId || !sessionId) return
  const task = byId(state.tasks, taskId, 'task')
  if (task.localMerge?.merge) return
  const { repoPath } = byId(state.projects, task.projectId, 'project')
  const env = await d.gitEnv(task.projectId)
  const tip = await branchTip(repoPath, task.branch, env)
  const range = `${comparison.baseCommit}..refs/heads/${defaultBranchOf(task.baseRef)}`
  const merges = await git(
    repoPath,
    ['rev-list', '--first-parent', '--merges', '--parents', range],
    env
  )
  const found = splitLines(merges)
    .map((line) => line.split(' '))
    .find(([, , taken]) => taken !== undefined && taken === tip)
  if (!found) return
  const [commit, before] = found
  record(d.localMerge, taskId, (local) => {
    local.merge = { before, commit, tip, sessionId }
    delete local.refused
  })
}
