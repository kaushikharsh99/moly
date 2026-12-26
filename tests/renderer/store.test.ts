import { randomUUID } from 'node:crypto'
import { stubAnimationFrames, runFrame } from '../fixtures/animation-frames'
import { sessionOf, taskOf } from '../fixtures/session'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { addProject as registerProject } from '../../src/main/spaces'
import { defaultState } from '../../src/main/store'
import { Transcript } from '../../src/main/agents/transcript'
import { outputTail, TOOL_OUTPUT_LIMIT } from '../../src/shared/tool-output'
import { switcherOrder } from '../../src/shared/selection'
import {
  NO_TEST_PROGRESS,
  type LiveTestRun,
  type TestProgress
} from '../../src/shared/orchestrator/test-progress'
import {
  accountLoginBusy,
  apply,
  attachClipboardOffer,
  attachImages,
  attachPinImages,
  dismissClipboardOffer,
  handleClipboardImagePaste,
  editDraft,
  holdChips,
  pruneDraft,
  pasteHeldChips,
  pasteDraftText,
  removePinImage,
  sendPins,
  setPinNote,
  toggleFold,
  pasteClipboardFile,
  bindDraft,
  connectStore,
  connectStatus,
  deleteTarget,
  removeSession,
  loadPreviews,
  loadState,
  openOrchestrator,
  openOrchestratorTask,
  type StatusSource,
  dismissAccountLogin,
  dismissActionError,
  type DraftComposer,
  openSettings,
  pickProject,
  removeDraftImage,
  run,
  runUserTurn,
  select,
  selectCreated,
  selectSpace,
  selectTask,
  startAccountLogin,
  submitPrompt,
  submitQuickReply,
  submitNewTask,
  useMoly
} from '../../src/renderer/src/store'
import type {
  AppState,
  ChatItem,
  CliCheck,
  ConsoleWindow,
  LimitSnapshot,
  McpSecretStatus,
  McpServerConfig,
  MolyEvent,
  PendingAttention,
  PermissionRequest,
  PreviewState,
  PromptImage,
  PromptReceipt,
  SchemeState
} from '../../src/shared/types'
import type { PinsState } from '../../src/shared/frontend-mode'
import { readPromptImage } from '../../src/renderer/src/prompt-images'
import { t } from '../../src/renderer/src/strings/t'
import { rememberClipboardImage as rememberImageKey } from '../../src/shared/clipboard-image'

vi.mock('../../src/renderer/src/prompt-images', async (original) => ({
  ...(await original<object>()),
  readPromptImage: vi.fn()
}))

const item = (text: string): ChatItem => ({
  kind: 'agent',
  id: 'a',
  turnId: 'turn',
  content: [{ type: 'text', text }]
})
function stubDialog(open: boolean): void {
  vi.stubGlobal('document', { querySelector: () => (open ? {} : null) })
}

function fakeComposer(): DraftComposer {
  let text = ''
  const listeners = new Set<() => void>()
  return {
    getState: () => ({ text }),
    setText: (next) => {
      text = next
      listeners.forEach((listener) => listener())
    },
    subscribe: (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    }
  }
}

beforeEach(() => {
  useMoly.setState(useMoly.getInitialState(), true)
  stubAnimationFrames()
  vi.stubGlobal('window', { moly: { rememberSelection: async () => {} } })
})
afterEach(() => runFrame())
afterEach(() => vi.unstubAllGlobals())

it.each([false, true])('unread work is cleared only while the window is active: %s', (active) => {
  const state = defaultState()
  state.sessions.push(sessionOf('s', { unread: true }))
  const markSeen = vi.fn(async () => {})
  vi.stubGlobal('window', { moly: { markSeen } })
  useMoly.setState({ selectedSessionId: 's', windowActive: active })
  apply({ type: 'state', state })
  expect(markSeen).toHaveBeenCalledTimes(active ? 1 : 0)
  if (!active) {
    apply({ type: 'window', fullScreen: false, active: true })
    expect(markSeen).toHaveBeenCalledTimes(1)
  }
})

it('Close hides the window on Board and on a session without changing selection', () => {
  const hideWindow = vi.fn(async () => {})
  const rememberSelection = vi.fn(async () => {})
  vi.stubGlobal('window', { moly: { hideWindow, rememberSelection } })
  stubDialog(false)
  apply({ type: 'close' })
  expect(hideWindow).toHaveBeenCalledTimes(1)

  const state = defaultState()
  state.sessions = [sessionOf('s')]
  useMoly.setState({ state, selectedSessionId: 's' })
  apply({ type: 'close' })
  expect(rememberSelection).not.toHaveBeenCalled()
  expect(useMoly.getState().selectedSessionId).toBe('s')
  expect(hideWindow).toHaveBeenCalledTimes(2)
})

it('Close does nothing while a dialog is open', () => {
  const hideWindow = vi.fn(async () => {})
  const rememberSelection = vi.fn(async () => {})
  vi.stubGlobal('window', { moly: { hideWindow, rememberSelection } })
  stubDialog(true)
  const state = defaultState()
  state.sessions = [sessionOf('s')]
  useMoly.setState({ state, selectedSessionId: 's' })

  apply({ type: 'close' })

  expect(rememberSelection).not.toHaveBeenCalled()
  expect(hideWindow).not.toHaveBeenCalled()
  expect(useMoly.getState().selectedSessionId).toBe('s')
})

it('Close on Settings or Changelog goes back to the previous session, or Board, and keeps the window', () => {
  const hideWindow = vi.fn(async () => {})
  vi.stubGlobal('window', {
    moly: {
      hideWindow,
      rememberSelection: async () => {},
      openSession: async () => {},
      getOptions: async () => []
    }
  })
  stubDialog(false)
  const state = defaultState()
  state.sessions = [sessionOf('s')]
  useMoly.setState({ state, selectedSessionId: 's' })

  openSettings()
  openSettings('changelog')
  apply({ type: 'close' })
  expect(useMoly.getState()).toMatchObject({ settingsView: null, selectedSessionId: 's' })

  select(null)
  openSettings()
  apply({ type: 'close' })
  expect(useMoly.getState()).toMatchObject({ settingsView: null, selectedSessionId: null })
  expect(hideWindow).not.toHaveBeenCalled()
})

it('Close on Settings does not reopen a session removed meanwhile', () => {
  vi.stubGlobal('window', {
    moly: {
      hideWindow: async () => {},
      rememberSelection: async () => {},
      openSession: async () => {},
      getOptions: async () => []
    }
  })
  stubDialog(false)
  const state = defaultState()
  state.sessions = [sessionOf('s')]
  useMoly.setState({ state, selectedSessionId: 's' })

  openSettings()
  apply({ type: 'state', state: { ...state, sessions: [] } })
  apply({ type: 'close' })

  expect(useMoly.getState()).toMatchObject({ settingsView: null, selectedSessionId: null })
})

function spaceWithWorktrees(): AppState {
  const state = defaultState()
  const project = registerProject(state, '/repo', state.spaces[0].id)
  state.tasks = ['orchestrator', 'recent', 'worktree'].map((id) =>
    taskOf(id, { projectId: project.id })
  )
  state.sessions = [
    sessionOf('orchestrator', { lastActiveAt: '2026-01-01' }),
    sessionOf('recent', { lastActiveAt: '2026-01-02' }),
    sessionOf('worktree', { lastActiveAt: '2026-01-03' })
  ]
  return state
}

function removeSessions(state: AppState, ...ids: string[]): AppState {
  return {
    ...state,
    tasks: state.tasks.filter(({ id }) => !ids.includes(id)),
    sessions: state.sessions.filter(({ id }) => !ids.includes(id))
  }
}

// Main removes sessions or deletes a project's tasks one at a time, publishing state after each.
function stubDeletion(steps: AppState[]): { openSession: ReturnType<typeof vi.fn> } {
  const openSession = vi.fn(async () => {})
  const publish = async (): Promise<void> => {
    for (const state of steps) apply({ type: 'state', state })
  }
  vi.stubGlobal('window', {
    moly: {
      rememberSelection: async () => {},
      openSession,
      getOptions: async () => [],
      getSessionIdentity: async () => null,
      markSeen: async () => {},
      deleteTarget: publish,
      removeSession: publish
    }
  })
  return { openSession }
}

it('deleting the open worktree opens the session viewed before it in its space', async () => {
  const state = spaceWithWorktrees()
  state.settings.openedSessions = ['worktree', 'orchestrator']
  useMoly.setState({ state, selectedSessionId: 'worktree' })
  const { openSession } = stubDeletion([removeSessions(state, 'worktree')])
  await deleteTarget({ kind: 'task', id: 'worktree' }, 'seen')
  expect(useMoly.getState().selectedSessionId).toBe('orchestrator')
  expect(openSession).toHaveBeenCalledWith('orchestrator')
})

it('deleting a worktree that is not open keeps the open session', async () => {
  const state = spaceWithWorktrees()
  useMoly.setState({ state, selectedSessionId: 'worktree' })
  const { openSession } = stubDeletion([removeSessions(state, 'recent')])
  await deleteTarget({ kind: 'task', id: 'recent' }, 'seen')
  expect(useMoly.getState().selectedSessionId).toBe('worktree')
  expect(openSession).not.toHaveBeenCalled()
})

it("deleting the open worktree with nothing viewed before opens the space's live session", async () => {
  const state = spaceWithWorktrees()
  useMoly.setState({ state, selectedSessionId: 'worktree' })
  stubDeletion([removeSessions(state, 'worktree')])
  await deleteTarget({ kind: 'task', id: 'worktree' }, 'seen')
  expect(useMoly.getState().selectedSessionId).toBe('recent')
})

it('deleting a project task by task opens no sibling on the way and ends on the empty space', async () => {
  const state = spaceWithWorktrees()
  const spaceId = state.spaces[0].id
  state.settings.openedSessions = ['worktree', 'recent']
  useMoly.setState({ state, selectedSessionId: 'worktree', selectedSpaceId: spaceId })
  const { openSession } = stubDeletion([
    removeSessions(state, 'worktree'),
    removeSessions(state, 'worktree', 'recent'),
    { ...removeSessions(state, 'worktree', 'recent', 'orchestrator'), projects: [] }
  ])
  await deleteTarget({ kind: 'project', id: state.projects[0].id }, 'seen')
  expect(openSession).not.toHaveBeenCalled()
  expect(useMoly.getState()).toMatchObject({
    selectedSessionId: null,
    selectedSpaceId: spaceId,
    emptySpaceId: spaceId
  })
})

it('removing the open session opens the session viewed before it in its space', async () => {
  const state = spaceWithWorktrees()
  state.settings.openedSessions = ['worktree', 'orchestrator']
  useMoly.setState({ state, selectedSessionId: 'worktree' })
  const { openSession } = stubDeletion([removeSessions(state, 'worktree')])
  await removeSession('worktree')
  expect(useMoly.getState().selectedSessionId).toBe('orchestrator')
  expect(openSession).toHaveBeenCalledWith('orchestrator')
})

it("removing the open session with nothing viewed before opens the space's live session", async () => {
  const state = spaceWithWorktrees()
  useMoly.setState({ state, selectedSessionId: 'worktree' })
  stubDeletion([removeSessions(state, 'worktree')])
  await removeSession('worktree')
  expect(useMoly.getState().selectedSessionId).toBe('recent')
})

it("removing the space's last session shows the space's empty screen", async () => {
  const state = removeSessions(spaceWithWorktrees(), 'orchestrator', 'recent')
  const spaceId = state.spaces[0].id
  useMoly.setState({ state, selectedSessionId: 'worktree' })
  const { openSession } = stubDeletion([removeSessions(state, 'worktree')])
  await removeSession('worktree')
  expect(openSession).not.toHaveBeenCalled()
  expect(useMoly.getState()).toMatchObject({ selectedSessionId: null, emptySpaceId: spaceId })
})

it('removing a session that is not open keeps the open session', async () => {
  const state = spaceWithWorktrees()
  useMoly.setState({ state, selectedSessionId: 'worktree' })
  const { openSession } = stubDeletion([removeSessions(state, 'recent')])
  await removeSession('recent')
  expect(useMoly.getState().selectedSessionId).toBe('worktree')
  expect(openSession).not.toHaveBeenCalled()
})

it('a session draft is bound to its composer and survives the composer going away', () => {
  useMoly.setState({ drafts: { A: 'unsent' } })
  const composer = fakeComposer()
  const unbind = bindDraft('A', composer)
  expect(composer.getState().text).toBe('unsent')

  composer.setText('unsent, and more')
  expect(useMoly.getState().drafts).toEqual({ A: 'unsent, and more' })
  unbind()
  composer.setText('')
  expect(useMoly.getState().drafts).toEqual({ A: 'unsent, and more' })

  const other = fakeComposer()
  bindDraft('B', other)
  expect(other.getState().text).toBe('')
  other.setText('for B')
  expect(useMoly.getState().drafts).toEqual({ A: 'unsent, and more', B: 'for B' })
  const reopened = fakeComposer()
  bindDraft('A', reopened)
  expect(reopened.getState().text).toBe('unsent, and more')
  reopened.setText('')
  expect(useMoly.getState().drafts).toEqual({ B: 'for B' })
})

it('a prompt that fails to send returns to its composer ahead of anything typed since', async () => {
  const sendPrompt = vi.fn(async () => {
    throw new Error(t('errors.taskFolderMissing', { path: '/tmp/task-A' }))
  })
  vi.stubGlobal('window', { moly: { sendPrompt } })
  const composer = fakeComposer()
  bindDraft('A', composer)
  composer.setText('keep this')
  composer.setText('')

  const sending = submitPrompt('A', 'keep this', null)
  composer.setText('and this')
  await expect(sending).rejects.toThrow(t('errors.taskFolderMissing', { path: '/tmp/task-A' }))

  expect(composer.getState().text).toBe('keep this\nand this')
  expect(useMoly.getState().drafts).toEqual({ A: 'keep this\nand this' })
})

const askedRun: PermissionRequest = {
  type: 'permission-request',
  askedAt: '2026-01-01T00:00:00.000Z',
  toolKind: null,
  acpSessionId: 'root',
  sessionId: 'A',
  requestId: 'r',
  title: 'Run',
  options: [
    { optionId: 'allow', name: 'Allow', kind: 'allow_once' },
    { optionId: 'no', name: 'Deny', kind: 'reject_once' }
  ]
}

it('a prompt typed over an open permission denies it with that reason and warns once it is sent', async () => {
  const denyWithReason = vi.fn(async () => ({ warning: 'another-agent-active' as const }))
  vi.stubGlobal('window', { moly: { denyWithReason } })
  const state = defaultState()
  state.sessions.push(
    sessionOf('A', { taskId: 'task' }),
    sessionOf('B', { taskId: 'task', status: 'running' })
  )
  useMoly.setState({ state })

  await submitPrompt('A', 'why', askedRun)

  expect(denyWithReason).toHaveBeenCalledWith('A', 'r', 'why', [])
  expect(useMoly.getState().warned).toEqual(['A'])
  expect(useMoly.getState().drafts).toEqual({})
})

it('a deny reason that could not be steered shows the message and stays out of the draft', async () => {
  vi.stubGlobal('window', {
    moly: { denyWithReason: vi.fn(async () => ({ steerError: 'Could not steer' })) }
  })
  await submitPrompt('A', 'why', askedRun)
  expect(useMoly.getState().actionErrors.A).toBe('Could not steer')
  expect(useMoly.getState().drafts).toEqual({})
})

