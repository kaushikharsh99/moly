import { execFileSync } from 'node:child_process'
import {
  chmod,
  copyFile,
  lstat,
  mkdir,
  mkdtemp,
  open,
  readFile,
  readdir,
  realpath,
  rm,
  stat,
  symlink,
  writeFile
} from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  createTaskWorktree,
  detectBaseRef,
  previewTaskBaseRef,
  gitErrorReason,
  listBranches,
  prepareWorktreeGitDirs,
  listWorktrees,
  adoptionBaseRef,
  canonicalRepo,
  projectSlug,
  findRepoRoot,
  slugifyBranch,
  validateTaskWorktree
} from '../../src/main/git'
import { t } from '../../src/renderer/src/strings/t'
import { crlfGitEnv, fixtureGitEnv, runGit } from '../fixtures/git'
import { onMac } from '../fixtures/platform'

vi.mock('node:fs/promises', async (importOriginal) => {
  const actual = await importOriginal<typeof import('node:fs/promises')>()
  return { ...actual, copyFile: vi.fn(actual.copyFile) }
})

const actual = await vi.importActual<typeof import('node:fs/promises')>('node:fs/promises')

let root: string
let env: NodeJS.ProcessEnv

function git(cwd: string, ...args: string[]): Promise<string> {
  return runGit(env, cwd, ...args)
}

async function initRepo(branch = 'main'): Promise<string> {
  const repo = join(root, 'repo')
  await git(root, 'init', '-b', branch, repo)
  await writeFile(join(repo, 'README.md'), 'original\n')
  await git(repo, 'add', '.')
  await git(repo, 'commit', '-m', 'Initial fixture')
  return repo
}

async function cloneRepo(
  branch = 'main'
): Promise<{ repo: string; remote: string; clone: string }> {
  const repo = await initRepo(branch)
  const remote = join(root, 'remote.git')
  const clone = join(root, 'clone')
  await git(root, 'clone', '--bare', repo, remote)
  await git(root, 'clone', remote, clone)
  return { repo, remote, clone }
}

beforeEach(async () => {
  vi.mocked(copyFile).mockReset()
  root = await mkdtemp(join(tmpdir(), 'moly-git-'))
  env = fixtureGitEnv(root)
})

afterEach(async () => {
  vi.restoreAllMocks()
  await rm(root, { recursive: true, force: true })
})

describe('gitErrorReason', () => {
  it('returns the first cause, skips warnings and hints, and falls back for empty stderr', () => {
    expect(
      gitErrorReason(
        'ERROR: Repository not found.\nfatal: Could not read from remote repository.\n\nPlease make sure you have the correct access rights\nand the repository exists.\n'
      )
    ).toBe('ERROR: Repository not found.')
    expect(
      gitErrorReason(
        "warning: redirecting to https://example.invalid/r.git/\nhint: retry later\nfatal: unable to access 'https://example.invalid/r.git/': Could not resolve host: example.invalid\n"
      )
    ).toBe(
      "fatal: unable to access 'https://example.invalid/r.git/': Could not resolve host: example.invalid"
    )
    expect(
      gitErrorReason(
        "git: warning: confstr() failed with code 5: couldn't get path of DARWIN_USER_TEMP_DIR; using /tmp instead\nfatal: '/missing/origin.git' does not appear to be a git repository\n"
      )
    ).toBe("fatal: '/missing/origin.git' does not appear to be a git repository")
    expect(gitErrorReason('warning: x\n  continuation\nerror: connection refused\n')).toBe(
      'error: connection refused'
    )
    expect(gitErrorReason('')).toBe(t('errors.gitFailed'))
  })

  it('names the files git refuses to overwrite: the first 10 and how many more', () => {
    const paths = ['.gitignore', ...Array.from({ length: 34 }, (_, i) => `docs/page-${i}.md`)]
    const stderr = [
      'error: The following untracked working tree files would be overwritten by merge:',
      ...paths.map((path) => `\t${path}`),
      'Please move or remove them before you merge.',
      'Aborting',
      ''
    ].join('\n')
    expect(gitErrorReason(stderr)).toBe(
      `error: The following untracked working tree files would be overwritten by merge: ${t(
        'errors.morePaths',
        { named: paths.slice(0, 10).join(', '), count: 25 }
      )}`
    )
    expect(
      gitErrorReason(
        'error: Your local changes to the following files would be overwritten by checkout:\n\ta.ts\n\tb.ts\nPlease commit your changes or stash them before you switch branches.\nAborting\n'
      )
    ).toBe(
      'error: Your local changes to the following files would be overwritten by checkout: a.ts, b.ts'
    )
  })

  it('keeps the one cause line when no indented paths follow it', () => {
    expect(gitErrorReason('error: Die folgenden Dateien würden überschrieben:\nAbbruch\n')).toBe(
      'error: Die folgenden Dateien würden überschrieben:'
    )
  })
})

