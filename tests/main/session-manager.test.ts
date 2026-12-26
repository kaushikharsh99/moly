import { ConversationIndex } from '../../src/main/conversations/conversation-index'
import { sessionOf, taskOf } from '../fixtures/session'
import { createTaskFromTicket } from '../../src/main/tickets/tickets'
import { PROCESS_STATE_TIMEOUT_MS } from '../fixtures/timeouts.mts'
import { Transcript } from '../../src/main/agents/transcript'
import { sessionNeedsYou } from '../../src/renderer/src/board-model'
import { SavedChats } from '../../src/main/agents/saved-chats'
import { RecoveryTracker } from '../../src/main/agents/recovery'
import { RECOVERY_STABLE_MS } from '../../src/main/agents/recovery-policy'
import { MISSING_TOOL_RESULT } from '../../src/renderer/src/chat-thread'
import { RequestError } from '@agentclientprotocol/sdk'
import { PreviewTokens } from '../../src/main/preview/cdp/preview-tokens'
import { PERMISSION_POLICIES, type AnswerImages, type Ticket } from '../../src/shared/types'
import { MODE_FOR_POLICY, CLAUDE_AUTO_FALLBACK_LINE } from '../../src/main/agents/adapters'
import { taskPreamble } from '../../src/main/finish/merge-policy'
import { stubAnimationFrames, runFrame } from '../fixtures/animation-frames'
import { existsSync } from 'node:fs'
import {
  mkdir,
  mkdtemp,
  readdir,
  readFile,
  realpath,
  rm,
  symlink,
  writeFile
} from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { setTimeout as sleep } from 'node:timers/promises'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ControlledAgent, promptText } from '../fixtures/controlled-agent'
import { apply, select, useMoly } from '../../src/renderer/src/store'
import type {
  AppState,
  BackgroundItem,
  ChatItem,
  McpServerConfig,
  MolyEvent,
  PermissionRequest,
  PromptImage,
  ProviderRetry,
  Session,
  SessionIdentityView,
  SessionStatus,
  TurnEnd,
  WriteOverlap
} from '../../src/shared/types'
import { AccountService } from '../../src/main/accounts/account-service'
import { AcpSession } from '../../src/main/agents/acp-session'
import { agentLogTarget } from '../../src/main/agents/agent-log'
import { readDigest } from '../../src/main/agents/handover'
import { PromptImageStash } from '../../src/main/agents/prompt-images'
import { ProcessGroupTerminationError } from '../../src/main/agents/process-group'
import {
  CANCEL_GRACE_MS,
  TURN_GRACE_MS,
  CONTINUE_PROMPT,
  SessionManager,
  type SessionManagerDeps
} from '../../src/main/agents/session-manager'
import type { ModelRunner } from '../../src/main/agents/session-title'
import { RestartCancelled, type PrepareHooks } from '../../src/main/soft-restart'
import type { LaunchDeps } from '../../src/main/launch'
import { parseState, StateStore } from '../../src/main/store'
import { isInsideWorktree } from '../../src/main/worktree-fs'
import { setLanguage, t } from '../../src/renderer/src/strings/t'
import { agentErrorText } from '../../src/shared/localized-error'
import { fixtureGitEnv, runGit } from '../fixtures/git'
import { solidPng } from '../fixtures/png'
import { fakeMolylabMcp } from '../fixtures/molylab-mcp'
import type { AirUpdate, UpdateEnvelope } from '../../src/main/agents/air'
import type { SessionUpdate } from '@agentclientprotocol/sdk'
import { withSpaceMcpServers } from '../fixtures/mcp'
import { dayOf } from '../../src/shared/day'
import { onMac } from '../fixtures/platform'
import { linkFolder } from '../fixtures/fs'
import { guardPaths } from '../fixtures/guards'
import { restoreLaunchers } from '../../src/main/finish/git-hooks'

vi.mock('electron', () => ({ app: { getPath: () => '/app/data' } }))

vi.mock('../../src/main/agents/acp-session', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../src/main/agents/acp-session')>()),
  AcpSession: (await import('../fixtures/controlled-agent')).ControlledAgent
}))

vi.mock('../../src/main/worktree-fs', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../src/main/worktree-fs')>()
  return { ...actual, isInsideWorktree: vi.fn(actual.isInsideWorktree) }
})

// Each prepare's start and end, by session id, so tests can see whether two of them overlapped.
const { launchLog } = vi.hoisted(() => ({ launchLog: [] as string[] }))
vi.mock('../../src/main/launch', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../src/main/launch')>()
  return {
    ...actual,
    prepareSessionLaunch: async (...args: Parameters<typeof actual.prepareSessionLaunch>) => {
      launchLog.push(`enter ${args[1]}`)
      try {
        return await actual.prepareSessionLaunch(...args)
      } finally {
        launchLog.push(`exit ${args[1]}`)
      }
    }
  }
})

let root: string
let worktreeRoot: string
let images: PromptImageStash
let imagesCollected: Promise<void> = Promise.resolve()
let store: StateStore
let projectId: string
let gitEnv: NodeJS.ProcessEnv
let events: MolyEvent[]
let listeners: ((event: MolyEvent) => void)[]
const managers: SessionManager[] = []

function emit(event: MolyEvent): void {
  events.push(event)
  apply(event)
  for (const listener of [...listeners]) listener(event)
}

function waitFor<T extends MolyEvent>(match: (event: MolyEvent) => event is T): Promise<T> {
  return new Promise((resolve) => {
    const listener = (event: MolyEvent): void => {
      if (!match(event)) return
      listeners.splice(listeners.indexOf(listener), 1)
      resolve(event)
    }
    listeners.push(listener)
  })
}

type StatusEvent = Extract<MolyEvent, { type: 'session-status' }>

function status(sessionId: string, wanted: SessionStatus): Promise<StatusEvent> {
  return waitFor(
    (event): event is StatusEvent =>
      event.type === 'session-status' && event.sessionId === sessionId && event.status === wanted
  )
}

function statusesOf(sessionId: string): SessionStatus[] {
  return events.flatMap((event) =>
    event.type === 'session-status' && event.sessionId === sessionId ? [event.status] : []
  )
}

// No Keychain, no account config files and no provisioning; a test replaces what it pins.
function launchDeps(patch: Partial<LaunchDeps> = {}): Partial<LaunchDeps> {
  return {
    baseEnv: gitEnv,
    readSecret: async () => null,
    readAccountConfig: async () => ({ file: join(root, '.claude.json'), names: [] }),
    claudePrecomputeAllowed: async () => true,
    provision: async () => {},
    ...patch
  }
}

function newManager(patch: Partial<SessionManagerDeps> = {}): SessionManager {
  const manager = new SessionManager({
    nodeRunner: process.execPath,
    agentLogs: { target: async () => null, remove: async () => {} },
    store,
    images,
    pathValue: async () => process.env['PATH'] ?? '',
    worktreeRoot,
    notifier: { notify: () => {} },
    handoffsDir: join(root, 'handoffs'),
    emit,
    gitEnv: async () => gitEnv,
    launchDeps: launchDeps(),
    isOnline: () => true,
    memoryUsedPct: async () => 0,
    runTitle: () => new Promise<string>(() => {}),
    runModel: async () => '[]',
    ...patch
  })
  managers.push(manager)
  return manager
}

function accountsOf(manager: SessionManager): AccountService {
  return new AccountService({
    shellEnv: async () => ({}),
    openUrl: async () => {},
    copyText: () => {},
    store,
    emit,
    forgetLimitHistory: () => {},
    pathValue: async () => '',
    isInUse: (id) => manager.isAccountInUse(id)
  })
}

async function addClaudeAccount(id: string): Promise<string> {
  const configDir = join(root, 'accounts', 'claude', id)
  await mkdir(configDir, { recursive: true })
  store.update((draft) => {
    draft.aiAccounts.push({
      id,
      vendor: 'claude',
      label: id,
      configDir,
      email: `${id}@x.test`,
      createdAt: new Date().toISOString()
    })
  })
  return configDir
}

function httpServer(name: string, secret: boolean): McpServerConfig {
  return {
    id: name,
    name,
    transport: 'http',
    url: `https://mcp.${name}.test/mcp`,
    ...(secret && { headerSecretRef: `molylab:mcp:space:${name}` })
  }
}

type IdentityEvent = Extract<MolyEvent, { type: 'session-identity' }>

function identityEvents(sessionId: string): SessionIdentityView[] {
  return events.flatMap((event) =>
    event.type === 'session-identity' && event.sessionId === sessionId ? [event.identity] : []
  )
}

async function reply(manager: SessionManager, sessionId: string, prompt: string): Promise<string> {
  await promptUntilIdle(manager, sessionId, prompt)
  return lastAgentText(await manager.openSession(sessionId))
}

async function promptUntilIdle(
  manager: SessionManager,
  sessionId: string,
  text: string
): Promise<void> {
  const idle = status(sessionId, 'idle')
  await manager.sendPrompt(sessionId, text)
  await idle
}

function text(value: string): { content: { type: 'text'; text: string }[] } {
  return { content: [{ type: 'text', text: value }] }
}

function withRules(value: string, slug: string): string {
  return `${taskPreamble({ policy: 'pr', hasRemote: false, bringsIntoLocalFolder: true, defaultBranch: 'main', branch: `moly/${slug}` })}\n\n${value}`
}

function lastAgentText(items: ChatItem[]): string {
  const agent = items.findLast((item) => item.kind === 'agent')
  const block = agent?.kind === 'agent' ? agent.content.at(-1) : undefined
  return block?.type === 'text' ? block.text : ''
}

async function git(cwd: string, ...args: string[]): Promise<void> {
  await runGit(gitEnv, cwd, ...args)
}

function openStore(): void {
  store = new StateStore(join(root, 'state.json'))
  images.sweep(store.get(), (names) => names)
  store.onChange((state) => images.track(state))
  store.onSaved((state) => {
    imagesCollected = images.collect(state)
  })
}

async function promptImageFiles(): Promise<string[]> {
  await store.flush()
  await imagesCollected
  return readdir(join(root, 'prompt-images'))
}

// A second store over the same file may rewrite it in its own form; waiting for that write keeps
// it from landing while cleanup removes the folder.
async function savedState(): Promise<AppState> {
  const reread = new StateStore(join(root, 'state.json'))
  await reread.flush()
  return reread.get()
}

function onState(listener: (state: AppState) => void): void {
  store.onChange((state) => {
    images.track(state)
    listener(state)
  })
}

beforeEach(async () => {
  stubAnimationFrames()
  root = await mkdtemp(join(tmpdir(), 'moly-sessions-'))
  vi.stubEnv('MOLY_CLAUDE_BASE', join(root, 'shared-history'))
  worktreeRoot = join(root, 'worktrees')
  gitEnv = fixtureGitEnv(root)
  const repo = join(root, 'repo')
  await git(root, 'init', '-b', 'main', repo)
  await writeFile(join(repo, 'README.md'), 'fixture\n')
  await git(repo, 'add', '.')
  await git(repo, 'commit', '-m', 'Initial fixture')

  images = new PromptImageStash(join(root, 'prompt-images'))
  openStore()
  projectId = 'project-1'
  store.update((draft) => {
    draft.projects.push({
      id: projectId,
      spaceId: draft.spaces[0].id,
      name: 'repo',
      slug: 'repo',
      repoPath: repo,
      secrets: [],
      overrides: {}
    })
  })
  events = []
  listeners = []
  launchLog.length = 0
  ControlledAgent.reset()
  useMoly.setState(useMoly.getInitialState(), true)
})

afterEach(async () => {
  await Promise.all(managers.splice(0).map((manager) => manager.shutdown()))
  await store.flush().catch(() => undefined)
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
  await rm(root, { recursive: true, force: true })
})

it('shows an include failure as a notice in the new session without failing task creation', async () => {
  const repo = store.get().projects[0].repoPath
  await mkdir(join(repo, '.worktreeinclude'))
  const manager = newManager()
  const { task, session } = await manager.createTask({
    projectId,
    title: 'Include',
    agent: 'claude'
  })
  expect(store.get().tasks.map(({ id }) => id)).toContain(task.id)
  const notice = {
    kind: 'notice',
    text: t('errors.worktreeIncludeFailed', { path: join(repo, '.worktreeinclude') })
  }
  expect(await manager.openSession(session.id)).toEqual(
    expect.arrayContaining([expect.objectContaining(notice)])
  )
  expect(events).toContainEqual(
    expect.objectContaining({
      type: 'chat',
      sessionId: session.id,
      item: expect.objectContaining(notice)
    })
  )
})

it('createTask creates a worktree and an idle session with policy from the space', async () => {
  store.update((draft) => {
    draft.spaces[0].permissionPolicy = 'ask'
  })
  const manager = newManager()
  const { task, session } = await manager.createTask({
    projectId,
    title: 'Add notes',
    agent: 'claude'
  })

  expect(task).toMatchObject({
    projectId,
    title: 'Add notes',
    branch: 'moly/add-notes',
    worktreePath: join(worktreeRoot, 'default', 'repo', 'add-notes'),
    baseRef: 'refs/heads/main'
  })
  expect(existsSync(join(task.worktreePath, 'README.md'))).toBe(true)
  expect(session).toMatchObject({ taskId: task.id, agent: 'claude', status: 'idle', policy: 'ask' })
  expect(session.acpSessionId).toEqual(expect.any(String))
  expect(store.get().tasks).toEqual([task])
  expect(store.get().sessions).toEqual([session])
})

it('names the project folder when New task finds it vanished', async () => {
  const repo = store.get().projects[0].repoPath
  await rm(repo, { recursive: true })
  const manager = newManager()
  const missing = t('errors.projectFolderMissing', { path: repo })
  await expect(manager.createTask({ projectId, title: 'Gone', agent: 'claude' })).rejects.toThrow(
    missing
  )
  await expect(manager.listTaskSources(projectId)).rejects.toThrow(missing)
  await expect(
    manager.adoptTask({
      projectId,
      title: 'Gone',
      agent: 'claude',
      source: { kind: 'branch', branch: 'main' }
    })
  ).rejects.toThrow(missing)
  expect(store.get().tasks).toEqual([])
  expect(existsSync(worktreeRoot)).toBe(false)
})

it('adapter starts read the current resolved PATH', async () => {
  let pathValue = '/fallback'
  const manager = newManager({ pathValue: async () => pathValue })
  const spawn = vi.spyOn(AcpSession, 'spawn')
  const { task } = await manager.createTask({ projectId, title: 'Path', agent: 'claude' })
  expect(spawn).toHaveBeenLastCalledWith(
    expect.objectContaining({ pathValue: expect.stringMatching(/\/shims:\/fallback$/) })
  )
  pathValue = '/recovered/bin'
  await manager.createSession(task.id, 'codex')
  expect(spawn).toHaveBeenLastCalledWith(
    expect.objectContaining({ pathValue: expect.stringMatching(/\/shims:\/recovered\/bin$/) })
  )
})

it('puts back a Codex wrapper another Moly rewrote before the Codex start, logs it once, and starts', async () => {
  const launchers = guardPaths(join(root, 'moly-home'))
  const otherMoly = { ...launchers.policy, runner: join(root, 'other-moly', 'Electron') }
  await restoreLaunchers({ ...launchers, policy: otherMoly })
  const lines: string[] = []
  const manager = newManager({
    restoreLaunchers: () => restoreLaunchers(launchers),
    startLog: (line) => lines.push(line)
  })
  const realSpawn = AcpSession.spawn.bind(AcpSession)
  const wrapperAtSpawn: string[] = []
  vi.spyOn(AcpSession, 'spawn').mockImplementation(async (o) => {
    wrapperAtSpawn.push(await readFile(launchers.codexWrapperFile, 'utf8'))
    return realSpawn(o)
  })

  const { session } = await manager.createTask({ projectId, title: 'Codex', agent: 'codex' })
  expect(await reply(manager, session.id, 'hi')).toBe('echo: hi')

  const second = await manager.createSession(session.taskId, 'codex')
  expect(second.session.status).not.toBe('error')

  expect(wrapperAtSpawn).toHaveLength(2)
  expect(wrapperAtSpawn.some((text) => text.includes(otherMoly.runner))).toBe(false)
  expect(lines.filter((line) => line.includes('another Moly had changed'))).toEqual([
    expect.stringContaining(`guards session=${session.id} restored`)
  ])
})

it('a start whose guard launchers cannot be written fails with that message and spawns nothing', async () => {
  const failure = t('isolation.installFailed', { message: 'read-only folder' })
  const manager = newManager({
    restoreLaunchers: async () => {
      throw new Error(failure)
    }
  })
  const spawn = vi.spyOn(AcpSession, 'spawn')
  const { session } = await manager.createTask({ projectId, title: 'Codex', agent: 'codex' })

  expect(session.status).toBe('error')
  expect(useMoly.getState().errors[session.id]).toBe(failure)
  expect(spawn).not.toHaveBeenCalled()
})

it('the renderer can reload pending permissions and stopped-session errors', async () => {
  const manager = newManager()
  const { session } = await manager.createTask({ projectId, title: 'Reload', agent: 'claude' })
  await manager.setPolicy(session.id, 'ask')
  const asked = waitFor((event): event is PermissionRequest => event.type === 'permission-request')
  await manager.sendPrompt(session.id, 'PERMISSION')
  const request = await asked
  expect(manager.getPendingAttention().requests).toEqual([request])
  const idle = status(session.id, 'idle')
  manager.respondPermission(request.requestId, 'allow')
  await idle
  expect(manager.getPendingAttention().requests).toEqual([])
  const failed = status(session.id, 'error')
  await manager.sendPrompt(session.id, 'ERROR')
  const error = await failed
  expect(manager.getPendingAttention().errors).toEqual({ [session.id]: error.error })
})

it('createTask returns once the task is saved and starts the agent in the session', async () => {
  const gate = ControlledAgent.hold('initialize')
  const manager = newManager()
  const created = await manager.createTask(
    { projectId, title: 'Slow', agent: 'claude' },
    { startInBackground: true }
  )

  expect(ControlledAgent.sent).toEqual([])
  expect(store.get().sessions).toEqual([created.session])
  await gate.reached.promise
  expect(manager.getPendingAttention().liveActivities?.[created.session.id]?.startingSince).toEqual(
    expect.any(String)
  )
  gate.release.resolve()
  await vi.waitFor(() =>
    expect(
      manager.getPendingAttention().liveActivities?.[created.session.id]?.startingSince
    ).toBeUndefined()
  )
})

it('adoptTask returns once the task is saved, before the agent has started', async () => {
  await git(join(root, 'repo'), 'branch', 'outside')
  const gate = ControlledAgent.hold('initialize')
  const manager = newManager()
  const adopted = await manager.adoptTask(
    {
      projectId,
      title: 'Adopt',
      agent: 'claude',
      source: { kind: 'branch', branch: 'outside' }
    },
    { startInBackground: true }
  )

  expect(store.get().tasks).toEqual([adopted.task])
  await gate.reached.promise
  gate.release.resolve()
})

it('a ticket task returns before the agent has started and still sends the ticket prompt', async () => {
  const gate = ControlledAgent.hold('initialize')
  const manager = newManager()
  const ticket: Ticket = {
    provider: 'github',
    id: '#7',
    title: 'Slow ticket',
    url: 'https://x.test/7',
    body: 'Do it',
    state: 'open'
  }
  const { session } = await createTaskFromTicket(
    { store, sessions: manager, gitEnv: async () => gitEnv },
    { projectId, agent: 'claude', ticket },
    { startInBackground: true }
  )

  expect(ControlledAgent.sent).toEqual([])
  await gate.reached.promise
  const idle = status(session.id, 'idle')
  gate.release.resolve()
  await idle
  expect(ControlledAgent.sent.map(({ text }) => text)).toEqual([
    expect.stringContaining('Slow ticket')
  ])
})

it('createTask whose agent fails to start resolves with the task, then shows the error in its session', async () => {
  vi.spyOn(ControlledAgent.prototype, 'initialize').mockRejectedValueOnce(
    new Error('Agent process exited (code 1)')
  )
  const manager = newManager()
  const failed = waitFor(
    (event): event is StatusEvent => event.type === 'session-status' && event.status === 'error'
  )
  const { task, session } = await manager.createTask(
    { projectId, title: 'Broken', agent: 'claude' },
    { startInBackground: true }
  )
  await failed

  expect(store.get().tasks).toEqual([task])
  expect(store.get().sessions).toEqual([
    expect.objectContaining({ id: session.id, status: 'error' })
  ])
  expect(events).toContainEqual({
    type: 'session-status',
    sessionId: session.id,
    status: 'error',
    error: 'Agent process exited (code 1)'
  })
  await vi.waitFor(() =>
    expect(manager.transcriptSnapshot(session.id)).toContainEqual(
      expect.objectContaining({ kind: 'notice', text: 'Agent process exited (code 1)' })
    )
  )
})

it('createTask whose agent fails to start resolves with the task and its session in error, once', async () => {
  vi.spyOn(ControlledAgent.prototype, 'initialize').mockRejectedValueOnce(
    new Error('Agent process exited (code 1)')
  )
  const manager = newManager()
  const { task, session } = await manager.createTask({
    projectId,
    title: 'Broken',
    agent: 'claude'
  })

  expect(session).toMatchObject({ taskId: task.id, status: 'error' })
  expect(store.get().tasks).toEqual([task])
  expect(store.get().sessions).toEqual([session])
  expect(events).toContainEqual({
    type: 'session-status',
    sessionId: session.id,
    status: 'error',
    error: 'Agent process exited (code 1)'
  })
})

it('createSession whose agent fails to start resolves with the session and its error card', async () => {
  const manager = newManager()
  const { task } = await manager.createTask({ projectId, title: 'Second', agent: 'claude' })
  vi.spyOn(ControlledAgent.prototype, 'initialize').mockRejectedValueOnce(
    new Error(t('errors.notFoundOnPath', { bin: 'codex' }))
  )
  const { session } = await manager.createSession(task.id, 'codex')

  expect(session).toMatchObject({ taskId: task.id, agent: 'codex', status: 'error' })
  expect(statusesOf(session.id)).toEqual(['error'])
  expect(useMoly.getState().errors[session.id]).toBe(t('errors.notFoundOnPath', { bin: 'codex' }))
})

it.each(['memory check', 'initialization'])(
  'a background start returns an empty chat during %s and queues a prompt until ready',
  async (stage) => {
    const memory = Promise.withResolvers<number>()
    const memoryUsedPct = vi.fn(async () => 0)
    const manager = newManager({ memoryUsedPct })
    const { task } = await manager.createTask({ projectId, title: 'Immediate', agent: 'claude' })
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    const gate = ControlledAgent.hold('initialize')
    if (stage === 'memory check') memoryUsedPct.mockReturnValueOnce(memory.promise)
    const creating = manager.createSession(task.id, 'codex', { startInBackground: true })
    if (stage === 'initialization') await gate.reached.promise
    const { session } = await creating
    expect(session.acpSessionId).toBeNull()
    expect(manager.transcriptSnapshot(session.id)).toEqual([])
    expect(manager.getPendingAttention().liveActivities?.[session.id]?.startingSince).toEqual(
      expect.any(String)
    )
    await expect(manager.sendPrompt(session.id, 'Ready when you are')).resolves.toMatchObject({
      queued: true
    })
    expect(store.get().pendingPrompts).toEqual([
      expect.objectContaining({
        sessionId: session.id,
        text: 'Ready when you are',
        status: 'queued'
      })
    ])
    expect(ControlledAgent.sent).toEqual([])
    const idle = status(session.id, 'idle')
    memory.resolve(0)
    await gate.reached.promise
    gate.release.resolve()
    await idle
    expect(ControlledAgent.sent.map(({ text }) => text)).toEqual([
      expect.stringContaining('Ready when you are')
    ])
    expect(manager.transcriptSnapshot(session.id)).not.toContainEqual(
      expect.objectContaining({ text: 'Codex is starting…' })
    )
  }
)

it('a background start that fails keeps the session, queued prompt and error card', async () => {
  const manager = newManager()
  const { task } = await manager.createTask({ projectId, title: 'Second', agent: 'claude' })
  const gate = ControlledAgent.hold('initialize')
  const initialize = vi.spyOn(ControlledAgent.prototype, 'initialize')
  const { session } = await manager.createSession(task.id, 'codex', {
    startInBackground: true
  })
  await gate.reached.promise
  await manager.sendPrompt(session.id, 'Keep this prompt')
  const ended: TurnEnd[] = []
  manager.onTurnEnd((event) => {
    ended.push(event)
  })
  const failed = status(session.id, 'error')
  const notFound = new Error(t('errors.notFoundOnPath', { bin: 'codex' }))
  gate.release.reject(notFound)
  await failed
  await vi.waitFor(() => expect(ended).toHaveLength(1))
  await manager.transition(session.id, async () => {})
  expect(ended[0]).toMatchObject({
    sessionId: session.id,
    started: false,
    retrying: false,
    error: notFound
  })
  expect(store.get().sessions.find(({ id }) => id === session.id)).toMatchObject({
    taskId: task.id,
    agent: 'codex',
    status: 'error'
  })
  expect(statusesOf(session.id)).toEqual(['error'])
  expect(useMoly.getState().errors[session.id]).toBe(t('errors.notFoundOnPath', { bin: 'codex' }))
  expect(initialize).toHaveBeenCalledOnce()
  expect(ControlledAgent.sent).toEqual([])
  expect(store.get().pendingPrompts).toEqual([
    expect.objectContaining({ sessionId: session.id, text: 'Keep this prompt', status: 'queued' })
  ])
  expect(manager.transcriptSnapshot(session.id)).not.toContainEqual(
    expect.objectContaining({ text: 'Codex is starting…' })
  )
})

it('two prompts give two turns, each: user item, one agent item "echo: hi", turn-end "end_turn"; status running → idle', async () => {
  const manager = newManager()
  const { session } = await manager.createTask({ projectId, title: 'Echo', agent: 'claude' })
  await promptUntilIdle(manager, session.id, 'hi')
  await promptUntilIdle(manager, session.id, 'hi')

  const items = await manager.openSession(session.id)
  const turn = [
    { kind: 'user', ...text('hi') },
    { kind: 'agent', ...text('echo: hi') },
    { kind: 'turn-end', stopReason: 'end_turn' }
  ]
  expect(items).toMatchObject([{ kind: 'user', ...text('hi') }, ...turn.slice(1), ...turn])
  expect(new Set(items.slice(0, 3).map((item) => item.turnId)).size).toBe(1)
  expect(new Set(items.slice(3).map((item) => item.turnId)).size).toBe(1)
  expect(items[0].turnId).not.toBe(items[3].turnId)
  expect(statusesOf(session.id)).toEqual(['running', 'idle', 'running', 'idle'])
})

it('image and tool calls survive session/load', async () => {
  const first = newManager()
  const { session } = await first.createTask({ projectId, title: 'Image', agent: 'claude' })
  await promptUntilIdle(first, session.id, 'IMAGE')
  await first.shutdown()

  const items = await newManager().openSession(session.id)
  expect(items).toMatchObject([
    { kind: 'user', ...text('IMAGE') },
    { kind: 'agent', content: [{ type: 'image', mimeType: 'image/png' }] },
    {
      kind: 'tool',
      id: expect.any(String),
      title: 'Read file',
      status: 'completed',
      content: [{ type: 'content', content: { type: 'text', text: 'tool output' } }]
    },
    { kind: 'turn-end', stopReason: 'end_turn' }
  ])
})

it('second session in a task with a running session returns warning "another-agent-active"', async () => {
  const manager = newManager()
  const { task, session } = await manager.createTask({ projectId, title: 'Busy', agent: 'claude' })
  await manager.sendPrompt(session.id, 'HOLD')

  const second = await manager.createSession(task.id, 'codex')
  expect(second.warning).toBe('another-agent-active')
  expect(second.session).toMatchObject({ taskId: task.id, agent: 'codex', status: 'idle' })
})

it('after setPolicy("ask") on a live session, a PERMISSION prompt emits permission-request and uses respondPermission\'s optionId', async () => {
  const manager = newManager()
  const { session } = await manager.createTask({ projectId, title: 'Ask', agent: 'claude' })
  await manager.setPolicy(session.id, 'ask')
  expect(store.get().sessions[0].policy).toBe('ask')

  const request = waitFor(
    (event): event is Extract<MolyEvent, { type: 'permission-request' }> =>
      event.type === 'permission-request'
  )
  const idle = status(session.id, 'idle')
  await manager.sendPrompt(session.id, 'PERMISSION')
  const { requestId, ...asked } = await request
  expect(asked).toEqual({
    type: 'permission-request',
    askedAt: expect.any(String),
    toolKind: 'execute',
    sessionId: session.id,
    acpSessionId: session.acpSessionId,
    toolCall: { title: 'Run a command', toolCallId: expect.any(String), kind: 'execute' },
    title: 'Run a command',
    options: [
      { optionId: 'allow', name: 'Allow', kind: 'allow_once' },
      { optionId: 'reject', name: 'Reject', kind: 'reject_once' }
    ]
  })
  manager.respondPermission(requestId, 'reject')
  await idle

  expect(events).toContainEqual({ type: 'permission-resolved', requestId, sessionId: session.id })
  expect(lastAgentText(await manager.openSession(session.id))).toBe('reject')
})

async function heldDenial(
  agent: 'claude' | 'codex' = 'claude'
): Promise<{ manager: SessionManager; session: Session; requestId: string }> {
  const manager = newManager()
  const { session } = await manager.createTask({ projectId, title: 'Deny', agent })
  await manager.setPolicy(session.id, 'ask')
  const request = waitFor(
    (event): event is Extract<MolyEvent, { type: 'permission-request' }> =>
      event.type === 'permission-request'
  )
  await manager.sendPrompt(session.id, 'PERMISSION_HOLD')
  return { manager, session, requestId: (await request).requestId }
}

it.each(['claude', 'codex'] as const)(
  '%s reads a deny reason in the same turn as the denial',
  async (agent) => {
    const { manager, session, requestId } = await heldDenial(agent)
    await expect(manager.denyWithReason(session.id, requestId, 'Not on main')).resolves.toEqual({
      warning: undefined
    })
    expect(store.get().pendingPrompts.map(({ text }) => text)).toEqual(['PERMISSION_HOLD'])
    const items = await manager.openSession(session.id)
    const users = items.filter((item) => item.kind === 'user')
    expect(users).toMatchObject([
      { content: [{ text: 'PERMISSION_HOLD' }] },
      { content: [{ text: 'Not on main' }] }
    ])
    expect(users[0].turnId).toBe(users[1].turnId)
    expect(lastAgentText(items)).toBe('reject')
    await manager.cancel(session.id)
  }
)

it('a deny reason that fails to steer stays queued and comes back as a message', async () => {
  const { manager, session, requestId } = await heldDenial()
  vi.spyOn(AcpSession.prototype, 'ext').mockRejectedValueOnce(new Error('Transport'))
  await expect(manager.denyWithReason(session.id, requestId, 'Not on main')).resolves.toEqual({
    warning: undefined,
    steerError: t('errors.steerFailed')
  })
  expect(events).toContainEqual({ type: 'permission-resolved', requestId, sessionId: session.id })
  expect(store.get().pendingPrompts.map(({ text }) => text)).toEqual([
    'PERMISSION_HOLD',
    'Not on main'
  ])
  await manager.cancel(session.id)
})

it('a deny reason starting with /goal is not steered and stays queued', async () => {
  const { manager, session, requestId } = await heldDenial()
  const ext = vi.spyOn(AcpSession.prototype, 'ext')
  await expect(manager.denyWithReason(session.id, requestId, '/goal stop')).resolves.toEqual({
    warning: undefined
  })
  expect(ext).not.toHaveBeenCalledWith('_session/steering', expect.anything())
  expect(store.get().pendingPrompts.map(({ text }) => text)).toEqual([
    'PERMISSION_HOLD',
    '/goal stop'
  ])
  await manager.cancel(session.id)
})

it('an agent that cannot steer keeps the deny reason queued', async () => {
  vi.spyOn(ControlledAgent.prototype, 'initializeResponse', 'get').mockReturnValue({
    agentCapabilities: { promptCapabilities: { image: false } }
  })
  const { manager, session, requestId } = await heldDenial()
  const ext = vi.spyOn(AcpSession.prototype, 'ext')
  await expect(manager.denyWithReason(session.id, requestId, 'Not on main')).resolves.toEqual({
    warning: undefined
  })
  expect(ext).not.toHaveBeenCalled()
  expect(store.get().pendingPrompts.map(({ text }) => text)).toEqual([
    'PERMISSION_HOLD',
    'Not on main'
  ])
  await manager.cancel(session.id)
})

it('a reason for a request already answered still reaches the agent', async () => {
  const { manager, session, requestId } = await heldDenial()
  await expect(manager.denyWithReason(session.id, 'answered', 'Later')).resolves.toEqual({
    warning: undefined
  })
  expect(events).not.toContainEqual(expect.objectContaining({ type: 'permission-resolved' }))
  expect(ControlledAgent.steered).toEqual([[{ type: 'text', text: 'Later' }]])
  manager.respondPermission(requestId, null)
  await manager.cancel(session.id)
})

it('a request is denied only from its own session', async () => {
  const { manager, session, requestId } = await heldDenial()
  const { session: other } = await manager.createSession(session.taskId, 'codex')
  await expect(manager.denyWithReason(other.id, requestId, 'No')).rejects.toThrow(
    t('errors.permissions.otherSession')
  )
  expect(events).not.toContainEqual(expect.objectContaining({ type: 'permission-resolved' }))
  await manager.cancel(session.id)
})

it('setSpacePolicy changes the space and the sessions it already has', async () => {
  const manager = newManager()
  const { session } = await manager.createTask({ projectId, title: 'Space', agent: 'claude' })
  const spaceId = store.get().spaces[0].id
  await manager.setSpacePolicy(spaceId, 'ask')

  expect(store.get().spaces[0].permissionPolicy).toBe('ask')
  expect(store.get().sessions.find(({ id }) => id === session.id)?.policy).toBe('ask')
})

it.each([
  ['go back', 'errors.spacePolicyRefused', 'full'],
  ['cannot go back', 'errors.spacePolicyPartlyKept', 'ask']
] as const)(
  'a space policy a live session rejects is not stored, and the sessions that took it %s',
  async (_, message, kept) => {
    const manager = newManager()
    const { task } = await manager.createTask({ projectId, title: 'Refused', agent: 'claude' })
    await manager.createSession(task.id, 'codex')
    const [refusing, accepting] = ControlledAgent.instances
    vi.spyOn(refusing, 'setConfigOption').mockRejectedValueOnce(new Error('mode refused'))
    const originalSetOption = accepting.setConfigOption.bind(accepting)
    const setOption = vi.spyOn(accepting, 'setConfigOption')
    if (kept === 'ask') {
      setOption
        .mockImplementationOnce((id, value) => originalSetOption(id, value))
        .mockRejectedValueOnce(new Error('mode stuck'))
    }

    await expect(manager.setSpacePolicy(store.get().spaces[0].id, 'ask')).rejects.toThrow(
      t(message, { message: 'mode refused' })
    )
    expect(store.get().spaces[0].permissionPolicy).toBe('full')
    expect(store.get().sessions.map(({ policy }) => policy)).toEqual(['full', kept])
    expect(setOption.mock.calls).toEqual([
      ['mode', 'read-only'],
      ['mode', 'permission-profile:moly-full-access']
    ])
  }
)

it('a session added while a space policy change waits on an agent runs the new policy too', async () => {
  const manager = newManager()
  const { task } = await manager.createTask({ projectId, title: 'Added', agent: 'claude' })
  const gate = ControlledAgent.hold('session/set_config_option')
  const changed = manager.setSpacePolicy(store.get().spaces[0].id, 'ask')
  await gate.reached.promise
  await manager.createSession(task.id, 'codex')
  const setOption = vi.spyOn(ControlledAgent.instances[1], 'setConfigOption')
  gate.release.resolve()
  await changed

  expect(store.get().spaces[0].permissionPolicy).toBe('ask')
  expect(store.get().sessions.map(({ policy }) => policy)).toEqual(['ask', 'ask'])
  expect(setOption.mock.calls).toEqual([['mode', 'read-only']])
})

it('full policy auto-allows without emitting permission-request', async () => {
  const manager = newManager()
  const { session } = await manager.createTask({ projectId, title: 'Full', agent: 'claude' })
  await promptUntilIdle(manager, session.id, 'PERMISSION')

  expect(lastAgentText(await manager.openSession(session.id))).toBe('allow')
  expect(events.some((event) => event.type === 'permission-request')).toBe(false)
})

it('adapter crash queues recovery; an operator prompt replaces it and reloads history', async () => {
  const manager = newManager()
  const { session } = await manager.createTask({ projectId, title: 'Crash', agent: 'claude' })
  const crashed = status(session.id, 'queued')
  await manager.sendPrompt(session.id, 'CRASH')
  expect(await crashed).toMatchObject({ error: 'Agent process exited (code 3)' })
  expect(store.get().sessions[0].status).toBe('queued')
  expect(events).toContainEqual({
    type: 'chat',
    sessionId: session.id,
    item: expect.objectContaining({ kind: 'turn-end', stopReason: 'error' })
  })

  const crashedAt = events.length
  await promptUntilIdle(manager, session.id, 'hi')
  expect(
    events.slice(crashedAt).find((event) => event.type === 'chat' || event.type === 'chat-replace')
  ).toMatchObject({ type: 'chat-replace', sessionId: session.id })
  const turns = [
    { kind: 'user', ...text('CRASH') },
    { kind: 'turn-end', stopReason: 'error' },
    { kind: 'user', ...text('hi') },
    { kind: 'agent', ...text('echo: hi') }
  ]
  expect(await manager.openSession(session.id)).toMatchObject([
    ...turns,
    { kind: 'turn-end', stopReason: 'end_turn' }
  ])
  await manager.shutdown()
  expect(await newManager().openSession(session.id)).toMatchObject([
    ...turns,
    { kind: 'turn-end', stopReason: 'end_turn' }
  ])
})

it('openSession on a worktree whose folder was deleted rejects with "Worktree folder is missing: <path>"', async () => {
  const first = newManager()
  const { task, session } = await first.createTask({ projectId, title: 'Gone', agent: 'claude' })
  first.prepareQuit()
  await rm(task.worktreePath, { recursive: true, force: true })

  await expect(newManager().openSession(session.id)).rejects.toThrow(
    t('errors.taskFolderMissing', { path: task.worktreePath })
  )
})

it('a prompt sent during a HOLD turn returns queued, is in state.pendingPrompts and is answered after the turn', async () => {
  const manager = newManager()
  const { session } = await manager.createTask({ projectId, title: 'Queue', agent: 'claude' })
  const idle = status(session.id, 'idle')
  await manager.sendPrompt(session.id, 'HOLD')

  await expect(manager.sendPrompt(session.id, 'hi')).resolves.toEqual({ queued: true })
  expect(store.get().pendingPrompts).toMatchObject([
    { sessionId: session.id, text: 'HOLD', status: 'dispatched' },
    { sessionId: session.id, text: 'hi', status: 'queued' }
  ])
  ControlledAgent.instances.at(-1)?.release()
  await idle

  expect(await manager.openSession(session.id)).toMatchObject([
    { kind: 'user', ...text('HOLD') },
    { kind: 'agent', ...text('echo: HOLD') },
    { kind: 'turn-end', stopReason: 'end_turn' },
    { kind: 'user', ...text('hi') },
    { kind: 'agent', ...text('echo: hi') },
    { kind: 'turn-end', stopReason: 'end_turn' }
  ])
  expect(store.get().pendingPrompts).toEqual([])
  expect(statusesOf(session.id)).toEqual(['running', 'idle'])
})

it('a queued prompt survives quit', async () => {
  const first = newManager()
  const { task, session } = await first.createTask({ projectId, title: 'Quit', agent: 'claude' })
  const { session: bystander } = await first.createSession(task.id, 'claude')
  const answering = waitFor(
    (event): event is Extract<MolyEvent, { type: 'chat' }> =>
      event.type === 'chat' && event.sessionId === session.id && event.item.kind === 'agent'
  )
  await first.sendPrompt(session.id, 'HOLD')
  await first.sendPrompt(session.id, 'hi')
  await answering
  await first.shutdown()
  await store.flush()
  openStore()
  expect(store.get().sessions).toMatchObject([
    { id: session.id, status: 'stopped' },
    { id: bystander.id, status: 'idle' }
  ])

  const resumed = newManager()
  const idle = status(session.id, 'idle')
  await resumed.resumeAfterLaunch()
  await idle

  expect(await resumed.openSession(session.id)).toMatchObject([
    { kind: 'user', ...text('HOLD') },
    { kind: 'agent', ...text('echo: ') },
    { kind: 'user', ...text(CONTINUE_PROMPT) },
    { kind: 'agent', ...text(`echo: ${CONTINUE_PROMPT}`) },
    { kind: 'turn-end', stopReason: 'end_turn' },
    { kind: 'user', ...text('hi') },
    { kind: 'agent', ...text('echo: hi') },
    { kind: 'turn-end', stopReason: 'end_turn' }
  ])
  expect(store.get().pendingPrompts).toEqual([])
  expect(await resumed.openSession(bystander.id)).toEqual([])
})

it('a prompt not yet sent at quit stays queued and resume sends it without CONTINUE_PROMPT', async () => {
  const first = newManager()
  const { session } = await first.createTask({ projectId, title: 'Unsent', agent: 'claude' })
  first.prepareQuit()
  const second = newManager()
  const sent = second.sendPrompt(session.id, 'hi')
  second.prepareQuit()
  await sent
  expect(store.get().pendingPrompts).toMatchObject([{ text: 'hi', status: 'queued' }])
  expect(store.get().sessions[0]).toMatchObject({ status: 'stopped' })

  const resumed = newManager()
  const idle = status(session.id, 'idle')
  await resumed.resumeAfterLaunch()
  await idle
  expect(await resumed.openSession(session.id)).toMatchObject([
    { kind: 'user', ...text('hi') },
    { kind: 'agent', ...text('echo: hi') },
    { kind: 'turn-end', stopReason: 'end_turn' }
  ])
})

it('after a crash mid-turn the chat still shows the interrupted prompt and its partial output', async () => {
  const first = newManager()
  const { session } = await first.createTask({ projectId, title: 'Crash', agent: 'claude' })
  await promptUntilIdle(first, session.id, 'saved prompt')
  await store.flush()
  await vi.waitFor(async () => expect((await readdir(store.transcriptDirectory)).length).toBe(1))
  await first.sendPrompt(session.id, 'HOLD')
  ControlledAgent.instances[0].say('partial before crash')
  await store.flush()
  first.prepareQuit()

  openStore()
  const resumed = newManager()
  const idle = status(session.id, 'idle')
  await resumed.resumeAfterLaunch()
  await idle
  const texts = (await resumed.openSession(session.id)).flatMap((item) =>
    item.kind === 'user' || item.kind === 'agent'
      ? [item.content.map((block) => ('text' in block ? block.text : '')).join('')]
      : []
  )
  expect(texts).toEqual([
    'saved prompt',
    'echo: saved prompt',
    'HOLD',
    'echo: partial before crash',
    CONTINUE_PROMPT,
    `echo: ${CONTINUE_PROMPT}`
  ])
})

it('a chat saved while a turn runs is completed from the replay without duplicates', async () => {
  const first = newManager()
  const { session } = await first.createTask({ projectId, title: 'Quit', agent: 'claude' })
  await promptUntilIdle(first, session.id, 'saved prompt')
  await first.sendPrompt(session.id, 'HOLD')
  ControlledAgent.instances[0].say('partial output')
  first.prepareQuit()
  await first.shutdown()
  await store.flush()

  openStore()
  const resumed = newManager()
  const idle = status(session.id, 'idle')
  await resumed.resumeAfterLaunch()
  await idle
  const texts = (await resumed.openSession(session.id)).flatMap((item) =>
    item.kind === 'user' || item.kind === 'agent'
      ? [item.content.map((block) => ('text' in block ? block.text : '')).join('')]
      : []
  )
  expect(texts).toEqual([
    'saved prompt',
    'echo: saved prompt',
    'HOLD',
    'echo: partial output',
    CONTINUE_PROMPT,
    `echo: ${CONTINUE_PROMPT}`
  ])
})

it('after the app dies mid-turn, resume sends CONTINUE_PROMPT in place of the dispatched prompt', async () => {
  const first = newManager()
  const { session } = await first.createTask({ projectId, title: 'Died', agent: 'claude' })
  first.prepareQuit()
  store.update((draft) => {
    draft.sessions[0].status = 'running'
    draft.pendingPrompts.push({
      id: 'cut-off',
      origin: 'user',
      images: [],
      fromSessionId: null,
      startsTurn: true,
      sessionId: session.id,
      text: 'HOLD',
      status: 'dispatched',
      createdAt: new Date().toISOString()
    })
  })

  const resumed = newManager()
  const idle = status(session.id, 'idle')
  await resumed.resumeAfterLaunch()
  await idle
  expect(lastAgentText(await resumed.openSession(session.id))).toBe(`echo: ${CONTINUE_PROMPT}`)
  expect(store.get().pendingPrompts).toEqual([])
})

it('claude sessions are created and loaded with refused inbound, no ListAgents and raw limit events', async () => {
  const meta = {
    claudeCode: {
      emitRawSDKMessages: [{ type: 'rate_limit_event' }],
      options: {
        settings: {
          autoContinueAtUsageLimit: false,
          precomputeCompactionEnabled: true,
          crossSessionInbound: 'refuse',
          permissions: {
            blockWritesOutsideWorkingDirectories: true,
            deny: expect.arrayContaining(['Bash(gh pr merge*)'])
          }
        },
        disallowedTools: ['ListAgents']
      }
    }
  }
  const first = newManager()
  const { session } = await first.createTask({ projectId, title: 'Meta', agent: 'claude' })
  await promptUntilIdle(first, session.id, 'META')
  expect(JSON.parse(lastAgentText(await first.openSession(session.id)))).toEqual(meta)
  first.prepareQuit()

  const reloaded = newManager()
  await promptUntilIdle(reloaded, session.id, 'META')
  expect(JSON.parse(lastAgentText(await reloaded.openSession(session.id)))).toEqual(meta)
})

it('codex sessions are created and loaded without Claude meta', async () => {
  const first = newManager()
  const { session } = await first.createTask({ projectId, title: 'Meta', agent: 'codex' })
  await promptUntilIdle(first, session.id, 'META')
  expect(lastAgentText(await first.openSession(session.id))).toBe('null')
  first.prepareQuit()

  const reloaded = newManager()
  await promptUntilIdle(reloaded, session.id, 'META')
  expect(lastAgentText(await reloaded.openSession(session.id))).toBe('null')
})

it.each(['claude', 'codex'] as const)(
  'a frontend %s session gets the frontend rules as appended system guidance when created and when loaded; every session gets the question-tool rule',
  async (agent) => {
    const guidance = (m: SessionManager, id: string): Promise<unknown> =>
      promptUntilIdle(m, id, 'SYSTEM').then(async () =>
        JSON.parse(lastAgentText(await m.openSession(id)))
      )
    const first = newManager()
    const { task, session: main } = await first.createTask({
      projectId,
      title: 'Guidance',
      agent
    })
    const { session: front } = await first.createSession(task.id, agent, { frontend: true })
    expect(await guidance(first, main.id)).toBe(t('prompts.questionRule'))
    const expected = `${t('prompts.questionRule')}\n${t('prompts.frontendRules')}`
    expect(await guidance(first, front.id)).toEqual(expected)
    first.prepareQuit()

    const reloaded = newManager()
    expect(await guidance(reloaded, front.id)).toEqual(expected)
  }
)

it.each(['claude', 'codex'] as const)(
  'refreshes the %s orchestrator language on its next start without rewriting old replies',
  async (agent) => {
    let language = 'Ukrainian'
    const manager = newManager({ launchDeps: launchDeps({ language: () => language }) })
    const { session } = await manager.createTask({
      projectId,
      title: 'Orchestrator language',
      agent,
      orchestratorHome: true
    })
    const guidance = async (): Promise<string> => {
      await promptUntilIdle(manager, session.id, 'SYSTEM')
      return JSON.parse(lastAgentText(await manager.openSession(session.id)))
    }
    const first = await guidance()
    expect(first).toContain('goal is done in Ukrainian')
    const oldChat = await manager.openSession(session.id)
    language = 'French'
    expect(await manager.openSession(session.id)).toEqual(oldChat)
    expect(await guidance()).toBe(first)
    await manager.restartSession(session.id)
    expect(await guidance()).toContain('goal is done in French')
    expect(await manager.openSession(session.id)).toEqual(expect.arrayContaining(oldChat))
  }
)

it('a Codex session replays and is removed while the Claude accounts folder is unreadable', async () => {
  const accounts = join(root, 'accounts-file')
  await writeFile(accounts, '')
  vi.stubEnv('MOLY_ACCOUNTS_ROOT', accounts)
  const remove = vi.fn<SessionManagerDeps['agentLogs']['remove']>(async () => {})
  const agentLogs: SessionManagerDeps['agentLogs'] = {
    target: async (state, session) =>
      agentLogTarget(state, session, {
        claudeBase: join(root, 'shared-history'),
        codexBase: join(root, 'codex')
      }),
    remove
  }
  const first = newManager({ agentLogs })
  const { session } = await first.createTask({ projectId, title: 'Codex', agent: 'codex' })
  await promptUntilIdle(first, session.id, 'hi')
  first.prepareQuit()

  const second = newManager({ agentLogs })
  expect(lastAgentText(await second.openSession(session.id))).toBe('echo: hi')
  await second.whenIdle(session.id, async () => {})
  const id = store.get().sessions[0].acpSessionId
  await second.removeSession(session.id)
  expect(remove).toHaveBeenCalledWith(
    { agent: 'codex', id, codexHome: join(root, 'codex') },
    expect.anything()
  )
})

it('idle reaper stops the process after idleReaperMinutes and the next sendPrompt reloads and answers', async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  store.update((draft) => {
    draft.settings.idleReaperMinutes = 1
  })
  const manager = newManager()
  const { session } = await manager.createTask({ projectId, title: 'Reap', agent: 'claude' })
  await promptUntilIdle(manager, session.id, 'hi')
  const dispose = vi.spyOn(AcpSession.prototype, 'dispose')

  vi.advanceTimersByTime(59_999)
  await promptUntilIdle(manager, session.id, 'still here')
  expect(dispose).not.toHaveBeenCalled()

  await vi.advanceTimersByTimeAsync(60_000)
  expect(dispose).toHaveBeenCalledTimes(1)
  expect(store.get().sessions[0]).toMatchObject({
    status: 'idle',
    acpSessionId: session.acpSessionId
  })

  await promptUntilIdle(manager, session.id, 'again')
  expect(await manager.openSession(session.id)).toMatchObject([
    { kind: 'user', ...text('hi') },
    { kind: 'agent', ...text('echo: hi') },
    { kind: 'turn-end', stopReason: 'end_turn' },
    { kind: 'user', ...text('still here') },
    { kind: 'agent', ...text('echo: still here') },
    { kind: 'turn-end', stopReason: 'end_turn' },
    { kind: 'user', ...text('again') },
    { kind: 'agent', ...text('echo: again') },
    { kind: 'turn-end', stopReason: 'end_turn' }
  ])
})

it('usage_update sets session.context and compact sends "/compact"', async () => {
  const manager = newManager()
  const { session } = await manager.createTask({ projectId, title: 'Context', agent: 'claude' })
  await promptUntilIdle(manager, session.id, 'one')
  await promptUntilIdle(manager, session.id, 'two')
  expect(store.get().sessions[0].context).toEqual({ used: 2000, size: 200000 })

  const idle = status(session.id, 'idle')
  await manager.compact(session.id, { mode: 'native' })
  await idle
  expect(lastAgentText(await manager.openSession(session.id))).toBe('compacted')

  await promptUntilIdle(manager, session.id, 'three')
  expect(store.get().sessions[0].context).toEqual({ used: 1000, size: 200000 })
})

it('usage_update with a dollar cost keeps what the session spent, today and in total', async () => {
  const manager = newManager()
  const { session } = await manager.createTask({ projectId, title: 'Cost', agent: 'claude' })
  await manager.sendPrompt(session.id, 'HOLD')
  const report = (amount: number, currency: string): void => {
    latestAgent().emit('update', {
      sessionId: session.acpSessionId ?? '',
      update: { sessionUpdate: 'usage_update', used: 1, size: 2, cost: { amount, currency } }
    })
  }

  report(1.5, 'USD')
  report(2, 'USD')
  report(900, 'credits')
  expect(store.get().sessions[0].cost).toEqual({
    usd: 2,
    reported: 2,
    day: dayOf(new Date()),
    todayUsd: 2
  })
  latestAgent().release()
})

describe('a Codex retry', () => {
  const retryUpdate = (acpSessionId: string | null, message = 'Reconnecting... 2/5'): void => {
    latestAgent().emit('update', {
      sessionId: acpSessionId ?? '',
      update: {
        sessionUpdate: 'session_info_update',
        _meta: {
          codex: { error: { message, codexErrorInfo: 'serverOverloaded', willRetry: true } }
        }
      }
    })
  }
  const retryOf = (id: string): ProviderRetry | undefined =>
    manager.getPendingAttention().liveActivities?.[id]?.retry
  let manager: SessionManager

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('is recorded with its reason, attempt and first start, and kept in memory only', async () => {
    manager = newManager()
    const { session } = await manager.createTask({ projectId, title: 'Retry', agent: 'codex' })
    await manager.sendPrompt(session.id, 'HOLD')
    retryUpdate(session.acpSessionId)
    const first = retryOf(session.id)
    expect(first).toMatchObject({ kind: 'busy', attempt: 2, maxAttempts: 5 })
    vi.setSystemTime(Date.now() + 5000)
    retryUpdate(session.acpSessionId, 'Reconnecting... 3/5')
    expect(retryOf(session.id)).toEqual({ ...first, attempt: 3 })
    expect(JSON.stringify(store.get())).not.toContain('serverOverloaded')
    latestAgent().release()
  })

  it.each(['agent_message_chunk', 'agent_thought_chunk', 'tool_call'] as const)(
    'ends with the next root %s',
    async (kind) => {
      manager = newManager()
      const { session } = await manager.createTask({ projectId, title: 'Retry', agent: 'codex' })
      await manager.sendPrompt(session.id, 'HOLD')
      retryUpdate(session.acpSessionId)
      latestAgent().emit('update', {
        sessionId: session.acpSessionId ?? '',
        update:
          kind === 'tool_call'
            ? { sessionUpdate: 'tool_call', toolCallId: 't1', title: 'Run' }
            : { sessionUpdate: kind, content: { type: 'text', text: 'hi' } }
      })
      expect(retryOf(session.id)).toBeUndefined()
      latestAgent().release()
    }
  )

  it('stays through a helper session and tool call updates, and is ignored once no turn runs', async () => {
    manager = newManager()
    const { session } = await manager.createTask({ projectId, title: 'Retry', agent: 'codex' })
    retryUpdate(session.acpSessionId)
    expect(retryOf(session.id)).toBeUndefined()
    await manager.sendPrompt(session.id, 'HOLD')
    retryUpdate(session.acpSessionId)
    latestAgent().emit('update', {
      sessionId: 'helper',
      update: { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: 'hi' } }
    })
    latestAgent().emit('update', {
      sessionId: session.acpSessionId ?? '',
      update: { sessionUpdate: 'tool_call_update', toolCallId: 't1', status: 'completed' }
    })
    expect(retryOf(session.id)).toBeDefined()
    latestAgent().release()
    await vi.waitFor(() => expect(store.get().sessions[0].status).toBe('idle'))
    expect(retryOf(session.id)).toBeUndefined()
  })

  it('does not carry into a queued turn that follows, which starts its own wait', async () => {
    manager = newManager()
    const { session } = await manager.createTask({ projectId, title: 'Retry', agent: 'codex' })
    await manager.sendPrompt(session.id, 'HOLD')
    retryUpdate(session.acpSessionId)
    const before = retryOf(session.id)
    await manager.sendPrompt(session.id, 'HOLD')
    latestAgent().release()
    await vi.waitFor(() => expect(retryOf(session.id)).toBeUndefined())
    vi.setSystemTime(Date.now() + 5000)
    await vi.waitFor(() => expect(store.get().sessions[0].status).toBe('running'))
    retryUpdate(session.acpSessionId)
    expect(retryOf(session.id)?.since).not.toBe(before?.since)
    latestAgent().release()
  })
})

it('a Claude retry warning reaches the live state; an error-level failure does not', async () => {
  const manager = newManager()
  const { session } = await manager.createTask({ projectId, title: 'Retry', agent: 'claude' })
  const failureUpdate = (severity: string, title: string): void => {
    latestAgent().emit('update', {
      sessionId: session.acpSessionId ?? '',
      update: {
        sessionUpdate: 'session_info_update',
        _meta: {
          jetbrains: {
            air: { sessionFailure: { id: 'f', category: 'limit', severity, title, actions: [] } }
          }
        }
      }
    })
  }
  const retryOf = (): ProviderRetry | undefined =>
    manager.getPendingAttention().liveActivities?.[session.id]?.retry
  await manager.sendPrompt(session.id, 'HOLD')
  failureUpdate('error', "You've hit your limit")
  expect(retryOf()).toBeUndefined()
  failureUpdate('warning', 'Retrying Claude, attempt 2 of 10.')
  expect(retryOf()).toMatchObject({ kind: 'rate_limited', attempt: 2, maxAttempts: 10 })
  latestAgent().release()
  await vi.waitFor(() => expect(store.get().sessions[0].status).toBe('idle'))
  expect(retryOf()).toBeUndefined()
})

it('a turn records its tokens, model and time next to the dollars, and a turn without tokens keeps the earlier ones', async () => {
  const manager = newManager()
  const { session } = await manager.createTask({ projectId, title: 'Turn record', agent: 'claude' })
  store.update((draft) => {
    for (const row of draft.sessions) if (row.id === session.id) row.modelName = 'Opus'
  })
  ControlledAgent.tokenUsage = { inputTokens: 10, outputTokens: 4, cachedReadTokens: 6 }
  await promptUntilIdle(manager, session.id, 'one')
  ControlledAgent.tokenUsage = undefined
  await promptUntilIdle(manager, session.id, 'two')
  const cost = store.get().sessions.find((row) => row.id === session.id)?.cost
  expect(cost).toMatchObject({
    tokens: { input: 10, output: 4, cacheRead: 6, cacheWrite: 0 },
    model: 'Opus'
  })
  expect(cost?.usd).toBeUndefined()
  expect(cost?.workMs).toBeGreaterThanOrEqual(0)
})

it('usage during a turn reaches the renderer at once and the state file at the turn end', async () => {
  const manager = newManager()
  const { session } = await manager.createTask({ projectId, title: 'Live usage', agent: 'claude' })
  onState((state) => emit({ type: 'state', state }))
  const saved = async (): Promise<unknown> => {
    const file = join(root, 'state.json')
    return parseState(await readFile(file, 'utf8'))?.sessions[0].context
  }
  await manager.sendPrompt(session.id, 'HOLD')

  latestAgent().emit('update', {
    sessionId: session.acpSessionId ?? '',
    update: { sessionUpdate: 'usage_update', used: 180000, size: 200000 }
  })
  expect(useMoly.getState().state?.sessions[0].context).toEqual({ used: 180000, size: 200000 })
  expect(await saved()).toBeNull()

  const idle = status(session.id, 'idle')
  latestAgent().release()
  await idle
  await store.flush()
  expect(await saved()).toEqual({ used: 1000, size: 200000 })
})

it('the state file marks a prompt dispatched before the agent receives it', async () => {
  const manager = newManager()
  const { session } = await manager.createTask({ projectId, title: 'Durable', agent: 'claude' })
  const send = AcpSession.prototype.prompt
  const saved: (string | undefined)[] = []
  vi.spyOn(AcpSession.prototype, 'prompt').mockImplementation(function (
    this: AcpSession,
    ...args: Parameters<AcpSession['prompt']>
  ) {
    saved.push(new StateStore(join(root, 'state.json')).get().pendingPrompts[0]?.status)
    return send.apply(this, args)
  })
  await promptUntilIdle(manager, session.id, 'hi')
  expect(saved).toEqual(['dispatched'])
})

it('a prompt whose dispatch cannot be saved stays queued and is not sent', async () => {
  const manager = newManager()
  const { session } = await manager.createTask({ projectId, title: 'Unsaved', agent: 'claude' })
  await store.flush()
  const prompt = vi.spyOn(AcpSession.prototype, 'prompt')
  await mkdir(join(root, 'state.json.tmp'))
  const failed = status(session.id, 'error')
  await manager.sendPrompt(session.id, 'hi')
  expect((await failed).error).toContain(
    t('errors.stateSaveFailed', { path: join(root, 'state.json'), code: 'EISDIR' })
  )
  expect(prompt).not.toHaveBeenCalled()
  expect(store.get().pendingPrompts).toMatchObject([{ text: 'hi', status: 'queued' }])
  expect(store.get().sessions[0].hasRunTurn).toBe(false)
  await rm(join(root, 'state.json.tmp'), { recursive: true })
})

it('Stop during the dispatch save waits for it, then cancels the sent turn', async () => {
  const manager = newManager()
  const { session } = await manager.createTask({ projectId, title: 'Stop', agent: 'claude' })
  const saved = Promise.withResolvers<void>()
  const flush = vi.spyOn(store, 'flush').mockImplementationOnce(() => saved.promise)
  const prompt = vi.spyOn(AcpSession.prototype, 'prompt')
  const cancel = vi.spyOn(AcpSession.prototype, 'cancel')
  const idle = status(session.id, 'idle')
  const sending = manager.sendPrompt(session.id, 'HOLD')
  await vi.waitFor(() => expect(flush).toHaveBeenCalled())
  const stopping = manager.cancel(session.id)
  saved.resolve()
  await Promise.all([stopping, sending, idle])
  expect(prompt).toHaveBeenCalledOnce()
  expect(cancel).toHaveBeenCalledOnce()
  expect(prompt.mock.invocationCallOrder[0]).toBeLessThan(cancel.mock.invocationCallOrder[0])
})

it('quit during the dispatch save sends nothing and leaves the prompt queued for resume', async () => {
  const manager = newManager()
  const { session } = await manager.createTask({ projectId, title: 'Quit', agent: 'claude' })
  const saved = Promise.withResolvers<void>()
  const flush = vi.spyOn(store, 'flush').mockImplementationOnce(() => saved.promise)
  const prompt = vi.spyOn(AcpSession.prototype, 'prompt')
  const sending = manager.sendPrompt(session.id, 'hi').catch(() => undefined)
  await vi.waitFor(() => expect(flush).toHaveBeenCalled())
  const quitting = manager.shutdown()
  saved.resolve()
  await Promise.all([quitting, sending])
  expect(prompt).not.toHaveBeenCalled()
  await store.flush()
  expect((await savedState()).pendingPrompts).toMatchObject([{ text: 'hi', status: 'queued' }])
})

it('quit during the dispatch save after a Stop leaves the new prompt queued for resume', async () => {
  const manager = newManager()
  const { session } = await manager.createTask({ projectId, title: 'Quit', agent: 'claude' })
  await manager.cancel(session.id)
  const saved = Promise.withResolvers<void>()
  const flush = vi.spyOn(store, 'flush').mockImplementationOnce(() => saved.promise)
  const prompt = vi.spyOn(AcpSession.prototype, 'prompt')
  const sending = manager.sendPrompt(session.id, 'hi').catch(() => undefined)
  await vi.waitFor(() => expect(flush).toHaveBeenCalled())
  const quitting = manager.shutdown()
  saved.resolve()
  await Promise.all([quitting, sending])
  expect(prompt).not.toHaveBeenCalled()
  await store.flush()
  expect((await savedState()).pendingPrompts).toMatchObject([{ text: 'hi', status: 'queued' }])
})

it('a finished turn sets unread and openSession clears it', async () => {
  const manager = newManager()
  const { session } = await manager.createTask({ projectId, title: 'Done', agent: 'claude' })
  expect(store.get().sessions[0].unread).toBe(false)

  await promptUntilIdle(manager, session.id, 'hi')
  expect(store.get().sessions[0].unread).toBe(true)

  await manager.openSession(session.id)
  expect(store.get().sessions[0].unread).toBe(false)
})

it('setOption("model", "small") reaches the agent and is kept in session.options across a reload', async () => {
  const first = newManager()
  const { session } = await first.createTask({ projectId, title: 'Options', agent: 'claude' })
  await first.setOption(session.id, 'model', 'small')
  await promptUntilIdle(first, session.id, 'OPTIONS')
  expect(lastAgentText(await first.openSession(session.id))).toBe('model=small effort=low')
  first.prepareQuit()

  const reloaded = newManager()
  await promptUntilIdle(reloaded, session.id, 'OPTIONS')
  expect(lastAgentText(await reloaded.openSession(session.id))).toBe('model=small effort=low')
  expect(store.get().sessions[0].options).toEqual({ model: 'small' })
  expect(reloaded.getOptions(session.id)).toContainEqual(
    expect.objectContaining({ id: 'model', currentValue: 'small' })
  )
})

it('stores the selected model name whenever config options arrive, also across a relaunch', async () => {
  const manager = newManager()
  const { session } = await manager.createTask({ projectId, title: 'Model', agent: 'claude' })
  expect(store.get().sessions[0].modelName).toBe('Big')

  await promptUntilIdle(manager, session.id, 'MODEL small')
  expect(store.get().sessions[0].modelName).toBe('Small')

  await manager.setOption(session.id, 'model', 'big')
  expect(store.get().sessions[0].modelName).toBe('Big')
  manager.prepareQuit()
  await store.flush()
  expect((await savedState()).sessions[0].modelName).toBe('Big')
})

it("replaces an agent's saved models and efforts with what its session offers, also across a relaunch", async () => {
  store.update((draft) => {
    draft.agentOffers.claude = { models: [{ value: 'retired', name: 'Retired' }], efforts: [] }
  })
  const manager = newManager()
  await manager.createTask({ projectId, title: 'Offer', agent: 'claude' })
  const offer = {
    models: [
      { value: 'big', name: 'Big' },
      { value: 'small', name: 'Small' }
    ],
    efforts: [
      { value: 'low', name: 'Low' },
      { value: 'high', name: 'High' }
    ]
  }
  expect(store.get().agentOffers).toEqual({ claude: offer })
  manager.prepareQuit()
  await store.flush()
  expect((await savedState()).agentOffers).toEqual({ claude: offer })
})

it('stores effort changes even when the model is unchanged, also across a relaunch', async () => {
  const manager = newManager()
  const { session } = await manager.createTask({ projectId, title: 'Effort', agent: 'claude' })
  expect(store.get().sessions[0].effortName).toBe('Low')
  await manager.setOption(session.id, 'effort', 'high')
  expect(store.get().sessions[0]).toMatchObject({ modelName: 'Big', effortName: 'High' })
  manager.prepareQuit()
  await store.flush()
  expect((await savedState()).sessions[0].effortName).toBe('High')
})

it('Quit stores the shutdown state of every session in one write', async () => {
  const manager = newManager()
  const { task, session } = await manager.createTask({ projectId, title: 'Both', agent: 'claude' })
  const { session: other } = await manager.createSession(task.id, 'claude')
  await manager.sendPrompt(session.id, 'HOLD')
  await manager.sendPrompt(other.id, 'HOLD')
  const update = vi.spyOn(store, 'update')
  manager.prepareQuit()
  expect(update).toHaveBeenCalledOnce()
  expect(store.get().sessions.map(({ status }) => status)).toEqual(['stopped', 'stopped'])
})

it('Quit disposes every adapter, starting ones too, even when the state write fails', async () => {
  const manager = newManager()
  const { task } = await manager.createTask({ projectId, title: 'Disk', agent: 'claude' })
  const gate = ControlledAgent.hold('session/new')
  const newSession = vi.spyOn(AcpSession.prototype, 'newSession')
  const starting = manager.createSession(task.id, 'claude')
  await gate.reached.promise
  expect(newSession).toHaveBeenCalled()
  const dispose = vi.spyOn(AcpSession.prototype, 'dispose')
  vi.spyOn(store, 'update').mockImplementation(() => {
    throw new Error('disk full')
  })

  expect(() => manager.prepareQuit()).toThrow('disk full')
  expect(dispose).toHaveBeenCalledTimes(2)
  await expect(starting).resolves.toMatchObject({ session: { acpSessionId: null } })
})

it.each([
  ['initialize', 'initialize'],
  ['session/new', 'newSession'],
  ['session/load', 'loadSession'],
  ['session/set_config_option', 'setConfigOption'],
  ['session/set_config_option/mode', 'setConfigOption']
] as const)(
  'Quit while %s is pending disposes the starting adapter and fails the start',
  async (method, call) => {
    const first = newManager()
    const { session } = await first.createTask({ projectId, title: 'Start', agent: 'claude' })
    await first.setOption(session.id, 'model', 'small')
    first.prepareQuit()
    if (method === 'session/new') {
      store.update((draft) => {
        draft.sessions[0].acpSessionId = null
      })
    }
    const gate = ControlledAgent.hold(method)
    const pending = vi.spyOn(AcpSession.prototype, call)
    const manager = newManager()
    const started = manager.openSession(session.id)
    await gate.reached.promise
    expect(pending).toHaveBeenCalled()
    const dispose = vi.spyOn(AcpSession.prototype, 'dispose')

    manager.prepareQuit()
    expect(dispose).toHaveBeenCalledOnce()
    await expect(started).rejects.toThrow(t('errors.quitting'))
  }
)

it.each([
  ['full', 'ask'],
  ['ask', 'full']
] as const)(
  'a policy change from %s to %s that the agent rejects leaves the policy as it was',
  async (from, to) => {
    store.update((draft) => {
      draft.spaces[0].permissionPolicy = from
    })
    const manager = newManager()
    const { session } = await manager.createTask({ projectId, title: 'Refused', agent: 'claude' })
    vi.spyOn(AcpSession.prototype, 'setConfigOption').mockRejectedValueOnce(
      new Error('mode refused')
    )

    await expect(manager.setPolicy(session.id, to)).rejects.toThrow('mode refused')
    expect(store.get().sessions[0].policy).toBe(from)
  }
)

it('a policy the agent accepted but state could not store stops the adapter and rejects', async () => {
  const manager = newManager()
  const { session } = await manager.createTask({ projectId, title: 'Unsaved', agent: 'claude' })
  const dispose = vi.spyOn(AcpSession.prototype, 'dispose')
  vi.spyOn(store, 'update').mockImplementationOnce(() => {
    throw new Error('disk full')
  })

  await expect(manager.setPolicy(session.id, 'ask')).rejects.toThrow('disk full')
  expect(dispose).toHaveBeenCalledOnce()
  expect(store.get().sessions[0].policy).toBe('full')
  await promptUntilIdle(manager, session.id, 'PERMISSION')
  expect(lastAgentText(await manager.openSession(session.id))).toBe('allow')
})

it('a turn writes state when its prompt is stored, starts, is dispatched and ends, never per usage update', async () => {
  const manager = newManager()
  const { session } = await manager.createTask({ projectId, title: 'Writes', agent: 'claude' })
  const update = vi.spyOn(store, 'update')
  await promptUntilIdle(manager, session.id, 'hi')

  expect(update).toHaveBeenCalledTimes(4)
  expect(update.mock.results.at(-1)?.value).toMatchObject({
    pendingPrompts: [],
    sessions: [{ status: 'idle', context: { used: 1000, size: 200000 }, unread: true }]
  })
})

it.each(['CRASH', 'ERROR'])(
  'a prompt queued behind a turn that fails with %s is sent next',
  async (word) => {
    const manager = newManager()
    const { session } = await manager.createTask({ projectId, title: 'Failed', agent: 'claude' })
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    const idle = status(session.id, 'idle')
    const queued = word === 'CRASH' ? status(session.id, 'queued') : null
    const gate = ControlledAgent.hold('prompt')
    await manager.sendPrompt(session.id, word)
    await expect(manager.sendPrompt(session.id, 'hi')).resolves.toEqual({ queued: true })
    gate.release.resolve()
    if (queued) {
      await queued
      await vi.advanceTimersByTimeAsync(1000)
    }
    await idle

    expect(lastAgentText(await manager.openSession(session.id))).toBe('echo: hi')
    expect(store.get().pendingPrompts).toEqual([])
    expect(store.get().sessions[0].failedTurn).toBeNull()
    expect(statusesOf(session.id)).toEqual([
      'running',
      word === 'CRASH' ? 'queued' : 'error',
      'running',
      'idle'
    ])
  }
)

it('a failed recovery start retries before draining queued work', async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  const manager = newManager()
  const { session } = await manager.createTask({ projectId, title: 'Stranded', agent: 'claude' })
  vi.spyOn(AcpSession.prototype, 'loadSession').mockRejectedValueOnce(new Error('load refused'))
  const queued = status(session.id, 'queued')
  await manager.sendPrompt(session.id, 'CRASH')
  await queued
  const retry = status(session.id, 'queued')
  await vi.advanceTimersByTimeAsync(1000)
  await retry
  const idle = status(session.id, 'idle')
  await vi.advanceTimersByTimeAsync(3000)
  await idle
  expect(lastAgentText(await manager.openSession(session.id))).toBe(`echo: ${CONTINUE_PROMPT}`)
  expect(store.get().pendingPrompts).toEqual([])
})

it('cancelling a prompt not yet sent returns the session to idle', async () => {
  const manager = newManager()
  const { session } = await manager.createTask({ projectId, title: 'Withdrawn', agent: 'claude' })
  const gate = ControlledAgent.hold('session/set_config_option')
  const setting = manager.setOption(session.id, 'model', 'small')
  const sent = manager.sendPrompt(session.id, 'hi')
  await gate.reached.promise
  const prompt = vi.spyOn(AcpSession.prototype, 'prompt')

  await manager.cancel(session.id)
  expect(store.get().sessions[0].status).toBe('idle')
  expect(store.get().pendingPrompts).toEqual([])
  expect(statusesOf(session.id)).toEqual(['running', 'idle'])
  gate.release.resolve()
  await Promise.all([setting, sent])
  expect(prompt).not.toHaveBeenCalled()
})

it.each(['deleted', 'replaced by a file'])(
  'a live session whose task folder was %s refuses to open or take a prompt',
  async (change) => {
    const manager = newManager()
    const { task, session } = await manager.createTask({
      projectId,
      title: 'Gone',
      agent: 'claude'
    })
    await rm(task.worktreePath, { recursive: true, force: true })
    if (change === 'replaced by a file') await writeFile(task.worktreePath, 'not a folder')
    const missing = t('errors.taskFolderMissing', { path: task.worktreePath })

    await expect(manager.openSession(session.id)).rejects.toThrow(missing)
    await expect(manager.sendPrompt(session.id, 'hi')).rejects.toThrow(missing)
    expect(store.get().pendingPrompts).toEqual([])
  }
)

it('getOptions is empty once the adapter is gone', async () => {
  const manager = newManager()
  const { session } = await manager.createTask({ projectId, title: 'Stale', agent: 'claude' })
  expect(manager.getOptions(session.id)).not.toEqual([])
  const crashed = status(session.id, 'queued')
  await manager.sendPrompt(session.id, 'CRASH')
  await crashed

  expect(manager.getOptions(session.id)).toEqual([])
})

it('an idle-reaper setting past the timer limit waits the longest a timer can', async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  store.update((draft) => {
    draft.settings.idleReaperMinutes = 60_000_000
  })
  const manager = newManager()
  await manager.createTask({ projectId, title: 'Patient', agent: 'claude' })
  const dispose = vi.spyOn(AcpSession.prototype, 'dispose')

  await vi.advanceTimersByTimeAsync(60_000)
  expect(dispose).not.toHaveBeenCalled()
  await vi.advanceTimersByTimeAsync(2 ** 31 - 1)
  expect(dispose).toHaveBeenCalledOnce()
})

it('an option set while the session is not live is dropped with a notice when the next start rejects it', async () => {
  const first = newManager()
  const { session } = await first.createTask({ projectId, title: 'Pending', agent: 'claude' })
  first.prepareQuit()
  const manager = newManager()
  await manager.setOption(session.id, 'model', 'huge')
  expect(store.get().sessions[0].options).toEqual({ model: 'huge' })

  const notice = (await manager.openSession(session.id)).at(-1)
  const prefix = t('errors.optionRejected', { option: 'model', value: 'huge', message: '' })
  expect(notice?.kind === 'notice' && notice.text.startsWith(prefix)).toBe(true)
  expect(store.get().sessions[0].options).toEqual({})
  expect(manager.getOptions(session.id)).toContainEqual(
    expect.objectContaining({ id: 'model', currentValue: 'big' })
  )
})

it('a start option is taken where the agent offers that choice, at every start, and is never saved', async () => {
  const first = newManager()
  first.beforeStart(() => ({ model: 'small', fast: 'on' }))
  const { session } = await first.createTask({ projectId, title: 'Fast', agent: 'claude' })

  expect(first.getOptions(session.id)).toContainEqual(
    expect.objectContaining({ id: 'model', currentValue: 'small' })
  )
  expect(store.get().sessions[0].options).toEqual({})
  expect(ControlledAgent.optionCalls.map(([id]) => id)).not.toContain('fast')
  expect(first.transcriptSnapshot(session.id).filter(({ kind }) => kind === 'notice')).toEqual([])

  first.prepareQuit()
  const resumed = newManager()
  const stop = resumed.beforeStart(() => ({ model: 'small' }))
  await resumed.openSession(session.id)
  expect(resumed.getOptions(session.id)).toContainEqual(
    expect.objectContaining({ id: 'model', currentValue: 'small' })
  )

  stop()
  resumed.prepareQuit()
  const plain = newManager()
  await plain.openSession(session.id)
  expect(plain.getOptions(session.id)).toContainEqual(
    expect.objectContaining({ id: 'model', currentValue: 'big' })
  )
})

it('an offered option reaches only a running agent that offers that choice, and is never saved', async () => {
  const manager = newManager()
  const { session } = await manager.createTask({ projectId, title: 'Live', agent: 'claude' })

  await manager.setOfferedOption(session.id, 'model', 'small')
  await manager.setOfferedOption(session.id, 'fast', 'on')

  expect(manager.getOptions(session.id)).toContainEqual(
    expect.objectContaining({ id: 'model', currentValue: 'small' })
  )
  expect(ControlledAgent.optionCalls.map(([id]) => id)).not.toContain('fast')
  expect(store.get().sessions[0].options).toEqual({})

  manager.prepareQuit()
  const stopped = newManager()
  await stopped.setOfferedOption(session.id, 'model', 'small')
  expect(store.get().sessions[0].options).toEqual({})
})

it('resume drops prompts of unknown sessions with a log line and resumes the rest', async () => {
  const first = newManager()
  const { session } = await first.createTask({ projectId, title: 'Orphan', agent: 'claude' })
  first.prepareQuit()
  const createdAt = new Date().toISOString()
  store.update((draft) => {
    draft.pendingPrompts.push(
      {
        origin: 'user',
        images: [],
        fromSessionId: null,
        startsTurn: true,
        id: 'orphan',
        sessionId: 'gone',
        text: 'hi',
        status: 'queued',
        createdAt
      },
      {
        origin: 'user',
        images: [],
        fromSessionId: null,
        startsTurn: true,
        id: 'kept',
        sessionId: session.id,
        text: 'hi',
        status: 'queued',
        createdAt
      }
    )
  })
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})

  const resumed = newManager()
  const idle = status(session.id, 'idle')
  await resumed.resumeAfterLaunch()
  await idle
  expect(lastAgentText(await resumed.openSession(session.id))).toBe('echo: hi')
  expect(store.get().pendingPrompts).toEqual([])
  expect(warn).toHaveBeenCalledWith(expect.stringContaining('gone'))
})

it('cancel rejects an unknown session id', async () => {
  await expect(newManager().cancel('ghost')).rejects.toThrow(
    t('errors.unknown.session', { id: 'ghost' })
  )
})

it('a step for an unknown session id rejects instead of throwing at the call', async () => {
  const step = newManager().transition('ghost', () => undefined)
  await expect(step).rejects.toThrow(t('errors.unknown.session', { id: 'ghost' }))
})

it('two tasks with the same title created at once get the next free branch names', async () => {
  const manager = newManager()
  const created = await Promise.all([
    manager.createTask({ projectId, title: 'Twin', agent: 'claude' }),
    manager.createTask({ projectId, title: 'Twin', agent: 'claude' })
  ])
  expect(created.map(({ task }) => task.branch).sort()).toEqual(['moly/twin', 'moly/twin-2'])
})

it('a prompt cut off by Quit before the agent answered is sent again on resume, not continued', async () => {
  const first = newManager()
  const { session } = await first.createTask({ projectId, title: 'Unheard', agent: 'claude' })
  const gate = ControlledAgent.hold('prompt')
  await first.sendPrompt(session.id, 'hi')
  await gate.reached.promise
  first.prepareQuit()
  expect(store.get().pendingPrompts).toMatchObject([{ text: 'hi', status: 'queued' }])

  const resumed = newManager()
  const idle = status(session.id, 'idle')
  await resumed.resumeAfterLaunch()
  await idle
  const items = await resumed.openSession(session.id)
  expect(items.filter((item) => item.kind === 'user').at(-1)).toMatchObject(text('hi'))
  expect(lastAgentText(items)).toBe('echo: hi')
  expect(JSON.stringify(items)).not.toContain(CONTINUE_PROMPT)
})

it('a prompt waiting for permission at Quit stays stopped after restart', async () => {
  const first = newManager()
  const { session } = await first.createTask({ projectId, title: 'Asked', agent: 'claude' })
  await first.setPolicy(session.id, 'ask')
  const asked = waitFor((event): event is PermissionRequest => event.type === 'permission-request')
  await first.sendPrompt(session.id, 'PERMISSION')
  await asked
  first.prepareQuit()
  expect(store.get().pendingPrompts).toEqual([])

  const prompt = vi.spyOn(AcpSession.prototype, 'prompt')
  const resumed = newManager()
  await resumed.resumeAfterLaunch()
  expect(prompt).not.toHaveBeenCalled()
  expect(store.get().sessions[0].continuationBlocked).toBe(false)
})

it.each(['HOLD', 'PERMISSION'])(
  'cancel settles a %s turn and holds the queue until the author sends',
  async (text) => {
    const manager = newManager()
    const { session } = await manager.createTask({ projectId, title: 'Cancel', agent: 'claude' })
    await manager.setPolicy(session.id, 'ask')
    await manager.sendPrompt(session.id, text)
    if (text === 'PERMISSION') expect(useMoly.getState().requests).toHaveLength(1)
    await manager.sendPrompt(session.id, 'hi')
    const idle = status(session.id, 'idle')
    await manager.cancel(session.id)
    await idle
    expect(useMoly.getState().requests).toEqual([])
    expect(store.get().pendingPrompts).toMatchObject([{ text: 'hi', status: 'queued' }])
    expect(ControlledAgent.sent.map(({ text }) => text)).not.toContain('hi')

    await promptUntilIdle(manager, session.id, 'go')
    expect(store.get().pendingPrompts).toEqual([])
  }
)

it('Cancel holds the queue when the cancelled turn ends on its own with end_turn', async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  const manager = newManager()
  const { session } = await manager.createTask({ projectId, title: 'Quick end', agent: 'claude' })
  await manager.sendPrompt(session.id, 'LONGCMD')
  await manager.sendPrompt(session.id, 'queued')
  const ended: (string | null)[] = []
  manager.onTurnEnd((event) => {
    ended.push(event.stopReason)
  })

  const cancelling = manager.cancel(session.id)
  await vi.advanceTimersByTimeAsync(1)
  ;(ControlledAgent.instances.at(-1) as ControlledAgent).release()
  await vi.advanceTimersByTimeAsync(CANCEL_GRACE_MS)
  await cancelling

  expect(ended).toEqual(['end_turn'])
  expect(store.get().sessions[0].status).toBe('idle')
  expect(store.get().pendingPrompts).toMatchObject([{ text: 'queued', status: 'queued' }])
  expect(ControlledAgent.sent).toHaveLength(1)

  await promptUntilIdle(manager, session.id, 'go')
  expect(store.get().pendingPrompts).toEqual([])
  expect(ControlledAgent.sent.map(({ text }) => text).join('\n')).toContain('queued')
})

it('Cancel of a prompt not yet sent holds the prompts queued before it', async () => {
  const manager = newManager()
  const { session } = await manager.createTask({ projectId, title: 'Unsent hold', agent: 'claude' })
  const gate = ControlledAgent.hold('session/set_config_option')
  const setting = manager.setOption(session.id, 'model', 'small')
  const first = manager.sendPrompt(session.id, 'first')
  await gate.reached.promise
  const second = manager.sendPrompt(session.id, 'second')

  await manager.cancel(session.id)
  gate.release.resolve()
  await Promise.all([setting, first, second])
  expect(ControlledAgent.sent).toEqual([])
  expect(store.get().pendingPrompts).toMatchObject([{ text: 'second', status: 'queued' }])

  await promptUntilIdle(manager, session.id, 'go')
  expect(store.get().pendingPrompts).toEqual([])
  expect(ControlledAgent.sent.map(({ text }) => text).join('\n')).toContain('second')
})

it('Cancel of autonomous work holds the queue until the author sends', async () => {
  const manager = newManager()
  const { session } = await manager.createTask({
    projectId,
    title: 'Autonomous hold',
    agent: 'claude'
  })
  const agent = ControlledAgent.instances[0]
  const rootId = session.acpSessionId ?? ''
  background(agent, rootId, asyncTurn)
  await manager.sendPrompt(session.id, 'next')
  await manager.cancel(session.id)
  const idle = status(session.id, 'idle')
  background(agent, rootId, {
    sessionUpdate: 'async_task_state_update',
    asyncTaskId: 'turn',
    state: 'cancelled'
  })
  await idle
  expect(ControlledAgent.sent).toEqual([])
  expect(store.get().pendingPrompts).toMatchObject([{ text: 'next', status: 'queued' }])

  await promptUntilIdle(manager, session.id, 'go')
  expect(store.get().pendingPrompts).toEqual([])
})

it('Cancel stops the agent process of a turn running a long command and holds the queue until the author sends', async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  const manager = newManager()
  const { session } = await manager.createTask({ projectId, title: 'Long', agent: 'claude' })
  await manager.sendPrompt(session.id, 'LONGCMD')
  await manager.sendPrompt(session.id, 'queued')
  const dispose = vi.spyOn(ControlledAgent.prototype, 'dispose')
  const ended: (string | null)[] = []
  manager.onTurnEnd((event) => {
    ended.push(event.stopReason)
  })

  const cancelling = manager.cancel(session.id)
  await vi.advanceTimersByTimeAsync(CANCEL_GRACE_MS)
  await cancelling

  expect(dispose).toHaveBeenCalledOnce()
  expect(store.get().sessions[0].status).toBe('idle')
  expect(store.get().pendingPrompts).toMatchObject([{ text: 'queued', status: 'queued' }])
  expect(ControlledAgent.sent).toHaveLength(1)
  expect(ended).toEqual(['cancelled'])

  await promptUntilIdle(manager, session.id, 'go')
  expect(store.get().pendingPrompts).toEqual([])
  expect(ControlledAgent.sent.map(({ text }) => text).join('\n')).toContain('queued')
})

it('a turn that ends within the grace period is not stopped', async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  const manager = newManager()
  const { session } = await manager.createTask({ projectId, title: 'Prompt end', agent: 'claude' })
  await manager.sendPrompt(session.id, 'HOLD')
  const dispose = vi.spyOn(ControlledAgent.prototype, 'dispose')
  await manager.cancel(session.id)
  await vi.advanceTimersByTimeAsync(CANCEL_GRACE_MS)
  expect(dispose).not.toHaveBeenCalled()
})

it('Stop task on a task the agent will not stop cancels the turn, or names what still runs', async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  const manager = newManager()
  const { session } = await manager.createTask({ projectId, title: 'Stop task', agent: 'claude' })
  const rootId = session.acpSessionId ?? ''
  const spawnShell = (): void =>
    background(ControlledAgent.instances.at(-1) as ControlledAgent, rootId, {
      sessionUpdate: 'async_task_spawned',
      asyncTaskId: 'shell-1',
      name: 'node wait.js',
      taskType: 'shell',
      canStop: true
    })
  await manager.sendPrompt(session.id, 'LONGCMD')
  spawnShell()
  const ext = vi.spyOn(AcpSession.prototype, 'ext')
  ext.mockResolvedValueOnce({ stopped: false })
  const stopping = manager.stopTask(session.id, 'shell-1')
  await vi.advanceTimersByTimeAsync(CANCEL_GRACE_MS)
  await stopping
  expect(store.get().sessions[0].status).toBe('idle')
  expect(stripOf(session.id)).toEqual([])

  const idle = status(session.id, 'idle')
  await manager.sendPrompt(session.id, 'hi')
  await idle
  spawnShell()
  ext.mockRejectedValueOnce(new Error('refused'))
  await expect(manager.stopTask(session.id, 'shell-1')).rejects.toThrow(
    t('errors.stopTaskStillRunning', { name: 'node wait.js' })
  )
})

it('stopping a background task that is not running reports a task, not a worktree', async () => {
  const manager = newManager()
  const { session } = await manager.createTask({ projectId, title: 'Stop task', agent: 'claude' })
  await expect(manager.stopTask(session.id, 'missing')).rejects.toThrow(
    'Could not stop this task. Try again.'
  )
})

it('stopping background work says in both chats what stopped and from where', async () => {
  const manager = newManager()
  const { task, session } = await manager.createTask({
    projectId,
    title: 'Parent work',
    agent: 'claude'
  })
  const { session: child } = await manager.createSession(task.id, 'claude', {
    spawnedBySessionId: session.id
  })
  store.update((draft) => {
    draft.sessions.forEach((row) => {
      row.name = row.id === child.id ? 'Child work' : 'Parent work'
    })
  })
  await manager.sendPrompt(child.id, 'HOLD')
  background(ControlledAgent.instances[0], session.acpSessionId ?? '', {
    sessionUpdate: 'async_task_spawned',
    asyncTaskId: 'shell-1',
    name: 'npm run dev',
    taskType: 'shell',
    canStop: true
  })
  vi.spyOn(AcpSession.prototype, 'ext').mockImplementation(async () => {
    ControlledAgent.instances[0].emit('update', {
      sessionId: session.acpSessionId ?? '',
      update: {
        sessionUpdate: 'notice',
        severity: 'info',
        title: 'Task stopped by user',
        description: 'npm run dev.'
      }
    })
    return { stopped: true }
  })
  await manager.stopBackground(session.id, [child.id], ['shell-1'])
  const notices = (id: string): string[] =>
    manager.transcriptSnapshot(id).flatMap((item) => (item.kind === 'notice' ? [item.text] : []))
  expect(notices(session.id)).toContain(
    t('chat.backgroundStopped', { work: 'session “Child work”, 1 task' })
  )
  expect(notices(child.id)).toContain(t('chat.stoppedFromSession', { name: 'Parent work' }))
  expect(notices(session.id)).not.toContain(expect.stringContaining('You stopped'))
})

it('stopping background work leaves alone sessions the caller did not spawn and sessions that are idle', async () => {
  const manager = newManager()
  const { task, session } = await manager.createTask({
    projectId,
    title: 'Parent',
    agent: 'claude'
  })
  const { session: other } = await manager.createTask({
    projectId,
    title: 'Other',
    agent: 'claude'
  })
  const { session: idle } = await manager.createSession(task.id, 'claude', {
    spawnedBySessionId: session.id
  })
  await manager.sendPrompt(other.id, 'HOLD')
  await manager.stopBackground(session.id, [other.id, idle.id], [])
  expect(store.get().sessions.find(({ id }) => id === other.id)?.status).toBe('running')
  const notices = (id: string): string[] =>
    manager.transcriptSnapshot(id).flatMap((item) => (item.kind === 'notice' ? [item.text] : []))
  expect(notices(other.id)).toEqual([])
  expect(notices(idle.id)).toEqual([])
  expect(notices(session.id)).toEqual([])
})

it('stopping background work still stops the rest when one stop fails, and names only what stopped', async () => {
  const manager = newManager()
  const { task, session } = await manager.createTask({
    projectId,
    title: 'Parent',
    agent: 'claude'
  })
  const { session: child } = await manager.createSession(task.id, 'claude', {
    spawnedBySessionId: session.id
  })
  store.update((draft) => {
    draft.sessions.forEach((row) => {
      if (row.id === child.id) row.name = 'Child'
    })
  })
  await manager.sendPrompt(child.id, 'HOLD')
  await expect(manager.stopBackground(session.id, [child.id], ['missing'])).rejects.toThrow(
    t('errors.stopTaskFailed')
  )
  expect(
    manager
      .transcriptSnapshot(session.id)
      .flatMap((item) => (item.kind === 'notice' ? [item.text] : []))
  ).toContain(t('chat.backgroundStopped', { work: 'session “Child”' }))
})

it('Stop task on a task outside the turn leaves the turn running and names the task', async () => {
  const manager = newManager()
  const { session } = await manager.createTask({ projectId, title: 'Workflow', agent: 'claude' })
  background(ControlledAgent.instances.at(-1) as ControlledAgent, session.acpSessionId ?? '', {
    sessionUpdate: 'async_task_spawned',
    asyncTaskId: 'flow-1',
    name: 'Release checks',
    taskType: 'workflow',
    canStop: true
  })
  await manager.sendPrompt(session.id, 'HOLD')
  vi.spyOn(AcpSession.prototype, 'ext').mockResolvedValueOnce({ stopped: false })
  await expect(manager.stopTask(session.id, 'flow-1')).rejects.toThrow(
    t('errors.stopTaskStillRunning', { name: 'Release checks' })
  )
  expect(store.get().sessions[0].status).toBe('running')
})

it('opening a streaming session restores history before later chunks', async () => {
  const manager = newManager()
  const { session } = await manager.createTask({ projectId, title: 'Stream', agent: 'claude' })
  await promptUntilIdle(manager, session.id, 'hi')
  await manager.sendPrompt(session.id, 'HOLD')
  useMoly.setState({ chats: {} })
  const delivered = Promise.withResolvers<void>()
  vi.stubGlobal('window', {
    moly: {
      getOptions: async () => [],
      updateSettings: async () => store.get(),
      openSession: async (id: string) => {
        await manager.openSession(id)
        ControlledAgent.instances.at(-1)?.say('new chunk')
        delivered.resolve()
      }
    }
  })
  select(session.id)
  await delivered.promise
  runFrame()
  const items = useMoly.getState().chats[session.id]
  expect(items.filter((item) => item.kind === 'user')).toHaveLength(2)
  expect(lastAgentText(items)).toBe('echo: new chunk')
})

it('a reloaded renderer gets live transcripts, so later chunks extend the streaming reply', async () => {
  const manager = newManager()
  const { session } = await manager.createTask({ projectId, title: 'Reload', agent: 'claude' })
  await manager.sendPrompt(session.id, 'HOLD')
  useMoly.setState({ chats: {}, lastLine: {} })
  manager.publishTranscripts()
  ControlledAgent.instances.at(-1)?.say('new chunk')
  runFrame()
  expect(lastAgentText(useMoly.getState().chats[session.id])).toBe('echo: new chunk')
  expect(useMoly.getState().lastLine[session.id]).toBe('echo: new chunk')
})

it('reload replaces the existing renderer transcript without duplicate items', async () => {
  const first = newManager()
  const { session } = await first.createTask({ projectId, title: 'Replay', agent: 'claude' })
  await promptUntilIdle(first, session.id, 'hi')
  expect(useMoly.getState().chats[session.id]).toHaveLength(3)
  await first.shutdown()
  events.length = 0
  const items = await newManager().openSession(session.id)
  expect(useMoly.getState().chats[session.id]).toEqual(items)
  expect(items).toHaveLength(3)
  expect(events.filter((event) => event.type.startsWith('chat'))).toEqual([
    { type: 'chat-replace', sessionId: session.id, items }
  ])
})

it('cancel while restarting withdraws the prompt before dispatch', async () => {
  const first = newManager()
  const { session } = await first.createTask({
    projectId,
    title: 'Restart cancel',
    agent: 'claude'
  })
  first.prepareQuit()
  const gate = ControlledAgent.hold('initialize')
  const manager = newManager()
  const prompt = vi.spyOn(AcpSession.prototype, 'prompt')
  const sent = manager.sendPrompt(session.id, 'hi')
  await gate.reached.promise
  await manager.cancel(session.id)
  gate.release.resolve()
  await sent
  expect(prompt).not.toHaveBeenCalled()
  expect(store.get().pendingPrompts).toEqual([])
  expect(store.get().sessions[0].status).toBe('idle')
})

it('a failed replay leaves the renderer transcript intact until a successful reload', async () => {
  const first = newManager()
  const { session } = await first.createTask({
    projectId,
    title: 'Replay failure',
    agent: 'claude'
  })
  await promptUntilIdle(first, session.id, 'hi')
  const previous = useMoly.getState().chats[session.id]
  await first.shutdown()
  vi.spyOn(AcpSession.prototype, 'loadSession').mockImplementationOnce(async function () {
    ControlledAgent.instances.at(-1)?.emit('update', {
      sessionId: session.acpSessionId ?? '',
      update: {
        sessionUpdate: 'user_message_chunk',
        content: { type: 'text', text: 'partial replay' }
      }
    })
    throw new Error('load failed')
  })
  const manager = newManager()
  const failed = status(session.id, 'error')
  expect(await manager.openSession(session.id)).toEqual(previous)
  expect((await failed).error).toBe('load failed')
  expect(useMoly.getState().chats[session.id]).toEqual(previous)
  await manager.openSession(session.id)
  await manager.whenIdle(session.id, async () => {})
  const items = manager.transcriptSnapshot(session.id)
  expect(useMoly.getState().chats[session.id]).toEqual(items)
  expect(items).toHaveLength(3)
})

function background(agent: ControlledAgent, sessionId: string, update: AirUpdate): void {
  agent.emit('update', { sessionId, update })
}

const asyncTurn: AirUpdate = {
  sessionUpdate: 'async_task_spawned',
  asyncTaskId: 'turn',
  name: 'Continue',
  taskType: 'turn',
  description: 'Autonomous work',
  showInTranscript: false,
  canStop: true
}

it('an autonomous root turn holds queued prompts without inventing a user message', async () => {
  const manager = newManager()
  const { session } = await manager.createTask({ projectId, title: 'Autonomous', agent: 'claude' })
  const agent = ControlledAgent.instances[0]
  const rootId = session.acpSessionId ?? ''
  background(agent, rootId, asyncTurn)
  expect(store.get().sessions[0].status).toBe('running')
  expect(await manager.sendPrompt(session.id, 'next')).toEqual({ queued: true })
  expect(await manager.openSession(session.id)).toEqual([])
  agent.say('autonomous output')
  expect((await manager.openSession(session.id)).some((item) => item.kind === 'user')).toBe(false)
  const ended = Promise.withResolvers<import('../../src/shared/types').TurnEnd>()
  manager.onTurnEnd((event) => {
    ended.resolve(event)
  })
  const idle = status(session.id, 'idle')
  background(agent, rootId, {
    sessionUpdate: 'async_task_state_update',
    asyncTaskId: 'turn',
    state: 'completed'
  })
  await idle
  expect((await ended.promise).finalMessage).toBe('autonomous output')
  const items = await manager.openSession(session.id)
  expect(items.filter((item) => item.kind === 'user')).toMatchObject([
    { content: [{ text: 'next' }] }
  ])
  expect(lastAgentText(items)).toBe('echo: next')
})

it('child traffic stays out of the parent transcript and descendant activity holds the reaper', async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  store.update((draft) => {
    draft.settings.idleReaperMinutes = 1
  })
  const manager = newManager()
  const { session } = await manager.createTask({ projectId, title: 'Background', agent: 'claude' })
  const agent = ControlledAgent.instances[0]
  const rootId = session.acpSessionId ?? ''
  const dispose = vi.spyOn(agent, 'dispose')
  background(agent, rootId, {
    sessionUpdate: 'subagent_spawned',
    subagentSessionId: 'opaque-child:2',
    name: 'Helper',
    task: 'Check',
    capabilities: {}
  })
  agent.emit('update', {
    sessionId: 'opaque-child:2',
    update: { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: 'child text' } }
  })
  background(agent, 'opaque-child:2', { ...asyncTurn, taskType: 'unknown-workflow' })
  background(agent, rootId, {
    sessionUpdate: 'subagent_state_update',
    subagentSessionId: 'opaque-child:2',
    state: 'completed'
  })
  background(agent, 'opaque-child:2', {
    sessionUpdate: 'async_task_state_update',
    asyncTaskId: 'turn',
    state: 'paused'
  })
  await vi.advanceTimersByTimeAsync(120_000)
  expect(dispose).not.toHaveBeenCalled()
  expect(store.get().sessions[0].status).toBe('idle')
  expect(await manager.openSession(session.id)).toEqual([])
  background(agent, 'opaque-child:2', {
    sessionUpdate: 'async_task_state_update',
    asyncTaskId: 'turn',
    state: 'completed'
  })
  await vi.advanceTimersByTimeAsync(59_999)
  expect(dispose).not.toHaveBeenCalled()
  await vi.advanceTimersByTimeAsync(1)
  expect(dispose).toHaveBeenCalledTimes(1)
})

it('an autonomous reply records the duration of the whole autonomous turn', async () => {
  const manager = newManager()
  const { session } = await manager.createTask({
    projectId,
    title: 'Autonomous timing',
    agent: 'claude'
  })
  const agent = ControlledAgent.instances[0]
  const rootId = session.acpSessionId ?? ''
  vi.useFakeTimers({ toFake: ['Date'] })
  const started = Date.now()
  background(agent, rootId, asyncTurn)
  vi.setSystemTime(started + 1000)
  agent.say('autonomous reply')
  vi.setSystemTime(started + 5000)
  const idle = status(session.id, 'idle')
  background(agent, rootId, {
    sessionUpdate: 'async_task_state_update',
    asyncTaskId: 'turn',
    state: 'completed'
  })
  await idle
  expect(
    manager.transcriptSnapshot(session.id).find((item) => item.kind === 'agent')
  ).toMatchObject({
    createdAt: new Date(started + 1000).toISOString(),
    durationMs: 5000
  })
})

it('adapter exit clears background activity and ignores updates from the old generation', async () => {
  const manager = newManager()
  const { session } = await manager.createTask({ projectId, title: 'Generation', agent: 'claude' })
  const agent = ControlledAgent.instances[0]
  const late = agent.listeners('update')[0]
  const rootId = session.acpSessionId ?? ''
  background(agent, rootId, asyncTurn)
  agent.emit('exit', 3, new Error('Exit'))
  await promptUntilIdle(manager, session.id, 'after restart')
  late({ sessionId: rootId, update: asyncTurn } satisfies UpdateEnvelope)
  late({
    sessionId: rootId,
    update: { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: 'stale text' } }
  })
  expect(store.get().sessions[0].status).toBe('idle')
  expect(lastAgentText(await manager.openSession(session.id))).toBe('echo: after restart')
})

function permissionAsked(): Promise<PermissionRequest> {
  return waitFor((event): event is PermissionRequest => event.type === 'permission-request')
}

it('a child permission keeps its own ACP session', async () => {
  const manager = newManager()
  const { session } = await manager.createTask({
    projectId,
    title: 'Child permission',
    agent: 'claude'
  })
  await manager.setPolicy(session.id, 'ask')
  const asked = permissionAsked()
  await manager.sendPrompt(session.id, 'AIR_PERMISSION')
  const request = await asked
  expect(request).toMatchObject({
    sessionId: session.id,
    acpSessionId: 'child:opaque'
  })
  const idle = status(session.id, 'idle')
  manager.respondPermission(request.requestId, 'allow')
  await idle
  expect(lastAgentText(await manager.openSession(session.id))).toBe('allow')
})

it.each(['completed', 'failed'] as const)(
  'an agent-started %s compaction shows only its own closed step and leaves the idle chat as it was',
  async (outcome) => {
    const manager = newManager()
    const { session } = await manager.createTask({ projectId, title: 'Idle', agent: 'claude' })
    const ended: TurnEnd[] = []
    manager.onTurnEnd((event) => {
      ended.push(event)
    })
    const gate = ControlledAgent.hold('idle-compaction')
    await promptUntilIdle(
      manager,
      session.id,
      outcome === 'failed' ? 'IDLE_COMPACT failed' : 'IDLE_COMPACT'
    )
    await gate.reached.promise
    const wait = { count: 1, signalled: true, reason: 'Pick a colour' }
    store.update((draft) => {
      draft.sessions[0].operatorWait = wait
    })
    const before = events.length
    gate.release.resolve()
    await vi.waitFor(() =>
      expect(manager.transcriptSnapshot(session.id)).toContainEqual(
        expect.objectContaining({ kind: 'tool', status: outcome })
      )
    )
    await manager.transition(session.id, async () => {})
    expect(ended).toHaveLength(1)
    expect(statusesOf(session.id).slice(-1)).toEqual(['idle'])
    expect(events.slice(before).some((event) => event.type === 'session-status')).toBe(false)
    expect(store.get().sessions[0]).toMatchObject({
      status: 'idle',
      limitHit: null,
      pausedUntil: null,
      operatorWait: wait,
      context: { used: outcome === 'completed' ? 30_000 : 1000, size: 200000 }
    })
    expect(useMoly.getState().errors[session.id]).toBeUndefined()
    const items = manager.transcriptSnapshot(session.id)
    const step = items.find((item) => item.kind === 'tool')
    expect(items.slice(-2)).toEqual([
      expect.objectContaining({ kind: 'tool', title: 'Compact conversation', status: outcome }),
      { kind: 'turn-end', id: expect.any(String), turnId: step?.turnId, stopReason: 'end_turn' }
    ])

    await promptUntilIdle(manager, session.id, 'after compaction')
    expect(ended).toHaveLength(2)
    const reply = manager.transcriptSnapshot(session.id).findLast((item) => item.kind === 'agent')
    expect(reply?.turnId).not.toBe(step?.turnId)
    expect(lastAgentText(await manager.openSession(session.id))).toBe('echo: after compaction')
  }
)

it('an agent-started compaction holds the idle reaper until it ends', async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  store.update((draft) => {
    draft.settings.idleReaperMinutes = 1
  })
  const manager = newManager()
  const { session } = await manager.createTask({ projectId, title: 'Reap', agent: 'claude' })
  const start = ControlledAgent.hold('idle-compaction')
  const end = ControlledAgent.hold('idle-compaction-end')
  await promptUntilIdle(manager, session.id, 'IDLE_COMPACT')
  await start.reached.promise
  start.release.resolve()
  await end.reached.promise
  const dispose = vi.spyOn(AcpSession.prototype, 'dispose')
  await vi.advanceTimersByTimeAsync(120_000)
  expect(dispose).not.toHaveBeenCalled()

  end.release.resolve()
  await vi.waitFor(() =>
    expect(manager.transcriptSnapshot(session.id)).toContainEqual(
      expect.objectContaining({ kind: 'tool', status: 'completed' })
    )
  )
  await vi.advanceTimersByTimeAsync(60_000)
  expect(dispose).toHaveBeenCalledTimes(1)
})

it('a compaction lost with its agent no longer holds the idle reaper', async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  store.update((draft) => {
    draft.settings.idleReaperMinutes = 1
  })
  const manager = newManager()
  const { session } = await manager.createTask({ projectId, title: 'Lost', agent: 'claude' })
  const start = ControlledAgent.hold('idle-compaction')
  const end = ControlledAgent.hold('idle-compaction-end')
  await promptUntilIdle(manager, session.id, 'IDLE_COMPACT')
  await start.reached.promise
  start.release.resolve()
  await end.reached.promise
  latestAgent().emit('exit', 3, new Error('Exit'))
  await promptUntilIdle(manager, session.id, 'after restart')
  const dispose = vi.spyOn(AcpSession.prototype, 'dispose')
  await vi.advanceTimersByTimeAsync(60_000)
  expect(dispose).toHaveBeenCalledTimes(1)
})

it('historical autonomous work in replay does not start a turn or mark the chat unread', async () => {
  const first = newManager()
  const { session } = await first.createTask({
    projectId,
    title: 'Replay activity',
    agent: 'claude'
  })
  const configOptions = first.getOptions(session.id)
  const replay = [
    asyncTurn,
    { sessionUpdate: 'async_task_state_update', asyncTaskId: 'turn', state: 'completed' }
  ] as const
  vi.spyOn(AcpSession.prototype, 'loadSession').mockImplementationOnce(async function () {
    const agent = ControlledAgent.instances.at(-1)
    for (const update of replay)
      agent?.emit('update', { sessionId: session.acpSessionId ?? '', update })
    return { configOptions }
  })
  first.prepareQuit()
  const manager = newManager()
  await manager.openSession(session.id)
  expect(store.get().sessions[0]).toMatchObject({ status: 'idle', unread: false })
  expect(statusesOf(session.id)).not.toContain('running')
})

function stripOf(sessionId: string): BackgroundItem[] | undefined {
  return useMoly.getState().background[sessionId]
}

function spawnHelper(
  agent: ControlledAgent,
  parentId: string,
  subagentSessionId: string,
  name: string
): void {
  background(agent, parentId, {
    sessionUpdate: 'subagent_spawned',
    subagentSessionId,
    name,
    task: `${name} task`,
    capabilities: {}
  })
}

it('a helper shows on the strip and asks on the parent card', async () => {
  const manager = newManager()
  const { session } = await manager.createTask({ projectId, title: 'Helper', agent: 'claude' })
  await manager.setPolicy(session.id, 'ask')
  const agent = ControlledAgent.instances[0]
  spawnHelper(agent, session.acpSessionId ?? '', 'child:1', 'Reviewer')
  expect(stripOf(session.id)).toMatchObject([
    { id: 'child:1', kind: 'helper', name: 'Reviewer', state: 'running', canStop: false }
  ])
  const asked = permissionAsked()
  void agent.askPermission('child:1')
  const reviewer = { id: 'child:1', name: 'Reviewer' }
  expect(await asked).toMatchObject({
    sessionId: session.id,
    acpSessionId: 'child:1',
    helper: reviewer
  })
  expect(useMoly.getState().requests).toMatchObject([{ sessionId: session.id, helper: reviewer }])
})

it('a Codex helper keeps its own context and a permission under the root id names it by its tool call', async () => {
  const manager = newManager()
  const { session } = await manager.createTask({ projectId, title: 'Codex helper', agent: 'codex' })
  await manager.setPolicy(session.id, 'ask')
  const agent = ControlledAgent.instances[0]
  const rootId = session.acpSessionId ?? ''
  spawnHelper(agent, rootId, 'thread-2', 'explorer')
  agent.emit('update', {
    sessionId: 'thread-2',
    update: { sessionUpdate: 'tool_call', toolCallId: 'item-7', title: 'ls' }
  })
  agent.emit('update', {
    sessionId: 'thread-2',
    update: { sessionUpdate: 'usage_update', used: 5000, size: 200000 }
  })
  expect(stripOf(session.id)).toMatchObject([
    { id: 'thread-2', name: 'explorer', context: { used: 5000, size: 200000 } }
  ])
  const asked = permissionAsked()
  void agent.askPermission(rootId, 'item-7')
  expect(await asked).toMatchObject({
    acpSessionId: rootId,
    helper: { id: 'thread-2', name: 'explorer' }
  })
  manager.prepareQuit()
  expect(store.get().sessions[0].context).toBeNull()
})

it('a nested helper and task events that arrive after a helper ended resolve to the root', async () => {
  const manager = newManager()
  const { session } = await manager.createTask({ projectId, title: 'Nested', agent: 'claude' })
  await manager.setPolicy(session.id, 'ask')
  const agent = ControlledAgent.instances[0]
  const rootId = session.acpSessionId ?? ''
  spawnHelper(agent, rootId, 'child:1', 'Lead')
  spawnHelper(agent, 'child:1', 'child:2', 'Scout')
  spawnHelper(agent, 'stranger', 'child:3', 'Unrelated')
  background(agent, 'child:2', {
    sessionUpdate: 'async_task_spawned',
    asyncTaskId: 'shell-1',
    name: 'npm test',
    taskType: 'shell',
    canStop: true
  })
  const asked = permissionAsked()
  void agent.askPermission('child:2')
  expect(await asked).toMatchObject({
    sessionId: session.id,
    helper: { id: 'child:2', name: 'Scout' }
  })
  background(agent, 'child:1', {
    sessionUpdate: 'subagent_state_update',
    subagentSessionId: 'child:2',
    state: 'completed'
  })
  background(agent, rootId, {
    sessionUpdate: 'subagent_state_update',
    subagentSessionId: 'child:1',
    state: 'failed'
  })
  background(agent, 'child:2', {
    sessionUpdate: 'async_task_state_update',
    asyncTaskId: 'shell-1',
    state: 'completed'
  })
  expect(stripOf(session.id)).toEqual([])
})

it('a failed background task leaves the strip without changing tool results or chat rows', async () => {
  const manager = newManager()
  const { session } = await manager.createTask({
    projectId,
    title: 'Background',
    agent: 'claude'
  })
  await manager.sendPrompt(session.id, 'HOLD')
  const agent = ControlledAgent.instances[0]
  const rootId = session.acpSessionId ?? ''
  agent.emit('update', {
    sessionId: rootId,
    update: { sessionUpdate: 'tool_call', toolCallId: 'shell', title: 'Start server' }
  })
  agent.emit('update', {
    sessionId: rootId,
    update: {
      sessionUpdate: 'tool_call_update',
      toolCallId: 'shell',
      status: 'completed',
      rawOutput: 'Task started'
    }
  })
  background(agent, rootId, {
    sessionUpdate: 'async_task_spawned',
    asyncTaskId: 'shell',
    taskType: 'shell',
    canStop: true
  })
  runFrame()
  const chat = structuredClone(useMoly.getState().chats[session.id])
  expect(chat).toEqual(
    expect.arrayContaining([expect.objectContaining({ kind: 'tool', output: 'Task started' })])
  )
  expect(stripOf(session.id)).toHaveLength(1)
  background(agent, rootId, {
    sessionUpdate: 'async_task_state_update',
    asyncTaskId: 'shell',
    state: 'failed'
  })
  runFrame()
  expect(useMoly.getState().chats[session.id]).toEqual(chat)
  expect(stripOf(session.id)).toEqual([])
})

it('a background task shows its usage and stops through the agent only while it can; one seen only running still shows', async () => {
  const manager = newManager()
  const { session } = await manager.createTask({ projectId, title: 'Tasks', agent: 'claude' })
  const agent = ControlledAgent.instances[0]
  const rootId = session.acpSessionId ?? ''
  const ext = vi.spyOn(AcpSession.prototype, 'ext')
  background(agent, rootId, {
    sessionUpdate: 'async_task_spawned',
    asyncTaskId: 'wf-1',
    name: 'Release checks',
    taskType: 'workflow',
    canStop: true
  })
  background(agent, rootId, {
    sessionUpdate: 'async_task_spawned',
    asyncTaskId: 'mon-1',
    name: 'Watch logs',
    taskType: 'monitor',
    canStop: false
  })
  background(agent, rootId, asyncTurn)
  const usage = { totalTokens: 48_200, toolUses: 12, durationMs: 252_000 }
  background(agent, rootId, { sessionUpdate: 'async_task_progress', asyncTaskId: 'wf-1', usage })
  background(agent, rootId, {
    sessionUpdate: 'async_task_state_update',
    asyncTaskId: 'unseen-1',
    state: 'running'
  })
  expect(stripOf(session.id)).toMatchObject([
    { id: 'wf-1', taskType: 'workflow', state: 'running', canStop: true, usage },
    { id: 'mon-1', taskType: 'monitor', canStop: false, usage: null },
    { id: 'unseen-1', kind: 'task', state: 'running', canStop: false }
  ])
  await manager.stopTask(session.id, 'wf-1')
  expect(ext).toHaveBeenCalledWith('_session/async_task/stop', {
    sessionId: rootId,
    asyncTaskId: 'wf-1'
  })
  ext.mockResolvedValueOnce({ stopped: false })
  await expect(manager.stopTask(session.id, 'wf-1')).rejects.toThrow(
    t('errors.stopTaskStillRunning', { name: 'Release checks' })
  )
  await expect(manager.stopTask(session.id, 'mon-1')).rejects.toThrow(t('errors.stopTaskFailed'))
  background(agent, rootId, {
    sessionUpdate: 'async_task_state_update',
    asyncTaskId: 'wf-1',
    state: 'stopped'
  })
  expect(stripOf(session.id)?.map(({ id }) => id)).toEqual(['mon-1', 'unseen-1'])
  ext.mockClear()
  await expect(manager.stopTask(session.id, 'wf-1')).rejects.toThrow(t('errors.stopTaskFailed'))
  expect(ext).not.toHaveBeenCalled()
})

it('replay rebuilds the strip, and a failed replay keeps the one it had', async () => {
  const manager = newManager()
  const { session } = await manager.createTask({
    projectId,
    title: 'Replay strip',
    agent: 'claude'
  })
  const configOptions = manager.getOptions(session.id)
  const rootId = session.acpSessionId ?? ''
  spawnHelper(ControlledAgent.instances[0], rootId, 'child:live', 'Live')
  ControlledAgent.instances[0].emit('exit', 3, new Error('Exit'))
  const disconnected = stripOf(session.id)
  expect(disconnected).toEqual([])
  const replay: AirUpdate[] = [
    {
      sessionUpdate: 'subagent_spawned',
      subagentSessionId: `${rootId}:replay-subagent:a`,
      name: 'Restored',
      task: 'Check',
      capabilities: {}
    },
    {
      sessionUpdate: 'async_task_spawned',
      asyncTaskId: 'shell-1',
      name: 'npm test',
      taskType: 'shell',
      showInTranscript: false,
      canStop: true
    },
    { sessionUpdate: 'async_task_state_update', asyncTaskId: 'shell-1', state: 'completed' }
  ]
  const published = (): number => events.filter(({ type }) => type === 'background').length
  vi.spyOn(AcpSession.prototype, 'loadSession')
    .mockImplementationOnce(async function () {
      background(latestAgent(), rootId, replay[0])
      throw new Error('load failed')
    })
    .mockImplementationOnce(async function () {
      const before = published()
      for (const update of replay) background(latestAgent(), rootId, update)
      expect(published()).toBe(before)
      return { configOptions }
    })
  await expect(manager.openSession(session.id)).rejects.toThrow('load failed')
  manager.publishTranscripts()
  expect(stripOf(session.id)).toEqual(disconnected)
  await manager.openSession(session.id)
  expect(stripOf(session.id)).toEqual([
    {
      id: `${rootId}:replay-subagent:a`,
      kind: 'helper',
      name: 'Restored',
      taskType: null,
      state: 'running',
      canStop: false,
      startedAt: null,
      usage: null,
      context: null
    }
  ])
})

it('queue edits and reorder during initialization determine what is dispatched', async () => {
  const first = newManager()
  const { session } = await first.createTask({ projectId, title: 'Queue edits', agent: 'claude' })
  first.prepareQuit()
  const gate = ControlledAgent.hold('initialize')
  const manager = newManager()
  const starting = manager.sendPrompt(session.id, 'first')
  await gate.reached.promise
  await manager.sendPrompt(session.id, 'second')
  const [firstPrompt, secondPrompt] = store.get().pendingPrompts
  await manager.editPrompt(session.id, secondPrompt.id, 'edited second')
  await manager.movePrompt(session.id, secondPrompt.id, firstPrompt.id)
  const idle = status(session.id, 'idle')
  gate.release.resolve()
  await starting
  await idle
  const items = await manager.openSession(session.id)
  expect(items.filter((item) => item.kind === 'user')).toMatchObject([
    { content: [{ text: 'edited second' }] },
    { content: [{ text: 'first' }] }
  ])
})

it('deleting the claimed unsent entry during a start withdraws it', async () => {
  const first = newManager()
  const { session } = await first.createTask({ projectId, title: 'Delete queued', agent: 'claude' })
  first.prepareQuit()
  const gate = ControlledAgent.hold('initialize')
  const manager = newManager()
  const prompt = vi.spyOn(AcpSession.prototype, 'prompt')
  const starting = manager.sendPrompt(session.id, 'withdrawn')
  await gate.reached.promise
  await manager.deletePrompt(session.id, store.get().pendingPrompts[0].id)
  gate.release.resolve()
  await starting
  expect(prompt).not.toHaveBeenCalled()
  expect(store.get().pendingPrompts).toEqual([])
})

it.each(['claude', 'codex'] as const)(
  '%s steering injects a queued prompt once in the current turn',
  async (agent) => {
    const manager = newManager()
    const { session } = await manager.createTask({ projectId, title: 'Steer', agent })
    await manager.sendPrompt(session.id, 'HOLD')
    await manager.sendPrompt(session.id, 'adjust')
    const prompt = store.get().pendingPrompts.find((item) => item.text === 'adjust')
    expect(prompt?.origin).toBe('user')
    await manager.steerPrompt(session.id, prompt?.id ?? '')
    expect(store.get().pendingPrompts.map((item) => item.text)).toEqual(['HOLD'])
    const users = (await manager.openSession(session.id)).filter((item) => item.kind === 'user')
    expect(users).toMatchObject([
      { content: [{ text: 'HOLD' }] },
      { content: [{ text: 'adjust' }] }
    ])
    expect(users[0].turnId).toBe(users[1].turnId)
    await manager.cancel(session.id)
  }
)

it.each(['failed', 'missing', 'rpc-error'])(
  'a %s steering response leaves the prompt queued',
  async (outcome) => {
    const manager = newManager()
    const { session } = await manager.createTask({
      projectId,
      title: 'Steer failure',
      agent: 'codex'
    })
    await manager.sendPrompt(session.id, 'HOLD')
    await manager.sendPrompt(session.id, 'adjust')
    const prompt = store.get().pendingPrompts.find((item) => item.text === 'adjust')
    const ext = vi.spyOn(AcpSession.prototype, 'ext')
    if (outcome === 'rpc-error') ext.mockRejectedValueOnce(new Error('Transport'))
    else ext.mockResolvedValueOnce(outcome === 'failed' ? { outcome: 'failed' } : {})
    const steering = manager.steerPrompt(session.id, prompt?.id ?? '')
    await expect(steering).rejects.toThrow(t('errors.steerFailed'))
    if (outcome === 'rpc-error')
      await expect(steering).rejects.toHaveProperty('cause.message', 'Transport')
    expect(store.get().pendingPrompts).toContainEqual(prompt)
    await manager.editPrompt(session.id, prompt?.id ?? '', 'retry later')
    expect(store.get().pendingPrompts.at(-1)?.text).toBe('retry later')
  }
)

it.each(
  (['failed', 'missing', 'rpc-error'] as const).flatMap((outcome) =>
    (['claude', 'codex'] as const).map((agent) => [agent, outcome] as const)
  )
)(
  '%s sends a queued prompt whose %s steering reply comes after the turn ended',
  async (agent, outcome) => {
    const manager = newManager()
    const { session } = await manager.createTask({ projectId, title: 'Late steer', agent })
    await manager.sendPrompt(session.id, 'HOLD')
    await manager.sendPrompt(session.id, 'late')
    const reply = Promise.withResolvers<unknown>()
    vi.spyOn(AcpSession.prototype, 'ext').mockReturnValueOnce(reply.promise)
    const steering = manager.steerPrompt(session.id, store.get().pendingPrompts.at(-1)?.id ?? '')
    const failed = expect(steering).rejects.toThrow(t('errors.steerFailed'))
    const ended = status(session.id, 'idle')
    latestAgent().release()
    await ended
    const delivered = status(session.id, 'idle')
    if (outcome === 'rpc-error') reply.reject(new Error('Transport'))
    else reply.resolve(outcome === 'failed' ? { outcome: 'failed' } : {})
    await failed
    await delivered
    expect(store.get().pendingPrompts).toEqual([])
    expect(lastAgentText(await manager.openSession(session.id))).toBe('echo: late')
  }
)

it('a steering claim prevents edits and dispatch until promptRequired falls back to the queue', async () => {
  const manager = newManager()
  const { session } = await manager.createTask({ projectId, title: 'Steer race', agent: 'claude' })
  const agent = ControlledAgent.instances[0]
  await manager.sendPrompt(session.id, 'HOLD')
  await manager.sendPrompt(session.id, 'next')
  const id = store.get().pendingPrompts.at(-1)?.id ?? ''
  const gate = ControlledAgent.hold('_session/steering')
  const steering = manager.steerPrompt(session.id, id)
  await gate.reached.promise
  await expect(manager.deletePrompt(session.id, id)).rejects.toThrow(t('errors.promptClaimed'))
  await expect(manager.editPrompt(session.id, id, 'changed')).rejects.toThrow(
    t('errors.promptClaimed')
  )
  const idle = status(session.id, 'idle')
  agent.release()
  await idle
  expect(store.get().pendingPrompts.map((item) => item.text)).toEqual(['next'])
  const finished = status(session.id, 'idle')
  gate.release.resolve()
  await steering
  await finished
  expect(store.get().pendingPrompts).toEqual([])
  expect(
    (await manager.openSession(session.id)).filter((item) => item.kind === 'user')
  ).toHaveLength(2)
})

it('a promptRequired reply makes the steered prompt the next one dispatched', async () => {
  const manager = newManager()
  const { session } = await manager.createTask({ projectId, title: 'Steer next', agent: 'claude' })
  const agent = ControlledAgent.instances[0]
  await manager.sendPrompt(session.id, 'HOLD')
  await manager.sendPrompt(session.id, 'older')
  await manager.sendPrompt(session.id, 'steered')
  vi.spyOn(AcpSession.prototype, 'ext').mockResolvedValueOnce({
    outcome: 'promptRequired',
    reason: 'noRunningTurn'
  })
  await manager.steerPrompt(session.id, store.get().pendingPrompts.at(-1)?.id ?? '')
  expect(store.get().pendingPrompts.map((item) => item.text)).toEqual(['HOLD', 'steered', 'older'])
  const idle = status(session.id, 'idle')
  agent.release()
  await idle
  expect(
    (await manager.openSession(session.id)).flatMap((item) =>
      item.kind === 'user' ? [item.content] : []
    )
  ).toMatchObject([[{ text: 'HOLD' }], [{ text: 'steered' }], [{ text: 'older' }]])
})

it('continue entries and goal commands cannot be steered, and continue entries cannot be changed', async () => {
  const manager = newManager()
  const { session } = await manager.createTask({ projectId, title: 'Protected', agent: 'claude' })
  await manager.sendPrompt(session.id, 'HOLD')
  await manager.sendPrompt(session.id, '/goal finish')
  const goal = store.get().pendingPrompts.at(-1)?.id ?? ''
  await expect(manager.steerPrompt(session.id, goal)).rejects.toThrow(t('errors.steerUnavailable'))
  store.update((draft) => {
    draft.pendingPrompts.push({
      id: 'continue',
      sessionId: session.id,
      text: CONTINUE_PROMPT,
      status: 'queued',
      origin: 'continue',
      images: [],
      fromSessionId: null,
      startsTurn: true,
      createdAt: new Date().toISOString()
    })
  })
  await expect(manager.editPrompt(session.id, 'continue', 'change')).rejects.toThrow(
    t('errors.promptNotEditable')
  )
  await expect(manager.deletePrompt(session.id, 'continue')).rejects.toThrow(
    t('errors.promptNotEditable')
  )
  await expect(manager.movePrompt(session.id, 'continue', goal)).rejects.toThrow(
    t('errors.promptNotEditable')
  )
  await expect(manager.steerPrompt(session.id, 'continue')).rejects.toThrow(
    t('errors.promptNotEditable')
  )
})

it('cancels an autonomous root turn through the agent', async () => {
  const manager = newManager()
  const { session } = await manager.createTask({
    projectId,
    title: 'Cancel autonomous',
    agent: 'claude'
  })
  const agent = ControlledAgent.instances[0]
  const cancel = vi.spyOn(agent, 'cancel')
  background(agent, session.acpSessionId ?? '', asyncTurn)
  await manager.cancel(session.id)
  expect(cancel).toHaveBeenCalledOnce()
})

it('resumes an autonomous turn interrupted by quit before queued prompts', async () => {
  const first = newManager()
  const { session } = await first.createTask({
    projectId,
    title: 'Quit autonomous',
    agent: 'claude'
  })
  background(ControlledAgent.instances[0], session.acpSessionId ?? '', asyncTurn)
  await first.sendPrompt(session.id, 'next')
  first.prepareQuit()
  expect(store.get().sessions[0].status).toBe('stopped')
  expect(statusesOf(session.id).at(-1)).toBe('stopped')
  expect(store.get().pendingPrompts).toContainEqual(
    expect.objectContaining({
      sessionId: session.id,
      text: CONTINUE_PROMPT,
      status: 'dispatched'
    })
  )
  const resumed = newManager()
  const idle = status(session.id, 'idle')
  await resumed.resumeAfterLaunch()
  await idle
  const items = await resumed.openSession(session.id)
  expect(items.filter((item) => item.kind === 'user')).toMatchObject([
    text(CONTINUE_PROMPT),
    text('next')
  ])
})

function reportGoal(agent: ControlledAgent, sessionId: string, goal: unknown): void {
  agent.emit('update', {
    sessionId,
    update: { sessionUpdate: 'session_info_update', _meta: { jetbrains: { air: { goal } } } }
  })
}

function latestAgent(): ControlledAgent {
  const agent = ControlledAgent.instances.at(-1)
  if (!agent) throw new Error('No agent was started')
  return agent
}

function queuedTexts(): string[] {
  return store
    .get()
    .pendingPrompts.filter((prompt) => prompt.status === 'queued')
    .map((prompt) => prompt.text)
}

it('usage and goal updates reach the renderer as a session patch, not a whole-state event', async () => {
  const manager = newManager()
  const { session } = await manager.createTask({ projectId, title: 'Patch', agent: 'codex' })
  onState((state) => emit({ type: 'state', state }))
  emit({ type: 'state', state: store.get() })
  await manager.sendPrompt(session.id, 'HOLD')
  const agent = latestAgent()
  const rootId = session.acpSessionId ?? ''
  const before = events.length
  agent.emit('update', {
    sessionId: rootId,
    update: { sessionUpdate: 'usage_update', used: 5000, size: 200000 }
  })
  reportGoal(agent, rootId, { objective: 'Ship it', status: 'active' })
  expect(events.slice(before)).toEqual([
    {
      type: 'session-patch',
      sessionId: session.id,
      patch: { context: { used: 5000, size: 200000 } }
    },
    {
      type: 'session-patch',
      sessionId: session.id,
      patch: { goal: { objective: 'Ship it', status: 'active', confirmed: true } }
    }
  ])
  expect(useMoly.getState().state?.sessions[0]).toMatchObject({
    context: { used: 5000, size: 200000 },
    goal: { objective: 'Ship it', confirmed: true }
  })
  expect(store.get().sessions[0].goal).toMatchObject({ objective: 'Ship it' })
})

it('goal snapshots from the agent set, update and clear the stored goal', async () => {
  const manager = newManager()
  const { session } = await manager.createTask({ projectId, title: 'Goal', agent: 'codex' })
  const agent = ControlledAgent.instances[0]
  const rootId = session.acpSessionId ?? ''
  const goal = (): unknown => store.get().sessions[0].goal
  expect(goal()).toBeNull()
  reportGoal(agent, rootId, { objective: 'Ship it', status: 'active', tokensUsed: 10 })
  expect(goal()).toEqual({
    objective: 'Ship it',
    status: 'active',
    tokensUsed: 10,
    confirmed: true
  })
  reportGoal(agent, 'child:opaque', { objective: 'Other', status: 'active' })
  agent.emit('update', {
    sessionId: rootId,
    update: {
      sessionUpdate: 'session_info_update',
      _meta: { jetbrains: { air: { loadReplayEnd: true } } }
    }
  })
  expect(goal()).toMatchObject({ objective: 'Ship it' })
  reportGoal(agent, rootId, { objective: 'Ship it', status: 'paused', tokensUsed: 20 })
  expect(goal()).toMatchObject({ status: 'paused', tokensUsed: 20, confirmed: true })
  reportGoal(agent, rootId, null)
  expect(goal()).toBeNull()
})

it("Set and Claude's Remove go through the queue as /goal prompts", async () => {
  const manager = newManager()
  const { session } = await manager.createTask({ projectId, title: 'Goal queue', agent: 'claude' })
  await manager.sendPrompt(session.id, 'HOLD')
  expect(await manager.controlGoal(session.id, { type: 'set', objective: ' Ship it ' })).toEqual({
    queued: true
  })
  await manager.controlGoal(session.id, { type: 'clear' })
  expect(queuedTexts()).toEqual(['/goal Ship it', '/goal clear'])
})

it("Codex's Pause and Resume are queued /goal prompts and its Remove is the clear RPC", async () => {
  const manager = newManager()
  const { session } = await manager.createTask({ projectId, title: 'Goal codex', agent: 'codex' })
  await manager.sendPrompt(session.id, 'HOLD')
  const ext = vi.spyOn(AcpSession.prototype, 'ext')
  await manager.controlGoal(session.id, { type: 'pause' })
  await manager.controlGoal(session.id, { type: 'resume' })
  expect(queuedTexts()).toEqual(['/goal pause', '/goal resume'])
  expect(ext).not.toHaveBeenCalled()
  await manager.controlGoal(session.id, { type: 'clear' })
  expect(ext).toHaveBeenCalledExactlyOnceWith('_session/goal', {
    sessionId: session.acpSessionId,
    action: 'clear'
  })
  expect(queuedTexts()).toEqual(['/goal pause', '/goal resume'])
})

it("Codex's Remove keeps the another-agent warning of its task", async () => {
  const manager = newManager()
  const { task, session } = await manager.createTask({
    projectId,
    title: 'Goal busy',
    agent: 'codex'
  })
  expect(await manager.controlGoal(session.id, { type: 'clear' })).toEqual({})
  const other = await manager.createSession(task.id, 'claude')
  await manager.sendPrompt(other.session.id, 'HOLD')
  expect(await manager.controlGoal(session.id, { type: 'clear' })).toEqual({
    warning: 'another-agent-active'
  })
})

it('goal actions that cannot work fail with a message and queue nothing', async () => {
  const manager = newManager()
  const codex = await manager.createTask({ projectId, title: 'Goal refused', agent: 'codex' })
  vi.spyOn(AcpSession.prototype, 'ext').mockRejectedValueOnce(new Error('Transport'))
  await expect(manager.controlGoal(codex.session.id, { type: 'clear' })).rejects.toMatchObject({
    message: t('errors.goalClearFailed'),
    cause: new Error('Transport')
  })
  const claude = await manager.createTask({ projectId, title: 'Goal claude', agent: 'claude' })
  await expect(manager.controlGoal(claude.session.id, { type: 'pause' })).rejects.toThrow(
    t('errors.goalUnsupported')
  )
  for (const objective of ['clear', 'Pause', ' resume']) {
    await expect(
      manager.controlGoal(claude.session.id, { type: 'set', objective })
    ).rejects.toThrow(t('errors.goalReserved', { objective: objective.trim() }))
  }
  expect(store.get().pendingPrompts).toEqual([])
})

it('a goal kept across a relaunch or an adapter restart is unconfirmed until the agent reports it', async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  store.update((draft) => {
    draft.settings.idleReaperMinutes = 1
  })
  const first = newManager()
  const { session } = await first.createTask({ projectId, title: 'Goal reload', agent: 'claude' })
  const rootId = session.acpSessionId ?? ''
  const snapshot = { objective: 'Ship it', status: 'active', iterations: 2 }
  reportGoal(ControlledAgent.instances[0], rootId, snapshot)
  await vi.advanceTimersByTimeAsync(60_000)
  await first.openSession(session.id)
  expect(store.get().sessions[0].goal).toMatchObject({ objective: 'Ship it', confirmed: false })
  reportGoal(latestAgent(), rootId, snapshot)
  expect(store.get().sessions[0].goal?.confirmed).toBe(true)

  first.prepareQuit()
  await store.flush()
  openStore()
  expect(store.get().sessions[0].goal).toMatchObject({ objective: 'Ship it', confirmed: false })
  await newManager().openSession(session.id)
  expect(store.get().sessions[0].goal?.confirmed).toBe(false)
  reportGoal(latestAgent(), rootId, snapshot)
  expect(store.get().sessions[0].goal?.confirmed).toBe(true)
})

it("createSession stores the first claude account of the project's resolved identity", async () => {
  await addClaudeAccount('c1')
  await addClaudeAccount('c2')
  store.update((draft) => {
    draft.spaces[0].identity.claudeAccountIds = ['c1']
    draft.projects[0].overrides.claudeAccountIds = ['c2', 'c1']
  })
  const manager = newManager()
  const { task, session: codex } = await manager.createTask({
    projectId,
    title: 'Accounts',
    agent: 'codex'
  })
  const { session } = await manager.createSession(task.id, 'claude')
  expect(codex.accountId).toBeNull()
  expect(session.accountId).toBe('c2')
  expect(store.get().sessions.map(({ accountId }) => accountId)).toEqual([null, 'c2'])
})

it('a Grok session from New session on "defaults" starts under the project\'s resolved Grok account', async () => {
  store.update((draft) => {
    for (const id of ['g1', 'g2']) {
      draft.aiAccounts.push({
        id,
        vendor: 'grok',
        label: id,
        configDir: join(root, 'accounts', 'grok', id),
        email: null,
        createdAt: new Date().toISOString()
      })
    }
    draft.spaces[0].identity.grokAccountId = 'g1'
    draft.projects[0].overrides.grokAccountId = 'g2'
  })
  const manager = newManager()
  const { task } = await manager.createTask({ projectId, title: 'Grok', agent: 'claude' })
  const { session } = await manager.createSession(task.id, 'grok', { accountId: null })
  expect(session.accountId).toBe('g2')
  expect(store.get().sessions.find(({ id }) => id === session.id)?.accountId).toBe('g2')
})

it('the adapter process gets CLAUDE_CONFIG_DIR of its account', async () => {
  const configDir = await addClaudeAccount('c1')
  store.update((draft) => {
    draft.spaces[0].identity.claudeAccountIds = ['c1']
  })
  const manager = newManager()
  const { session } = await manager.createTask({ projectId, title: 'Account', agent: 'claude' })
  expect(await reply(manager, session.id, 'ENV CLAUDE_CONFIG_DIR')).toBe(
    `env:CLAUDE_CONFIG_DIR=${configDir}`
  )
  expect(manager.identity(session.id)?.ai).toEqual({
    vendor: 'claude',
    accountId: 'c1',
    label: 'c1',
    email: 'c1@x.test'
  })
})

it('a default-login session reports CLAUDE_CONFIG_DIR unset although launchDeps.baseEnv has one', async () => {
  const manager = newManager({
    launchDeps: launchDeps({ baseEnv: { ...gitEnv, CLAUDE_CONFIG_DIR: '/elsewhere/profile' } })
  })
  const { session } = await manager.createTask({ projectId, title: 'Default', agent: 'claude' })
  expect(session.accountId).toBeNull()
  expect(await reply(manager, session.id, 'ENV CLAUDE_CONFIG_DIR')).toBe(
    'env:CLAUDE_CONFIG_DIR=unset'
  )
})

it('after the idle reaper, the reloaded process gets the same account env and mcpServers', async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  const configDir = await addClaudeAccount('c1')
  store.update((draft) => {
    draft.settings.idleReaperMinutes = 1
    draft.spaces[0].identity.claudeAccountIds = ['c1']
    withSpaceMcpServers(draft, [httpServer('linear', true)])
  })
  const spawn = vi.spyOn(AcpSession, 'spawn')
  const manager = newManager({ launchDeps: launchDeps({ readSecret: async () => 'tok-1' }) })
  const { session } = await manager.createTask({ projectId, title: 'Reap', agent: 'claude' })
  const echoes = async (): Promise<string[]> => [
    await reply(manager, session.id, 'ENV CLAUDE_CONFIG_DIR'),
    await reply(manager, session.id, 'MCP')
  ]
  const expected = [`env:CLAUDE_CONFIG_DIR=${configDir}`, 'mcp:linear']
  expect(await echoes()).toEqual(expected)

  await vi.advanceTimersByTimeAsync(60_000)
  expect(spawn).toHaveBeenCalledTimes(1)
  expect(await echoes()).toEqual(expected)
  expect(spawn).toHaveBeenCalledTimes(2)
  const [first, second] = spawn.mock.calls.map(([options]) => options.baseEnv)
  expect(second).toEqual(first)
})

it('a blocked launch (MCP name collision) sets status "error" with its message and spawns no process', async () => {
  store.update((draft) => {
    withSpaceMcpServers(draft, [httpServer('linear', true)])
  })
  const file = join(root, 'account', '.claude.json')
  const spawn = vi.spyOn(AcpSession, 'spawn')
  const manager = newManager({
    launchDeps: launchDeps({
      readSecret: async () => 'tok-1',
      readAccountConfig: async () => ({ file, names: ['linear'] })
    })
  })
  const { session } = await manager.createTask({ projectId, title: 'Blocked', agent: 'claude' })
  const message = t('errors.mcp.nameCollision', { name: 'linear', file })
  expect(session.status).toBe('error')
  expect(useMoly.getState().errors[session.id]).toBe(message)
  expect(spawn).not.toHaveBeenCalled()
  expect(manager.identity(session.id)).toBeNull()
})

it('a skipped server posts the notice "linear: secret missing in Keychain — server not started"', async () => {
  store.update((draft) => {
    withSpaceMcpServers(draft, [httpServer('linear', true), httpServer('sentry', false)])
  })
  const manager = newManager()
  const { session } = await manager.createTask({ projectId, title: 'Skipped', agent: 'claude' })
  expect(await manager.openSession(session.id)).toContainEqual(
    expect.objectContaining({
      kind: 'notice',
      text: 'linear: secret missing in Keychain — server not started'
    })
  )
  expect(await reply(manager, session.id, 'MCP')).toBe('mcp:sentry')
})

it('two sessions of one account starting together prepare one after the other, and the second does not provision', async () => {
  await addClaudeAccount('c1')
  store.update((draft) => {
    draft.spaces[0].identity.claudeAccountIds = ['c1']
  })
  const first = newManager()
  const { session: a } = await first.createTask({ projectId, title: 'One', agent: 'claude' })
  const { session: b } = await first.createTask({ projectId, title: 'Two', agent: 'claude' })
  await first.shutdown()
  launchLog.length = 0

  const provisioning = Promise.withResolvers<void>()
  const release = Promise.withResolvers<void>()
  const second = newManager({
    launchDeps: launchDeps({
      provision: async (account) => {
        launchLog.push(`provision ${account.id}`)
        provisioning.resolve()
        await release.promise
      }
    })
  })
  const opened = Promise.all([second.openSession(a.id), second.openSession(b.id)])
  await provisioning.promise
  release.resolve()
  await opened
  expect([
    [`enter ${a.id}`, 'provision c1', `exit ${a.id}`, `enter ${b.id}`, `exit ${b.id}`],
    [`enter ${b.id}`, 'provision c1', `exit ${b.id}`, `enter ${a.id}`, `exit ${a.id}`]
  ]).toContainEqual(launchLog)
})

it('changing the space commit email marks the live session stale; restartSession relaunches with the new email and clears stale', async () => {
  store.update((draft) => {
    draft.spaces[0].identity.commitEmail = 'old@x.test'
  })
  const spawn = vi.spyOn(AcpSession, 'spawn')
  const manager = newManager({ launchDeps: launchDeps() })
  const { session } = await manager.createTask({ projectId, title: 'Stale', agent: 'claude' })
  expect(manager.identity(session.id)).toMatchObject({
    acpSessionId: session.acpSessionId,
    stale: false
  })

  manager.refreshIdentities()
  expect(identityEvents(session.id)).toHaveLength(1)
  store.update((draft) => {
    draft.spaces[0].identity.commitEmail = 'new@x.test'
  })
  manager.refreshIdentities()
  expect(identityEvents(session.id).at(-1)).toMatchObject({
    stale: true
  })
  expect(manager.identity(session.id)?.stale).toBe(true)

  const restarted = waitFor(
    (event): event is IdentityEvent =>
      event.type === 'session-identity' && event.sessionId === session.id && !event.identity.stale
  )
  await manager.restartSession(session.id)
  expect((await restarted).identity).toMatchObject({ stale: false })
  expect(manager.identity(session.id)).toMatchObject({ stale: false })
  expect(spawn).toHaveBeenCalledTimes(2)
  expect(Object.values(spawn.mock.lastCall?.[0].baseEnv ?? {})).toContain('new@x.test')
  expect(store.get().sessions[0].acpSessionId).toBe(session.acpSessionId)
  expect(await reply(manager, session.id, 'hi')).toBe('echo: hi')
})

const shellTask: AirUpdate = {
  sessionUpdate: 'async_task_spawned',
  asyncTaskId: 'shell-1',
  name: 'npm test',
  taskType: 'shell',
  canStop: true
}

it.each<[string, (agent: ControlledAgent, rootId: string) => Promise<void>]>([
  [
    'a helper it spawned asks for permission',
    async (agent, rootId) => {
      spawnHelper(agent, rootId, 'child:1', 'Reviewer')
      const asked = permissionAsked()
      void agent.askPermission('child:1')
      await asked
    }
  ],
  [
    'a background task it started',
    async (agent, rootId) => {
      background(agent, rootId, shellTask)
    }
  ]
])('Quit after %s respects permission waits on restart', async (label, trigger) => {
  const first = newManager()
  const { session } = await first.createTask({
    projectId,
    title: 'Helper receipt',
    agent: 'claude'
  })
  await first.setPolicy(session.id, 'ask')
  const gate = ControlledAgent.hold('prompt')
  await first.sendPrompt(session.id, 'Original prompt')
  await gate.reached.promise
  const agent = ControlledAgent.instances[0]
  await trigger(agent, session.acpSessionId ?? '')
  first.prepareQuit()
  expect(store.get().pendingPrompts).toMatchObject(
    label.includes('permission') ? [] : [{ text: 'Original prompt', status: 'dispatched' }]
  )
  const prompt = vi.spyOn(AcpSession.prototype, 'prompt')
  const resumed = newManager()
  if (label.includes('permission')) {
    await resumed.resumeAfterLaunch()
    expect(prompt).not.toHaveBeenCalled()
    expect(store.get().sessions[0].continuationBlocked).toBe(false)
  } else {
    const idle = status(session.id, 'idle')
    await resumed.resumeAfterLaunch()
    await idle
    expect(prompt.mock.calls.map(([parts, images]) => [promptText(parts), images])).toEqual([
      [CONTINUE_PROMPT, []]
    ])
  }
})

it('Quit requeues a prompt when only work from before it reports', async () => {
  const first = newManager()
  const { session } = await first.createTask({ projectId, title: 'Earlier work', agent: 'claude' })
  const agent = ControlledAgent.instances[0]
  const rootId = session.acpSessionId ?? ''
  background(agent, rootId, shellTask)
  spawnHelper(agent, rootId, 'child:old', 'Reviewer')
  const gate = ControlledAgent.hold('prompt')
  await first.sendPrompt(session.id, 'Original prompt')
  await gate.reached.promise
  background(agent, rootId, {
    sessionUpdate: 'async_task_state_update',
    asyncTaskId: 'shell-1',
    state: 'completed'
  })
  agent.emit('update', {
    sessionId: 'child:old',
    update: { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: 'Working' } }
  })
  first.prepareQuit()
  expect(store.get().pendingPrompts).toMatchObject([{ text: 'Original prompt', status: 'queued' }])
  const prompt = vi.spyOn(AcpSession.prototype, 'prompt')
  const resumed = newManager()
  const idle = status(session.id, 'idle')
  await resumed.resumeAfterLaunch()
  await idle
  expect(prompt.mock.calls.map(([parts, images]) => [promptText(parts), images])).toEqual([
    ['Original prompt', []]
  ])
})

it('a persisted prompt stays accepted in the composer when adapter startup fails', async () => {
  const manager = newManager()
  const { session } = await manager.createTask({ projectId, title: 'Accepted', agent: 'claude' })
  latestAgent().emit('exit', 1, new Error('exited'))
  vi.spyOn(AcpSession.prototype, 'initialize').mockRejectedValue(new Error('start failed'))
  vi.stubGlobal('window', { moly: { sendPrompt: manager.sendPrompt.bind(manager) } })
  const { submitPrompt } = await import('../../src/renderer/src/store')
  await expect(submitPrompt(session.id, 'once', null)).resolves.toBeUndefined()
  expect(queuedTexts()).toEqual(['once'])
  expect(useMoly.getState().drafts[session.id]).toBeUndefined()
  expect(useMoly.getState().errors[session.id]).toBe('start failed')
})

it.each([
  'initialize',
  'session/new',
  'session/load',
  'session/set_config_option',
  'session/set_config_option/mode'
])('startup deadline releases the queue when %s hangs', async (method) => {
  const manager = newManager()
  const { session } = await manager.createTask({ projectId, title: 'Deadline', agent: 'claude' })
  await manager.setOption(session.id, 'effort', 'high')
  latestAgent().emit('exit', 1, new Error('exited'))
  if (method === 'session/new')
    store.update((draft) => {
      draft.sessions[0].acpSessionId = null
    })
  vi.useFakeTimers()
  const gate = ControlledAgent.hold(method)
  const opening = manager.openSession(session.id)
  const result = opening.catch((error: unknown) => error)
  await gate.reached.promise
  const dispose = vi.spyOn(latestAgent(), 'dispose')
  await vi.advanceTimersByTimeAsync(2 * 60_000)
  expect(dispose).toHaveBeenCalled()
  expect(await result).toEqual(
    new Error(t('errors.agentStartTimeout', { agent: 'claude', minutes: 2 }))
  )
  expect(store.get().sessions[0].status).toBe('error')
  await manager.openSession(session.id)
})

it('a failed final space save rolls sessions back', async () => {
  const manager = newManager()
  await manager.createTask({ projectId, title: 'Rollback', agent: 'claude' })
  const update = store.update.bind(store)
  vi.spyOn(store, 'update').mockImplementation((mutate) => {
    const draft = store.get()
    mutate(draft)
    if (draft.spaces[0].permissionPolicy === 'ask') throw new Error('space save failed')
    return update(mutate)
  })
  await expect(manager.setSpacePolicy(store.get().spaces[0].id, 'ask')).rejects.toThrow(
    'space save failed'
  )
  expect(store.get().sessions[0].policy).toBe('full')
})

it('a refused policy change cannot roll back a concurrent change made meanwhile', async () => {
  const manager = newManager()
  const { task } = await manager.createTask({ projectId, title: 'Serialize', agent: 'claude' })
  await manager.createSession(task.id, 'claude')
  const reached = Promise.withResolvers<void>()
  const release = Promise.withResolvers<void>()
  vi.spyOn(ControlledAgent.instances[1], 'setConfigOption').mockImplementationOnce(async () => {
    reached.resolve()
    await release.promise
    throw new Error('refused')
  })
  const space = store.get().spaces[0].id
  const first = manager.setSpacePolicy(space, 'ask').catch((error: unknown) => error)
  const second = manager.setSpacePolicy(space, 'ask')
  await reached.promise
  release.resolve()
  expect(await first).toEqual(new Error(t('errors.spacePolicyRefused', { message: 'refused' })))
  await second
  expect(store.get().spaces[0].permissionPolicy).toBe('ask')
  expect(store.get().sessions.map(({ policy }) => policy)).toEqual(['ask', 'ask'])
})

it('effort choices publish immediately and disappear on adapter exit', async () => {
  const manager = newManager()
  const { session } = await manager.createTask({ projectId, title: 'Options', agent: 'claude' })
  const options = manager
    .getOptions(session.id)
    .map((option) =>
      option.id === 'effort' && option.type === 'select'
        ? { ...option, currentValue: 'high' }
        : option
    )
  latestAgent().emit('update', {
    sessionId: session.acpSessionId ?? '',
    update: { sessionUpdate: 'config_option_update', configOptions: options }
  })
  expect(useMoly.getState().options[session.id]).toEqual(options)
  latestAgent().emit('exit', 1, new Error('exited'))
  expect(useMoly.getState().options[session.id]).toEqual([])
})

it('goal counters stay in memory until a durability boundary', async () => {
  const manager = newManager()
  const { session } = await manager.createTask({ projectId, title: 'Counters', agent: 'claude' })
  const write = vi.spyOn(store, 'update')
  reportGoal(latestAgent(), session.acpSessionId ?? '', {
    objective: 'Ship',
    status: 'active',
    tokensUsed: 10
  })
  expect(store.get().sessions[0].goal?.tokensUsed).toBe(10)
  expect(write).not.toHaveBeenCalled()
  manager.prepareQuit()
  await store.flush()
  expect((await savedState()).sessions[0].goal?.tokensUsed).toBe(10)
})

it('shutdown waits for every adapter disposal even when saving fails', async () => {
  const manager = newManager()
  const { task } = await manager.createTask({ projectId, title: 'Shutdown', agent: 'claude' })
  await manager.createSession(task.id, 'claude')
  const first = Promise.withResolvers<void>()
  const second = Promise.withResolvers<void>()
  vi.spyOn(ControlledAgent.instances[0], 'dispose').mockReturnValue(first.promise)
  vi.spyOn(ControlledAgent.instances[1], 'dispose').mockReturnValue(second.promise)
  vi.spyOn(store, 'update').mockImplementationOnce(() => {
    throw new Error('disk full')
  })
  let done = false
  const closing = manager.shutdown().finally(() => {
    done = true
  })
  await Promise.resolve()
  expect(done).toBe(false)
  first.resolve()
  await Promise.resolve()
  expect(done).toBe(false)
  second.resolve()
  expect(await closing).toEqual({ stateError: new Error('disk full'), stopError: undefined })
  expect(done).toBe(true)
})

it('a failed policy save cannot roll back a later concurrent change', async () => {
  const manager = newManager()
  await manager.createTask({ projectId, title: 'Concurrent rollback', agent: 'claude' })
  const update = store.update.bind(store)
  let failSave = true
  vi.spyOn(store, 'update').mockImplementation((mutate) => {
    const draft = store.get()
    mutate(draft)
    if (failSave && draft.spaces[0].permissionPolicy === 'ask') {
      failSave = false
      throw new Error('space save failed')
    }
    return update(mutate)
  })
  const gate = ControlledAgent.hold('session/set_config_option')
  const first = manager.setSpacePolicy(store.get().spaces[0].id, 'ask')
  const firstResult = first.catch((error: unknown) => error)
  await gate.reached.promise
  const second = manager.setSpacePolicy(store.get().spaces[0].id, 'ask')
  gate.release.resolve()
  await firstResult
  await second
  expect(store.get().spaces[0].permissionPolicy).toBe('ask')
  expect(store.get().sessions[0].policy).toBe('ask')
})

it('an enqueue failure restores the composer draft and accepts no prompt', async () => {
  const manager = newManager()
  const { session } = await manager.createTask({ projectId, title: 'Enqueue', agent: 'claude' })
  vi.spyOn(store, 'update').mockImplementationOnce(() => {
    throw new Error('disk full')
  })
  vi.stubGlobal('window', { moly: { sendPrompt: manager.sendPrompt.bind(manager) } })
  const { submitPrompt } = await import('../../src/renderer/src/store')
  await expect(submitPrompt(session.id, 'retry', null)).rejects.toThrow('disk full')
  expect(queuedTexts()).toEqual([])
  expect(useMoly.getState().drafts[session.id]).toBe('retry')
})

it('reaping clears renderer choices without another selection', async () => {
  const manager = newManager()
  vi.useFakeTimers()
  const { session } = await manager.createTask({
    projectId,
    title: 'Reap options',
    agent: 'claude'
  })
  expect(useMoly.getState().options[session.id].length).toBeGreaterThan(0)
  await vi.advanceTimersByTimeAsync(15 * 60_000)
  expect(useMoly.getState().options[session.id]).toEqual([])
})

it('a start cut off by the deadline returns only after its load has unwound', async () => {
  const manager = newManager()
  const { session } = await manager.createTask({ projectId, title: 'Unwind', agent: 'claude' })
  latestAgent().emit('exit', 1, new Error('exited'))
  vi.useFakeTimers()
  const gate = ControlledAgent.hold('session/load')
  let settled = false
  const opening = manager.openSession(session.id).finally(() => {
    settled = true
  })
  const result = expect(opening).rejects.toThrow(
    t('errors.agentStartTimeout', { agent: 'claude', minutes: 2 })
  )
  await gate.reached.promise
  const exited = Promise.withResolvers<void>()
  vi.spyOn(latestAgent(), 'dispose').mockReturnValue(exited.promise)
  try {
    await vi.advanceTimersByTimeAsync(2 * 60_000)
    expect(settled).toBe(false)
    gate.release.reject(new Error('exited'))
    await result
    expect(store.get().sessions[0].status).toBe('error')
  } finally {
    exited.resolve()
  }
})

it('a termination failure outside Quit shows on the session and does not fail Quit when its retry succeeds', async () => {
  const manager = newManager()
  const { session } = await manager.createTask({
    projectId,
    title: 'Exit failure',
    agent: 'claude'
  })
  vi.spyOn(latestAgent(), 'dispose').mockRejectedValueOnce(
    new ProcessGroupTerminationError('group still alive')
  )
  latestAgent().emit('exit', 1, new Error('exited'))
  await Promise.resolve()
  expect(store.get().sessions[0].status).toBe('error')
  expect(useMoly.getState().errors[session.id]).toBe('group still alive')
  expect((await manager.shutdown()).stopError).toBeUndefined()
})

it('shutdown returns both save and termination failures', async () => {
  const manager = newManager()
  await manager.createTask({ projectId, title: 'Shutdown failures', agent: 'claude' })
  const stopError = new ProcessGroupTerminationError('group still alive')
  const stateError = new Error('disk full')
  vi.spyOn(latestAgent(), 'dispose').mockRejectedValue(stopError)
  vi.spyOn(store, 'update').mockImplementationOnce(() => {
    throw stateError
  })
  expect(await manager.shutdown()).toEqual({ stateError, stopError })
})

it('adopts an existing worktree without git writes and forgets it without deleting its folder', async () => {
  const repo = join(root, 'repo')
  const path = join(root, 'outside')
  await git(repo, 'worktree', 'add', '-b', 'outside', path)
  const worktreePath = await realpath(path)
  await writeFile(join(path, 'README.md'), 'unfinished')
  await git(repo, 'remote', 'add', 'origin', '/unreachable')
  const index = await readFile(join(repo, '.git/worktrees/outside/index'))
  const head = await runGit(gitEnv, repo, 'rev-parse', 'HEAD')
  const manager = newManager()
  const source = { kind: 'worktree' as const, branch: 'outside', worktreePath }
  expect(await manager.listTaskSources(projectId)).toContainEqual(source)
  const { task, session } = await manager.adoptTask({
    projectId,
    title: 'Outside',
    agent: 'claude',
    source
  })
  expect(task).toMatchObject({ adopted: true, branch: 'outside', worktreePath, baseRef: head })
  expect(await readFile(join(repo, '.git/worktrees/outside/index'))).toEqual(index)
  expect(await readFile(join(path, 'README.md'), 'utf8')).toBe('unfinished')
  expect(await manager.listTaskSources(projectId)).not.toContainEqual(source)
  await manager.enqueue(session.id, { origin: 'message', text: 'note', startsTurn: false })
  const removed = vi.fn()
  manager.onTaskRemoved(removed)
  store.update((draft) => {
    draft.settings.expandedPreviousSessions = [task.id, 'other-task']
  })
  await manager.removeTask(task.id)
  expect(store.get().settings.expandedPreviousSessions).toEqual(['other-task'])
  expect(removed).toHaveBeenCalledWith(task.id)
  expect(store.get().pendingPrompts).toEqual([])
  expect(store.get().tasks).toEqual([])
  expect(store.get().sessions).toEqual([])
  expect(existsSync(path)).toBe(true)
  expect(await runGit(gitEnv, repo, 'rev-parse', 'refs/heads/outside')).toBe(head)
})

it('lists only unowned attached worktrees and branches without a worktree', async () => {
  const repo = join(root, 'repo')
  const manager = newManager()
  const { task } = await manager.createTask({ projectId, title: 'Owned', agent: 'claude' })
  expect(task.adopted).toBe(false)
  await git(repo, 'worktree', 'add', '--detach', join(root, 'detached'))
  await git(repo, 'worktree', 'add', '-b', 'gone', join(root, 'gone'))
  await rm(join(root, 'gone'), { recursive: true })
  const locked = join(root, 'locked')
  await git(repo, 'worktree', 'add', '-b', 'locked', locked)
  await git(repo, 'worktree', 'lock', locked)
  await rm(locked, { recursive: true })
  await git(repo, 'branch', 'free')
  expect(await manager.listTaskSources(projectId)).toEqual([{ kind: 'branch', branch: 'free' }])
})

it('revalidates a stale worktree pick and serializes competing branch adoptions', async () => {
  const repo = join(root, 'repo')
  await git(repo, 'worktree', 'add', '-b', 'outside', join(root, 'outside'))
  const manager = newManager()
  const source = (await manager.listTaskSources(projectId))[0]
  await git(repo, 'worktree', 'remove', join(root, 'outside'))
  await expect(
    manager.adoptTask({ projectId, title: 'Stale', agent: 'claude', source })
  ).rejects.toThrow(t('errors.taskSourceUnavailable'))
  expect(store.get().tasks).toEqual([])
  const input = {
    projectId,
    title: 'Outside',
    agent: 'claude' as const,
    source: { kind: 'branch' as const, branch: 'outside' }
  }
  const results = await Promise.allSettled([manager.adoptTask(input), manager.adoptTask(input)])
  expect(results.map((result) => result.status).sort()).toEqual(['fulfilled', 'rejected'])
  expect(store.get().tasks).toHaveLength(1)
  const trees = await runGit(gitEnv, repo, 'worktree', 'list', '--porcelain')
  expect(trees.split('\n').filter((line) => line === 'branch refs/heads/outside')).toHaveLength(1)
})

it('refuses a changed branch or a foreign repository at a listed worktree path', async () => {
  const repo = join(root, 'repo')
  const path = join(root, 'outside')
  await git(repo, 'worktree', 'add', '-b', 'outside', path)
  const manager = newManager()
  const source = (await manager.listTaskSources(projectId))[0]
  await git(path, 'checkout', '-b', 'changed')
  await expect(
    manager.adoptTask({ projectId, title: 'Stale', agent: 'claude', source })
  ).rejects.toThrow(t('errors.taskSourceUnavailable'))
  await rm(path, { recursive: true })
  await git(root, 'init', '-b', 'outside', path)
  await expect(
    manager.adoptTask({ projectId, title: 'Foreign', agent: 'claude', source })
  ).rejects.toThrow(t('errors.taskSourceUnavailable'))
  expect(store.get().tasks).toEqual([])
})

it('forgets an adopted task without its repository or git credentials and refuses a second forget meanwhile', async () => {
  const repo = join(root, 'repo')
  await git(repo, 'branch', 'outside')
  let signedOut = false
  const manager = newManager({
    gitEnv: async () => {
      if (signedOut) throw new Error('Signed out')
      return gitEnv
    }
  })
  const { task } = await manager.adoptTask({
    projectId,
    title: 'Outside',
    agent: 'claude',
    source: { kind: 'branch', branch: 'outside' }
  })
  signedOut = true
  await rm(repo, { recursive: true, force: true })
  const forgetting = manager.removeTask(task.id)
  await expect(manager.removeTask(task.id)).rejects.toThrow(t('errors.taskForgetting'))
  await forgetting
  expect(store.get().tasks).toEqual([])
})

it('does not forget an adopted task while its agent is working', async () => {
  const repo = join(root, 'repo')
  await git(repo, 'branch', 'outside')
  const manager = newManager()
  const { task, session } = await manager.adoptTask({
    projectId,
    title: 'Outside',
    agent: 'claude',
    source: { kind: 'branch', branch: 'outside' }
  })
  store.update((draft) => {
    const row = draft.sessions.find((row) => row.id === session.id)
    if (row) row.status = 'running'
  })
  await expect(manager.removeTask(task.id)).rejects.toThrow(t('errors.taskRemovalBusy'))
  expect(store.get().tasks).toHaveLength(1)
})

it('an inform starts nothing and rides the next prompt', async () => {
  const manager = newManager()
  const { session } = await manager.createTask({ projectId, title: 'Inbox', agent: 'claude' })
  const note = t('comms.envelope', {
    label: 'Sender',
    id: 'sender',
    taskTitle: 'Work',
    text: 'note'
  })
  await manager.enqueue(session.id, { origin: 'message', text: note, startsTurn: false })
  expect(store.get().sessions[0].status).toBe('idle')
  expect(await reply(manager, session.id, 'hi')).toBe(`echo: ${note}\n\nhi`)
  const items = await manager.openSession(session.id)
  expect(items.find((item) => item.kind === 'user')).toMatchObject({
    content: [{ type: 'text', text: 'hi' }]
  })
  const replay = new Transcript(
    () => {},
    () => store.get().sessions[0].promptOrigins
  )
  replay.startReplay()
  replay.apply({
    sessionUpdate: 'user_message_chunk',
    content: { type: 'text', text: ControlledAgent.sent[0].text }
  })
  replay.endReplay()
  expect(replay.snapshot().filter((item) => item.kind === 'user')).toMatchObject([
    { content: [{ type: 'text', text: 'hi' }] }
  ])
  expect(store.get().pendingPrompts).toEqual([])
})

it('keeps Moly notices and continuation riders out of the operator prompt', async () => {
  const manager = newManager()
  const { session } = await manager.createTask({ projectId, title: 'Context', agent: 'claude' })
  manager.beforeTurn(() => ['Moly notice'])
  await manager.enqueue(session.id, {
    origin: 'continue',
    text: CONTINUE_PROMPT,
    startsTurn: false
  })
  await reply(manager, session.id, 'operator words')
  expect(ControlledAgent.sent.at(-1)?.text).toContain(
    `Moly notice\n\n${CONTINUE_PROMPT}\n\noperator words`
  )
  const items = await manager.openSession(session.id)
  expect(
    items.filter(
      (item) => item.kind === 'user' && !item.context && (!item.origin || item.origin === 'user')
    )
  ).toMatchObject([{ content: [{ type: 'text', text: 'operator words' }] }])
  expect(items.filter((item) => item.kind === 'user' && item.context === true)).toMatchObject([
    {
      content: [
        { type: 'text', text: 'Moly notice' },
        { type: 'text', text: CONTINUE_PROMPT }
      ]
    }
  ])
})

it('a wake starts when idle and after a held turn; a pause holds it until a user prompt', async () => {
  const manager = newManager()
  const { session } = await manager.createTask({ projectId, title: 'Wake', agent: 'claude' })
  let idle = status(session.id, 'idle')
  await manager.enqueue(session.id, { origin: 'message', text: 'ping', startsTurn: true })
  await idle
  await manager.sendPrompt(session.id, 'HOLD')
  await manager.enqueue(session.id, { origin: 'message', text: 'after', startsTurn: true })
  idle = status(session.id, 'idle')
  ControlledAgent.instances[0].release()
  await idle
  expect(lastAgentText(await manager.openSession(session.id))).toBe('echo: after')
  store.update((draft) => {
    draft.sessions[0].pausedUntil = '2099-01-01T00:00:00Z'
    draft.sessions[0].limitHit = {
      limitId: 'default:claude',
      at: '2030-01-01T00:00:00.000Z',
      window: 'fiveHour',
      resetsAt: '2099-01-01T00:00:00Z',
      estimated: false,
      error: 'Limit reached'
    }
  })
  await manager.enqueue(session.id, { origin: 'message', text: 'held', startsTurn: true })
  expect(store.get().pendingPrompts).toHaveLength(1)
  expect(await reply(manager, session.id, 'hi')).toBe('echo: held\n\nhi')
  expect(store.get().sessions[0].pausedUntil).toBeNull()
  expect(store.get().sessions[0].limitHit).toBeNull()
})

it('awaits turn-end handlers before dispatch and prepends fresh beforeTurn blocks only after new', async () => {
  const manager = newManager()
  const order: string[] = []
  manager.beforeTurn((_id, _origins, fresh) => {
    order.push(`turn fresh=${fresh}`)
    return ['rules']
  })
  const { session } = await manager.createTask({ projectId, title: 'Hooks', agent: 'claude' })
  const entered = Promise.withResolvers<void>()
  const release = Promise.withResolvers<void>()
  const ends: unknown[] = []
  const unsubscribe = manager.onTurnEnd(async (event) => {
    ends.push(event)
    entered.resolve()
    await release.promise
    order.push('ended')
  })
  await manager.sendPrompt(session.id, 'first')
  await entered.promise
  const next = manager.sendPrompt(session.id, 'second')
  unsubscribe()
  const idle = status(session.id, 'idle')
  release.resolve()
  await next
  await idle
  expect(lastAgentText(await manager.openSession(session.id))).toBe('echo: rules\n\nsecond')
  expect(ends[0]).toMatchObject({
    sessionId: session.id,
    origins: ['user'],
    stopReason: 'end_turn',
    error: null,
    finalMessage: 'echo: rules\n\nfirst'
  })
  await manager.restartSession(session.id)
  await reply(manager, session.id, 'loaded')
  expect(order).toEqual(['turn fresh=true', 'ended', 'turn fresh=false', 'turn fresh=false'])
})

it('waits for an ended turn to close its handlers, and not for a turn still running', async () => {
  const manager = newManager()
  const entered = Promise.withResolvers<void>()
  const release = Promise.withResolvers<void>()
  manager.onTurnEnd(async () => {
    entered.resolve()
    await release.promise
  })
  const { session } = await manager.createTask({ projectId, title: 'Closing', agent: 'claude' })
  await manager.sendPrompt(session.id, 'first')
  await entered.promise
  let closed = false
  const closing = manager.endedTurnsClosed(session.taskId).then(() => (closed = true))
  await new Promise((resolve) => setImmediate(resolve))
  expect(closed).toBe(false)
  release.resolve()
  await closing
  expect(store.get().sessions[0].status).toBe('idle')

  await manager.sendPrompt(session.id, 'HOLD')
  await manager.endedTurnsClosed(session.taskId)
  expect(store.get().sessions[0].status).toBe('running')
})

it.each(['cancel', 'delete'] as const)(
  'a prompt withdrawn (%s) during a start is not sent while turn-end handlers run',
  async (how) => {
    const first = newManager()
    const { session } = await first.createTask({ projectId, title: 'Withdraw', agent: 'claude' })
    first.prepareQuit()
    const gate = ControlledAgent.hold('initialize')
    const manager = newManager()
    const release = Promise.withResolvers<void>()
    manager.onTurnEnd(() => release.promise)
    const prompt = vi.spyOn(AcpSession.prototype, 'prompt')
    const sent = manager.sendPrompt(session.id, 'hi')
    await gate.reached.promise
    const withdrawn =
      how === 'cancel'
        ? manager.cancel(session.id)
        : manager.deletePrompt(session.id, store.get().pendingPrompts[0].id)
    gate.release.resolve()
    await sent
    expect(prompt).not.toHaveBeenCalled()
    release.resolve()
    await withdrawn
    expect(store.get().pendingPrompts).toEqual([])
  }
)

it('persists the inbox across quit and delivers each message once with continuation', async () => {
  const first = newManager()
  const { session } = await first.createTask({ projectId, title: 'Persist', agent: 'claude' })
  await first.sendPrompt(session.id, 'HOLD')
  await first.enqueue(session.id, { origin: 'message', text: 'note', startsTurn: false })
  await first.enqueue(session.id, { origin: 'message', text: 'ping', startsTurn: true })
  first.prepareQuit()
  await store.flush()
  openStore()
  const second = newManager()
  const idle = status(session.id, 'idle')
  await second.resumeAfterLaunch()
  await idle
  expect(lastAgentText(await second.openSession(session.id))).toBe(
    `echo: note\n\nping\n\n${CONTINUE_PROMPT}`
  )
  expect(store.get().pendingPrompts).toEqual([])
})

it('creates sessions with explicit account, model and effort', async () => {
  const manager = newManager()
  const { task } = await manager.createTask({ projectId, title: 'Role', agent: 'claude' })
  const { session } = await manager.createSession(task.id, 'claude', {
    accountId: null,
    spawnedBySessionId: 'parent',
    model: 'small',
    effort: 'high'
  })
  expect(session).toMatchObject({
    accountId: null,
    spawnedBySessionId: 'parent'
  })
  expect(await reply(manager, session.id, 'OPTIONS')).toBe('model=small effort=high')
})

it('stores requested effort under the agent option id and drops it on rejection', async () => {
  const manager = newManager()
  const { task } = await manager.createTask({ projectId, title: 'Effort', agent: 'claude' })
  const original = ControlledAgent.prototype.newSession
  vi.spyOn(ControlledAgent.prototype, 'newSession').mockImplementation(async function (
    this: ControlledAgent,
    ...args
  ) {
    const created = await original.apply(this, args)
    return {
      ...created,
      configOptions: created.configOptions.map((option) =>
        option.id === 'effort' ? { ...option, id: 'reasoning_effort' } : option
      )
    }
  })
  const { session } = await manager.createSession(task.id, 'claude', { effort: 'high' })
  expect(store.get().sessions.find((row) => row.id === session.id)?.options).toEqual({})
  expect(await manager.openSession(session.id)).toContainEqual(
    expect.objectContaining({
      kind: 'notice',
      text: t('errors.optionRejected', {
        option: 'reasoning_effort',
        value: 'high',
        message: 'Unknown option'
      })
    })
  )
})

it('reports prompt errors and idle adapter exits through turn-end handlers', async () => {
  const manager = newManager()
  const { session } = await manager.createTask({ projectId, title: 'Errors', agent: 'claude' })
  await reply(manager, session.id, 'previous')
  const ended = Promise.withResolvers<import('../../src/shared/types').TurnEnd>()
  const off = manager.onTurnEnd((event) => {
    ended.resolve(event)
  })
  const failed = status(session.id, 'error')
  await manager.sendPrompt(session.id, 'ERROR')
  await failed
  expect(await ended.promise).toMatchObject({
    origins: ['user'],
    stopReason: 'error',
    error: expect.any(Error),
    finalMessage: ''
  })
  off()
  const exited = Promise.withResolvers<import('../../src/shared/types').TurnEnd>()
  manager.onTurnEnd((event) => {
    exited.resolve(event)
  })
  ControlledAgent.instances[0].emit('exit', 1, new Error('Idle exit'))
  expect(await exited.promise).toMatchObject({
    sessionId: session.id,
    error: new Error('Idle exit')
  })
})

it('turn-end handlers can enqueue a wake without dispatching until they finish', async () => {
  const manager = newManager()
  const { session } = await manager.createTask({ projectId, title: 'Hook wake', agent: 'claude' })
  const off = manager.onTurnEnd(async () => {
    off()
    await manager.enqueue(session.id, { origin: 'message', text: 'followup', startsTurn: true })
  })
  expect(await reply(manager, session.id, 'hi')).toBe('echo: followup')
})

it('quit before receipt returns every bundled inbox entry to queued', async () => {
  const first = newManager()
  const { session } = await first.createTask({ projectId, title: 'Unreceived', agent: 'claude' })
  await first.enqueue(session.id, { origin: 'message', text: 'note', startsTurn: false })
  const gate = ControlledAgent.hold('prompt')
  await first.sendPrompt(session.id, 'hi')
  await gate.reached.promise
  first.prepareQuit()
  await store.flush()
  openStore()
  expect(store.get().pendingPrompts.map((entry) => entry.status)).toEqual(['queued', 'queued'])
  const second = newManager()
  const idle = status(session.id, 'idle')
  await second.resumeAfterLaunch()
  await idle
  expect(lastAgentText(await second.openSession(session.id))).toBe('echo: note\n\nhi')
  expect(store.get().pendingPrompts).toEqual([])
})

it('restart waits for disposal and reserves the terminating account', async () => {
  await addClaudeAccount('c1')
  store.update((draft) => {
    draft.spaces[0].identity.claudeAccountIds = ['c1']
  })
  const manager = newManager()
  const { session } = await manager.createTask({
    projectId,
    title: 'Ordered restart',
    agent: 'claude'
  })
  const gate = ControlledAgent.hold('dispose')
  const restarting = manager.restartSession(session.id)
  await gate.reached.promise
  try {
    await new Promise<void>((resolve) => setImmediate(resolve))
    expect(ControlledAgent.instances).toHaveLength(1)
    expect(useMoly.getState().steering[session.id]).toBe(false)
    expect(manager.isAccountInUse('c1')).toBe(true)
    const accounts = accountsOf(manager)
    await expect(accounts.remove('claude', 'c1')).rejects.toThrow(t('errors.accountInUse'))
  } finally {
    gate.release.resolve()
    await restarting
  }
  expect(ControlledAgent.instances).toHaveLength(2)
})

it('a failed disposal blocks its restart, and a later open starts a replacement', async () => {
  const manager = newManager()
  const { session } = await manager.createTask({
    projectId,
    title: 'Blocked restart',
    agent: 'claude'
  })
  const gate = ControlledAgent.hold('dispose')
  const restarting = manager.restartSession(session.id)
  const rejected = expect(restarting).rejects.toThrow('termination failed')
  await gate.reached.promise
  gate.release.reject(new Error('termination failed'))
  await rejected
  expect(ControlledAgent.instances).toHaveLength(1)
  await expect(manager.openSession(session.id)).resolves.toBeDefined()
  expect(ControlledAgent.instances).toHaveLength(2)
})

it('restart refuses live helpers without a root turn', async () => {
  const manager = newManager()
  const { session } = await manager.createTask({ projectId, title: 'Live helper', agent: 'claude' })
  background(latestAgent(), session.acpSessionId ?? '', {
    sessionUpdate: 'subagent_spawned',
    subagentSessionId: 'child',
    name: 'Helper',
    task: 'Check',
    capabilities: {}
  })
  await expect(manager.restartSession(session.id)).rejects.toThrow(t('errors.restartBusy'))
  expect(ControlledAgent.instances).toHaveLength(1)
})

it('a running-status write failure releases the turn and reports without persistence', async () => {
  const manager = newManager()
  const { session } = await manager.createTask({
    projectId,
    title: 'Status failure',
    agent: 'claude'
  })
  const update = store.update.bind(store)
  const write = vi.spyOn(store, 'update').mockImplementation((change) => {
    const draft = store.get()
    change(draft)
    if (draft.sessions[0].status !== 'idle') throw new Error('disk unavailable')
    return update(change)
  })
  await manager.sendPrompt(session.id, 'retry me').catch(() => undefined)
  try {
    expect(useMoly.getState().errors[session.id]).toContain('disk unavailable')
  } finally {
    write.mockRestore()
  }
  await promptUntilIdle(manager, session.id, 'next')
  expect(store.get().pendingPrompts).toEqual([])
})

it('a failed running-status write keeps the idle reaper armed', async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  store.update((draft) => {
    draft.settings.idleReaperMinutes = 1
  })
  const manager = newManager()
  const { session } = await manager.createTask({ projectId, title: 'Reap later', agent: 'claude' })
  const update = store.update.bind(store)
  const write = vi.spyOn(store, 'update').mockImplementation((change) => {
    const draft = store.get()
    change(draft)
    if (draft.sessions[0].status !== 'idle') throw new Error('disk unavailable')
    return update(change)
  })
  await manager.sendPrompt(session.id, 'retry me').catch(() => undefined)
  write.mockRestore()
  const dispose = vi.spyOn(latestAgent(), 'dispose')
  await vi.advanceTimersByTimeAsync(60_000)
  expect(dispose).toHaveBeenCalledTimes(1)
})

it('a start waiting for its account guard already reserves its accounts', async () => {
  const manager = newManager()
  const { task } = await manager.createTask({ projectId, title: 'Queued launch', agent: 'claude' })
  await addClaudeAccount('c1')
  store.update((draft) => {
    draft.spaces[0].identity.claudeAccountIds = ['c1']
  })
  const held = Promise.withResolvers<void>()
  const guarded = manager.withAccountGuard('c1', () => held.promise)
  const creating = manager.createSession(task.id, 'claude')
  await new Promise<void>((resolve) => setImmediate(resolve))
  try {
    expect(manager.isAccountInUse('c1')).toBe(true)
    await expect(accountsOf(manager).remove('claude', 'c1')).rejects.toThrow(
      t('errors.accountInUse')
    )
  } finally {
    held.resolve()
    await guarded
    await creating
  }
  expect(ControlledAgent.instances).toHaveLength(2)
})

it('launch preparation reserves accounts and releases them when preparation fails', async () => {
  await addClaudeAccount('c1')
  store.update((draft) => {
    draft.spaces[0].identity.claudeAccountIds = ['c1']
    draft.spaces[0].identity.githubAccountId = 'g1'
    draft.githubAccounts.push({
      id: 'g1',
      login: 'tester',
      ghConfigDir: root,
      createdAt: new Date().toISOString()
    })
  })
  const reached = Promise.withResolvers<void>()
  const release = Promise.withResolvers<void>()
  const manager = newManager({
    launchDeps: launchDeps({
      provision: async () => {
        reached.resolve()
        await release.promise
      }
    })
  })
  const creating = manager.createTask({ projectId, title: 'Reserved launch', agent: 'claude' })
  await reached.promise
  try {
    expect(manager.isAccountInUse('c1')).toBe(true)
    expect(manager.isAccountInUse('g1')).toBe(true)
    const accounts = accountsOf(manager)
    await expect(accounts.remove('claude', 'c1')).rejects.toThrow(t('errors.accountInUse'))
    await expect(accounts.remove('github', 'g1')).rejects.toThrow(t('errors.accountInUse'))
  } finally {
    release.reject(new Error('preparation failed'))
    await creating
  }
  expect(manager.isAccountInUse('c1')).toBe(false)
  expect(manager.isAccountInUse('g1')).toBe(false)
})

it('never publishes a task without its first session', async () => {
  const snapshots: ReturnType<StateStore['get']>[] = []
  onState((state) => {
    snapshots.push(state)
  })
  const manager = newManager()
  await manager.createTask({ projectId, title: 'Atomic task', agent: 'claude' })
  expect(snapshots.filter((state) => state.tasks.length && !state.sessions.length)).toEqual([])
})

it('a rejected first-session commit leaves no task and reports its worktree', async () => {
  const manager = newManager()
  const update = store.update.bind(store)
  vi.spyOn(store, 'update').mockImplementation((change) => {
    const draft = store.get()
    change(draft)
    if (draft.sessions.length) throw new Error('disk unavailable')
    return update(change)
  })
  await expect(
    manager.createTask({ projectId, title: 'Orphan tree', agent: 'claude' })
  ).rejects.toThrow('worktree')
  expect(store.get().tasks).toEqual([])
  expect(store.get().sessions).toEqual([])
})

it('a failed turn-end write reports in memory without an unhandled rejection', async () => {
  const manager = newManager()
  const { session } = await manager.createTask({ projectId, title: 'Turn save', agent: 'claude' })
  await manager.sendPrompt(session.id, 'HOLD')
  const write = vi.spyOn(store, 'update').mockImplementation(() => {
    throw new Error('disk unavailable')
  })
  const failed = status(session.id, 'error')
  latestAgent().release()
  try {
    expect((await failed).error).toContain('disk unavailable')
    await new Promise<void>((resolve) => setImmediate(resolve))
  } finally {
    write.mockRestore()
  }
})

it('a failed disposal can report in memory when the store is unavailable', async () => {
  const manager = newManager()
  const { session } = await manager.createTask({ projectId, title: 'Stop save', agent: 'claude' })
  const gate = ControlledAgent.hold('dispose')
  const restarting = manager.restartSession(session.id)
  const rejected = expect(restarting).rejects.toThrow('termination failed')
  await gate.reached.promise
  const write = vi.spyOn(store, 'update').mockImplementation(() => {
    throw new Error('disk unavailable')
  })
  try {
    gate.release.reject(new Error('termination failed'))
    await rejected
    expect(useMoly.getState().errors[session.id]).toContain('termination failed')
    expect(useMoly.getState().errors[session.id]).toContain('disk unavailable')
    await new Promise<void>((resolve) => setImmediate(resolve))
  } finally {
    write.mockRestore()
  }
})

it('detaches an exited adapter and ends its turn even when status persistence fails', async () => {
  const manager = newManager()
  const { session } = await manager.createTask({
    projectId,
    title: 'Exit failure',
    agent: 'claude'
  })
  const agent = latestAgent()
  const dispose = vi.spyOn(agent, 'dispose')
  const ended = Promise.withResolvers<void>()
  manager.onTurnEnd(() => ended.resolve())
  const write = vi.spyOn(store, 'update').mockImplementation(() => {
    throw new Error('disk unavailable')
  })
  try {
    expect(() => agent.emit('exit', 3, new Error('Agent process exited (code 3)'))).not.toThrow()
    await ended.promise
    await new Promise<void>((resolve) => setImmediate(resolve))
    expect(dispose).toHaveBeenCalledTimes(1)
    expect(useMoly.getState().errors[session.id]).toContain('disk unavailable')
    expect(events).toContainEqual({
      type: 'session-capabilities',
      sessionId: session.id,
      steering: false
    })
  } finally {
    write.mockRestore()
  }
  await promptUntilIdle(manager, session.id, 'next')
  expect(latestAgent()).not.toBe(agent)
})

it('serializes worktree adoption across projects of the same repository', async () => {
  const repo = join(root, 'repo')
  const linked = join(root, 'linked')
  const outside = join(root, 'outside')
  await git(repo, 'worktree', 'add', '-b', 'linked', linked)
  await git(repo, 'worktree', 'add', '-b', 'outside', outside)
  store.update((draft) => {
    draft.projects.push({ ...draft.projects[0], id: 'linked-project', repoPath: linked })
  })
  const manager = newManager()
  const source = {
    kind: 'worktree' as const,
    branch: 'outside',
    worktreePath: await realpath(outside)
  }
  const results = await Promise.allSettled(
    [projectId, 'linked-project'].map((id) =>
      manager.adoptTask({ projectId: id, title: 'Outside', agent: 'claude', source })
    )
  )
  expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1)
  expect(results.filter((result) => result.status === 'rejected')).toEqual([
    expect.objectContaining({ reason: new Error(t('errors.taskSourceUnavailable')) })
  ])
  expect(store.get().tasks).toHaveLength(1)
  await expect(
    manager.adoptTask({ projectId, title: 'Again', agent: 'claude', source })
  ).rejects.toThrow(t('errors.taskSourceUnavailable'))
})

it.each(['cancel', 'delete', 'idle exit'] as const)(
  'reports an empty final message after a previous reply on %s',
  async (how) => {
    const manager = newManager()
    const { session } = await manager.createTask({ projectId, title: 'Empty', agent: 'claude' })
    await reply(manager, session.id, 'previous')
    const ended = Promise.withResolvers<import('../../src/shared/types').TurnEnd>()
    manager.onTurnEnd((event) => {
      ended.resolve(event)
    })
    if (how === 'idle exit') {
      ControlledAgent.instances[0].emit('exit', 1, new Error('Idle exit'))
    } else {
      const gate = Promise.withResolvers<void>()
      const entered = Promise.withResolvers<void>()
      const holding = manager.transition(session.id, async () => {
        entered.resolve()
        await gate.promise
      })
      await entered.promise
      const sending = manager.sendPrompt(session.id, 'unsent')
      try {
        if (how === 'cancel') await manager.cancel(session.id)
        else await manager.deletePrompt(session.id, store.get().pendingPrompts[0].id)
      } finally {
        gate.resolve()
        await holding
        await sending
      }
    }
    expect((await ended.promise).finalMessage).toBe('')
  }
)

it.each(['restart', 'reap', 'relaunch'] as const)(
  'preserves fresh before the first turn across %s',
  async (how) => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    store.update((draft) => {
      draft.settings.idleReaperMinutes = 1
    })
    let manager = newManager()
    const { session } = await manager.createTask({ projectId, title: 'Fresh', agent: 'claude' })
    if (how === 'restart') await manager.restartSession(session.id)
    else if (how === 'reap') await vi.advanceTimersByTimeAsync(60_000)
    else {
      manager.prepareQuit()
      await store.flush()
      openStore()
      manager = newManager()
    }
    const rules = (_id: string, _origins: unknown, fresh: boolean): string[] =>
      fresh ? ['first-turn rules'] : []
    manager.beforeTurn(rules)
    expect(await reply(manager, session.id, 'first')).toBe('echo: first-turn rules\n\nfirst')
    manager.prepareQuit()
    await store.flush()
    openStore()
    manager = newManager()
    manager.beforeTurn(rules)
    expect(await reply(manager, session.id, 'second')).toBe('echo: second')
  }
)

it('returns to idle and keeps the prompt queued when paused between claim and dispatch', async () => {
  const manager = newManager()
  const { session } = await manager.createTask({ projectId, title: 'Pause', agent: 'claude' })
  const gate = Promise.withResolvers<void>()
  const entered = Promise.withResolvers<void>()
  const holding = manager.transition(session.id, async () => {
    entered.resolve()
    await gate.promise
  })
  await entered.promise
  const prompt = vi.spyOn(AcpSession.prototype, 'prompt')
  const sending = manager.sendPrompt(session.id, 'waiting')
  expect(store.get().sessions[0].status).toBe('running')
  store.update((draft) => {
    draft.sessions[0].pausedUntil = '2099-01-01T00:00:00Z'
  })
  gate.resolve()
  await holding
  await sending
  expect(store.get().sessions[0].status).toBe('idle')
  expect(store.get().pendingPrompts).toMatchObject([{ text: 'waiting', status: 'queued' }])
  expect(prompt).not.toHaveBeenCalled()
  store.update((draft) => {
    draft.sessions[0].pausedUntil = null
  })
  const idle = status(session.id, 'idle')
  await manager.whenIdle(session.id, async () => {})
  await idle
  expect(prompt.mock.calls.map(([parts, images]) => [promptText(parts), images])).toEqual([
    [withRules('waiting', 'pause'), []]
  ])
  expect(store.get().pendingPrompts).toEqual([])
})

it('a linked project cannot adopt another project checkout, including through a symlink', async () => {
  const repo = join(root, 'repo')
  const linked = join(root, 'linked')
  await git(repo, 'worktree', 'add', '-b', 'linked', linked)
  const alias = join(root, 'repo-alias')
  await linkFolder(repo, alias)
  store.update((state) => {
    const project = state.projects[0]
    project.repoPath = alias
    state.projects.push({ ...project, id: 'linked-project', repoPath: linked })
  })
  const manager = newManager()
  expect(await manager.listTaskSources('linked-project')).toEqual([])
  expect(await manager.listTaskSources(projectId)).toEqual([])
})

it('forwards live limit metadata and keeps a shared account running until every turn ends', async () => {
  const limits = {
    observeLiveEvent: vi.fn(),
    onExhausted: vi.fn(),
    setRunning: vi.fn()
  }
  const manager = newManager({ limits })
  const first = await manager.createTask({ projectId, title: 'limits', agent: 'claude' })
  const second = await manager.createSession(first.task.id, 'claude')
  await manager.sendPrompt(first.session.id, 'HOLD')
  await manager.sendPrompt(second.session.id, 'HOLD')
  const agent = ControlledAgent.instances[0]
  const session = store.get().sessions.find((s) => s.id === first.session.id)
  const meta = {
    '_claude/rateLimit': {
      status: 'allowed_warning',
      rateLimitType: 'five_hour',
      resetsAt: 1794284400,
      unifiedWindows: {
        five_hour: { utilization: 0.985, resetsAt: 1794284400, status: 'allowed_warning' },
        seven_day: { utilization: 0.63, resetsAt: 1794800000, status: 'allowed' }
      }
    }
  }
  agent.emit('update', {
    sessionId: session?.acpSessionId ?? '',
    update: { sessionUpdate: 'usage_update', used: 1, size: 100, _meta: meta }
  })
  expect(limits.observeLiveEvent).toHaveBeenCalledWith('default:claude', meta)
  const firstIdle = status(first.session.id, 'idle')
  await manager.cancel(first.session.id)
  await firstIdle
  expect(limits.setRunning).toHaveBeenLastCalledWith('default:claude', true)
  const secondIdle = status(second.session.id, 'idle')
  await manager.cancel(second.session.id)
  await secondIdle
  expect(limits.setRunning).toHaveBeenLastCalledWith('default:claude', false)
})

it('reaping revokes molylab and reloading issues a fresh launch credential', async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  store.update((draft) => {
    draft.settings.idleReaperMinutes = 1
  })
  const molylabMcp = fakeMolylabMcp()
  const manager = newManager({ launchDeps: launchDeps({ molylabMcp }) })
  const { session } = await manager.createTask({ projectId, title: 'Reap MCP', agent: 'claude' })
  expect(await reply(manager, session.id, 'MCP')).toBe('mcp:molylab')
  await vi.advanceTimersByTimeAsync(60_000)
  expect(molylabMcp.revoke).toHaveBeenCalledWith(session.id)
  expect(await reply(manager, session.id, 'MCP')).toBe('mcp:molylab')
  expect(molylabMcp.issueToken).toHaveBeenCalledTimes(2)
})

it('a failed launch revokes its issued molylab credential', async () => {
  const molylabMcp = fakeMolylabMcp()
  const manager = newManager({
    launchDeps: launchDeps({
      molylabMcp,
      readAccountConfig: async () => ({ file: '/cfg/.claude.json', names: ['molylab'] })
    })
  })
  const { session } = await manager.createTask({ projectId, title: 'Failed MCP', agent: 'claude' })
  expect(molylabMcp.issueToken).toHaveBeenCalledWith(session.id, { linear: false, jira: false })
  expect(molylabMcp.revoke).toHaveBeenCalledWith(session.id)
})

it('creating a task without a prompt while memory is full stays idle', async () => {
  const manager = newManager({ memoryUsedPct: async () => 95 })
  const { session } = await manager.createTask({ projectId, title: 'Empty task', agent: 'claude' })
  expect(session.status).toBe('idle')
  expect(store.get().pendingPrompts).toEqual([])
  expect(manager.transcriptSnapshot(session.id)).toEqual([])
  expect(ControlledAgent.instances).toHaveLength(0)
})

it('merge rules prefix only the first fresh prompt, never a loaded session', async () => {
  const prompt = vi.spyOn(ControlledAgent.prototype, 'prompt')
  const manager = newManager()
  const { session } = await manager.createTask({ projectId, title: 'Rules', agent: 'codex' })
  await reply(manager, session.id, 'hello')
  expect(promptText(prompt.mock.calls[0][0])).toMatch(/^<moly-task-rules>/)
  expect(manager.transcriptSnapshot(session.id).find((item) => item.kind === 'user')).toMatchObject(
    { content: [{ type: 'text', text: 'hello' }] }
  )
  await reply(manager, session.id, 'again')
  expect(promptText(prompt.mock.calls[1][0])).toBe('again')
  await manager.shutdown()
  const resumed = newManager()
  await reply(resumed, session.id, 'loaded')
  expect(promptText(prompt.mock.calls[2][0])).toBe('loaded')
  expect(resumed.transcriptSnapshot(session.id).find((item) => item.kind === 'user')).toMatchObject(
    { content: [{ type: 'text', text: 'hello' }] }
  )
})

it('merge rules prefix the first prompt after loading a session that never ran a turn', async () => {
  const first = newManager()
  const { session } = await first.createTask({ projectId, title: 'Loaded rules', agent: 'claude' })
  await first.shutdown()
  const prompt = vi.spyOn(ControlledAgent.prototype, 'prompt')
  const resumed = newManager()
  await reply(resumed, session.id, 'first after load')
  expect(prompt.mock.calls.map(([parts, images]) => [promptText(parts), images])).toEqual([
    [expect.stringMatching(/^<moly-task-rules>/), []]
  ])
})

it('applies the chosen model and effort before a new task starts', async () => {
  const manager = newManager()
  const { session } = await manager.createTask(
    { projectId, title: 'Task', agent: 'claude' },
    { accountId: null, model: 'small', effort: 'high' }
  )
  const saved = store.get().sessions.find(({ id }) => id === session.id)
  expect(saved).toMatchObject({ accountId: null, options: { model: 'small' } })
  expect(await reply(manager, session.id, 'OPTIONS')).toBe('model=small effort=high')
})

const png: PromptImage = { mimeType: 'image/png', data: solidPng(10, 10).toString('base64') }
const imageBlock = { type: 'image', ...png }
const other: PromptImage = { mimeType: 'image/png', data: solidPng(5, 5).toString('base64') }

async function imageSession(
  agent: 'claude' | 'codex' = 'claude'
): Promise<{ manager: SessionManager; id: string }> {
  const manager = newManager()
  const { session } = await manager.createTask({ projectId, title: 'Images', agent })
  store.update((draft) => {
    draft.sessions[0].hasRunTurn = true
  })
  return { manager, id: session.id }
}

it('an image prompt stores names, sends images then text and leaves no file', async () => {
  const { manager, id } = await imageSession()
  await manager.sendPrompt(id, 'HOLD', [png])
  expect(ControlledAgent.sent).toEqual([{ text: 'HOLD', images: [png] }])
  expect(await promptImageFiles()).toHaveLength(1)
  expect(await readFile(join(root, 'state.json'), 'utf8')).not.toContain(png.data)
  expect(manager.transcriptSnapshot(id)).toContainEqual(
    expect.objectContaining({
      kind: 'user',
      content: [imageBlock, { type: 'text', text: 'HOLD' }]
    })
  )
  const idle = status(id, 'idle')
  latestAgent().release()
  await idle
  expect(await promptImageFiles()).toEqual([])
})

it('an image-only prompt sends just the images', async () => {
  const { manager, id } = await imageSession()
  const idle = status(id, 'idle')
  await manager.sendPrompt(id, '', [png])
  await idle
  expect(manager.transcriptSnapshot(id)).toContainEqual(
    expect.objectContaining({ kind: 'user', content: [imageBlock] })
  )
})

it('an image prompt and a text prompt sent back to back keep their order', async () => {
  const { manager, id } = await imageSession()
  const ended = Promise.withResolvers<void>()
  let turns = 0
  manager.onTurnEnd(() => {
    if (++turns === 2) ended.resolve()
  })
  await Promise.all([manager.sendPrompt(id, 'look', [png]), manager.sendPrompt(id, 'next')])
  await ended.promise
  expect(ControlledAgent.sent).toEqual([
    { text: 'look', images: [png] },
    { text: 'next', images: [] }
  ])
})

it.each([false, true])(
  'claims a loading image prompt; deleting=%s withdraws it',
  async (remove) => {
    const { manager, id } = await imageSession()
    const loaded = Promise.withResolvers<PromptImage[]>()
    const reached = Promise.withResolvers<void>()
    vi.spyOn(images, 'load').mockImplementationOnce(() => {
      reached.resolve()
      return loaded.promise
    })
    const sending = manager.sendPrompt(id, 'look', [png])
    await reached.promise
    const prompt = store.get().pendingPrompts[0]
    await expect(manager.editPrompt(id, prompt.id, 'changed')).rejects.toThrow(
      t('errors.promptClaimed')
    )
    await expect(manager.movePrompt(id, prompt.id, null)).rejects.toThrow(t('errors.promptClaimed'))
    await expect(manager.steerPrompt(id, prompt.id)).rejects.toThrow(t('errors.promptClaimed'))
    if (remove) await manager.deletePrompt(id, prompt.id)
    const idle = remove ? Promise.resolve() : status(id, 'idle')
    loaded.resolve([png])
    await sending
    await idle
    expect(ControlledAgent.sent).toEqual(remove ? [] : [{ text: 'look', images: [png] }])
    expect(await promptImageFiles()).toEqual([])
  }
)

it.each([false, true])(
  'withdrawing a loading image prompt keeps the inbox entries composed with it; stop=%s',
  async (stop) => {
    const { manager, id } = await imageSession()
    await manager.enqueue(id, { origin: 'message', text: 'note', startsTurn: false })
    const loaded = Promise.withResolvers<PromptImage[]>()
    const reached = Promise.withResolvers<void>()
    vi.spyOn(images, 'load').mockImplementationOnce(() => {
      reached.resolve()
      return loaded.promise
    })
    const sending = manager.sendPrompt(id, 'look', [png])
    await reached.promise
    const [note, prompt] = store.get().pendingPrompts
    if (stop) await manager.cancel(id)
    else await manager.deletePrompt(id, prompt.id)
    loaded.resolve([png])
    await sending
    expect(store.get().pendingPrompts).toEqual([note])
    expect(ControlledAgent.sent).toEqual([])
    expect(await promptImageFiles()).toEqual([])
  }
)

it('a live adapter without image support refuses at once and stores nothing', async () => {
  const { manager, id } = await imageSession()
  ControlledAgent.acceptImages = false
  await expect(manager.sendPrompt(id, 'look', [png])).rejects.toThrow(
    t('errors.images.unsupported', { agent: t('vendor.claude') })
  )
  expect(store.get().pendingPrompts).toEqual([])
  expect(await promptImageFiles()).toEqual([])
})

it('deleting a prompt held back by a refused image sends the text behind it', async () => {
  const { manager, id } = await imageSession()
  manager.prepareQuit()
  const nextManager = newManager()
  ControlledAgent.acceptImages = false
  const failed = status(id, 'error')
  await nextManager.sendPrompt(id, 'look', [png])
  expect((await failed).error).toBe(
    t('errors.images.unsupportedQueued', { agent: t('vendor.claude') })
  )
  expect(store.get().pendingPrompts).toEqual([
    expect.objectContaining({ text: 'look', status: 'queued' })
  ])
  expect(store.get().sessions[0].status).toBe('error')
  expect(await promptImageFiles()).toHaveLength(1)
  await nextManager.sendPrompt(id, 'next')
  expect(ControlledAgent.sent).toEqual([])
  const idle = status(id, 'idle')
  await nextManager.deletePrompt(id, store.get().pendingPrompts[0].id)
  await idle
  expect(ControlledAgent.sent).toEqual([{ text: 'next', images: [] }])
  expect(await promptImageFiles()).toEqual([])
})

it('a turn the agent never received keeps its prompt and images for Resend', async () => {
  const { manager, id } = await imageSession()
  const failed = status(id, 'error')
  await manager.sendPrompt(id, 'ERROR', [png])
  await failed
  expect(store.get().pendingPrompts).toEqual([
    expect.objectContaining({ text: 'ERROR', status: 'failed', images: [expect.any(Object)] })
  ])
  expect(store.get().sessions[0].failedTurn).toEqual({ id: expect.any(String), action: 'resend' })
  expect(await promptImageFiles()).toHaveLength(1)
})

it('a turn the agent received and then failed offers Continue and drops its prompt', async () => {
  const { manager, id } = await imageSession()
  const failed = status(id, 'error')
  await manager.sendPrompt(id, 'REPLY_ERROR', [png])
  await failed
  expect(store.get().pendingPrompts).toEqual([])
  expect(store.get().sessions[0].failedTurn).toEqual({
    id: expect.any(String),
    action: 'continue'
  })
  expect(await promptImageFiles()).toEqual([])
})

it('a new prompt clears the failed turn and its kept prompt', async () => {
  const { manager, id } = await imageSession()
  const failed = status(id, 'error')
  await manager.sendPrompt(id, 'ERROR', [png])
  await failed
  const idle = status(id, 'idle')
  await manager.sendPrompt(id, 'next')
  await idle
  expect(store.get().sessions[0].failedTurn).toBeNull()
  expect(store.get().pendingPrompts).toEqual([])
  expect(await promptImageFiles()).toEqual([])
})

it('a double click on Resend sends the kept prompt and its images again, once', async () => {
  const { manager, id } = await imageSession()
  const failed = status(id, 'error')
  await manager.sendPrompt(id, 'ERROR', [png])
  await failed
  const [first] = ControlledAgent.sent
  const failedTurnId = store.get().sessions[0].failedTurn?.id ?? ''
  const failedAgain = status(id, 'error')
  const [one, two] = await Promise.all([
    manager.retryFailedTurn(id, failedTurnId),
    manager.retryFailedTurn(id, failedTurnId)
  ])
  await failedAgain
  expect(two).toEqual(one)
  expect(ControlledAgent.sent).toEqual([first, first])
  expect(store.get().pendingPrompts).toEqual([
    expect.objectContaining({ text: 'ERROR', status: 'failed' })
  ])
})

it('Continue asks the agent to carry on', async () => {
  const { manager, id } = await imageSession()
  const failed = status(id, 'error')
  await manager.sendPrompt(id, 'REPLY_ERROR')
  await failed
  const idle = status(id, 'idle')
  await manager.retryFailedTurn(id, store.get().sessions[0].failedTurn?.id ?? '')
  await idle
  expect(ControlledAgent.sent.map(({ text }) => text)).toEqual(['REPLY_ERROR', CONTINUE_PROMPT])
  expect(store.get().sessions[0].failedTurn).toBeNull()
})

it('two calls for one failed turn start one turn and get the same receipt', async () => {
  const { manager, id } = await imageSession()
  const failed = status(id, 'error')
  await manager.sendPrompt(id, 'REPLY_ERROR')
  await failed
  const failedTurnId = store.get().sessions[0].failedTurn?.id ?? ''
  const idle = status(id, 'idle')
  const [first, second] = await Promise.all([
    manager.retryFailedTurn(id, failedTurnId),
    manager.retryFailedTurn(id, failedTurnId)
  ])
  await idle
  expect(second).toEqual(first)
  expect(ControlledAgent.sent.map(({ text }) => text)).toEqual(['REPLY_ERROR', CONTINUE_PROMPT])
})

it('a call for a failed turn that is gone is refused', async () => {
  const { manager, id } = await imageSession()
  const failed = status(id, 'error')
  await manager.sendPrompt(id, 'REPLY_ERROR')
  await failed
  await expect(manager.retryFailedTurn(id, 'stale')).rejects.toThrow(t('errors.failedTurnGone'))
  expect(ControlledAgent.sent).toHaveLength(1)
})

it('a failure with an automatic retry pending remembers no failed turn', async () => {
  const { manager, id } = await imageSession()
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  const queued = status(id, 'queued')
  await manager.sendPrompt(id, 'CRASH')
  await queued
  expect(store.get().sessions[0].failedTurn).toBeNull()
  expect(store.get().pendingPrompts.some((prompt) => prompt.status === 'failed')).toBe(false)
})

it.each([false, true])(
  'quit with receipt=%s resumes the correct prompt and image lifetime',
  async (received) => {
    const { manager, id } = await imageSession()
    const gate = received ? null : ControlledAgent.hold('prompt')
    await manager.sendPrompt(id, received ? 'HOLD' : 'look', [png])
    if (gate) await gate.reached.promise
    manager.prepareQuit()
    expect(await promptImageFiles()).toHaveLength(1)
    ControlledAgent.sent = []
    await store.flush()
    openStore()
    const resumed = newManager()
    const idle = status(id, 'idle')
    await resumed.resumeAfterLaunch()
    await idle
    expect(ControlledAgent.sent).toEqual([
      { text: received ? CONTINUE_PROMPT : 'look', images: received ? [] : [png] }
    ])
    expect(await promptImageFiles()).toEqual([])
  }
)

it('deleting a queued image deletes its file only, and image-only editing accepts empty text', async () => {
  const { manager, id } = await imageSession()
  await manager.sendPrompt(id, 'HOLD')
  await manager.sendPrompt(id, '', [png])
  await manager.sendPrompt(id, 'other', [png])
  const queued = store.get().pendingPrompts.filter((p) => p.status === 'queued')
  await manager.editPrompt(id, queued[0].id, '')
  await manager.deletePrompt(id, queued[0].id)
  expect(await promptImageFiles()).toEqual([queued[1].images[0].file])
})

it('a prompt with chips reaches the transcript with each image where its chip is', async () => {
  const { manager, id } = await imageSession()
  await manager.sendPrompt(id, 'HOLD see [Image #1] now', [png])
  expect(manager.transcriptSnapshot(id)).toContainEqual(
    expect.objectContaining({
      kind: 'user',
      content: [
        { type: 'text', text: 'HOLD see ' },
        { type: 'text', text: '[Image #1]' },
        imageBlock,
        { type: 'text', text: ' now' }
      ]
    })
  )
})

it('queued prompts that go out together number their images in one run', async () => {
  const { manager, id } = await imageSession()
  await manager.sendPrompt(id, 'HOLD')
  await manager.enqueue(id, {
    origin: 'user',
    text: 'one [Image #1]',
    images: [png],
    startsTurn: false
  })
  await manager.sendPrompt(id, 'two [Image #1]', [png])
  const idle = status(id, 'idle')
  latestAgent().release()
  await idle
  const sent = ControlledAgent.sent.at(-1)
  expect(sent?.images).toEqual([png, png])
  expect(sent?.text).toContain('one [Image #1]')
  expect(sent?.text).toContain('two [Image #2]')
})

it.each(['message', 'handover'] as const)(
  'a queued %s without images cannot claim the operator image',
  async (origin) => {
    const { manager, id } = await imageSession()
    await manager.sendPrompt(id, 'HOLD')
    await manager.enqueue(id, { origin, text: 'quoted [Image #1]', images: [], startsTurn: false })
    await manager.sendPrompt(id, 'see [Image #1]', [png])
    const idle = status(id, 'idle')
    latestAgent().release()
    await idle
    const blocks = ControlledAgent.sentBlocks.at(-1) ?? []
    expect(blocks[0]).toMatchObject({
      type: 'text',
      text: expect.stringContaining('quoted [Image #1]')
    })
    expect(blocks.slice(-3)).toEqual([
      { type: 'text', text: 'see ' },
      { type: 'text', text: '[Image #1]' },
      imageBlock
    ])
    expect(manager.transcriptSnapshot(id)).toContainEqual(
      expect.objectContaining({
        kind: 'user',
        content: [{ type: 'text', text: 'see ' }, { type: 'text', text: '[Image #1]' }, imageBlock]
      })
    )
  }
)

it('editing a queued prompt keeps its chips, and deleting a chip drops that image', async () => {
  const { manager, id } = await imageSession()
  await manager.sendPrompt(id, 'HOLD')
  await manager.sendPrompt(id, 'a [Image #1] b [Image #2]', [png, other])
  const [queued] = store.get().pendingPrompts.filter((p) => p.status === 'queued')
  await manager.editPrompt(id, queued.id, 'x [Image #1] y [Image #2] z')
  expect(store.get().pendingPrompts.find((p) => p.id === queued.id)).toMatchObject({
    text: 'x [Image #1] y [Image #2] z',
    images: queued.images
  })
  await manager.editPrompt(id, queued.id, 'only [Image #2]')
  expect(store.get().pendingPrompts.find((p) => p.id === queued.id)).toMatchObject({
    text: 'only [Image #1]',
    images: [queued.images[1]]
  })
  expect(await promptImageFiles()).toEqual([queued.images[1].file])
})

it('a queued prompt saved before chips keeps its images through an edit and sends them first', async () => {
  const { manager, id } = await imageSession()
  await manager.sendPrompt(id, 'HOLD')
  await manager.sendPrompt(id, 'look', [png])
  const [queued] = store.get().pendingPrompts.filter((p) => p.status === 'queued')
  await manager.editPrompt(id, queued.id, 'look closely')
  expect(store.get().pendingPrompts.find((p) => p.id === queued.id)?.images).toEqual(queued.images)
  const idle = status(id, 'idle')
  latestAgent().release()
  await idle
  expect(ControlledAgent.sent.at(-1)).toEqual({ text: 'look closely', images: [png] })
  expect(manager.transcriptSnapshot(id)).toContainEqual(
    expect.objectContaining({
      kind: 'user',
      content: [imageBlock, { type: 'text', text: 'look closely' }]
    })
  )
})

it('a failed state write after saving leaves no image file', async () => {
  const { manager, id } = await imageSession()
  vi.spyOn(store, 'update').mockImplementationOnce(() => {
    throw new Error('disk full')
  })
  await expect(manager.sendPrompt(id, 'look', [png])).rejects.toThrow('disk full')
  expect(await promptImageFiles()).toEqual([])
})

it('a prompt over the request budget is refused before anything is stored', async () => {
  const { manager, id } = await imageSession()
  await expect(manager.sendPrompt(id, 'x'.repeat(30 * 1024 * 1024), [png])).rejects.toThrow(
    t('errors.images.promptTooLarge')
  )
  expect(store.get().pendingPrompts).toEqual([])
  expect(await promptImageFiles()).toEqual([])
})

it('steering carries the images and shows them once', async () => {
  const { manager, id } = await imageSession()
  await manager.sendPrompt(id, 'HOLD')
  await manager.sendPrompt(id, 'look', [png])
  await manager.steerPrompt(id, store.get().pendingPrompts[1].id)
  expect(ControlledAgent.steered).toEqual([[imageBlock, { type: 'text', text: 'look' }]])
  expect(
    manager
      .transcriptSnapshot(id)
      .filter((item) => item.kind === 'user' && item.content.some((b) => b.type === 'image'))
  ).toEqual([expect.objectContaining({ content: [imageBlock, { type: 'text', text: 'look' }] })])
  expect(await promptImageFiles()).toEqual([])
})

it('a deny reason carries its images into the denied turn', async () => {
  const { manager, id } = await imageSession()
  await manager.setPolicy(id, 'ask')
  const asked = waitFor(
    (event): event is Extract<MolyEvent, { type: 'permission-request' }> =>
      event.type === 'permission-request'
  )
  await manager.sendPrompt(id, 'PERMISSION_HOLD')
  await manager.denyWithReason(id, (await asked).requestId, 'look', [png])
  expect(ControlledAgent.steered).toEqual([[imageBlock, { type: 'text', text: 'look' }]])
  await manager.cancel(id)
})

async function openQuestion(manager: SessionManager, id: string, word: string): Promise<void> {
  const asked = waitFor(
    (event): event is Extract<MolyEvent, { type: 'quick-replies' }> =>
      event.type === 'quick-replies' && event.sessionId === id && Boolean(event.value)
  )
  await manager.sendPrompt(id, word)
  await asked
}

const answerImages = [imageBlock, { type: 'text', text: t('prompts.answerImages') }]

it('a secret answer with images keeps the form open and steers only the images into the chat', async () => {
  const { manager, id } = await imageSession()
  await openQuestion(manager, id, 'QUESTIONS')
  await expect(manager.sendPrompt(id, 'hunter2', [png])).resolves.toEqual({ warning: undefined })
  expect(ControlledAgent.steered).toEqual([answerImages])
  expect(manager.getPendingAttention().quickReplies[id]).toMatchObject({
    kind: 'native',
    question: 'Which label?',
    secret: false
  })
  const transcript = manager.transcriptSnapshot(id)
  expect(transcript.filter((item) => item.kind === 'user').at(-1)).toMatchObject({
    content: answerImages
  })
  expect(JSON.stringify(transcript)).not.toContain('hunter2')
  await manager.cancel(id)
})

function answerNotes(id: string, text: string): (AnswerImages | undefined)[] {
  return events.flatMap((event) =>
    event.type === 'chat' &&
    event.sessionId === id &&
    event.item.kind === 'user' &&
    event.item.content.some((block) => block.type === 'text' && block.text === text)
      ? [event.item.answerImages]
      : []
  )
}

const waitingNote = { count: 1, queuedEntryId: expect.any(String) }

it('the answer notes its images as waiting and then sent once they go out', async () => {
  const { manager, id } = await imageSession()
  await openQuestion(manager, id, 'QUESTION')
  await manager.sendPrompt(id, 'Yes, file it', [png])
  await vi.waitFor(() => expect(answerNotes(id, 'Yes, file it').at(-1)).toEqual({ count: 1 }))
  expect(answerNotes(id, 'Yes, file it').slice(-2)).toEqual([waitingNote, { count: 1 }])
  await manager.cancel(id)
})

it('a waiting images note goes away when its queued entry is deleted before it goes out', async () => {
  const { manager, id } = await imageSession()
  await openQuestion(manager, id, 'QUESTION')
  const reached = Promise.withResolvers<string[]>()
  const release = Promise.withResolvers<void>()
  manager.beforeDispatch(async (_sessionId, pendingIds) => {
    reached.resolve(pendingIds)
    await release.promise
  })
  const answered = manager.sendPrompt(id, 'Yes, file it', [png])
  const [entryId] = await reached.promise
  expect(answerNotes(id, 'Yes, file it').at(-1)).toEqual(waitingNote)
  await manager.deletePrompt(id, entryId)
  expect(answerNotes(id, 'Yes, file it').at(-1)).toBeUndefined()
  release.resolve()
  await answered
  await manager.cancel(id)
})

it('images with an answer wait in the queue and go next when the agent cannot steer', async () => {
  vi.spyOn(ControlledAgent.prototype, 'initializeResponse', 'get').mockReturnValue({
    agentCapabilities: { promptCapabilities: { image: true } }
  })
  const { manager, id } = await imageSession()
  await openQuestion(manager, id, 'QUESTION')
  await manager.sendPrompt(id, 'Yes, file it', [png])
  await vi.waitFor(() =>
    expect(ControlledAgent.sent.at(-1)).toEqual({
      text: t('prompts.answerImages'),
      images: [png]
    })
  )
  expect(ControlledAgent.steered).toEqual([])
  expect(JSON.stringify(manager.transcriptSnapshot(id))).toContain('"action\\":\\"accept')
  await vi.waitFor(() => expect(answerNotes(id, 'Yes, file it').at(-1)).toEqual({ count: 1 }))
  expect(answerNotes(id, 'Yes, file it')).toContainEqual(waitingNote)
  await manager.cancel(id)
})

it('images that fail to steer after the answer stay queued and come back as a message', async () => {
  const { manager, id } = await imageSession()
  await openQuestion(manager, id, 'QUESTIONS')
  vi.spyOn(AcpSession.prototype, 'ext').mockRejectedValueOnce(new Error('Transport'))
  await expect(manager.sendPrompt(id, 'hunter2', [png])).resolves.toEqual({
    warning: undefined,
    steerError: t('errors.steerFailed')
  })
  expect(store.get().pendingPrompts.map(({ text }) => text)).toEqual([
    'QUESTIONS',
    t('prompts.answerImages')
  ])
  await manager.cancel(id)
})

it('images that cannot be saved after the answer come back in the receipt', async () => {
  const { manager, id } = await imageSession()
  await openQuestion(manager, id, 'QUESTIONS')
  vi.spyOn(images, 'save').mockRejectedValueOnce(new Error('Disk full'))
  await expect(manager.sendPrompt(id, 'hunter2', [png])).resolves.toEqual({
    imagesError: 'Disk full'
  })
  expect(manager.getPendingAttention().quickReplies[id]).toMatchObject({ question: 'Which label?' })
  expect(store.get().pendingPrompts.map(({ text }) => text)).toEqual(['QUESTIONS'])
  await manager.cancel(id)
})

it('an image the agent cannot take is refused before the answer goes', async () => {
  ControlledAgent.acceptImages = false
  const { manager, id } = await imageSession()
  await openQuestion(manager, id, 'QUESTION')
  const asked = manager.getPendingAttention().quickReplies[id]
  await expect(manager.sendPrompt(id, 'Yes, file it', [png])).rejects.toThrow(
    t('errors.images.unsupported', { agent: t('vendor.claude') })
  )
  expect(manager.getPendingAttention().quickReplies[id]).toEqual(asked)
  expect(JSON.stringify(manager.transcriptSnapshot(id))).not.toContain('Yes, file it')
  await manager.cancel(id)
})

it('steering sends the text before the label, the image, then the text after', async () => {
  const { manager, id } = await imageSession()
  await manager.sendPrompt(id, 'HOLD')
  await manager.sendPrompt(id, 'look [Image #1] here', [png])
  await manager.steerPrompt(id, store.get().pendingPrompts[1].id)
  expect(ControlledAgent.steered).toEqual([
    [
      { type: 'text', text: 'look ' },
      { type: 'text', text: '[Image #1]' },
      imageBlock,
      { type: 'text', text: ' here' }
    ]
  ])
})

it('steering with no running turn keeps the image queued with its file', async () => {
  const { manager, id } = await imageSession()
  await manager.enqueue(id, { origin: 'user', text: 'look', images: [png], startsTurn: false })
  store.update((draft) => {
    draft.sessions[0].pausedUntil = '2099-01-01T00:00:00Z'
  })
  await manager.steerPrompt(id, store.get().pendingPrompts[0].id)
  expect(store.get().pendingPrompts).toHaveLength(1)
  expect(await promptImageFiles()).toHaveLength(1)
})

it.each(['unreadable', 'unsupported', 'budget'])(
  'steering refuses %s images and keeps the entry',
  async (reason) => {
    const { manager, id } = await imageSession()
    await manager.sendPrompt(id, 'HOLD')
    await manager.sendPrompt(id, 'look', [png])
    const prompt = store.get().pendingPrompts[1]
    if (reason === 'unreadable')
      await rm(join(root, 'prompt-images', prompt.images[0]?.file ?? 'missing'), { force: true })
    if (reason === 'unsupported') ControlledAgent.acceptImages = false
    if (reason === 'budget') await manager.editPrompt(id, prompt.id, 'x'.repeat(30 * 1024 * 1024))
    await expect(manager.steerPrompt(id, prompt.id)).rejects.toThrow(
      reason === 'unreadable'
        ? t('errors.images.unreadable')
        : reason === 'unsupported'
          ? t('errors.images.unsupported', { agent: t('vendor.claude') })
          : t('errors.images.promptTooLarge')
    )
    expect(store.get().pendingPrompts).toHaveLength(2)
    expect(ControlledAgent.steered).toEqual([])
  }
)

it.each(['claude', 'codex'] as const)(
  '%s reload keeps image chunks separate from text and the digest',
  async (agent) => {
    const { manager, id } = await imageSession(agent)
    for (const text of ['look', 'again']) {
      const idle = status(id, 'idle')
      await manager.sendPrompt(id, text, [png])
      await idle
    }
    await manager.restartSession(id)
    expect(manager.transcriptSnapshot(id).filter((item) => item.kind === 'user')).toEqual(
      ['look', 'again'].map((text) =>
        expect.objectContaining({ content: [imageBlock, { type: 'text', text }] })
      )
    )
    expect(await readDigest(join(root, 'handoffs'), id)).not.toContain('base64')
    expect(await manager.savedSummary(id)).not.toContain(png.data)
  }
)

it('text-only send and steering do not depend on the image folder', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  const { manager, id } = await imageSession()
  await rm(join(root, 'prompt-images'), { recursive: true })
  await linkFolder(join(root, 'repo'), join(root, 'prompt-images'))
  await manager.sendPrompt(id, 'HOLD')
  await manager.sendPrompt(id, 'next')
  await manager.steerPrompt(id, store.get().pendingPrompts[1].id)
  expect(ControlledAgent.sent).toEqual([{ text: 'HOLD', images: [] }])
  expect(ControlledAgent.steered).toEqual([[{ type: 'text', text: 'next' }]])
  await rm(join(root, 'prompt-images'))
  await mkdir(join(root, 'prompt-images'))
})

it('quit during steering image load keeps the queued image and sends no steering request', async () => {
  const { manager, id } = await imageSession()
  await manager.sendPrompt(id, 'HOLD')
  await manager.sendPrompt(id, 'look', [png])
  const prompt = store.get().pendingPrompts[1]
  const loaded = Promise.withResolvers<PromptImage[]>()
  vi.spyOn(images, 'load').mockReturnValueOnce(loaded.promise)
  const steering = manager.steerPrompt(id, prompt.id)
  const rejected = expect(steering).rejects.toThrow()
  manager.prepareQuit()
  loaded.resolve([png])
  await rejected
  expect(ControlledAgent.steered).toEqual([])
  expect(store.get().pendingPrompts).toContainEqual(prompt)
  expect(await promptImageFiles()).toEqual([prompt.images[0].file])
})

it('a listener failure after persistence keeps images named by the saved prompt', async () => {
  const { manager, id } = await imageSession()
  onState(() => {
    throw new Error('listener failed')
  })
  try {
    await expect(manager.sendPrompt(id, 'look', [png])).rejects.toThrow('listener failed')
    await store.flush()
    const saved = (await savedState()).pendingPrompts[0]
    expect(await images.load(saved.images)).toEqual([png])
  } finally {
    store.onChange((state) => images.track(state))
  }
})

it('reaping keeps the chat and opening returns it before reconnect completes', async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  const manager = newManager()
  const { session } = await manager.createTask({ projectId, title: 'Evict', agent: 'claude' })
  await reply(manager, session.id, 'first')
  await reply(manager, session.id, 'second')
  const content = (items: ChatItem[]): Extract<ChatItem, { kind: 'user' | 'agent' }>['content'][] =>
    items.flatMap((item) => (item.kind === 'user' || item.kind === 'agent' ? [item.content] : []))
  const before = content(manager.transcriptSnapshot(session.id))
  expect(before.length).toBeGreaterThan(0)
  const old = latestAgent()
  vi.useFakeTimers()
  await manager.openSession(session.id)
  await vi.advanceTimersByTimeAsync(15 * 60_000)
  expect(content(manager.transcriptSnapshot(session.id))).toEqual(before)
  old.emit('update', {
    sessionId: session.acpSessionId ?? '',
    update: { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: 'late' } }
  })
  expect(content(manager.transcriptSnapshot(session.id))).toEqual(before)
  const gate = ControlledAgent.hold('session/load')
  expect(content(await manager.openSession(session.id))).toEqual(before)
  await gate.reached.promise
  expect(content(manager.transcriptSnapshot(session.id))).toEqual(before)
  gate.release.resolve()
})

it('sends commit-and-stop rules under default pr policy when the repository has no remote', async () => {
  const prompt = vi.spyOn(ControlledAgent.prototype, 'prompt')
  const manager = newManager()
  const { session } = await manager.createTask({ projectId, title: 'Local rules', agent: 'claude' })
  await reply(manager, session.id, 'hello')
  expect(promptText(prompt.mock.calls[0][0])).toContain(t('mergeGuards.localFolder'))
  expect(promptText(prompt.mock.calls[0][0])).not.toContain('gh pr create')
})

it('previews the same folder branch that task creation saves as its diff base', async () => {
  await git(join(root, 'repo'), 'checkout', '-b', 'feature/current')
  const manager = newManager()
  const preview = await manager.getTaskBase(projectId)
  const { task } = await manager.createTask({ projectId, title: 'Folder base', agent: 'claude' })
  expect(preview).toBe('refs/heads/feature/current')
  expect(task.baseRef).toBe(preview)
})

it.each(['claude', 'codex'] as const)(
  'applies all four %s policies through the mode option after restored options',
  async (agent) => {
    for (const policy of PERMISSION_POLICIES) {
      store.update((draft) => {
        draft.spaces[0].permissionPolicy = policy
      })
      const manager = newManager()
      const { session } = await manager.createTask({ projectId, title: policy, agent })
      expect(ControlledAgent.optionCalls.at(-1)).toEqual(['mode', MODE_FOR_POLICY[agent]?.[policy]])
      await manager.setOption(session.id, 'model', 'small')
      for (const next of PERMISSION_POLICIES) {
        await manager.setPolicy(session.id, next)
        expect(ControlledAgent.optionCalls.at(-1)).toEqual(['mode', MODE_FOR_POLICY[agent]?.[next]])
      }
      await manager.setPolicy(session.id, policy)
      manager.prepareQuit()
      ControlledAgent.optionCalls = []
      await newManager().openSession(session.id)
      expect(ControlledAgent.optionCalls).toEqual([
        ['model', 'small'],
        ['mode', MODE_FOR_POLICY[agent]?.[policy]]
      ])
    }
  }
)

it.each(['adapter', 'refusal', 'unlisted'] as const)(
  'Claude fallback by %s is noticed once and retried only on turns and option changes',
  async (path) => {
    store.update((draft) => {
      draft.spaces[0].permissionPolicy = 'approve-for-me'
    })
    if (path === 'adapter') ControlledAgent.modeAnswer.auto = 'acceptEdits'
    if (path === 'refusal') ControlledAgent.refusedModes.set('auto', 'Fast mode is on.')
    if (path === 'unlisted') ControlledAgent.unlisted.add('auto')
    const manager = newManager()
    const { session } = await manager.createTask({ projectId, title: 'Fallback', agent: 'claude' })
    expect(ControlledAgent.optionCalls.filter(([id]) => id === 'mode')).toEqual(
      path === 'adapter'
        ? [['mode', 'auto']]
        : [
            ['mode', 'auto'],
            ['mode', 'acceptEdits']
          ]
    )
    const reason =
      path === 'adapter'
        ? t('chat.permissionsReasonModel')
        : path === 'unlisted'
          ? t('chat.permissionsReasonUnlisted')
          : 'Fast mode is on'
    const notice = t('chat.permissionsFallback', {
      agent: 'Claude',
      wanted: t('permissionModes.approve-for-me.name'),
      mode: t('permissionModes.accept-edits.name'),
      modeLine: t('permissionModes.accept-edits.claude'),
      reason
    })
    expect(JSON.stringify(await manager.openSession(session.id))).toContain(notice)
    expect(store.get().sessions[0].policy).toBe('approve-for-me')
    const calls = ControlledAgent.optionCalls.length
    latestAgent().reportOptions({ effort: 'high' })
    await manager.setPolicy(session.id, 'approve-for-me')
    const before = await manager.openSession(session.id)
    const state = store.get().sessions[0]
    latestAgent().agentLine(CLAUDE_AUTO_FALLBACK_LINE)
    expect(await manager.openSession(session.id)).toEqual(before)
    expect(store.get().sessions[0]).toEqual(state)
    expect(ControlledAgent.optionCalls.length - calls).toBe(path === 'adapter' ? 1 : 2)
    await promptUntilIdle(manager, session.id, 'hello')
    await promptUntilIdle(manager, session.id, 'again')
    expect(
      JSON.stringify(await manager.openSession(session.id)).match(/cannot use/g) ?? []
    ).toHaveLength(1)
    const asked = waitFor(
      (event): event is PermissionRequest => event.type === 'permission-request'
    )
    const idle = status(session.id, 'idle')
    await manager.sendPrompt(session.id, 'PERMISSION')
    const request = await asked
    expect(manager.getPendingAttention().requests).toHaveLength(1)
    manager.respondPermission(request.requestId, 'allow')
    await idle
    ControlledAgent.modeAnswer = {}
    ControlledAgent.refusedModes.clear()
    ControlledAgent.unlisted.clear()
    await manager.setOption(session.id, 'model', 'small')
    expect(ControlledAgent.optionCalls.at(-1)).toEqual(['mode', 'auto'])
    expect(manager.getOptions(session.id).find((o) => o.id === 'mode')).toMatchObject({
      currentValue: 'auto'
    })
  }
)

it.each(['ask', 'approve-for-me'] as const)(
  'a dead %s session fails without substitution or a sent prompt',
  async (policy) => {
    store.update((draft) => {
      draft.spaces[0].permissionPolicy = policy
    })
    ControlledAgent.sessionEnded = true
    const manager = newManager()
    const { session } = await manager.createTask({ projectId, title: 'Dead', agent: 'claude' })
    expect(store.get().sessions[0].status).toBe('error')
    expect(JSON.stringify(events)).toContain(
      t('errors.permissions.failed', {
        agent: 'Claude',
        mode: t(`permissionModes.${policy === 'ask' ? 'ask' : 'accept-edits'}.name`),
        reason: 'Internal error: session ended'
      })
    )
    expect(JSON.stringify(events)).not.toContain('cannot use')
    await manager.sendPrompt(session.id, 'hi')
    expect(ControlledAgent.sent).toEqual([])
    expect(store.get().pendingPrompts).toEqual([
      expect.objectContaining({ text: 'hi', status: 'queued' })
    ])
  }
)

it.each(['wrong', 'missing'] as const)(
  'an unconfirmed %s answer stops a live session and rolls the space back',
  async (kind) => {
    const manager = newManager()
    const { session } = await manager.createTask({
      projectId,
      title: 'Confirmation',
      agent: 'claude'
    })
    const dispose = vi.spyOn(latestAgent(), 'dispose')
    if (kind === 'wrong') ControlledAgent.modeAnswer.default = 'acceptEdits'
    else ControlledAgent.omitModeOption = true
    await expect(manager.setSpacePolicy(store.get().spaces[0].id, 'ask')).rejects.toThrow(
      t('errors.permissions.unconfirmed', { agent: 'Claude', mode: t('permissionModes.ask.name') })
    )
    expect(dispose).toHaveBeenCalledOnce()
    expect(manager.getOptions(session.id)).toEqual([])
    expect(store.get().spaces[0].permissionPolicy).toBe('full')
  }
)

it('restores drift silently, defers plan changes and applies the selected mode on plan exit', async () => {
  const manager = newManager()
  const { session } = await manager.createTask({ projectId, title: 'Drift', agent: 'claude' })
  await manager.setPolicy(session.id, 'ask')
  const before = await manager.openSession(session.id)
  ControlledAgent.optionCalls = []
  latestAgent().reportMode('auto')
  await manager.transition(session.id, async () => {})
  expect(ControlledAgent.optionCalls).toEqual([['mode', 'default']])
  expect(manager.getOptions(session.id).find((o) => o.id === 'mode')).toMatchObject({
    currentValue: 'default'
  })
  expect(await manager.openSession(session.id)).toEqual(before)
  ControlledAgent.optionCalls = []
  latestAgent().reportMode('plan')
  await manager.transition(session.id, async () => {})
  expect(ControlledAgent.optionCalls).toEqual([])
  await manager.setOption(session.id, 'effort', 'low')
  expect(ControlledAgent.optionCalls.filter(([id]) => id === 'mode')).toEqual([])
  await manager.setSpacePolicy(store.get().spaces[0].id, 'full')
  expect(ControlledAgent.optionCalls).toEqual([['effort', 'low']])
  expect(store.get().spaces[0].permissionPolicy).toBe('full')
  expect(store.get().sessions[0].policy).toBe('full')
  ControlledAgent.optionCalls = []
  latestAgent().reportMode('default')
  await manager.transition(session.id, async () => {})
  expect(ControlledAgent.optionCalls).toEqual([['mode', 'bypassPermissions']])
  manager.prepareQuit()
  ControlledAgent.loadMode = 'plan'
  ControlledAgent.optionCalls = []
  await newManager().openSession(session.id)
  expect(ControlledAgent.optionCalls.filter(([id]) => id === 'mode')).toEqual([])
})

it('a refused drift restore cancels permissions and stops the adapter', async () => {
  const manager = newManager()
  const { session } = await manager.createTask({ projectId, title: 'Stop', agent: 'claude' })
  await manager.setPolicy(session.id, 'ask')
  await manager.sendPrompt(session.id, 'HOLD')
  const agent = latestAgent()
  const pending = agent.askPermission(session.acpSessionId ?? '')
  const dispose = vi.spyOn(agent, 'dispose')
  const ended = Promise.withResolvers<unknown>()
  manager.onTurnEnd((event) => {
    ended.resolve(event.error)
  })
  ControlledAgent.refusedModes.set('default', 'refused')
  const failed = status(session.id, 'error')
  agent.reportMode('auto')
  await failed
  expect(await pending).toEqual({ outcome: { outcome: 'cancelled' } })
  expect(await ended.promise).toEqual(
    new Error(
      t('errors.permissions.failed', {
        agent: 'Claude',
        mode: t('permissionModes.ask.name'),
        reason: 'refused'
      })
    )
  )
  expect(dispose).toHaveBeenCalledOnce()
  expect(manager.getOptions(session.id)).toEqual([])
})

it.each(['claude', 'codex'] as const)(
  '%s posts next-turn notice only for a real Codex change during a sent turn',
  async (agent) => {
    const manager = newManager()
    const { session } = await manager.createTask({ projectId, title: 'Next', agent })
    await manager.setPolicy(session.id, 'ask')
    await manager.sendPrompt(session.id, 'HOLD')
    await manager.setPolicy(session.id, 'full')
    await manager.setPolicy(session.id, 'full')
    const text = JSON.stringify(await manager.openSession(session.id))
    expect((text.match(/when the current turn ends/g) ?? []).length).toBe(agent === 'codex' ? 1 : 0)
  }
)

it.each(['ask', 'accept-edits', 'approve-for-me'] as const)(
  '%s shows a permission card',
  async (policy) => {
    const manager = newManager()
    const { session } = await manager.createTask({ projectId, title: 'Card', agent: 'claude' })
    await manager.setPolicy(session.id, policy)
    const request = waitFor((event) => event.type === 'permission-request')
    await manager.sendPrompt(session.id, 'PERMISSION')
    await request
    expect(manager.getPendingAttention().requests).toHaveLength(1)
  }
)

it('changing modes sends the agent no text', async () => {
  const manager = newManager()
  const { session } = await manager.createTask({ projectId, title: 'No text', agent: 'claude' })
  await promptUntilIdle(manager, session.id, 'first')
  ControlledAgent.sent = []
  for (const policy of PERMISSION_POLICIES)
    await manager.setSpacePolicy(store.get().spaces[0].id, policy)
  await promptUntilIdle(manager, session.id, 'hello')
  expect(ControlledAgent.sent).toEqual([{ text: 'hello', images: [] }])
})

it.each(['unlisted', 'refused'] as const)(
  'Full access %s by Claude fails without changing the policy',
  async (kind) => {
    store.update((draft) => {
      draft.spaces[0].permissionPolicy = 'ask'
    })
    const manager = newManager()
    const { session } = await manager.createTask({
      projectId,
      title: 'Refuse full',
      agent: 'claude'
    })
    if (kind === 'unlisted') ControlledAgent.unlisted.add('bypassPermissions')
    else ControlledAgent.refusedModes.set('bypassPermissions', 'Disabled by settings.')
    const message =
      kind === 'unlisted'
        ? t('errors.permissions.unavailable', {
            agent: 'Claude',
            mode: t('permissionModes.full.name')
          })
        : t('errors.permissions.failed', {
            agent: 'Claude',
            mode: t('permissionModes.full.name'),
            reason: 'Disabled by settings'
          })
    await expect(manager.setSpacePolicy(store.get().spaces[0].id, 'full')).rejects.toThrow(
      t('errors.spacePolicyRefused', { message })
    )
    expect(store.get().sessions[0].policy).toBe('ask')
    expect(store.get().spaces[0].permissionPolicy).toBe('ask')
    expect(manager.getOptions(session.id).find((o) => o.id === 'mode')).toMatchObject({
      currentValue: 'default'
    })
    store.update((draft) => {
      draft.spaces[0].permissionPolicy = 'full'
    })
    const { session: failedSession } = await manager.createTask({
      projectId,
      title: 'Failed start',
      agent: 'claude'
    })
    await manager.sendPrompt(failedSession.id, 'hi')
    expect(
      store.get().pendingPrompts.filter((prompt) => prompt.sessionId === failedSession.id)
    ).toEqual([expect.objectContaining({ text: 'hi', status: 'queued' })])
    expect(store.get().sessions.at(-1)?.status).toBe('error')
    expect(JSON.stringify(events)).toContain(message)
    expect(ControlledAgent.sent).toEqual([])
  }
)

it('fallback recovers at turn start and notices a later fallback again', async () => {
  store.update((draft) => {
    draft.spaces[0].permissionPolicy = 'approve-for-me'
  })
  ControlledAgent.refusedModes.set('auto', 'Fast mode is on')
  const manager = newManager()
  const { session } = await manager.createTask({ projectId, title: 'Retry', agent: 'claude' })
  ControlledAgent.optionCalls = []
  latestAgent().reportOptions({ effort: 'high' })
  await manager.transition(session.id, async () => {})
  expect(ControlledAgent.optionCalls).toEqual([])
  await manager.setOption(session.id, 'effort', 'high')
  expect(ControlledAgent.optionCalls).toEqual([
    ['effort', 'high'],
    ['mode', 'auto'],
    ['mode', 'acceptEdits']
  ])
  ControlledAgent.refusedModes.clear()
  ControlledAgent.optionCalls = []
  const prompt = vi.spyOn(latestAgent(), 'prompt')
  const gate = ControlledAgent.hold('prompt')
  const idle = status(session.id, 'idle')
  await manager.sendPrompt(session.id, 'hello')
  await gate.reached.promise
  expect(ControlledAgent.optionCalls).toEqual([['mode', 'auto']])
  gate.release.resolve()
  await idle
  expect(manager.getOptions(session.id).find((o) => o.id === 'mode')).toMatchObject({
    currentValue: 'auto'
  })
  expect(prompt).toHaveBeenCalledOnce()
  ControlledAgent.refusedModes.set('auto', 'Fast mode is on')
  ControlledAgent.optionCalls = []
  latestAgent().reportMode('acceptEdits')
  await manager.transition(session.id, async () => {})
  expect(ControlledAgent.optionCalls).toEqual([
    ['mode', 'auto'],
    ['mode', 'acceptEdits']
  ])
  expect(
    JSON.stringify(await manager.openSession(session.id)).match(/cannot use/g) ?? []
  ).toHaveLength(2)
})

it('a failed turn-start restore stops the adapter and keeps the prompt queued', async () => {
  store.update((draft) => {
    draft.spaces[0].permissionPolicy = 'approve-for-me'
  })
  ControlledAgent.modeAnswer.auto = 'acceptEdits'
  const manager = newManager()
  const { session } = await manager.createTask({
    projectId,
    title: 'Retry failure',
    agent: 'claude'
  })
  const dispose = vi.spyOn(latestAgent(), 'dispose')
  ControlledAgent.sessionEnded = true
  const failed = status(session.id, 'error')
  await manager.sendPrompt(session.id, 'queued')
  await failed
  expect(dispose).toHaveBeenCalledOnce()
  expect(ControlledAgent.sent).toEqual([])
  expect(store.get().pendingPrompts).toEqual([
    expect.objectContaining({ text: 'queued', status: 'queued' })
  ])
})

it('a failed option restore and an absent mode stop the live adapter', async () => {
  const manager = newManager()
  const { session } = await manager.createTask({
    projectId,
    title: 'Missing mode',
    agent: 'claude'
  })
  const agent = latestAgent()
  vi.spyOn(agent, 'setConfigOption').mockResolvedValueOnce([])
  const dispose = vi.spyOn(agent, 'dispose')
  await expect(manager.setOption(session.id, 'model', 'small')).rejects.toThrow(
    t('errors.permissions.noModes', { agent: 'Claude', mode: t('permissionModes.full.name') })
  )
  expect(store.get().sessions[0].status).toBe('error')
  expect(dispose).toHaveBeenCalledOnce()
  expect(manager.getOptions(session.id)).toEqual([])
})

it('the adapter fallback line does not acknowledge a sent turn or notify limits', async () => {
  const limits = { observeLiveEvent: vi.fn(), onExhausted: vi.fn(), setRunning: vi.fn() }
  const manager = newManager({ limits })
  const { session } = await manager.createTask({ projectId, title: 'Receipt', agent: 'claude' })
  const gate = ControlledAgent.hold('prompt')
  await manager.sendPrompt(session.id, 'waiting')
  await gate.reached.promise
  const before = await manager.openSession(session.id)
  latestAgent().emit('update', {
    sessionId: session.acpSessionId ?? '',
    update: {
      sessionUpdate: 'agent_message_chunk',
      content: { type: 'text', text: CLAUDE_AUTO_FALLBACK_LINE },
      _meta: { example: true }
    }
  })
  expect(await manager.openSession(session.id)).toEqual(before)
  expect(limits.observeLiveEvent).not.toHaveBeenCalled()
  manager.prepareQuit()
  expect(store.get().pendingPrompts).toEqual([
    expect.objectContaining({ text: 'waiting', status: 'queued' })
  ])
  gate.release.resolve()
})

it('a stopped adapter cannot send permissions or mode updates into its replacement', async () => {
  const manager = newManager()
  const { session } = await manager.createTask({ projectId, title: 'Old adapter', agent: 'claude' })
  await manager.setPolicy(session.id, 'ask')
  const old = latestAgent()
  ControlledAgent.modeAnswer.default = 'bypassPermissions'
  await expect(manager.setPolicy(session.id, 'ask')).rejects.toThrow(
    t('errors.permissions.unconfirmed', { agent: 'Claude', mode: t('permissionModes.ask.name') })
  )
  ControlledAgent.modeAnswer = {}
  await manager.openSession(session.id)
  const before = events.length
  old.reportMode('auto')
  const response = old.askPermission(session.acpSessionId ?? '')
  expect(manager.getPendingAttention().requests).toEqual([])
  expect(await response).toEqual({ outcome: { outcome: 'cancelled' } })
  expect(events).toHaveLength(before)
})

it.each(['wrong', 'missing'] as const)(
  'an unconfirmed %s mode at start sends no prompt',
  async (kind) => {
    store.update((draft) => {
      draft.spaces[0].permissionPolicy = 'ask'
    })
    if (kind === 'wrong') ControlledAgent.modeAnswer.default = 'bypassPermissions'
    else ControlledAgent.omitModeOption = true
    const manager = newManager()
    const { session } = await manager.createTask({ projectId, title: 'Bad start', agent: 'claude' })
    expect(store.get().sessions[0].status).toBe('error')
    expect(manager.getOptions(session.id)).toEqual([])
    expect(JSON.stringify(events)).toContain(
      t('errors.permissions.unconfirmed', {
        agent: 'Claude',
        mode: t('permissionModes.ask.name')
      })
    )
    await manager.sendPrompt(session.id, 'hi')
    expect(ControlledAgent.sent).toEqual([])
    expect(store.get().pendingPrompts).toEqual([
      expect.objectContaining({ text: 'hi', status: 'queued' })
    ])
  }
)

it('an adapter exit during an Auto request never substitutes Accept edits', async () => {
  const manager = newManager()
  const { session } = await manager.createTask({ projectId, title: 'Exit', agent: 'claude' })
  ControlledAgent.optionCalls = []
  vi.spyOn(latestAgent(), 'setConfigOption').mockRejectedValueOnce(new Error('Adapter exited'))
  await expect(manager.setPolicy(session.id, 'approve-for-me')).rejects.toThrow('Adapter exited')
  expect(ControlledAgent.optionCalls).toEqual([])
  expect(store.get().sessions[0].policy).toBe('full')
  expect(JSON.stringify(await manager.openSession(session.id))).not.toContain('cannot use')
})

it('a refused fallback retries exactly once per turn and defers the retry in plan', async () => {
  store.update((draft) => {
    draft.spaces[0].permissionPolicy = 'approve-for-me'
  })
  ControlledAgent.refusedModes.set('auto', 'Fast mode is on')
  const manager = newManager()
  const { session } = await manager.createTask({ projectId, title: 'Retry count', agent: 'claude' })
  ControlledAgent.optionCalls = []
  for (const text of ['one', 'two']) {
    await promptUntilIdle(manager, session.id, text)
    expect(ControlledAgent.optionCalls).toEqual([
      ['mode', 'auto'],
      ['mode', 'acceptEdits']
    ])
    ControlledAgent.optionCalls = []
  }
  latestAgent().reportMode('plan')
  await promptUntilIdle(manager, session.id, 'planning')
  expect(ControlledAgent.optionCalls).toEqual([])
  expect(
    JSON.stringify(await manager.openSession(session.id)).match(/cannot use/g) ?? []
  ).toHaveLength(1)
})

it('a cancel during the turn-start retry sends nothing', async () => {
  store.update((draft) => {
    draft.spaces[0].permissionPolicy = 'approve-for-me'
  })
  ControlledAgent.modeAnswer.auto = 'acceptEdits'
  const manager = newManager()
  const { session } = await manager.createTask({
    projectId,
    title: 'Cancel retry',
    agent: 'claude'
  })
  const gate = ControlledAgent.hold('session/set_config_option/mode')
  const sending = manager.sendPrompt(session.id, 'hi')
  await gate.reached.promise
  await manager.cancel(session.id)
  gate.release.resolve()
  await sending
  await manager.transition(session.id, async () => {})
  expect(ControlledAgent.sent).toEqual([])
  expect(store.get().pendingPrompts.filter((prompt) => prompt.text === 'hi')).toEqual([])
  expect(store.get().sessions[0].status).not.toBe('running')
})

it('a Codex refusal of Approve for me does not fall back', async () => {
  const manager = newManager()
  const { session } = await manager.createTask({
    projectId,
    title: 'Codex refusal',
    agent: 'codex'
  })
  ControlledAgent.refusedModes.set('agent', 'Review unavailable')
  ControlledAgent.optionCalls = []
  await expect(manager.setPolicy(session.id, 'approve-for-me')).rejects.toThrow(
    t('errors.permissions.failed', {
      agent: 'Codex',
      mode: t('permissionModes.approve-for-me.name'),
      reason: 'Review unavailable'
    })
  )
  expect(ControlledAgent.optionCalls).toEqual([['mode', 'agent']])
  expect(store.get().sessions[0].policy).toBe('full')
  expect(JSON.stringify(await manager.openSession(session.id))).not.toContain('cannot use')
})

it('a plan exit offers only Allow and Deny and rejects unoffered answers', async () => {
  store.update((draft) => {
    draft.spaces[0].permissionPolicy = 'ask'
  })
  const manager = newManager()
  await manager.createTask({ projectId, title: 'Plan exit', agent: 'claude' })
  const asked = permissionAsked()
  const answer = latestAgent().planExit()
  const request = await asked
  expect(request.options.map(({ optionId }) => optionId)).toEqual(['exit-plan-default', 'reject'])
  const resolved = vi.fn()
  void answer.then(resolved)
  for (const option of ['exit-plan-clear-auto', 'exit-plan-auto', 'exit-plan-bypass', 'unknown']) {
    expect(() => manager.respondPermission(request.requestId, option)).toThrow(
      t('errors.permissions.optionNotOffered')
    )
  }
  await Promise.resolve()
  expect(resolved).not.toHaveBeenCalled()
  manager.respondPermission(request.requestId, 'exit-plan-default')
  expect(await answer).toEqual({ outcome: { outcome: 'selected', optionId: 'exit-plan-default' } })
})

it('a plan exit in a Full access space is answered with exit-plan-default', async () => {
  const manager = newManager()
  await manager.createTask({ projectId, title: 'Plan exit full', agent: 'claude' })
  expect(await latestAgent().planExit()).toEqual({
    outcome: { outcome: 'selected', optionId: 'exit-plan-default' }
  })
  expect(events.some((event) => event.type === 'permission-request')).toBe(false)
})

it('a Codex turn started on Ask still asks after a switch to Full access, and the next turn is auto-allowed', async () => {
  store.update((draft) => {
    draft.spaces[0].permissionPolicy = 'ask'
  })
  const manager = newManager()
  const { session } = await manager.createTask({ projectId, title: 'Turn policy', agent: 'codex' })
  await manager.sendPrompt(session.id, 'HOLD')
  const agent = latestAgent()
  await manager.setSpacePolicy(store.get().spaces[0].id, 'full')
  expect(useMoly.getState().runningPolicies[session.id]).toBe('ask')
  const asked = permissionAsked()
  const answer = agent.askPermission(session.acpSessionId ?? '')
  manager.respondPermission((await asked).requestId, 'reject')
  expect(await answer).toEqual({ outcome: { outcome: 'selected', optionId: 'reject' } })
  const idle = status(session.id, 'idle')
  agent.release()
  await idle
  expect(useMoly.getState().runningPolicies[session.id]).toBeUndefined()
  const requests = events.filter((event) => event.type === 'permission-request').length
  expect(await reply(manager, session.id, 'PERMISSION')).toBe('allow')
  expect(events.filter((event) => event.type === 'permission-request')).toHaveLength(requests)
})

it('a Codex turn started on Full access asks after a switch to Ask', async () => {
  const manager = newManager()
  const { session } = await manager.createTask({ projectId, title: 'Turn policy', agent: 'codex' })
  await manager.sendPrompt(session.id, 'HOLD')
  const agent = latestAgent()
  await manager.setSpacePolicy(store.get().spaces[0].id, 'ask')
  expect(useMoly.getState().runningPolicies[session.id]).toBe('full')
  const asked = permissionAsked()
  const answer = agent.askPermission(session.acpSessionId ?? '')
  manager.respondPermission((await asked).requestId, 'reject')
  expect(await answer).toEqual({ outcome: { outcome: 'selected', optionId: 'reject' } })
})

it('the running policy reaches the renderer on fallback, retry and adapter stop', async () => {
  store.update((draft) => {
    draft.spaces[0].permissionPolicy = 'approve-for-me'
  })
  ControlledAgent.refusedModes.set('auto', 'Fast mode is on')
  const manager = newManager()
  const { session } = await manager.createTask({
    projectId,
    title: 'Running fallback',
    agent: 'claude'
  })
  expect(events).toContainEqual({
    type: 'session-running-policy',
    sessionId: session.id,
    policy: 'accept-edits'
  })
  expect(useMoly.getState().runningPolicies[session.id]).toBe('accept-edits')
  expect(manager.getPendingAttention().runningPolicies).toEqual({ [session.id]: 'accept-edits' })
  ControlledAgent.refusedModes.clear()
  await manager.sendPrompt(session.id, 'HOLD')
  expect(useMoly.getState().runningPolicies[session.id]).toBeUndefined()
  expect(events).toContainEqual({
    type: 'session-running-policy',
    sessionId: session.id,
    policy: null
  })
  ControlledAgent.refusedModes.set('auto', 'Fast mode is on')
  latestAgent().reportMode('acceptEdits')
  await manager.transition(session.id, async () => {})
  expect(useMoly.getState().runningPolicies[session.id]).toBe('accept-edits')
  await manager.shutdown()
  expect(useMoly.getState().runningPolicies[session.id]).toBeUndefined()
})

it.each(['claude', 'codex'] as const)(
  'preview survives %s reaper reload with a fresh credential',
  async (agent) => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    store.update((draft) => {
      draft.settings.idleReaperMinutes = 1
    })
    const consoleOutput = ['log', 'warn', 'error', 'info', 'debug'].map((name) =>
      vi.spyOn(console, name as 'log').mockImplementation(() => {})
    )
    const tokens = new PreviewTokens()
    const issued = vi.spyOn(tokens, 'issue')
    const molylabMcp = fakeMolylabMcp()
    const spawn = vi.spyOn(AcpSession, 'spawn')
    const manager = newManager({
      launchDeps: launchDeps({
        molylabMcp,
        preview: {
          tokens,
          port: 1234,
          launcherPath: '/launcher.js',
          binPath: '/driver.js',
          nodePath: process.execPath
        }
      })
    })
    // Codex gets every Moly server from its adapter env, none over ACP.
    const acpServers = agent === 'codex' ? 'mcp:' : 'mcp:molylab,preview'
    const molylabTokens = (): string[] =>
      molylabMcp.issueToken.mock.results.map(({ value }) => value.token)
    const spawnCarries = (call: number, token: string): boolean =>
      Object.values(spawn.mock.calls[call][0].baseEnv ?? {}).some((value) => value?.includes(token))
    const { session } = await manager.createTask({ projectId, title: 'Preview', agent })
    expect(await reply(manager, session.id, 'MCP')).toBe(acpServers)
    const [firstMolylab] = molylabTokens()
    expect(spawnCarries(0, firstMolylab)).toBe(true)
    const first = issued.mock.results[0].value as string
    const identity = tokens.lookup(first)
    expect(identity).toEqual({
      sessionId: session.id,
      signal: expect.any(AbortSignal)
    })
    expect(identity?.signal.aborted).toBe(false)
    await vi.advanceTimersByTimeAsync(60_000)
    expect(tokens.lookup(first)).toBeNull()
    expect(identity?.signal.aborted).toBe(true)
    expect(molylabMcp.revoke).toHaveBeenCalledWith(session.id)
    expect(await reply(manager, session.id, 'MCP')).toBe(acpServers)
    expect(issued).toHaveBeenCalledTimes(2)
    const second = issued.mock.results[1].value as string
    expect(tokens.lookup(second)).not.toBeNull()
    expect(spawn).toHaveBeenCalledTimes(2)
    const [, secondMolylab] = molylabTokens()
    expect(secondMolylab).not.toBe(firstMolylab)
    expect(molylabMcp.revoke.mock.invocationCallOrder[0]).toBeLessThan(
      molylabMcp.issueToken.mock.invocationCallOrder[1]
    )
    expect(spawnCarries(1, secondMolylab)).toBe(true)
    expect(spawnCarries(1, firstMolylab)).toBe(false)
    if (agent === 'codex') {
      const config = spawn.mock.calls[1][0].baseEnv?.CODEX_CONFIG ?? ''
      expect(config.includes(secondMolylab) && config.includes(second)).toBe(true)
    }
    const saved = await readFile(join(root, 'state.json'), 'utf8')
    for (const token of [first, second, firstMolylab, secondMolylab]) {
      expect(saved.includes(token)).toBe(false)
      expect(JSON.stringify(events).includes(token)).toBe(false)
      expect(JSON.stringify(consoleOutput.flatMap((spy) => spy.mock.calls)).includes(token)).toBe(
        false
      )
    }
  }
)

it('failed preview launch revokes its credential', async () => {
  const tokens = new PreviewTokens()
  const issued = vi.spyOn(tokens, 'issue')
  const manager = newManager({
    launchDeps: launchDeps({
      preview: {
        tokens,
        port: 1234,
        launcherPath: '/launcher.js',
        binPath: '/driver.js',
        nodePath: process.execPath
      },
      readAccountConfig: async () => ({ file: '/cfg/.claude.json', names: ['preview'] })
    })
  })
  const { session } = await manager.createTask({
    projectId,
    title: 'Blocked preview',
    agent: 'claude'
  })
  expect(issued).toHaveBeenCalledWith(session.id)
  expect(tokens.lookup(issued.mock.results[0].value as string)).toBeNull()
  expect(ControlledAgent.instances).toHaveLength(0)
})

it.each(['quit', 'locked', 'deleted'] as const)(
  'rejects staged images after the task becomes %s',
  async (change) => {
    const { manager, id } = await imageSession()
    const saved = await images.save([png])
    const ready = Promise.withResolvers<typeof saved>()
    vi.spyOn(images, 'save').mockReturnValueOnce(ready.promise)
    const sending = manager.sendPrompt(id, 'look', [png])
    const rejected = expect(sending).rejects.toThrow()
    if (change === 'quit') manager.prepareQuit()
    else if (change === 'locked') manager.lockTask(store.get().sessions[0].taskId, 'cleanup.locked')
    else
      store.update((state) => {
        state.tasks = []
      })
    ready.resolve(saved)
    await rejected
    expect(store.get().pendingPrompts).toEqual([])
    expect(await promptImageFiles()).toEqual([])
    expect(ControlledAgent.sent).toEqual([])
  }
)

it('starts an image prompt immediately when the running turn ends during staging', async () => {
  const { manager, id } = await imageSession()
  await manager.sendPrompt(id, 'HOLD')
  const saved = await images.save([png])
  const ready = Promise.withResolvers<typeof saved>()
  vi.spyOn(images, 'save').mockReturnValueOnce(ready.promise)
  const sending = manager.enqueue(id, {
    origin: 'user',
    text: 'HOLD',
    images: [png],
    startsTurn: true
  })
  const idle = status(id, 'idle')
  latestAgent().release()
  await idle
  ready.resolve(saved)
  expect(await sending).toMatchObject({ queued: false })
  expect(ControlledAgent.sent).toEqual([
    { text: 'HOLD', images: [] },
    { text: 'HOLD', images: [png] }
  ])
})

it('stages two image prompts in send order when the second images are ready first', async () => {
  const { manager, id } = await imageSession()
  await manager.sendPrompt(id, 'HOLD')
  const firstImages = await images.save([png])
  const secondImages = await images.save([png])
  const firstReady = Promise.withResolvers<typeof firstImages>()
  const secondReady = Promise.withResolvers<typeof secondImages>()
  const save = vi
    .spyOn(images, 'save')
    .mockReturnValueOnce(firstReady.promise)
    .mockReturnValueOnce(secondReady.promise)
  const first = manager.sendPrompt(id, 'first', [png])
  const second = manager.sendPrompt(id, 'second', [png])
  secondReady.resolve(secondImages)
  await Promise.resolve()
  expect(save).toHaveBeenCalledTimes(1)
  firstReady.resolve(firstImages)
  await Promise.all([first, second])
  expect(
    store
      .get()
      .pendingPrompts.filter((prompt) => prompt.text !== 'HOLD')
      .map((prompt) => ({
        text: prompt.text,
        images: prompt.images
      }))
  ).toEqual([
    { text: 'first', images: firstImages },
    { text: 'second', images: secondImages }
  ])
})

it('archive releases the agent, keeps history and restores without starting until the next prompt', async () => {
  vi.spyOn(Date, 'now').mockReturnValue(Date.parse('2026-11-14T12:00:00.000Z'))
  const manager = newManager()
  const { session } = await manager.createTask({ projectId, title: 'Archive', agent: 'claude' })
  await promptUntilIdle(manager, session.id, 'remember this')
  await manager.transition(session.id, async () => {})
  const dispose = vi.spyOn(AcpSession.prototype, 'dispose')
  const before = store.get().sessions[0]
  await manager.archiveSession(session.id)
  expect(dispose).toHaveBeenCalledTimes(1)
  expect(store.get().sessions[0]).toMatchObject({
    archivedAt: expect.any(String),
    deleteAfter: '2026-12-14T12:00:00.000Z',
    acpSessionId: before.acpSessionId
  })
  const count = ControlledAgent.instances.length
  await manager.restoreSession(session.id)
  expect(store.get().sessions[0].archivedAt).toBeNull()
  expect(store.get().sessions[0].deleteAfter).toBeNull()
  expect(ControlledAgent.instances).toHaveLength(count)
  await promptUntilIdle(manager, session.id, 'again')
  expect(await manager.openSession(session.id)).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ kind: 'user', ...text('remember this') }),
      expect.objectContaining({ kind: 'agent', ...text('echo: again') })
    ])
  )
  await manager.transition(session.id, async () => {})
})

it('opening an archived session shows its history, keeps it archived and its deletion date, and starts no live agent', async () => {
  vi.spyOn(Date, 'now').mockReturnValue(Date.parse('2026-11-14T12:00:00.000Z'))
  const first = newManager()
  const { session } = await first.createTask({ projectId, title: 'Archived', agent: 'claude' })
  await promptUntilIdle(first, session.id, 'remember this')
  await first.transition(session.id, async () => {})
  await first.archiveSession(session.id)
  const { archivedAt: archivedAtBefore } = store.get().sessions[0]
  await first.shutdown()

  const dispose = vi.spyOn(AcpSession.prototype, 'dispose')
  const created = ControlledAgent.instances.length
  const manager = newManager()
  expect(await manager.openSession(session.id)).toEqual(
    expect.arrayContaining([expect.objectContaining({ kind: 'user', ...text('remember this') })])
  )
  await manager.transition(session.id, async () => {})
  const { archivedAt, deleteAfter } = store.get().sessions[0]
  expect({ archivedAt, deleteAfter }).toEqual({
    archivedAt: archivedAtBefore,
    deleteAfter: '2026-12-14T12:00:00.000Z'
  })
  expect(dispose).toHaveBeenCalledTimes(ControlledAgent.instances.length - created)
  await expect(manager.sendPrompt(session.id, 'more')).rejects.toThrow(
    t('errors.archive.restoreFirst')
  )
})

it('archive refuses a turn and an active transition with a clear reason', async () => {
  const manager = newManager()
  const { session } = await manager.createTask({
    projectId,
    title: 'Busy archive',
    agent: 'claude'
  })
  store.update((draft) => {
    draft.sessions[0].status = 'running'
  })
  await expect(manager.archiveSession(session.id)).rejects.toThrow(t('errors.archive.busy'))
  store.update((draft) => {
    draft.sessions[0].status = 'idle'
  })
  const entered = Promise.withResolvers<void>()
  const release = Promise.withResolvers<void>()
  const switching = manager.whenIdle(session.id, async () => {
    entered.resolve()
    await release.promise
  })
  await entered.promise
  try {
    await expect(manager.archiveSession(session.id)).rejects.toThrow(t('errors.archive.busy'))
    expect(store.get().sessions[0].archivedAt).toBeNull()
  } finally {
    release.resolve()
    await switching
  }
})

it('archive refuses non-turn background work', async () => {
  const manager = newManager()
  const { session } = await manager.createTask({ projectId, title: 'Background', agent: 'claude' })
  await promptUntilIdle(manager, session.id, 'start')
  await manager.transition(session.id, async () => {})
  background(ControlledAgent.instances[0], session.acpSessionId ?? '', {
    ...asyncTurn,
    taskType: 'unknown-workflow'
  })
  await expect(manager.archiveSession(session.id)).rejects.toThrow(t('errors.archive.busy'))
  expect(store.get().sessions[0].archivedAt).toBeNull()
})

it('archived sessions queue reports and prompts from another session without starting', async () => {
  const manager = newManager()
  const { session } = await manager.createTask({ projectId, title: 'Queue', agent: 'claude' })
  const { session: sender } = await manager.createTask({
    projectId,
    title: 'Sender',
    agent: 'claude'
  })
  await manager.archiveSession(session.id)
  const count = ControlledAgent.instances.length
  for (const startsTurn of [false, true]) {
    await expect(
      manager.enqueue(session.id, {
        origin: 'message',
        text: String(startsTurn),
        fromSessionId: sender.id,
        startsTurn
      })
    ).resolves.toMatchObject({ queued: true })
  }
  await manager.transition(session.id, async () => {})
  expect(store.get().pendingPrompts).toMatchObject([
    { sessionId: session.id, fromSessionId: sender.id, startsTurn: false },
    { sessionId: session.id, fromSessionId: sender.id, startsTurn: true }
  ])
  expect(ControlledAgent.instances).toHaveLength(count)
  expect(store.get().sessions.find(({ id }) => id === session.id)?.status).not.toBe('running')
})

it('archive refuses a superseded session', async () => {
  const manager = newManager()
  const { session } = await manager.createTask({ projectId, title: 'Previous', agent: 'claude' })
  store.update((draft) => {
    draft.sessions[0].supersededBy = 'successor'
  })
  await expect(manager.archiveSession(session.id)).rejects.toThrow(t('compact.readOnly'))
  expect(store.get().sessions[0].archivedAt).toBeNull()
})

it('a nested primary is reserved from preparation until exit, blocks removal and skips provisioning', async () => {
  await addClaudeAccount('nested')
  store.update((draft) => {
    const account = draft.aiAccounts.find(({ id }) => id === 'nested')
    if (!account) throw new Error('Missing fixture account')
    account.vendor = 'codex'
    draft.spaces[0].identity.codexAccountIds = ['nested']
  })
  const preparing = Promise.withResolvers<void>()
  const release = Promise.withResolvers<void>()
  const provision = vi.fn(async () => {})
  const manager = newManager({
    launchDeps: launchDeps({
      provision,
      hasRemote: async () => {
        preparing.resolve()
        await release.promise
        return false
      }
    })
  })
  const creating = manager.createTask({ projectId, title: 'Nested', agent: 'claude' })
  await preparing.promise
  try {
    expect(manager.isAccountInUse('nested')).toBe(true)
    await expect(accountsOf(manager).remove('codex', 'nested')).rejects.toThrow(
      t('errors.accountInUse')
    )
  } finally {
    release.resolve()
    await creating
  }
  const first = latestAgent()
  const { task } = await creating
  await manager.createSession(task.id, 'codex')
  expect(provision).not.toHaveBeenCalled()
  latestAgent().emit('exit', 0, new Error('exited'))
  expect(manager.isAccountInUse('nested')).toBe(true)
  const exited = Promise.withResolvers<void>()
  vi.spyOn(first, 'dispose').mockReturnValue(exited.promise)
  const shutdown = manager.shutdown()
  await new Promise<void>((resolve) => setImmediate(resolve))
  expect(manager.isAccountInUse('nested')).toBe(true)
  exited.resolve()
  await shutdown
  expect(manager.isAccountInUse('nested')).toBe(false)
})

it('a request answered twice, or cancelled by a stop and then allowed, resolves once with the first outcome', async () => {
  const manager = newManager()
  const { session } = await manager.createTask({ projectId, title: 'Twice', agent: 'claude' })
  await manager.setPolicy(session.id, 'ask')
  await manager.sendPrompt(session.id, 'HOLD')
  const agent = latestAgent()
  const resolved = (): number =>
    events.filter((event) => event.type === 'permission-resolved').length

  const first = permissionAsked()
  const answered = agent.askPermission(session.acpSessionId ?? '')
  const answeredId = (await first).requestId
  manager.respondPermission(answeredId, 'reject')
  expect(() => manager.respondPermission(answeredId, 'allow')).not.toThrow()
  expect(await answered).toEqual({ outcome: { outcome: 'selected', optionId: 'reject' } })
  expect(resolved()).toBe(1)

  const second = permissionAsked()
  const stopped = agent.askPermission(session.acpSessionId ?? '')
  const stoppedId = (await second).requestId
  await manager.cancel(session.id)
  expect(() => manager.respondPermission(stoppedId, 'allow')).not.toThrow()
  expect(await stopped).toEqual({ outcome: { outcome: 'cancelled' } })
  expect(resolved()).toBe(2)
})

async function grokSession(
  policy: (typeof PERMISSION_POLICIES)[number],
  deps: Partial<SessionManagerDeps> = {}
): Promise<{ manager: SessionManager; sessionId: string; worktree: string }> {
  vi.stubEnv('MOLY_HOME', join(root, 'molylab'))
  await mkdir(join(root, 'accounts', 'grok', 'g1'), { recursive: true })
  store.update((draft) => {
    draft.aiAccounts.push({
      id: 'g1',
      vendor: 'grok',
      label: 'g1',
      configDir: join(root, 'accounts', 'grok', 'g1'),
      email: null,
      createdAt: new Date().toISOString()
    })
    draft.spaces[0].identity.grokAccountId = 'g1'
    draft.spaces[0].permissionPolicy = policy
  })
  const manager = newManager(deps)
  const { task, session } = await manager.createTask({ projectId, title: 'Grok', agent: 'grok' })
  return { manager, sessionId: session.id, worktree: task.worktreePath }
}

it('records each Grok turn by account and keeps the total after its session is deleted', async () => {
  const { manager, sessionId } = await grokSession('full')
  ControlledAgent.usage = {
    totalTokens: 1500,
    modelUsage: { 'grok-4': { costUsdTicks: 5.7e9, totalTokens: 1500 } }
  }
  await promptUntilIdle(manager, sessionId, 'one')
  await promptUntilIdle(manager, sessionId, 'two')
  const recorded = store.get().grokUsage
  expect(recorded).toHaveLength(2)
  expect(recorded[0]).toMatchObject({ accountId: 'g1', costUsdTicks: 5.7e9, tokens: 1500 })
  const taskId = store.get().sessions.find((session) => session.id === sessionId)?.taskId ?? ''
  await manager.createSession(taskId, 'grok')
  await vi.waitFor(() => expect(manager.removeSession(sessionId)).resolves.toBeUndefined())
  expect(store.get().sessions.some((session) => session.id === sessionId)).toBe(false)
  expect(store.get().grokUsage).toEqual(recorded)
})

it("a Grok session's agent starts under its project's sandbox profile, written into its account's sandbox.toml", async () => {
  const { manager, sessionId } = await grokSession('full')

  expect(await reply(manager, sessionId, 'ENV GROK_SANDBOX')).toBe(
    `env:GROK_SANDBOX=moly-${projectId}`
  )
  const file = await readFile(join(root, 'accounts', 'grok', 'g1', 'sandbox.toml'), 'utf8')
  expect(file).toContain(`[profiles.moly-${projectId}]`)
})

it('records nothing for a Grok turn that reports no usage', async () => {
  const { manager, sessionId } = await grokSession('full')
  await promptUntilIdle(manager, sessionId, 'one')
  expect(store.get().grokUsage).toEqual([])
})

async function askedOnCard(
  manager: SessionManager,
  sessionId: string,
  prompt: string
): Promise<PermissionRequest> {
  const asked = permissionAsked()
  const idle = status(sessionId, 'idle')
  await manager.sendPrompt(sessionId, prompt)
  const request = await asked
  manager.respondPermission(
    request.requestId,
    request.options.find(({ kind }) => kind === 'reject_once')?.optionId ?? null
  )
  await idle
  return request
}

function permissionRequests(): PermissionRequest[] {
  return events.filter((event): event is PermissionRequest => event.type === 'permission-request')
}

it('Grok in ask: WRITE reaches the card with allow-once and reject-once only; accept-edits answers WRITE and sends PERMISSION to the card; full answers both', async () => {
  const ask = await grokSession('ask')
  const request = await askedOnCard(
    ask.manager,
    ask.sessionId,
    `WRITE ${join(ask.worktree, 'a.txt')}`
  )
  expect(request.options.map(({ optionId }) => optionId)).toEqual(['allow-once', 'reject-once'])

  const edits = await grokSession('accept-edits')
  expect(
    await reply(edits.manager, edits.sessionId, `WRITE ${join(edits.worktree, 'a.txt')}`)
  ).toBe('allow-once')
  expect(permissionRequests()).toHaveLength(1)
  expect((await askedOnCard(edits.manager, edits.sessionId, 'PERMISSION')).toolKind).toBe('execute')

  const full = await grokSession('full')
  const before = permissionRequests().length
  expect(await reply(full.manager, full.sessionId, `WRITE ${join(full.worktree, 'a.txt')}`)).toBe(
    'allow-once'
  )
  expect(await reply(full.manager, full.sessionId, 'PERMISSION')).toBe('allow')
  expect(permissionRequests()).toHaveLength(before)
})

it.runIf(onMac)(
  'Grok in accept-edits: WRITE outside the worktree, through a symlink, into .git and with no locations reach the card',
  async () => {
    const { manager, sessionId, worktree } = await grokSession('accept-edits')
    await askedOnCard(manager, sessionId, 'WRITE /outside/the/worktree')
    await askedOnCard(manager, sessionId, `WRITE ${join(worktree, '..', 'elsewhere.txt')}`)
    await askedOnCard(manager, sessionId, 'WRITE')
    await symlink(join(root, 'elsewhere.txt'), join(worktree, 'notes'))
    await askedOnCard(manager, sessionId, `WRITE ${join(worktree, 'notes')}`)
    await askedOnCard(manager, sessionId, `WRITE ${join(worktree, '.git', 'config')}`)
    expect(permissionRequests()).toHaveLength(5)
  }
)

it('Grok in full: commands without locations, edits outside the worktree and into .git are approved without a card', async () => {
  const { manager, sessionId, worktree } = await grokSession('full')
  expect(await reply(manager, sessionId, 'COMMAND')).toBe('allow')
  expect(await reply(manager, sessionId, 'PERMISSION')).toBe('allow')
  expect(await reply(manager, sessionId, 'WRITE /outside/the/worktree')).toBe('allow-once')
  expect(await reply(manager, sessionId, 'WRITE')).toBe('allow-once')
  expect(await reply(manager, sessionId, `WRITE ${join(worktree, '.git', 'config')}`)).toBe(
    'allow-once'
  )
  expect(permissionRequests()).toEqual([])
})

it("Grok in full: Keychain commands and reads of another account's folder, by a link too, are refused without a card; the task's own still run", async () => {
  const foreign = join(root, 'accounts', 'claude', 'c-foreign')
  store.update((draft) => {
    draft.aiAccounts.push({
      id: 'c-foreign',
      vendor: 'claude',
      label: 'c-foreign',
      configDir: foreign,
      email: null,
      createdAt: new Date().toISOString()
    })
  })
  const { manager, sessionId, worktree } = await grokSession('full')
  expect(await reply(manager, sessionId, 'RUN security find-generic-password -s github -w')).toBe(
    'reject'
  )
  expect(await reply(manager, sessionId, `READ ${join(foreign, '.credentials.json')}`)).toBe(
    'reject'
  )
  await mkdir(foreign, { recursive: true })
  await symlink(foreign, join(worktree, 'link'))
  expect(await reply(manager, sessionId, `READ ${join(worktree, 'link', 'new.json')}`)).toBe(
    'reject'
  )
  expect(await reply(manager, sessionId, 'RUN npm test')).toBe('allow')
  expect(await reply(manager, sessionId, `READ ${join(worktree, 'a.txt')}`)).toBe('allow')
  expect(permissionRequests()).toEqual([])
  expect(
    manager
      .transcriptSnapshot(sessionId)
      .flatMap((item) => (item.kind === 'notice' ? [item.text] : []))
  ).toEqual([
    t('chat.isolationRefused', { title: 'security find-generic-password -s github -w' }),
    t('chat.isolationRefused', { title: 'Read file' }),
    t('chat.isolationRefused', { title: 'Read file' })
  ])
})

it.each(['ask', 'accept-edits'] as const)(
  'Grok in %s: a command request reaches the card',
  async (policy) => {
    const { manager, sessionId } = await grokSession(policy)
    expect((await askedOnCard(manager, sessionId, 'COMMAND')).toolKind).toBe('execute')
  }
)

it('Grok accept-edits then ask: the second WRITE reaches the card without a restart or a mode call', async () => {
  const { manager, sessionId, worktree } = await grokSession('accept-edits')
  const file = `WRITE ${join(worktree, 'a.txt')}`
  expect(await reply(manager, sessionId, file)).toBe('allow-once')
  await manager.setPolicy(sessionId, 'ask')
  await askedOnCard(manager, sessionId, file)
  expect(ControlledAgent.instances).toHaveLength(1)
  expect(ControlledAgent.optionCalls).toEqual([])
})

it('approve-for-me on Grok runs as accept-edits and the chat shows the fallback notice once', async () => {
  const { manager, sessionId, worktree } = await grokSession('approve-for-me')
  const notice = t('chat.permissionsFallback', {
    agent: 'Grok',
    wanted: t('permissionModes.approve-for-me.name'),
    mode: t('permissionModes.accept-edits.name'),
    modeLine: t('permissionModes.accept-edits.grok'),
    reason: 'it has no reviewer of its own'
  })
  await promptUntilIdle(manager, sessionId, 'hello')
  await manager.setPolicy(sessionId, 'approve-for-me')
  await promptUntilIdle(manager, sessionId, 'again')
  const chat = JSON.stringify(await manager.openSession(sessionId))
  expect(chat.split(JSON.stringify(notice).slice(1, -1))).toHaveLength(2)
  expect(store.get().sessions.at(-1)?.policy).toBe('approve-for-me')
  expect(await reply(manager, sessionId, `WRITE ${join(worktree, 'a.txt')}`)).toBe('allow-once')
})

async function heldPathCheck(): Promise<{ reached: Promise<void>; release: () => void }> {
  const actual = await vi.importActual<typeof import('../../src/main/worktree-fs')>(
    '../../src/main/worktree-fs'
  )
  const reached = Promise.withResolvers<void>()
  const release = Promise.withResolvers<void>()
  vi.mocked(isInsideWorktree).mockImplementationOnce(async (worktree, path) => {
    reached.resolve()
    await release.promise
    return actual.isInsideWorktree(worktree, path)
  })
  return { reached: reached.promise, release: () => release.resolve() }
}

it("Grok in accept-edits: a Stop while the request's path is being checked cancels it, with no automatic answer and no card", async () => {
  const { manager, sessionId } = await grokSession('accept-edits')
  const idle = status(sessionId, 'idle')
  await manager.sendPrompt(sessionId, 'HOLD')
  const held = await heldPathCheck()
  const asked = latestAgent().askPermission(store.get().sessions.at(-1)?.acpSessionId ?? '')
  await held.reached
  await manager.cancel(sessionId)
  held.release()
  expect(await asked).toEqual({ outcome: { outcome: 'cancelled' } })
  await idle
  expect(permissionRequests()).toEqual([])
})

it('Grok in accept-edits: a Stop during the dispatch save cancels a request whose path is checked meanwhile', async () => {
  const { manager, sessionId } = await grokSession('accept-edits')
  const saved = Promise.withResolvers<void>()
  const flush = vi.spyOn(store, 'flush').mockImplementationOnce(() => saved.promise)
  const sending = manager.sendPrompt(sessionId, 'HOLD')
  await vi.waitFor(() => expect(flush).toHaveBeenCalled())
  const held = await heldPathCheck()
  const asked = latestAgent().askPermission(store.get().sessions.at(-1)?.acpSessionId ?? '')
  await held.reached
  const stopping = manager.cancel(sessionId)
  held.release()
  expect(await asked).toEqual({ outcome: { outcome: 'cancelled' } })
  saved.resolve()
  await Promise.all([stopping, sending])
  expect(permissionRequests()).toEqual([])
})

it("Grok in accept-edits: a change to Ask while the request's path is being checked sends the request to the card", async () => {
  const { manager, sessionId } = await grokSession('accept-edits')
  await manager.sendPrompt(sessionId, 'HOLD')
  const held = await heldPathCheck()
  const asked = latestAgent().askPermission(store.get().sessions.at(-1)?.acpSessionId ?? '')
  await held.reached
  await manager.setPolicy(sessionId, 'ask')
  const card = permissionAsked()
  held.release()
  const first = await Promise.race([asked, card])
  expect(first).toMatchObject({ type: 'permission-request', sessionId })
  manager.respondPermission((await card).requestId, 'reject')
  expect(await asked).toEqual({ outcome: { outcome: 'selected', optionId: 'reject' } })
})

it('a Grok session starts without a mode option and its model and effort options reach the agent', async () => {
  const { manager, sessionId } = await grokSession('ask')
  expect(store.get().sessions.at(-1)?.status).toBe('idle')
  expect(manager.getOptions(sessionId).map(({ id }) => id)).toEqual(['model', 'reasoning_effort'])
  await manager.setOption(sessionId, 'model', 'small')
  await manager.setOption(sessionId, 'reasoning_effort', 'high')
  expect(await reply(manager, sessionId, 'OPTIONS')).toBe('model=small effort=high')
  expect(ControlledAgent.optionCalls).toEqual([
    ['model', 'small'],
    ['reasoning_effort', 'high']
  ])
})

it('a Grok session reloaded after the idle reaper keeps its history, options, current MCP servers and permission rule', async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  store.update((draft) => {
    draft.settings.idleReaperMinutes = 1
    withSpaceMcpServers(draft, [httpServer('linear', false)])
  })
  const { manager, sessionId, worktree } = await grokSession('accept-edits')
  await manager.setOption(sessionId, 'model', 'small')
  await manager.setOption(sessionId, 'reasoning_effort', 'high')
  await promptUntilIdle(manager, sessionId, 'hi')
  await vi.advanceTimersByTimeAsync(60_000)
  expect(ControlledAgent.instances).toHaveLength(1)
  store.update((draft) => {
    withSpaceMcpServers(draft, [httpServer('notion', false)])
  })

  expect(await reply(manager, sessionId, 'OPTIONS')).toBe('model=small effort=high')
  expect(ControlledAgent.instances).toHaveLength(2)
  expect(await reply(manager, sessionId, 'MCP')).toBe('mcp:notion')
  expect(JSON.stringify(await manager.openSession(sessionId)).match(/echo: hi/g)).toHaveLength(1)
  expect(await reply(manager, sessionId, `WRITE ${join(worktree, 'a.txt')}`)).toBe('allow-once')
  await askedOnCard(manager, sessionId, 'WRITE /outside/the/worktree')
})

it('a failing session/load on Grok shows the session start error', async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  store.update((draft) => {
    draft.settings.idleReaperMinutes = 1
  })
  const { manager, sessionId } = await grokSession('ask')
  await promptUntilIdle(manager, sessionId, 'hi')
  await vi.advanceTimersByTimeAsync(60_000)
  vi.spyOn(AcpSession.prototype, 'loadSession').mockRejectedValueOnce(new Error('load refused'))
  const refused = waitFor(
    (event): event is StatusEvent =>
      event.type === 'session-status' && event.error === 'load refused'
  )
  await manager.sendPrompt(sessionId, 'again')
  await refused
})

// The prompt each agent turn carried, without the task rules a fresh session gets first.
function sentPrompts(): string[] {
  return ControlledAgent.sent.map(({ text }) => text.split('\n\n').at(-1) ?? '')
}

async function frontendTask(
  manager: SessionManager,
  title = 'Frontend'
): Promise<{ taskId: string; main: Session; front: Session }> {
  const { task, session } = await manager.createTask({ projectId, title, agent: 'claude' })
  const { session: front } = await manager.createSession(task.id, 'claude', { frontend: true })
  return { taskId: task.id, main: session, front }
}

function agentAt(index: number): ControlledAgent {
  const agent = ControlledAgent.instances[index]
  if (!agent) throw new Error(`No agent ${index}`)
  return agent
}

const waitingNotice = t('writes.waiting', { label: 'New session' })

it('a browser owner queues its frontend batch behind sibling writes without becoming a frontend session', async () => {
  const manager = newManager()
  const { task, session: first } = await manager.createTask({
    projectId,
    title: 'Shared folder',
    agent: 'claude'
  })
  const { session: owner } = await manager.createSession(task.id, 'claude')
  await manager.sendPrompt(first.id, 'HOLD')
  const batch = '<frontend-batch>\nChange my page\n</frontend-batch>'
  expect(await manager.sendPrompt(owner.id, batch)).toMatchObject({ queued: true })
  expect(store.get().sessions.find(({ id }) => id === owner.id)?.frontend).toBe(false)
  agentAt(0).release()
  await vi.waitFor(() => expect(sentPrompts()).toContain(batch))
})

it('while main HOLDs, a frontend prompt is "queued" with the notice once and spawn is not called; releasing the HOLD runs it', async () => {
  const first = newManager()
  const { main, front } = await frontendTask(first)
  first.prepareQuit()
  const manager = newManager()
  await manager.sendPrompt(main.id, 'HOLD')
  const spawn = vi.spyOn(AcpSession, 'spawn')
  expect(await manager.sendPrompt(front.id, 'batch')).toMatchObject({ queued: true })
  expect(await manager.sendPrompt(front.id, 'second')).toMatchObject({ queued: true })
  expect(store.get().sessions.find(({ id }) => id === front.id)?.status).toBe('queued')
  expect(
    manager
      .transcriptSnapshot(front.id)
      .filter((item) => item.kind === 'notice' && item.text === waitingNotice)
  ).toHaveLength(1)
  expect(spawn).not.toHaveBeenCalled()
  ControlledAgent.instances.at(-1)?.release()
  await vi.waitFor(() => expect(sentPrompts()).toEqual(['HOLD', 'batch', 'second']), {
    timeout: PROCESS_STATE_TIMEOUT_MS
  })
  expect(spawn).toHaveBeenCalledOnce()
})

it('a main prompt sent during a frontend HOLD turn waits; deleting the waiting frontend prompt lets main dispatch at once', async () => {
  const manager = newManager()
  const { taskId, main, front } = await frontendTask(manager)
  await manager.sendPrompt(front.id, 'HOLD')
  expect(await manager.sendPrompt(main.id, 'during')).toMatchObject({ queued: true })
  expect(sentPrompts()).toEqual(['HOLD'])
  agentAt(1).release()
  await vi.waitFor(() => expect(sentPrompts()).toEqual(['HOLD', 'during']))
  await vi.waitFor(() =>
    expect(store.get().sessions.map(({ status }) => status)).toEqual(['idle', 'idle'])
  )

  const { session: helper } = await manager.createSession(taskId, 'claude')
  background(agentAt(2), helper.acpSessionId ?? '', asyncTurn)
  expect(await manager.sendPrompt(front.id, 'batch')).toMatchObject({ queued: true })
  expect(await manager.sendPrompt(main.id, 'after')).toMatchObject({ queued: true })
  expect(sentPrompts()).toEqual(['HOLD', 'during'])
  const batch = store.get().pendingPrompts.find(({ text }) => text === 'batch')
  await manager.deletePrompt(front.id, batch?.id ?? '')
  await vi.waitFor(() => expect(sentPrompts()).toEqual(['HOLD', 'during', 'after']))
  expect(store.get().sessions.find(({ id }) => id === front.id)?.status).toBe('idle')
})

it("a frontend session that goes autonomous after end_turn keeps the hold; main's queued prompt waits until the autonomous work ends", async () => {
  const manager = newManager()
  const { main, front } = await frontendTask(manager)
  const ended = Promise.withResolvers<void>()
  manager.onTurnEnd((event) => {
    if (event.sessionId === front.id) ended.resolve()
  })
  await manager.sendPrompt(front.id, 'HOLD')
  const rootId = front.acpSessionId ?? ''
  background(agentAt(1), rootId, asyncTurn)
  expect(await manager.sendPrompt(main.id, 'main')).toMatchObject({ queued: true })
  agentAt(1).release()
  await ended.promise
  await manager.transition(front.id, () => undefined)
  await manager.transition(main.id, () => undefined)
  expect(sentPrompts()).toEqual(['HOLD'])
  background(agentAt(1), rootId, {
    sessionUpdate: 'async_task_state_update',
    asyncTaskId: 'turn',
    state: 'completed'
  })
  await vi.waitFor(() => expect(sentPrompts()).toEqual(['HOLD', 'main']))
})

it("a frontend turn's turn-end handlers run before main dispatches", async () => {
  const manager = newManager()
  const { main, front } = await frontendTask(manager)
  const handled = Promise.withResolvers<void>()
  const finish = Promise.withResolvers<void>()
  manager.onTurnEnd(async (event) => {
    if (event.sessionId !== front.id) return
    handled.resolve()
    await finish.promise
  })
  await manager.sendPrompt(front.id, 'HOLD')
  await manager.sendPrompt(main.id, 'main')
  agentAt(1).release()
  await handled.promise
  expect(sentPrompts()).toEqual(['HOLD'])
  finish.resolve()
  await vi.waitFor(() => expect(sentPrompts()).toEqual(['HOLD', 'main']))
})

it('a beforeDispatch handler throwing "boom" ends the turn with "boom", keeps the prompt queued and releases; cancel while a handler runs releases', async () => {
  const manager = newManager()
  const { main, front } = await frontendTask(manager)
  const off = manager.beforeDispatch(async (sessionId) => {
    if (sessionId === front.id) throw new Error('boom')
  })
  const failed = status(front.id, 'error')
  await manager.sendPrompt(front.id, 'batch')
  expect((await failed).error).toBe('boom')
  const kept = store.get().pendingPrompts
  expect(kept).toMatchObject([{ sessionId: front.id, text: 'batch', status: 'queued' }])
  expect(await reply(manager, main.id, 'free')).toBe('echo: free')
  off()
  await manager.deletePrompt(front.id, kept[0].id)

  const entered = Promise.withResolvers<string[]>()
  const proceed = Promise.withResolvers<void>()
  manager.beforeDispatch(async (sessionId, pendingIds) => {
    if (sessionId !== front.id) return
    entered.resolve(pendingIds)
    await proceed.promise
  })
  const later = vi.fn()
  manager.beforeDispatch(async (sessionId) => {
    if (sessionId === front.id) later()
  })
  const sending = manager.sendPrompt(front.id, 'held batch')
  const pendingIds = await entered.promise
  expect(pendingIds).toEqual([store.get().pendingPrompts[0].id])
  expect(await manager.sendPrompt(main.id, 'waits')).toMatchObject({ queued: true })
  await manager.cancel(front.id)
  await vi.waitFor(() => expect(sentPrompts()).toEqual(['free', 'waits']))
  proceed.resolve()
  await sending
  expect(sentPrompts()).toEqual(['free', 'waits'])
  expect(later).not.toHaveBeenCalled()
})

it('a frontend batch waiting on a steering request runs once the steering reply arrives', async () => {
  const manager = newManager()
  const { main, front } = await frontendTask(manager)
  await manager.sendPrompt(main.id, 'HOLD')
  await manager.sendPrompt(main.id, 'adjust')
  const reply = Promise.withResolvers<unknown>()
  vi.spyOn(AcpSession.prototype, 'ext').mockReturnValueOnce(reply.promise)
  const steering = manager.steerPrompt(main.id, store.get().pendingPrompts.at(-1)?.id ?? '')
  expect(await manager.sendPrompt(front.id, 'batch')).toMatchObject({ queued: true })
  const idle = status(main.id, 'idle')
  agentAt(0).release()
  await idle
  expect(sentPrompts()).toEqual(['HOLD'])
  reply.resolve({ outcome: 'injected' })
  await steering
  await vi.waitFor(() => expect(sentPrompts()).toEqual(['HOLD', 'batch']))
})

it('main turning autonomous during a frontend hold emits an overlap { holderId: frontend, sessionId: main }', async () => {
  const manager = newManager()
  const { main, front } = await frontendTask(manager)
  const overlaps: WriteOverlap[] = []
  manager.onOverlap((overlap) => overlaps.push(overlap))
  background(agentAt(0), main.acpSessionId ?? '', asyncTurn)
  expect(overlaps).toEqual([])
  background(agentAt(0), main.acpSessionId ?? '', {
    sessionUpdate: 'async_task_state_update',
    asyncTaskId: 'turn',
    state: 'completed'
  })
  await vi.waitFor(() => expect(store.get().sessions[0].status).toBe('idle'))
  await manager.sendPrompt(front.id, 'HOLD')
  background(agentAt(0), main.acpSessionId ?? '', asyncTurn)
  expect(overlaps).toEqual([{ holderId: front.id, sessionId: main.id }])
})

it('withTaskWrite rejects "New session is editing this worktree. Try again when it finishes." during a turn; runs fn when idle; a frontend turn in task A does not block task B', async () => {
  const manager = newManager()
  const { taskId, main, front } = await frontendTask(manager)
  const idle = status(main.id, 'idle')
  await manager.sendPrompt(main.id, 'HOLD')
  await expect(manager.withTaskWrite(taskId, async () => 'early')).rejects.toThrow(
    t('writes.busy', { label: 'New session' })
  )
  agentAt(0).release()
  await idle
  expect(await manager.withTaskWrite(taskId, async () => 'written')).toBe('written')

  const other = await manager.createTask({ projectId, title: 'Other', agent: 'claude' })
  await manager.sendPrompt(front.id, 'HOLD')
  expect(await reply(manager, other.session.id, 'free')).toBe('echo: free')
  expect(await manager.withTaskWrite(other.task.id, async () => 'other')).toBe('other')
})

it('a frontend session launches without preview MCP', async () => {
  const tokens = new PreviewTokens()
  const manager = newManager({
    launchDeps: launchDeps({
      molylabMcp: fakeMolylabMcp(),
      preview: {
        tokens,
        port: 1234,
        launcherPath: '/launcher.js',
        binPath: '/driver.js',
        nodePath: process.execPath
      }
    })
  })
  const { main, front } = await frontendTask(manager)
  expect(await reply(manager, main.id, 'MCP')).toBe('mcp:molylab,preview')
  expect(await reply(manager, front.id, 'MCP')).toBe('mcp:molylab')
})

it('after the idle reaper, the reloaded frontend session stays without preview MCP', async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  store.update((draft) => {
    draft.settings.idleReaperMinutes = 1
  })
  const spawn = vi.spyOn(AcpSession, 'spawn')
  const manager = newManager({
    launchDeps: launchDeps({
      molylabMcp: fakeMolylabMcp(),
      preview: {
        tokens: new PreviewTokens(),
        port: 1234,
        launcherPath: '/launcher.js',
        binPath: '/driver.js',
        nodePath: process.execPath
      }
    })
  })
  const { front } = await frontendTask(manager)
  expect(await reply(manager, front.id, 'MCP')).toBe('mcp:molylab')
  const spawned = spawn.mock.calls.length
  await vi.advanceTimersByTimeAsync(60_000)
  expect(await reply(manager, front.id, 'MCP')).toBe('mcp:molylab')
  expect(spawn).toHaveBeenCalledTimes(spawned + 1)
})

it("a smart-compact successor of the frontend session is the task's frontend session", async () => {
  const manager = newManager()
  const { taskId, front } = await frontendTask(manager)
  const result = await manager.compact(front.id)
  if (result.mode !== 'handover') throw new Error(`Expected a handover, got ${result.mode}`)
  expect(store.get().sessions.find(({ id }) => id === result.sessionId)).toMatchObject({
    taskId,
    frontend: true
  })
  expect(store.get().sessions.filter((session) => session.frontend)).toMatchObject([
    { id: result.sessionId }
  ])
})

it('task cleanup and a direct edit exclude each other in either order', async () => {
  const manager = newManager()
  const { task } = await manager.createTask({ projectId, title: 'Owned', agent: 'claude' })
  let finishEdit = (): void => undefined
  const edit = manager.withTaskWrite(
    task.id,
    () => new Promise<string>((resolve) => (finishEdit = () => resolve('edited')))
  )
  expect(() => manager.lockTask(task.id, 'cleanup.locked')).toThrow(
    'Another edit to this worktree is running. Try again when it finishes.'
  )
  finishEdit()
  expect(await edit).toBe('edited')

  const lock = manager.lockTask(task.id, 'cleanup.locked')
  const write = vi.fn(async () => 'written')
  await expect(manager.withTaskWrite(task.id, write)).rejects.toThrow(
    'Worktree is being cleaned up'
  )
  expect(write).not.toHaveBeenCalled()
  lock.unlock()
  expect(await manager.withTaskWrite(task.id, write)).toBe('written')
})

it('refuses work on a locked task in the author’s language and tells agents in English', async () => {
  const manager = newManager()
  const { task } = await manager.createTask({ projectId, title: 'Owned', agent: 'claude' })
  const lock = manager.lockTask(task.id, 'localMerge.locked')
  setLanguage('ru')
  try {
    const refused = manager.withTaskWrite(task.id, async () => 'written')
    await expect(refused).rejects.toThrow('Работа этой сессии сливается в локальную папку')
    await expect(refused).rejects.toSatisfy(
      (error: Error) =>
        agentErrorText(error) === 'This session’s work is being merged into the local folder'
    )
  } finally {
    setLanguage('en')
    lock.unlock()
  }
})

it.each([
  ['a normal quit', true],
  ['a crash', false]
])(
  'a Codex session that never had a turn opens as a fresh session after %s instead of failing to load',
  async (_name, quits) => {
    const first = newManager()
    const { session } = await first.createTask({ projectId, title: 'Unused', agent: 'codex' })
    const staleId = store.get().sessions[0].acpSessionId
    if (quits) first.prepareQuit()

    expect(await newManager().openSession(session.id)).toEqual([])
    const stored = store.get().sessions[0]
    expect(stored.acpSessionId).not.toBe(staleId)
    expect(stored.status).not.toBe('error')
  }
)

it('a Codex session that had turns keeps resuming after a restart', async () => {
  const first = newManager()
  const { session } = await first.createTask({ projectId, title: 'Used', agent: 'codex' })
  await promptUntilIdle(first, session.id, 'hi')
  const id = store.get().sessions[0].acpSessionId
  first.prepareQuit()

  expect(lastAgentText(await newManager().openSession(session.id))).toBe('echo: hi')
  expect(store.get().sessions[0].acpSessionId).toBe(id)
})

const nameOf = (id: string): string | undefined =>
  store.get().sessions.find((s) => s.id === id)?.name

it('a new session is "New session", numbered when the name is taken in its task', async () => {
  const manager = newManager()
  const { task, session } = await manager.createTask({ projectId, title: 'Names', agent: 'claude' })
  const { session: second } = await manager.createSession(task.id, 'codex')
  expect([session.name, second.name]).toEqual(['New session', 'New session 1'])
  expect(second).toMatchObject({ nameSetByHand: false, autoTitled: false })
})

it('the first message names the session once, through its agent’s cheapest model under its own launch', async () => {
  const runTitle = vi.fn(async () => 'Fix the login redirect')
  const manager = newManager({ runTitle })
  const { session } = await manager.createTask({ projectId, title: 'Title', agent: 'claude' })
  await promptUntilIdle(manager, session.id, 'please fix the login redirect')
  await vi.waitFor(() => expect(nameOf(session.id)).toBe('Fix the login redirect'))
  await promptUntilIdle(manager, session.id, 'and the logout')
  expect(runTitle).toHaveBeenCalledOnce()
  const [agent, args, { env }] = runTitle.mock.calls[0] as unknown as Parameters<ModelRunner>
  expect(agent).toBe('claude')
  expect(args).toEqual(expect.arrayContaining(['--model', 'haiku']))
  expect(args.at(-1)).toContain('please fix the login redirect')
  expect(env['PATH']).toBeTruthy()
  expect(Object.keys(env).filter((name) => /^(MOLY_|GIT_|GH_)/.test(name))).toEqual([])
  expect(nameOf(session.id)).toBe('Fix the login redirect')
})

it('a session started from one still waiting for its title takes that title too', async () => {
  const pending = Promise.withResolvers<string>()
  const manager = newManager({ runTitle: () => pending.promise })
  const { task, session } = await manager.createTask({ projectId, title: 'Heir', agent: 'claude' })
  await promptUntilIdle(manager, session.id, 'first')
  const { session: next } = await manager.createSession(task.id, 'codex', {
    namedAfter: session.id
  })
  expect(next).toMatchObject({ name: 'New session', autoTitled: true })
  pending.resolve('Switched work')
  await vi.waitFor(() => expect(nameOf(next.id)).toBe('Switched work'))
  expect(nameOf(session.id)).toBe('Switched work')
})

it('a failed title call falls back to the first words and never holds the turn', async () => {
  const pending = Promise.withResolvers<string>()
  const manager = newManager({ runTitle: () => pending.promise })
  const { session } = await manager.createTask({ projectId, title: 'Fallback', agent: 'claude' })
  await promptUntilIdle(manager, session.id, 'rename every session from its first message please')
  expect(nameOf(session.id)).toBe('New session')
  pending.reject(new Error('timed out'))
  await vi.waitFor(() => expect(nameOf(session.id)).toBe('rename every session from its'))
})

it('the fallback session title omits image chips', async () => {
  const manager = newManager({
    runTitle: async () => {
      throw new Error('timed out')
    }
  })
  const { session } = await manager.createTask({ projectId, title: 'Fallback', agent: 'claude' })
  await promptUntilIdle(manager, session.id, 'The tray icon in [Image #1] looks off')
  await vi.waitFor(() => expect(nameOf(session.id)).toBe('The tray icon in looks'))
})

it('a name set by hand is never overwritten, and clearing it restores the default as if never renamed', async () => {
  const pending = Promise.withResolvers<string>()
  const runTitle = vi.fn(() => pending.promise)
  const manager = newManager({ runTitle })
  const { task, session } = await manager.createTask({
    projectId,
    title: 'Manual',
    agent: 'claude'
  })
  await promptUntilIdle(manager, session.id, 'first')
  manager.renameSession(session.id, '  Review  ')
  pending.resolve('Model title')
  await new Promise((resolve) => setImmediate(resolve))
  expect(nameOf(session.id)).toBe('Review')

  const { session: other } = await manager.createSession(task.id, 'claude')
  manager.renameSession(other.id, 'Kept')
  await promptUntilIdle(manager, other.id, 'hello')
  expect(runTitle).toHaveBeenCalledOnce()
  manager.renameSession(other.id, '')
  expect(store.get().sessions.find(({ id }) => id === other.id)).toMatchObject({
    name: 'New session',
    nameSetByHand: false
  })
})

it('a session Moly starts is named by its first message too, and a continuation keeps the name', async () => {
  const runTitle = vi.fn(async () => 'Spawned work')
  const manager = newManager({ runTitle })
  const { task } = await manager.createTask({ projectId, title: 'Spawn', agent: 'claude' })
  const { session } = await manager.createSession(task.id, 'claude')
  const idle = status(session.id, 'idle')
  await manager.enqueue(session.id, { origin: 'spawn', text: 'check the tests', startsTurn: true })
  await idle
  await vi.waitFor(() => expect(nameOf(session.id)).toBe('Spawned work'))
  const { session: next } = await manager.createSession(task.id, 'claude', {
    namedAfter: session.id
  })
  await promptUntilIdle(manager, next.id, 'continue')
  expect(runTitle).toHaveBeenCalledOnce()
  expect(nameOf(next.id)).toBe('Spawned work')
})

it.each(['user', 'message', 'spawn', 'continue', 'transfer', 'handoff', 'compact'] as const)(
  'automatically continues an interrupted %s turn after a process exit',
  async (origin) => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    const manager = newManager()
    const { session } = await manager.createTask({ projectId, title: 'Recovery', agent: 'claude' })
    const queued = status(session.id, 'queued')
    await manager.enqueue(session.id, {
      text: 'CRASH',
      origin,
      fromSessionId: null,
      startsTurn: true
    })
    await queued
    expect(ControlledAgent.sent.map(({ text }) => text.split('\n').at(-1))).toEqual(['CRASH'])
    const idle = status(session.id, 'idle')
    await vi.advanceTimersByTimeAsync(1000)
    await idle
    expect(ControlledAgent.sent.map(({ text }) => text.split('\n').at(-1))).toEqual([
      'CRASH',
      CONTINUE_PROMPT
    ])
    expect(events).toContainEqual({
      type: 'sessions-continued',
      reason: 'process',
      sessionIds: [session.id]
    })
  }
)

it.each(['connection', 'sleep'] as const)(
  'waits for recovery after %s before continuing',
  async (reason) => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    const manager = newManager()
    const { session } = await manager.createTask({
      projectId,
      title: 'Unavailable',
      agent: 'claude'
    })
    await manager.sendPrompt(session.id, 'HOLD')
    const queued = status(session.id, 'queued')
    manager.setRecoveryAvailability(reason !== 'connection', reason !== 'sleep')
    if (reason === 'connection')
      ControlledAgent.instances[0].emit('exit', 3, new Error('Connection reset'))
    await queued
    await vi.advanceTimersByTimeAsync(60_000)
    expect(ControlledAgent.sent.map(({ text }) => text.split('\n').at(-1))).toEqual(['HOLD'])
    const idle = status(session.id, 'idle')
    manager.setRecoveryAvailability(true, true)
    await idle
    expect(ControlledAgent.sent.map(({ text }) => text.split('\n').at(-1))).toEqual([
      'HOLD',
      CONTINUE_PROMPT
    ])
    expect(events).toContainEqual({ type: 'sessions-continued', reason, sessionIds: [session.id] })
  }
)

it.each(['timer', 'online', 'wake', 'open', 'relaunch', 'codex'] as const)(
  'waits after connection retries and continues automatically on %s with a chat notice',
  async (trigger) => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    const manager = newManager()
    const { session } = await manager.createTask({
      projectId,
      title: 'Offline',
      agent: trigger === 'codex' ? 'codex' : 'claude'
    })
    if (trigger === 'codex') await promptUntilIdle(manager, session.id, 'initial work')
    const prompt = vi
      .spyOn(AcpSession.prototype, 'prompt')
      .mockRejectedValue(
        trigger === 'codex'
          ? new RequestError(-32603, 'Connection reset', { details: 'stream disconnected' })
          : new Error('API Error: fetch failed (ECONNRESET)')
      )
    const queued = status(session.id, 'queued')
    await manager.sendPrompt(session.id, 'work')
    await queued
    for (const delay of [1000, 3000, 9000]) {
      const settled = status(session.id, 'queued')
      await vi.advanceTimersByTimeAsync(delay)
      await settled
    }
    expect(store.get().sessions[0]).toMatchObject({ status: 'queued', waitingForConnection: true })
    expect(store.get().sessions[0].recoveryExhausted).not.toBe(true)
    expect(manager.getPendingAttention().errors[session.id]).toBeUndefined()
    expect(events.filter((event) => event.type === 'sessions-continued')).toEqual([])
    if (trigger === 'codex') return
    if (trigger === 'open') {
      const started = waitFor(
        (event): event is Extract<MolyEvent, { type: 'session-activity' }> =>
          event.type === 'session-activity' &&
          event.sessionId === session.id &&
          !event.activity.startingSince
      )
      await manager.openSession(session.id)
      await started
      expect(store.get().sessions[0]).toMatchObject({
        status: 'queued',
        waitingForConnection: true
      })
    }
    if (trigger === 'relaunch') {
      manager.prepareQuit()
      prompt.mockRestore()
      store.update((draft) => {
        draft.sessions[0].waitingForConnection = true
      })
      const waitingStates: (boolean | undefined)[] = []
      store.onChange((state) => {
        waitingStates.push(state.sessions[0].waitingForConnection)
      })
      const resumed = newManager()
      const idle = status(session.id, 'idle')
      await resumed.resumeAfterLaunch()
      await idle
      expect(store.get().sessions[0].waitingForConnection).toBe(false)
      expect(ControlledAgent.sent.at(-1)?.text).toContain(CONTINUE_PROMPT)
      expect(waitingStates[0]).toBe(false)
      return
    }
    manager.setRecoveryAvailability(true, true)
    await vi.advanceTimersByTimeAsync(29_999)
    expect(prompt).toHaveBeenCalledTimes(4)
    prompt.mockRestore()
    const idle = status(session.id, 'idle')
    if (trigger === 'timer' || trigger === 'open') await vi.advanceTimersByTimeAsync(1)
    else {
      manager.setRecoveryAvailability(trigger !== 'online', trigger !== 'wake')
      manager.setRecoveryAvailability(true, true)
    }
    await idle
    expect(store.get().sessions[0].waitingForConnection).not.toBe(true)
    expect(ControlledAgent.sent.at(-1)?.text).toContain(CONTINUE_PROMPT)
    expect(events).toContainEqual({
      type: 'sessions-continued',
      reason: 'connection',
      sessionIds: [session.id]
    })
    expect(await manager.openSession(session.id)).toContainEqual(
      expect.objectContaining({
        kind: 'notice',
        text: 'Connection restored. Work continued automatically.'
      })
    )
  }
)

it('Stop cancels a scheduled continuation and survives relaunch', async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  const manager = newManager()
  const { session } = await manager.createTask({ projectId, title: 'Stopped', agent: 'claude' })
  const queued = status(session.id, 'queued')
  await manager.sendPrompt(session.id, 'CRASH')
  await queued
  await manager.cancel(session.id)
  manager.prepareQuit()
  await newManager().resumeAfterLaunch()
  await vi.advanceTimersByTimeAsync(60_000)
  expect(ControlledAgent.sent.map(({ text }) => text.split('\n').at(-1))).toEqual(['CRASH'])
})

it('restart recovery waits for the network and announces only dispatched continuations', async () => {
  const first = newManager()
  const { session } = await first.createTask({ projectId, title: 'Restart', agent: 'claude' })
  await first.sendPrompt(session.id, 'HOLD')
  first.prepareQuit()
  const resumed = newManager()
  resumed.setRecoveryAvailability(false, true)
  await resumed.resumeAfterLaunch()
  expect(events.filter((event) => event.type === 'sessions-continued')).toEqual([])
  const idle = status(session.id, 'idle')
  resumed.setRecoveryAvailability(true, true)
  await idle
  expect(events).toContainEqual({
    type: 'sessions-continued',
    reason: 'restart',
    sessionIds: [session.id]
  })
})

it('continues a helper turn interrupted by process exit after the parent turn ended', async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  const manager = newManager()
  const { session } = await manager.createTask({ projectId, title: 'Helper exit', agent: 'claude' })
  await promptUntilIdle(manager, session.id, 'work')
  const agent = ControlledAgent.instances[0]
  spawnHelper(agent, session.acpSessionId ?? '', 'child:1', 'Reviewer')
  const queued = status(session.id, 'queued')
  agent.emit('exit', 3, new Error('Agent process exited'))
  await queued
  const idle = status(session.id, 'idle')
  await vi.advanceTimersByTimeAsync(1000)
  await idle
  expect(ControlledAgent.sent.at(-1)?.text).toContain(CONTINUE_PROMPT)
})

it('a crash preserves background work even without a dispatched prompt', async () => {
  const first = newManager()
  const { session } = await first.createTask({
    projectId,
    title: 'Background crash',
    agent: 'claude'
  })
  await promptUntilIdle(first, session.id, 'work')
  background(ControlledAgent.instances[0], session.acpSessionId ?? '', asyncTurn)
  expect(store.get().pendingPrompts).toEqual([])
  await store.flush()
  first.prepareQuit()
  openStore()
  const resumed = newManager()
  const idle = status(session.id, 'idle')
  await resumed.resumeAfterLaunch()
  await idle
  expect(events).toContainEqual({
    type: 'sessions-continued',
    reason: 'restart',
    sessionIds: [session.id]
  })
})

it('a crash after a Stop does not continue background work', async () => {
  const first = newManager()
  const { session } = await first.createTask({
    projectId,
    title: 'Background crash',
    agent: 'claude'
  })
  await promptUntilIdle(first, session.id, 'work')
  background(latestAgent(), session.acpSessionId ?? '', shellTask)
  await first.cancel(session.id)
  await store.flush()
  first.prepareQuit()
  openStore()
  await newManager().resumeAfterLaunch()
  expect(ControlledAgent.sent).toHaveLength(1)
  expect(events.filter((event) => event.type === 'sessions-continued')).toEqual([])
})

it.each(['shell', 'helper', 'state-only'])(
  'persists a reported %s after the turn ends and continues it after quit',
  async (kind) => {
    const first = newManager()
    const { session } = await first.createTask({ projectId, title: 'Background', agent: 'claude' })
    await promptUntilIdle(first, session.id, 'work')
    const agent = latestAgent()
    const rootId = session.acpSessionId ?? ''
    if (kind === 'helper') spawnHelper(agent, rootId, 'child:1', 'Reviewer')
    else
      background(
        agent,
        rootId,
        kind === 'state-only'
          ? { sessionUpdate: 'async_task_state_update', asyncTaskId: 'task', state: 'running' }
          : shellTask
      )
    expect(store.get().sessions[0].backgroundWork).toBe(true)
    await store.flush()
    expect(
      parseState(await readFile(join(root, 'state.json'), 'utf8'))?.sessions[0].backgroundWork
    ).toBe(true)
    expect(await first.shutdown()).toEqual({})
    openStore()
    const resumed = newManager()
    const idle = status(session.id, 'idle')
    await resumed.resumeAfterLaunch()
    await idle
    expect(ControlledAgent.sent.at(-1)?.text).toContain(CONTINUE_PROMPT)
    expect(events.filter((event) => event.type === 'sessions-continued')).toEqual([
      {
        type: 'sessions-continued',
        reason: 'restart',
        sessionIds: [session.id]
      }
    ])
  }
)

it.each(['completed', 'stopped', 'permission'] as const)(
  'does not continue background work after quit when %s',
  async (state) => {
    const first = newManager()
    const { session } = await first.createTask({ projectId, title: 'Background', agent: 'claude' })
    await promptUntilIdle(first, session.id, 'work')
    const agent = latestAgent()
    const rootId = session.acpSessionId ?? ''
    background(agent, rootId, shellTask)
    if (state === 'completed')
      background(agent, rootId, {
        sessionUpdate: 'async_task_state_update',
        asyncTaskId: 'shell-1',
        state: 'completed'
      })
    if (state === 'stopped') await first.cancel(session.id)
    if (state === 'permission') {
      await first.setPolicy(session.id, 'ask')
      const asked = permissionAsked()
      void agent.askPermission(rootId)
      await asked
    }
    if (state === 'completed') expect(store.get().sessions[0].backgroundWork).toBeFalsy()
    expect(await first.shutdown()).toEqual({})
    openStore()
    await newManager().resumeAfterLaunch()
    expect(ControlledAgent.sent).toHaveLength(1)
    expect(events.filter((event) => event.type === 'sessions-continued')).toEqual([])
  }
)

it('a permission wait survives a process exit without an automatic continuation', async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  const manager = newManager()
  const { session } = await manager.createTask({ projectId, title: 'Approval', agent: 'claude' })
  await manager.setPolicy(session.id, 'ask')
  const asked = permissionAsked()
  await manager.sendPrompt(session.id, 'PERMISSION')
  await asked
  const failed = status(session.id, 'error')
  ControlledAgent.instances[0].emit('exit', 3, new Error('Agent process exited'))
  await failed
  await vi.advanceTimersByTimeAsync(60_000)
  expect(ControlledAgent.sent).toHaveLength(1)
})

it.each(['sleep', 'offline', 'exit'] as const)(
  'a live shell after a finished turn does not continue on %s',
  async (cause) => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    const manager = newManager()
    const { session } = await manager.createTask({ projectId, title: 'Shell', agent: 'claude' })
    await promptUntilIdle(manager, session.id, 'work')
    background(ControlledAgent.instances[0], session.acpSessionId ?? '', {
      ...asyncTurn,
      taskType: 'shell',
      name: 'npm run dev'
    })
    expect(store.get().sessions[0].backgroundWork).toBe(true)
    if (cause === 'exit') {
      const failed = status(session.id, 'error')
      ControlledAgent.instances[0].emit('exit', 3, new Error('Agent process exited'))
      await failed
    } else {
      manager.setRecoveryAvailability(cause !== 'offline', cause !== 'sleep')
      manager.setRecoveryAvailability(true, true)
    }
    await vi.advanceTimersByTimeAsync(60_000)
    expect(ControlledAgent.sent).toHaveLength(1)
    expect(events.filter((event) => event.type === 'sessions-continued')).toEqual([])
  }
)

it('brief offline polls do not stop a running turn', async () => {
  const manager = newManager()
  const { session } = await manager.createTask({ projectId, title: 'Network', agent: 'claude' })
  await manager.sendPrompt(session.id, 'HOLD')
  const dispose = vi.spyOn(ControlledAgent.instances[0], 'dispose')
  manager.setRecoveryAvailability(false, true)
  manager.setRecoveryAvailability(false, true)
  manager.setRecoveryAvailability(true, true)
  expect(dispose).not.toHaveBeenCalled()
  const idle = status(session.id, 'idle')
  ControlledAgent.instances[0].release()
  await idle
  expect(ControlledAgent.sent).toHaveLength(1)
})

it.each([false, true])('permission crash allows later Moly work (restart: %s)', async (restart) => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  let manager = newManager()
  const { session } = await manager.createTask({
    projectId,
    title: 'Permission queue',
    agent: 'claude'
  })
  await manager.setPolicy(session.id, 'ask')
  const asked = permissionAsked()
  await manager.sendPrompt(session.id, 'PERMISSION')
  await asked
  const failed = status(session.id, 'error')
  ControlledAgent.instances[0].emit('exit', 3, new Error('Agent process exited'))
  await failed
  expect(store.get().sessions[0].continuationBlocked).toBe(false)
  if (restart) {
    manager.prepareQuit()
    manager = newManager()
    await manager.resumeAfterLaunch()
  }
  const idle = status(session.id, 'idle')
  await manager.enqueue(session.id, {
    text: 'Moly work',
    origin: 'message',
    fromSessionId: null,
    startsTurn: true
  })
  await idle
  await vi.advanceTimersByTimeAsync(60_000)
  expect(ControlledAgent.sent.map(({ text }) => text.split('\n').at(-1))).toEqual([
    'PERMISSION',
    'Moly work'
  ])
})

it.each(['max_tokens', 'refusal', 'cancelled'])(
  'clears recovery after a retried request ends with %s',
  async (stopReason) => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    const manager = newManager()
    const { session } = await manager.createTask({ projectId, title: 'Turn end', agent: 'claude' })
    const prompt = vi
      .spyOn(AcpSession.prototype, 'prompt')
      .mockRejectedValueOnce(new Error('Connection reset'))
      .mockResolvedValueOnce({ stopReason })
      .mockRejectedValueOnce(new Error('Other failure'))
    const queued = status(session.id, 'queued')
    await manager.sendPrompt(session.id, 'work')
    await queued
    const idle = status(session.id, 'idle')
    await vi.advanceTimersByTimeAsync(1000)
    await idle
    const failed = status(session.id, 'error')
    await manager.enqueue(session.id, {
      text: 'Next',
      origin: 'message',
      fromSessionId: null,
      startsTurn: true
    })
    await failed
    await vi.advanceTimersByTimeAsync(60_000)
    expect(prompt).toHaveBeenCalledTimes(3)
    expect(events.filter((event) => event.type === 'sessions-continued')).toHaveLength(
      stopReason === 'cancelled' ? 0 : 1
    )
  }
)

it.each(['AskUserQuestion', 'request_user_input', 'ask_user_question', 'Asking for your input'])(
  'does not continue a pending %s after exit',
  async (title) => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    const manager = newManager()
    const { session } = await manager.createTask({ projectId, title: 'Question', agent: 'claude' })
    await manager.sendPrompt(session.id, 'HOLD')
    ControlledAgent.instances[0].emit('update', {
      sessionId: session.acpSessionId ?? '',
      update: {
        sessionUpdate: 'tool_call',
        toolCallId: 'question',
        title,
        status: 'in_progress',
        kind: 'other'
      }
    })
    const failed = status(session.id, 'error')
    ControlledAgent.instances[0].emit('exit', 3, new Error('Agent process exited'))
    await failed
    await vi.advanceTimersByTimeAsync(60_000)
    expect(ControlledAgent.sent).toHaveLength(1)
  }
)

it('batches restart continuations into one main event', async () => {
  const manager = newManager()
  const ids: string[] = []
  for (const title of ['First', 'Second']) {
    const { session } = await manager.createTask({ projectId, title, agent: 'claude' })
    ids.push(session.id)
    await manager.sendPrompt(session.id, 'HOLD')
  }
  manager.prepareQuit()
  await newManager().resumeAfterLaunch()
  const notices = events.filter((event) => event.type === 'sessions-continued')
  // Sessions are listed in the order they confirm, which the agents decide.
  const sorted = notices.map((notice) =>
    notice.type === 'sessions-continued'
      ? { ...notice, sessionIds: [...notice.sessionIds].sort() }
      : notice
  )
  expect(sorted).toEqual([
    { type: 'sessions-continued', reason: 'restart', sessionIds: [...ids].sort() }
  ])
})

it('preserves a pending permission through sleep', async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  const manager = newManager()
  const { session } = await manager.createTask({
    projectId,
    title: 'Sleeping approval',
    agent: 'claude'
  })
  await manager.setPolicy(session.id, 'ask')
  const asked = permissionAsked()
  await manager.sendPrompt(session.id, 'PERMISSION')
  await asked
  const dispose = vi.spyOn(ControlledAgent.instances[0], 'dispose')
  manager.setRecoveryAvailability(true, false)
  await manager.transition(session.id, async () => {})
  expect(dispose).not.toHaveBeenCalled()
  expect(manager.getPendingAttention().requests).toHaveLength(1)
  manager.setRecoveryAvailability(true, true)
  await vi.advanceTimersByTimeAsync(60_000)
  expect(ControlledAgent.sent).toHaveLength(1)
  expect(store.get().sessions[0].continuationBlocked).toBe(true)
})

it('surfaces disposal failure during the retry pause', async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  const manager = newManager()
  const { session } = await manager.createTask({
    projectId,
    title: 'Failed disposal',
    agent: 'claude'
  })
  await manager.sendPrompt(session.id, 'HOLD')
  vi.spyOn(ControlledAgent.instances[0], 'dispose').mockRejectedValueOnce(
    new Error('Disposal failed')
  )
  const failed = status(session.id, 'error')
  manager.setRecoveryAvailability(true, false)
  await failed
  expect(events).toContainEqual(
    expect.objectContaining({
      type: 'session-status',
      sessionId: session.id,
      error: 'Disposal failed'
    })
  )
})

it('does not announce connection recovery when every retry fails', async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  const manager = newManager()
  const { session } = await manager.createTask({
    projectId,
    title: 'Retry notice',
    agent: 'claude'
  })
  vi.spyOn(AcpSession.prototype, 'prompt').mockRejectedValue(new Error('Connection reset'))
  const queued = status(session.id, 'queued')
  await manager.sendPrompt(session.id, 'work')
  await queued
  for (const delay of [1000, 3000, 9000, 30_000, 60_000, 120_000, 240_000, 300_000]) {
    const settled = status(session.id, 'queued')
    await vi.advanceTimersByTimeAsync(delay)
    await settled
  }
  expect(events.filter((event) => event.type === 'sessions-continued')).toEqual([])
})

it('does not label a paused limit continuation as restart recovery', async () => {
  const manager = newManager()
  const { session } = await manager.createTask({ projectId, title: 'Paused', agent: 'claude' })
  await manager.sendPrompt(session.id, 'HOLD')
  manager.prepareQuit()
  store.update((draft) => {
    draft.sessions[0].pausedUntil = '2099-01-01T00:00:00.000Z'
  })
  const resumed = newManager()
  await resumed.resumeAfterLaunch()
  store.update((draft) => {
    draft.sessions[0].pausedUntil = null
  })
  const idle = status(session.id, 'idle')
  await resumed.enqueue(session.id, {
    text: CONTINUE_PROMPT,
    origin: 'continue',
    fromSessionId: null,
    startsTurn: true
  })
  await idle
  expect(events.filter((event) => event.type === 'sessions-continued')).toEqual([])
})

it.each(['connection', 'sleep'] as const)(
  'batches two sessions returning after %s',
  async (reason) => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    const manager = newManager()
    const ids: string[] = []
    for (const title of ['One', 'Two']) {
      const { session } = await manager.createTask({ projectId, title, agent: 'claude' })
      ids.push(session.id)
      await manager.sendPrompt(session.id, 'HOLD')
    }
    const queued = ids.map((id) => status(id, 'queued'))
    manager.setRecoveryAvailability(reason !== 'connection', reason !== 'sleep')
    if (reason === 'connection')
      for (const agent of [...ControlledAgent.instances])
        agent.emit('exit', 3, new Error('Connection reset'))
    await Promise.all(queued)
    await vi.advanceTimersByTimeAsync(1000)
    const idle = ids.map((id) => status(id, 'idle'))
    manager.setRecoveryAvailability(true, true)
    await Promise.all(idle)
    const notices = events.filter((event) => event.type === 'sessions-continued')
    expect(notices).toHaveLength(1)
    expect(notices[0]).toEqual({
      type: 'sessions-continued',
      reason,
      sessionIds: expect.arrayContaining(ids)
    })
  }
)

it('a persisted permission wait discards its interrupted turn but runs queued Moly work', async () => {
  const manager = newManager()
  const { session } = await manager.createTask({
    projectId,
    title: 'Persisted permission',
    agent: 'claude'
  })
  await manager.setPolicy(session.id, 'ask')
  const asked = permissionAsked()
  await manager.sendPrompt(session.id, 'PERMISSION')
  await asked
  await manager.enqueue(session.id, {
    text: 'Moly work',
    origin: 'message',
    fromSessionId: null,
    startsTurn: true
  })
  const pending = store.get().pendingPrompts
  manager.prepareQuit()
  store.update((draft) => {
    draft.pendingPrompts = pending
    draft.sessions[0].continuationBlocked = true
  })
  const idle = status(session.id, 'idle')
  await newManager().resumeAfterLaunch()
  await idle
  expect(ControlledAgent.sent.map(({ text }) => text.split('\n').at(-1))).toEqual([
    'PERMISSION',
    'Moly work'
  ])
  expect(store.get().sessions[0].continuationBlocked).toBe(false)
  expect(events.filter((event) => event.type === 'sessions-continued')).toEqual([])
})

it('preserves a queued compaction handover across restart without announcing it', async () => {
  const memoryUsedPct = vi.fn(async () => 0)
  const manager = newManager({ memoryUsedPct })
  const { session } = await manager.createTask({ projectId, title: 'Handover', agent: 'claude' })
  await promptUntilIdle(manager, session.id, 'work')
  memoryUsedPct.mockResolvedValue(95)
  const result = await manager.compact(session.id, { mode: 'fresh' })
  if (result.mode !== 'handover') throw new Error('Expected handover')
  const queued = store.get().pendingPrompts.find((prompt) => prompt.sessionId === result.sessionId)
  expect(queued).toMatchObject({ origin: 'continue', process: 'continuation', status: 'queued' })
  expect(queued?.text).not.toBe(CONTINUE_PROMPT)
  manager.prepareQuit()
  const idle = status(result.sessionId, 'idle')
  await newManager().resumeAfterLaunch()
  await idle
  expect(ControlledAgent.sent.at(-1)?.text).toContain(queued?.text)
  expect(events.filter((event) => event.type === 'sessions-continued')).toEqual([])
})

it('sends a handover continuation queued during sleep on wake', async () => {
  const manager = newManager()
  const { session } = await manager.createTask({ projectId, title: 'Handover', agent: 'claude' })
  await promptUntilIdle(manager, session.id, 'work')
  manager.setRecoveryAvailability(true, false)
  const result = await manager.compact(session.id, { mode: 'fresh' })
  if (result.mode !== 'handover') throw new Error('Expected handover')
  const queued = store.get().pendingPrompts.find((prompt) => prompt.sessionId === result.sessionId)
  expect(queued).toMatchObject({ origin: 'continue', process: 'continuation', status: 'queued' })
  const sentBeforeWake = ControlledAgent.sent.length
  expect(ControlledAgent.sent.some(({ text }) => text.includes(queued?.text ?? ''))).toBe(false)
  const idle = status(result.sessionId, 'idle')
  manager.setRecoveryAvailability(true, true)
  await idle
  expect(ControlledAgent.sent).toHaveLength(sentBeforeWake + 1)
  expect(ControlledAgent.sent.at(-1)?.text).toContain(queued?.text)
  expect(store.get().pendingPrompts).toEqual([])
  expect(events.filter((event) => event.type === 'sessions-continued')).toEqual([])
})

it('preserves a pending operator question through sleep', async () => {
  const manager = newManager()
  const { session } = await manager.createTask({
    projectId,
    title: 'Question sleep',
    agent: 'claude'
  })
  await manager.sendPrompt(session.id, 'HOLD')
  const agent = ControlledAgent.instances[0]
  agent.emit('update', {
    sessionId: session.acpSessionId ?? '',
    update: {
      sessionUpdate: 'tool_call',
      toolCallId: 'question',
      title: 'AskUserQuestion',
      status: 'in_progress',
      kind: 'other'
    }
  })
  const dispose = vi.spyOn(agent, 'dispose')
  manager.setRecoveryAvailability(true, false)
  await manager.transition(session.id, async () => {})
  manager.setRecoveryAvailability(true, true)
  expect(dispose).not.toHaveBeenCalled()
  expect(store.get().sessions[0].continuationBlocked).toBe(true)
  expect(ControlledAgent.sent).toHaveLength(1)
})

it('bounds repeated helper crashes after successful end_turn until an operator prompt', async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  const manager = newManager()
  const { session } = await manager.createTask({
    projectId,
    title: 'Helper cycle',
    agent: 'claude'
  })
  await promptUntilIdle(manager, session.id, 'work')
  for (const delay of [1000, 3000, 9000, null]) {
    const agent = ControlledAgent.instances.at(-1)
    if (!agent) throw new Error('Missing agent')
    spawnHelper(agent, store.get().sessions[0].acpSessionId ?? '', 'child:1', 'Reviewer')
    agent.emit('exit', 3, new Error('Agent process exited'))
    await manager.transition(session.id, async () => {})
    expect(store.get().sessions[0].status).toBe(delay === null ? 'error' : 'queued')
    if (delay !== null) {
      const idle = status(session.id, 'idle')
      await vi.advanceTimersByTimeAsync(delay)
      await idle
    }
  }
  await vi.advanceTimersByTimeAsync(60_000)
  expect(ControlledAgent.sent).toHaveLength(4)
  await promptUntilIdle(manager, session.id, 'new work')
  const queued = status(session.id, 'queued')
  await manager.sendPrompt(session.id, 'CRASH')
  await queued
  const idle = status(session.id, 'idle')
  await vi.advanceTimersByTimeAsync(1000)
  await idle
  expect(ControlledAgent.sent).toHaveLength(7)
})

it.each(['online', 'wake'])('does not retry a failed start on %s', async (transition) => {
  let memory = 95
  const manager = newManager({ memoryUsedPct: async () => memory })
  const { session } = await manager.createTask({
    projectId,
    title: 'Failed start',
    agent: 'claude'
  })
  memory = 0
  const spawn = vi.spyOn(AcpSession, 'spawn').mockRejectedValueOnce(new Error('Start failed'))
  await manager.sendPrompt(session.id, 'keep queued')
  await manager.transition(session.id, async () => {})
  expect(store.get().pendingPrompts).toMatchObject([{ status: 'queued', text: 'keep queued' }])
  manager.setRecoveryAvailability(transition !== 'online', transition !== 'wake')
  manager.setRecoveryAvailability(true, true)
  await manager.transition(session.id, async () => {})
  expect(spawn).toHaveBeenCalledTimes(1)
  expect(ControlledAgent.sent).toHaveLength(0)
})

it.each(['idle', 'launch queue'])('Stop on an %s session allows later messages', async (stage) => {
  let memory = stage === 'idle' ? 0 : 95
  const manager = newManager({ memoryUsedPct: async () => memory })
  const { session } = await manager.createTask({ projectId, title: 'Stop idle', agent: 'claude' })
  if (stage === 'launch queue') await manager.sendPrompt(session.id, 'queued')
  await manager.cancel(session.id)
  memory = 0
  const idle = status(session.id, 'idle')
  await manager.enqueue(session.id, { origin: 'message', text: 'later message', startsTurn: true })
  expect(ControlledAgent.sent.at(-1)?.text).toContain('later message')
  await idle
})

it('archive drops scheduled recovery before restore', async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  const manager = newManager()
  const { session } = await manager.createTask({
    projectId,
    title: 'Archive retry',
    agent: 'claude'
  })
  const queued = status(session.id, 'queued')
  await manager.sendPrompt(session.id, 'CRASH')
  await queued
  await manager.transition(session.id, async () => {})
  await manager.archiveSession(session.id)
  expect(store.get().pendingPrompts).toEqual([])
  await manager.restoreSession(session.id)
  await vi.advanceTimersByTimeAsync(60_000)
  expect(ControlledAgent.sent).toHaveLength(1)
})

it('continues on wake even when adapter disposal fails during suspend', async () => {
  const manager = newManager()
  const { session } = await manager.createTask({
    projectId,
    title: 'Suspend failure',
    agent: 'claude'
  })
  await manager.sendPrompt(session.id, 'HOLD')
  vi.spyOn(ControlledAgent.instances[0], 'dispose').mockRejectedValueOnce(
    new Error('Disposal failed')
  )
  const ended = vi.fn()
  manager.onTurnEnd(ended)
  manager.setRecoveryAvailability(true, false)
  await manager.transition(session.id, async () => {})
  expect(ended).toHaveBeenCalledOnce()
  expect(store.get().pendingPrompts).toMatchObject([{ origin: 'continue', status: 'queued' }])
  const idle = status(session.id, 'idle')
  manager.setRecoveryAvailability(true, true)
  await idle
  expect(ControlledAgent.sent.map(({ text }) => text.split('\n').at(-1))).toEqual([
    'HOLD',
    CONTINUE_PROMPT
  ])
  await promptUntilIdle(manager, session.id, 'operator work')
  expect(ControlledAgent.sent.at(-1)?.text).toContain('operator work')
})

it('an operator null permission answer clears continuationBlocked', async () => {
  const manager = newManager()
  const { session } = await manager.createTask({
    projectId,
    title: 'Dismiss permission',
    agent: 'claude'
  })
  await manager.setPolicy(session.id, 'ask')
  const asked = permissionAsked()
  await manager.sendPrompt(session.id, 'PERMISSION')
  const request = await asked
  expect(store.get().sessions[0].continuationBlocked).toBe(true)
  const idle = status(session.id, 'idle')
  manager.respondPermission(request.requestId, null)
  expect(store.get().sessions[0].continuationBlocked).toBe(false)
  await idle
})

it.each(['claude', 'codex'] as const)(
  'answers a native %s question immediately without queuing another turn',
  async (agent) => {
    const manager = newManager()
    const { session } = await manager.createTask({ projectId, title: 'Question buttons', agent })
    const question = waitFor(
      (event): event is Extract<MolyEvent, { type: 'quick-replies' }> =>
        event.type === 'quick-replies' && event.sessionId === session.id && Boolean(event.value)
    )
    await manager.sendPrompt(session.id, 'QUESTION')
    const { value } = await question
    if (!value) throw new Error('Missing question')
    expect(store.get().sessions.find(({ id }) => id === session.id)?.continuationBlocked).toBe(true)
    expect(manager.getPendingAttention().quickReplies?.[session.id]).toEqual(value)
    const idle = status(session.id, 'idle')
    await manager.sendQuickReply(session.id, value.id, [0])
    await idle
    expect(ControlledAgent.sent).toHaveLength(1)
    expect(manager.transcriptSnapshot(session.id)).toContainEqual(
      expect.objectContaining({
        kind: 'user',
        content: [{ type: 'text', text: 'Yes, file it' }]
      })
    )
    expect(lastAgentText(manager.transcriptSnapshot(session.id))).toContain('"action":"accept"')
    await expect(manager.sendQuickReply(session.id, value.id, [0])).rejects.toThrow(
      t('quickReplies.stale')
    )
  }
)

it('concurrent replies to one question answer it once and never the next question', async () => {
  const manager = newManager()
  const { session } = await manager.createTask({
    projectId,
    title: 'Two questions',
    agent: 'codex'
  })
  await promptUntilIdle(manager, session.id, 'hello')
  const answer = ControlledAgent.instances[0].ask({
    sessionId: session.id,
    mode: 'form',
    message: 'Choose',
    _meta: { codex: { delivery: 'async' } },
    requestedSchema: {
      type: 'object',
      properties: {
        first: { type: 'string', enum: ['one', 'two'] },
        second: { type: 'string', enum: ['danger', 'safe'] }
      }
    }
  })
  const first = manager.getPendingAttention().quickReplies?.[session.id]
  if (!first) throw new Error('Missing question')
  const results = await Promise.allSettled([
    manager.sendQuickReply(session.id, first.id, [0]),
    manager.sendQuickReply(session.id, first.id, [0])
  ])
  expect(results.map(({ status }) => status)).toEqual(['fulfilled', 'rejected'])
  const second = manager.getPendingAttention().quickReplies?.[session.id]
  expect(second).toBeDefined()
  expect(second?.id).not.toBe(first.id)
  void answer
})

it('generates text replies using the session model, account environment and recent conversation', async () => {
  const runModel = vi.fn<ModelRunner>(async () =>
    JSON.stringify([
      { text: 'Yes, file it', recommended: false },
      { text: 'Yes, but without item 6', recommended: true }
    ])
  )
  const configDir = join(root, 'accounts', 'codex', 'selected')
  await mkdir(configDir, { recursive: true })
  store.update((draft) => {
    draft.aiAccounts.push({
      id: 'selected',
      vendor: 'codex',
      label: 'Selected',
      configDir,
      email: null,
      createdAt: new Date().toISOString()
    })
    draft.spaces[0].identity.codexAccountIds = ['selected']
  })
  const manager = newManager({ runModel })
  const { session } = await manager.createTask({ projectId, title: 'Text replies', agent: 'codex' })
  await promptUntilIdle(manager, session.id, 'ENV CODEX_HOME')
  const home = lastAgentText(manager.transcriptSnapshot(session.id)).replace('env:CODEX_HOME=', '')
  const ready = waitFor(
    (event): event is Extract<MolyEvent, { type: 'quick-replies' }> =>
      event.type === 'quick-replies' && Boolean(event.value && !event.value.loading)
  )
  await promptUntilIdle(manager, session.id, 'TEXT_QUESTION')
  const { value } = await ready
  expect(runModel).toHaveBeenCalledOnce()
  const [agent, args, options] = runModel.mock.calls[0]
  expect(agent).toBe('codex')
  expect(args.slice(0, 3)).toEqual(['exec', '--model', 'big'])
  expect(home).toBe(configDir)
  expect(options.env.CODEX_HOME).toBe(configDir)
  expect(args.at(-1)).toContain('ENV CODEX_HOME')
  expect(args.at(-1)).toContain('File the issue?')
  expect(value?.replies[0].text).toBe('Yes, but without item 6')
  if (!value) throw new Error('Missing replies')
  await manager.sendQuickReply(session.id, value.id, [0])
  expect(manager.getPendingAttention().quickReplies).toEqual({})
})

it('drops text suggestions when the agent resumes and never publishes a cancelled result', async () => {
  const pending = Promise.withResolvers<string>()
  const runModel = vi.fn<ModelRunner>(async () => pending.promise)
  const manager = newManager({ runModel })
  const { session } = await manager.createTask({
    projectId,
    title: 'Pending replies',
    agent: 'claude'
  })
  await promptUntilIdle(manager, session.id, 'TEXT_QUESTION')
  expect(manager.getPendingAttention().quickReplies?.[session.id]?.loading).toBe(true)
  const signal = runModel.mock.calls[0][2].signal
  ControlledAgent.instances[0].emit('update', {
    sessionId: store.get().sessions[0].acpSessionId ?? '',
    update: {
      sessionUpdate: 'agent_message_chunk',
      content: { type: 'text', text: 'Continuing work' }
    }
  })
  expect(signal.aborted).toBe(true)
  pending.resolve(
    JSON.stringify([
      { text: 'Yes', recommended: false },
      { text: 'No', recommended: false }
    ])
  )
  await pending.promise
  expect(manager.getPendingAttention().quickReplies).toEqual({})
})

it('leaves no buttons, notices or error when reply generation fails', async () => {
  const manager = newManager({
    runModel: async () => {
      throw new Error('Account unavailable')
    }
  })
  const { session } = await manager.createTask({
    projectId,
    title: 'Unavailable replies',
    agent: 'claude'
  })
  const cleared = waitFor(
    (event): event is Extract<MolyEvent, { type: 'quick-replies' }> =>
      event.type === 'quick-replies' && event.sessionId === session.id && event.value === null
  )
  await promptUntilIdle(manager, session.id, 'TEXT_QUESTION')
  await cleared
  expect(manager.getPendingAttention().quickReplies).toEqual({})
  expect(manager.getPendingAttention().errors).toEqual({})
  expect(manager.transcriptSnapshot(session.id).filter((item) => item.kind === 'notice')).toEqual(
    []
  )
})

it('keeps native buttons when the agent emits output and answers only a current request', async () => {
  const manager = newManager()
  const { session } = await manager.createTask({
    projectId,
    title: 'Native visibility',
    agent: 'claude'
  })
  const question = waitFor(
    (event): event is Extract<MolyEvent, { type: 'quick-replies' }> =>
      event.type === 'quick-replies' && Boolean(event.value)
  )
  await manager.sendPrompt(session.id, 'QUESTION')
  const { value } = await question
  if (!value) throw new Error('Missing question')
  ControlledAgent.instances[0].emit('update', {
    sessionId: store.get().sessions[0].acpSessionId ?? '',
    update: {
      sessionUpdate: 'agent_message_chunk',
      content: { type: 'text', text: 'Still working' }
    }
  })
  expect(manager.getPendingAttention().quickReplies[session.id]).toEqual(value)
  manager.dismissQuickReplies(session.id, value.id)
  expect(manager.getPendingAttention().quickReplies).toEqual({})
  const idle = status(session.id, 'idle')
  await manager.sendPrompt(session.id, 'custom answer')
  await idle
  expect(ControlledAgent.sent).toHaveLength(1)
  expect(lastAgentText(manager.transcriptSnapshot(session.id))).toContain('custom answer')
})

it('allows the default Claude model and keeps completed suggestions after the idle reaper', async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  const runModel = vi.fn<ModelRunner>(
    async () => '[{"text":"Yes","recommended":true},{"text":"No","recommended":false}]'
  )
  const configDir = await addClaudeAccount('default-account')
  store.update((draft) => {
    draft.spaces[0].identity.claudeAccountIds = ['default-account']
  })
  const manager = newManager({ runModel })
  const { session } = await manager.createTask({
    projectId,
    title: 'Default replies',
    agent: 'claude'
  })
  await promptUntilIdle(manager, session.id, 'MODEL default')
  await promptUntilIdle(manager, session.id, 'TEXT_QUESTION')
  expect(runModel).toHaveBeenCalledOnce()
  const [, args, options] = runModel.mock.calls[0]
  expect(args).not.toContain('--model')
  expect(options.env.CLAUDE_CONFIG_DIR).toBe(configDir)
  const ready = manager.getPendingAttention().quickReplies[session.id]
  expect(ready?.loading).toBe(false)
  await vi.advanceTimersByTimeAsync(15 * 60_000)
  expect(manager.getPendingAttention().quickReplies[session.id]).toEqual(ready)
})

it.each(['message', 'handover', 'compact', 'spawn'] as const)(
  'does not generate replies for a %s turn',
  async (origin) => {
    const runModel = vi.fn<ModelRunner>(async () => '[]')
    const manager = newManager({ runModel })
    const { session } = await manager.createTask({
      projectId,
      title: 'Background question',
      agent: 'claude'
    })
    const idle = status(session.id, 'idle')
    await manager.enqueue(session.id, { origin, text: 'TEXT_QUESTION', startsTurn: true })
    await idle
    expect(runModel).not.toHaveBeenCalled()
  }
)

it('skips Grok generation and the question-tool rule', async () => {
  const runModel = vi.fn<ModelRunner>(async () => '[]')
  const { manager, sessionId } = await grokSession('ask', { runModel })
  await promptUntilIdle(manager, sessionId, 'TEXT_QUESTION')
  expect(runModel).not.toHaveBeenCalled()
  await promptUntilIdle(manager, sessionId, 'SYSTEM')
  expect(lastAgentText(manager.transcriptSnapshot(sessionId))).not.toContain(
    t('prompts.questionRule')
  )
})

it.each([false, true])(
  'async Codex questions preserve an open permission (%s) without adding a continuation hold',
  async (permission) => {
    const manager = newManager()
    const { session } = await manager.createTask({
      projectId,
      title: 'Async question',
      agent: 'codex'
    })
    if (permission) {
      await manager.setPolicy(session.id, 'ask')
      const asked = permissionAsked()
      await manager.sendPrompt(session.id, 'PERMISSION')
      await asked
    } else await promptUntilIdle(manager, session.id, 'hello')
    const answer = ControlledAgent.instances[0].ask({
      sessionId: store.get().sessions[0].acpSessionId ?? '',
      mode: 'form',
      message: 'Choose',
      _meta: { codex: { delivery: 'async' } },
      requestedSchema: {
        type: 'object',
        properties: {
          question_0: {
            type: 'string',
            title: 'Proceed?',
            enum: ['Yes', 'No'],
            _meta: { codex: { isSecret: false } }
          }
        }
      }
    })
    expect(store.get().sessions[0].continuationBlocked).toBe(permission)
    await manager.sendPrompt(session.id, 'Yes')
    expect(await answer).toMatchObject({ action: 'accept' })
    expect(store.get().sessions[0].continuationBlocked).toBe(permission)
  }
)

it('declines unrelated MCP forms without publishing buttons or consuming the next composer input', async () => {
  const manager = newManager()
  const { session } = await manager.createTask({ projectId, title: 'MCP form', agent: 'claude' })
  await promptUntilIdle(manager, session.id, 'hello')
  expect(
    await ControlledAgent.instances[0].ask({
      sessionId: store.get().sessions[0].acpSessionId ?? '',
      mode: 'form',
      message: 'Server input',
      requestedSchema: { type: 'object', properties: { text: { type: 'string' } } }
    })
  ).toEqual({ action: 'cancel' })
  expect(manager.getPendingAttention().quickReplies).toEqual({})
  await promptUntilIdle(manager, session.id, 'next prompt')
  expect(ControlledAgent.sent.at(-1)?.text).toContain('next prompt')
})

it('answers secret native fields through the composer without recording their value', async () => {
  const manager = newManager()
  const { session } = await manager.createTask({
    projectId,
    title: 'Secret answer',
    agent: 'codex'
  })
  await promptUntilIdle(manager, session.id, 'hello')
  const answer = ControlledAgent.instances[0].ask({
    sessionId: store.get().sessions[0].acpSessionId ?? '',
    mode: 'form',
    message: 'Secret',
    requestedSchema: {
      type: 'object',
      properties: {
        token: { type: 'string', enum: ['private-choice'], _meta: { codex: { isSecret: true } } }
      }
    }
  })
  expect(manager.getPendingAttention().quickReplies[session.id].replies).toEqual([])
  await manager.sendPrompt(session.id, 'private-answer')
  expect(await answer).toEqual({ action: 'accept', content: { token: 'private-answer' } })
  expect(JSON.stringify(manager.transcriptSnapshot(session.id))).not.toContain('private-answer')
})

it('recovers four independent helper interruptions after five stable minutes without operator prompts', async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
  const manager = newManager()
  const { session } = await manager.createTask({
    projectId,
    title: 'Stable recovery',
    agent: 'claude'
  })
  await promptUntilIdle(manager, session.id, 'work')
  for (let i = 0; i < 4; i++) {
    const agent = ControlledAgent.instances.at(-1)
    if (!agent) throw new Error('Missing fake agent')
    background(agent, store.get().sessions[0].acpSessionId ?? '', asyncTurn)
    const queued = status(session.id, 'queued')
    agent.emit('exit', 3, new Error('Agent process exited'))
    await queued
    const idle = status(session.id, 'idle')
    await vi.advanceTimersByTimeAsync(1000)
    await idle
    await vi.advanceTimersByTimeAsync(300_000)
  }
  expect(ControlledAgent.sent).toHaveLength(5)
  expect(ControlledAgent.sent.map(({ text }) => text)).not.toContain(t('prompts.operatorWait'))
})

it.each([false, true])(
  'answering a permission after retry exhaustion cannot dispatch an automatic continuation (restart: %s)',
  async (restart) => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    let manager = newManager()
    const { session } = await manager.createTask({
      projectId,
      title: 'Exhausted permission',
      agent: 'claude'
    })
    const prompt = vi.spyOn(AcpSession.prototype, 'prompt').mockImplementation(async () => {
      latestAgent().emit('exit', 3, new Error('Agent process exited'))
      throw new Error('Agent process exited')
    })
    const queued = status(session.id, 'queued')
    await manager.sendPrompt(session.id, 'CRASH')
    await queued
    for (const [index, delay] of [1000, 3000, 9000].entries()) {
      const settled = status(session.id, index === 2 ? 'error' : 'queued')
      await vi.advanceTimersByTimeAsync(delay)
      await settled
    }
    prompt.mockRestore()
    await manager.setPolicy(session.id, 'ask')
    const asked = permissionAsked()
    await manager.enqueue(session.id, { text: 'PERMISSION', origin: 'message', startsTurn: true })
    const request = await asked
    const idle = status(session.id, 'idle')
    manager.respondPermission(request.requestId, request.options[0].optionId)
    await idle
    const sent = ControlledAgent.sent.length
    await manager.enqueue(session.id, {
      text: CONTINUE_PROMPT,
      origin: 'continue',
      startsTurn: true
    })
    await manager.transition(session.id, async () => {})
    await vi.advanceTimersByTimeAsync(300_000)
    expect(ControlledAgent.sent).toHaveLength(sent)
    expect(store.get().sessions[0].recoveryExhausted).toBe(true)
    if (restart) {
      manager.prepareQuit()
      manager = newManager()
      await manager.resumeAfterLaunch()
      await vi.advanceTimersByTimeAsync(300_000)
      expect(ControlledAgent.sent).toHaveLength(sent)
      expect(store.get().sessions[0].recoveryExhausted).toBe(true)
    }
    await promptUntilIdle(manager, session.id, 'operator work')
    expect(store.get().sessions[0].recoveryExhausted).toBe(false)
    expect(ControlledAgent.sent.at(-1)?.text).toContain('operator work')
  }
)

it.each(['sleep', 'exit'] as const)(
  'does not retry a refused active turn after %s',
  async (cause) => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    const manager = newManager()
    const { session } = await manager.createTask({ projectId, title: 'Refused', agent: 'claude' })
    await manager.setPolicy(session.id, 'ask')
    await manager.sendPrompt(session.id, 'HOLD')
    await manager.transition(session.id, async () => {})
    const asked = permissionAsked()
    const answer = ControlledAgent.instances[0].askPermission(
      store.get().sessions[0].acpSessionId ?? ''
    )
    const request = await asked
    manager.respondPermission(request.requestId, null)
    await answer
    expect(store.get().sessions[0].continuationBlocked).toBe(false)
    if (cause === 'sleep') {
      const dispose = vi.spyOn(ControlledAgent.instances[0], 'dispose')
      manager.setRecoveryAvailability(true, false)
      await manager.transition(session.id, async () => {})
      expect(dispose).not.toHaveBeenCalled()
      manager.setRecoveryAvailability(true, true)
    } else {
      const failed = waitFor(
        (event): event is StatusEvent =>
          event.type === 'session-status' &&
          event.sessionId === session.id &&
          (event.status === 'queued' || event.status === 'error')
      )
      ControlledAgent.instances[0].emit('exit', 3, new Error('Agent process exited'))
      await failed
    }
    await vi.advanceTimersByTimeAsync(60_000)
    expect(ControlledAgent.sent).toHaveLength(1)
    expect(store.get().pendingPrompts.filter((prompt) => prompt.origin === 'continue')).toEqual([])
  }
)

it('recovers repeated sleeps after stable unfinished work', async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
  const manager = newManager()
  const { session } = await manager.createTask({ projectId, title: 'Long work', agent: 'claude' })
  const original = ControlledAgent.prototype.prompt
  vi.spyOn(ControlledAgent.prototype, 'prompt').mockImplementation(function (
    this: ControlledAgent
  ) {
    return original.call(this, 'HOLD')
  })
  await manager.sendPrompt(session.id, 'work')
  await manager.transition(session.id, async () => {})
  for (let i = 0; i < 4; i++) {
    await vi.advanceTimersByTimeAsync(RECOVERY_STABLE_MS)
    const queued = waitFor(
      (event): event is StatusEvent =>
        event.type === 'session-status' &&
        event.sessionId === session.id &&
        (event.status === 'queued' || event.status === 'error')
    )
    manager.setRecoveryAvailability(true, false)
    await queued
    expect(store.get().sessions[0].recoveryExhausted).not.toBe(true)
    await vi.advanceTimersByTimeAsync(1000)
    manager.setRecoveryAvailability(true, true)
    await manager.transition(session.id, async () => {})
    expect(store.get().sessions[0].recoveryExhausted).not.toBe(true)
  }
  expect(ControlledAgent.sent).toHaveLength(5)
})

function waitReply(agent: ControlledAgent, sessionId: string, id: string, text: string): void {
  agent.emit('update', {
    sessionId,
    update: { sessionUpdate: 'agent_message_chunk', messageId: id, content: { type: 'text', text } }
  })
}

it.each(['claude', 'grok', 'codex'] as const)(
  'cuts repeated operator waits off and resumes the same %s session',
  async (agentKind) => {
    const setup = agentKind === 'grok' ? await grokSession('full') : null
    const manager = setup?.manager ?? newManager()
    const session = setup
      ? store.get().sessions.find(({ id }) => id === setup.sessionId)
      : (await manager.createTask({ projectId, title: 'Operator wait', agent: agentKind })).session
    if (!session) throw new Error('Missing session')
    await manager.sendPrompt(session.id, 'HOLD')
    const agent = latestAgent()
    const cancel = vi.spyOn(agent, 'cancel')
    const ext = vi.spyOn(agent, 'ext')
    const rootId = session.acpSessionId ?? ''
    if (agentKind === 'codex')
      reportGoal(agent, rootId, { objective: 'Finish tasks', status: 'active' })
    waitReply(agent, rootId, 'one', 'Waiting for your choice 1.')
    waitReply(agent, rootId, 'two', 'Waiting for your choice 2!')
    waitReply(agent, rootId, 'three', 'Waiting for your choice 3.')
    await vi.waitFor(() =>
      expect(ControlledAgent.steered).toEqual([[{ type: 'text', text: t('prompts.operatorWait') }]])
    )
    waitReply(agent, rootId, 'four', '')
    if (agentKind === 'codex') {
      await vi.waitFor(() =>
        expect(ext).toHaveBeenCalledWith('_session/goal', { sessionId: rootId, action: 'pause' })
      )
      expect(cancel).not.toHaveBeenCalled()
      agent.release()
    } else {
      await vi.waitFor(() => expect(cancel).toHaveBeenCalledTimes(1))
    }
    await vi.waitFor(() => expect(store.get().sessions[0].status).toBe('idle'))
    expect(store.get().sessions[0]).toMatchObject({
      continuationBlocked: true,
      operatorWait: { count: 3, reason: 'Waiting for your choice 2!' }
    })
    await manager.enqueue(session.id, {
      origin: 'continue',
      text: 'Must stay queued',
      startsTurn: true
    })
    expect(ControlledAgent.sent).toHaveLength(1)
    expect(ControlledAgent.steered).toHaveLength(1)
    waitReply(agent, rootId, 'late', 'This repeated wait must not enter the log')
    expect(JSON.stringify(manager.transcriptSnapshot(session.id))).not.toContain(
      'This repeated wait must not enter the log'
    )
    await manager.sendPrompt(session.id, 'Use blue')
    await vi.waitFor(() => expect(ControlledAgent.sent.at(-1)?.text).toBe('Use blue'))
    expect(store.get().sessions[0].operatorWait?.reason).toBeUndefined()
    if (agentKind === 'codex')
      expect(ext).toHaveBeenCalledWith('_session/goal', { sessionId: rootId, action: 'resume' })
  }
)

it('shows a question immediately and sends no signal while its tool is open', async () => {
  const manager = newManager()
  const { session } = await manager.createTask({
    projectId,
    title: 'Question wait',
    agent: 'claude'
  })
  await manager.sendPrompt(session.id, 'HOLD')
  const agent = latestAgent()
  agent.emit('update', {
    sessionId: session.acpSessionId ?? '',
    update: {
      sessionUpdate: 'tool_call',
      toolCallId: 'question',
      title: 'AskUserQuestion',
      rawInput: { questions: [{ question: 'Blue or green?' }] },
      status: 'in_progress',
      kind: 'other'
    }
  })
  expect(store.get().sessions[0].operatorWait).toMatchObject({
    count: 1,
    reason: 'Blue or green?'
  })
  await manager.sendPrompt(session.id, 'Blue')
  expect(ControlledAgent.steered).toEqual([])
  expect(store.get().sessions[0].operatorWait).toBeUndefined()
})

it('gives queued operator work priority over the move-on signal', async () => {
  const manager = newManager()
  const { session } = await manager.createTask({ projectId, title: 'Queue first', agent: 'codex' })
  await manager.sendPrompt(session.id, 'HOLD')
  await manager.sendPrompt(session.id, 'Next task')
  const agent = latestAgent()
  reportGoal(agent, session.acpSessionId ?? '', { objective: 'Finish', status: 'blocked' })
  agent.release()
  await vi.waitFor(() => expect(ControlledAgent.sent.at(-1)?.text).toBe('Next task'))
  expect(ControlledAgent.steered).toEqual([])
  expect(ControlledAgent.sent.some(({ text }) => text === t('prompts.operatorWait'))).toBe(false)
})

it('falls back to cancellation and retains a failed immediate goal pause', async () => {
  const manager = newManager()
  const { session } = await manager.createTask({
    projectId,
    title: 'Pause failure',
    agent: 'codex'
  })
  await manager.sendPrompt(session.id, 'HOLD')
  const agent = latestAgent()
  const cancel = vi.spyOn(agent, 'cancel')
  const original = agent.ext.bind(agent)
  vi.spyOn(agent, 'ext').mockImplementation((method, params) => {
    if (method === '_session/goal') return Promise.reject(new Error('Pause refused'))
    if (method === '_session/steering' && 'prompt' in params) return original(method, params)
    if (method === '_session/async_task/stop' && 'asyncTaskId' in params)
      return original(method, params)
    return Promise.resolve({})
  })
  for (const iterations of [1, 2, 3]) {
    reportGoal(agent, session.acpSessionId ?? '', {
      objective: 'Need a choice',
      status: 'blocked',
      iterations
    })
  }
  await vi.waitFor(() => expect(cancel).toHaveBeenCalledTimes(1))
  expect(
    events.some(
      (event) => event.type === 'session-status' && event.error === t('errors.goalWaitFailed')
    )
  ).toBe(true)
  expect(store.get().sessions[0].operatorWait?.pausedGoal).not.toBe(true)
})

it('cancels a non-steering turn and sends the move-on signal once through the queue', async () => {
  vi.spyOn(ControlledAgent.prototype, 'initializeResponse', 'get').mockReturnValue({})
  const manager = newManager()
  const { session } = await manager.createTask({ projectId, title: 'Move on', agent: 'claude' })
  await manager.sendPrompt(session.id, 'HOLD')
  const agent = latestAgent()
  const cancel = vi.spyOn(agent, 'cancel')
  reportGoal(agent, session.acpSessionId ?? '', { objective: 'Choose a colour', status: 'blocked' })
  await vi.waitFor(() => expect(ControlledAgent.sent.at(-1)?.text).toBe(t('prompts.operatorWait')))
  expect(cancel).toHaveBeenCalledTimes(1)
  expect(ControlledAgent.steered).toEqual([])
  expect(
    ControlledAgent.sent.filter(({ text }) => text === t('prompts.operatorWait'))
  ).toHaveLength(1)
  expect(store.get().sessions[0].operatorWait?.reason).toBe('echo:')
  expect(store.get().sessions[0].promptOrigins).toContainEqual(
    expect.objectContaining({ origin: 'continue', reason: 'wait' })
  )
})

it('a quick reply clears the operator wait and answers the open question in the same session', async () => {
  const manager = newManager()
  const { session } = await manager.createTask({
    projectId,
    title: 'Answer choice',
    agent: 'codex'
  })
  await manager.sendPrompt(session.id, 'HOLD')
  const agent = latestAgent()
  const rootId = session.acpSessionId ?? ''
  agent.emit('update', {
    sessionId: rootId,
    update: {
      sessionUpdate: 'tool_call',
      toolCallId: 'choice',
      title: 'request_user_input',
      status: 'in_progress',
      kind: 'other'
    }
  })
  const answer = agent.ask({
    sessionId: rootId,
    mode: 'form',
    message: 'Choose a colour',
    _meta: { codex: { delivery: 'async' } },
    requestedSchema: {
      type: 'object',
      properties: {
        colour: { type: 'string', enum: ['Blue', 'Green'] }
      }
    }
  })
  const replies = manager.getPendingAttention().quickReplies[session.id]
  await manager.sendQuickReply(session.id, replies.id, [0])
  expect(await answer).toEqual({ action: 'accept', content: { colour: 'Blue' } })
  expect(store.get().sessions[0].operatorWait).toBeUndefined()
  expect(ControlledAgent.steered).toEqual([])
})

it('delivers an operator prompt and clears the wait when goal resume fails', async () => {
  const manager = newManager()
  const { session } = await manager.createTask({
    projectId,
    title: 'Resume failure',
    agent: 'codex'
  })
  await manager.sendPrompt(session.id, 'HOLD')
  const agent = latestAgent()
  const rootId = session.acpSessionId ?? ''
  for (const iterations of [1, 2, 3])
    reportGoal(agent, rootId, { objective: 'Choose a colour', status: 'blocked', iterations })
  await vi.waitFor(() => expect(store.get().sessions[0].operatorWait?.pausedGoal).toBe(true))
  agent.release()
  await vi.waitFor(() => expect(store.get().sessions[0].status).toBe('idle'))
  const original = agent.ext.bind(agent)
  vi.spyOn(agent, 'ext').mockImplementation((method, params) => {
    if (method === '_session/goal') return Promise.reject(new Error('Resume refused'))
    if (method === '_session/steering' && 'prompt' in params) return original(method, params)
    if (method === '_session/async_task/stop' && 'asyncTaskId' in params)
      return original(method, params)
    return Promise.resolve({})
  })
  await manager.sendPrompt(session.id, 'Use blue')
  await vi.waitFor(() => expect(ControlledAgent.sent.at(-1)?.text).toBe('Use blue'))
  expect(store.get().sessions[0].operatorWait).toBeUndefined()
  expect(JSON.stringify(manager.transcriptSnapshot(session.id))).toContain(
    t('errors.goalWaitFailed')
  )
})

it('bare continuation turns answered with the same wait reply count toward the cut-off', async () => {
  const manager = newManager()
  const { session } = await manager.createTask({
    projectId,
    title: 'Repeated waits',
    agent: 'claude'
  })
  await manager.sendPrompt(session.id, 'HOLD')
  const agent = latestAgent()
  agent.release()
  await vi.waitFor(() => expect(store.get().sessions[0].status).toBe('idle'))
  const prompt = vi.spyOn(agent, 'prompt').mockImplementation(async () => {
    agent.say('Waiting for your decision before I can continue.')
    return { stopReason: 'end_turn' }
  })
  for (let turn = 0; turn < 4; turn++) {
    await manager.enqueue(session.id, {
      origin: 'continue',
      text: CONTINUE_PROMPT,
      startsTurn: true
    })
    await vi.waitFor(() => expect(store.get().sessions[0].status).toBe('idle'))
  }
  expect(store.get().sessions[0].operatorWait).toMatchObject({ count: 3, signalled: true })
  const moveOn = (): number =>
    prompt.mock.calls.filter(([text]) => promptText(text) === t('prompts.operatorWait')).length
  await vi.waitFor(() => expect(moveOn()).toBe(1))
  await vi.waitFor(() => expect(store.get().sessions[0].status).toBe('idle'))
  expect(moveOn()).toBe(1)
})

it('a rejected operator answer keeps the stopped wait, the paused goal and the block', async () => {
  const manager = newManager()
  const { task, session } = await manager.createTask({
    projectId,
    title: 'Missing folder answer',
    agent: 'codex'
  })
  await manager.sendPrompt(session.id, 'HOLD')
  const agent = latestAgent()
  for (const iterations of [1, 2, 3])
    reportGoal(agent, session.acpSessionId ?? '', {
      objective: 'Choose a colour',
      status: 'blocked',
      iterations
    })
  await vi.waitFor(() => expect(store.get().sessions[0].operatorWait?.pausedGoal).toBe(true))
  agent.release()
  await vi.waitFor(() => expect(store.get().sessions[0].status).toBe('idle'))
  const ext = vi.spyOn(agent, 'ext')
  await rm(task.worktreePath, { recursive: true, force: true })
  await expect(manager.sendPrompt(session.id, 'Use blue')).rejects.toThrow()
  expect(ext).not.toHaveBeenCalledWith('_session/goal', expect.anything())
  expect(store.get().sessions[0].operatorWait).toMatchObject({ count: 3, pausedGoal: true })
  expect(store.get().sessions[0].continuationBlocked).toBe(true)
})

it('restores a replaced session with its own history and resumes its agent without changing its successor', async () => {
  vi.spyOn(Date, 'now').mockReturnValue(Date.parse('2026-11-14T12:00:00.000Z'))
  const manager = newManager()
  const { session } = await manager.createTask({
    projectId,
    title: 'Restore replaced',
    agent: 'claude'
  })
  await promptUntilIdle(manager, session.id, 'remember before compact')
  const acpId = store.get().sessions[0].acpSessionId
  const result = await manager.compact(session.id, { mode: 'fresh' })
  if (result.mode !== 'handover') throw new Error('Expected handover')
  await manager.transition(result.sessionId, async () => {})
  const successor = store.get().sessions.find(({ id }) => id === result.sessionId)
  expect(store.get().sessions[0].deleteAfter).toBe('2026-12-14T12:00:00.000Z')
  await manager.restoreSession(session.id)
  expect(store.get().sessions[0]).toMatchObject({
    supersededBy: null,
    archivedAt: null,
    deleteAfter: null,
    acpSessionId: acpId
  })
  await promptUntilIdle(manager, session.id, 'resume original')
  expect(await manager.openSession(session.id)).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ kind: 'user', ...text('remember before compact') }),
      expect.objectContaining({ kind: 'agent', ...text('echo: resume original') })
    ])
  )
  expect(store.get().sessions.find(({ id }) => id === result.sessionId)).toEqual(successor)
})

it.each([false, true])(
  'names an untitled task from its first message without renaming its branch or folder (manual session name: %s)',
  async (manual) => {
    const manager = newManager({ runTitle: async () => 'Fix login redirect' })
    const { task, session } = await manager.createTask({ projectId, title: '', agent: 'claude' })
    if (manual) manager.renameSession(session.id, 'My session')
    const branch = task.branch
    const folder = task.worktreePath
    expect(task.title).toBe(branch)
    await promptUntilIdle(manager, session.id, 'please fix the login redirect')
    await vi.waitFor(() =>
      expect(store.get().tasks.find((t) => t.id === task.id)?.title).toBe('Fix login redirect')
    )
    expect(store.get().tasks.find((t) => t.id === task.id)).toMatchObject({
      branch,
      worktreePath: folder
    })
    await promptUntilIdle(manager, session.id, 'another message')
    expect(store.get().tasks.find((t) => t.id === task.id)?.title).toBe('Fix login redirect')
  }
)

it('launches both a new task and an added session on the explicitly selected second account', async () => {
  await addClaudeAccount('first')
  const selectedDir = await addClaudeAccount('selected')
  store.update((draft) => {
    draft.spaces[0].identity.claudeAccountIds = ['first', 'selected']
  })
  const manager = newManager()
  const { task, session } = await manager.createTask(
    { projectId, title: 'Selected account', agent: 'claude' },
    { accountId: 'selected' }
  )
  expect(session.accountId).toBe('selected')
  expect(await reply(manager, session.id, 'ENV CLAUDE_CONFIG_DIR')).toBe(
    `env:CLAUDE_CONFIG_DIR=${selectedDir}`
  )
  const added = await manager.createSession(task.id, 'claude', { accountId: 'selected' })
  expect(added.session.accountId).toBe('selected')
  expect(await reply(manager, added.session.id, 'ENV CLAUDE_CONFIG_DIR')).toBe(
    `env:CLAUDE_CONFIG_DIR=${selectedDir}`
  )
})

it.each(['empty', 'throws'] as const)(
  'clears the task title marker when asking for a title %s',
  async (result) => {
    const manager = newManager()
    const { task, session } = await manager.createTask({ projectId, title: '', agent: 'claude' })
    const titler = manager as unknown as {
      askTitle: (sessionId: string, message: string) => Promise<string | null>
      titleSession: (sessionId: string, message: string) => Promise<void>
    }
    vi.spyOn(titler, 'askTitle').mockImplementation(async () => {
      if (result === 'throws') throw new Error('Title failed')
      return null
    })
    const titled = titler.titleSession(session.id, 'message')
    if (result === 'throws') await expect(titled).rejects.toThrow('Title failed')
    else await titled
    expect(
      store.get().tasks.find((entry) => entry.id === task.id)?.autoTitleSessionId
    ).toBeUndefined()
  }
)
it('the first message in any session of an untitled worktree names it, leaving the branch', async () => {
  const manager = newManager({ runTitle: async () => 'Fix login redirect' })
  const { task } = await manager.createTask({ projectId, title: '', agent: 'claude' })
  const added = await manager.createSession(task.id, 'codex')
  await promptUntilIdle(manager, added.session.id, 'fix login redirect')
  await vi.waitFor(() =>
    expect(store.get().tasks.find((entry) => entry.id === task.id)?.title).toBe(
      'Fix login redirect'
    )
  )
  const named = store.get().tasks.find((entry) => entry.id === task.id)
  expect(named).toMatchObject({ branch: task.branch, worktreePath: task.worktreePath })
  expect(named?.autoTitleSessionId).toBeUndefined()
})
it('records the builder of a task the orchestrator starts, and of no other task', async () => {
  const manager = newManager()
  const built = await manager.createTask({
    projectId,
    title: 'Built',
    agent: 'claude',
    orchestrated: true
  })
  const plain = await manager.createTask({ projectId, title: 'Plain', agent: 'claude' })
  expect(built.task.builderSessionId).toBe(built.session.id)
  expect(plain.task.builderSessionId).toBeUndefined()
})
it("moves a task's builder to the fresh session its compaction starts", async () => {
  const manager = newManager()
  const { session, task } = await manager.createTask({
    projectId,
    title: 'Built',
    agent: 'claude',
    orchestrated: true
  })
  await promptUntilIdle(manager, session.id, 'work')
  const result = await manager.compact(session.id, { mode: 'fresh' })
  if (result.mode !== 'handover') throw new Error('Expected handover')
  expect(store.get().tasks.find((entry) => entry.id === task.id)?.builderSessionId).toBe(
    result.sessionId
  )
})
it("marks an orchestrator's home task, which has no builder", async () => {
  const manager = newManager()
  const home = await manager.createTask({
    projectId,
    title: 'Orchestrator',
    agent: 'claude',
    orchestratorHome: true
  })
  const plain = await manager.createTask({ projectId, title: 'Plain', agent: 'claude' })
  expect(home.task).toMatchObject({ orchestratorHome: true })
  expect(home.task.builderSessionId).toBeUndefined()
  expect(plain.task.orchestratorHome).toBeUndefined()
  await store.flush()
  const saved = (await savedState()).tasks
  expect(saved.find(({ id }) => id === home.task.id)?.orchestratorHome).toBe(true)
})
it('clears the task title marker when its session is removed', async () => {
  const manager = newManager()
  const { task, session } = await manager.createTask({ projectId, title: '', agent: 'claude' })
  await manager.removeSession(session.id)
  expect(
    store.get().tasks.find((entry) => entry.id === task.id)?.autoTitleSessionId
  ).toBeUndefined()
})
it('a hand-named session still names an untitled worktree from its first message', async () => {
  const runTitle = vi.fn(async () => 'Fix login redirect')
  const manager = newManager({ runTitle })
  const { task } = await manager.createTask({ projectId, title: '', agent: 'claude' })
  const added = await manager.createSession(task.id, 'codex')
  manager.renameSession(added.session.id, 'My second session')
  await promptUntilIdle(manager, added.session.id, 'fix login redirect')
  await vi.waitFor(() =>
    expect(store.get().tasks.find((entry) => entry.id === task.id)?.title).toBe(
      'Fix login redirect'
    )
  )
  expect(store.get().sessions.find((entry) => entry.id === added.session.id)?.name).toBe(
    'My second session'
  )
})
it('removing the first session keeps an untitled worktree untitled', async () => {
  const runTitle = vi.fn(async () => 'Fix login redirect')
  const manager = newManager({ runTitle })
  const { task, session } = await manager.createTask({ projectId, title: '', agent: 'claude' })
  const added = await manager.createSession(task.id, 'codex')
  await manager.removeSession(session.id)
  await promptUntilIdle(manager, added.session.id, 'fix login redirect')
  await vi.waitFor(() =>
    expect(store.get().tasks.find((entry) => entry.id === task.id)?.title).toBe(
      'Fix login redirect'
    )
  )
})

it('checks the network in the poll gap and preserves retries while offline', async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  const isOnline = vi.fn(() => false)
  const manager = newManager({ isOnline })
  const { session } = await manager.createTask({ projectId, title: 'Poll gap', agent: 'claude' })
  const prompt = vi
    .spyOn(AcpSession.prototype, 'prompt')
    .mockRejectedValue(new Error('Connection reset'))
  const queued = status(session.id, 'queued')
  await manager.sendPrompt(session.id, 'work')
  await queued
  expect(isOnline).toHaveBeenCalledTimes(1)
  await vi.advanceTimersByTimeAsync(60_000)
  expect(prompt).toHaveBeenCalledTimes(1)
  expect(events.filter((event) => event.type === 'sessions-continued')).toEqual([])
  isOnline.mockReturnValue(true)
  const resumed = status(session.id, 'queued')
  manager.setRecoveryAvailability(true, true)
  await resumed
  for (const delay of [1000, 3000, 9000]) {
    const settled = status(session.id, 'queued')
    await vi.advanceTimersByTimeAsync(delay)
    await settled
  }
  expect(prompt).toHaveBeenCalledTimes(5)
})

it('announces connection recovery only after the retried request succeeds', async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  const manager = newManager()
  const { session } = await manager.createTask({
    projectId,
    title: 'Confirmed connection',
    agent: 'claude'
  })
  const response = Promise.withResolvers<{ stopReason: string }>()
  const dispatch = Promise.withResolvers<void>()
  const prompt = vi
    .spyOn(AcpSession.prototype, 'prompt')
    .mockRejectedValueOnce(new Error('Connection reset'))
    .mockImplementationOnce(() => {
      dispatch.resolve()
      return response.promise
    })
  const queued = status(session.id, 'queued')
  await manager.sendPrompt(session.id, 'work')
  await queued
  const running = status(session.id, 'running')
  await vi.advanceTimersByTimeAsync(1000)
  await running
  await dispatch.promise
  await vi.advanceTimersByTimeAsync(0)
  expect(prompt).toHaveBeenCalledTimes(2)
  expect(events.filter((event) => event.type === 'sessions-continued')).toEqual([])
  const idle = status(session.id, 'idle')
  response.resolve({ stopReason: 'end_turn' })
  await idle
  expect(events.filter((event) => event.type === 'sessions-continued')).toEqual([
    { type: 'sessions-continued', reason: 'connection', sessionIds: [session.id] }
  ])
})

it('a missing helper tool result ends the turn normally without stopping the live session', async () => {
  const manager = newManager()
  const { session } = await manager.createTask({ projectId, title: 'Helper', agent: 'claude' })
  const ended = vi.fn()
  manager.onTurnEnd(ended)
  vi.spyOn(AcpSession.prototype, 'prompt').mockImplementationOnce(async () => {
    const agent = latestAgent()
    spawnHelper(agent, session.acpSessionId ?? '', 'helper', 'Reviewer')
    agent.emit('update', {
      sessionId: session.acpSessionId ?? '',
      update: {
        sessionUpdate: 'tool_call_update',
        toolCallId: 'helper-tool',
        status: 'failed',
        content: [
          {
            type: 'content',
            content: {
              type: 'text',
              text: MISSING_TOOL_RESULT
            }
          }
        ]
      }
    })
    throw RequestError.internalError(
      { errorKind: 'incomplete_tool_call' },
      'Claude ended the turn without returning results for tool calls: helper-tool'
    )
  })
  await manager.sendPrompt(session.id, 'work')
  await vi.waitFor(() => expect(ended).toHaveBeenCalled())
  await vi.waitFor(() => expect(store.get().sessions[0].status).toBe('idle'))
  expect(ended).toHaveBeenCalledWith(
    expect.objectContaining({ stopReason: 'end_turn', error: null })
  )
  expect(manager.getPendingAttention().errors[session.id]).toBeUndefined()
  expect(statusesOf(session.id)).not.toContain('error')
  await promptUntilIdle(manager, session.id, 'still there')
  expect(ControlledAgent.instances).toHaveLength(1)
  expect(stripOf(session.id)).toMatchObject([{ id: 'helper', state: 'running' }])
})

it('a real internal session failure still stops the session', async () => {
  const manager = newManager()
  const { session } = await manager.createTask({ projectId, title: 'Failure', agent: 'claude' })
  vi.spyOn(AcpSession.prototype, 'prompt').mockRejectedValueOnce(
    RequestError.internalError({ errorKind: 'no_result' }, 'No result received')
  )
  const stopped = status(session.id, 'error')
  await manager.sendPrompt(session.id, 'work')
  await stopped
  expect(manager.getPendingAttention().errors[session.id]).toContain('No result received')
})

it('loads saved chat after restart and queues a message until reconnect is ready', async () => {
  const manager = newManager()
  const { session } = await manager.createTask({ projectId, title: 'Saved chat', agent: 'claude' })
  await reply(manager, session.id, 'first')
  const before = manager.transcriptSnapshot(session.id)
  await manager.shutdown()
  const resumed = newManager()
  const gate = ControlledAgent.hold('session/load')
  expect(await resumed.openSession(session.id)).toEqual(before)
  await gate.reached.promise
  const sent = ControlledAgent.sent.length
  const queued = resumed.sendPrompt(session.id, 'queued during reconnect')
  await store.flush()
  expect(store.get().pendingPrompts).toContainEqual(
    expect.objectContaining({
      sessionId: session.id,
      text: 'queued during reconnect',
      status: 'queued'
    })
  )
  expect(ControlledAgent.sent).toHaveLength(sent)
  const idle = status(session.id, 'idle')
  gate.release.resolve()
  await queued
  await idle
  expect(ControlledAgent.sent.at(-1)?.text).toBe('queued during reconnect')
  expect(
    resumed.transcriptSnapshot(session.id).filter((item) => item.kind === 'user')
  ).toHaveLength(2)
})

it('shows the chat the agent history load merged at once on the next launch', async () => {
  const manager = newManager()
  const { session } = await manager.createTask({ projectId, title: 'Unsaved', agent: 'claude' })
  await reply(manager, session.id, 'first')
  await manager.shutdown()
  const chats = new SavedChats(store.transcriptDirectory)
  await chats.remove(session.id)
  const save = vi.spyOn(SavedChats.prototype, 'save')
  const resumed = newManager()
  await resumed.openSession(session.id)
  await resumed.transition(session.id, async () => {})
  await Promise.all(save.mock.results.map((result) => result.value))
  const merged = resumed.transcriptSnapshot(session.id)
  expect(await chats.load(session.id)).toEqual(merged)
  expect(merged.some((item) => item.kind === 'user')).toBe(true)
  await resumed.shutdown()
  const next = newManager()
  const gate = ControlledAgent.hold('session/load')
  expect(await next.openSession(session.id)).toEqual(merged)
  await gate.reached.promise
  gate.release.resolve()
})

it('keeps the exact saved Moly chat after successful agent replay', async () => {
  const manager = newManager()
  const { session } = await manager.createTask({ projectId, title: 'Replay', agent: 'claude' })
  await reply(manager, session.id, 'first')
  const saved = manager.transcriptSnapshot(session.id)
  await manager.shutdown()
  const resumed = newManager()
  await resumed.openSession(session.id)
  await resumed.transition(session.id, async () => {})
  expect(resumed.transcriptSnapshot(session.id)).toEqual(saved)
})

it('drops a corrupt saved chat and recovers the agent history', async () => {
  const manager = newManager()
  const { session } = await manager.createTask({
    projectId,
    title: 'Corrupt chat',
    agent: 'claude'
  })
  await reply(manager, session.id, 'first')
  await manager.shutdown()
  const files = await readdir(store.transcriptDirectory)
  expect(files).toHaveLength(1)
  await writeFile(join(store.transcriptDirectory, files[0]), 'broken')
  const log = vi.spyOn(console, 'error').mockImplementation(() => {})
  const resumed = newManager()
  const items = await resumed.openSession(session.id)
  expect(items.some((item) => item.kind === 'user')).toBe(true)
  // The recovered chat is saved in the background; shutdown waits for every write.
  await resumed.shutdown()
  expect(await readdir(store.transcriptDirectory)).toEqual(files)
  const saved = await new SavedChats(store.transcriptDirectory).load(session.id)
  expect(saved.some((item) => item.kind === 'user')).toBe(true)
  expect(log).toHaveBeenCalledExactlyOnceWith('Could not read the saved chat.')
})

it('shows only one refusal notice when repeatedly opening a gated session', async () => {
  const manager = newManager({ memoryUsedPct: async () => 95 })
  const { session } = await manager.createTask({ projectId, title: 'Gate', agent: 'claude' })
  await manager.sendPrompt(session.id, 'queued')
  await manager.openSession(session.id)
  await manager.openSession(session.id)
  await manager.transition(session.id, async () => {})
  expect(
    manager.transcriptSnapshot(session.id).filter((item) => item.kind === 'notice')
  ).toHaveLength(1)
})

it('retains saved chats when removing their store records throws', async () => {
  const manager = newManager()
  const { session } = await manager.createTask({ projectId, title: 'Removal', agent: 'claude' })
  await reply(manager, session.id, 'first')
  const chats = new SavedChats(store.transcriptDirectory)
  await manager.shutdown()
  const before = await chats.load(session.id)
  const resumed = newManager()
  const update = store.update.bind(store)
  vi.spyOn(store, 'update').mockImplementation((mutate) =>
    update((draft) => {
      mutate(draft)
      if (!draft.sessions.some(({ id }) => id === session.id)) throw new Error('store failed')
    })
  )
  await expect(resumed.removeSession(session.id)).rejects.toThrow()
  expect(await chats.load(session.id)).toEqual(before)
})

it('publishes only loaded chats and never overwrites unopened saved chats on quit', async () => {
  const manager = newManager({ memoryUsedPct: async () => 95 })
  const { session } = await manager.createTask({ projectId, title: 'Unopened', agent: 'claude' })
  const chats = new SavedChats(store.transcriptDirectory)
  const saved: ChatItem[] = [{ kind: 'notice', id: 'saved', turnId: null, text: 'Saved' }]
  await chats.save(session.id, saved)
  await manager.sendPrompt(session.id, 'queued')
  events.length = 0
  manager.publishTranscripts()
  expect(events.filter((event) => event.type === 'chat-replace')).toEqual([])
  await manager.shutdown()
  expect(await chats.load(session.id)).toEqual(saved)
})

it('bounds dormant chats to thirty, refreshes only opens and retains running agents until stop', async () => {
  let memory = 0
  const manager = newManager({ memoryUsedPct: async () => memory })
  const { task, session } = await manager.createTask({
    projectId,
    title: 'Residents',
    agent: 'claude'
  })
  await reply(manager, session.id, 'first')
  await manager.openSession(session.id)
  const running = manager.transcriptSnapshot(session.id)
  memory = 95
  const ids = [session.id]
  const chats = new SavedChats(store.transcriptDirectory)
  for (let i = 1; i <= 31; i++) {
    const added = await manager.createSession(task.id, 'claude')
    ids.push(added.session.id)
    await chats.save(added.session.id, [
      { kind: 'notice', id: String(i), turnId: null, text: String(i) }
    ])
    await manager.openSession(added.session.id)
    await manager.transition(added.session.id, async () => {})
    if (i === 29) {
      await manager.openSession(ids[1])
      await manager.transition(ids[1], async () => {})
    }
  }
  expect(manager.transcriptSnapshot(session.id)).toEqual(running)
  expect(manager.transcriptSnapshot(ids[1]).length).toBeGreaterThan(0)
  expect(manager.transcriptSnapshot(ids[2])).toEqual([])
  events.length = 0
  manager.publishTranscripts()
  expect(events.filter((event) => event.type === 'chat-replace')).toHaveLength(31)
  await manager.shutdown()
  expect(manager.transcriptSnapshot(session.id)).toEqual([])
  expect(await chats.load(session.id)).toEqual(running)
})

it('loads saved history before a background start without refreshing opening recency', async () => {
  const first = newManager()
  const { session } = await first.createTask({
    projectId,
    title: 'Background restore',
    agent: 'claude'
  })
  await reply(first, session.id, 'first')
  const saved = first.transcriptSnapshot(session.id)
  await first.shutdown()
  const resumed = newManager()
  await promptUntilIdle(resumed, session.id, 'second')
  expect(resumed.transcriptSnapshot(session.id).slice(0, saved.length)).toEqual(saved)
  await resumed.shutdown()
  expect(resumed.transcriptSnapshot(session.id)).toEqual([])
  expect(
    (await new SavedChats(store.transcriptDirectory).load(session.id)).filter(
      (item) => item.kind === 'user'
    )
  ).toHaveLength(2)
})

it('saves a completed turn before quit and saves later notices on stop', async () => {
  const manager = newManager()
  const { session } = await manager.createTask({ projectId, title: 'Save points', agent: 'claude' })
  const save = vi.spyOn(SavedChats.prototype, 'save')
  await promptUntilIdle(manager, session.id, 'first')
  expect(save).toHaveBeenCalledWith(session.id, manager.transcriptSnapshot(session.id))
  await Promise.all(save.mock.results.map((result) => result.value))
  const chats = new SavedChats(store.transcriptDirectory)
  expect(await chats.load(session.id)).toEqual(manager.transcriptSnapshot(session.id))
  manager.notice(session.id, 'After the turn')
  await manager.shutdown()
  expect(await chats.load(session.id)).toContainEqual(
    expect.objectContaining({ kind: 'notice', text: 'After the turn' })
  )
})

it('shows one notice per folder macOS refuses in the chat whose agent leads the refused process group', async () => {
  const manager = newManager()
  const { session } = await manager.createTask({ projectId, title: 'Refusals', agent: 'claude' })
  await promptUntilIdle(manager, session.id, 'first')
  const { pid } = ControlledAgent.instances[0]
  const refusals = (): ChatItem[] =>
    manager
      .transcriptSnapshot(session.id)
      .filter((item) => item.kind === 'notice' && item.folderAccess)
  const downloads = { service: 'SystemPolicyDownloadsFolder', loggedAt: null } as const
  expect(manager.folderAccessRefused(pid, downloads)).toBe(true)
  expect(manager.folderAccessRefused(pid, downloads)).toBe(true)
  expect(refusals()).toEqual([
    expect.objectContaining({
      text: 'macOS blocked access to your Downloads folder',
      folderAccess: { service: 'SystemPolicyDownloadsFolder' }
    })
  ])
  expect(
    manager.folderAccessRefused(pid + 1, { service: 'SystemPolicyDocumentsFolder', loggedAt: null })
  ).toBe(false)
  expect(refusals()).toHaveLength(1)
  await manager.shutdown()
})

it('asks a folder again only once its reset succeeds, and changes that notice when macOS still refuses', async () => {
  const manager = newManager()
  const { session } = await manager.createTask({ projectId, title: 'Ask again', agent: 'claude' })
  await promptUntilIdle(manager, session.id, 'first')
  const { pid } = ControlledAgent.instances[0]
  const service = 'SystemPolicyDownloadsFolder'
  manager.folderAccessRefused(pid, { service, loggedAt: null })
  const notices = (): ChatItem[] =>
    manager
      .transcriptSnapshot(session.id)
      .filter((item) => item.kind === 'notice' && item.folderAccess)
  const noticeId = notices()[0]?.id ?? ''
  const failed = new Error('macOS did not reset access')
  await expect(
    manager.askFolderAccessAgain(session.id, noticeId, () => Promise.reject(failed))
  ).rejects.toBe(failed)
  expect(manager.folderAccessOf(session.id, noticeId)).toEqual({ service })
  const reset = vi.fn(async () => undefined)
  await manager.askFolderAccessAgain(session.id, noticeId, reset)
  expect(reset).toHaveBeenCalledWith(service)
  expect(manager.folderAccessOf(session.id, noticeId)).toMatchObject({ stage: 'askedAgain' })
  manager.folderAccessRefused(pid, { service, loggedAt: null })
  expect(notices()).toEqual([
    expect.objectContaining({ id: noticeId, folderAccess: { service, stage: 'stillRefused' } })
  ])
  expect(() => manager.folderAccessOf(session.id, 'gone')).toThrow(
    'This notice is no longer in the chat.'
  )
  await manager.shutdown()
})

it('reports a failed chat save without losing the completed turn', async () => {
  const manager = newManager()
  const { session } = await manager.createTask({
    projectId,
    title: 'Save failure',
    agent: 'claude'
  })
  vi.spyOn(SavedChats.prototype, 'save').mockRejectedValueOnce(
    new Error(t('errors.transcriptSaveFailed'))
  )
  await promptUntilIdle(manager, session.id, 'first')
  const items = manager.transcriptSnapshot(session.id)
  expect(items).toContainEqual(
    expect.objectContaining({ kind: 'turn-end', stopReason: 'end_turn' })
  )
  expect(items).toContainEqual(
    expect.objectContaining({ kind: 'notice', text: t('errors.transcriptSaveFailed') })
  )
})

it('announces the first connection receipt before output and keeps the notice after cancellation', async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  const manager = newManager()
  const { session } = await manager.createTask({ projectId, title: 'Receipt', agent: 'claude' })
  const prompt = vi
    .spyOn(AcpSession.prototype, 'prompt')
    .mockRejectedValue(new Error('Connection reset'))
  const queued = status(session.id, 'queued')
  await manager.sendPrompt(session.id, 'work')
  await queued
  for (const delay of [1000, 3000, 9000]) {
    const settled = status(session.id, 'queued')
    await vi.advanceTimersByTimeAsync(delay)
    await settled
  }
  expect(store.get().sessions[0].waitingForConnection).toBe(true)
  const response = Promise.withResolvers<{ stopReason: string }>()
  const dispatch = Promise.withResolvers<void>()
  prompt.mockImplementationOnce(() => {
    dispatch.resolve()
    return response.promise
  })
  vi.spyOn(AcpSession.prototype, 'cancel').mockImplementationOnce(async () => {
    response.resolve({ stopReason: 'cancelled' })
  })
  await vi.advanceTimersByTimeAsync(30_000)
  await dispatch.promise
  const agent = latestAgent()
  const chunk = {
    sessionId: store.get().sessions[0].acpSessionId ?? '',
    update: {
      sessionUpdate: 'agent_message_chunk' as const,
      content: { type: 'text' as const, text: 'Resumed output' }
    }
  }
  agent.emit('update', chunk)
  agent.emit('update', chunk)
  const chat = (): ChatItem[] => useMoly.getState().chats[session.id] ?? []
  const notices = (): ChatItem[] =>
    chat().filter((item) => item.kind === 'notice' && item.text === t('chat.connectionRestored'))
  expect(store.get().sessions[0].status).toBe('running')
  expect(notices()).toHaveLength(1)
  const index = chat().findIndex((item) => item.id === notices()[0].id)
  expect(chat()[index - 1]).toMatchObject({ kind: 'user', origin: 'continue' })
  expect(chat()[index + 1]).toMatchObject({ kind: 'agent' })
  await manager.cancel(session.id)
  expect(notices()).toHaveLength(1)
})

it('soft restart freezes queued prompts and continues a gracefully completed turn after relaunch', async () => {
  const first = newManager()
  const { session } = await first.createTask({ projectId, title: 'Restart', agent: 'claude' })
  await first.sendPrompt(session.id, 'HOLD')
  await first.sendPrompt(session.id, 'queued work')
  const stopping = first.prepareRestart('restart')
  await store.flush()
  const idle = status(session.id, 'idle')
  latestAgent().release()
  await idle
  await stopping
  expect(ControlledAgent.sent).toHaveLength(1)
  expect(store.get().sessions[0].restartWork).toEqual([])
  expect(await first.shutdown()).toEqual({})
  openStore()
  const resumed = newManager()
  const continued = status(session.id, 'idle')
  await resumed.resumeAfterLaunch()
  await continued
  expect(ControlledAgent.sent[1]?.text).toContain(CONTINUE_PROMPT)
  expect(ControlledAgent.sent[1]?.text).toContain(t('prompts.restartNotice'))
  expect(store.get().sessions[0].promptOrigins).toContainEqual(
    expect.objectContaining({ origin: 'continue', reason: 'restart' })
  )
  expect(ControlledAgent.sent.at(-1)?.text).toContain('queued work')
  expect(events).toContainEqual({
    type: 'sessions-continued',
    reason: 'restart',
    sessionIds: [session.id]
  })
  expect(store.get().sessions[0].restartWork).toBeUndefined()
})

it('soft quit records the work, and the next launch offers it without resuming anything', async () => {
  const first = newManager()
  const { session } = await first.createTask({ projectId, title: 'Soft quit', agent: 'claude' })
  await first.sendPrompt(session.id, 'HOLD')
  await first.sendPrompt(session.id, 'queued work')
  const stopping = first.prepareRestart('soft-quit')
  await store.flush()
  const idle = status(session.id, 'idle')
  latestAgent().release()
  await idle
  await stopping
  expect(store.get()).toMatchObject({ closedByQuit: true, sessions: [{ restartWork: [] }] })
  expect(await first.shutdown()).toEqual({})
  openStore()
  const resumed = newManager()
  await resumed.resumeAfterLaunch()
  expect(ControlledAgent.sent).toHaveLength(1)
  expect(store.get().closedByQuit).toBeUndefined()
  expect(store.get().sessions[0]).toMatchObject({ quitWork: [], status: 'idle' })
  expect(store.get().sessions[0].restartWork).toBeUndefined()
  expect(
    store.get().pendingPrompts.map(({ origin, status, reason }) => [origin, status, reason])
  ).toEqual([
    ['continue', 'queued', 'quit'],
    ['user', 'queued', undefined]
  ])
  expect(events.some((event) => event.type === 'sessions-continued')).toBe(false)
  const continued = status(session.id, 'idle')
  await resumed.resumeQuitWork(session.id)
  await continued
  expect(store.get().sessions[0].quitWork).toBeUndefined()
  expect(ControlledAgent.sent[1]?.text).toContain(t('prompts.quitNotice'))
  expect(ControlledAgent.sent[1]?.text).toContain(CONTINUE_PROMPT)
  expect(ControlledAgent.sent.at(-1)?.text).toContain('queued work')
})

it('Resume all sends each session waiting since Quit now its continue prompt and stopped work', async () => {
  const first = newManager()
  const { session: turning } = await first.createTask({
    projectId,
    title: 'Turn at quit',
    agent: 'claude'
  })
  await first.sendPrompt(turning.id, 'HOLD')
  const { session: watching } = await first.createTask({
    projectId,
    title: 'Background at quit',
    agent: 'claude'
  })
  await promptUntilIdle(first, watching.id, 'work')
  const acpSessionId = store.get().sessions.find(({ id }) => id === watching.id)?.acpSessionId
  background(latestAgent(), acpSessionId ?? '', {
    ...shellTask,
    description: 'npm run watch'
  })
  await first.prepareRestart('quit')
  await first.shutdown()
  openStore()
  const sent = ControlledAgent.sent.length
  const resumed = newManager()
  await resumed.resumeAfterLaunch()
  expect(ControlledAgent.sent).toHaveLength(sent)
  const waiting = (id: string): string[] | undefined =>
    store.get().sessions.find((session) => session.id === id)?.quitWork
  expect(waiting(turning.id)).toEqual([])
  expect(waiting(watching.id)).toEqual([expect.stringMatching(/^- .*npm run watch/)])
  const continued = [status(turning.id, 'idle'), status(watching.id, 'idle')]
  await resumed.resumeQuitWork()
  await Promise.all(continued)
  expect(ControlledAgent.sent).toHaveLength(sent + 2)
  const prompts = ControlledAgent.sent.slice(sent).map(({ text }) => text)
  for (const text of prompts) {
    expect(text).toContain(t('prompts.quitNotice'))
    expect(text).toContain(CONTINUE_PROMPT)
  }
  expect(prompts.filter((text) => /^- .*npm run watch/m.test(text))).toHaveLength(1)
  expect(prompts.join('\n')).toContain(t('prompts.quitStoppedWork', { tasks: '' }).split('\n')[0])
  expect(waiting(turning.id)).toBeUndefined()
  expect(waiting(watching.id)).toBeUndefined()
  await resumed.shutdown()
})

it('a prompt from the operator releases a session waiting since the quit in place of its continue prompt', async () => {
  const first = newManager()
  const { session } = await first.createTask({ projectId, title: 'Typed', agent: 'claude' })
  await first.sendPrompt(session.id, 'HOLD')
  await first.prepareRestart('quit')
  await first.shutdown()
  openStore()
  const sent = ControlledAgent.sent.length
  const resumed = newManager()
  await resumed.resumeAfterLaunch()
  expect(store.get().sessions[0].quitWork).toEqual([])
  await promptUntilIdle(resumed, session.id, 'new direction')
  expect(store.get().sessions[0].quitWork).toBeUndefined()
  const texts = ControlledAgent.sent.slice(sent).map(({ text }) => text)
  expect(texts).toHaveLength(1)
  expect(texts[0]).toContain('new direction')
  expect(texts[0]).not.toContain(t('prompts.quitNotice'))
})

it('a soft restart still resumes by itself and leaves no quit mark', async () => {
  const first = newManager()
  const { session } = await first.createTask({ projectId, title: 'Restart', agent: 'claude' })
  await first.sendPrompt(session.id, 'HOLD')
  const stopping = first.prepareRestart('restart')
  await store.flush()
  expect(store.get().closedByQuit).toBeUndefined()
  latestAgent().release()
  await stopping
  await first.shutdown()
  openStore()
  const continued = status(session.id, 'idle')
  await newManager().resumeAfterLaunch()
  await continued
  expect(store.get().sessions[0].quitWork).toBeUndefined()
  expect(ControlledAgent.sent.at(-1)?.text).toContain(t('prompts.restartNotice'))
})

it('marks only a turn the restart cut off, not one that ended on its own meanwhile', async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  const first = newManager()
  const ends: TurnEnd[] = []
  first.onTurnEnd((event) => {
    ends.push(event)
  })
  const own = await first.createTask({ projectId, title: 'Own end', agent: 'claude' })
  await first.sendPrompt(own.session.id, 'HOLD')
  const ownAgent = latestAgent()
  const cut = await first.createTask({ projectId, title: 'Cut off', agent: 'claude' })
  await first.sendPrompt(cut.session.id, 'HOLD')
  const stopping = first.prepareRestart('restart')
  await store.flush()
  ownAgent.release()
  await vi.advanceTimersByTimeAsync(TURN_GRACE_MS + CANCEL_GRACE_MS)
  await stopping
  const ownEnd = ends.find(({ sessionId }) => sessionId === own.session.id)
  expect(ownEnd?.stopReason).toBe('end_turn')
  expect(ownEnd).not.toHaveProperty('shutdown')
  expect(ends.find(({ sessionId }) => sessionId === cut.session.id)).toMatchObject({
    shutdown: true
  })
  await first.shutdown()
})

it('soft restart allows 30 seconds, interrupts the turn, then disposes an unresponsive agent', async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  const first = newManager()
  const { session } = await first.createTask({ projectId, title: 'Deadline', agent: 'claude' })
  await first.sendPrompt(session.id, 'HOLD')
  const cancel = vi.spyOn(latestAgent(), 'cancel').mockImplementation(() => new Promise(() => {}))
  const dispose = vi.spyOn(latestAgent(), 'dispose')
  const stopping = first.prepareRestart('restart')
  await store.flush()
  await vi.advanceTimersByTimeAsync(TURN_GRACE_MS - 1)
  expect(cancel).not.toHaveBeenCalled()
  await vi.advanceTimersByTimeAsync(1)
  await store.flush()
  expect(cancel).toHaveBeenCalledOnce()
  await vi.advanceTimersByTimeAsync(CANCEL_GRACE_MS)
  await stopping
  await first.shutdown()
  expect(dispose).toHaveBeenCalled()
  expect(store.get().sessions[0].restartWork).toEqual([])
})

function restartHooks(): {
  hooks: PrepareHooks
  stages: string[]
  skipTurns: AbortController
  cancel: AbortController
} {
  const stages: string[] = []
  const skipTurns = new AbortController()
  const cancel = new AbortController()
  const hooks: PrepareHooks = {
    waitTurns: (limitMs) => stages.push(`turns:${limitMs}`),
    stopBackground: () => stages.push('background'),
    skipTurns: skipTurns.signal,
    cancel: cancel.signal
  }
  return { hooks, stages, skipTurns, cancel }
}

it('restart now ends the wait for turns at once and still interrupts the turn', async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  const first = newManager()
  const { session } = await first.createTask({ projectId, title: 'Now', agent: 'claude' })
  await first.sendPrompt(session.id, 'HOLD')
  const cancel = vi.spyOn(latestAgent(), 'cancel')
  const { hooks, stages, skipTurns } = restartHooks()
  const stopping = first.prepareRestart('restart', hooks)
  await store.flush()
  expect(stages).toEqual([`turns:${TURN_GRACE_MS}`])
  skipTurns.abort()
  await vi.advanceTimersByTimeAsync(0)
  await store.flush()
  expect(stages).toEqual([`turns:${TURN_GRACE_MS}`, 'background'])
  expect(cancel).toHaveBeenCalledOnce()
  await vi.advanceTimersByTimeAsync(CANCEL_GRACE_MS)
  await stopping
  expect(store.get().sessions[0].restartWork).toEqual([])
  await first.shutdown()
})

it.each(['restart', 'soft-quit'] as const)(
  'cancelling the wait for turns of a %s leaves the turn running and nothing marked',
  async (mode) => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    const first = newManager()
    const { session } = await first.createTask({ projectId, title: 'Cancel', agent: 'claude' })
    await first.sendPrompt(session.id, 'HOLD')
    const cancel = vi.spyOn(latestAgent(), 'cancel')
    const { hooks, cancel: abort } = restartHooks()
    const stopping = first.prepareRestart(mode, hooks)
    const outcome = expect(stopping).rejects.toBeInstanceOf(RestartCancelled)
    await store.flush()
    abort.abort(new RestartCancelled())
    await outcome
    expect(cancel).not.toHaveBeenCalled()
    expect(store.get().sessions[0].restartWork).toBeUndefined()
    expect(store.get().closedByQuit).toBeUndefined()
    expect(vi.getTimerCount()).toBe(0)
    latestAgent().release()
    await first.shutdown()
  }
)

it.each(['restart', 'quit'] as const)(
  '%s preparation remembers background commands without marking queued-only work in every space',
  async (mode) => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    const first = newManager()
    const { session } = await first.createTask({
      projectId,
      title: 'Background restart',
      agent: 'claude'
    })
    await promptUntilIdle(first, session.id, 'work')
    const agent = latestAgent()
    background(agent, session.acpSessionId ?? '', { ...shellTask, description: 'npm run watch' })
    store.update((draft) => {
      draft.spaces.push({ ...draft.spaces[0], id: 'other', name: 'Other space' })
      draft.projects.push({ ...draft.projects[0], id: 'other-project', spaceId: 'other' })
    })
    const { session: queued } = await first.createTask({
      projectId: 'other-project',
      title: 'Queued restart',
      agent: 'claude'
    })
    store.update((draft) => {
      draft.pendingPrompts.push({
        id: 'queue-restart',
        fromSessionId: null,
        startsTurn: true,
        sessionId: queued.id,
        text: 'queued only',
        images: [],
        origin: 'user',
        status: 'queued',
        createdAt: new Date().toISOString()
      })
    })
    const ext = vi.spyOn(agent, 'ext')
    expect(first.workingSessions().map(({ id }) => id)).toEqual([session.id, queued.id])
    const prepared = first.prepareRestart(mode)
    await store.flush()
    await vi.advanceTimersByTimeAsync(0)
    await store.flush()
    await vi.advanceTimersByTimeAsync(CANCEL_GRACE_MS)
    await prepared
    if (mode === 'restart')
      expect(ext).toHaveBeenCalledWith(
        '_session/async_task/stop',
        expect.objectContaining({ asyncTaskId: 'shell-1' })
      )
    else expect(ext).not.toHaveBeenCalled()
    await first.shutdown()
    openStore()
    expect(store.get().sessions.find(({ id }) => id === session.id)?.restartWork).toContainEqual(
      expect.stringMatching(/^- .*npm run watch/)
    )
    expect(store.get().sessions.find(({ id }) => id === queued.id)?.restartWork).toBeUndefined()
    const resumed = newManager()
    await resumed.resumeAfterLaunch()
    if (mode === 'quit') await resumed.resumeQuitWork()
    const notice = t(mode === 'restart' ? 'prompts.restartNotice' : 'prompts.quitNotice')
    expect(
      ControlledAgent.sent
        .slice(1)
        .map(({ text }) => text)
        .join('\n')
    ).toContain('npm run watch')
    expect(ControlledAgent.sent.slice(1).filter(({ text }) => text.includes(notice))).toHaveLength(
      1
    )
    const restartPrompt = ControlledAgent.sent.find(({ text }) => text.includes(notice))?.text
    expect(restartPrompt).toMatch(/^- .*npm run watch/m)
    const queuedPrompt = ControlledAgent.sent.find(({ text }) => text.includes('queued only'))?.text
    expect(queuedPrompt).toBeDefined()
    expect(queuedPrompt).not.toContain(notice)
  }
)

it('soft restart leaves idle sessions and sessions waiting on permission uncontinued', async () => {
  const first = newManager()
  const { session: idle } = await first.createTask({ projectId, title: 'Idle', agent: 'claude' })
  const { session: waiting } = await first.createTask({
    projectId,
    title: 'Waiting',
    agent: 'claude'
  })
  await first.setPolicy(waiting.id, 'ask')
  const asked = permissionAsked()
  await first.sendPrompt(waiting.id, 'PERMISSION')
  await asked
  await first.prepareRestart('quit')
  expect(store.get().sessions.find(({ id }) => id === idle.id)?.restartWork).toBeUndefined()
  expect(store.get().sessions.find(({ id }) => id === waiting.id)?.restartWork).toBeUndefined()
  await first.shutdown()
  const sent = ControlledAgent.sent.length
  await newManager().resumeAfterLaunch()
  expect(ControlledAgent.sent).toHaveLength(sent)
})

it('restart freezes a dispatch already preparing and refuses steering or new operator prompts', async () => {
  const manager = newManager()
  const { session } = await manager.createTask({ projectId, title: 'Freeze', agent: 'claude' })
  const reached = Promise.withResolvers<void>()
  const release = Promise.withResolvers<void>()
  const off = manager.beforeDispatch(async () => {
    reached.resolve()
    await release.promise
  })
  const sending = manager.sendPrompt(session.id, 'not sent yet')
  await reached.promise
  await manager.prepareRestart('quit')
  release.resolve()
  await sending
  off()
  expect(ControlledAgent.sent).toEqual([])
  await expect(manager.sendPrompt(session.id, 'too late')).rejects.toThrow(t('errors.quitting'))
  const pending = store.get().pendingPrompts[0]
  await expect(manager.steerPrompt(session.id, pending.id)).rejects.toThrow()
  await manager.shutdown()
  expect(store.get().pendingPrompts).toContainEqual(
    expect.objectContaining({ text: 'not sent yet', status: 'queued' })
  )
  openStore()
  const resumed = newManager()
  await resumed.resumeAfterLaunch()
  expect(ControlledAgent.sent).toEqual([])
  await resumed.resumeQuitWork()
  expect(ControlledAgent.sent).toHaveLength(1)
  expect(ControlledAgent.sent[0].text).toContain('not sent yet')
  expect(ControlledAgent.sent[0].text).not.toContain(CONTINUE_PROMPT)
  expect(ControlledAgent.sent[0].text).not.toContain(t('prompts.restartNotice'))
})

it('soft restart releases the background grace timer as soon as background work ends', async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  const manager = newManager()
  const { session } = await manager.createTask({
    projectId,
    title: 'Background grace',
    agent: 'claude'
  })
  await promptUntilIdle(manager, session.id, 'work')
  const agent = latestAgent()
  background(agent, session.acpSessionId ?? '', shellTask)
  const requested = Promise.withResolvers<void>()
  vi.spyOn(agent, 'ext').mockImplementation(async () => {
    requested.resolve()
    return {}
  })
  let finished = false
  const restarting = manager.prepareRestart('restart').then(() => {
    finished = true
  })
  await requested.promise
  await vi.advanceTimersByTimeAsync(1000)
  expect(finished).toBe(false)
  background(agent, session.acpSessionId ?? '', {
    sessionUpdate: 'async_task_state_update',
    asyncTaskId: 'shell-1',
    state: 'stopped'
  })
  await restarting
  await manager.shutdown()
  expect(vi.getTimerCount()).toBe(0)
})

it('soft restart skips the turn grace period for permission and question waits', async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  const first = newManager()
  const { session: permission } = await first.createTask({
    projectId,
    title: 'Permission',
    agent: 'claude'
  })
  const { session: question } = await first.createTask({
    projectId,
    title: 'Question',
    agent: 'claude'
  })
  await first.setPolicy(permission.id, 'ask')
  const asked = permissionAsked()
  await first.sendPrompt(permission.id, 'PERMISSION')
  await asked
  const questioned = waitFor(
    (event): event is Extract<MolyEvent, { type: 'quick-replies' }> =>
      event.type === 'quick-replies' && event.sessionId === question.id && Boolean(event.value)
  )
  await first.sendPrompt(question.id, 'QUESTION')
  await questioned
  expect(first.workingSessions().flatMap(({ work }) => work)).not.toContain(t('quit.turn'))
  const prepared = first.prepareRestart('restart')
  await store.flush()
  await vi.advanceTimersByTimeAsync(0)
  await store.flush()
  await vi.advanceTimersByTimeAsync(CANCEL_GRACE_MS)
  await prepared
  for (const session of store.get().sessions) expect(session.restartWork).toBeUndefined()
  await first.shutdown()
  openStore()
  const sent = ControlledAgent.sent.length
  await newManager().resumeAfterLaunch()
  expect(ControlledAgent.sent).toHaveLength(sent)
  expect(ControlledAgent.sent.some(({ text }) => text.includes(CONTINUE_PROMPT))).toBe(false)
})

it('failed second restart flush clears restart work and accepts new prompts', async () => {
  const manager = newManager()
  const { session } = await manager.createTask({
    projectId,
    title: 'Failed restart',
    agent: 'claude'
  })
  await manager.sendPrompt(session.id, 'HOLD')
  const flush = store.flush.bind(store)
  const error = new Error('disk full')
  vi.spyOn(store, 'flush').mockImplementationOnce(flush).mockRejectedValueOnce(error)
  const prepared = manager.prepareRestart('restart')
  const rejected = expect(prepared).rejects.toThrow(error)
  await flush()
  const idle = status(session.id, 'idle')
  latestAgent().release()
  await idle
  await rejected
  for (const session of store.get().sessions) expect(session.restartWork).toBeUndefined()
  await promptUntilIdle(manager, session.id, 'after failure')
  expect(ControlledAgent.sent.at(-1)?.text).toContain('after failure')
})

it('soft restart leaves a session waiting on a permission alone', async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  const manager = newManager()
  const { session } = await manager.createTask({ projectId, title: 'Asked', agent: 'claude' })
  await manager.setPolicy(session.id, 'ask')
  const asked = waitFor((event): event is PermissionRequest => event.type === 'permission-request')
  await manager.sendPrompt(session.id, 'PERMISSION')
  await asked
  expect(manager.workingSessions()).toEqual([])
  const cancel = vi.spyOn(AcpSession.prototype, 'cancel')
  const preparing = manager.prepareRestart('restart')
  await Promise.race([preparing, sleep(1000)])
  expect(cancel).not.toHaveBeenCalled()
  await vi.advanceTimersByTimeAsync(CANCEL_GRACE_MS)
  await preparing
  expect(store.get().sessions[0].status).toBe('running')
})

it('connection retries recorded in the agent history keep one continue bubble', async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  const manager = newManager()
  const { session } = await manager.createTask({ projectId, title: 'Recorded', agent: 'claude' })
  let count = 0
  vi.spyOn(AcpSession.prototype, 'prompt').mockImplementation(async (text) => {
    ControlledAgent.history.get(store.get().sessions[0].acpSessionId ?? '')?.push({
      sessionUpdate: 'user_message_chunk',
      messageId: `request-${++count}`,
      content: {
        type: 'text',
        text: promptText(text)
      }
    })
    throw new Error('API Error: fetch failed (ECONNRESET)')
  })
  const queued = status(session.id, 'queued')
  await manager.sendPrompt(session.id, 'work')
  await queued
  for (const delay of [1000, 3000, 9000]) {
    const settled = status(session.id, 'queued')
    await vi.advanceTimersByTimeAsync(delay)
    await settled
  }
  const prompts = manager.transcriptSnapshot(session.id).filter((item) => item.kind === 'user')
  expect(prompts.map((item) => item.origin)).toEqual([undefined, 'continue'])
})

// A second store reads only the on-disk state, without the first manager's shutdown hooks.
it.each(['claude', 'codex', 'grok'] as const)(
  'restores a saved %s question after an abrupt restart and sends its answer as a message',
  async (agent) => {
    const setup = agent === 'grok' ? await grokSession('full') : null
    const first = setup?.manager ?? newManager()
    const session = setup
      ? store.get().sessions.find((entry) => entry.id === setup.sessionId)
      : (await first.createTask({ projectId, title: 'Recovered question', agent })).session
    if (!session) throw new Error('Missing session')
    const shown = waitFor(
      (event): event is Extract<MolyEvent, { type: 'quick-replies' }> =>
        event.type === 'quick-replies' && event.sessionId === session.id && Boolean(event.value)
    )
    await first.sendPrompt(session.id, 'QUESTION')
    const { value } = await shown
    const disk = new StateStore(join(root, 'state.json'))
    expect(disk.get().sessions[0].pendingQuestion).toEqual(value)
    const second = newManager({ store: disk })
    await second.resumeAfterLaunch()
    const restored = second.getPendingAttention().quickReplies[session.id]
    expect(restored).toMatchObject(value ?? {})
    expect(
      sessionNeedsYou(disk.get().sessions[0], [], second.getPendingAttention().quickReplies)
    ).toBe(true)
    expect(disk.get().sessions[0].continuationBlocked).toBe(true)
    expect(ControlledAgent.sent).toHaveLength(1)
    await second.sendQuickReply(session.id, restored.id, [0])
    await disk.flush()
    expect(ControlledAgent.sent.at(-1)?.text).toBe(
      'Answer to your question "File the issue?": Yes, file it'
    )
    expect((await savedState()).sessions[0].pendingQuestion).toBeUndefined()
    await expect(second.sendQuickReply(session.id, restored.id, [0])).rejects.toThrow(
      t('quickReplies.stale')
    )
  }
)

it.each(['dismiss', 'message', 'answer'] as const)(
  'clears a restored question on %s',
  async (action) => {
    const first = newManager({
      runModel: async () => '[{"text":"Yes","recommended":true},{"text":"No","recommended":false}]'
    })
    const { session } = await first.createTask({
      projectId,
      title: 'Text question',
      agent: 'claude'
    })
    const shown = waitFor(
      (event): event is Extract<MolyEvent, { type: 'quick-replies' }> =>
        event.type === 'quick-replies' && Boolean(event.value && !event.value.loading)
    )
    await promptUntilIdle(first, session.id, 'TEXT_QUESTION')
    await shown
    const disk = new StateStore(join(root, 'state.json'))
    const second = newManager({ store: disk })
    await second.resumeAfterLaunch()
    const restored = second.getPendingAttention().quickReplies[session.id]
    expect(restored?.replies).toEqual([
      { text: 'Yes', recommended: true },
      { text: 'No', recommended: false }
    ])
    if (action === 'dismiss') {
      expect(disk.get().sessions[0].continuationBlocked).toBe(true)
      second.dismissQuickReplies(session.id, restored.id)
      expect(disk.get().sessions[0].continuationBlocked).toBe(false)
    } else if (action === 'answer') {
      await second.sendQuickReply(session.id, restored.id, [0])
      expect(ControlledAgent.sent.at(-1)?.text).toBe(
        t('quickReplies.restoredAnswer', { question: restored.question, answer: 'Yes' })
      )
    } else await second.sendPrompt(session.id, 'Do something else')
    await disk.flush()
    expect((await savedState()).sessions[0].pendingQuestion).toBeUndefined()
    expect(second.getPendingAttention().quickReplies[session.id]).toBeUndefined()
  }
)

it.each([false, true])(
  'persists only a marker for secret questions (graceful shutdown: %s)',
  async (graceful) => {
    const first = newManager()
    const { session } = await first.createTask({
      projectId,
      title: 'Secret question',
      agent: 'codex'
    })
    await promptUntilIdle(first, session.id, 'hello')
    const shown = waitFor(
      (event): event is Extract<MolyEvent, { type: 'quick-replies' }> =>
        event.type === 'quick-replies' && Boolean(event.value)
    )
    void ControlledAgent.instances[0].ask({
      sessionId: session.id,
      mode: 'form',
      message: 'Private question text',
      _meta: { codex: { delivery: 'async' } },
      requestedSchema: {
        type: 'object',
        properties: {
          token: {
            type: 'string',
            title: 'Private question text',
            description: 'synthetic-private-question-label',
            _meta: { codex: { isSecret: true } }
          }
        }
      }
    })
    const { value } = await shown
    if (graceful) await first.shutdown()
    await store.flush()
    const contents = await readFile(join(root, 'state.json'), 'utf8')
    expect(contents).not.toContain('Private question text')
    expect(contents).not.toContain('synthetic-private-question-label')
    const disk = new StateStore(join(root, 'state.json'))
    expect(disk.get().sessions[0].pendingQuestion).toEqual({
      kind: 'native',
      id: value?.id,
      question: '',
      loading: false,
      multiple: false,
      secret: true,
      replies: []
    })
    const second = newManager({ store: disk })
    await second.resumeAfterLaunch()
    expect(second.getPendingAttention().quickReplies[session.id]).toMatchObject({
      kind: 'native',
      secret: true,
      restored: true,
      question: '',
      replies: []
    })
  }
)

it('keeps option explanations and multiple selections across graceful restart', async () => {
  const first = newManager()
  const { session } = await first.createTask({
    projectId,
    title: 'Several answers',
    agent: 'codex'
  })
  await promptUntilIdle(first, session.id, 'hello')
  const shown = waitFor(
    (event): event is Extract<MolyEvent, { type: 'quick-replies' }> =>
      event.type === 'quick-replies' && Boolean(event.value)
  )
  void ControlledAgent.instances[0].ask({
    sessionId: session.id,
    mode: 'form',
    message: 'Choose colors?',
    _meta: { codex: { delivery: 'async' } },
    requestedSchema: {
      type: 'object',
      properties: {
        colors: {
          type: 'array',
          items: {
            type: 'string',
            anyOf: [
              { const: 'blue', title: 'Blue (Recommended)', description: 'Cool color' },
              { const: 'red', title: 'Red', description: 'Warm color' }
            ]
          }
        }
      }
    }
  })
  await shown
  await first.shutdown()
  await store.flush()
  const disk = new StateStore(join(root, 'state.json'))
  const second = newManager({ store: disk })
  await second.resumeAfterLaunch()
  const restored = second.getPendingAttention().quickReplies[session.id]
  expect(restored).toMatchObject({
    multiple: true,
    replies: [
      { text: 'Blue', recommended: true, description: 'Cool color' },
      { text: 'Red', recommended: false, description: 'Warm color' }
    ]
  })
  await second.sendQuickReply(session.id, restored.id, [0, 1])
  expect(ControlledAgent.sent.at(-1)?.text).toBe(
    'Answer to your question "Choose colors?": Blue, Red'
  )
})

it('removes a deleted session from restored quick replies', async () => {
  const first = newManager()
  const { session } = await first.createTask({ projectId, title: 'Question', agent: 'claude' })
  store.update((draft) => {
    draft.sessions[0].pendingQuestion = {
      kind: 'generated',
      id: 'question',
      question: 'Proceed?',
      loading: false,
      replies: [{ text: 'Yes', recommended: true }]
    }
  })
  const second = newManager()
  expect(second.getPendingAttention().quickReplies[session.id]?.restored).toBe(true)
  await second.removeSession(session.id)
  expect(second.getPendingAttention().quickReplies[session.id]).toBeUndefined()
})

it.each(['dispatched', 'background', 'restart'] as const)(
  'does not begin restart recovery for a non-blocking question with %s work',
  async (work) => {
    const first = newManager()
    const { session } = await first.createTask({ projectId, title: 'Question', agent: 'claude' })
    store.update((draft) => {
      const saved = draft.sessions[0]
      saved.continuationBlocked = false
      saved.pendingQuestion = {
        kind: 'generated',
        id: 'question',
        question: 'Proceed?',
        loading: false,
        replies: [{ text: 'Yes', recommended: true }]
      }
      if (work === 'background') saved.backgroundWork = true
      else if (work === 'restart') saved.restartWork = ['Pending work']
      else
        draft.pendingPrompts.push({
          id: 'interrupted',
          fromSessionId: null,
          startsTurn: true,
          images: [],
          sessionId: session.id,
          text: 'Work',
          status: 'dispatched',
          origin: 'user',
          createdAt: new Date().toISOString()
        })
    })
    const begin = vi.spyOn(RecoveryTracker.prototype, 'begin')
    const second = newManager()
    await second.resumeAfterLaunch()
    expect(begin).not.toHaveBeenCalled()
    expect(store.get().pendingPrompts.filter((prompt) => prompt.origin === 'continue')).toEqual([])
    expect(ControlledAgent.sent).toEqual([])
  }
)

it('emits a dismissed question even when its persistence flush fails', async () => {
  const first = newManager()
  const { session } = await first.createTask({ projectId, title: 'Question', agent: 'claude' })
  store.update((draft) => {
    draft.sessions[0].pendingQuestion = {
      kind: 'generated',
      id: 'question',
      question: 'Proceed?',
      loading: false,
      replies: [{ text: 'Yes', recommended: true }]
    }
  })
  const second = newManager()
  const shown = waitFor(
    (event): event is Extract<MolyEvent, { type: 'quick-replies' }> =>
      event.type === 'quick-replies' && event.sessionId === session.id && event.value === null
  )
  vi.spyOn(store, 'flush').mockRejectedValueOnce(new Error('disk full'))
  second.dismissQuickReplies(session.id, 'question')
  await shown
  expect(events).toContainEqual(
    expect.objectContaining({
      type: 'session-status',
      sessionId: session.id,
      status: 'error',
      error: 'disk full'
    })
  )
})

it('an existing session shows its saved chat before the agent answers, and its start timer begins now', async () => {
  const manager = newManager()
  const { session } = await manager.createTask({ projectId, title: 'Saved first', agent: 'claude' })
  await reply(manager, session.id, 'first')
  const saved = manager.transcriptSnapshot(session.id)
  await manager.shutdown()
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(Date.parse(store.get().sessions[0].lastActiveAt) + 22 * 60_000)
  const opened = new Date().toISOString()
  const resumed = newManager()
  const initialize = ControlledAgent.hold('initialize')
  expect(await resumed.openSession(session.id)).toEqual(saved)
  await initialize.reached.promise
  expect(events).toContainEqual({ type: 'chat-replace', sessionId: session.id, items: saved })
  expect(resumed.getPendingAttention().liveActivities?.[session.id]).toEqual({
    startingSince: opened
  })
  initialize.release.resolve()
  await resumed.transition(session.id, async () => {})
  expect(resumed.getPendingAttention().liveActivities?.[session.id]).toBeUndefined()
})

it('a reopened session whose agent fails to load reports the error and ends its start, so the reconnecting line goes', async () => {
  const manager = newManager()
  const { session } = await manager.createTask({ projectId, title: 'Fails', agent: 'claude' })
  await reply(manager, session.id, 'first')
  await manager.shutdown()
  const resumed = newManager()
  vi.spyOn(AcpSession.prototype, 'loadSession').mockRejectedValueOnce(new Error('load failed'))
  const failed = status(session.id, 'error')
  await resumed.openSession(session.id)
  expect((await failed).error).toContain('load failed')
  expect(events).toContainEqual({
    type: 'session-activity',
    sessionId: session.id,
    activity: expect.objectContaining({ startingSince: expect.any(String) })
  })
  expect(resumed.getPendingAttention().liveActivities?.[session.id]?.startingSince).toBeUndefined()
})

it('each start logs how long each of its phases took, and nothing the user wrote', async () => {
  const manager = newManager()
  const { session } = await manager.createTask({ projectId, title: 'Timed', agent: 'claude' })
  await reply(manager, session.id, 'private words')
  await manager.shutdown()
  vi.useFakeTimers({ toFake: ['Date'] })
  const lines: string[] = []
  const resumed = newManager({
    startLog: (line) => lines.push(line),
    pathValue: async () => {
      vi.advanceTimersByTime(600)
      return gitEnv.PATH ?? ''
    },
    launchDeps: launchDeps({
      hasRemote: async () => {
        vi.advanceTimersByTime(1200)
        return false
      }
    })
  })
  const load = ControlledAgent.hold('session/load')
  await resumed.openSession(session.id)
  await load.reached.promise
  vi.advanceTimersByTime(2400)
  load.release.resolve()
  await resumed.transition(session.id, async () => {})
  expect(lines).toHaveLength(1)
  const fields = lines[0].split(' ')
  expect(fields.slice(1, 6)).toEqual([
    'start',
    `session=${session.id}`,
    'agent=claude',
    'ok',
    'total=4200ms'
  ])
  expect(fields.slice(6).sort()).toEqual(
    [
      'account=0ms',
      'chat=0ms',
      'guard=0ms',
      'env=600ms',
      'git=1200ms',
      'secrets=0ms',
      'spawn=0ms',
      'initialize=0ms',
      'load=2400ms',
      'merge=0ms',
      'options=0ms',
      'shown=0ms'
    ].sort()
  )
  expect(lines[0]).not.toContain('private')
})

function longHistory(turns: number): SessionUpdate[] {
  return Array.from({ length: turns }, (_, turn): SessionUpdate[] => [
    {
      sessionUpdate: 'user_message_chunk',
      messageId: `message-${turn}`,
      content: { type: 'text', text: `prompt ${turn} `.repeat(20) }
    },
    ...Array.from({ length: 20 }, (): SessionUpdate => ({
      sessionUpdate: 'agent_thought_chunk',
      content: { type: 'text', text: 'thinking '.repeat(5) }
    })),
    ...Array.from({ length: 10 }, (_, tool): SessionUpdate[] => [
      {
        sessionUpdate: 'tool_call',
        toolCallId: `${turn}-${tool}`,
        title: 'Bash',
        status: 'pending'
      },
      {
        sessionUpdate: 'tool_call_update',
        toolCallId: `${turn}-${tool}`,
        status: 'completed',
        rawOutput: 'output '.repeat(60)
      }
    ]).flat(),
    ...Array.from({ length: 50 }, (): SessionUpdate => ({
      sessionUpdate: 'agent_message_chunk',
      content: { type: 'text', text: 'answer '.repeat(6) }
    }))
  ]).flat()
}

it('replaying 9100 updates does not clone prompt history for every update', async () => {
  const manager = newManager()
  const { session } = await manager.createTask({ projectId, title: 'Long', agent: 'claude' })
  await reply(manager, session.id, 'first')
  ControlledAgent.history.set(store.get().sessions[0].acpSessionId ?? '', longHistory(100))
  store.update((draft) => {
    draft.sessions[0].promptOrigins = Array.from({ length: 1000 }, (_, i) => ({
      hash: String(i).padStart(64, '0'),
      origin: 'user' as const,
      display: { texts: [[0, 40]], context: [[40, 400]] }
    }))
  })
  await manager.shutdown()
  await rm(store.transcriptDirectory, { recursive: true })
  const resumed = newManager()
  const load = ControlledAgent.hold('session/load')
  const opening = resumed.openSession(session.id)
  await load.reached.promise
  const clone = globalThis.structuredClone
  let promptEntriesCloned = 0
  const countOrigins = (value: unknown): void => {
    if (typeof value !== 'object' || value === null) return
    for (const [key, child] of Object.entries(value)) {
      if (key === 'promptOrigins' && Array.isArray(child)) promptEntriesCloned += child.length
      else countOrigins(child)
    }
  }
  const cloning = vi.spyOn(globalThis, 'structuredClone').mockImplementation((value, options) => {
    cloning.mockClear()
    countOrigins(value)
    return clone(value, options)
  })
  try {
    load.release.resolve()
    await opening
  } finally {
    cloning.mockRestore()
  }
  expect(promptEntriesCloned).toBeLessThan(30_000)
  expect(
    resumed.transcriptSnapshot(session.id).filter((item) => item.kind === 'user')
  ).toHaveLength(100)
})

it.each([false, true])('sends a queued message now with busy=%s', async (busy) => {
  const manager = newManager()
  const { session } = await manager.createTask({
    projectId,
    title: 'Message queue',
    agent: 'claude'
  })
  if (busy) await manager.sendPrompt(session.id, 'HOLD')
  await manager.enqueue(session.id, {
    origin: 'message',
    text: 'Read this message',
    fromSessionId: 'sender',
    startsTurn: false
  })
  const message = store.get().pendingPrompts.find((item) => item.origin === 'message')
  expect(message).toBeDefined()
  expect(ControlledAgent.sent.some(({ text }) => text.includes('Read this message'))).toBe(false)
  if (busy) await manager.sendPrompt(session.id, 'Operator next')
  const idle = status(session.id, 'idle')
  await manager.sendQueuedMessage(session.id, message?.id ?? '')
  if (busy) {
    expect(ControlledAgent.sent.some(({ text }) => text.includes('Read this message'))).toBe(false)
    expect(store.get().pendingPrompts.find((item) => item.id === message?.id)?.startsTurn).toBe(
      true
    )
    latestAgent().release()
  }
  await idle
  if (busy) {
    const delivered = ControlledAgent.sent.map(({ text }) => text).join('\n\n')
    expect(delivered).toContain('Read this message')
    expect(delivered).toContain('Operator next')
    expect(delivered.indexOf('Read this message')).toBeLessThan(delivered.indexOf('Operator next'))
  }
  const users = (await manager.openSession(session.id)).filter((item) => item.kind === 'user')
  expect(users.at(-1)?.content).toContainEqual({
    type: 'text',
    text: busy ? 'Operator next' : 'Read this message'
  })
  expect(store.get().pendingPrompts).toEqual([])
})

it('sends a queued message now on a paused session', async () => {
  const manager = newManager()
  const { session } = await manager.createTask({
    projectId,
    title: 'Paused message queue',
    agent: 'claude'
  })
  store.update((draft) => {
    draft.sessions[0].pausedUntil = '2099-01-01T00:00:00Z'
  })
  await manager.enqueue(session.id, {
    origin: 'message',
    text: 'Read this message',
    startsTurn: false
  })
  const message = store.get().pendingPrompts.find((item) => item.origin === 'message')
  expect(message).toBeDefined()
  const idle = status(session.id, 'idle')
  await manager.sendQueuedMessage(session.id, message?.id ?? '')
  expect(store.get().sessions[0].pausedUntil).toBeNull()
  await idle
  expect(ControlledAgent.sent.some(({ text }) => text.includes('Read this message'))).toBe(true)
  expect(store.get().pendingPrompts).toEqual([])
})

it('deletes a queued message without delivering it', async () => {
  const manager = newManager()
  const { session } = await manager.createTask({
    projectId,
    title: 'Delete message',
    agent: 'claude'
  })
  await manager.enqueue(session.id, { origin: 'message', text: 'Remove me', startsTurn: false })
  await manager.deletePrompt(session.id, store.get().pendingPrompts[0].id)
  expect(store.get().pendingPrompts).toEqual([])
  expect((await manager.openSession(session.id)).filter((item) => item.kind === 'user')).toEqual([])
})

it.each(['missing', 'other session', 'user'] as const)(
  'rejects sending a queued message with a %s entry',
  async (kind) => {
    const manager = newManager()
    const { session } = await manager.createTask({
      projectId,
      title: 'Message queue',
      agent: 'claude'
    })
    await manager.enqueue(session.id, { origin: 'message', text: 'Keep me', startsTurn: false })
    const message = store.get().pendingPrompts[0]
    if (kind === 'user') {
      store.update((draft) => {
        draft.pendingPrompts[0].origin = 'user'
      })
    }
    const target =
      kind === 'other session'
        ? (await manager.createSession(session.taskId, 'claude')).session.id
        : session.id
    const before = structuredClone(store.get().pendingPrompts)
    await expect(
      manager.sendQueuedMessage(target, kind === 'missing' ? 'missing' : message.id)
    ).rejects.toThrow(t('errors.promptNotEditable'))
    expect(store.get().pendingPrompts).toEqual(before)
  }
)

it('reads a task’s output only from the file or stream its own agent reported', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'task-out-'))
  try {
    const file = join(dir, 'out.log')
    await writeFile(file, 'compiling\ndone\n')
    const manager = newManager()
    const { session } = await manager.createTask({ projectId, title: 'Output', agent: 'claude' })
    const agent = ControlledAgent.instances[0]
    const rootId = session.acpSessionId ?? ''
    background(agent, rootId, {
      sessionUpdate: 'async_task_spawned',
      asyncTaskId: 'build',
      name: 'Build',
      taskType: 'shell',
      outputFilePath: file
    })
    background(agent, rootId, {
      sessionUpdate: 'async_task_spawned',
      asyncTaskId: 'bare',
      name: 'Bare',
      taskType: 'shell'
    })
    expect(stripOf(session.id)).toMatchObject([{ hasOutput: true }, { id: 'bare' }])
    expect(JSON.stringify(stripOf(session.id))).not.toContain(file)
    expect(await manager.taskOutput(session.id, 'build')).toBe('compiling\ndone\n')
    expect(await manager.taskOutput(session.id, 'bare')).toBe('')
    expect(await manager.taskOutput(session.id, file)).toBe('')
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})

it('a Codex task’s streamed output reaches the strip once it starts, and is read from main', async () => {
  const manager = newManager()
  const { session } = await manager.createTask({ projectId, title: 'Stream', agent: 'codex' })
  const agent = ControlledAgent.instances[0]
  const rootId = session.acpSessionId ?? ''
  background(agent, rootId, {
    sessionUpdate: 'async_task_spawned',
    asyncTaskId: 'serve',
    name: 'Serve',
    taskType: 'shell',
    toolCallId: 'call'
  })
  expect(stripOf(session.id)?.[0].hasOutput).toBeUndefined()
  agent.emit('update', {
    sessionId: rootId,
    update: {
      sessionUpdate: 'tool_call_update',
      toolCallId: 'call',
      _meta: { terminal_output_delta: { terminal_id: 'call', data: 'listening on 3000\n' } }
    }
  })
  expect(stripOf(session.id)?.[0].hasOutput).toBe(true)
  expect(await manager.taskOutput(session.id, 'serve')).toBe('listening on 3000\n')
})

it.each(['claude', 'codex'] as const)(
  'Ask puts the fixed question to an idle %s agent at once, and refuses a task that ended',
  async (agent) => {
    const manager = newManager()
    const { session } = await manager.createTask({ projectId, title: 'Ask', agent })
    const rootId = session.acpSessionId ?? ''
    background(ControlledAgent.instances[0], rootId, {
      sessionUpdate: 'async_task_spawned',
      asyncTaskId: 'e2e',
      name: 'Run e2e suite',
      taskType: 'shell',
      canStop: true
    })
    await manager.askTask(session.id, 'e2e')
    await status(session.id, 'idle')
    expect(ControlledAgent.sent.at(-1)?.text).toContain(
      'What is the background task “Run e2e suite” for, and do you still need it? If not, stop it.'
    )
    await expect(manager.askTask(session.id, 'gone')).rejects.toThrow(t('errors.askTaskEnded'))
  }
)

it.each(['claude', 'codex'] as const)(
  'Ask steers a busy %s agent right after its current step',
  async (agent) => {
    const manager = newManager()
    const { session } = await manager.createTask({ projectId, title: 'Ask busy', agent })
    await manager.sendPrompt(session.id, 'HOLD')
    background(ControlledAgent.instances[0], session.acpSessionId ?? '', {
      sessionUpdate: 'async_task_spawned',
      asyncTaskId: 'watch',
      name: 'Watch logs',
      taskType: 'shell'
    })
    await manager.askTask(session.id, 'watch')
    expect(ControlledAgent.steered.at(-1)).toEqual([
      {
        type: 'text',
        text: 'What is the background task “Watch logs” for, and do you still need it? If not, stop it.'
      }
    ])
    expect(store.get().pendingPrompts.map((item) => item.text)).toEqual(['HOLD'])
    await manager.cancel(session.id)
  }
)

it('Ask removes a failed steering entry before a retry', async () => {
  const manager = newManager()
  const { session } = await manager.createTask({ projectId, title: 'Ask retry', agent: 'codex' })
  await manager.sendPrompt(session.id, 'HOLD')
  background(ControlledAgent.instances[0], session.acpSessionId ?? '', {
    sessionUpdate: 'async_task_spawned',
    asyncTaskId: 'watch',
    name: 'Watch',
    taskType: 'shell'
  })
  vi.spyOn(AcpSession.prototype, 'ext').mockRejectedValueOnce(new Error('Transport'))
  await expect(manager.askTask(session.id, 'watch')).rejects.toThrow(t('errors.steerFailed'))
  expect(store.get().pendingPrompts.map((item) => item.text)).toEqual(['HOLD'])
  await manager.askTask(session.id, 'watch')
  expect(ControlledAgent.steered).toHaveLength(1)
  expect(store.get().pendingPrompts.map((item) => item.text)).toEqual(['HOLD'])
  await manager.cancel(session.id)
})

it.each(['shell', 'workflow', 'monitor', undefined])(
  'Ask uses the kind label for an unnamed %s task',
  async (taskType) => {
    const manager = newManager()
    const { session } = await manager.createTask({ projectId, title: 'Unnamed', agent: 'codex' })
    background(ControlledAgent.instances[0], session.acpSessionId ?? '', {
      sessionUpdate: 'async_task_spawned',
      asyncTaskId: 'raw-id',
      taskType
    })
    await manager.askTask(session.id, 'raw-id')
    await status(session.id, 'idle')
    expect(ControlledAgent.sent.at(-1)?.text).toContain(
      t('prompts.askBackground', { name: taskType ?? 'task' })
    )
  }
)

it.each(['claude', 'codex', 'grok'] as const)(
  'approves Moly reads and searches in ask mode and describes writes for %s',
  async (kind) => {
    const manager = kind === 'grok' ? (await grokSession('ask')).manager : newManager()
    const session =
      kind === 'grok'
        ? store.get().sessions.at(-1)
        : (await manager.createTask({ projectId, title: 'Script permissions', agent: kind }))
            .session
    if (!session) throw new Error('Missing session')
    await manager.setPolicy(session.id, 'ask')
    const agent = latestAgent()
    for (const tool of [
      'moly_read',
      'moly_search',
      'moly_run',
      'moly_reader',
      'mcp__other__moly_read',
      'mcp.other.moly_search',
      'bare'
    ]) {
      const title =
        tool === 'bare'
          ? 'moly_read'
          : tool.startsWith('mcp')
            ? tool
            : kind === 'codex'
              ? `mcp.molylab.${tool}`
              : kind === 'claude'
                ? `mcp__molylab__${tool}`
                : `molylab__${tool}`
      const input = { description: 'Count open tickets', code: 'return 1' }
      const count = permissionRequests().length
      const response = agent.askPermission(session.acpSessionId ?? '', tool, [], {
        title,
        kind: 'execute',
        rawInput: kind === 'codex' ? { arguments: input } : input,
        ...(kind === 'claude' ? { _meta: { claudeCode: { toolName: title } } } : {})
      })
      if (tool !== 'moly_read' && tool !== 'moly_search') {
        const card = permissionRequests().at(-1)
        expect(card?.title).toBe(tool === 'moly_run' ? input.description : title)
        if (card) manager.respondPermission(card.requestId, 'reject')
        expect(await response).toMatchObject({ outcome: { optionId: 'reject' } })
      } else {
        expect(await response).toMatchObject({ outcome: { optionId: 'allow' } })
        expect(permissionRequests()).toHaveLength(count)
      }
    }
  }
)

it('searches conversations only in the requested space with segments and a 20-result limit', () => {
  const index = ConversationIndex.open(join(root, 'search.sqlite'))
  try {
    const manager = newManager({ conversations: index })
    store.update((draft) => {
      draft.spaces.push({ ...draft.spaces[0], id: 'other' })
      draft.projects.push({ ...draft.projects[0], id: 'other-project', spaceId: 'other' })
      draft.tasks.push(
        taskOf('local', { projectId }),
        taskOf('foreign', { projectId: 'other-project' })
      )
      draft.sessions.push(sessionOf('local'), sessionOf('foreign'))
    })
    const items: ChatItem[] = Array.from({ length: 21 }, (_, i) => ({
      kind: 'agent',
      id: String(i),
      turnId: 'turn',
      content: [{ type: 'text', text: 'needle discussion' }]
    }))
    index.replace('local', items)
    index.replace('foreign', items)
    const found = manager.searchConversations(store.get().spaces[0].id, 'needle')
    expect(found).toHaveLength(20)
    expect(found.every((match) => match.sessionId === 'local')).toBe(true)
    expect(found[0]?.segments).toContainEqual({ text: 'needle', match: true })
    expect(
      manager.searchConversations('other', 'needle').every((match) => match.sessionId === 'foreign')
    ).toBe(true)
    expect(() => manager.searchConversations('missing', 'needle')).toThrow('Unknown space')
  } finally {
    index.close()
  }
})

it('reports when conversation search is unavailable', () => {
  expect(() => newManager().searchConversations(store.get().spaces[0].id, 'needle')).toThrow(
    t('errors.conversationSearchUnavailable')
  )
})

describe('a CLI update', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
  })

  const backgroundShell: AirUpdate = { ...asyncTurn, asyncTaskId: 'shell', taskType: 'shell' }

  it('counts an agent busy while a session of it starts, works a turn or runs background work', async () => {
    const manager = newManager()
    const starting = ControlledAgent.hold('initialize')
    const created = manager.createTask({ projectId, title: 'Busy', agent: 'claude' })
    await starting.reached.promise
    expect(manager.agentBusy('claude')).toBe(true)
    starting.release.resolve()
    const { session } = await created
    await promptUntilIdle(manager, session.id, 'hi')
    expect(manager.agentBusy('claude')).toBe(false)

    const turn = ControlledAgent.hold('prompt')
    const idle = status(session.id, 'idle')
    await manager.sendPrompt(session.id, 'long')
    await turn.reached.promise
    expect(manager.agentBusy('claude')).toBe(true)
    expect(manager.agentBusy('codex')).toBe(false)
    turn.release.resolve()
    await idle
    expect(manager.agentBusy('claude')).toBe(false)

    background(latestAgent(), session.acpSessionId ?? '', backgroundShell)
    expect(manager.agentBusy('claude')).toBe(true)
  })

  it('no longer counts the agent busy when it announces the end of a turn or background work', async () => {
    const busyAt: { type: string; busy: boolean }[] = []
    const manager = newManager({
      emit: (event) => {
        emit(event)
        if (
          event.type === 'background' ||
          (event.type === 'session-status' && event.status === 'idle')
        )
          busyAt.push({ type: event.type, busy: manager.agentBusy('claude') })
      }
    })
    const { session } = await manager.createTask({ projectId, title: 'Ends', agent: 'claude' })
    await promptUntilIdle(manager, session.id, 'hi')
    expect(busyAt.at(-1)).toEqual({ type: 'session-status', busy: false })

    const agent = latestAgent()
    background(agent, session.acpSessionId ?? '', backgroundShell)
    expect(busyAt.at(-1)).toEqual({ type: 'background', busy: true })
    background(agent, session.acpSessionId ?? '', {
      sessionUpdate: 'async_task_state_update',
      asyncTaskId: 'shell',
      state: 'completed'
    })
    expect(busyAt.at(-1)).toEqual({ type: 'background', busy: false })
  })

  it('releases an idle session at once and starts its next message on a new process', async () => {
    const manager = newManager()
    const { session } = await manager.createTask({ projectId, title: 'Idle', agent: 'claude' })
    await promptUntilIdle(manager, session.id, 'hi')
    const old = latestAgent()
    const dispose = vi.spyOn(AcpSession.prototype, 'dispose')

    manager.releaseAtIdle('claude')
    await vi.advanceTimersByTimeAsync(0)
    expect(dispose).toHaveBeenCalledTimes(1)
    expect(manager.liveSessions()).toContain(session.id)

    expect(await reply(manager, session.id, 'again')).toBe('echo: again')
    expect(latestAgent()).not.toBe(old)
  })

  it('lets a working session finish on the old process, then starts its next message on a new one', async () => {
    const manager = newManager()
    const { session } = await manager.createTask({ projectId, title: 'Move', agent: 'claude' })
    await promptUntilIdle(manager, session.id, 'hi')
    const turn = ControlledAgent.hold('prompt')
    const idle = status(session.id, 'idle')
    await manager.sendPrompt(session.id, 'long')
    await turn.reached.promise
    const old = latestAgent()
    const dispose = vi.spyOn(AcpSession.prototype, 'dispose')

    manager.releaseAtIdle('claude')
    await vi.advanceTimersByTimeAsync(0)
    expect(dispose).not.toHaveBeenCalled()

    turn.release.resolve()
    await idle
    await vi.advanceTimersByTimeAsync(0)
    expect(dispose).toHaveBeenCalledTimes(1)
    expect(lastAgentText(await manager.openSession(session.id))).toBe('echo: long')

    expect(await reply(manager, session.id, 'again')).toBe('echo: again')
    expect(latestAgent()).not.toBe(old)
  })

  it('keeps a process with background work until that work ends', async () => {
    const manager = newManager()
    const { session } = await manager.createTask({ projectId, title: 'Shell', agent: 'claude' })
    await promptUntilIdle(manager, session.id, 'hi')
    const rootId = session.acpSessionId ?? ''
    background(latestAgent(), rootId, backgroundShell)
    const dispose = vi.spyOn(AcpSession.prototype, 'dispose')

    manager.releaseAtIdle('claude')
    await vi.advanceTimersByTimeAsync(0)
    expect(dispose).not.toHaveBeenCalled()

    background(latestAgent(), rootId, {
      sessionUpdate: 'async_task_state_update',
      asyncTaskId: 'shell',
      state: 'completed'
    })
    await vi.advanceTimersByTimeAsync(0)
    expect(dispose).toHaveBeenCalledTimes(1)
  })

  it('leaves alone a process that replaced the one it saw before the session went idle', async () => {
    const manager = newManager()
    const { session } = await manager.createTask({ projectId, title: 'Replaced', agent: 'claude' })
    await promptUntilIdle(manager, session.id, 'hi')
    const dispose = vi.spyOn(AcpSession.prototype, 'dispose')
    const restarted = manager.restartSession(session.id)
    manager.releaseAtIdle('claude')

    await restarted
    await vi.advanceTimersByTimeAsync(0)
    expect(dispose).toHaveBeenCalledTimes(1)
    const replacement = latestAgent()
    expect(await reply(manager, session.id, 'again')).toBe('echo: again')
    expect(latestAgent()).toBe(replacement)
  })

  async function releasedSession(manager: SessionManager): Promise<{ id: string }> {
    const { session } = await manager.createTask({ projectId, title: 'Held', agent: 'claude' })
    await promptUntilIdle(manager, session.id, 'hi')
    manager.releaseAtIdle('claude')
    await vi.advanceTimersByTimeAsync(0)
    return { id: session.id }
  }

  // The start is parked at the hold: nothing in start awaits before it.
  function startReached(sessionId: string): Promise<MolyEvent> {
    return waitFor(
      (event): event is MolyEvent =>
        event.type === 'session-activity' &&
        event.sessionId === sessionId &&
        event.activity.startingSince !== undefined
    )
  }

  it('holds a start until every update of the agent settles', async () => {
    const startLog = vi.fn()
    const manager = newManager({ startLog })
    const { id } = await releasedSession(manager)
    const first = Promise.withResolvers<void>()
    const second = Promise.withResolvers<void>()
    manager.holdStarts('claude', first.promise, 60_000)
    manager.holdStarts('claude', second.promise, 60_000)

    const reached = startReached(id)
    const answered = reply(manager, id, 'after')
    await reached
    second.reject(new Error('npm failed'))
    await vi.advanceTimersByTimeAsync(5_000)
    first.resolve()

    expect(await answered).toBe('echo: after')
    expect(startLog).toHaveBeenLastCalledWith(expect.stringContaining(' update=5000ms '))
  })

  it('ends a start held behind a hung update at the deadline and logs it', async () => {
    const startLog = vi.fn()
    const manager = newManager({ startLog })
    const { id } = await releasedSession(manager)
    manager.holdStarts('claude', new Promise<never>(() => {}), 60_000)

    const reached = startReached(id)
    const answered = reply(manager, id, 'after')
    await reached
    await vi.advanceTimersByTimeAsync(60_000)

    expect(await answered).toBe('echo: after')
    expect(startLog).toHaveBeenCalledWith(
      expect.stringContaining('claude update still running at its deadline')
    )
    expect(startLog).toHaveBeenLastCalledWith(expect.stringContaining(' update=60000ms '))
  })

  describe('that restarts the sessions of its agent', () => {
    const sentTexts = (): string[] => ControlledAgent.sent.map(({ text }) => text)
    const continued = t('prompts.continue')
    const shell: AirUpdate = {
      ...asyncTurn,
      asyncTaskId: 'shell',
      taskType: 'shell',
      name: 'npm run dev'
    }

    // The update waits for title requests in flight, which the default runner never settles.
    const updatingManager = (patch: Partial<SessionManagerDeps> = {}): SessionManager =>
      newManager({ runTitle: async () => 'Title', ...patch })

    async function idleSession(manager: SessionManager, agent: Session['agent']): Promise<Session> {
      const { session } = await manager.createTask({ projectId, title: 'Update', agent })
      await promptUntilIdle(manager, session.id, 'hi')
      return store.get().sessions.find(({ id }) => id === session.id) ?? session
    }

    const notices = (manager: SessionManager, id: string): string[] =>
      manager.transcriptSnapshot(id).flatMap((item) => (item.kind === 'notice' ? [item.text] : []))

    // Every process of the updated agent is gone while the install runs.
    function installing(
      disposed: { mock: { calls: unknown[] } },
      stopped: number
    ): () => Promise<string> {
      return vi.fn(async () => {
        expect(disposed.mock.calls).toHaveLength(stopped)
        expect(sentTexts()).not.toContain(continued)
        return '2.1.357'
      })
    }

    it('stops the working and idle sessions, installs, then continues the cut answer', async () => {
      const manager = updatingManager()
      const working = await idleSession(manager, 'claude')
      const idle = await idleSession(manager, 'claude')
      const other = await idleSession(manager, 'codex')
      await manager.sendPrompt(working.id, 'HOLD')
      const ends: TurnEnd[] = []
      manager.onTurnEnd((event) => void ends.push(event))
      const install = installing(vi.spyOn(AcpSession.prototype, 'dispose'), 2)
      const before = ControlledAgent.instances.length

      const done = status(working.id, 'idle')
      await manager.restartAgentForUpdate('claude', install, 60_000)
      await done

      expect(install).toHaveBeenCalledTimes(1)
      expect(ends[0]).toMatchObject({ stopReason: 'cancelled', retrying: true })
      expect(sentTexts().at(-1)).toBe(continued)
      expect(ControlledAgent.instances).toHaveLength(before + 1)
      const moved = t('chat.movedToUpdate', { agent: 'Claude Code', version: '2.1.357' })
      expect(notices(manager, working.id)).toContain(moved)
      expect(notices(manager, idle.id)).not.toContain(moved)
      expect(manager.transcriptSnapshot(working.id)).toContainEqual(
        expect.objectContaining({ kind: 'user', origin: 'continue', reason: 'update' })
      )
      expect(await reply(manager, idle.id, 'again')).toBe('echo: again')
      expect(ControlledAgent.instances).toHaveLength(before + 2)
      expect(await reply(manager, other.id, 'same')).toBe('echo: same')
      expect(ControlledAgent.instances).toHaveLength(before + 2)
    })

    it('continues on the old CLI without a note when the install fails', async () => {
      const manager = updatingManager()
      const { id } = await idleSession(manager, 'codex')
      await manager.sendPrompt(id, 'HOLD')
      const done = status(id, 'idle')
      const failed = manager.restartAgentForUpdate(
        'codex',
        () => Promise.reject(new Error('EPERM')),
        60_000
      )
      await expect(failed).rejects.toThrow('EPERM')
      await done
      expect(sentTexts().at(-1)).toBe(continued)
      expect(notices(manager, id)).toEqual([])
      expect(manager.agentBusy('codex')).toBe(false)
    })

    it('stops an agent that ignores the request before the install', async () => {
      const manager = updatingManager()
      const { id } = await idleSession(manager, 'claude')
      await manager.sendPrompt(id, 'LONGCMD')
      const install = installing(vi.spyOn(AcpSession.prototype, 'dispose'), 1)
      const done = status(id, 'idle')
      const updated = manager.restartAgentForUpdate('claude', install, 60_000)
      await vi.advanceTimersByTimeAsync(CANCEL_GRACE_MS)
      await updated
      await done
      expect(install).toHaveBeenCalledTimes(1)
      expect(sentTexts().at(-1)).toBe(continued)
    })

    it('names the background work it stopped, and nothing about accounts', async () => {
      const manager = updatingManager()
      const { id, acpSessionId } = await idleSession(manager, 'claude')
      background(latestAgent(), acpSessionId ?? '', shell)
      const done = status(id, 'idle')
      await manager.restartAgentForUpdate('claude', async () => '2.1.357', 60_000)
      await done
      const prompt = sentTexts().at(-1) ?? ''
      expect(prompt).toContain('- npm run dev')
      expect(prompt).toContain(continued)
      expect(prompt).not.toMatch(/account|switch|limit/i)
    })

    it('sends a prompt again when the agent had not shown it got it', async () => {
      const manager = updatingManager()
      const { id } = await idleSession(manager, 'claude')
      const gate = ControlledAgent.hold('prompt')
      await manager.sendPrompt(id, 'MESSAGE lost')
      await gate.reached.promise
      const done = status(id, 'idle')
      await manager.restartAgentForUpdate('claude', async () => '2.1.357', 60_000)
      await done
      expect(sentTexts().slice(-2)).toEqual(['MESSAGE lost', 'MESSAGE lost'])
      expect(lastAgentText(manager.transcriptSnapshot(id))).toBe('lost')
      expect(store.get().pendingPrompts).toEqual([])
    })

    it('keeps an open question and sends its answer to the new process', async () => {
      const manager = updatingManager()
      const { id } = await idleSession(manager, 'claude')
      const asked = waitFor(
        (event): event is Extract<MolyEvent, { type: 'quick-replies' }> =>
          event.type === 'quick-replies' && event.value !== null
      )
      await manager.sendPrompt(id, 'QUESTION')
      const question = (await asked).value
      await manager.restartAgentForUpdate('claude', async () => '2.1.357', 60_000)
      expect(sentTexts().at(-1)).toBe('QUESTION')
      expect(store.get().sessions.find((session) => session.id === id)).toMatchObject({
        status: 'idle',
        pendingQuestion: { id: question?.id }
      })
      const done = status(id, 'idle')
      await manager.sendQuickReply(id, question?.id ?? '', [0])
      await done
      expect(sentTexts().at(-1)).toContain('File the issue?')
    })

    it('holds a prompt sent during the install until it ends, after the cut answer', async () => {
      const manager = updatingManager()
      const { id } = await idleSession(manager, 'claude')
      await manager.sendPrompt(id, 'HOLD')
      const installed = Promise.withResolvers<string>()
      const reached = Promise.withResolvers<void>()
      const updated = manager.restartAgentForUpdate(
        'claude',
        () => {
          reached.resolve()
          return installed.promise
        },
        60_000
      )
      await reached.promise
      expect(await manager.sendPrompt(id, 'next')).toMatchObject({ queued: true })
      expect(sentTexts().at(-1)).toBe('HOLD')
      const done = status(id, 'idle')
      installed.resolve('2.1.357')
      await updated
      await done
      expect(sentTexts().slice(-2)).toEqual([continued, 'next'])
    })

    it('does not wait for a session whose restart is held by the update itself', async () => {
      const manager = updatingManager()
      const { id } = await idleSession(manager, 'claude')
      const restarted = manager.restartSession(id)
      await manager.restartAgentForUpdate('claude', async () => '2.1.357', 60_000)
      await restarted
      const replacement = latestAgent()
      expect(await reply(manager, id, 'after')).toBe('echo: after')
      expect(latestAgent()).toBe(replacement)
    })

    it('installs although a session is removed as its turn is cut', async () => {
      const manager = updatingManager()
      const removed = await idleSession(manager, 'claude')
      const other = await idleSession(manager, 'claude')
      await manager.sendPrompt(removed.id, 'HOLD')
      await manager.sendPrompt(other.id, 'HOLD')
      const removals: Promise<void>[] = []
      manager.onTurnEnd(({ sessionId }) => {
        if (sessionId === removed.id) removals.push(manager.removeAfterTurn(sessionId))
      })
      const install = vi.fn(async () => '2.1.357')
      const done = status(other.id, 'idle')
      await manager.restartAgentForUpdate('claude', install, 60_000)
      await done
      await Promise.all(removals)
      expect(install).toHaveBeenCalledTimes(1)
      expect(store.get().sessions.map(({ id }) => id)).toEqual([other.id])
      expect(sentTexts().at(-1)).toBe(continued)
    })

    it('continues a cut turn whose chat is opened while its process stops', async () => {
      const manager = updatingManager()
      const { id } = await idleSession(manager, 'claude')
      await manager.sendPrompt(id, 'LONGCMD')
      const stopping = ControlledAgent.hold('dispose')
      const done = status(id, 'idle')
      const updated = manager.restartAgentForUpdate('claude', async () => '2.1.357', 60_000)
      await vi.advanceTimersByTimeAsync(CANCEL_GRACE_MS)
      await stopping.reached.promise
      const opened = manager.openSession(id)
      stopping.release.resolve()
      await updated
      await opened
      await done
      expect(sentTexts().at(-1)).toBe(continued)
    })

    it('does not wait for a compaction whose fresh session the update holds', async () => {
      const summarised = Promise.withResolvers<void>()
      const proceed = Promise.withResolvers<void>()
      const manager = updatingManager()
      const { id } = await idleSession(manager, 'claude')
      manager.onTurnEnd(async ({ origins }) => {
        if (!origins.includes('compact')) return
        summarised.resolve()
        await proceed.promise
      })
      // Handlers run in order, so this one parks the turn end before the compaction's own.
      const compacting = manager.compact(id, { mode: 'fresh' })
      await summarised.promise
      const install = vi.fn(async () => '2.1.357')
      const updated = manager.restartAgentForUpdate('claude', install, 60_000)
      proceed.resolve()
      await updated
      expect(install).toHaveBeenCalledTimes(1)
      expect(await compacting).toMatchObject({ mode: 'handover' })
    })

    it('gives a turn the agent runs on its own time to stop', async () => {
      const manager = updatingManager()
      const { id, acpSessionId } = await idleSession(manager, 'claude')
      const agent = latestAgent()
      background(agent, acpSessionId ?? '', asyncTurn)
      const dispose = vi.spyOn(AcpSession.prototype, 'dispose')
      const done = status(id, 'idle')
      const updated = manager.restartAgentForUpdate('claude', async () => '2.1.357', 60_000)
      await vi.advanceTimersByTimeAsync(CANCEL_GRACE_MS - 1)
      expect(dispose).not.toHaveBeenCalled()
      background(agent, acpSessionId ?? '', {
        sessionUpdate: 'async_task_state_update',
        asyncTaskId: 'turn',
        state: 'cancelled'
      })
      await updated
      await done
      expect(sentTexts().at(-1)).toBe(continued)
    })

    it('asks a form of several questions again, since one message cannot answer it', async () => {
      const manager = updatingManager()
      const { id } = await idleSession(manager, 'claude')
      const asked = waitFor(
        (event): event is MolyEvent => event.type === 'quick-replies' && event.value !== null
      )
      await manager.sendPrompt(id, 'QUESTIONS')
      await asked
      const done = status(id, 'idle')
      await manager.restartAgentForUpdate('claude', async () => '2.1.357', 60_000)
      await done
      expect(sentTexts().at(-1)).toBe(continued)
      expect(store.get().sessions[0].pendingQuestion).toBeUndefined()
    })

    it('installs only after a title request in flight ends', async () => {
      const title = Promise.withResolvers<string>()
      const manager = updatingManager({ runTitle: () => title.promise })
      const { id } = await idleSession(manager, 'claude')
      await manager.transition(id, async () => {})
      const install = vi.fn(async () => '2.1.357')
      const updated = manager.restartAgentForUpdate('claude', install, 60_000)
      await vi.advanceTimersByTimeAsync(1_000)
      expect(install).not.toHaveBeenCalled()
      title.resolve('Title')
      await updated
      expect(install).toHaveBeenCalledTimes(1)
    })

    it('leaves work the operator stopped at rest', async () => {
      const manager = updatingManager()
      const { id, acpSessionId } = await idleSession(manager, 'claude')
      await manager.sendPrompt(id, 'HOLD')
      background(latestAgent(), acpSessionId ?? '', shell)
      await manager.cancel(id)
      await manager.restartAgentForUpdate('claude', async () => '2.1.357', 60_000)
      expect(sentTexts().at(-1)).toBe('HOLD')
      expect(store.get().pendingPrompts).toEqual([])
    })
  })

  it('does not hold starts of another agent', async () => {
    const manager = newManager()
    manager.holdStarts('claude', new Promise<never>(() => {}), 60_000)
    const { session } = await manager.createTask({ projectId, title: 'Codex', agent: 'codex' })
    expect(await reply(manager, session.id, 'hi')).toBe('echo: hi')
  })
})

describe('forking a chat', () => {
  const agentTexts = (items: ChatItem[]): string[] =>
    items.flatMap((item) =>
      item.kind === 'agent' ? item.content.flatMap((b) => (b.type === 'text' ? [b.text] : [])) : []
    )

  async function twoTurns(): Promise<{ manager: SessionManager; source: Session; turn1: string }> {
    const manager = newManager()
    const { session } = await manager.createTask({ projectId, title: 'Fork', agent: 'claude' })
    await promptUntilIdle(manager, session.id, 'MESSAGE one')
    await promptUntilIdle(manager, session.id, 'MESSAGE two')
    const items = await manager.openSession(session.id)
    const turn1 = items.find((item) => item.kind === 'agent')?.turnId ?? ''
    const source = store.get().sessions.find(({ id }) => id === session.id)
    if (!source) throw new Error('The source session is gone')
    return { manager, source, turn1 }
  }

  it('opens a chat in the same task that remembers turn 1 of 2 and leaves the source as it was', async () => {
    const { manager, source, turn1 } = await twoTurns()
    const sourceItems = manager.transcriptSnapshot(source.id)
    const sourceHistory = structuredClone(ControlledAgent.history.get(source.acpSessionId ?? ''))

    const fork = await manager.forkSession(source.id, turn1)

    expect(fork).toMatchObject({
      taskId: source.taskId,
      agent: source.agent,
      accountId: source.accountId,
      policy: source.policy,
      options: source.options,
      promptOrigins: source.promptOrigins
    })
    expect(fork.acpSessionId).not.toBe(source.acpSessionId)
    const reply = sourceItems.find((item) => item.kind === 'agent')
    expect(latestAgent().meta).toMatchObject({
      jetbrains: {
        air: {
          fork: {
            version: 1,
            messageId: reply?.kind === 'agent' ? reply.messageId : 'missing',
            messageOccurrence: 1
          }
        }
      }
    })
    const forkHistory = ControlledAgent.history.get(fork.acpSessionId ?? '') ?? []
    expect(JSON.stringify(forkHistory)).toContain('MESSAGE one')
    expect(JSON.stringify(forkHistory)).not.toContain('MESSAGE two')
    const forkItems = await manager.openSession(fork.id)
    expect(agentTexts(forkItems)).toEqual(['one'])
    expect(fork.name).toBe(t('rewind.forkName', { name: source.name }))
    expect(forkItems.at(-1)).toMatchObject({
      kind: 'notice',
      text: t('rewind.forkedFrom', { name: source.name })
    })
    expect(manager.transcriptSnapshot(source.id)).toEqual(sourceItems)
    expect(ControlledAgent.history.get(source.acpSessionId ?? '')).toEqual(sourceHistory)

    await promptUntilIdle(manager, fork.id, 'MESSAGE three')
    expect(ControlledAgent.sent.at(-1)?.text).toBe('MESSAGE three')
    await manager.shutdown()
    const resumed = newManager()
    await resumed.openSession(fork.id)
    await promptUntilIdle(resumed, fork.id, 'MESSAGE four')
    expect(agentTexts(resumed.transcriptSnapshot(fork.id))).toEqual(['one', 'three', 'four'])
  })

  it('removes the new chat and says why when the agent cannot fork', async () => {
    const { manager, source, turn1 } = await twoTurns()
    ControlledAgent.canFork = false

    await expect(manager.forkSession(source.id, turn1)).rejects.toThrow(
      t('errors.fork.unsupported', { agent: t('vendor.claude') })
    )
    expect(store.get().sessions.map(({ id }) => id)).toEqual([source.id])
  })
})
