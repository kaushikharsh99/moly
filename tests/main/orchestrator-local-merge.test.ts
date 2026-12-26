import { existsSync } from 'node:fs'
import {
  chmod,
  mkdir,
  mkdtemp,
  readdir,
  readFile,
  rm,
  symlink,
  utimes,
  writeFile
} from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  commitsBetween,
  discardWorktreeAndBranch,
  heldTips,
  landBatch,
  mergeIntoFolder,
  mergeIntoReady,
  mergeFiles,
  mergeTips,
  readBranchWork,
  readUndoFacts,
  readyStart,
  rebuildReady,
  stackBatch,
  takeOut,
  type BatchLanding,
  type TipTask
} from '../../src/main/orchestrator/local-merge'
import { dayOf } from '../../src/shared/day'
import { READY_BRANCH } from '../../src/shared/orchestrator/landing'
import { t } from '../../src/renderer/src/strings/t'
import type { TaskMerge } from '../../src/shared/orchestrator/state'
import { crlfGitEnv, fixtureGitEnv, runGit } from '../fixtures/git'

const DAY = new Date(2026, 10, 20)

const noReport = (message: string): never => {
  throw new Error(`unexpected report: ${message}`)
}

let root: string
let repo: string
let env: NodeJS.ProcessEnv

async function commit(cwd: string, file: string, text: string, message: string): Promise<string> {
  await writeFile(join(cwd, file), text)
  await runGit(env, cwd, 'add', file)
  await runGit(env, cwd, 'commit', '-qm', message)
  return runGit(env, cwd, 'rev-parse', 'HEAD')
}

// A branch with one commit adding hello.txt, merged into main the way Accept merges it.
async function merged(): Promise<TaskMerge> {
  const before = await runGit(env, repo, 'rev-parse', 'HEAD')
  await runGit(env, repo, 'branch', 'add-hello')
  await runGit(env, repo, 'switch', '-q', 'add-hello')
  const tip = await commit(repo, 'hello.txt', 'hello\n', 'Add hello')
  await runGit(env, repo, 'switch', '-q', 'main')
  const folderMerge = await mergeIntoFolder(repo, 'add-hello', 'main', env, noReport)
  if (folderMerge.kind !== 'merged') throw new Error('not merged')
  const commitId = folderMerge.commit
  await runGit(env, repo, 'branch', '-D', 'add-hello')
  return { branch: 'add-hello', target: 'main', before, commit: commitId, tip, by: 'author' }
}

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'moly-local-merge-'))
  repo = join(root, 'repo')
  env = fixtureGitEnv(root)
  await mkdir(repo)
  await runGit(env, repo, 'init', '-q', '-b', 'main')
  await commit(repo, 'README.md', 'fixture\n', 'Initial')
})

afterEach(async () => {
  vi.unstubAllEnvs()
  await rm(root, { recursive: true, force: true })
})

it('merges with a merge commit and gives it back', async () => {
  const merge = await merged()
  expect(merge.commit).toBe(await runGit(env, repo, 'rev-parse', 'HEAD'))
  expect(await runGit(env, repo, 'rev-parse', 'HEAD^1')).toBe(merge.before)
  expect(await runGit(env, repo, 'rev-parse', 'HEAD^2')).toBe(merge.tip)
  expect(await runGit(env, repo, 'log', '-1', '--format=%s')).toBe(
    t('orchestrator.mergeMessage', { branch: 'add-hello' })
  )
})

it('undoes a merge that conflicts and gives back nothing', async () => {
  await runGit(env, repo, 'branch', 'add-hello')
  await commit(repo, 'hello.txt', 'main\n', 'Main hello')
  await runGit(env, repo, 'switch', '-q', 'add-hello')
  await commit(repo, 'hello.txt', 'branch\n', 'Branch hello')
  await runGit(env, repo, 'switch', '-q', 'main')
  const head = await runGit(env, repo, 'rev-parse', 'HEAD')
  expect(await mergeIntoFolder(repo, 'add-hello', 'main', env, noReport)).toEqual({
    kind: 'conflict'
  })
  expect(await runGit(env, repo, 'rev-parse', 'HEAD')).toBe(head)
  expect(await runGit(env, repo, 'status', '--porcelain')).toBe('')
})

it('reads the files and commits of a merge when git answers in CRLF', async () => {
  const merge = await merged()
  const crlf = await crlfGitEnv(env, root)
  expect(await mergeFiles(repo, merge, crlf)).toEqual(['hello.txt'])
  expect(await commitsBetween(repo, merge.before, merge.commit, crlf)).toEqual(
    new Set([merge.commit, merge.tip])
  )
})

