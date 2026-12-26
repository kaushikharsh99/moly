import type { AppState } from '../../src/shared/types'
import { expect, it, vi } from 'vitest'
import { registerIpc, type IpcDeps } from '../../src/main/ipc'
import { startState, startLimits } from '../fixtures/start-accounts'
import { taskOf, sessionOf } from '../fixtures/session'

const handlers = vi.hoisted(
  () => new Map<string, (event: unknown, ...args: unknown[]) => Promise<unknown>>()
)
vi.mock('electron', () => ({
  app: {},
  BrowserWindow: {},
  dialog: {},
  ipcMain: {
    handle: (name: string, fn: (event: unknown, ...args: unknown[]) => Promise<unknown>) =>
      handlers.set(name, fn)
  }
}))

function setup(held?: string): {
  state: AppState
  manager: Record<
    'createTask' | 'adoptTask' | 'createSession' | 'sendPrompt' | 'switchAccount',
    ReturnType<typeof vi.fn>
  >
  needsSignIn: Set<string>
  call: (method: string, ...input: unknown[]) => Promise<unknown>
} {
  const state = startState()
  const task = taskOf('task', { projectId: 'p' })
  state.tasks.push(task)
  const session = sessionOf('session')
  const manager = {
    createTask: vi.fn(async () => ({ task, session })),
    adoptTask: vi.fn(async () => ({ task, session })),
    createSession: vi.fn(async () => ({ session })),
    sendPrompt: vi.fn(async () => ({})),
    switchAccount: vi.fn(async () => ({ mode: 'load', sessionId: session.id }))
  }
  const needsSignIn = new Set<string>()
  const frame = {}
  registerIpc({
    skills: { api: {} },
    store: { get: () => state },
    manager,
    accounts: { needsSignIn: (id: string) => needsSignIn.has(id) },
    limits: {
      all: startLimits,
      exhaustedUntil: (id: string) => (id === held ? Date.now() + 60_000 : null)
    },
    window: { isDestroyed: () => false, webContents: { id: 1, mainFrame: frame } }
  } as unknown as IpcDeps)
  const call = async (method: string, ...input: unknown[]): Promise<unknown> => {
    const handler = handlers.get(`moly:${method}`)
    if (!handler) throw new Error('Missing handler')
    return handler({ sender: { id: 1, mainFrame: frame }, senderFrame: frame }, ...input)
  }
  return { state, manager, needsSignIn, call }
}

it('passes an explicit exhausted account to task, adopted task, ticket and session launches', async () => {
  const { manager, call } = setup()
  const input = { projectId: 'p', title: '', agent: 'claude', accountId: 'a' }
  await call('createTask', input)
  expect(manager.createTask).toHaveBeenLastCalledWith(input, {
    accountId: 'a',
    skillFlowId: null,
    startInBackground: true
  })
  const adopt = { ...input, source: { kind: 'branch', branch: 'main' } }
  await call('adoptTask', adopt)
  expect(manager.adoptTask).toHaveBeenCalledWith(adopt, {
    accountId: 'a',
    skillFlowId: null,
    startInBackground: true
  })
  await call('createTaskFromTicket', {
    projectId: 'p',
    agent: 'claude',
    accountId: 'a',
    ticket: {
      provider: 'github',
      id: '#1',
      title: 'Issue',
      url: 'https://github.com/a/b/issues/1',
      body: '',
      state: 'open'
    }
  })
  expect(manager.createTask).toHaveBeenLastCalledWith(expect.objectContaining({ title: 'Issue' }), {
    accountId: 'a',
    skillFlowId: null,
    startInBackground: true
  })
  await call('createSession', { taskId: 'task', agent: 'claude', accountId: 'a' })
  expect(manager.createSession).toHaveBeenCalledWith('task', 'claude', {
    accountId: 'a',
    skillFlowId: null,
    startInBackground: true
  })
})
it('defaults to the best account and refuses accounts outside the project or agent', async () => {
  const { manager, call } = setup()
  await call('createSession', { taskId: 'task', agent: 'claude' })
  expect(manager.createSession).toHaveBeenCalledWith('task', 'claude', {
    accountId: 'b',
    skillFlowId: null,
    startInBackground: true
  })
  await expect(
    call('createSession', { taskId: 'task', agent: 'codex', accountId: 'a' })
  ).rejects.toThrow()
  await expect(
    call('createSession', { taskId: 'task', agent: 'claude', accountId: 'removed' })
  ).rejects.toThrow()
})
it('skips an account a limit put on hold when it picks the account itself', async () => {
  const heldB = setup('b')
  await heldB.call('createSession', { taskId: 'task', agent: 'claude' })
  expect(heldB.manager.createSession).toHaveBeenLastCalledWith('task', 'claude', {
    accountId: 'a',
    skillFlowId: null,
    startInBackground: true
  })
  const heldA = setup('a')
  await heldA.call('createSession', { taskId: 'task', agent: 'claude' })
  expect(heldA.manager.createSession).toHaveBeenLastCalledWith('task', 'claude', {
    accountId: 'b',
    skillFlowId: null,
    startInBackground: true
  })
})
it.each(['claude', 'codex'] as const)(
  'maps the %s default-login option to a null session account',
  async (agent) => {
    const { state, manager, call } = setup()
    state.spaces[0].identity.claudeAccountIds = []
    state.spaces[0].identity.codexAccountIds = []
    await call('createSession', { taskId: 'task', agent, accountId: `default:${agent}` })
    expect(manager.createSession).toHaveBeenCalledWith('task', agent, {
      accountId: null,
      skillFlowId: null,
      startInBackground: true
    })
    await call('createSession', { taskId: 'task', agent })
    expect(manager.createSession).toHaveBeenLastCalledWith('task', agent, {
      accountId: null,
      skillFlowId: null,
      startInBackground: true
    })
  }
)

it('refuses an old offer click once the target needs sign-in and allows it after sign-in', async () => {
  const { manager, needsSignIn, call } = setup()
  needsSignIn.add('b')
  await expect(call('switchAccount', 'session', 'b', false)).rejects.toThrow(
    'B needs to sign in again (Accounts).'
  )
  expect(manager.switchAccount).not.toHaveBeenCalled()
  needsSignIn.delete('b')
  await call('switchAccount', 'session', 'b', false)
  expect(manager.switchAccount).toHaveBeenCalledWith('session', 'b', { stopWork: false })
})