it('a late session action failure stays attached to its session after switching', async () => {
  const sending = Promise.withResolvers<void>()
  vi.stubGlobal('window', {
    moly: {
      openSession: async () => {},
      getOptions: async () => [],
      getSessionIdentity: async () => null
    }
  })
  select('A')
  run(sending.promise, 'A')
  select('B')
  sending.reject(new Error(t('errors.taskFolderMissing', { path: '/tmp/task-A' })))
  await Promise.resolve()
  expect(useMoly.getState().appError).toBeNull()
  expect(useMoly.getState().actionErrors.A).toBe(
    t('errors.taskFolderMissing', { path: '/tmp/task-A' })
  )
  expect(useMoly.getState().errors.A).toBeUndefined()
})

it('session action errors survive automatic dispatch until a user turn or dismissal', async () => {
  run(Promise.reject(new Error('Action failed')), 'A')
  await Promise.resolve()
  expect(useMoly.getState().actionErrors.A).toBe('Action failed')
  apply({ type: 'session-status', sessionId: 'A', status: 'running' })
  expect(useMoly.getState().actionErrors.A).toBe('Action failed')
  runUserTurn(Promise.resolve(), 'A')
  expect(useMoly.getState().actionErrors.A).toBeUndefined()
  run(Promise.reject(new Error('Another failure')), 'A')
  await Promise.resolve()
  expect(useMoly.getState().actionErrors.A).toBe('Another failure')
  dismissActionError('A')
  expect(useMoly.getState().actionErrors.A).toBeUndefined()
})

it('account health is keyed by account id and the latest sign-in stays until dismissed', () => {
  const checkedAt = '2026-11-08T12:00:00.000Z'
  apply({
    type: 'accounts-health',
    health: [
      { kind: 'claude', id: 'c1', state: 'ok', detail: null, checkedAt },
      { kind: 'github', id: 'g1', state: 'signed-out', detail: 'expired', checkedAt }
    ]
  })
  expect(useMoly.getState().accountHealth['g1']).toMatchObject({ state: 'signed-out' })

  apply({ type: 'login-status', loginId: 'l1', status: 'waiting' })
  expect(useMoly.getState().accountLogin).toMatchObject({ loginId: 'l1', status: 'waiting' })
  apply({ type: 'login-status', loginId: 'l1', status: 'failed', message: 'Already added as octo' })
  expect(useMoly.getState().accountLogin).toMatchObject({
    status: 'failed',
    message: 'Already added as octo'
  })
  dismissAccountLogin()
  expect(useMoly.getState().accountLogin).toBeNull()
})

it('a cancelled sign-in keeps the folder it left behind as detail', () => {
  apply({
    type: 'login-status',
    loginId: 'l1',
    status: 'cancelled',
    message: 'Sign-in cancelled, but its folder could not be removed',
    detail: '/accounts/claude/c1'
  })

  expect(useMoly.getState().accountLogin).toMatchObject({
    status: 'cancelled',
    detail: '/accounts/claude/c1'
  })
})

it('an account sign-in remembers the vendor that started it and shows "starting" over the previous result', () => {
  const start = vi.fn(async () => ({ loginId: 'l2' }))
  vi.stubGlobal('window', { moly: { startAccountLogin: start } })
  apply({ type: 'login-status', loginId: 'l1', status: 'failed', message: 'Already added as octo' })

  startAccountLogin('github', { label: 'x' })

  expect(start).toHaveBeenCalledWith('github', { label: 'x' })
  expect(useMoly.getState().accountLoginKind).toBe('github')
  expect(useMoly.getState().accountLogin).toEqual({ status: 'starting' })
})

it('a rejected sign-in start gives back the login it replaced and reports why', async () => {
  const start = Promise.withResolvers<{ loginId: string }>()
  vi.stubGlobal('window', { moly: { startAccountLogin: () => start.promise } })
  apply({ type: 'login-status', loginId: 'l1', status: 'waiting' })
  useMoly.setState({ accountLoginKind: 'claude' })

  startAccountLogin('github', {})
  start.reject(new Error('Finish the current sign-in first'))
  await start.promise.catch(() => {})

  const store = useMoly.getState()
  expect(store.accountLogin).toMatchObject({ loginId: 'l1', status: 'waiting' })
  expect(store.accountLoginKind).toBe('claude')
  expect(store.appError).toBe('Finish the current sign-in first')
})

it('a rejected sign-in start does not bring back a login that has reported since', async () => {
  const start = Promise.withResolvers<{ loginId: string }>()
  vi.stubGlobal('window', { moly: { startAccountLogin: () => start.promise } })
  apply({ type: 'login-status', loginId: 'l1', status: 'waiting' })

  startAccountLogin('claude', {})
  apply({ type: 'login-status', loginId: 'l1', status: 'cancelled' })
  start.reject(new Error('Finish the current sign-in first'))
  await start.promise.catch(() => {})

  expect(useMoly.getState().accountLogin).toMatchObject({ loginId: 'l1', status: 'cancelled' })
})

it.each([
  [{ status: 'starting' }, true],
  [{ loginId: 'l1', status: 'waiting' }, true],
  [{ loginId: 'l1', status: 'done' }, false],
  [{ loginId: 'l1', status: 'failed', message: 'x' }, false],
  [{ loginId: 'l1', status: 'cancelled' }, false],
  [null, false]
] as const)('Sign in is disabled only while a sign-in starts or waits: %j', (login, busy) => {
  expect(accountLoginBusy(login)).toBe(busy)
})

it('replay replaces the renderer transcript once without incremental items', () => {
  const events: MolyEvent[] = []
  const transcript = new Transcript((event) => {
    const delivered = { ...event, sessionId: 's' }
    events.push(delivered)
    apply(delivered)
  })
  transcript.openTurn(randomUUID(), [{ type: 'text', text: 'hi' }])
  transcript.apply({
    sessionUpdate: 'agent_message_chunk',
    content: { type: 'text', text: 'reply' }
  })
  transcript.closeTurn('end_turn')
  events.length = 0
  transcript.startReplay()
  transcript.apply({ sessionUpdate: 'user_message_chunk', content: { type: 'text', text: 'hi' } })
  transcript.apply({
    sessionUpdate: 'agent_message_chunk',
    content: { type: 'text', text: 'reply' }
  })
  expect(events).toEqual([])
  transcript.endReplay()
  expect(events).toEqual([{ type: 'chat-replace', sessionId: 's', items: transcript.snapshot() }])
  runFrame()
  expect(useMoly.getState().chats.s).toEqual(transcript.snapshot())
  expect(useMoly.getState().chats.s).toHaveLength(3)
})

it('10,000 text chunks send only 10,000 text characters and reduce to the complete message', () => {
  const events: MolyEvent[] = []
  const transcript = new Transcript((event) => {
    const delivered = { ...event, sessionId: 's' }
    events.push(delivered)
    apply(delivered)
  })
  for (let i = 0; i < 10_000; i++)
    transcript.apply({ sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: 'x' } })
  expect(events).toHaveLength(10_000)
  expect(events[0]).toMatchObject({
    type: 'chat',
    item: { content: [{ type: 'text', text: 'x' }] }
  })
  expect(events.slice(1).every((event) => event.type === 'chat-append' && event.text === 'x')).toBe(
    true
  )
  runFrame()
  expect(useMoly.getState().chats.s).toEqual(transcript.snapshot())
})

it('a chunk that leaves the last line as it was keeps the same last lines', () => {
  apply({ type: 'chat', sessionId: 's', item: item('Working') })
  const lines = useMoly.getState().lastLine
  apply({ type: 'chat-append', sessionId: 's', itemId: 'a', text: '\n' })
  runFrame()
  expect(useMoly.getState().lastLine).toBe(lines)
  apply({ type: 'chat-append', sessionId: 's', itemId: 'a', text: 'Done' })
  runFrame()
  expect(useMoly.getState().lastLine).toEqual({ s: 'Done' })
})

it('terminal output deltas reduce to the same bounded output main keeps', () => {
  const events: MolyEvent[] = []
  const transcript = new Transcript((event) => {
    const delivered = { ...event, sessionId: 's' }
    events.push(delivered)
    apply(delivered)
  })
  transcript.apply({ sessionUpdate: 'tool_call', toolCallId: 'cmd', title: 'npm test' })
  const delta = (data: string): void =>
    transcript.apply({
      sessionUpdate: 'tool_call_update',
      toolCallId: 'cmd',
      _meta: { terminal_output_delta: { terminal_id: 'cmd', data } }
    })
  for (let i = 0; i < 10_000; i++) delta('x')
  runFrame()
  expect(useMoly.getState().chats.s).toEqual(transcript.snapshot())
  for (let i = 0; i < TOOL_OUTPUT_LIMIT / 1_000 + 5; i++) delta(`${i}`.padEnd(999, '.') + '\n')
  expect(events.filter((event) => event.type === 'chat')).toHaveLength(1)
  runFrame()
  expect(useMoly.getState().chats.s).toEqual(transcript.snapshot())
})

it('the initial getState reply cannot overwrite a newer state event', async () => {
  const initial = Promise.withResolvers<ReturnType<typeof defaultState>>()
  let receive: (event: MolyEvent) => void = () => {}
  vi.stubGlobal('document', { documentElement: { dataset: {} } })
  vi.stubGlobal('window', {
    moly: {
      onEvent: (handler: typeof receive) => {
        receive = handler
      },
      getTheme: async () => 'dark',
      getLimits: async () => [],
      getPendingAttention: async () => ({
        requests: [],
        errors: {},
        steering: {},
        runningPolicies: {},
        switchOffers: {},
        spaceSwitchOffers: {},
        quickReplies: {}
      }),
      getCliCheck: async () => null,
      getCliUpdates: async () => ({
        updates: defaultState().cliUpdates,
        running: [],
        updating: []
      }),
      getPreviews: async () => [],
      getTestProgress: async () => NO_TEST_PROGRESS,
      getState: () => initial.promise
    }
  })
  connectStore()
  const newer = defaultState()
  newer.settings.sidebarCollapsed = true
  receive({ type: 'state', state: newer })
  initial.resolve(defaultState())
  await initial.promise
  expect(useMoly.getState().state).toEqual(newer)
})

it('a late session snapshot restores permissions without reviving resolved requests or errors', async () => {
  const state = defaultState()
  state.sessions.push(sessionOf('s'), sessionOf('other'))
  const snapshot = Promise.withResolvers<PendingAttention>()
  let receive: (event: MolyEvent) => void = () => {}
  vi.stubGlobal('document', { documentElement: { dataset: {} } })
  vi.stubGlobal('window', {
    moly: {
      onEvent: (handler: typeof receive) => {
        receive = handler
      },
      getTheme: async () => 'dark',
      getPreviews: async () => [],
      getTestProgress: async () => NO_TEST_PROGRESS,
      getState: async () => state,
      getCliCheck: async () => null,
      getCliUpdates: async () => ({
        updates: defaultState().cliUpdates,
        running: [],
        updating: []
      }),
      getLimits: async () => [],
      getPendingAttention: () => snapshot.promise
    }
  })
  const restored = connectStore()
  const request: PermissionRequest = {
    type: 'permission-request',
    askedAt: '2026-01-01T00:00:00.000Z',
    toolKind: null,
    acpSessionId: 'root',
    sessionId: 's',
    requestId: 'r',
    title: 'Run',
    options: []
  }
  receive(request)
  receive({ type: 'permission-resolved', requestId: 'r', sessionId: 's' })
  receive({ type: 'session-status', sessionId: 's', status: 'running' })
  snapshot.resolve({
    requests: [request, { ...request, requestId: 'still-open' }],
    errors: { s: 'old error', other: 'kept error' },
    steering: {},
    runningPolicies: { other: 'accept-edits' },
    switchOffers: {},
    spaceSwitchOffers: {},
    quickReplies: {}
  })
  await restored
  expect(useMoly.getState().requests).toEqual([{ ...request, requestId: 'still-open' }])
  expect(useMoly.getState().errors).toEqual({ other: 'kept error' })
  expect(useMoly.getState().runningPolicies).toEqual({ other: 'accept-edits' })
})

it('a late openSession reply cannot overwrite a newer chat event', async () => {
  apply({ type: 'chat', sessionId: 's', item: item('partial') })
  const reply = Promise.withResolvers<void>()
  vi.stubGlobal('window', {
    moly: { openSession: () => reply.promise, getOptions: async () => [] }
  })
  select('s')
  apply({ type: 'chat', sessionId: 's', item: item('complete reply') })
  reply.resolve()
  await reply.promise
  expect(useMoly.getState().chats.s).toEqual([item('complete reply')])
})

it('a failed CLI version read stays beside the self-check notice after another selection', async () => {
  const read = Promise.withResolvers<CliCheck>()
  vi.stubGlobal('document', { documentElement: { dataset: {} } })
  vi.stubGlobal('window', {
    moly: {
      onEvent: () => {},
      getTheme: async () => 'dark',
      getPreviews: async () => [],
      getTestProgress: async () => NO_TEST_PROGRESS,
      getState: async () => defaultState(),
      getLimits: async () => [],
      getPendingAttention: async () => ({
        requests: [],
        errors: {},
        steering: {},
        runningPolicies: {},
        switchOffers: {},
        spaceSwitchOffers: {},
        quickReplies: {}
      }),
      getCliCheck: () => read.promise,
      getCliUpdates: async () => ({
        updates: defaultState().cliUpdates,
        running: [],
        updating: []
      }),
      rememberSelection: async () => {},
      openSession: async () => {},
      getOptions: async () => []
    }
  })
  connectStore()
  read.reject(
    new Error("Error invoking remote method 'moly:getCliCheck': Error: claude --version failed")
  )
  await read.promise.catch(() => {})

  expect(useMoly.getState().cliCheckError).toBe('claude --version failed')
  expect(useMoly.getState().appError).toBeNull()
  select('s')
  expect(useMoly.getState().cliCheckError).toBe('claude --version failed')
})

it('project picking adds directly in one space and asks for a space when there are several', async () => {
  const state = defaultState()
  const project = registerProject(state, '/repo', state.spaces[0].id)
  const addProject = vi.fn(async () => project)
  const pickRepo = vi.fn(async () => ({ repoPath: '/repo', isRepository: true }))
  vi.stubGlobal('window', {
    moly: { pickRepo, addProject, rememberSelection: vi.fn().mockResolvedValue(state) }
  })
  useMoly.setState({ state })
  await pickProject()
  expect(addProject).toHaveBeenCalledWith({ repoPath: '/repo', spaceId: state.spaces[0].id })
  expect(useMoly.getState().newProject).toBeNull()
  expect(useMoly.getState().selectedSpaceId).toBe(project.spaceId)
  expect(useMoly.getState().revealProjectId).toBe(project.id)
  expect(useMoly.getState().emptySpaceId).toBe(project.spaceId)
  state.spaces.push({ ...structuredClone(state.spaces[0]), id: 'pet', name: 'Pet' })
  useMoly.setState({ state, selectedSpaceId: 'pet' })
  await pickProject()
  expect(addProject).toHaveBeenCalledTimes(1)
  expect(useMoly.getState().newProject).toEqual({ repoPath: '/repo', isRepository: true })
  expect(useMoly.getState().selectedSpaceId).toBe('pet')
})

it('a delayed options snapshot cannot restore choices cleared by an exit event', async () => {
  const { loadOptions } = await import('../../src/renderer/src/store')
  const reply = Promise.withResolvers<Awaited<ReturnType<Window['moly']['getOptions']>>>()
  vi.stubGlobal('window', { moly: { getOptions: () => reply.promise } })
  loadOptions('A')
  apply({ type: 'session-options', sessionId: 'A', options: [] })
  reply.resolve([{ id: 'fast', name: 'Fast', type: 'boolean', currentValue: true }])
  await reply.promise
  expect(useMoly.getState().options.A).toEqual([])
})