describe('slugifyBranch', () => {
  it('uses ASCII title slugs and finds the first available duplicate suffix', () => {
    expect(slugifyBranch('Fix login bug', [])).toBe('moly/fix-login-bug')
    expect(slugifyBranch('Fix login bug', ['moly/fix-login-bug'])).toBe('moly/fix-login-bug-2')
    expect(slugifyBranch('Fix login bug', ['moly/fix-login-bug', 'moly/fix-login-bug-2'])).toBe(
      'moly/fix-login-bug-3'
    )
    expect(slugifyBranch('  Fix... LOGIN / bug?! ', [])).toBe('moly/fix-login-bug')
  })

  it('falls back to six hex characters for titles without ASCII letters or digits', () => {
    expect(slugifyBranch('Починить логин!', [])).toMatch(/^moly\/task-[0-9a-f]{6}$/)
    expect(slugifyBranch('?!', [])).toMatch(/^moly\/task-[0-9a-f]{6}$/)
    expect(slugifyBranch('', [])).toBe('moly/new-task')
    expect(slugifyBranch('  ', ['moly/new-task'])).toBe('moly/new-task-2')
    expect(slugifyBranch('', ['moly/new-task', 'moly/new-task-2'])).toBe('moly/new-task-3')
  })

  it('cuts the slug to 40 characters without a trailing dash', () => {
    expect(slugifyBranch(`${'a'.repeat(39)} next`, [])).toBe(`moly/${'a'.repeat(39)}`)
    const branch = slugifyBranch('a'.repeat(60), [])
    expect(branch).toBe(`moly/${'a'.repeat(40)}`)
  })
})

describe('projectSlug', () => {
  it('slugs the folder name, falls back to "project" and skips slugs already taken', () => {
    expect(projectSlug('My App', [])).toBe('my-app')
    expect(projectSlug('My App', ['my-app', 'my-app-2'])).toBe('my-app-3')
    expect(projectSlug('Проект', [])).toBe('project')
  })
})

// The cases with a fake git on PATH are macOS-only: Windows starts git as git.exe, which a fake
// launcher is not.
describe('findRepoRoot', () => {
  it('keeps trailing spaces in the repository path', async () => {
    const repo = join(root, 'ending space ')
    await git(root, 'init', '-b', 'main', repo)
    expect(await findRepoRoot(repo, env)).toBe(await realpath(repo))
  })

  it.runIf(onMac)('preserves git failures other than a missing repository', async () => {
    const bin = join(root, 'bin')
    await mkdir(bin)
    await writeFile(
      join(bin, 'git'),
      '#!/bin/sh\necho "fatal: detected dubious ownership" >&2\nexit 128\n',
      { mode: 0o755 }
    )
    await expect(findRepoRoot(root, { ...env, PATH: bin })).rejects.toThrow(
      'detected dubious ownership'
    )
  })
  it('returns the top level of the repository a folder is in', async () => {
    const repo = await initRepo()
    await mkdir(join(repo, 'src'))
    expect(await findRepoRoot(join(repo, 'src'), env)).toBe(await realpath(repo))
  })

  it('returns null for a folder outside any repository', async () => {
    await expect(findRepoRoot(root, env)).resolves.toBeNull()
  })

  it.runIf(onMac)(
    'returns null for a missing repository when the login shell sets a translated locale',
    async () => {
      const bin = join(root, 'bin')
      await mkdir(bin)
      await writeFile(
        join(bin, 'git'),
        [
          '#!/bin/sh',
          'if [ "$LC_ALL" = C ]; then',
          '  echo "fatal: not a git repository (or any of the parent directories): .git" >&2',
          'else',
          '  echo "fatal: не найден git репозиторий" >&2',
          'fi',
          'exit 128',
          ''
        ].join('\n'),
        { mode: 0o755 }
      )
      await expect(
        findRepoRoot(root, { ...env, PATH: bin, LC_ALL: 'ru_RU.UTF-8' })
      ).resolves.toBeNull()
    }
  )
})

