import { existsSync } from 'node:fs'
import { mkdir, mkdtemp, readFile, realpath, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { t } from '../../src/renderer/src/strings/t'
import * as gitModule from '../../src/main/git'
import { cleanupTask, dropBranchConfig } from '../../src/main/finish/cleanup'
import { SessionManager } from '../../src/main/agents/session-manager'
import { PromptImageStash } from '../../src/main/agents/prompt-images'
import { StateStore } from '../../src/main/store'
import { projectGitEnv } from '../../src/main/git-env'
import { ControlledAgent } from '../fixtures/controlled-agent'
import { crlfGitEnv, fixtureGitEnv, runGit } from '../fixtures/git'
import { comparisonFor, memberFor } from '../fixtures/comparison'
import { sessionOf, taskOf } from '../fixtures/session'
import { fakeCommand, STUB_BIN } from '../fixtures/fake-cli'
import { pathOf } from '../fixtures/platform'

vi.mock('../../src/main/agents/acp-session', async () => ({
  AcpSession: (await import('../fixtures/controlled-agent')).ControlledAgent
}))

let root: string
let repo: string
let worktree: string
let head: string
let env: NodeJS.ProcessEnv
let store: StateStore
let sessions: SessionManager
const clean = (): Promise<{ removed: boolean; reason?: string }> =>
  cleanupTask({ store, sessions, gitEnv: async () => env }, 'task')
const ref = (): Promise<string> => runGit(env, repo, 'rev-parse', 'refs/heads/topic')
async function intact(): Promise<void> {
  expect(existsSync(worktree)).toBe(true)
  expect(await ref()).toBeTruthy()
  expect(store.get().tasks).toHaveLength(1)
  expect(store.get().sessions).toHaveLength(1)
}
beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'moly-cleanup-'))
  repo = join(root, 'repo')
  worktree = join(root, 'worktree')
  await mkdir(repo)
  env = fixtureGitEnv(root)
  await runGit(env, repo, 'init', '-b', 'main')
  await runGit(env, repo, 'commit', '--allow-empty', '-m', 'initial')
  await runGit(env, repo, 'worktree', 'add', '-b', 'topic', worktree)
  head = await ref()
  store = new StateStore(join(root, 'state.json'))
  store.update((s) => {
    s.projects.push({
      id: 'project',
      spaceId: s.spaces[0].id,
      name: 'Repo',
      slug: 'repo',
      repoPath: repo,
      secrets: [],
      overrides: {}
    })
    s.githubAccounts.push({
      id: 'gh',
      login: 'fixture',
      ghConfigDir: join(root, 'space-gh'),
      createdAt: ''
    })
    s.spaces[0].identity.githubAccountId = 'gh'
    s.spaces[0].identity.commitName = 'Fixture'
    s.spaces[0].identity.commitEmail = 'fixture@users.noreply.github.com'
    s.tasks.push(taskOf('task', { branch: 'topic', worktreePath: worktree }))
    s.sessions.push(sessionOf('s', { taskId: 'task' }))
  })
  env = await projectGitEnv(store.get(), 'project', {
    baseEnv: {
      ...env,
      PATH: pathOf(STUB_BIN, env.PATH ?? ''),
      FAKE_GH_LOG: join(root, 'gh.log'),
      FAKE_GH_JSON: JSON.stringify({
        state: 'MERGED',
        headRefOid: head,
        url: 'https://github.com/test/repo/pull/1'
      })
    },
    gh: async () => fakeCommand(STUB_BIN, 'gh'),
    ghToken: async () => 'fixture'
  })
  ControlledAgent.reset()
  vi.stubEnv('MOLY_CLAUDE_BASE', join(root, 'claude'))
  sessions = new SessionManager({
    nodeRunner: process.execPath,
    agentLogs: { target: async () => null, remove: async () => {} },
    store,
    images: new PromptImageStash(join(root, 'images')),
    worktreeRoot: root,
    handoffsDir: join(root, 'handoffs'),
    pathValue: async () => '',
    notifier: { notify: () => {} },
    emit: () => {},
    gitEnv: async () => env,
    isOnline: () => true,
    memoryUsedPct: async () => 0,
    launchDeps: {
      baseEnv: env,
      provision: async () => {},
      gh: async () => fakeCommand(STUB_BIN, 'gh'),
      ghToken: async () => 'fixture'
    }
  })
})
afterEach(async () => {
  await sessions?.shutdown()
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
  await rm(root, { recursive: true, force: true })
})
it('removes a merged clean worktree, matching ref and task with the space GitHub identity', async () => {
  await sessions.enqueue('s', { origin: 'message', text: 'note', startsTurn: false })
  expect(store.get().pendingPrompts).toHaveLength(1)
  expect(await clean()).toEqual({ removed: true })
  expect(existsSync(worktree)).toBe(false)
  await expect(ref()).rejects.toThrow()
  expect(store.get().tasks).toEqual([])
  expect(store.get().sessions).toEqual([])
  expect(store.get().pendingPrompts).toEqual([])
  expect(await readFile(join(root, 'gh.log'), 'utf8')).toContain(
    `${worktree}\t${join(root, 'space-gh')}\tpr view topic --json state,headRefOid,url`
  )
})
it('keeps a merged worktree whose work is still being compared', async () => {
  store.update((state) => {
    state.comparisons = [
      comparisonFor([memberFor('claude', { taskId: 'task' }), memberFor('codex', { taskId: null })])
    ]
  })
  expect(await clean()).toEqual({ removed: false, reason: t('compare.held') })
  await intact()
})
it("removes the branch's upstream settings along with the branch", async () => {
  await runGit(env, repo, 'config', 'branch.topic.remote', 'origin')
  await runGit(env, repo, 'config', 'branch.topic.merge', 'refs/heads/topic')
  expect(await clean()).toEqual({ removed: true })
  await expect(runGit(env, repo, 'config', '--get-regexp', '^branch\\.topic\\.')).rejects.toThrow()
})
it('refuses an extra local commit without removing anything', async () => {
  await runGit(env, worktree, 'commit', '--allow-empty', '-m', 'extra')
  expect(await clean()).toEqual({
    removed: false,
    reason: 'Branch topic has commits that are not in the merged PR'
  })
  await intact()
})
it('refuses untracked files without removing anything', async () => {
  await writeFile(join(worktree, 'untracked'), 'keep')
  expect(await clean()).toEqual({ removed: false, reason: 'Worktree has uncommitted changes' })
  await intact()
})
it('refuses a running turn and lets it complete', async () => {
  await sessions.sendPrompt('s', 'HOLD')
  const agent = ControlledAgent.instances[0]
  const dispose = vi.spyOn(agent, 'dispose')
  expect(await clean()).toEqual({
    removed: false,
    reason: 'An agent is working in this worktree. Stop it first.'
  })
  await intact()
  expect(dispose).not.toHaveBeenCalled()
  const ended = new Promise<void>((resolve) => {
    const off = sessions.onTurnEnd(() => {
      off()
      resolve()
    })
  })
  agent.release()
  await ended
})
it('keeps the task and notice on ref lock failure; retry from the repo completes', async () => {
  const lock = join(repo, '.git/refs/heads/topic.lock')
  await writeFile(lock, '')
  const result = await clean()
  expect(result.removed).toBe(false)
  expect(result.reason).toMatch(/^Worktree removed; branch topic kept: /)
  expect(result.reason).toContain('cannot lock ref')
  expect(result.reason).not.toContain('Git operation failed')
  expect(result.reason).not.toContain('\n')
  expect(sessions.transcriptSnapshot('s')).toEqual(
    expect.arrayContaining([expect.objectContaining({ text: result.reason })])
  )
  expect(existsSync(worktree)).toBe(false)
  expect(await ref()).toBe(head)
  expect(store.get().tasks).toHaveLength(1)
  await rm(lock)
  expect(await clean()).toEqual({ removed: true })
  await expect(ref()).rejects.toThrow()
  expect(await readFile(join(root, 'gh.log'), 'utf8')).toContain(`${repo}\t`)
})
it('reports a missing PR and unlocks for retry', async () => {
  env.FAKE_GH_NONE = '1'
  expect(await clean()).toEqual({ removed: false, reason: 'No pull request for topic' })
  await intact()
  delete env.FAKE_GH_NONE
  expect(await clean()).toEqual({ removed: true })
})
it.each(['OPEN', 'CLOSED'])('refuses a %s PR', async (state) => {
  env.FAKE_GH_JSON = JSON.stringify({
    state,
    headRefOid: head,
    url: 'https://github.com/test/repo/pull/1'
  })
  expect(await clean()).toEqual({ removed: false, reason: `PR is ${state}, not merged` })
  await intact()
})
it('forgets an adopted task without touching its branch or worktree or querying gh', async () => {
  store.update((s) => {
    s.tasks[0].adopted = true
    s.settings.mergePolicy = 'manual'
  })
  expect(await clean()).toEqual({ removed: true })
  expect(existsSync(worktree)).toBe(true)
  expect(await ref()).toBe(head)
  expect(store.get().tasks).toEqual([])
  expect(existsSync(join(root, 'gh.log'))).toBe(false)
})
it('holds the lock while disposing idle adapters and keeps their session id on refusal', async () => {
  await sessions.openSession('s')
  const acpId = store.get().sessions[0].acpSessionId
  const gate = Promise.withResolvers<void>()
  const reached = Promise.withResolvers<void>()
  const agent = ControlledAgent.instances[0]
  const original = agent.dispose.bind(agent)
  vi.spyOn(agent, 'dispose').mockImplementation(async () => {
    reached.resolve()
    await gate.promise
    await original()
  })
  env.FAKE_GH_NONE = '1'
  const cleaning = clean()
  await reached.promise
  await expect(sessions.createSession('task', 'claude')).rejects.toThrow(
    'Worktree is being cleaned up'
  )
  await expect(sessions.sendPrompt('s', 'hello')).rejects.toThrow('Worktree is being cleaned up')
  expect(await clean()).toEqual({ removed: false, reason: 'Worktree is being cleaned up' })
  gate.resolve()
  expect((await cleaning).removed).toBe(false)
  expect(store.get().sessions[0].acpSessionId).toBe(acpId)
  await intact()
})