it('submits an existing source through adoption and selects its session', async () => {
  const session = sessionOf('adopted')
  const adoptTask = vi.fn().mockResolvedValue({ session })
  const createTask = vi.fn()
  vi.stubGlobal('window', { moly: { adoptTask, createTask } })
  const source = { kind: 'branch' as const, branch: 'outside' }
  await submitNewTask({ projectId: 'p', title: 'Outside', agent: 'claude', source })
  expect(adoptTask).toHaveBeenCalledWith({
    projectId: 'p',
    title: 'Outside',
    agent: 'claude',
    source
  })
  expect(createTask).not.toHaveBeenCalled()
  expect(useMoly.getState().selectedSessionId).toBe(session.id)
})

it('returns to the board when the selected adopted task is forgotten', () => {
  const state = defaultState()
  const session = sessionOf('forgotten')
  state.sessions.push(session)
  useMoly.setState({ state, selectedSessionId: session.id })
  apply({
    type: 'state',
    state: { ...state, sessions: [], tasks: [] }
  })
  expect(useMoly.getState().selectedSessionId).toBeNull()
})

it('forgetting a task prunes every session cache and dangling session focus', () => {
  const state = defaultState()
  state.sessions.push(sessionOf('kept', { status: 'running' }))
  const identity = {
    ai: { vendor: 'claude' as const, accountId: null, label: 'Default', email: null },
    acpSessionId: null,
    stale: false
  }
  const caches = {
    chats: { kept: [item('keep')], gone: [item('discard')] },
    background: { kept: [], gone: [] },
    drafts: { kept: 'keep', gone: 'discard' },
    imageDrafts: {
      kept: [{ id: 'k', name: 'image', image: null }],
      gone: [{ id: 'g', name: 'image', image: null }]
    },
    identities: { kept: identity, gone: identity },
    options: { kept: [], gone: [] },
    errors: { kept: 'keep', gone: 'discard' },
    actionErrors: { kept: 'keep', gone: 'discard' },
    steering: { kept: true, gone: true },
    lastLine: { kept: 'keep', gone: 'discard' }
  }
  useMoly.setState({
    ...caches,
    selectedSessionId: 'gone',
    composerFocusFor: 'gone',
    sessionBeforeSettings: 'gone',
    requests: [
      {
        type: 'permission-request',
        askedAt: '2026-01-01T00:00:00.000Z',
        toolKind: null,
        sessionId: 'gone',
        acpSessionId: 'a',
        requestId: 'r',
        title: 'Run',
        options: []
      }
    ]
  })
  apply({ type: 'state', state })
  const store = useMoly.getState()
  for (const key of Object.keys(caches) as (keyof typeof caches)[]) {
    expect(Object.keys(store[key]), key).toEqual(['kept'])
    expect(store[key].kept, key).toBe(caches[key].kept)
  }
  expect(store).toMatchObject({
    selectedSessionId: null,
    composerFocusFor: null,
    sessionBeforeSettings: null,
    requests: []
  })
})

it('forgetting a task prunes every task cache and ignores its late frontend events', () => {
  const state = defaultState()
  state.tasks.push(taskOf('kept'))
  state.sessions.push(sessionOf('kept', { taskId: 'kept' }))
  const preview = (sessionId: string): PreviewState => ({
    device: null,
    deviceClamped: false,
    sessionId,
    url: null,
    partition: 'preview',
    open: true,
    title: '',
    loading: false,
    error: null,
    driven: false,
    placement: 'panel'
  })
  const scheme = (sessionId: string): SchemeState => ({
    sessionId,
    scheme: 'dark',
    rules: 0,
    crossOrigin: 0,
    notice: null
  })
  const pins = (sessionId: string): PinsState => ({
    sessionId,
    open: true,
    picker: null,
    frozen: null,
    pins: [],
    activePinId: null,
    notice: null
  })
  const consoleWindow = (sessionId: string): ConsoleWindow => ({
    sessionId,
    operation: { kind: 'edit', editId: 'edit' },
    errors: []
  })
  const caches = {
    previews: { kept: preview('kept'), gone: preview('gone') },
    schemes: { kept: scheme('kept'), gone: scheme('gone') },
    frontendPins: { kept: pins('kept'), gone: pins('gone') },
    frontendEdits: { kept: null, gone: null },
    frontendConsole: { kept: consoleWindow('kept'), gone: consoleWindow('gone') },
    pinDrafts: { kept: {}, gone: {} }
  }
  useMoly.setState(caches)
  apply({ type: 'state', state })
  const expectOnlyKept = (): void => {
    const store = useMoly.getState()
    for (const key of Object.keys(caches) as (keyof typeof caches)[]) {
      expect(Object.keys(store[key]), key).toEqual(['kept'])
      expect(store[key].kept, key).toBe(caches[key].kept)
    }
  }
  expectOnlyKept()
  apply({ type: 'preview', preview: preview('gone') })
  apply({ type: 'preview-scheme', scheme: scheme('gone') })
  apply({ type: 'frontend-pins', pins: pins('gone') })
  apply({ type: 'frontend-edit', sessionId: 'gone', edit: null })
  apply({ type: 'frontend-console', window: consoleWindow('gone') })
  expectOnlyKept()
})

it('retries a failed first state load without reconnecting subscriptions', async () => {
  const loaded = defaultState()
  const getState = vi
    .fn()
    .mockRejectedValueOnce(new Error('State could not be read'))
    .mockResolvedValueOnce(loaded)
  const onEvent = vi.fn()
  vi.stubGlobal('document', { documentElement: { dataset: {} } })
  vi.stubGlobal('window', {
    moly: {
      getPreviews: async () => [],
      getTestProgress: async () => NO_TEST_PROGRESS,
      getState,
      onEvent,
      getLimits: async () => [],
      getPendingAttention: async () => ({
        requests: [],
        errors: {},
        steering: {},
        runningPolicies: {},
        switchOffers: {},
        spaceSwitchOffers: {},
        quickReplies: {}
      }),
      getTheme: async () => 'dark',
      getCliCheck: async () => null,
      getCliUpdates: async () => ({ updates: defaultState().cliUpdates, running: [], updating: [] })
    }
  })
  connectStore()
  await Promise.resolve()
  expect(useMoly.getState().appError).toBe('State could not be read')
  expect(useMoly.getState().state).toBeNull()
  await loadState()
  expect(getState).toHaveBeenCalledTimes(2)
  expect(onEvent).toHaveBeenCalledTimes(1)
  expect(useMoly.getState().state).toBe(loaded)
  expect(useMoly.getState().appError).toBeNull()
})

it('batches ordered text and tool deltas into one update per animation frame', () => {
  apply({ type: 'chat', sessionId: 's', item: item('Start') })
  apply({ type: 'chat', sessionId: 'other', item: item('Other') })
  const tool: ChatItem = {
    kind: 'tool',
    id: 'tool',
    turnId: 'turn',
    title: 'Run',
    toolName: null,
    status: 'in_progress',
    content: [],
    startedAt: '2026-01-01T00:00:00Z'
  }
  apply({ type: 'chat', sessionId: 's', item: tool })
  const changed = vi.fn()
  const stop = useMoly.subscribe(changed)
  apply({ type: 'chat-append', sessionId: 's', itemId: 'a', text: ' one' })
  apply({ type: 'chat-append', sessionId: 'other', itemId: 'a', text: ' two' })
  apply({ type: 'chat-append', sessionId: 's', itemId: 'a', text: '\nDone\n  ' })
  apply({ type: 'chat-tool-output', sessionId: 's', itemId: 'tool', text: 'first' })
  apply({ type: 'chat-tool-output', sessionId: 's', itemId: 'tool', text: ' second' })
  expect(changed).not.toHaveBeenCalled()
  runFrame()
  expect(changed).toHaveBeenCalledTimes(1)
  expect(useMoly.getState().chats.s).toEqual([
    item('Start one\nDone\n  '),
    { ...tool, output: 'first second' }
  ])
  expect(useMoly.getState().chats.other).toEqual([item('Other two')])
  expect(useMoly.getState().lastLine.s).toBe('Done')
  stop()
})

it.each(['chat', 'chat-replace', 'turn-end', 'session-status'] as const)(
  'flushes queued deltas before %s',
  (boundary) => {
    apply({ type: 'chat', sessionId: 's', item: item('Start') })
    apply({ type: 'chat-append', sessionId: 's', itemId: 'a', text: ' done' })
    const snapshots: ChatItem[][] = []
    const stop = useMoly.subscribe((store) => snapshots.push(store.chats.s))
    if (boundary === 'chat') apply({ type: 'chat', sessionId: 's', item: item('Replacement') })
    if (boundary === 'chat-replace')
      apply({ type: 'chat-replace', sessionId: 's', items: [item('Snapshot')] })
    if (boundary === 'turn-end')
      apply({
        type: 'chat',
        sessionId: 's',
        item: { kind: 'turn-end', id: 'end', turnId: 'turn', stopReason: 'end_turn' }
      })
    if (boundary === 'session-status')
      apply({ type: 'session-status', sessionId: 's', status: 'idle' })
    expect(snapshots[0]).toEqual([item('Start done')])
    const after = useMoly.getState().chats.s
    runFrame()
    expect(useMoly.getState().chats.s).toBe(after)
    stop()
  }
)

it('forgetting a streaming session cancels its queued data', () => {
  apply({ type: 'chat', sessionId: 's', item: item('Start') })
  apply({ type: 'chat-append', sessionId: 's', itemId: 'a', text: ' done' })
  apply({ type: 'state', state: defaultState() })
  runFrame()
  expect(useMoly.getState().chats).toEqual({})
  expect(useMoly.getState().lastLine).toEqual({})
})

it('updates previews from the changed tail without reading earlier text blocks', () => {
  const earlier = vi.fn(() => 'Long completed history\n')
  const content = [
    {
      type: 'text' as const,
      get text() {
        return earlier()
      }
    },
    { type: 'text' as const, text: 'Tail ' }
  ]
  apply({ type: 'chat', sessionId: 's', item: { kind: 'agent', id: 'a', turnId: 'turn', content } })
  earlier.mockClear()
  apply({ type: 'chat-append', sessionId: 's', itemId: 'a', text: 'continues\n\n' })
  runFrame()
  expect(useMoly.getState().lastLine.s).toBe('Tail continues')
  expect(earlier).not.toHaveBeenCalled()
})

it('late session reads and action failures cannot restore a forgotten session', async () => {
  const state = defaultState()
  state.sessions.push(sessionOf('gone'))
  apply({ type: 'state', state })
  const options = Promise.withResolvers<Awaited<ReturnType<Window['moly']['getOptions']>>>()
  const identity =
    Promise.withResolvers<Awaited<ReturnType<Window['moly']['getSessionIdentity']>>>()
  const action = Promise.withResolvers<void>()
  vi.stubGlobal('window', {
    moly: {
      openSession: async () => {},
      rememberSelection: async () => state,
      getOptions: () => options.promise,
      getSessionIdentity: () => identity.promise
    }
  })
  select('gone')
  run(action.promise, 'gone')
  await Promise.resolve()
  apply({ type: 'state', state: { ...state, sessions: [] } })
  options.resolve([])
  identity.resolve({
    ai: { vendor: 'claude', accountId: null, label: 'Default', email: null },
    acpSessionId: null,
    stale: false
  })
  action.reject(new Error('Stopped'))
  await Promise.allSettled([options.promise, identity.promise, action.promise])
  const { options: cachedOptions, identities, actionErrors } = useMoly.getState()
  expect({ cachedOptions, identities, actionErrors }).toEqual({
    cachedOptions: {},
    identities: {},
    actionErrors: {}
  })
})

it('late attention snapshots cannot restore a forgotten session', async () => {
  const attention = Promise.withResolvers<PendingAttention>()
  vi.stubGlobal('document', { documentElement: { dataset: {} } })
  vi.stubGlobal('window', {
    moly: {
      getPreviews: async () => [],
      getTestProgress: async () => NO_TEST_PROGRESS,
      getState: async () => defaultState(),
      onEvent: () => () => {},
      getLimits: async () => [],
      getPendingAttention: () => attention.promise,
      getTheme: async () => 'dark',
      getCliCheck: async () => null,
      getCliUpdates: async () => ({ updates: defaultState().cliUpdates, running: [], updating: [] })
    }
  })
  connectStore()
  await Promise.resolve()
  attention.resolve({
    requests: [
      {
        type: 'permission-request',
        askedAt: '2026-01-01T00:00:00.000Z',
        toolKind: null,
        sessionId: 'gone',
        acpSessionId: 'a',
        requestId: 'r',
        title: 'Run',
        options: []
      }
    ],
    errors: { gone: 'Stopped' },
    steering: { gone: true },
    runningPolicies: { gone: 'ask' },
    switchOffers: {},
    spaceSwitchOffers: {},
    quickReplies: {}
  })
  await attention.promise
  const { requests, errors, steering, runningPolicies } = useMoly.getState()
  expect({ requests, errors, steering, runningPolicies }).toEqual({
    requests: [],
    errors: {},
    steering: {},
    runningPolicies: {}
  })
})

it('ignores session events delivered after authoritative removal', () => {
  apply({ type: 'state', state: defaultState() })
  apply({ type: 'chat', sessionId: 'gone', item: item('Late') })
  apply({ type: 'session-status', sessionId: 'gone', status: 'error', error: 'Stopped' })
  apply({ type: 'background', sessionId: 'gone', items: [] })
  expect(useMoly.getState().chats).toEqual({})
  expect(useMoly.getState().errors).toEqual({})
  expect(useMoly.getState().background).toEqual({})
})

it('a failed pending prompt cannot restore a forgotten draft', async () => {
  const state = defaultState()
  state.sessions.push(sessionOf('gone'))
  apply({ type: 'state', state })
  const reply = Promise.withResolvers<{ warning: undefined }>()
  vi.stubGlobal('window', { moly: { sendPrompt: () => reply.promise } })
  const sending = submitPrompt('gone', 'Unsent', null)
  apply({ type: 'state', state: { ...state, sessions: [] } })
  reply.reject(new Error('Task removed'))
  await expect(sending).rejects.toThrow('Task removed')
  expect(useMoly.getState().drafts).toEqual({})
})

it('applies each queued tool chunk with the cut main makes', () => {
  const base = 'a'.repeat(TOOL_OUTPUT_LIMIT - 50) + '\n'
  const tool: ChatItem = {
    kind: 'tool',
    id: 'tool',
    turnId: 'turn',
    title: 'Run',
    toolName: null,
    status: 'in_progress',
    content: [],
    output: base,
    startedAt: '2026-01-01T00:00:00Z'
  }
  apply({ type: 'chat', sessionId: 's', item: tool })
  const first = 'z'.repeat(100)
  const second = '\n' + 'w'.repeat(TOOL_OUTPUT_LIMIT - outputTail(base + first).length - 1)
  apply({ type: 'chat-tool-output', sessionId: 's', itemId: 'tool', text: first })
  apply({ type: 'chat-tool-output', sessionId: 's', itemId: 'tool', text: second })
  runFrame()
  expect(useMoly.getState().chats.s).toEqual([
    { ...tool, output: outputTail(outputTail(base + first) + second) }
  ])
  const result = useMoly.getState().chats.s[0]
  expect(result.kind === 'tool' ? result.output : undefined).toContain('z'.repeat(100))
})

it('flushes queued output by size when no animation frame runs', () => {
  const tool: ChatItem = {
    kind: 'tool',
    id: 'tool',
    turnId: 'turn',
    title: 'Run',
    toolName: null,
    status: 'in_progress',
    content: [],
    startedAt: '2026-01-01T00:00:00Z'
  }
  apply({ type: 'chat', sessionId: 's', item: tool })
  const chunks = Array.from({ length: 65 }, () => 'x'.repeat(999) + '\n')
  for (const text of chunks) {
    apply({ type: 'chat-tool-output', sessionId: 's', itemId: 'tool', text })
  }
  expect(useMoly.getState().chats.s).toEqual([
    { ...tool, output: chunks.reduce((output, chunk) => outputTail(output + chunk), '') }
  ])
})