describe('files outside git that the merge adds', () => {
  // A branch adding these files, with main checked out again.
  async function branchAdding(
    files: Record<string, string>,
    executable: string[] = []
  ): Promise<void> {
    await runGit(env, repo, 'switch', '-q', '-c', 'add-site')
    for (const [path, text] of Object.entries(files)) {
      await mkdir(dirname(join(repo, path)), { recursive: true })
      await writeFile(join(repo, path), text)
    }
    for (const path of executable) await chmod(join(repo, path), 0o755)
    await runGit(env, repo, 'add', '.')
    await runGit(env, repo, 'commit', '-qm', 'Add site')
    await runGit(env, repo, 'switch', '-q', 'main')
  }

  async function asideFolders(): Promise<string[]> {
    return (await readdir(join(repo, '.git'))).filter((name) => name.startsWith('moly-aside-'))
  }

  it('merges over files equal to the merged ones, which git then keeps as they were', async () => {
    await branchAdding({ 'site/index.html': '<p>hi</p>\n', 'site/run.sh': 'echo hi\n' }, [
      'site/run.sh'
    ])
    await mkdir(join(repo, 'site'))
    await writeFile(join(repo, 'site/index.html'), '<p>hi</p>\n')
    await writeFile(join(repo, 'site/run.sh'), 'echo hi\n', { mode: 0o755 })
    const merged = await mergeIntoFolder(repo, 'add-site', 'main', env, noReport)
    expect(merged).toEqual({
      kind: 'merged',
      commit: await runGit(env, repo, 'rev-parse', 'HEAD'),
      setAsideIn: null
    })
    expect(await runGit(env, repo, 'status', '--porcelain', '--untracked-files=all')).toBe('')
    expect(await readFile(join(repo, 'site/index.html'), 'utf8')).toBe('<p>hi</p>\n')
    expect(await asideFolders()).toEqual([])
  })

  it('tells equal files apart from differing ones when git answers in CRLF', async () => {
    await branchAdding({ 'site/index.html': '<p>hi</p>\n', 'site/about.html': '<p>me</p>\n' })
    await mkdir(join(repo, 'site'))
    await writeFile(join(repo, 'site/index.html'), '<p>hi</p>\n')
    await writeFile(join(repo, 'site/about.html'), '<p>changed</p>\n')
    expect(
      await mergeIntoFolder(repo, 'add-site', 'main', await crlfGitEnv(env, root), noReport)
    ).toEqual({ kind: 'in-the-way', differing: ['site/about.html'] })
  })

  it('keeps the bytes of a file that git would check out converted', async () => {
    await commit(repo, '.gitattributes', '*.txt text eol=crlf\n', 'Check out text as CRLF')
    await branchAdding({ 'notes.txt': 'one\ntwo\n' })
    await writeFile(join(repo, 'notes.txt'), 'one\ntwo\n')
    expect(await mergeIntoFolder(repo, 'add-site', 'main', env, noReport)).toMatchObject({
      kind: 'merged'
    })
    expect(await readFile(join(repo, 'notes.txt'), 'utf8')).toBe('one\ntwo\n')
    expect(await runGit(env, repo, 'status', '--porcelain', '--untracked-files=all')).toBe('')
  })

  it.runIf(process.platform === 'darwin')(
    'takes a file whose name differs only in case for the one the merge adds',
    async () => {
      await branchAdding({ 'Notes.md': 'notes\n' })
      await writeFile(join(repo, 'notes.md'), 'notes\n')
      expect(await mergeIntoFolder(repo, 'add-site', 'main', env, noReport)).toMatchObject({
        kind: 'merged'
      })
      expect(await runGit(env, repo, 'status', '--porcelain', '--untracked-files=all')).toBe('')
    }
  )

  it('names the files that differ in bytes, executable bit or kind, and touches nothing', async () => {
    await branchAdding(
      { 'same.txt': 'same\n', 'other.txt': 'theirs\n', 'run.sh': 'echo\n', 'link.txt': 'same\n' },
      ['run.sh']
    )
    await writeFile(join(repo, 'same.txt'), 'same\n')
    await writeFile(join(repo, 'other.txt'), 'mine\n')
    await writeFile(join(repo, 'run.sh'), 'echo\n')
    await symlink('same.txt', join(repo, 'link.txt'))
    const head = await runGit(env, repo, 'rev-parse', 'HEAD')
    expect(await mergeIntoFolder(repo, 'add-site', 'main', env, noReport)).toEqual({
      kind: 'in-the-way',
      differing: ['link.txt', 'other.txt', 'run.sh']
    })
    expect(await runGit(env, repo, 'rev-parse', 'HEAD')).toBe(head)
    expect(await readFile(join(repo, 'same.txt'), 'utf8')).toBe('same\n')
    expect(await readFile(join(repo, 'other.txt'), 'utf8')).toBe('mine\n')
    expect(await asideFolders()).toEqual([])
  })

  it('keeps a merge it made and reports when git cannot take the files in again', async () => {
    await branchAdding({ 'notes.txt': 'notes\n' })
    await writeFile(join(repo, 'notes.txt'), 'notes\n')
    // Holds the index once the merge is committed, so the git add after it fails.
    await writeFile(join(repo, '.git/hooks/post-merge'), '#!/bin/sh\ntouch .git/index.lock\n', {
      mode: 0o755
    })
    const reports: string[] = []
    const merged = await mergeIntoFolder(repo, 'add-site', 'main', env, (message) =>
      reports.push(message)
    )
    expect(merged).toEqual({
      kind: 'merged',
      commit: await runGit(env, repo, 'rev-parse', 'HEAD'),
      setAsideIn: null
    })
    expect(await readFile(join(repo, 'notes.txt'), 'utf8')).toBe('notes\n')
    const [before] = t('orchestrator.asideNotAdded', { branch: 'add-site', reason: '\0' }).split(
      '\0'
    )
    expect(reports).toEqual([expect.stringMatching(new RegExp(`^${before}.*index\\.lock`))])
  })

  it('puts the files back when the merge conflicts after they were set aside', async () => {
    await branchAdding({ 'site/index.html': '<p>hi</p>\n' })
    await runGit(env, repo, 'switch', '-q', 'add-site')
    await commit(repo, 'README.md', 'branch\n', 'Branch readme')
    await runGit(env, repo, 'switch', '-q', 'main')
    await commit(repo, 'README.md', 'main\n', 'Main readme')
    await mkdir(join(repo, 'site'))
    await writeFile(join(repo, 'site/index.html'), '<p>hi</p>\n')
    const head = await runGit(env, repo, 'rev-parse', 'HEAD')
    expect(await mergeIntoFolder(repo, 'add-site', 'main', env, noReport)).toEqual({
      kind: 'conflict'
    })
    expect(await runGit(env, repo, 'rev-parse', 'HEAD')).toBe(head)
    expect(await readFile(join(repo, 'site/index.html'), 'utf8')).toBe('<p>hi</p>\n')
    expect(await runGit(env, repo, 'status', '--porcelain', '--untracked-files=all')).toBe(
      '?? site/index.html'
    )
    expect(await asideFolders()).toEqual([])
  })
})