it('refuses a queued turn without removing anything', async () => {
  store.update((s) => {
    s.sessions[0].pausedUntil = '2099-01-01T00:00:00Z'
  })
  await sessions.enqueue('s', { origin: 'message', text: 'queued', startsTurn: true })
  expect(await clean()).toEqual({
    removed: false,
    reason: 'An agent is working in this worktree. Stop it first.'
  })
  await intact()
  expect(store.get().pendingPrompts).toHaveLength(1)
})
it('compare-and-delete keeps a moved ref; retry drops the task and keeps the moved branch', async () => {
  await runGit(env, repo, 'commit', '--allow-empty', '-m', 'later')
  const later = await runGit(env, repo, 'rev-parse', 'HEAD')
  const original = gitModule.git
  vi.spyOn(gitModule, 'git').mockImplementation(async (cwd, args, env) => {
    const result = await original(cwd, args, env)
    if (args[0] === 'worktree' && args[1] === 'remove')
      await runGit(env, repo, 'update-ref', 'refs/heads/topic', later, head)
    return result
  })
  expect(await clean()).toMatchObject({
    removed: false,
    reason: expect.stringContaining('Worktree removed; branch topic kept:')
  })
  expect(await ref()).toBe(later)
  expect(store.get().tasks).toHaveLength(1)
  expect(existsSync(worktree)).toBe(false)
  expect(await clean()).toEqual({ removed: true })
  expect(await ref()).toBe(later)
  expect(store.get().tasks).toEqual([])
})