it('follows a newly superseded session once, while allowing read-only history selection later', () => {
  const state = defaultState()
  state.sessions = [sessionOf('old')]
  useMoly.setState({ state, selectedSessionId: 'old' })
  const next = structuredClone(state)
  next.sessions[0].supersededBy = 'new'
  next.sessions.push(sessionOf('new'))
  apply({ type: 'state', state: next })
  expect(useMoly.getState().selectedSessionId).toBe('new')
  useMoly.setState({ selectedSessionId: 'old' })
  apply({ type: 'state', state: next })
  expect(useMoly.getState().selectedSessionId).toBe('old')
})

it('asks before creating a repository even with only one space', async () => {
  const state = defaultState()
  const picked = { repoPath: '/plain', isRepository: false }
  const addProject = vi.fn()
  vi.stubGlobal('window', { moly: { pickRepo: async () => picked, addProject } })
  useMoly.setState({ state, newProject: null })
  await pickProject()
  expect(addProject).not.toHaveBeenCalled()
  expect(useMoly.getState().newProject).toEqual(picked)
})

it('does not let an initial usage fetch replace newer limit events', async () => {
  const initial = Promise.withResolvers<import('../../src/shared/types').LimitSnapshot[]>()
  let receive: (event: MolyEvent) => void = () => {}
  vi.stubGlobal('document', { documentElement: { dataset: {} } })
  vi.stubGlobal('window', {
    moly: {
      onEvent: (handler: typeof receive) => {
        receive = handler
      },
      getTheme: async () => 'dark',
      getCliCheck: async () => null,
      getCliUpdates: async () => ({
        updates: defaultState().cliUpdates,
        running: [],
        updating: []
      }),
      getPreviews: async () => [],
      getTestProgress: async () => NO_TEST_PROGRESS,
      getState: async () => defaultState(),
      getPendingAttention: async () => ({
        requests: [],
        errors: {},
        steering: {},
        runningPolicies: {},
        switchOffers: {},
        spaceSwitchOffers: {},
        quickReplies: {}
      }),
      getLimits: () => initial.promise
    }
  })
  connectStore()
  const snapshots: import('../../src/shared/types').LimitSnapshot[] = [
    {
      accountId: 'a',
      fiveHour: { usedPct: 100, resetsAt: null },
      weekly: null,
      source: 'live-event',
      stale: false,
      fetchedAt: '2026-11-08T12:00:00Z'
    }
  ]
  receive({ type: 'limits', snapshots })
  initial.resolve([])
  await initial.promise
  expect(useMoly.getState().limits).toEqual(snapshots)
})

const png: PromptImage = { mimeType: 'image/png', data: 'AAAA' }
const imageFile = new File(['image'], 'image.png')
const START = { start: 0, end: 0 }
const flushImages = (): Promise<void> => new Promise((resolve) => setImmediate(resolve))

it('a chip shows at once and Send waits for it; drafts stay with their session', async () => {
  const conversion = Promise.withResolvers<PromptImage>()
  vi.mocked(readPromptImage).mockReturnValueOnce(conversion.promise)
  const sendPrompt = vi.fn(async () => ({}))
  vi.stubGlobal('window', { moly: { sendPrompt } })
  attachImages('A', [imageFile], START)
  expect(useMoly.getState().imageDrafts.A[0].image).toBeNull()
  expect(useMoly.getState().drafts.A).toBe('[Image #1] ')
  useMoly.setState({ drafts: {} })
  await expect(submitPrompt('A', '[Image #1] look', null)).rejects.toThrow(t('images.converting'))
  expect(useMoly.getState().drafts.A).toBe('[Image #1] look')
  expect(sendPrompt).not.toHaveBeenCalled()
  useMoly.setState({ selectedSessionId: 'B' })
  conversion.resolve(png)
  await flushImages()
  expect(useMoly.getState().imageDrafts.B).toBeUndefined()
  await submitPrompt('A', '[Image #1] look', null)
  expect(sendPrompt).toHaveBeenCalledWith('A', '[Image #1] look', [png])
  expect(useMoly.getState().imageDrafts.A ?? []).toEqual([])
})

const asking = {
  id: 'q',
  kind: 'generated' as const,
  loading: false as const,
  question: 'Proceed?',
  replies: [{ text: 'Yes', recommended: false }]
}

it('a prompt that fails validation keeps the generated question and its fold state', async () => {
  const sendPrompt = vi.fn(async () => ({}))
  const dismissQuickReplies = vi.fn(async () => {})
  vi.stubGlobal('window', { moly: { sendPrompt, dismissQuickReplies } })
  apply({ type: 'quick-replies', sessionId: 'A', value: asking })
  useMoly.setState({
    quickRepliesCollapsed: { A: false },
    imageDrafts: { A: [{ id: 'image', name: 'converting.png', image: null }] }
  })
  await expect(submitPrompt('A', 'My answer', null)).rejects.toThrow(t('images.converting'))
  expect(sendPrompt).not.toHaveBeenCalled()
  expect(dismissQuickReplies).not.toHaveBeenCalled()
  expect(useMoly.getState().quickReplies.A).toEqual(asking)
  expect(useMoly.getState().quickRepliesCollapsed.A).toBe(false)
})

it('an accepted prompt dismisses the generated question', async () => {
  const dismissQuickReplies = vi.fn(async () => {})
  vi.stubGlobal('window', { moly: { sendPrompt: vi.fn(async () => ({})), dismissQuickReplies } })
  apply({ type: 'quick-replies', sessionId: 'A', value: asking })
  await submitPrompt('A', 'My answer', null)
  expect(useMoly.getState().quickReplies.A).toBeUndefined()
  expect(dismissQuickReplies).toHaveBeenCalledWith('A', 'q')
})

it('a rejected quick reply keeps the native question and its fold state', async () => {
  const sendQuickReply = vi.fn(async () => {
    throw new Error('Agent process exited (code 3)')
  })
  vi.stubGlobal('window', { moly: { sendQuickReply } })
  const native = {
    ...asking,
    kind: 'native' as const,
    multiple: false,
    secret: false
  }
  apply({ type: 'quick-replies', sessionId: 'A', value: native })
  useMoly.setState({ quickRepliesCollapsed: { A: false } })
  await expect(submitQuickReply('A', 'q', [0])).rejects.toThrow('Agent process exited')
  expect(useMoly.getState().quickReplies.A).toEqual(native)
  expect(useMoly.getState().quickRepliesCollapsed.A).toBe(false)
  expect(useMoly.getState().drafts.A).toBe('Yes')
})

it('at most two conversions run at once', async () => {
  const conversions = Array.from({ length: 5 }, () => Promise.withResolvers<PromptImage>())
  vi.mocked(readPromptImage).mockReset()
  for (const conversion of conversions)
    vi.mocked(readPromptImage).mockReturnValueOnce(conversion.promise)
  attachImages('A', Array(5).fill(imageFile), START)
  expect(readPromptImage).toHaveBeenCalledTimes(2)
  for (let i = 0; i < 5; i++) {
    conversions[i].resolve(png)
    await flushImages()
    expect(readPromptImage).toHaveBeenCalledTimes(Math.min(i + 3, 5))
  }
})

it('the 21st image is refused at intake with a message; the first 20 stay', async () => {
  vi.mocked(readPromptImage).mockResolvedValue(png)
  attachImages('A', Array(21).fill(imageFile), START)
  expect(useMoly.getState().imageDrafts.A).toHaveLength(20)
  expect(useMoly.getState().actionErrors.A).toBe(t('images.tooMany'))
  await flushImages()
})

it('an image that takes the total past 20 MiB is refused', async () => {
  vi.mocked(readPromptImage).mockResolvedValue({ ...png, data: 'A'.repeat(5242880) })
  attachImages('A', Array(6).fill(imageFile), START)
  await flushImages()
  expect(useMoly.getState().imageDrafts.A).toHaveLength(5)
  expect(useMoly.getState().actionErrors.A).toBe(t('images.messageTooLarge'))
})

it('a failed conversion removes its chip and says why', async () => {
  vi.mocked(readPromptImage).mockRejectedValueOnce(new Error(t('images.unreadable')))
  attachImages('A', [imageFile], START)
  await flushImages()
  expect(useMoly.getState().imageDrafts.A ?? []).toEqual([])
  expect(useMoly.getState().actionErrors.A).toBe(t('images.unreadable'))
})

it('removing a converting chip drops its result', async () => {
  const conversion = Promise.withResolvers<PromptImage>()
  vi.mocked(readPromptImage).mockReturnValueOnce(conversion.promise)
  attachImages('A', [imageFile], START)
  removeDraftImage('A', useMoly.getState().imageDrafts.A[0].id)
  conversion.resolve(png)
  await flushImages()
  expect(useMoly.getState().imageDrafts.A ?? []).toEqual([])
})

async function attachReady(count: number, selection = START): Promise<void> {
  vi.mocked(readPromptImage).mockResolvedValue(png)
  attachImages('A', Array(count).fill(imageFile), selection)
  await flushImages()
}

it('an attached image gets its chip at the cursor and numbers follow attachment order', async () => {
  useMoly.setState({ drafts: { A: 'see this and that' } })
  await attachReady(1, { start: 8, end: 8 })
  expect(useMoly.getState().drafts.A).toBe('see this [Image #1] and that')
  await attachReady(1, { start: 0, end: 0 })
  expect(useMoly.getState().drafts.A).toBe('[Image #2] see this [Image #1] and that')
  expect(useMoly.getState().imageDrafts.A).toHaveLength(2)
})

it('removing an image removes its chip and renumbers the rest', async () => {
  await attachReady(3)
  useMoly.setState({ drafts: { A: 'a [Image #1] b [Image #2] c [Image #3]' } })
  removeDraftImage('A', useMoly.getState().imageDrafts.A[1].id)
  expect(useMoly.getState().drafts.A).toBe('a [Image #1] b  c [Image #2]')
  expect(useMoly.getState().imageDrafts.A).toHaveLength(2)
})

it('deleting a chip from the text removes its image', async () => {
  await attachReady(2)
  editDraft('A', 'only [Image #2]')
  expect(useMoly.getState().drafts.A).toBe('only [Image #1]')
  expect(useMoly.getState().drafts.A).toBe('only [Image #1]')
  expect(useMoly.getState().imageDrafts.A).toHaveLength(1)
})

it('typed text prunes images only once the draft holds it', async () => {
  await attachReady(1)
  expect(pruneDraft('A', '')).toBe('')
  expect(useMoly.getState().imageDrafts.A).toHaveLength(1)
  useMoly.setState({ drafts: { A: 'plain' } })
  expect(pruneDraft('A', 'plain')).toBe('plain')
  expect(useMoly.getState().imageDrafts.A ?? []).toEqual([])
})

it('a chip cut and pasted elsewhere brings its image along', async () => {
  await attachReady(2)
  useMoly.setState({ drafts: { A: '[Image #1] x [Image #2]' } })
  holdChips('A', '[Image #2]')
  editDraft('A', '[Image #1] x ')
  expect(useMoly.getState().imageDrafts.A).toHaveLength(1)
  expect(pasteHeldChips('A', '[Image #2]', { start: 0, end: 0 })).toBe(10)
  expect(useMoly.getState().drafts.A).toBe('[Image #2][Image #1] x ')
  expect(useMoly.getState().imageDrafts.A).toHaveLength(2)
  expect(pasteHeldChips('A', 'other text', START)).toBeNull()
})

it('pasted hidden characters are cleaned into the draft and noted until it is emptied', () => {
  useMoly.setState({ drafts: { A: 'xy' } })
  expect(pasteDraftText('A', 'clean', { start: 1, end: 1 })).toBeNull()
  expect(pasteDraftText('A', 'a\u200Bb\u202Ec\u{E0041}', { start: 1, end: 1 })).toBe(4)
  expect(pasteDraftText('A', '\u200B!', { start: 5, end: 5 })).toBe(6)
  expect(useMoly.getState().drafts.A).toBe('xabcy!')
  expect(useMoly.getState().hiddenRemovals).toEqual({
    A: { count: 4, kinds: ['tag', 'direction', 'zero-width'] }
  })
  editDraft('A', '')
  expect(useMoly.getState().hiddenRemovals).toEqual({})
})

it('each session keeps its own draft text and chips across a switch', async () => {
  await attachReady(1)
  useMoly.setState({ selectedSessionId: 'B' })
  expect(useMoly.getState().drafts.B).toBeUndefined()
  useMoly.setState({ selectedSessionId: 'A' })
  expect(useMoly.getState().drafts.A).toBe('[Image #1] ')
  expect(useMoly.getState().imageDrafts.A).toHaveLength(1)
})

it('a failed send puts its images back ahead of images attached since, even past the limit', async () => {
  vi.mocked(readPromptImage).mockResolvedValue(png)
  attachImages('A', Array(20).fill(imageFile), START)
  await flushImages()
  const original = useMoly.getState().imageDrafts.A
  const reply = Promise.withResolvers<{ warning?: 'other-agent-running' }>()
  const sendPrompt = vi.fn(() => reply.promise)
  vi.stubGlobal('window', { moly: { sendPrompt } })
  const chips = useMoly.getState().drafts.A
  useMoly.setState({ drafts: {} })
  const sending = submitPrompt('A', chips, null)
  attachImages('A', [imageFile], START)
  await flushImages()
  reply.reject(new Error('Failed'))
  await expect(sending).rejects.toThrow(t('images.tooMany'))
  expect(useMoly.getState().imageDrafts.A.slice(0, 20)).toEqual(original)
  expect(useMoly.getState().imageDrafts.A).toHaveLength(21)
  expect(useMoly.getState().drafts.A).toBe(`${chips}\n[Image #21] `)
  await expect(submitPrompt('A', '', null)).rejects.toThrow(t('images.tooMany'))
  expect(sendPrompt).toHaveBeenCalledTimes(1)
})

it('a forgotten session cannot regain images from a conversion or a failed send', async () => {
  const state = defaultState()
  state.sessions.push(sessionOf('gone'))
  apply({ type: 'state', state })
  vi.mocked(readPromptImage).mockResolvedValue(png)
  attachImages('gone', [imageFile], START)
  await flushImages()
  const reply = Promise.withResolvers<object>()
  vi.stubGlobal('window', { moly: { sendPrompt: () => reply.promise } })
  const sending = submitPrompt('gone', '', null)
  const conversion = Promise.withResolvers<PromptImage>()
  vi.mocked(readPromptImage).mockReturnValueOnce(conversion.promise)
  attachImages('gone', [imageFile], START)
  apply({ type: 'state', state: { ...state, sessions: [] } })
  conversion.resolve(png)
  await flushImages()
  reply.reject(new Error('Removed'))
  await expect(sending).rejects.toThrow('Removed')
  expect(useMoly.getState().imageDrafts).toEqual({})
  expect(useMoly.getState().actionErrors).toEqual({})
})

it('restores a failed image-only send and keeps new text untouched', async () => {
  vi.mocked(readPromptImage).mockResolvedValue(png)
  attachImages('A', [imageFile], START)
  await flushImages()
  const reply = Promise.withResolvers<object>()
  vi.stubGlobal('window', { moly: { sendPrompt: () => reply.promise } })
  const sending = submitPrompt('A', '[Image #1] ', null)
  useMoly.setState({ drafts: { A: 'new text' } })
  reply.reject(new Error('Failed'))
  await expect(sending).rejects.toThrow('Failed')
  expect(useMoly.getState().imageDrafts.A[0].image).toEqual(png)
  expect(useMoly.getState().drafts.A).toBe('[Image #1] \nnew text')
})