describe('setting files outside git aside to merge', () => {
  const aside = (): string => `${repo}-before-merge-${dayOf(DAY)}`

  // A branch adding hello.txt, with a differing hello.txt outside git in the project folder.
  async function inTheWay(): Promise<void> {
    await runGit(env, repo, 'switch', '-q', '-c', 'add-hello')
    await commit(repo, 'hello.txt', 'hello\n', 'Add hello')
    await runGit(env, repo, 'switch', '-q', 'main')
    await writeFile(join(repo, 'hello.txt'), 'mine\n')
  }

  afterEach(async () => {
    await chmod(root, 0o755)
    if (existsSync(aside())) await chmod(aside(), 0o755)
  })

  // inTheWay, plus same.txt that the branch adds and the folder holds with the same bytes; with
  // conflicting, the branch and main also change README.md each their own way.
  async function withAnEqualFile(conflicting = false): Promise<void> {
    await runGit(env, repo, 'switch', '-q', '-c', 'add-hello')
    await commit(repo, 'hello.txt', 'hello\n', 'Add hello')
    await commit(repo, 'same.txt', 'same\n', 'Add same')
    if (conflicting) await commit(repo, 'README.md', 'branch\n', 'Branch readme')
    await runGit(env, repo, 'switch', '-q', 'main')
    if (conflicting) await commit(repo, 'README.md', 'main\n', 'Main readme')
    await writeFile(join(repo, 'hello.txt'), 'mine\n')
    await writeFile(join(repo, 'same.txt'), 'same\n')
  }

  it('moves only the differing files next to the project, under the next free name, and merges', async () => {
    await withAnEqualFile()
    await mkdir(aside())
    expect(await mergeIntoFolder(repo, 'add-hello', 'main', env, noReport, DAY)).toEqual({
      kind: 'merged',
      commit: await runGit(env, repo, 'rev-parse', 'HEAD'),
      setAsideIn: `${aside()}-2`
    })
    expect(await readdir(`${aside()}-2`)).toEqual(['hello.txt'])
    expect(await readFile(join(`${aside()}-2`, 'hello.txt'), 'utf8')).toBe('mine\n')
    expect(await readFile(join(repo, 'hello.txt'), 'utf8')).toBe('hello\n')
    expect(await runGit(env, repo, 'status', '--porcelain', '--untracked-files=all')).toBe('')
  })

  it('puts every file back when the merge conflicts', async () => {
    await withAnEqualFile(true)
    expect(await mergeIntoFolder(repo, 'add-hello', 'main', env, noReport, DAY)).toEqual({
      kind: 'conflict'
    })
    expect(await readFile(join(repo, 'hello.txt'), 'utf8')).toBe('mine\n')
    expect(await readFile(join(repo, 'same.txt'), 'utf8')).toBe('same\n')
    expect(existsSync(aside())).toBe(false)
  })

  it('makes no folder when nothing differs any more by the time of the click', async () => {
    await withAnEqualFile()
    await writeFile(join(repo, 'hello.txt'), 'hello\n')
    expect(await mergeIntoFolder(repo, 'add-hello', 'main', env, noReport, DAY)).toMatchObject({
      kind: 'merged',
      setAsideIn: null
    })
    expect(existsSync(aside())).toBe(false)
  })

  it('refuses before moving anything when the folder next to the project cannot be made', async () => {
    await inTheWay()
    await chmod(root, 0o555)
    await expect(mergeIntoFolder(repo, 'add-hello', 'main', env, noReport, DAY)).rejects.toThrow(
      t('orchestrator.copiesAside.noFolder', { path: aside(), reason: '\0' }).split('\0')[0]
    )
    expect(await readFile(join(repo, 'hello.txt'), 'utf8')).toBe('mine\n')
  })

  it('puts the files back when the merge fails, and says so', async () => {
    await inTheWay()
    // With no one to commit as, git refuses the merge before it starts.
    await runGit(env, repo, 'config', 'user.useConfigOnly', 'true')
    const anonymous = { ...env, GIT_AUTHOR_EMAIL: undefined, GIT_COMMITTER_EMAIL: undefined }
    const failed = mergeIntoFolder(repo, 'add-hello', 'main', anonymous, noReport, DAY)
    await expect(failed).rejects.toThrow(
      /^The merge failed, and the files set aside are back in the project folder\. .*could not be merged into main/
    )
    expect(await readFile(join(repo, 'hello.txt'), 'utf8')).toBe('mine\n')
    expect(existsSync(aside())).toBe(false)
  })

  it('names the folder the files stay in when they cannot be put back', async () => {
    await inTheWay()
    // Stops the merge commit, so the merge is undone, and locks the files where they were set aside.
    await writeFile(
      join(repo, '.git/hooks/pre-merge-commit'),
      `#!/bin/sh\nchmod 555 '${aside()}'\nexit 1\n`,
      { mode: 0o755 }
    )
    await expect(mergeIntoFolder(repo, 'add-hello', 'main', env, noReport, DAY)).rejects.toThrow(
      new RegExp(`They are in ${aside()}\\.$`)
    )
    expect(await readFile(join(aside(), 'hello.txt'), 'utf8')).toBe('mine\n')
  })
})