describe('detectBaseRef', () => {
  it.runIf(onMac)(
    'disables terminal credential prompts even when the caller enables them',
    async () => {
      const { clone } = await cloneRepo()
      const bin = join(root, 'bin')
      const observed = join(root, 'prompt-env')
      await mkdir(bin)
      await writeFile(
        join(bin, 'git'),
        '#!/bin/sh\nif [ "$1" = fetch ]; then printf "%s" "$GIT_TERMINAL_PROMPT" > "$PROMPT_ENV_FILE"; fi\nexec /usr/bin/git "$@"\n',
        { mode: 0o755 }
      )
      const fetchEnv = {
        ...env,
        PATH: `${bin}:${env.PATH}`,
        GIT_TERMINAL_PROMPT: '1',
        PROMPT_ENV_FILE: observed
      }
      expect(await detectBaseRef(clone, fetchEnv)).toMatchObject({ fetched: true })
      expect(await readFile(observed, 'utf8')).toBe('0')
      expect(fetchEnv.GIT_TERMINAL_PROMPT).toBe('1')
    }
  )

  it('uses the checked-out remote branch when the local default was never pushed', async () => {
    const repo = await initRepo('main')
    await git(repo, 'checkout', '-b', 'feature')
    const remote = join(root, 'remote.git')
    await git(root, 'init', '--bare', remote)
    await git(repo, 'remote', 'add', 'origin', remote)
    await git(repo, 'push', 'origin', 'feature')
    expect(await detectBaseRef(repo, env)).toEqual({
      baseRef: 'refs/remotes/origin/feature',
      fetched: true
    })
  })

  it('uses the local default branch without an origin when on a feature branch', async () => {
    const repo = await initRepo('main')
    await git(repo, 'checkout', '-b', 'feature')
    expect(await detectBaseRef(repo, env)).toEqual({ baseRef: 'refs/heads/main', fetched: false })
  })

  it('uses the current branch without an origin or a conventional local branch', async () => {
    const repo = await initRepo('work')
    expect(await detectBaseRef(repo, env)).toEqual({ baseRef: 'refs/heads/work', fetched: false })
  })

  it('names the current branch plainly when a tag shares its name', async () => {
    const repo = await initRepo('work')
    await git(repo, 'tag', 'work')
    expect(await detectBaseRef(repo, env)).toEqual({ baseRef: 'refs/heads/work', fetched: false })
  })

  it('previews a detached task base without fetching remote changes', async () => {
    const { repo, remote, clone } = await cloneRepo()
    await git(clone, 'checkout', '--detach')
    const before = await git(clone, 'rev-parse', 'refs/remotes/origin/main')
    await writeFile(join(repo, 'fresh.txt'), 'fresh\n')
    await git(repo, 'add', '.')
    await git(repo, 'commit', '-m', 'Fresh fixture')
    await git(repo, 'push', remote, 'main')
    expect(await previewTaskBaseRef(clone, env)).toBe('refs/remotes/origin/main')
    expect(await git(clone, 'rev-parse', 'refs/remotes/origin/main')).toBe(before)
  })

  it('fetches commits made after cloning and uses origin/HEAD', async () => {
    const { repo, remote, clone } = await cloneRepo()
    await writeFile(join(repo, 'fresh.txt'), 'fresh\n')
    await git(repo, 'add', '.')
    await git(repo, 'commit', '-m', 'Fresh fixture')
    await git(repo, 'push', remote, 'main')
    expect(await detectBaseRef(clone, env)).toEqual({
      baseRef: 'refs/remotes/origin/main',
      fetched: true
    })
    expect(await git(clone, 'rev-parse', 'origin/main')).toBe(await git(repo, 'rev-parse', 'HEAD'))
  })

  it('honors a nonstandard origin default ahead of the conventional branch names', async () => {
    const { repo, remote, clone } = await cloneRepo('release')
    await git(repo, 'push', remote, 'release:main')
    expect(await detectBaseRef(clone, env)).toEqual({
      baseRef: 'refs/remotes/origin/release',
      fetched: true
    })
  })

  it('falls back to conventional remote branches when origin/HEAD is absent', async () => {
    const { clone } = await cloneRepo('trunk')
    await git(clone, 'symbolic-ref', '--delete', 'refs/remotes/origin/HEAD')
    expect(await detectBaseRef(clone, env)).toEqual({
      baseRef: 'refs/remotes/origin/trunk',
      fetched: true
    })
  })

  it('asks the remote for its default when no conventional branch exists', async () => {
    const { clone } = await cloneRepo('release')
    await git(clone, 'symbolic-ref', '--delete', 'refs/remotes/origin/HEAD')
    expect(await detectBaseRef(clone, env)).toEqual({
      baseRef: 'refs/remotes/origin/release',
      fetched: true
    })
  })

  it('rejects when origin is an empty bare repository', async () => {
    const repo = await initRepo()
    const remote = join(root, 'remote.git')
    await git(root, 'init', '--bare', remote)
    await git(repo, 'remote', 'add', 'origin', remote)
    await expect(detectBaseRef(repo, env)).rejects.toThrow(t('errors.gitNoBaseRef'))
  })

  it('passes the given env to fetch instead of inheriting the process env', async () => {
    const { remote, clone } = await cloneRepo()
    await git(clone, 'remote', 'set-url', 'origin', 'https://git.invalid/r.git')
    const configuredEnv = {
      ...env,
      GIT_CONFIG_COUNT: '1',
      GIT_CONFIG_KEY_0: `url.${remote}.insteadOf`,
      GIT_CONFIG_VALUE_0: 'https://git.invalid/r.git'
    }
    expect(await detectBaseRef(clone, configuredEnv)).toEqual({
      baseRef: 'refs/remotes/origin/main',
      fetched: true
    })
    await expect(
      detectBaseRef(clone, {
        ...process.env,
        ...env,
        GIT_CONFIG_COUNT: '1',
        GIT_CONFIG_KEY_0: 'protocol.https.allow',
        GIT_CONFIG_VALUE_0: 'never'
      })
    ).resolves.toMatchObject({
      baseRef: 'refs/remotes/origin/main',
      fetched: false,
      notice: expect.stringContaining("transport 'https' not allowed")
    })
  })
})