it('conversion completion order preserves attachment order across sessions', async () => {
  const first = Promise.withResolvers<PromptImage>()
  const second = Promise.withResolvers<PromptImage>()
  const third = Promise.withResolvers<PromptImage>()
  vi.mocked(readPromptImage).mockReset()
  vi.mocked(readPromptImage)
    .mockReturnValueOnce(first.promise)
    .mockReturnValueOnce(second.promise)
    .mockReturnValueOnce(third.promise)
  attachImages('A', [imageFile, imageFile], START)
  attachImages('B', [imageFile], START)
  expect(readPromptImage).toHaveBeenCalledTimes(2)
  const other = { ...png, data: 'BBBB' }
  second.resolve(other)
  await flushImages()
  expect(readPromptImage).toHaveBeenCalledTimes(3)
  expect(useMoly.getState().imageDrafts.A.map(({ image }) => image)).toEqual([null, other])
  first.resolve(png)
  third.resolve(png)
  await flushImages()
  const sendPrompt = vi.fn(async () => ({}))
  vi.stubGlobal('window', { moly: { sendPrompt } })
  await submitPrompt('A', '', null)
  expect(sendPrompt).toHaveBeenCalledWith('A', '', [png, other])
  expect(useMoly.getState().imageDrafts.B.map(({ image }) => image)).toEqual([png])
})

it('keeps the send error when a newly attached image is still converting', async () => {
  vi.mocked(readPromptImage).mockResolvedValueOnce(png)
  attachImages('A', [imageFile], START)
  await flushImages()
  const original = useMoly.getState().imageDrafts.A[0]
  const reply = Promise.withResolvers<object>()
  vi.stubGlobal('window', { moly: { sendPrompt: () => reply.promise } })
  const sending = submitPrompt('A', '', null)
  const conversion = Promise.withResolvers<PromptImage>()
  vi.mocked(readPromptImage).mockReturnValueOnce(conversion.promise)
  attachImages('A', [imageFile], START)
  const pending = useMoly.getState().imageDrafts.A[0]
  try {
    reply.reject(new Error('Folder missing'))
    await expect(sending).rejects.toThrow('Folder missing')
    expect(useMoly.getState().imageDrafts.A).toEqual([original, pending])
    expect(original.image).toEqual(png)
    expect(pending.image).toBeNull()
  } finally {
    conversion.resolve(png)
    await flushImages()
  }
})

it('evicts unselected inactive history, ignores later chat events, and accepts replay after selecting again', () => {
  const state = defaultState()
  state.sessions = [sessionOf('s')]
  useMoly.setState({ selectedSessionId: 's' })
  apply({ type: 'state', state })
  apply({ type: 'chat', sessionId: 's', item: item('summary') })
  select(null)
  expect(useMoly.getState().chats.s).toBeUndefined()
  expect(useMoly.getState().lastLine.s).toBe('summary')
  apply({ type: 'chat', sessionId: 's', item: item('late') })
  apply({ type: 'chat-replace', sessionId: 's', items: [item('late')] })
  apply({ type: 'chat-append', sessionId: 's', itemId: 'a', text: 'delta' })
  runFrame()
  expect(useMoly.getState().chats.s).toBeUndefined()
  apply({
    type: 'state',
    state: {
      ...state,
      sessions: [sessionOf('s', { status: 'running' })]
    }
  })
  apply({ type: 'chat', sessionId: 's', item: item('later background') })
  apply({ type: 'chat-append', sessionId: 's', itemId: 'a', text: ' turn' })
  runFrame()
  expect(useMoly.getState().chats.s).toBeUndefined()
  expect(useMoly.getState().lastLine.s).toBe('later background turn')
  useMoly.setState({ selectedSessionId: 's' })
  apply({ type: 'state', state })
  apply({ type: 'chat-replace', sessionId: 's', items: [item('full history')] })
  expect(useMoly.getState().chats.s).toEqual([item('full history')])
})

it('evicts the history covered by Settings when selecting another session', () => {
  const state = defaultState()
  state.sessions = [sessionOf('a', { status: 'idle' }), sessionOf('b', { status: 'idle' })]
  useMoly.setState({ selectedSessionId: 'a' })
  apply({ type: 'state', state })
  apply({ type: 'chat', sessionId: 'a', item: item('summary') })
  openSettings()
  expect(useMoly.getState().chats.a).toEqual([item('summary')])
  vi.stubGlobal('window', {
    moly: {
      rememberSelection: async () => {},
      openSession: async () => {},
      getOptions: async () => [],
      getSessionIdentity: async () => null
    }
  })
  select('b')
  expect(useMoly.getState().chats.a).toBeUndefined()
  expect(useMoly.getState().chatPreviews.a).toBeDefined()
  expect(useMoly.getState().chatPreviews.a.line).toBe('summary')
})

it('keeps an unselected running history until the session becomes inactive', () => {
  const state = defaultState()
  state.sessions = [sessionOf('s', { status: 'running' })]
  apply({ type: 'state', state })
  apply({ type: 'chat', sessionId: 's', item: item('running') })
  expect(useMoly.getState().chats.s).toHaveLength(1)
  apply({ type: 'state', state: { ...state, sessions: [sessionOf('s', { status: 'idle' })] } })
  expect(useMoly.getState().chats.s).toBeUndefined()
})

it('drops unselected history when the last background activity ends', () => {
  const state = defaultState()
  state.sessions = [sessionOf('s')]
  useMoly.setState({ selectedSessionId: 's' })
  apply({ type: 'state', state })
  apply({ type: 'chat', sessionId: 's', item: item('summary') })
  apply({
    type: 'background',
    sessionId: 's',
    items: [
      {
        id: 'b',
        kind: 'task',
        name: 'Task',
        state: 'running',
        startedAt: null,
        canStop: true,
        taskType: null,
        context: null,
        usage: null
      }
    ]
  })
  select(null)
  expect(useMoly.getState().chats.s).toHaveLength(1)
  apply({ type: 'background', sessionId: 's', items: [] })
  expect(useMoly.getState().chats.s).toBeUndefined()
})

it('bounds the retained preview of an unselected history', () => {
  const state = defaultState()
  state.sessions = [sessionOf('s')]
  useMoly.setState({ selectedSessionId: 's' })
  apply({ type: 'state', state })
  apply({ type: 'chat', sessionId: 's', item: item('start ' + 'x'.repeat(10000)) })
  select(null)
  expect(useMoly.getState().lastLine.s.startsWith('start ')).toBe(true)
  expect(useMoly.getState().lastLine.s.length).toBeLessThanOrEqual(1000)
})

it('keeps a newly created session launch notice until it is selected', () => {
  const state = defaultState()
  state.sessions = [sessionOf('new')]
  apply({ type: 'state', state })
  const notice: ChatItem = { kind: 'notice', id: 'notice', turnId: null, text: 'Launch failed' }
  apply({ type: 'chat', sessionId: 'new', item: notice })
  apply({ type: 'state', state: structuredClone(state) })
  expect(useMoly.getState().chats.new).toEqual([notice])
  selectCreated('new')
  expect(useMoly.getState().chats.new).toEqual([notice])
})

it('keeps only a preview when reconnect replays an unselected inactive session', () => {
  const state = defaultState()
  state.sessions = [sessionOf('s')]
  apply({ type: 'state', state })
  apply({ type: 'chat-replace', sessionId: 's', items: [item('restored preview')] })
  expect(useMoly.getState().chats.s).toBeUndefined()
  expect(useMoly.getState().lastLine.s).toBe('restored preview')
})

it('keeps an unselected running history and queued notice when the session queues', () => {
  const state = defaultState()
  state.sessions = [sessionOf('s', { status: 'running' })]
  apply({ type: 'state', state })
  apply({ type: 'chat', sessionId: 's', item: item('earlier agent line') })
  const notice: ChatItem = {
    kind: 'notice',
    id: 'queued',
    turnId: null,
    text: t('startGate.queued', { reason: 'Memory pressure' })
  }
  apply({ type: 'chat', sessionId: 's', item: notice })
  apply({ type: 'state', state: { ...state, sessions: [sessionOf('s', { status: 'queued' })] } })
  expect(useMoly.getState().chats.s).toEqual([item('earlier agent line'), notice])
})

it('retains queued notices beside an evicted preview without replacing its agent line', () => {
  const state = defaultState()
  state.sessions = [sessionOf('s')]
  useMoly.setState({ selectedSessionId: 's' })
  apply({ type: 'state', state })
  apply({ type: 'chat', sessionId: 's', item: item('earlier agent line') })
  select(null)
  const preview = useMoly.getState().chatPreviews.s
  const notice: ChatItem = {
    kind: 'notice',
    id: 'queued',
    turnId: null,
    text: t('startGate.queued', { reason: 'Memory pressure' })
  }
  apply({ type: 'chat', sessionId: 's', item: notice })
  apply({
    type: 'state',
    state: { ...state, sessions: [sessionOf('s', { status: 'queued' })] }
  })
  expect(useMoly.getState().chats.s).toEqual([notice])
  apply({ type: 'state', state })
  expect(useMoly.getState().chats.s).toBeUndefined()
  expect(useMoly.getState().chatPreviews.s).toBe(preview)
  expect(useMoly.getState().chatPreviews.s.line).toBe('earlier agent line')
})

it('batches tool output for an evicted running session without changing lastLine', () => {
  const state = defaultState()
  state.sessions = [sessionOf('s')]
  useMoly.setState({ selectedSessionId: 's' })
  apply({ type: 'state', state })
  apply({ type: 'chat', sessionId: 's', item: item('summary') })
  select(null)
  apply({
    type: 'state',
    state: { ...state, sessions: [sessionOf('s', { status: 'running' })] }
  })
  const lastLine = useMoly.getState().lastLine
  const changed = vi.fn()
  const unsubscribe = useMoly.subscribe(changed)
  for (let index = 0; index < 100; index++) {
    apply({ type: 'chat-tool-output', sessionId: 's', itemId: 'tool', text: 'chunk' })
  }
  expect(changed).not.toHaveBeenCalled()
  expect(useMoly.getState().lastLine).toBe(lastLine)
  runFrame()
  expect(useMoly.getState().lastLine).toBe(lastLine)
  unsubscribe()
})

it('keeps a waiting prompt and warning until the sign-in ends', () => {
  const prompt = { code: 'ABCD-1234', pasteCode: false }
  apply({
    type: 'login-status',
    loginId: 'l1',
    status: 'waiting',
    prompt,
    message: 'Could not open the browser'
  })
  apply({ type: 'login-status', loginId: 'l1', status: 'waiting' })
  expect(useMoly.getState().accountLogin).toMatchObject({
    prompt,
    message: 'Could not open the browser'
  })
  apply({ type: 'login-status', loginId: 'l1', status: 'done' })
  expect(useMoly.getState().accountLogin).not.toHaveProperty('prompt')
  apply({ type: 'login-status', loginId: 'l2', status: 'waiting', prompt })
  apply({ type: 'login-status', loginId: 'l2', status: 'failed', message: 'Sign-in ended' })
  expect(useMoly.getState().accountLogin).not.toHaveProperty('prompt')
})

it('selecting a session saves only its remembered selection', () => {
  const rememberSelection = vi.fn(async () => {})
  vi.stubGlobal('window', { moly: { rememberSelection } })
  const state = defaultState()
  state.sessions = [sessionOf('s')]
  useMoly.setState({ state })
  selectCreated('s')
  expect(useMoly.getState().selectedSessionId).toBe('s')
  expect(rememberSelection).toHaveBeenCalledExactlyOnceWith({
    spaceId: null,
    sessionId: 's',
    taskId: 's'
  })
})

it('follows a superseded session and accepts the successor history', () => {
  const state = defaultState()
  state.sessions = [sessionOf('old'), sessionOf('next')]
  useMoly.setState({ state, selectedSessionId: 'old' })
  apply({ type: 'chat', sessionId: 'old', item: item('old history') })
  apply({ type: 'chat-replace', sessionId: 'next', items: [item('next preview')] })
  apply({
    type: 'state',
    state: { ...state, sessions: [sessionOf('old', { supersededBy: 'next' }), sessionOf('next')] }
  })
  apply({ type: 'chat-replace', sessionId: 'next', items: [item('next history')] })
  expect(useMoly.getState().selectedSessionId).toBe('next')
  expect(useMoly.getState().chats.next).toEqual([item('next history')])
  expect(useMoly.getState().chats.old).toBeUndefined()
})

it('loads state without loading previews', async () => {
  const state = defaultState()
  const getPreviews = vi.fn(async () => [])
  vi.stubGlobal('window', { moly: { getState: async () => state, getPreviews } })
  await loadState()
  expect(useMoly.getState().state).toBe(state)
  expect(getPreviews).not.toHaveBeenCalled()
})

it('keeps preview events newer than the initial snapshot and reports snapshot failures', async () => {
  const preview = {
    sessionId: 'task',
    url: null,
    partition: 'persist:space-default',
    error: null,
    open: true,
    title: '',
    loading: false,
    driven: false,
    placement: 'panel' as const,
    device: null,
    deviceClamped: false
  }
  const snapshot = Promise.withResolvers<(typeof preview)[]>()
  vi.stubGlobal('window', {
    moly: { getState: async () => defaultState(), getPreviews: () => snapshot.promise }
  })
  const loaded = loadPreviews()
  apply({ type: 'preview', preview: { ...preview, open: false } })
  const other = { ...preview, sessionId: 'other' }
  snapshot.resolve([preview, other])
  await loaded
  expect(useMoly.getState().previews.task.open).toBe(false)
  expect(useMoly.getState().previews.other).toEqual(other)
  vi.stubGlobal('window', {
    moly: {
      getState: async () => defaultState(),
      getPreviews: async () => {
        throw new Error('Preview state unavailable')
      }
    }
  })
  await loadPreviews()
  expect(useMoly.getState().appError).toBe('Preview state unavailable')
})

it.each([false, true])(
  'retains streamed dev-server URLs with evicted history=%s and prunes deleted sessions',
  (evicted) => {
    const state = defaultState()
    state.sessions = [sessionOf('s')]
    useMoly.setState({ state, selectedSessionId: 's' })
    apply({ type: 'chat-replace', sessionId: 's', items: [item('http://localhost:3000/')] })
    expect(useMoly.getState().devServerUrls.s).toBe('http://localhost:3000/')
    apply({
      type: 'chat',
      sessionId: 's',
      item: { ...item('Next server: http://local'), id: 'next' }
    })
    if (evicted) selectCreated('other')
    apply({ type: 'chat-append', sessionId: 's', itemId: 'next', text: 'host:9000/\nReady' })
    runFrame()
    expect(useMoly.getState().devServerUrls.s).toBe('http://localhost:9000/')
    apply({ type: 'chat', sessionId: 's', item: { ...item('All done'), id: 'done' } })
    expect(useMoly.getState().devServerUrls.s).toBe('http://localhost:9000/')
    apply({ type: 'state', state: { ...state, sessions: [] } })
    expect(useMoly.getState().devServerUrls).toEqual({})
  }
)

it('selecting an unfinished removal shows the chat without opening its agent', () => {
  const openSession = vi.fn(async () => {})
  vi.stubGlobal('window', { moly: { openSession, rememberSelection: async () => {} } })
  const state = defaultState()
  state.sessions = [sessionOf('s', { removing: true, status: 'error' })]
  useMoly.setState({ state })
  select('s')
  expect(useMoly.getState().selectedSessionId).toBe('s')
  expect(openSession).not.toHaveBeenCalled()
})