it('reads what an undo needs: the branch, main now, and whether the merge is still in it', async () => {
  const merge = await merged()
  expect(await readUndoFacts(repo, merge, env)).toEqual({
    current: 'main',
    mainDirty: false,
    targetTip: merge.commit,
    inMain: true,
    branchTip: null
  })
  await writeFile(join(repo, 'README.md'), 'edited\n')
  await runGit(env, repo, 'branch', 'add-hello', merge.tip)
  await runGit(env, repo, 'reset', '-q', '--keep', merge.before)
  expect(await readUndoFacts(repo, merge, env)).toMatchObject({
    mainDirty: true,
    targetTip: merge.before,
    inMain: false,
    branchTip: merge.tip
  })
})

// A task's worktree is refused while the project's index is locked, so a read must not take that lock.
it('reads the project folder without writing its index', async () => {
  const merge = await merged()
  await utimes(join(repo, 'README.md'), DAY, DAY)
  const index = await readFile(join(repo, '.git/index'))
  await readUndoFacts(repo, merge, env)
  expect(await readFile(join(repo, '.git/index'))).toEqual(index)
})

it('restores main to its commit before the merge and keeps the work on the branch', async () => {
  const merge = await merged()
  expect(await takeOut(repo, merge, 'restore', env)).toBe(true)
  expect(await runGit(env, repo, 'rev-parse', 'HEAD')).toBe(merge.before)
  expect(existsSync(join(repo, 'hello.txt'))).toBe(false)
  expect(await runGit(env, repo, 'rev-parse', 'refs/heads/add-hello')).toBe(merge.tip)
  expect(await runGit(env, repo, 'status', '--porcelain')).toBe('')
})

it('takes the merge out with a revert commit when something landed after it', async () => {
  const merge = await merged()
  const later = await commit(repo, 'later.txt', 'later\n', 'Later')
  expect(await takeOut(repo, merge, 'revert', env)).toBe(true)
  expect(await runGit(env, repo, 'rev-parse', 'HEAD^')).toBe(later)
  expect(await runGit(env, repo, 'log', '-1', '--format=%s')).toBe(
    t('orchestrator.revertMessage', { branch: 'add-hello' })
  )
  expect(existsSync(join(repo, 'hello.txt'))).toBe(false)
  expect(await readFile(join(repo, 'later.txt'), 'utf8')).toBe('later\n')
  expect(await runGit(env, repo, 'rev-parse', 'refs/heads/add-hello')).toBe(merge.tip)
})

it('changes nothing when the revert conflicts with what landed after the merge', async () => {
  const merge = await merged()
  const later = await commit(repo, 'hello.txt', 'changed later\n', 'Change hello')
  expect(await takeOut(repo, merge, 'revert', env)).toBe(false)
  expect(await runGit(env, repo, 'rev-parse', 'HEAD')).toBe(later)
  expect(await runGit(env, repo, 'status', '--porcelain')).toBe('')
  expect(await runGit(env, repo, 'branch', '--list', 'add-hello')).toBe('')
})

it('leaves main and the branch as they were when main cannot be put back', async () => {
  const merge = await merged()
  await writeFile(join(repo, 'hello.txt'), 'edited\n')
  await expect(takeOut(repo, merge, 'restore', env)).rejects.toThrow()
  expect(await runGit(env, repo, 'rev-parse', 'HEAD')).toBe(merge.commit)
  expect(await runGit(env, repo, 'branch', '--list', 'add-hello')).toBe('')
})