describe('createTaskWorktree', () => {
  it('falls back to the folder branch when fetching fails and keeps include notices', async () => {
    const { remote, clone } = await cloneRepo()
    await git(clone, 'symbolic-ref', '--delete', 'refs/remotes/origin/HEAD')
    await git(clone, 'update-ref', '-d', 'refs/remotes/origin/main')
    const expectedHead = await git(clone, 'rev-parse', 'refs/heads/main')
    await rm(remote, { recursive: true })
    await writeFile(join(clone, '.git/info/exclude'), '*.env\n')
    await writeFile(join(clone, '.worktreeinclude'), '*.env\n')
    await writeFile(join(clone, 'local.env'), 'fixture')
    vi.mocked(copyFile).mockRejectedValueOnce(new Error('denied'))
    const result = await createTaskWorktree({
      repoPath: clone,
      root: join(root, 'trees'),
      spaceSlug: 'default',
      projectSlug: 'repo',
      title: 'Offline task',
      env
    })
    expect(result.baseRef).toBe('refs/heads/main')
    expect(result.baseCommit).toBe(expectedHead)
    expect(await git(result.worktreePath, 'rev-parse', 'HEAD')).toBe(expectedHead)
    expect(result.notice).toBe(
      [
        t('errors.gitFetchFailed', {
          remote: 'origin',
          reason: `fatal: '${remote}' does not appear to be a git repository`
        }),
        t('errors.worktreeIncludeFailed', { path: join(clone, 'local.env') })
      ].join(' ')
    )
  })

  it("presets a new task branch's upstream on origin, so a plain push has no config to write", async () => {
    const { clone } = await cloneRepo()
    const task = await createTaskWorktree({
      repoPath: clone,
      env,
      root: join(root, 'trees'),
      spaceSlug: 'default',
      projectSlug: 'repo',
      title: 'Upstream preset'
    })
    expect(await git(clone, 'config', `branch.${task.branch}.remote`)).toBe('origin')
    expect(await git(clone, 'config', `branch.${task.branch}.merge`)).toBe(
      `refs/heads/${task.branch}`
    )
  })

  it('leaves a task branch without upstream settings when the repository has no origin', async () => {
    const repo = await initRepo()
    const task = await createTaskWorktree({
      repoPath: repo,
      env,
      root: join(root, 'trees'),
      spaceSlug: 'default',
      projectSlug: 'repo',
      title: 'No remote'
    })
    await expect(git(repo, 'config', `branch.${task.branch}.remote`)).rejects.toThrow()
  })

  it('on windows caps the worktree folder and checks out the full branch in it', async () => {
    const repo = await initRepo()
    const branch = `moly/${'deep-worktree-paths-hold-on-windows-'.repeat(2).slice(0, 60)}`
    const task = await createTaskWorktree({
      repoPath: repo,
      root: join(root, 'trees'),
      spaceSlug: 'default',
      projectSlug: 'repo',
      title: 'Deep worktree',
      branch,
      env,
      on: 'windows'
    })
    expect(task.worktreePath).toBe(
      join(root, 'trees', 'default', 'repo', 'deep-worktree-paths-hold-on-windows-deep')
    )
    expect(await git(task.worktreePath, 'branch', '--show-current')).toBe(branch)
  })

  it('uses the default branch when a tag has the same name', async () => {
    const repo = await initRepo()
    await git(repo, 'tag', 'main')
    await writeFile(join(repo, 'README.md'), 'new base\n')
    await git(repo, 'commit', '-am', 'Advance base')
    const task = await createTaskWorktree({
      repoPath: repo,
      root: join(root, 'worktrees'),
      spaceSlug: 'default',
      projectSlug: 'repo',
      title: 'Tagged base',
      env
    })
    expect(await readFile(join(task.worktreePath, 'README.md'), 'utf8')).toBe('new base\n')
  })
  it('creates the slug path on a new branch from the folder base, without tracking the base', async () => {
    const { clone } = await cloneRepo()
    await git(clone, 'branch', 'moly/fix-login-bug')
    const result = await createTaskWorktree({
      repoPath: clone,
      root: join(root, 'worktrees'),
      spaceSlug: 'default',
      projectSlug: 'project',
      title: 'Fix login bug',
      env
    })
    expect(result).toEqual({
      branch: 'moly/fix-login-bug-2',
      worktreePath: join(root, 'worktrees/default/project/fix-login-bug-2'),
      baseRef: 'refs/heads/main',
      baseCommit: await git(clone, 'rev-parse', 'HEAD')
    })
    expect(await readFile(join(result.worktreePath, 'README.md'), 'utf8')).toBe('original\n')
    expect(await git(result.worktreePath, 'branch', '--show-current')).toBe(result.branch)
    expect(await git(result.worktreePath, 'rev-parse', 'HEAD')).toBe(
      await git(clone, 'rev-parse', 'origin/main')
    )
    expect(
      await git(clone, 'for-each-ref', '--format=%(upstream)', `refs/heads/${result.branch}`)
    ).not.toBe('refs/remotes/origin/main')
    expect(await listBranches(clone, env)).toEqual([
      'main',
      'moly/fix-login-bug',
      'moly/fix-login-bug-2'
    ])
  })

  it('reports a held index lock with the busy message', async () => {
    const repo = await initRepo()
    await writeFile(join(repo, '.git/index.lock'), '')
    await expect(
      createTaskWorktree({
        repoPath: repo,
        root: join(root, 'worktrees'),
        spaceSlug: 'default',
        projectSlug: 'project',
        title: 'Fix login bug',
        env
      })
    ).rejects.toThrow(t('errors.gitBusy'))
  })
})

