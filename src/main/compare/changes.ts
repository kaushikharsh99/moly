import { MAX_LISTED_FILES, type ChangedFile, type MemberChanges } from '../../shared/comparison'
import { git } from '../git'
import { uncommittedPaths } from '../orchestrator/local-merge'

const countOf = (text: string): number | null => (text === '-' ? null : Number(text))

// `git diff --numstat -z --no-renames`: "added<tab>removed<tab>path", each ended by a NUL.
export function parseNumstat(output: string): ChangedFile[] {
  return output
    .split('\0')
    .filter(Boolean)
    .map((entry) => {
      const [added, removed, ...path] = entry.split('\t')
      return { path: path.join('\t'), added: countOf(added), removed: countOf(removed) }
    })
}

export async function readChanges(
  worktree: string,
  baseCommit: string,
  env: NodeJS.ProcessEnv
): Promise<MemberChanges> {
  const commit = (await git(worktree, ['rev-parse', '--verify', 'HEAD^{commit}'], env)).trim()
  const [numstat, uncommitted] = await Promise.all([
    git(
      worktree,
      ['diff', '--numstat', '-z', '--no-renames', '--no-ext-diff', baseCommit, commit],
      env
    ),
    uncommittedPaths(worktree, env)
  ])
  const files = parseNumstat(numstat)
  const sum = (key: 'added' | 'removed'): number =>
    files.reduce((total, file) => total + (file[key] ?? 0), 0)
  return {
    commit,
    files: files.slice(0, MAX_LISTED_FILES),
    total: { files: files.length, added: sum('added'), removed: sum('removed') },
    uncommitted: uncommitted.length
  }
}