describe('reading what a branch carries', () => {
  const work = (): ReturnType<typeof readBranchWork> =>
    readBranchWork(repo, { branch: 'main', worktreePath: repo }, ['refs/heads/main'], env)

  it('lists every uncommitted file by its real name: changed, renamed, untracked and quoted', async () => {
    await commit(repo, 'old.txt', 'old\n', 'Add old')
    await runGit(env, repo, 'mv', 'old.txt', 'renamed.txt')
    await writeFile(join(repo, 'README.md'), 'changed\n')
    await mkdir(join(repo, 'notes'))
    await writeFile(join(repo, 'notes', 'café plan.md'), 'plan\n')
    expect(await work()).toMatchObject({
      uncommitted: ['README.md', 'renamed.txt', 'notes/café plan.md']
    })
  })

  it('lists nothing in a clean worktree', async () => {
    expect(await work()).toMatchObject({ uncommitted: [] })
  })
})

describe('throwing a task away', () => {
  const branch = 'add-hello'
  let worktreePath: string
  const discard = (): Promise<void> => discardWorktreeAndBranch(repo, { branch, worktreePath }, env)
  const branches = (): Promise<string> => runGit(env, repo, 'branch', '--list', branch)

  beforeEach(async () => {
    vi.stubEnv('MOLY_WORKTREE_ROOT', join(root, 'worktrees'))
    worktreePath = join(root, 'worktrees', 'space', 'project', branch)
    await runGit(env, repo, 'worktree', 'add', '-q', '-b', branch, worktreePath)
    await writeFile(join(worktreePath, 'draft.txt'), 'draft\n')
  })

  it.each([
    [
      'has forgotten',
      async () => {
        await runGit(env, repo, 'worktree', 'remove', '--force', worktreePath)
        await mkdir(worktreePath)
      }
    ],
    ['still lists', () => rm(join(worktreePath, '.git'))],
    [
      'takes for a part of the repository around it',
      async () => {
        await rm(join(worktreePath, '.git'))
        await runGit(env, root, 'init', '-q')
      }
    ]
  ])('deletes what is left of a worktree git %s', async (_, cutShort) => {
    await cutShort()
    await writeFile(join(worktreePath, 'late.txt'), 'late\n')
    await discard()
    expect(existsSync(worktreePath)).toBe(false)
    expect(await branches()).toBe('')
  })

  it('leaves a worktree that is locked, and a folder where Moly makes none', async () => {
    await runGit(env, repo, 'worktree', 'lock', worktreePath)
    await expect(discard()).rejects.toThrow()
    expect(existsSync(join(worktreePath, 'draft.txt'))).toBe(true)

    worktreePath = join(root, 'worktrees', 'space')
    await expect(discard()).rejects.toThrow()
    vi.stubEnv('MOLY_WORKTREE_ROOT', join(root, 'none'))
    await expect(discard()).rejects.toThrow(t('errors.gitFailed'))
    expect(existsSync(worktreePath)).toBe(true)
    expect(await branches()).not.toBe('')
  })

  it('leaves the worktree of another project', async () => {
    const other = join(root, 'other')
    await runGit(env, root, 'init', '-q', '-b', 'main', other)
    await commit(other, 'README.md', 'other\n', 'Initial')
    worktreePath = join(root, 'worktrees', 'space', 'other', 'theirs')
    await runGit(env, other, 'worktree', 'add', '-q', worktreePath)
    await expect(discard()).rejects.toThrow()
    expect(existsSync(join(worktreePath, 'README.md'))).toBe(true)
  })
})