describe('worktree includes', () => {
  function create(repoPath: string): ReturnType<typeof createTaskWorktree> {
    return createTaskWorktree({
      repoPath,
      root: join(root, 'worktrees'),
      spaceSlug: 'default',
      projectSlug: 'project',
      title: 'Include files',
      env
    })
  }

  async function include(repo: string, patterns = '*'): Promise<void> {
    await writeFile(join(repo, '.git/info/exclude'), '*\n')
    await writeFile(join(repo, '.worktreeinclude'), patterns)
  }

  it('copies only listed ignored files, with patterns, negation, NUL names and modes', async () => {
    const repo = await initRepo()
    await include(repo, '# Local files\n.env\nlocal/**\n!local/skip\nREADME.md\nvisible\n')
    await writeFile(join(repo, '.git/info/exclude'), '.env\nlocal/\nunlisted\n')
    await mkdir(join(repo, 'local'))
    await writeFile(join(repo, '.env'), 'local secret')
    await chmod(join(repo, '.env'), 0o640)
    await writeFile(join(repo, 'local', 'odd\n\tfile'), 'odd name')
    await writeFile(join(repo, 'local', 'skip'), 'excluded')
    await writeFile(join(repo, 'unlisted'), 'unlisted')
    await writeFile(join(repo, 'visible'), 'not ignored')
    await writeFile(join(repo, 'README.md'), 'local tracked changes')
    const result = await create(repo)
    expect(await readFile(join(result.worktreePath, '.env'), 'utf8')).toBe('local secret')
    expect((await lstat(join(result.worktreePath, '.env'))).mode & 0o777).toBe(0o640)
    expect(await readFile(join(result.worktreePath, 'local', 'odd\n\tfile'), 'utf8')).toBe(
      'odd name'
    )
    expect(await readdir(result.worktreePath)).toEqual(['.env', '.git', 'README.md', 'local'])
    expect(await readFile(join(result.worktreePath, 'README.md'), 'utf8')).toBe('original\n')
  })

  it('copies nothing without an include file', async () => {
    const repo = await initRepo()
    await writeFile(join(repo, '.git/info/exclude'), '.env\n')
    await writeFile(join(repo, '.env'), 'local')
    const result = await create(repo)
    expect(await readdir(result.worktreePath)).toEqual(['.git', 'README.md'])
  })

  it('skips symlinks pointing inside and outside, symlink directories and nested repos', async () => {
    const repo = await initRepo()
    await include(repo)
    await writeFile(join(repo, 'regular'), 'local')
    await writeFile(join(root, 'outside'), 'outside')
    await symlink('regular', join(repo, 'inside-link'))
    await symlink(join(root, 'outside'), join(repo, 'outside-link'))
    await symlink(root, join(repo, 'linked-directory'))
    execFileSync('mkfifo', [join(repo, 'pipe')])
    await git(repo, 'init', join(repo, 'nested'))
    await writeFile(join(repo, 'nested', 'local'), 'nested')
    const result = await create(repo)
    expect(await readdir(result.worktreePath)).toEqual([
      '.git',
      '.worktreeinclude',
      'README.md',
      'regular'
    ])
  })

  it('never overwrites a file that exists when the exclusive copy runs', async () => {
    const repo = await initRepo()
    await include(repo, '.env')
    await writeFile(join(repo, '.env'), 'source')
    vi.mocked(copyFile).mockImplementation(async (source, destination, mode) => {
      await writeFile(destination, 'existing')
      return actual.copyFile(source, destination, mode)
    })
    const result = await create(repo)
    expect(await readFile(join(result.worktreePath, '.env'), 'utf8')).toBe('existing')
  })

  it('skips a destination directory symlink checked out from the base branch', async () => {
    const repo = await initRepo()
    const outside = join(root, 'outside')
    await mkdir(outside)
    await symlink(outside, join(repo, 'local'))
    await git(repo, 'add', 'local')
    await git(repo, 'commit', '-m', 'Directory link fixture')
    await git(repo, 'checkout', '-b', 'feature')
    await git(repo, 'rm', 'local')
    await mkdir(join(repo, 'local'))
    await include(repo, 'local/**')
    await writeFile(join(repo, 'local', '.env'), 'source')
    await create(repo)
    expect(await readdir(outside)).toEqual([])
  })

  it('stops before an oversized file and does not proceed to smaller files', async () => {
    const repo = await initRepo()
    await include(repo, '*.bin')
    const file = await open(join(repo, 'a.bin'), 'w')
    await file.truncate(50 * 1024 * 1024 + 1)
    await file.close()
    await writeFile(join(repo, 'b.bin'), 'small')
    const result = await create(repo)
    expect(await readdir(result.worktreePath)).toEqual(['.git', 'README.md'])
    expect(result.notice).toBe(t('errors.worktreeIncludeLimit'))
  })

  it('stops after 1,000 files with a notice', async () => {
    const repo = await initRepo()
    await include(repo, 'local/**')
    await mkdir(join(repo, 'local'))
    await Promise.all(
      Array.from({ length: 1001 }, (_, i) =>
        writeFile(join(repo, 'local', String(i).padStart(4, '0')), '')
      )
    )
    const result = await create(repo)
    expect(await readdir(join(result.worktreePath, 'local'))).toHaveLength(1000)
    expect(result.notice).toBe(t('errors.worktreeIncludeLimit'))
  })

  it('reports a copy failure without failing the task or removing previous files', async () => {
    const repo = await initRepo()
    await include(repo, '*.env')
    await writeFile(join(repo, 'a.env'), 'first')
    await writeFile(join(repo, 'b.env'), 'second')
    vi.mocked(copyFile).mockImplementation(async (source, destination, mode) => {
      if (String(source).endsWith('/b.env')) throw new Error('denied')
      return actual.copyFile(source, destination, mode)
    })
    const result = await create(repo)
    expect(await readFile(join(result.worktreePath, 'a.env'), 'utf8')).toBe('first')
    expect(await git(result.worktreePath, 'branch', '--show-current')).toBe(result.branch)
    expect(result.notice).toBe(t('errors.worktreeIncludeFailed', { path: join(repo, 'b.env') }))
  })
})