it('uses the current selection when a clipboard file resolves', async () => {
  const state = defaultState()
  state.sessions = [sessionOf('A')]
  useMoly.setState({ state, drafts: { A: 'before after' } })
  const pending = Promise.withResolvers<{ name: string; bytes: Uint8Array }>()
  vi.stubGlobal('window', { moly: { readClipboardFile: () => pending.promise } })
  vi.mocked(readPromptImage).mockResolvedValue(png)
  let selection = START
  const getSelection = vi.fn(() => selection)
  pasteClipboardFile('A', getSelection, vi.fn())
  expect(getSelection).not.toHaveBeenCalled()
  selection = { start: 7, end: 7 }
  pending.resolve({ name: 'picture.png', bytes: new Uint8Array([137, 80, 78, 71]) })
  await vi.waitFor(() => expect(useMoly.getState().drafts.A).toBe('before [Image #1] after'))
  expect(getSelection).toHaveBeenCalledOnce()
})

it('attaches clipboard files and reports clipboard errors on the session', async () => {
  const state = defaultState()
  state.sessions = [sessionOf('A')]
  useMoly.setState({ state })
  const bytes = new Uint8Array([137, 80, 78, 71])
  const readClipboardFile = vi.fn().mockResolvedValueOnce({ name: 'picture.png', bytes })
  vi.stubGlobal('window', { moly: { readClipboardFile } })
  vi.mocked(readPromptImage).mockResolvedValue(png)
  pasteClipboardFile('A', () => START, vi.fn())
  await vi.waitFor(() =>
    expect(useMoly.getState().imageDrafts.A).toEqual([
      expect.objectContaining({ name: 'picture.png', image: png })
    ])
  )
  readClipboardFile.mockRejectedValueOnce(new Error(t('images.unreadable')))
  pasteClipboardFile('A', () => START, vi.fn())
  await vi.waitFor(() => expect(useMoly.getState().actionErrors.A).toBe(t('images.unreadable')))
})

it.each(['snapshot', 'event'] as const)(
  'restores a switch offer from %s after delayed state hydration',
  async (source) => {
    const state = defaultState()
    state.sessions.push(sessionOf('s', { accountId: 'a' }))
    const initial = Promise.withResolvers<AppState>()
    let receive: (event: MolyEvent) => void = () => {}
    const offer = { fromAccountId: 'a', toAccountId: 'b', usedPct: 99 }
    vi.stubGlobal('document', { documentElement: { dataset: {} } })
    vi.stubGlobal('window', {
      moly: {
        onEvent: (handler: typeof receive) => {
          receive = handler
        },
        getState: () => initial.promise,
        getTheme: async () => 'dark',
        getLimits: async () => [],
        getCliCheck: async () => null,
        getCliUpdates: async () => ({
          updates: defaultState().cliUpdates,
          running: [],
          updating: []
        }),
        getPreviews: async () => [],
        getPendingAttention: async () => ({
          requests: [],
          errors: {},
          steering: {},
          runningPolicies: {},
          spaceSwitchOffers: {},
          quickReplies: {},
          switchOffers: source === 'snapshot' ? { s: offer } : {}
        })
      }
    })
    useMoly.setState({ state: null, switchOffers: {} })
    const restored = connectStore()
    if (source === 'event') receive({ type: 'switch-offer', sessionId: 's', ...offer })
    await Promise.resolve()
    initial.resolve(state)
    await restored
    expect(useMoly.getState().switchOffers.s).toEqual(offer)
  }
)

it('connectStatus hydrates its source, replays attention, and keeps live session errors until restart', async () => {
  const state = defaultState()
  state.sessions.push(sessionOf('s'), sessionOf('other'))
  const pending = Promise.withResolvers<PendingAttention>()
  let receive: (event: MolyEvent) => void = () => {}
  vi.stubGlobal('document', { documentElement: { dataset: {} } })
  const request: PermissionRequest = {
    type: 'permission-request',
    askedAt: '2026-01-01T00:00:00.000Z',
    toolKind: null,
    acpSessionId: 'acp',
    sessionId: 's',
    requestId: 'r',
    title: 'Run',
    options: []
  }
  const limits: LimitSnapshot[] = [
    {
      accountId: 'default:claude',
      source: 'live-event',
      fetchedAt: '',
      stale: false,
      fiveHour: { usedPct: 60, resetsAt: null },
      weekly: null
    }
  ]
  const source: StatusSource = {
    onEvent: (handler) => {
      receive = handler
      return () => {}
    },
    getState: async () => state,
    getTheme: async () => 'dark',
    getLimits: async () => limits,
    getPendingAttention: () => pending.promise
  }
  const restored = connectStatus(source)
  receive(request)
  receive({ type: 'permission-resolved', sessionId: 's', requestId: 'r' })
  receive({ type: 'session-status', sessionId: 's', status: 'running' })
  pending.resolve({
    requests: [request, { ...request, requestId: 'kept' }],
    errors: { s: 'stale' },
    steering: {},
    runningPolicies: {},
    switchOffers: {},
    spaceSwitchOffers: {},
    quickReplies: {}
  })
  await restored
  expect(useMoly.getState().state).toEqual(state)
  expect(useMoly.getState().requests.map(({ requestId }) => requestId)).toEqual(['kept'])
  expect(useMoly.getState().errors).toEqual({})
  expect(useMoly.getState().limits).toEqual(limits)
  expect(document.documentElement.dataset.theme).toBe('dark')
  receive({ type: 'session-status', sessionId: 's', status: 'error', error: 'Live failure' })
  expect(useMoly.getState().errors.s).toBe('Live failure')
  receive({ type: 'session-status', sessionId: 's', status: 'running' })
  expect(useMoly.getState().errors.s).toBeUndefined()
})

it('connectStatus preserves newer state, limit and theme events while snapshots are pending', async () => {
  const stateReply = Promise.withResolvers<AppState>()
  const limitsReply = Promise.withResolvers<LimitSnapshot[]>()
  const themeReply = Promise.withResolvers<'light' | 'dark'>()
  let receive: (event: MolyEvent) => void = () => {}
  vi.stubGlobal('document', { documentElement: { dataset: {} } })
  const source: StatusSource = {
    onEvent: (handler) => {
      receive = handler
      return () => {}
    },
    getState: () => stateReply.promise,
    getLimits: () => limitsReply.promise,
    getTheme: () => themeReply.promise,
    getPendingAttention: async () => ({
      requests: [],
      errors: {},
      steering: {},
      runningPolicies: {},
      switchOffers: {},
      spaceSwitchOffers: {},
      quickReplies: {}
    })
  }
  const restored = connectStatus(source)
  const state = defaultState()
  state.sessions.push(sessionOf('s'))
  const request: PermissionRequest = {
    type: 'permission-request',
    askedAt: '2026-01-01T00:00:00.000Z',
    toolKind: null,
    acpSessionId: 'acp',
    sessionId: 's',
    requestId: 'r',
    title: 'Run',
    options: []
  }
  const snapshots: LimitSnapshot[] = [
    {
      accountId: 'default:claude',
      source: 'live-event',
      fetchedAt: '',
      stale: false,
      fiveHour: { usedPct: 80, resetsAt: null },
      weekly: null
    }
  ]
  receive({ type: 'state', state })
  receive({ type: 'limits', snapshots })
  receive({ type: 'theme', resolved: 'light' })
  receive(request)
  receive({ type: 'session-status', sessionId: 's', status: 'error', error: 'During snapshot' })
  stateReply.resolve(defaultState())
  limitsReply.resolve([])
  themeReply.resolve('dark')
  await restored
  expect(useMoly.getState().state).toEqual(state)
  expect(useMoly.getState().limits).toEqual(snapshots)
  expect(document.documentElement.dataset.theme).toBe('light')
  expect(useMoly.getState().requests).toEqual([request])
  expect(useMoly.getState().errors.s).toBe('During snapshot')
})

it('keeps a pin note and its images as sent while the batch is in flight, and says so', async () => {
  const pinsState: PinsState = {
    sessionId: 'A',
    open: true,
    picker: null,
    frozen: null,
    pins: [
      {
        id: 'p1',
        n: 1,
        target: { kind: 'page', route: '/', title: 'Home', component: null, page: null, tree: [] },
        onPage: true,
        crop: false,
        drawings: 0
      }
    ],
    activePinId: null,
    notice: null
  }
  const sent = Promise.withResolvers<PromptReceipt>()
  const sendFrontendBatch = vi.fn(() => sent.promise)
  vi.stubGlobal('window', { moly: { sendFrontendBatch } })
  vi.mocked(readPromptImage).mockResolvedValue(png)
  apply({ type: 'frontend-pins', pins: pinsState })
  setPinNote('A', 'p1', 'first')
  await attachPinImages('A', 'p1', [imageFile])
  const sending = sendPins('A')
  setPinNote('A', 'p1', 'second')
  removePinImage('A', 'p1', useMoly.getState().pinDrafts.A.p1.images[0].id)
  await expect(attachPinImages('A', 'p1', [imageFile])).rejects.toThrow(
    t('frontend.editWhileSending')
  )
  expect(useMoly.getState().pinDrafts.A.p1.note).toBe('first')
  expect(useMoly.getState().pinDrafts.A.p1.images).toHaveLength(1)
  sent.resolve({} as PromptReceipt)
  await sending
  setPinNote('A', 'p1', 'third')
  expect(useMoly.getState().pinDrafts.A.p1.note).toBe('third')
})

it('answer images that could not be queued return to the draft without the answer', async () => {
  vi.stubGlobal('window', {
    moly: { sendPrompt: vi.fn(async () => ({ imagesError: 'Disk full' })) }
  })
  vi.mocked(readPromptImage).mockResolvedValue(png)
  attachImages('A', [imageFile], START)
  await flushImages()
  useMoly.setState({ drafts: {} })
  await expect(submitPrompt('A', 'yes', null)).rejects.toThrow('Disk full')
  expect(useMoly.getState().imageDrafts.A).toHaveLength(1)
  expect(useMoly.getState().drafts.A).toBeUndefined()
})

it.each(['steerError', 'imagesError'] as const)(
  'a pin batch whose images did not reach the turn shows the %s message',
  async (field) => {
    vi.stubGlobal('window', {
      moly: { sendFrontendBatch: vi.fn(async () => ({ [field]: 'Not sent' })) }
    })
    await sendPins('A')
    expect(useMoly.getState().actionErrors.A).toBe('Not sent')
  }
)

function rememberedState(): AppState {
  const state = defaultState()
  state.spaces[0].id = 'space'
  state.tasks.push(taskOf('task'))
  state.sessions.push(
    sessionOf('remembered', { taskId: 'task' }),
    sessionOf('external', { taskId: 'task' })
  )
  state.projects.push({
    id: 'project',
    spaceId: 'space',
    name: 'Project',
    slug: 'project',
    repoPath: '/repo',
    secrets: [],
    overrides: {}
  })
  state.settings.spaceId = 'space'
  state.settings.boardSelected = false
  state.settings.openedSessions = ['remembered']
  return state
}

function stubSelectionApi(): {
  openSession: ReturnType<typeof vi.fn>
  rememberSelection: ReturnType<typeof vi.fn>
} {
  const openSession = vi.fn(async () => {})
  const rememberSelection = vi.fn(async () => {})
  vi.stubGlobal('window', {
    moly: {
      openSession,
      rememberSelection,
      getOptions: async () => [],
      getSessionIdentity: async () => null
    }
  })
  return { openSession, rememberSelection }
}

it('restores the remembered space and session once through normal openSession', () => {
  const state = rememberedState()
  const { openSession, rememberSelection } = stubSelectionApi()
  apply({ type: 'state', state })
  expect(rememberSelection).not.toHaveBeenCalled()
  expect(useMoly.getState().selectedSpaceId).toBe('space')
  expect(useMoly.getState().selectedSessionId).toBe('remembered')
  expect(openSession).toHaveBeenCalledExactlyOnceWith('remembered')
  apply({ type: 'state', state })
  expect(openSession).toHaveBeenCalledTimes(1)
})

it('persists and restores the Board with its selected space', () => {
  const state = rememberedState()
  const { rememberSelection, openSession } = stubSelectionApi()
  apply({ type: 'state', state })
  select(null)
  const selection = { spaceId: 'space', sessionId: null, taskId: null }
  expect(rememberSelection).toHaveBeenLastCalledWith(selection)
  useMoly.setState(useMoly.getInitialState(), true)
  openSession.mockClear()
  apply({
    type: 'state',
    state: {
      ...state,
      settings: { ...state.settings, spaceId: selection.spaceId, boardSelected: true }
    }
  })
  expect(useMoly.getState().selectedSpaceId).toBe('space')
  expect(useMoly.getState().selectedSessionId).toBeNull()
  expect(openSession).not.toHaveBeenCalled()
})

it.each(['general', 'changelog'] as const)('keeps the session beneath %s for restart', (view) => {
  const state = rememberedState()
  const { rememberSelection } = stubSelectionApi()
  apply({ type: 'state', state })
  rememberSelection.mockClear()
  openSettings(view)
  expect(rememberSelection).not.toHaveBeenCalled()
  useMoly.setState(useMoly.getInitialState(), true)
  apply({ type: 'state', state })
  expect(useMoly.getState().settingsView).toBeNull()
  expect(useMoly.getState().selectedSessionId).toBe('remembered')
})

it.each(['before', 'after'])(
  'external focus %s initial state takes priority over remembered selection',
  (when) => {
    const state = rememberedState()
    const { openSession } = stubSelectionApi()
    if (when === 'before') apply({ type: 'focus-session', sessionId: 'external' })
    apply({ type: 'state', state })
    if (when === 'after') apply({ type: 'focus-session', sessionId: 'external' })
    expect(useMoly.getState().selectedSessionId).toBe('external')
    if (when === 'before') expect(openSession).toHaveBeenCalledExactlyOnceWith('external')
    else {
      expect(openSession).toHaveBeenCalledTimes(2)
      expect(openSession).toHaveBeenNthCalledWith(1, 'remembered')
      expect(openSession).toHaveBeenNthCalledWith(2, 'external')
    }
  }
)

it('remembers space changes while the Board is open', () => {
  const state = rememberedState()
  state.settings.spaceId = null
  state.settings.boardSelected = true
  state.settings.openedSessions = []
  state.sessions = []
  const { rememberSelection } = stubSelectionApi()
  apply({ type: 'state', state })
  selectSpace('space')
  expect(rememberSelection).toHaveBeenLastCalledWith({
    spaceId: 'space',
    sessionId: null,
    taskId: null
  })
})

it.each(['general', 'changelog'] as const)('restores the Board beneath %s', (view) => {
  const state = rememberedState()
  state.settings.spaceId = 'space'
  state.settings.boardSelected = true
  state.settings.openedSessions = []
  const { rememberSelection, openSession } = stubSelectionApi()
  apply({ type: 'state', state })
  openSettings(view)
  expect(rememberSelection).not.toHaveBeenCalled()
  useMoly.setState(useMoly.getInitialState(), true)
  apply({ type: 'state', state })
  expect(useMoly.getState()).toMatchObject({
    selectedSpaceId: 'space',
    selectedSessionId: null,
    settingsView: null
  })
  expect(openSession).not.toHaveBeenCalled()
})

it('restores a fallback session through the normal openSession path', () => {
  const state = rememberedState()
  state.settings.spaceId = 'space'
  state.settings.boardSelected = false
  state.settings.openedSessions = ['removed']
  state.sessions[1].lastActiveAt = '2099-01-01'
  const { openSession } = stubSelectionApi()
  apply({ type: 'state', state })
  expect(openSession).toHaveBeenCalledExactlyOnceWith('external')
})

it.each(['general', 'changelog'] as const)(
  'preserves %s opened before initial state while restoring the space',
  (view) => {
    const { openSession, rememberSelection } = stubSelectionApi()
    openSettings(view)
    apply({ type: 'state', state: rememberedState() })
    expect(useMoly.getState()).toMatchObject({
      settingsView: view,
      selectedSpaceId: 'space',
      selectedSessionId: null
    })
    expect(openSession).not.toHaveBeenCalled()
    expect(rememberSelection).not.toHaveBeenCalled()
  }
)