describe('the ready-to-send branch', () => {
  const GITHUB_MAIN = 'refs/remotes/origin/main'
  const ready = (): Promise<string> => runGit(env, repo, 'rev-parse', READY_BRANCH)

  // A branch off main with one commit adding file.
  async function taskBranch(branch: string, file: string, text = `${file}\n`): Promise<string> {
    await runGit(env, repo, 'switch', '-q', '-c', branch, 'main')
    const tip = await commit(repo, file, text, `Add ${file}`)
    await runGit(env, repo, 'switch', '-q', 'main')
    return tip
  }

  // GitHub's main moves on to a commit with tree's files on top of parent, as a fetch shows it.
  async function githubMoves(tree: string, parent: string): Promise<string> {
    const moved = await runGit(
      env,
      repo,
      'commit-tree',
      `${tree}^{tree}`,
      '-p',
      parent,
      '-m',
      'On GitHub'
    )
    await runGit(env, repo, 'update-ref', GITHUB_MAIN, moved)
    return moved
  }

  async function acceptInto(branch: string): Promise<string | null> {
    return mergeIntoReady(repo, branch, await readyStart(repo, 'main', env), env)
  }

  beforeEach(async () => {
    await runGit(env, repo, 'update-ref', GITHUB_MAIN, 'HEAD')
  })

  it('starts from GitHub main and keeps its own work while GitHub lacks it', async () => {
    const main = await runGit(env, repo, 'rev-parse', 'HEAD')
    expect(await readyStart(repo, 'main', env)).toEqual({
      commit: main,
      name: 'origin/main',
      tip: ''
    })
    await taskBranch('add-hello', 'hello.txt')
    const merged = await acceptInto('add-hello')
    expect(merged).toBe(await ready())
    expect(await runGit(env, repo, 'rev-parse', 'HEAD')).toBe(main)

    await githubMoves(main, main)
    expect(await readyStart(repo, 'main', env)).toEqual({
      commit: merged,
      name: READY_BRANCH,
      tip: merged
    })
  })

  it('starts over from GitHub main once GitHub took its work in, even squashed', async () => {
    const main = await runGit(env, repo, 'rev-parse', 'HEAD')
    await taskBranch('add-hello', 'hello.txt')
    const merged = (await acceptInto('add-hello')) ?? ''
    // One new commit with the same files, not the merge itself.
    const squashed = await githubMoves(merged, main)
    expect(await readyStart(repo, 'main', env)).toEqual({
      commit: squashed,
      name: 'origin/main',
      tip: merged
    })
  })

  it('leaves the branch as it was when the task conflicts with it', async () => {
    await taskBranch('add-hello', 'hello.txt')
    const merged = await acceptInto('add-hello')
    await taskBranch('other-hello', 'hello.txt', 'other\n')
    expect(await acceptInto('other-hello')).toBeNull()
    expect(await ready()).toBe(merged)
    expect(await runGit(env, repo, 'worktree', 'list', '--porcelain')).not.toContain('moly-ready-')
  })

  it('refuses to move while a folder has it checked out', async () => {
    await taskBranch('add-hello', 'hello.txt')
    const merged = await acceptInto('add-hello')
    await runGit(env, repo, 'switch', '-q', READY_BRANCH)
    await taskBranch('add-bye', 'bye.txt')
    await runGit(env, repo, 'switch', '-q', READY_BRANCH)
    await expect(acceptInto('add-bye')).rejects.toThrow(
      t('orchestrator.readyCheckedOut', { branch: READY_BRANCH })
    )
    expect(await ready()).toBe(merged)
  })

  it('refuses to drop it while a folder has it checked out, with git that answers in CRLF', async () => {
    await taskBranch('add-hello', 'hello.txt')
    await acceptInto('add-hello')
    await runGit(env, repo, 'switch', '-q', READY_BRANCH)
    await expect(rebuildReady(repo, GITHUB_MAIN, [], await crlfGitEnv(env, root))).rejects.toThrow(
      t('orchestrator.readyCheckedOut', { branch: READY_BRANCH })
    )
  })

  it('is made again from GitHub main with only the tasks still waiting, once GitHub merged the rest', async () => {
    const sentTip = await taskBranch('sent', 'sent.txt')
    const waitingTip = await taskBranch('waiting', 'waiting.txt')
    await acceptInto('sent')
    await acceptInto('waiting')
    // GitHub took the sent task in as one squashed commit.
    const github = await githubMoves(sentTip, await runGit(env, repo, 'rev-parse', 'main'))

    const rebuilt = await rebuildReady(
      repo,
      github,
      [{ id: 'waiting', branch: 'waiting', tip: waitingTip }],
      env
    )
    const tip = await ready()
    expect(rebuilt).toEqual({ merges: [{ taskId: 'waiting', before: github, commit: tip }] })
    expect(await runGit(env, repo, 'rev-parse', `${tip}^1`)).toBe(github)
    expect(await runGit(env, repo, 'rev-parse', `${tip}^2`)).toBe(waitingTip)
    expect(await runGit(env, repo, 'show', `${tip}:sent.txt`)).toBe('sent.txt')
  })

  it('goes once nothing waits to be sent', async () => {
    await taskBranch('sent', 'sent.txt')
    await acceptInto('sent')
    expect(await rebuildReady(repo, 'HEAD', [], env)).toEqual({ merges: [] })
    expect(await runGit(env, repo, 'branch', '--list', READY_BRANCH)).toBe('')
  })

  it('stays as it was when a waiting task conflicts with GitHub main', async () => {
    const waitingTip = await taskBranch('waiting', 'waiting.txt')
    await acceptInto('waiting')
    const old = await ready()
    const other = await commit(repo, 'waiting.txt', 'other\n', 'Other waiting')
    expect(
      await rebuildReady(repo, other, [{ id: 'waiting', branch: 'waiting', tip: waitingTip }], env)
    ).toEqual({ conflict: 'waiting' })
    expect(await ready()).toBe(old)
  })

  it('reverts a merge in it without checking it out', async () => {
    const main = await runGit(env, repo, 'rev-parse', 'HEAD')
    const tip = await taskBranch('add-hello', 'hello.txt')
    await taskBranch('add-bye', 'bye.txt')
    const first = (await acceptInto('add-hello')) ?? ''
    const second = await acceptInto('add-bye')
    await runGit(env, repo, 'branch', '-D', 'add-hello')
    const merge: TaskMerge = {
      branch: 'add-hello',
      target: READY_BRANCH,
      before: main,
      commit: first,
      tip,
      by: 'author'
    }
    // Work in the project folder is not the ready-to-send branch's concern.
    await writeFile(join(repo, 'README.md'), 'edited\n')
    expect(await readUndoFacts(repo, merge, env)).toMatchObject({ targetTip: second, inMain: true })

    expect(await takeOut(repo, merge, 'revert', env)).toBe(true)
    expect(await runGit(env, repo, 'rev-parse', `${READY_BRANCH}^`)).toBe(second)
    expect(await runGit(env, repo, 'ls-tree', '--name-only', READY_BRANCH)).toBe(
      'README.md\nbye.txt'
    )
    expect(await runGit(env, repo, 'rev-parse', 'refs/heads/add-hello')).toBe(tip)
    expect(await runGit(env, repo, 'rev-parse', 'HEAD')).toBe(main)
    expect(await runGit(env, repo, 'worktree', 'list', '--porcelain')).not.toContain('moly-ready-')
  })
})