describe('listBranches', () => {
  it('keeps branch names unambiguous when tags share their names', async () => {
    const repo = await initRepo()
    await git(repo, 'branch', 'moly/fix')
    await git(repo, 'tag', 'main')
    await git(repo, 'tag', 'moly/fix')
    await git(repo, 'checkout', '-b', 'feature')
    const branches = await listBranches(repo, env)
    expect(branches).toEqual(['feature', 'main', 'moly/fix'])
    expect(slugifyBranch('fix', branches)).toBe('moly/fix-2')
    expect(await detectBaseRef(repo, env)).toEqual({ baseRef: 'refs/heads/main', fetched: false })
  })

  it('reports a missing git working folder before looking for git', async () => {
    const path = join(root, 'missing')
    await expect(listBranches(path, { PATH: '/missing' })).rejects.toThrow(
      t('errors.taskFolderMissing', { path })
    )
  })
})

describe('with git that answers in CRLF', () => {
  it('reads paths and branch names without a trailing \\r', async () => {
    const { repo, clone } = await cloneRepo()
    await git(repo, 'branch', 'moly/fix')
    const crlf = await crlfGitEnv(env, root)
    expect(await findRepoRoot(repo, crlf)).toBe(await realpath(repo))
    expect(await canonicalRepo(repo, crlf)).toBe(await realpath(join(repo, '.git')))
    expect(await listBranches(repo, crlf)).toEqual(['main', 'moly/fix'])
    expect(await detectBaseRef(clone, crlf)).toEqual({
      baseRef: 'refs/remotes/origin/main',
      fetched: true
    })
  })
})

describe('existing worktrees', () => {
  it('reads NUL-delimited paths, branches and prunable entries', async () => {
    const repo = await initRepo()
    const path = join(root, 'odd\n\tworktree')
    await git(repo, 'worktree', 'add', '-b', 'topic', path)
    await git(repo, 'worktree', 'add', '--detach', join(root, 'detached'))
    await git(repo, 'worktree', 'add', '-b', 'gone', join(root, 'gone'))
    await rm(join(root, 'gone'), { recursive: true })
    const head = (await runGit(env, repo, 'rev-parse', 'HEAD')).trim()
    const trees = await listWorktrees(repo, env)
    expect(trees).toContainEqual({
      worktreePath: await realpath(repo),
      branch: 'main',
      head,
      prunable: false
    })
    expect(trees).toContainEqual({
      worktreePath: await realpath(path),
      branch: 'topic',
      head,
      prunable: false
    })
    const detachedPath = await realpath(join(root, 'detached'))
    expect(trees.find((tree) => tree.worktreePath === detachedPath)?.branch).toBeNull()
    expect(trees.find((tree) => tree.branch === 'gone')?.prunable).toBe(true)
  })

  it('creates one worktree on the existing branch and copies includes without fetching', async () => {
    const repo = await initRepo()
    const baseRef = await git(repo, 'rev-parse', 'HEAD')
    await git(repo, 'checkout', '-b', 'feature/topic')
    await writeFile(join(repo, 'feature.txt'), 'feature')
    await git(repo, 'add', '.')
    await git(repo, 'commit', '-m', 'Feature fixture')
    await git(repo, 'checkout', 'main')
    await git(repo, 'tag', 'feature/topic')
    await git(repo, 'remote', 'add', 'origin', '/unreachable')
    await writeFile(join(repo, '.git/info/exclude'), '.env\n')
    await writeFile(join(repo, '.worktreeinclude'), '.env\n')
    await writeFile(join(repo, '.env'), 'local')
    const result = await createTaskWorktree({
      repoPath: repo,
      root: join(root, 'trees'),
      spaceSlug: 'default',
      projectSlug: 'repo',
      title: 'Topic',
      existingBranch: 'feature/topic',
      env
    })
    expect(result.branch).toBe('feature/topic')
    expect(result.baseRef).toBe(baseRef)
    expect(await git(result.worktreePath, 'symbolic-ref', 'HEAD')).toBe('refs/heads/feature/topic')
    expect(await readFile(join(result.worktreePath, 'feature.txt'), 'utf8')).toBe('feature')
    expect(await readFile(join(result.worktreePath, '.env'), 'utf8')).toBe('local')
    expect(await listWorktrees(repo, env)).toHaveLength(2)
    expect(await adoptionBaseRef(repo, 'feature/topic', env)).toBe(baseRef)
  })

  it('gives existing branches with the same basename separate worktree paths', async () => {
    const repo = await initRepo()
    await git(repo, 'branch', 'one/topic')
    await git(repo, 'branch', 'two/topic')
    const input = {
      repoPath: repo,
      root: join(root, 'trees'),
      spaceSlug: 'default',
      projectSlug: 'repo',
      title: 'Topic',
      env
    }
    const first = await createTaskWorktree({ ...input, existingBranch: 'one/topic' })
    const second = await createTaskWorktree({ ...input, existingBranch: 'two/topic' })
    expect(second.worktreePath).not.toBe(first.worktreePath)
    expect(await git(second.worktreePath, 'symbolic-ref', 'HEAD')).toBe('refs/heads/two/topic')
    expect(await listWorktrees(repo, env)).toHaveLength(3)
  })

  it('rejects an existing branch with unrelated history', async () => {
    const repo = await initRepo()
    await git(repo, 'checkout', '--orphan', 'other')
    await git(repo, 'commit', '-m', 'Unrelated fixture')
    await git(repo, 'checkout', 'main')
    await expect(adoptionBaseRef(repo, 'other', env)).rejects.toThrow(
      t('errors.gitNoMergeBase', { branch: 'other' })
    )
  })
})