it('refuses without the space GitHub login and never runs gh', async () => {
  delete env.GH_TOKEN
  expect(await clean()).toEqual({
    removed: false,
    reason: t('cleanup.noGithubLogin', { branch: 'topic' })
  })
  await intact()
  expect(existsSync(join(root, 'gh.log'))).toBe(false)
})

it.each(['detached', 'other branch'])('refuses a %s checkout with new work', async (checkout) => {
  await runGit(
    env,
    worktree,
    'checkout',
    ...(checkout === 'detached' ? ['--detach'] : ['-b', 'other'])
  )
  await runGit(env, worktree, 'commit', '--allow-empty', '-m', 'keep this work')
  const checkoutHead = await runGit(env, worktree, 'rev-parse', 'HEAD')
  expect(await clean()).toEqual({
    removed: false,
    reason: 'Worktree is missing or is no longer on branch topic'
  })
  await intact()
  expect(await runGit(env, worktree, 'rev-parse', 'HEAD')).toBe(checkoutHead)
})

it.each([false, true])(
  'refuses a moved worktree (replacement at old path: %s)',
  async (replacement) => {
    const moved = join(root, 'moved')
    await runGit(env, repo, 'worktree', 'move', worktree, moved)
    if (replacement) {
      await mkdir(worktree)
      await runGit(env, worktree, 'init', '-b', 'topic')
      await runGit(env, worktree, 'commit', '--allow-empty', '-m', 'unrelated')
    }
    expect(await clean()).toEqual({
      removed: false,
      reason: 'Worktree is missing or is no longer on branch topic'
    })
    expect(existsSync(moved)).toBe(true)
    expect(await ref()).toBe(head)
    expect(await runGit(env, moved, 'symbolic-ref', '-q', 'HEAD')).toBe('refs/heads/topic')
    expect(store.get().tasks).toHaveLength(1)
    expect(store.get().sessions).toHaveLength(1)
  }
)