describe('building a pull request from task tips', () => {
  // Two task branches off main; the second took the first in, as after a conflict.
  async function tips(): Promise<{ a: string; b: string; main: string }> {
    const main = await runGit(env, repo, 'rev-parse', 'HEAD')
    await runGit(env, repo, 'switch', '-qc', 'a')
    const a = await commit(repo, 'a.txt', 'a\n', 'Add a')
    await runGit(env, repo, 'switch', '-qc', 'b')
    const b = await commit(repo, 'b.txt', 'b\n', 'Add b')
    await runGit(env, repo, 'switch', '-q', 'main')
    await runGit(env, repo, 'branch', '-D', 'a', 'b')
    return { a, b, main }
  }

  it('tells which tips hold another', async () => {
    const { a, b, main } = await tips()
    const held = await heldTips(
      repo,
      [
        { id: 'a', tip: a },
        { id: 'b', tip: b }
      ],
      main,
      env
    )
    expect(held).toEqual(
      new Map([
        ['a', []],
        ['b', ['a']]
      ])
    )
  })

  it('tells which tips hold another when git answers in CRLF', async () => {
    const { a, b, main } = await tips()
    const tasks = [
      { id: 'a', tip: a },
      { id: 'b', tip: b }
    ]
    expect(await heldTips(repo, tasks, main, await crlfGitEnv(env, root))).toEqual(
      new Map([
        ['a', []],
        ['b', ['a']]
      ])
    )
  })

  it('merges the tips onto the start in order, without touching the project folder', async () => {
    const { a, b, main } = await tips()
    const built = await mergeTips(
      repo,
      main,
      'main',
      [
        { id: 'a', branch: 'a', tip: a },
        { id: 'b', branch: 'b', tip: b }
      ],
      env
    )
    if (!('commit' in built)) throw new Error('conflict')
    expect(await runGit(env, repo, 'rev-parse', `${built.commit}^2`)).toBe(b)
    expect(await runGit(env, repo, 'rev-parse', `${built.commit}^1^2`)).toBe(a)
    expect(await runGit(env, repo, 'rev-parse', 'HEAD')).toBe(main)
  })

  it('names the first task that conflicts and keeps nothing', async () => {
    const { a } = await tips()
    const other = await commit(repo, 'a.txt', 'other\n', 'Other a')
    expect(await mergeTips(repo, other, 'main', [{ id: 'a', branch: 'a', tip: a }], env)).toEqual({
      conflict: 'a'
    })
    expect(await runGit(env, repo, 'worktree', 'list', '--porcelain')).not.toContain('moly-ready')
  })
})