it.each([false, true])('explains an unborn repository with origin=%s', async (origin) => {
  const repo = join(root, 'empty')
  await git(root, 'init', '-b', 'main', repo)
  if (origin) {
    const remote = join(root, 'empty.git')
    await git(root, 'init', '--bare', remote)
    await git(repo, 'remote', 'add', 'origin', remote)
  }
  await expect(
    createTaskWorktree({
      repoPath: repo,
      root: join(root, 'tasks'),
      spaceSlug: 'space',
      projectSlug: 'repo',
      title: 'Task',
      env
    })
  ).rejects.toThrow('Repository has no commits yet')
})

it('explains a detached HEAD without a default branch', async () => {
  const repo = await initRepo('feature')
  await git(repo, 'checkout', '--detach')
  await expect(detectBaseRef(repo, env)).rejects.toThrow('Repository has no branch to start from')
})

it('bases a new task on the branch checked out in the project folder', async () => {
  const { clone } = await cloneRepo()
  await git(clone, 'checkout', '-b', 'feature/current')
  await writeFile(join(clone, 'feature.txt'), 'already present')
  await git(clone, 'add', '.')
  await git(clone, 'commit', '-m', 'Feature fixture')
  const head = await git(clone, 'rev-parse', 'HEAD')
  const task = await createTaskWorktree({
    repoPath: clone,
    root: join(root, 'trees'),
    spaceSlug: 'default',
    projectSlug: 'repo',
    title: 'New task',
    env
  })
  expect(task.baseRef).toBe('refs/heads/feature/current')
  expect(task.baseCommit).toBe(head)
  expect(await git(task.worktreePath, 'rev-parse', 'HEAD')).toBe(head)
})

it('falls back to the detected base for a detached project folder', async () => {
  const repo = await initRepo()
  await git(repo, 'checkout', '--detach')
  const task = await createTaskWorktree({
    repoPath: repo,
    root: join(root, 'trees'),
    spaceSlug: 'default',
    projectSlug: 'repo',
    title: 'Detached task',
    env
  })
  expect(task.baseRef).toBe('refs/heads/main')
  expect(task.baseCommit).toBe(await git(repo, 'rev-parse', 'HEAD'))
})

it.each(['behind', 'ahead', 'diverged'])(
  'fetches the folder upstream on a non-origin remote when local is %s',
  async (position) => {
    const { repo, remote, clone } = await cloneRepo()
    await git(clone, 'remote', 'rename', 'origin', 'upstream')
    if (position !== 'behind') {
      await git(clone, 'commit', '--allow-empty', '-m', 'Local change')
    }
    const local = await git(clone, 'rev-parse', 'HEAD')
    if (position !== 'ahead') {
      await git(repo, 'commit', '--allow-empty', '-m', 'Remote change')
      await git(repo, 'push', remote, 'main')
    }
    const remoteHead = await git(repo, 'rev-parse', 'HEAD')
    expect(await previewTaskBaseRef(clone, env)).toBe('refs/heads/main')
    const task = await createTaskWorktree({
      repoPath: clone,
      root: join(root, 'trees'),
      spaceSlug: 'default',
      projectSlug: 'repo',
      title: 'Upstream task',
      env
    })
    expect(await git(clone, 'rev-parse', 'upstream/main')).toBe(remoteHead)
    expect(await git(task.worktreePath, 'rev-parse', 'HEAD')).toBe(
      position === 'behind' ? remoteHead : local
    )
  }
)

it("bases a local-only worktree on the folder's branch without fetching", async () => {
  const { repo, remote, clone } = await cloneRepo()
  const local = await git(clone, 'rev-parse', 'HEAD')
  await git(repo, 'commit', '--allow-empty', '-m', 'Remote change')
  await git(repo, 'push', remote, 'main')
  const task = await createTaskWorktree({
    repoPath: clone,
    root: join(root, 'trees'),
    spaceSlug: 'default',
    projectSlug: 'repo',
    title: 'Local task',
    localBase: true,
    env
  })
  expect(task.baseRef).toBe('refs/heads/main')
  expect(await git(task.worktreePath, 'rev-parse', 'HEAD')).toBe(local)
  expect(await git(clone, 'rev-parse', 'origin/main')).toBe(local)
})

it('keeps the local base when its configured upstream branch no longer exists', async () => {
  const { remote, clone } = await cloneRepo()
  const head = await git(clone, 'rev-parse', 'HEAD')
  await git(remote, 'config', 'receive.denyDeleteCurrent', 'ignore')
  await git(clone, 'push', 'origin', ':main')
  const task = await createTaskWorktree({
    repoPath: clone,
    root: join(root, 'trees'),
    spaceSlug: 'default',
    projectSlug: 'repo',
    title: 'Missing upstream',
    env
  })
  expect(task.baseRef).toBe('refs/heads/main')
  expect(task.baseCommit).toBe(head)
})