it('falls back to the remembered selection when pending focus no longer exists', () => {
  const { openSession, rememberSelection } = stubSelectionApi()
  apply({ type: 'focus-session', sessionId: 'removed' })
  apply({ type: 'state', state: rememberedState() })
  expect(useMoly.getState()).toMatchObject({
    selectedSpaceId: 'space',
    selectedSessionId: 'remembered',
    pendingFocusSessionId: null
  })
  expect(openSession).toHaveBeenCalledExactlyOnceWith('remembered')
  expect(rememberSelection).not.toHaveBeenCalled()
})

it('remembers the session project space instead of the selected Board space', () => {
  const state = rememberedState()
  state.projects.push({
    id: 'project',
    name: 'Project',
    slug: 'project',
    repoPath: '/repo',
    spaceId: 'space',
    secrets: [],
    overrides: {}
  })
  state.spaces.push({ ...state.spaces[0], id: 'other' })
  const { rememberSelection } = stubSelectionApi()
  useMoly.setState({ state, selectedSpaceId: 'other' })
  selectCreated('remembered')
  expect(rememberSelection).toHaveBeenLastCalledWith({
    spaceId: 'space',
    sessionId: 'remembered',
    taskId: 'task'
  })
  select(null)
  expect(rememberSelection).toHaveBeenLastCalledWith({
    spaceId: 'space',
    sessionId: null,
    taskId: null
  })
})

function navigationState(): AppState {
  const state = rememberedState()
  state.settings.spaceId = null
  state.settings.boardSelected = true
  state.settings.openedSessions = []
  state.spaces.push({ ...state.spaces[0], id: 'other' })
  state.projects.push(
    ...['space', 'other'].map((spaceId) => ({
      id: spaceId === 'space' ? 'project' : 'other-project',
      spaceId,
      name: spaceId,
      slug: spaceId,
      repoPath: '/repo',
      secrets: [],
      overrides: {}
    }))
  )
  state.tasks.push(
    taskOf('second'),
    taskOf('other-task', { projectId: 'other-project' }),
    taskOf('empty')
  )
  state.sessions.push(
    sessionOf('second-session', { taskId: 'second' }),
    sessionOf('other-session', { taskId: 'other-task' })
  )
  return state
}

it.each(['Board', 'Settings', 'another session'])(
  'space navigation returns to its last opened session from %s',
  (from) => {
    stubSelectionApi()
    apply({ type: 'state', state: navigationState() })
    select('external')
    select('remembered')
    if (from === 'Board') select(null)
    if (from === 'Settings') openSettings()
    if (from === 'another session') select('other-session')
    selectSpace('space')
    expect(useMoly.getState()).toMatchObject({
      selectedSpaceId: 'space',
      selectedSessionId: 'remembered',
      settingsView: null
    })
  }
)

it('task navigation remembers each task independently of space navigation and agent activity', () => {
  stubSelectionApi()
  const state = navigationState()
  apply({ type: 'state', state })
  select('external')
  select('remembered')
  select('second-session')
  state.sessions[1].lastActiveAt = '2099-01-01'
  apply({ type: 'state', state })
  selectSpace('space')
  expect(useMoly.getState().selectedSessionId).toBe('second-session')
  selectTask('task')
  expect(useMoly.getState().selectedSessionId).toBe('remembered')
})

it.each(['space', 'task'])('an empty %s opens its space Board from Settings', (scope) => {
  stubSelectionApi()
  const state = navigationState()
  state.sessions = state.sessions.filter(({ taskId }) => taskId !== 'other-task')
  apply({ type: 'state', state })
  select('remembered')
  openSettings()
  if (scope === 'space') selectSpace('other')
  else selectTask('other-task')
  expect(useMoly.getState()).toMatchObject({
    selectedSpaceId: 'other',
    selectedSessionId: null,
    settingsView: null
  })
})

it('loads navigation history on restart without replacing it with later snapshots', () => {
  stubSelectionApi()
  const state = navigationState()
  state.settings.openedSessions = ['remembered', 'external', 'other-session']
  apply({ type: 'state', state })
  selectTask('task')
  expect(useMoly.getState().selectedSessionId).toBe('remembered')
  select('external')
  apply({ type: 'state', state })
  selectSpace('space')
  expect(useMoly.getState().selectedSessionId).toBe('external')
})

it('moves unsent pin notes and images to a successor and drops them on archive', () => {
  const state = defaultState()
  state.tasks = [taskOf('task')]
  state.sessions = [sessionOf('old', { taskId: 'task' }), sessionOf('next', { taskId: 'task' })]
  const notes = {
    pin: {
      note: 'Keep this text',
      images: [
        { id: 'image', name: 'reference', image: { mimeType: 'image/png' as const, data: 'eA==' } }
      ]
    }
  }
  useMoly.setState({
    state,
    selectedSessionId: 'old',
    pinDrafts: { old: notes },
    frontendPins: {
      old: {
        sessionId: 'old',
        open: true,
        picker: 'element',
        frozen: null,
        pins: [],
        activePinId: null,
        notice: null
      }
    }
  })
  const next = structuredClone(state)
  next.sessions[0].supersededBy = 'next'
  apply({ type: 'state', state: next })
  expect(useMoly.getState().selectedSessionId).toBe('next')
  expect(useMoly.getState().pinDrafts).toEqual({ next: notes })
  expect(useMoly.getState().frontendPins.next).toMatchObject({ sessionId: 'next', open: true })
  next.sessions[1].archivedAt = 'today'
  apply({ type: 'state', state: next })
  expect(useMoly.getState().pinDrafts).toEqual({})
  expect(useMoly.getState().frontendPins).toEqual({})
})

it('restores transient activity, replays newer events, and drops removed sessions', async () => {
  vi.stubGlobal('document', { documentElement: { dataset: {} } })
  const state = defaultState()
  state.sessions = [sessionOf('s')]
  const pending = Promise.withResolvers<PendingAttention>()
  let receive: (event: MolyEvent) => void = () => {}
  const restoring = connectStatus({
    onEvent: (handler) => {
      receive = handler
      return () => {}
    },
    getState: async () => state,
    getTheme: async () => 'dark',
    getLimits: async () => [],
    getPendingAttention: () => pending.promise
  })
  receive({ type: 'session-activity', sessionId: 's', activity: { switchingAccount: 'Work' } })
  pending.resolve({
    requests: [],
    errors: {},
    steering: {},
    runningPolicies: {},
    switchOffers: {},
    spaceSwitchOffers: {},
    quickReplies: {},
    liveActivities: { s: { startingSince: '2026-11-14T12:00:00.000Z' } }
  })
  await restoring
  expect(useMoly.getState().liveActivities).toEqual({ s: { switchingAccount: 'Work' } })
  receive({ type: 'session-activity', sessionId: 's', activity: {} })
  expect(useMoly.getState().liveActivities.s).toEqual({})
  receive({ type: 'state', state: { ...state, sessions: [] } })
  receive({
    type: 'session-activity',
    sessionId: 's',
    activity: { startingSince: '2026-11-14T12:00:00.000Z' }
  })
  expect(useMoly.getState().liveActivities).toEqual({})
})

it('after a restart the view order starts at the launch session, the rest by activity', () => {
  const state = rememberedState()
  state.sessions.push(
    sessionOf('viewed-before', { taskId: 'task', lastActiveAt: '2020-01-01' }),
    sessionOf('busy', { taskId: 'task', lastActiveAt: '2099-01-01' })
  )
  state.settings.openedSessions = ['remembered', 'viewed-before']
  stubSelectionApi()
  apply({ type: 'state', state })
  const order = (): string[] => {
    const current = useMoly.getState()
    return current.state ? switcherOrder(current.state, current.viewedSessions, 'space') : []
  }
  expect(order()).toEqual(['remembered', 'busy', 'external', 'viewed-before'])

  select('external')
  expect(order()).toEqual(['external', 'remembered', 'busy', 'viewed-before'])
  expect(useMoly.getState().state?.settings.openedSessions).toEqual([
    'external',
    'remembered',
    'viewed-before'
  ])
})

it('a session selected before the first state leads the view order', () => {
  const state = rememberedState()
  stubSelectionApi()
  select('external')
  apply({ type: 'state', state })
  expect(useMoly.getState().viewedSessions).toEqual(['external'])
})

it('toggleFold opens a folded block and closes it again, per session', () => {
  useMoly.setState({ openFolds: {} })
  toggleFold('A', 'fold:earlier')
  toggleFold('B', 'fold:earlier')
  toggleFold('A', 'fold:2026-11-16')
  expect(useMoly.getState().openFolds).toEqual({
    A: ['fold:earlier', 'fold:2026-11-16'],
    B: ['fold:earlier']
  })
  toggleFold('A', 'fold:earlier')
  expect(useMoly.getState().openFolds.A).toEqual(['fold:2026-11-16'])
})

type Opened = Awaited<ReturnType<typeof window.moly.openOrchestrator>>

function stubOrchestratorMoly(
  openOrchestrator: (projectId: string) => Promise<Opened>,
  openSession = async (): Promise<void> => {}
): void {
  vi.stubGlobal('window', {
    moly: { openOrchestrator, openSession, rememberSelection: async () => {} }
  })
}

function stubOrchestratorOpen(): (created: boolean) => void {
  const opened = Promise.withResolvers<boolean>()
  stubOrchestratorMoly(async () => ({ sessionId: 'orchestrator', created: await opened.promise }))
  return opened.resolve
}

it.each([false, true])(
  'a selection made while main opens the orchestrator wins, created: %s',
  async (created) => {
    const answer = stubOrchestratorOpen()
    const opening = openOrchestratorTask('p', 't')
    select('builder')
    answer(created)
    await opening
    expect(useMoly.getState().selectedSessionId).toBe('builder')
    expect(useMoly.getState().orchestratorPanels.p).toBeUndefined()
  }
)

it('an orchestrator opened with no other selection shows its task', async () => {
  const answer = stubOrchestratorOpen()
  const opening = openOrchestratorTask('p', 't')
  answer(false)
  await opening
  expect(useMoly.getState().selectedSessionId).toBe('orchestrator')
  expect(useMoly.getState().orchestratorPanels.p?.openTaskId).toBe('t')
})

it('the last of two orchestrators asked for wins', async () => {
  const replies = { p: Promise.withResolvers<Opened>(), q: Promise.withResolvers<Opened>() }
  stubOrchestratorMoly((projectId) => replies[projectId as 'p' | 'q'].promise)
  const first = openOrchestrator('p')
  const second = openOrchestrator('q')
  replies.p.resolve({ sessionId: 'p', created: false })
  expect(await first).toBe(false)
  expect(useMoly.getState().openingOrchestrator).toBe('q')
  replies.q.resolve({ sessionId: 'q', created: false })
  expect(await second).toBe(true)
  expect(useMoly.getState().selectedSessionId).toBe('q')
})

it('two asks for one orchestrator make one request and open the created session once', async () => {
  const reply = Promise.withResolvers<Opened>()
  const ask = vi.fn(() => reply.promise)
  const openSession = vi.fn(async () => {})
  stubOrchestratorMoly(ask, openSession)
  const first = openOrchestrator('p')
  const second = openOrchestrator('p')
  reply.resolve({ sessionId: 'orchestrator', created: true })
  expect([await first, await second]).toEqual([false, true])
  expect(ask).toHaveBeenCalledTimes(1)
  expect(useMoly.getState().selectedSessionId).toBe('orchestrator')
  expect(openSession).not.toHaveBeenCalled()
})

it('reads MCP secrets from Keychain only for new or re-saved servers and forgets removed ones', async () => {
  const mcpSecretStatus = vi.fn(async (id: string) => ({
    header: null,
    env: { TOKEN: id === 'a' }
  }))
  vi.stubGlobal('window', { moly: { mcpSecretStatus } })
  const state = defaultState()
  const a: McpServerConfig = { id: 'a', name: 'a', transport: 'stdio', command: 'a' }
  const b: McpServerConfig = { id: 'b', name: 'b', transport: 'stdio', command: 'b' }
  const linear: McpServerConfig = {
    id: 'linear',
    name: 'linear',
    transport: 'http',
    url: 'https://mcp.linear.app/mcp',
    headerSecretRef: 'ref'
  }
  state.mcpServers = [a, b, linear]

  apply({ type: 'state', state })
  await vi.waitFor(() => expect(Object.keys(useMoly.getState().mcpSecrets)).toEqual(['a', 'b']))
  expect(mcpSecretStatus.mock.calls).toEqual([['a'], ['b']])

  apply({ type: 'state', state: { ...state } })
  expect(mcpSecretStatus).toHaveBeenCalledTimes(2)

  apply({ type: 'state', state: { ...state, mcpServers: [{ ...a, revision: 1 }, linear] } })
  expect(useMoly.getState().mcpSecrets).toEqual({})
  await vi.waitFor(() => expect(Object.keys(useMoly.getState().mcpSecrets)).toEqual(['a']))
  expect(mcpSecretStatus.mock.calls).toEqual([['a'], ['b'], ['a']])
})

it('drops an MCP secret read that finishes after its server was saved again or removed', async () => {
  let finish: (status: McpSecretStatus) => void = () => {}
  const mcpSecretStatus = vi.fn(() => new Promise<McpSecretStatus>((resolve) => (finish = resolve)))
  vi.stubGlobal('window', { moly: { mcpSecretStatus } })
  const state = defaultState()
  state.mcpServers = [{ id: 'a', name: 'a', transport: 'stdio', command: 'a' }]
  apply({ type: 'state', state })
  const stale = finish
  apply({ type: 'state', state: { ...state, mcpServers: [] } })

  stale({ header: null, env: { TOKEN: false } })
  await Promise.resolve()

  expect(useMoly.getState().mcpSecrets).toEqual({})
})

it('a failed MCP secret read is kept for its server unless the server changed meanwhile', async () => {
  const reads: ((error: Error) => void)[] = []
  const mcpSecretStatus = vi.fn(
    () => new Promise<McpSecretStatus>((_, reject) => reads.push(reject))
  )
  vi.stubGlobal('window', { moly: { mcpSecretStatus } })
  const state = defaultState()
  const a: McpServerConfig = { id: 'a', name: 'a', transport: 'stdio', command: 'a' }
  state.mcpServers = [a]
  apply({ type: 'state', state })
  apply({ type: 'state', state: { ...state, mcpServers: [{ ...a, revision: 1 }] } })

  reads[0](new Error('stale'))
  await Promise.resolve()
  expect(useMoly.getState().mcpSecretErrors).toEqual({})

  reads[1](new Error('Keychain is locked'))
  await vi.waitFor(() =>
    expect(useMoly.getState().mcpSecretErrors).toEqual({ a: 'Keychain is locked' })
  )
  expect(useMoly.getState().mcpSecrets).toEqual({})
})

it('takes the test progress main holds at connect, unless a newer one came meanwhile', async () => {
  const run: LiveTestRun = {
    mode: 'first-run',
    percent: null,
    leftMs: null,
    stages: [],
    failedTests: []
  }
  const held: TestProgress = { fullRuns: { p: { ...run, failedTests: ['held'] } }, tasks: {} }
  const newer: TestProgress = { fullRuns: { p: { ...run, failedTests: ['newer'] } }, tasks: {} }
  const connect = (answer: Promise<TestProgress>): ((event: MolyEvent) => void) => {
    let receive: (event: MolyEvent) => void = () => {}
    vi.stubGlobal('document', { documentElement: { dataset: {} } })
    vi.stubGlobal('window', {
      moly: {
        onEvent: (handler: typeof receive) => {
          receive = handler
        },
        getTheme: async () => 'dark',
        getPreviews: async () => [],
        getTestProgress: () => answer,
        getState: async () => defaultState(),
        getCliCheck: async () => null,
        getCliUpdates: async () => ({
          updates: defaultState().cliUpdates,
          running: [],
          updating: []
        }),
        getLimits: async () => [],
        getPendingAttention: async () => ({
          requests: [],
          errors: {},
          steering: {},
          runningPolicies: {},
          switchOffers: {},
          spaceSwitchOffers: {},
          quickReplies: {}
        })
      }
    })
    void connectStore()
    return receive
  }

  connect(Promise.resolve(held))
  await vi.waitFor(() => expect(useMoly.getState().testProgress).toEqual(held))

  const answer = Promise.withResolvers<TestProgress>()
  const receive = connect(answer.promise)
  receive({ type: 'test-progress', progress: newer })
  answer.resolve(held)
  await new Promise((resolve) => setTimeout(resolve))
  expect(useMoly.getState().testProgress).toEqual(newer)
})