describe('stacking and landing a batch', () => {
  async function batch(): Promise<{ main: string; tasks: TipTask[] }> {
    const main = await runGit(env, repo, 'rev-parse', 'HEAD')
    const tasks = []
    for (const id of ['a', 'b']) {
      await runGit(env, repo, 'switch', '-qc', id, main)
      tasks.push({ id, branch: id, tip: await commit(repo, `${id}.txt`, `${id}\n`, `Add ${id}`) })
    }
    await runGit(env, repo, 'switch', '-q', 'main')
    return { main, tasks }
  }

  async function stacked(): Promise<{ main: string; commit: string }> {
    const { main, tasks } = await batch()
    const stack = await stackBatch(repo, main, 'main', tasks, env, async () => undefined)
    if (!('commit' in stack)) throw new Error('conflict')
    return { main, commit: stack.commit }
  }

  const land = (target: string, targetTip: string, commitId: string): Promise<BatchLanding> =>
    landBatch(repo, target, { targetTip, commit: commitId, branches: ['a', 'b'] }, env, noReport)

  const worktrees = (): Promise<string> => runGit(env, repo, 'worktree', 'list', '--porcelain')

  it('tests every task merged together, each its own merge, then removes the worktree', async () => {
    const { main, tasks } = await batch()
    const stack = await stackBatch(repo, main, 'main', tasks, env, async (cwd) => ({
      files: (await readdir(cwd)).sort(),
      listed: await worktrees()
    }))
    if (!('commit' in stack)) throw new Error('conflict')
    expect(stack.tested.files).toEqual(['.git', 'README.md', 'a.txt', 'b.txt'])
    expect(stack.tested.listed).toContain('moly-ready')
    expect(stack.merges.map(({ taskId, before }) => [taskId, before])).toEqual([
      ['a', main],
      ['b', stack.merges[0].commit]
    ])
    expect(stack.merges[1].commit).toBe(stack.commit)
    expect(await worktrees()).not.toContain('moly-ready')

    expect(await land('main', main, stack.commit)).toEqual({ kind: 'landed' })
    expect(await runGit(env, repo, 'rev-parse', 'HEAD')).toBe(stack.commit)
    expect((await runGit(env, repo, 'log', '--merges', '--format=%s')).split('\n')).toEqual([
      t('orchestrator.mergeMessage', { branch: 'b' }),
      t('orchestrator.mergeMessage', { branch: 'a' })
    ])
    expect(await readFile(join(repo, 'b.txt'), 'utf8')).toBe('b\n')
    expect(await runGit(env, repo, 'status', '--porcelain')).toBe('')
  })

  it('removes the worktree when the test fails', async () => {
    const { main, tasks } = await batch()
    await expect(
      stackBatch(repo, main, 'main', tasks, env, async () => {
        throw new Error('stopped')
      })
    ).rejects.toThrow('stopped')
    expect(await worktrees()).not.toContain('moly-ready')
  })

  it('names the first task that conflicts and does not test', async () => {
    const { main, tasks } = await batch()
    await runGit(env, repo, 'switch', '-qc', 'c', main)
    const c = await commit(repo, 'b.txt', 'other\n', 'Other b')
    await runGit(env, repo, 'switch', '-q', 'main')
    let tested = false
    const all = [...tasks, { id: 'c', branch: 'c', tip: c }]
    expect(
      await stackBatch(repo, main, 'main', all, env, async () => {
        tested = true
      })
    ).toEqual({ conflict: 'c' })
    expect(tested).toBe(false)
    expect(await worktrees()).not.toContain('moly-ready')
  })

  it('refuses to land once main moved, leaving it as it is', async () => {
    const { main, commit: commitId } = await stacked()
    const author = await commit(repo, 'author.txt', 'mine\n', 'Author work')
    expect(await land('main', main, commitId)).toEqual({ kind: 'moved' })
    expect(await runGit(env, repo, 'rev-parse', 'HEAD')).toBe(author)
  })

  it('refuses a project folder with uncommitted changes as a single merge does', async () => {
    const { main, commit: commitId } = await stacked()
    await writeFile(join(repo, 'README.md'), 'changed\n')
    await expect(land('main', main, commitId)).rejects.toThrow(
      t('orchestrator.acceptRefused.mainDirty')
    )
    expect(await runGit(env, repo, 'rev-parse', 'HEAD')).toBe(main)
  })

  it('names files outside git in the way, and lands over equal ones', async () => {
    const { main, commit: commitId } = await stacked()
    await writeFile(join(repo, 'a.txt'), 'a\n')
    await writeFile(join(repo, 'b.txt'), 'mine\n')
    expect(await land('main', main, commitId)).toEqual({ kind: 'in-the-way', differing: ['b.txt'] })
    expect(await runGit(env, repo, 'rev-parse', 'HEAD')).toBe(main)
    await rm(join(repo, 'b.txt'))
    expect(await land('main', main, commitId)).toEqual({ kind: 'landed' })
    expect(await runGit(env, repo, 'rev-parse', 'HEAD')).toBe(commitId)
    expect(await runGit(env, repo, 'status', '--porcelain')).toBe('')
  })

  it('lands over a file the batch changes that was saved again unchanged', async () => {
    const main = await runGit(env, repo, 'rev-parse', 'HEAD')
    await runGit(env, repo, 'switch', '-qc', 'a')
    const tip = await commit(repo, 'README.md', 'changed\n', 'Change README')
    await runGit(env, repo, 'switch', '-q', 'main')
    const task = { id: 'a', branch: 'a', tip }
    const stack = await stackBatch(repo, main, 'main', [task], env, async () => undefined)
    if (!('commit' in stack)) throw new Error('conflict')
    await utimes(join(repo, 'README.md'), DAY, DAY)
    const batch = { targetTip: main, commit: stack.commit, branches: ['a'] }
    expect(await landBatch(repo, 'main', batch, env, noReport)).toEqual({ kind: 'landed' })
    expect(await readFile(join(repo, 'README.md'), 'utf8')).toBe('changed\n')
  })

  describe('onto the ready-to-send branch', () => {
    it('makes the branch when there was none', async () => {
      const { main, commit: commitId } = await stacked()
      expect(await land(READY_BRANCH, '', commitId)).toEqual({ kind: 'landed' })
      expect(await runGit(env, repo, 'rev-parse', READY_BRANCH)).toBe(commitId)
      expect(await runGit(env, repo, 'rev-parse', 'HEAD')).toBe(main)
    })

    it('moves from its own tip once GitHub took its work, not from the stacking base', async () => {
      const sent = await runGit(env, repo, 'rev-parse', 'HEAD')
      await runGit(env, repo, 'branch', READY_BRANCH, sent)
      await commit(repo, 'github.txt', 'merged\n', 'Merged on GitHub')
      const { commit: commitId } = await stacked()
      expect(await land(READY_BRANCH, sent, commitId)).toEqual({ kind: 'landed' })
      expect(await runGit(env, repo, 'rev-parse', READY_BRANCH)).toBe(commitId)
    })

    it('refuses once another task moved it, leaving it as it is', async () => {
      const { main, commit: commitId } = await stacked()
      await runGit(env, repo, 'branch', READY_BRANCH, main)
      const other = await commit(repo, 'other.txt', 'other\n', 'Other task')
      await runGit(env, repo, 'branch', '-f', READY_BRANCH, other)
      expect(await land(READY_BRANCH, main, commitId)).toEqual({ kind: 'moved' })
      expect(await runGit(env, repo, 'rev-parse', READY_BRANCH)).toBe(other)
    })
  })
})