describe('prepareWorktreeGitDirs', () => {
  it("finds a worktree's admin dir from the main repository's records, not from its own .git file", async () => {
    const repo = await initRepo()
    const first = join(root, 'one', 'topic')
    const second = join(root, 'two', 'topic')
    await git(repo, 'worktree', 'add', '-b', 'moly/topic', first)
    await git(repo, 'worktree', 'add', '-b', 'other', second)
    const common = await realpath(join(repo, '.git'))
    await writeFile(join(second, '.git'), `gitdir: ${join(common, 'worktrees', 'topic')}\n`)
    expect(await prepareWorktreeGitDirs(repo, second, 'other', env)).toEqual({
      common,
      admin: join(common, 'worktrees', 'topic1')
    })
    expect(await prepareWorktreeGitDirs(repo, first, 'moly/topic', env)).toEqual({
      common,
      admin: join(common, 'worktrees', 'topic')
    })
  })

  it("creates the folders of a slashed branch's refs and logs, local and remote-tracking", async () => {
    const repo = await initRepo()
    const tree = join(root, 'tree')
    await git(repo, 'worktree', 'add', '-b', 'moly/topic', tree)
    const dirs = await prepareWorktreeGitDirs(repo, tree, 'moly/topic', env)
    if (!dirs) throw new Error('expected worktree git dirs')
    for (const folder of [
      'refs/heads/moly',
      'logs/refs/heads/moly',
      'refs/remotes/origin/moly',
      'logs/refs/remotes/origin/moly'
    ]) {
      expect((await stat(join(dirs.common, folder))).isDirectory()).toBe(true)
    }
  })

  it('is null for the main checkout and for a folder that is no worktree of the repository', async () => {
    const repo = await initRepo()
    const stray = join(root, 'stray')
    await mkdir(stray)
    expect(await prepareWorktreeGitDirs(repo, repo, 'main', env)).toBeNull()
    expect(await prepareWorktreeGitDirs(repo, stray, 'main', env)).toBeNull()
  })

  it("is null when another worktree's record also claims the worktree", async () => {
    const repo = await initRepo()
    const mine = join(root, 'mine')
    const theirs = join(root, 'theirs')
    await git(repo, 'worktree', 'add', '-b', 'mine', mine)
    await git(repo, 'worktree', 'add', '-b', 'theirs', theirs)
    const common = await realpath(join(repo, '.git'))
    await writeFile(
      join(common, 'worktrees', 'theirs', 'gitdir'),
      `${join(await realpath(mine), '.git')}\n`
    )
    expect(await prepareWorktreeGitDirs(repo, mine, 'mine', env)).toBeNull()
  })

  it('skips a stray file among the worktree records', async () => {
    const repo = await initRepo()
    const tree = join(root, 'tree')
    await git(repo, 'worktree', 'add', '-b', 'tree', tree)
    const common = await realpath(join(repo, '.git'))
    await writeFile(join(common, 'worktrees', '.DS_Store'), '')
    expect(await prepareWorktreeGitDirs(repo, tree, 'tree', env)).toEqual({
      common,
      admin: join(common, 'worktrees', 'tree')
    })
  })

  it("recreates a slashed branch's ref and log folders that packing the refs removed", async () => {
    const repo = await initRepo()
    const tree = join(root, 'tree')
    await git(repo, 'worktree', 'add', '-b', 'moly/deep/topic', tree)
    await git(repo, 'pack-refs', '--all')
    await rm(join(repo, '.git', 'logs', 'refs', 'heads', 'moly'), { recursive: true })
    const common = await realpath(join(repo, '.git'))
    await prepareWorktreeGitDirs(repo, tree, 'moly/deep/topic', env)
    expect(await readdir(join(common, 'refs', 'heads', 'moly', 'deep'))).toEqual([])
    expect(await readdir(join(common, 'logs', 'refs', 'heads', 'moly', 'deep'))).toEqual([])
  })
})

describe('validateTaskWorktree', () => {
  it('accepts a valid linked worktree at its realpath', async () => {
    const repo = await initRepo()
    const tree = join(root, 'tree')
    await git(repo, 'worktree', 'add', '-b', 'moly/topic', tree)
    const treePath = await realpath(tree)
    await expect(validateTaskWorktree(repo, treePath, 'moly/topic', env)).resolves.toBeUndefined()
  })

  it('rejects a mismatched branch', async () => {
    const repo = await initRepo()
    const tree = join(root, 'tree')
    await git(repo, 'worktree', 'add', '-b', 'moly/topic', tree)
    const treePath = await realpath(tree)
    await expect(validateTaskWorktree(repo, treePath, 'other', env)).rejects.toThrow(
      t('errors.taskSourceUnavailable')
    )
  })

  it('rejects a subdirectory path instead of the worktree root', async () => {
    const repo = await initRepo()
    const tree = join(root, 'tree')
    await git(repo, 'worktree', 'add', '-b', 'moly/topic', tree)
    const subdir = join(tree, 'sub')
    await mkdir(subdir)
    const subdirPath = await realpath(subdir)
    await expect(validateTaskWorktree(repo, subdirPath, 'moly/topic', env)).rejects.toThrow(
      t('errors.taskSourceUnavailable')
    )
  })

  it('rejects a worktree belonging to a different repository', async () => {
    const repo = await initRepo()
    const other = join(root, 'other')
    await git(root, 'init', '-b', 'main', other)
    await writeFile(join(other, 'README.md'), 'other\n')
    await git(other, 'add', '.')
    await git(other, 'commit', '-m', 'Other fixture')
    const tree = join(root, 'other-tree')
    await git(other, 'worktree', 'add', '-b', 'moly/topic', tree)
    const treePath = await realpath(tree)
    await expect(validateTaskWorktree(repo, treePath, 'moly/topic', env)).rejects.toThrow(
      t('errors.taskSourceUnavailable')
    )
  })
})