it.each(['manual', 'direct'] as const)('refuses the %s default policy in main', async (policy) => {
  store.update((s) => {
    s.settings.mergePolicy = policy
  })
  expect(await clean()).toEqual({
    removed: false,
    reason: 'Clean up requires a pull request merge policy'
  })
  await intact()
  expect(existsSync(join(root, 'gh.log'))).toBe(false)
})

it('allows pr-auto to override a manual default policy', async () => {
  store.update((s) => {
    s.settings.mergePolicy = 'manual'
    s.projects[0].overrides.mergePolicy = 'pr-auto'
  })
  expect(await clean()).toEqual({ removed: true })
})

it.each(['not JSON', '{}'])(
  'reports an unreadable PR without parser output: %s',
  async (output) => {
    env.FAKE_GH_JSON = output
    expect(await clean()).toEqual({
      removed: false,
      reason: 'Could not clean up worktree: Could not read the pull request for topic'
    })
    await intact()
  }
)

it.each(['deleted', 'renamed'])('reports a %s task branch as missing', async (change) => {
  if (change === 'deleted') await runGit(env, repo, 'update-ref', '-d', 'refs/heads/topic')
  else await runGit(env, worktree, 'branch', '-m', 'renamed')
  expect(await clean()).toEqual({ removed: false, reason: 'Branch topic no longer exists' })
  expect(existsSync(worktree)).toBe(true)
  expect(store.get().tasks).toHaveLength(1)
  expect(store.get().sessions).toHaveLength(1)
  if (change === 'renamed')
    expect(await runGit(env, repo, 'rev-parse', 'refs/heads/renamed')).toBe(head)
})

it("drops a branch's config section when git answers in CRLF", async () => {
  await runGit(env, repo, 'config', 'branch.topic.remote', 'origin')
  await dropBranchConfig(repo, 'topic', await crlfGitEnv(env, root))
  expect(await runGit(env, repo, 'config', '--list', '--name-only')).not.toContain('branch.topic.')
})

it('matches a worktree listed with forward slashes against its realpath', async () => {
  const realWorktree = await realpath(worktree)
  vi.spyOn(gitModule, 'listWorktrees').mockResolvedValueOnce([
    { worktreePath: repo, branch: 'main', head, prunable: false },
    {
      worktreePath: `${realWorktree.replace(/\\/g, '/')}/`,
      branch: 'topic',
      head,
      prunable: false
    }
  ])
  expect(await clean()).toEqual({ removed: true })
  expect(existsSync(worktree)).toBe(false)
})