describe('clipboard offer', () => {
  afterEach(() => {
    useMoly.setState({ windowActive: false })
    vi.useRealTimers()
  })

  const bytes = new Uint8Array([137, 80, 78, 71])
  const comeToFront = (): void => {
    apply({ type: 'window', fullScreen: false, active: false })
    apply({ type: 'window', fullScreen: false, active: true })
  }

  const peekClipboardImage = vi.fn<Window['moly']['peekClipboardImage']>()
  const readClipboardImage = vi.fn<Window['moly']['readClipboardImage']>()
  const sendPrompt = vi.fn<Window['moly']['sendPrompt']>()
  const rememberClipboardImage = vi.fn<Window['moly']['rememberClipboardImage']>()

  function stubClipboard(key: string, read: Uint8Array | null = bytes): void {
    peekClipboardImage.mockReset().mockResolvedValue({ key, width: 4, height: 3 })
    readClipboardImage.mockReset().mockResolvedValue(read)
    sendPrompt.mockReset().mockResolvedValue({})
    rememberClipboardImage.mockReset().mockImplementation(async (key) => {
      const state = useMoly.getState().state
      if (state)
        apply({
          type: 'state',
          state: {
            ...state,
            offeredClipboardImages: rememberImageKey(state.offeredClipboardImages, key)
          }
        })
    })
    vi.stubGlobal('window', {
      moly: {
        peekClipboardImage,
        readClipboardImage,
        sendPrompt,
        rememberClipboardImage,
        rememberSelection: async () => {},
        openSession: async () => {},
        getOptions: async () => [],
        getSessionIdentity: async () => null
      }
    })
    const state = defaultState()
    state.sessions = [sessionOf('A'), sessionOf('B')]
    useMoly.setState({ state, selectedSessionId: 'A' })
  }

  it('holds a new image when the window comes to the front, and never offers it twice', async () => {
    stubClipboard('once')
    comeToFront()
    await vi.waitFor(() =>
      expect(useMoly.getState().clipboardOffer).toEqual({ key: 'once', width: 4, height: 3, bytes })
    )
    expect(readClipboardImage).toHaveBeenCalledWith('once')
    dismissClipboardOffer()
    expect(useMoly.getState().clipboardOffer).toBeNull()
    comeToFront()
    await flushImages()
    expect(useMoly.getState().clipboardOffer).toBeNull()
  })

  it('peeks only when the window turns active, and once while a peek is in flight', async () => {
    stubClipboard('focus')
    const peek = Promise.withResolvers<{ key: string; width: number; height: number }>()
    peekClipboardImage.mockReturnValueOnce(peek.promise)
    comeToFront()
    apply({ type: 'window', fullScreen: true, active: true })
    comeToFront()
    expect(peekClipboardImage).toHaveBeenCalledOnce()
    peek.resolve({ key: 'focus', width: 4, height: 3 })
    await vi.waitFor(() => expect(useMoly.getState().clipboardOffer?.key).toBe('focus'))
    expect(peekClipboardImage).toHaveBeenCalledOnce()
  })

  it('drops the offer without an error when the clipboard changed before the read', async () => {
    stubClipboard('changed', null)
    comeToFront()
    await vi.waitFor(() => expect(readClipboardImage).toHaveBeenCalled())
    await flushImages()
    expect(useMoly.getState().clipboardOffer).toBeNull()
    expect(useMoly.getState().appError).toBeNull()
  })

  it('holds no offer when the chat closed while the image was read', async () => {
    stubClipboard('settings')
    const read = Promise.withResolvers<Uint8Array | null>()
    readClipboardImage.mockReturnValueOnce(read.promise)
    comeToFront()
    await vi.waitFor(() => expect(readClipboardImage).toHaveBeenCalled())
    useMoly.setState({ settingsView: 'general' })
    read.resolve(bytes)
    await flushImages()
    expect(useMoly.getState().clipboardOffer).toBeNull()
  })

  it('offers nothing while no chat is open', async () => {
    stubClipboard('closed')
    useMoly.setState({ selectedSessionId: null })
    comeToFront()
    await flushImages()
    expect(readClipboardImage).not.toHaveBeenCalled()
    expect(useMoly.getState().clipboardOffer).toBeNull()
  })

  describe('polling', () => {
    beforeEach(() => vi.useFakeTimers())

    it('notices a new image within a second and does not offer the same one again', async () => {
      stubClipboard('new')
      peekClipboardImage.mockResolvedValueOnce(null)
      comeToFront()
      await vi.advanceTimersByTimeAsync(0)
      expect(useMoly.getState().clipboardOffer).toBeNull()
      await vi.advanceTimersByTimeAsync(1000)
      expect(useMoly.getState().clipboardOffer?.key).toBe('new')
      dismissClipboardOffer()
      await vi.advanceTimersByTimeAsync(2000)
      expect(useMoly.getState().clipboardOffer).toBeNull()
      expect(readClipboardImage).toHaveBeenCalledOnce()
    })

    it.each(['attach', 'dismiss', 'send', 'typing', 'paste'] as const)(
      '%s in A clears the offer in B and later polls',
      async (action) => {
        stubClipboard('shared')
        vi.mocked(readPromptImage).mockResolvedValue(png)
        comeToFront()
        await vi.advanceTimersByTimeAsync(0)
        expect(useMoly.getState().clipboardOffer?.key).toBe('shared')
        expect(rememberClipboardImage).toHaveBeenCalledExactlyOnceWith('shared')
        if (action === 'attach') attachClipboardOffer('A', START)
        else if (action === 'send') await submitPrompt('A', 'hello', null)
        else if (action === 'typing') {
          editDraft('A', 'hello')
          dismissClipboardOffer()
        } else if (action === 'paste') {
          attachImages('A', [new File([bytes], 'image.png')], START)
          await handleClipboardImagePaste()
        } else dismissClipboardOffer()
        expect(useMoly.getState().clipboardOffer).toBeNull()
        select('B')
        expect(useMoly.getState().clipboardOffer).toBeNull()
        await vi.advanceTimersByTimeAsync(2000)
        expect(useMoly.getState().clipboardOffer).toBeNull()
        expect(readClipboardImage).toHaveBeenCalledOnce()
      }
    )

    it('a paste in B clears the offer seen in A and prevents later offers in A', async () => {
      stubClipboard('pasted')
      comeToFront()
      await vi.advanceTimersByTimeAsync(0)
      expect(useMoly.getState().clipboardOffer?.key).toBe('pasted')
      select('B')
      await handleClipboardImagePaste()
      expect(useMoly.getState().state?.offeredClipboardImages).toEqual(['pasted'])
      expect(useMoly.getState().clipboardOffer).toBeNull()
      select('A')
      await vi.advanceTimersByTimeAsync(1000)
      expect(useMoly.getState().clipboardOffer).toBeNull()
      expect(readClipboardImage).toHaveBeenCalledOnce()
    })

    it('remembers a paste before the first poll, including across a restart', async () => {
      stubClipboard('early-paste')
      await handleClipboardImagePaste()
      expect(rememberClipboardImage).toHaveBeenCalledExactlyOnceWith('early-paste')
      const saved = useMoly.getState().state
      expect(saved?.offeredClipboardImages).toContain('early-paste')
      comeToFront()
      await vi.advanceTimersByTimeAsync(1000)
      expect(useMoly.getState().clipboardOffer).toBeNull()
      useMoly.setState(useMoly.getInitialState(), true)
      useMoly.setState({ state: saved, selectedSessionId: 'A' })
      comeToFront()
      await vi.advanceTimersByTimeAsync(1000)
      expect(useMoly.getState().clipboardOffer).toBeNull()
      expect(readClipboardImage).not.toHaveBeenCalled()
    })

    it('does not peek on paste when offers are disabled', async () => {
      stubClipboard('disabled-paste')
      const state = defaultState()
      state.settings.offerClipboardScreenshots = false
      useMoly.setState({ state })
      await handleClipboardImagePaste()
      expect(peekClipboardImage).not.toHaveBeenCalled()
      expect(rememberClipboardImage).not.toHaveBeenCalled()
    })

    it('remembers nothing for a file paste and keeps an unrelated offer', async () => {
      stubClipboard('offered')
      comeToFront()
      await vi.advanceTimersByTimeAsync(0)
      rememberClipboardImage.mockClear()
      peekClipboardImage.mockResolvedValue(null)
      await handleClipboardImagePaste()
      expect(rememberClipboardImage).not.toHaveBeenCalled()
      expect(useMoly.getState().clipboardOffer?.key).toBe('offered')
      peekClipboardImage.mockResolvedValue({ key: 'different', width: 4, height: 3 })
      await handleClipboardImagePaste()
      expect(rememberClipboardImage).toHaveBeenCalledExactlyOnceWith('different')
      expect(useMoly.getState().clipboardOffer?.key).toBe('offered')
    })

    it('offers nothing after a fresh start with an already remembered image', async () => {
      stubClipboard('saved')
      const state = useMoly.getState().state
      if (!state) throw new Error('Missing state')
      useMoly.setState({ state: { ...state, offeredClipboardImages: ['saved'] } })
      comeToFront()
      await vi.advanceTimersByTimeAsync(2000)
      expect(useMoly.getState().clipboardOffer).toBeNull()
      expect(readClipboardImage).not.toHaveBeenCalled()
      expect(rememberClipboardImage).not.toHaveBeenCalled()
    })

    it('does not re-read the current offer while remembering is pending', async () => {
      stubClipboard('pending-save')
      rememberClipboardImage.mockReturnValue(new Promise(() => {}))
      comeToFront()
      await vi.advanceTimersByTimeAsync(0)
      const state = useMoly.getState().state
      if (!state) throw new Error('Missing state')
      apply({ type: 'state', state: { ...state, offeredClipboardImages: [] } })
      await vi.advanceTimersByTimeAsync(3000)
      expect(useMoly.getState().clipboardOffer?.key).toBe('pending-save')
      expect(readClipboardImage).toHaveBeenCalledOnce()
      expect(rememberClipboardImage).toHaveBeenCalledOnce()
    })

    it('discards a read if its image was remembered while in flight', async () => {
      stubClipboard('in-flight')
      const read = Promise.withResolvers<Uint8Array | null>()
      readClipboardImage.mockReturnValueOnce(read.promise)
      comeToFront()
      await vi.advanceTimersByTimeAsync(0)
      const state = useMoly.getState().state
      if (!state) throw new Error('Missing state')
      apply({ type: 'state', state: { ...state, offeredClipboardImages: ['in-flight'] } })
      read.resolve(bytes)
      await vi.advanceTimersByTimeAsync(1000)
      expect(useMoly.getState().clipboardOffer).toBeNull()
      expect(rememberClipboardImage).not.toHaveBeenCalled()
    })

    it.each(['disabled', 'closed', 'background', 'settings'] as const)(
      'does not peek while %s and stops an existing timer',
      async (reason) => {
        stubClipboard('gated')
        const stop = (): void => {
          if (reason === 'disabled') {
            const state = defaultState()
            state.settings.offerClipboardScreenshots = false
            useMoly.setState({ state })
          } else if (reason === 'closed') useMoly.setState({ selectedSessionId: null })
          else if (reason === 'background') useMoly.setState({ windowActive: false })
          else useMoly.setState({ settingsView: 'general' })
        }
        stop()
        if (reason !== 'background') comeToFront()
        await vi.advanceTimersByTimeAsync(3000)
        expect(peekClipboardImage).not.toHaveBeenCalled()
        const state = defaultState()
        state.sessions = [sessionOf('A')]
        useMoly.setState({ state, selectedSessionId: 'A', settingsView: null, windowActive: true })
        await vi.advanceTimersByTimeAsync(1000)
        expect(peekClipboardImage).toHaveBeenCalledOnce()
        stop()
        await vi.advanceTimersByTimeAsync(3000)
        expect(peekClipboardImage).toHaveBeenCalledOnce()
        expect(vi.getTimerCount()).toBe(0)
      }
    )

    it('reports a failed peek once until a successful peek', async () => {
      stubClipboard('error')
      peekClipboardImage.mockRejectedValue(new Error('unreadable'))
      comeToFront()
      await vi.advanceTimersByTimeAsync(0)
      expect(useMoly.getState().appError).toBe('unreadable')
      useMoly.setState({ appError: null })
      await vi.advanceTimersByTimeAsync(3000)
      expect(useMoly.getState().appError).toBeNull()
      peekClipboardImage.mockResolvedValueOnce(null)
      await vi.advanceTimersByTimeAsync(1000)
      await vi.advanceTimersByTimeAsync(1000)
      expect(useMoly.getState().appError).toBe('unreadable')
      peekClipboardImage.mockResolvedValue(null)
      await vi.advanceTimersByTimeAsync(1000)
    })

    it.each(['peek', 'read'] as const)(
      'discards an in-flight %s after disabling',
      async (stage) => {
        stubClipboard('pending')
        const peek = Promise.withResolvers<{ key: string; width: number; height: number }>()
        const read = Promise.withResolvers<Uint8Array | null>()
        if (stage === 'peek') peekClipboardImage.mockReturnValueOnce(peek.promise)
        else readClipboardImage.mockReturnValueOnce(read.promise)
        comeToFront()
        await vi.advanceTimersByTimeAsync(0)
        const state = defaultState()
        state.settings.offerClipboardScreenshots = false
        useMoly.setState({ state })
        peek.resolve({ key: 'pending', width: 4, height: 3 })
        read.resolve(bytes)
        await vi.advanceTimersByTimeAsync(1000)
        expect(useMoly.getState().clipboardOffer).toBeNull()
        if (stage === 'peek') expect(readClipboardImage).not.toHaveBeenCalled()
      }
    )
  })

  it('attaching puts the image into the draft like a paste and ends the offer', async () => {
    stubClipboard('attach')
    vi.mocked(readPromptImage).mockResolvedValue(png)
    comeToFront()
    await vi.waitFor(() => expect(useMoly.getState().clipboardOffer).not.toBeNull())
    expect(attachClipboardOffer('A', START)).not.toBeNull()
    expect(useMoly.getState().clipboardOffer).toBeNull()
    await vi.waitFor(() =>
      expect(useMoly.getState().imageDrafts.A).toEqual([
        expect.objectContaining({ name: 'image.png', image: png })
      ])
    )
    expect(vi.mocked(readPromptImage).mock.lastCall?.[0]).toEqual(expect.any(File))
  })

  it('sending ends the offer, and a send that fails keeps it', async () => {
    stubClipboard('send')
    comeToFront()
    await vi.waitFor(() => expect(useMoly.getState().clipboardOffer).not.toBeNull())
    sendPrompt.mockRejectedValueOnce(new Error('offline'))
    await expect(submitPrompt('A', 'hello', null)).rejects.toThrow('offline')
    expect(useMoly.getState().clipboardOffer).not.toBeNull()
    await submitPrompt('A', 'hello', null)
    expect(sendPrompt).toHaveBeenCalled()
    expect(useMoly.getState().clipboardOffer).toBeNull()
  })
})
