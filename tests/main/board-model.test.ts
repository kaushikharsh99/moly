import { t } from '../../src/renderer/src/strings/t'
import { expect, it, vi } from 'vitest'
import { defaultState } from '../../src/main/store'
import type { AppState, PermissionRequest, QuickReplyState, Session } from '../../src/shared/types'
import { sessionOf, taskOf } from '../fixtures/session'
import {
  mostUrgentSession,
  boardModel,
  bulkTargets,
  projectAttention,
  recipientGlyph,
  sessionMark,
  sessionNeedsYou,
  spaceAttention,
  paletteModel,
  newTaskProjectId,
  projectLabel
} from '../../src/renderer/src/board-model'

const now = new Date('2026-11-08T12:00:00Z')
const live = {
  requests: [] as PermissionRequest[],
  quickReplies: {},
  lastLine: {},
  background: {},
  orchestrators: {}
}

function addSession(state: AppState, id: string, patch: Partial<Session> = {}): Session {
  if (state.projects.length === 0) {
    const space = state.spaces[0]
    if (!space) throw new Error('Default space is missing')
    state.projects.push({
      id: 'project',
      spaceId: space.id,
      name: 'Project',
      slug: 'project',
      repoPath: '/repo',
      secrets: [],
      overrides: {}
    })
  }
  if (!patch.taskId) state.tasks.push(taskOf(id))
  const session = sessionOf(id, patch)
  state.sessions.push(session)
  return session
}

function request(sessionId: string): PermissionRequest {
  return {
    type: 'permission-request',
    askedAt: '2026-01-01T00:00:00.000Z',
    toolKind: null,
    acpSessionId: 'acp-session',
    sessionId,
    requestId: `request-${sessionId}`,
    title: 'Run command',
    options: []
  }
}

it('lanes sort by their most urgent card', () => {
  const state = defaultState()
  addSession(state, 'quiet', { lastActiveAt: '2026-11-08T11:29:59Z' })
  addSession(state, 'idle', { lastActiveAt: '2026-11-08T11:30:00Z' })
  addSession(state, 'running', { status: 'running' })
  addSession(state, 'done', { unread: true, lastActiveAt: '2026-11-08T10:00:00Z' })
  addSession(state, 'error', { status: 'error', lastActiveAt: '2026-11-08T10:00:00Z' })
  addSession(state, 'waiting', { lastActiveAt: '2026-11-08T10:00:00Z' })
  addSession(state, 'mixed', { lastActiveAt: '2026-11-08T10:00:00Z' })
  addSession(state, 'active-card', { taskId: 'mixed', status: 'running' })
  const before = structuredClone(state)
  const model = boardModel(state, { ...live, requests: [request('waiting')] })
  expect(model.lanes.map((lane) => lane.taskId)).toEqual([
    'error',
    'waiting',
    'done',
    'running',
    'mixed',
    'quiet',
    'idle'
  ])
  expect(model.lanes.find((lane) => lane.taskId === 'mixed')?.cards).toHaveLength(2)
  const space = { id: state.spaces[0].id, name: 'Default', color: 0, icon: 'rocket' }
  expect(model.needsYou).toEqual([
    {
      kind: 'permission',
      space,
      sessionId: 'waiting',
      requestId: 'request-waiting',
      questionRef: null,
      title: 'Run command',
      since: '2026-01-01T00:00:00.000Z'
    },
    {
      kind: 'stopped',
      space,
      sessionId: 'error',
      requestId: null,
      questionRef: null,
      title: 'error',
      since: '2026-11-08T10:00:00Z'
    },
    {
      kind: 'finished',
      space,
      sessionId: 'done',
      requestId: null,
      questionRef: null,
      title: 'done',
      since: '2026-11-08T10:00:00Z'
    }
  ])
  expect(state).toEqual(before)
})

it('boardModel projects each worktree and its cards', () => {
  const state = defaultState()
  addSession(state, 'display', { name: 'Review login' })
  addSession(state, 'stopped', { status: 'stopped', unread: true })
  const model = boardModel(state, { ...live, lastLine: { display: 'Latest output' } })
  expect(model.lanes[0]).toEqual({
    space: { id: state.spaces[0].id, name: 'Default', color: 0, icon: 'rocket' },
    taskId: 'display',
    title: 'display',
    cleanable: true,
    cards: [
      {
        space: { id: state.spaces[0].id, name: 'Default', color: 0, icon: 'rocket' },
        sessionId: 'display',
        name: 'Review login',
        removing: false,
        backgroundRunning: 0,
        agent: 'claude',
        status: 'idle',
        needsYou: false,
        paused: false,
        done: false,
        lastLine: 'Latest output',
        lastActiveAt: now.toISOString(),
        led: false
      }
    ]
  })
  expect(model.lanes[1]?.cards[0]).toMatchObject({ lastLine: '', done: false })
  expect(boardModel(defaultState(), live)).toEqual({
    lanes: [],
    needsYou: [],
    comparisons: [],
    led: { needs: [], groups: [], asking: new Set() }
  })
})

it("projectAttention marks a project waiting before failed, and nothing for another project's sessions", () => {
  const state = defaultState()
  addSession(state, 'failed', { status: 'error' })
  addSession(state, 'asking')
  expect(projectAttention(state, [request('asking')], {}, 'project')).toBe('waiting')
  expect(projectAttention(state, [], {}, 'project')).toBe('error')
  expect(projectAttention(state, [request('asking')], {}, 'other')).toBeNull()
  state.sessions = state.sessions.filter(({ id }) => id !== 'failed')
  expect(projectAttention(state, [], {}, 'project')).toBeNull()
})

it('waiting cards show the permission title before the last output', () => {
  const state = defaultState()
  addSession(state, 'waiting')
  const model = boardModel(state, {
    requests: [request('waiting')],
    quickReplies: {},
    lastLine: { waiting: 'echo:' },
    background: {},
    orchestrators: {}
  })
  expect(model.lanes[0]?.cards[0]?.lastLine).toBe('Run command')
})

it('paletteModel lists attention first then recent sessions, filters names and lists actions', () => {
  const state = defaultState()
  addSession(state, 'older', { lastActiveAt: '2026-11-08T10:00:00Z' })
  addSession(state, 'recent')
  const board = boardModel(state, { ...live, requests: [request('older')] })
  const rows = paletteModel(state, board, '')
  expect(rows.map((row) => row.kind)).toEqual(['needs-you', 'session', 'session'])
  expect(rows.slice(1).map((row) => row.id)).toEqual(['recent', 'older'])
  expect(paletteModel(state, board, '>').map((row) => row.label)).toEqual([
    'New worktree',
    'New session',
    'Settings',
    'Toggle sidebar',
    'Appearance'
  ])
  expect(paletteModel(state, board, 'RECENT').map((row) => row.kind)).toEqual(['task', 'session'])
  expect(paletteModel(state, board, 'Project').some((row) => row.kind === 'project')).toBe(true)
  expect(paletteModel(state, board, 'Default').some((row) => row.kind === 'space')).toBe(false)
  state.spaces[0].hidden = false
  expect(paletteModel(state, board, 'Default').some((row) => row.kind === 'space')).toBe(true)
  expect(paletteModel(state, board, 'missing')).toEqual([])
  expect(paletteModel(state, board, '>?!')).toEqual([])
  state.sessions[0].supersededBy = 'successor'
  state.sessions[0].archivedAt = now.toISOString()
  expect(
    paletteModel(state, board, '').some(
      (row) => row.kind === 'session' && row.id === state.sessions[0].id
    )
  ).toBe(false)
})

it('new tasks follow the viewed space and label projects with their space', () => {
  const state = defaultState()
  const personal = state.spaces[0]
  personal.name = 'Personal'
  personal.hidden = false
  state.spaces.push({ ...personal, id: 'work', name: 'Work', hidden: false })
  state.projects = [
    {
      id: 'work-notes',
      spaceId: 'work',
      name: 'notes-app',
      slug: 'notes-app',
      repoPath: '/repos/work',
      secrets: [],
      overrides: {}
    },
    {
      id: 'personal-notes',
      spaceId: personal.id,
      name: 'notes-app',
      slug: 'notes-app',
      repoPath: '/repos/personal',
      secrets: [],
      overrides: {}
    }
  ]
  expect(newTaskProjectId(state, 'work')).toBe('work-notes')
  expect(newTaskProjectId(state, personal.id)).toBe('personal-notes')
  expect(newTaskProjectId(state, null)).toBe('personal-notes')
  expect(state.projects.map((project) => projectLabel(state, project))).toEqual([
    'notes-app · Work',
    'notes-app · Personal'
  ])
  state.spaces = [personal]
  expect(projectLabel(state, state.projects[1])).toBe('notes-app')
})

it('distinguishes projects with the same name in one space by their parent folder', () => {
  const state = defaultState()
  state.projects = ['/work/app', '/personal/app'].map((repoPath, index) => ({
    id: String(index),
    spaceId: state.spaces[0].id,
    name: 'app',
    slug: 'app',
    repoPath,
    secrets: [],
    overrides: {}
  }))
  expect(state.projects.map((project) => projectLabel(state, project))).toEqual([
    'work/app',
    'personal/app'
  ])
  expect(
    paletteModel(state, boardModel(state, live), 'app')
      .filter((row) => row.kind === 'project')
      .map((row) => row.label)
  ).toEqual(['work/app', 'personal/app'])
  state.spaces.push({ ...state.spaces[0], id: 'other', name: 'Other' })
  expect(projectLabel(state, state.projects[0])).toBe(`work/app · ${state.spaces[0].name}`)
  expect(
    paletteModel(state, boardModel(state, live), 'app')
      .filter((row) => row.kind === 'project')
      .map((row) => row.label)
  ).toEqual(['work/app', 'personal/app'])
})

it('distinguishes projects whose immediate parent folders have the same name', () => {
  const state = defaultState()
  state.projects = ['/me/a/src/app', '/me/b/src/app'].map((repoPath, index) => ({
    id: String(index),
    spaceId: state.spaces[0].id,
    name: 'app',
    slug: 'app',
    repoPath,
    secrets: [],
    overrides: {}
  }))
  expect(state.projects.map((project) => projectLabel(state, project))).toEqual([
    'a/src/app',
    'b/src/app'
  ])
})

it('keeps paused lanes visible and orders attention, paused, running, queued, idle', () => {
  const state = defaultState()
  addSession(state, 'idle')
  addSession(state, 'queued', { status: 'queued' })
  addSession(state, 'running', { status: 'running' })
  addSession(state, 'paused', {
    pausedUntil: '2026-11-09T12:00:00Z',
    lastActiveAt: '2026-11-01T12:00:00Z'
  })
  addSession(state, 'error', { status: 'error' })
  const model = boardModel(state, live)
  expect(model.lanes.map(({ taskId }) => taskId)).toEqual([
    'error',
    'paused',
    'running',
    'queued',
    'idle'
  ])
  expect(model.lanes[1].cards[0].paused).toBe(true)
})

it('orders paused errors after real errors and keeps them out of Needs you', () => {
  const state = defaultState()
  addSession(state, 'paused', { status: 'error', pausedUntil: now.toISOString() })
  addSession(state, 'error', { status: 'error' })
  const model = boardModel(state, live)
  expect(model.needsYou.map(({ sessionId }) => sessionId)).toEqual(['error'])
  expect(model.lanes.map((lane) => lane.cards[0].sessionId)).toEqual(['error', 'paused'])
  state.sessions = state.sessions.filter(({ id }) => id === 'paused')
  expect(projectAttention(state, [], {}, 'project')).toBeNull()
})

it('a removing session card shows the error state and that removal did not finish', () => {
  const state = defaultState()
  addSession(state, 's', { removing: true, status: 'error', pausedUntil: '2026-11-09T12:00:00Z' })
  const card = boardModel(state, live).lanes[0].cards[0]
  expect(card).toMatchObject({
    removing: true,
    status: 'error',
    paused: false,
    needsYou: false,
    lastLine: 'Removal did not finish. Remove it again.'
  })
})

it('archived sessions leave board and attention but remain searchable', () => {
  const state = defaultState()
  addSession(state, 'archived', { archivedAt: now.toISOString(), status: 'error' })
  const requests = [request('archived')]
  const model = boardModel(state, { ...live, requests })
  expect(model.lanes.flatMap((lane) => lane.cards)).toEqual([])
  expect(model.needsYou).toEqual([])
  expect(projectAttention(state, requests, {}, 'project')).toBeNull()
  expect(paletteModel(state, model, 'archived')).toContainEqual(
    expect.objectContaining({
      kind: 'session',
      id: 'archived',
      label: `${t('palette.untitled')} · Claude · ${state.tasks[0].title} · ${t('palette.archived')}`,
      text: expect.objectContaining({ untitled: true })
    })
  )
})

it('paletteModel finds a chat by its name at a word start and ranks name hits first', () => {
  const state = defaultState()
  addSession(state, 'by-agent', { agent: 'codex', lastActiveAt: '2026-11-08T12:00:00Z' })
  addSession(state, 'old-title', {
    name: 'Fix login redirect',
    lastActiveAt: '2026-11-08T08:00:00Z'
  })
  addSession(state, 'new-title', { name: 'Login form', lastActiveAt: '2026-11-08T09:00:00Z' })
  state.tasks.push(taskOf('login-task', { title: 'Login worktree' }))
  addSession(state, 'by-task', { taskId: 'login-task', lastActiveAt: '2026-11-08T11:00:00Z' })
  const board = boardModel(state, live)
  const sessionIds = (query: string): string[] =>
    paletteModel(state, board, query)
      .filter((row) => row.kind === 'session')
      .map((row) => row.id)
  expect(sessionIds('login')).toEqual(['new-title', 'old-title', 'by-task'])
  expect(sessionIds('redirect FIX')).toEqual(['old-title'])
  expect(sessionIds('codex')).toEqual(['by-agent'])
  expect(sessionIds('ogin')).toEqual([])
  expect(paletteModel(state, board, 'board').some((row) => row.kind === 'project')).toBe(false)
})

it('paletteModel marks the typed word starts in a chat title and its agent and worktree', () => {
  const state = defaultState()
  addSession(state, 'titled', { name: 'AI summaries email', agent: 'codex' })
  const [row] = paletteModel(state, boardModel(state, live), 'ai cod').filter(
    (row) => row.kind === 'session'
  )
  const marked = (segments: { text: string; match: boolean }[] | undefined): string[] =>
    (segments ?? []).filter((segment) => segment.match).map((segment) => segment.text)
  expect(row.label).toBe(`AI summaries email · Codex · ${state.tasks[0].title}`)
  expect(marked(row.text?.title)).toEqual(['AI'])
  expect(marked(row.text?.detail)).toEqual(['Cod'])
  expect(row.text).toMatchObject({ untitled: false })
})

it('paletteModel ignores default names unless the author typed one', () => {
  const state = defaultState()
  addSession(state, 'default', { name: 'New session 2', lastActiveAt: '2026-11-08T12:00:00Z' })
  addSession(state, 'named', { name: 'New plan', lastActiveAt: '2026-11-08T08:00:00Z' })
  const rows = paletteModel(state, boardModel(state, live), 'new').filter(
    (row) => row.kind === 'session'
  )
  expect(rows.map((row) => row.id)).toEqual(['named'])
  state.sessions[0].nameSetByHand = true
  const renamed = paletteModel(state, boardModel(state, live), 'new').filter(
    (row) => row.kind === 'session'
  )
  expect(renamed.map((row) => row.id)).toEqual(['default', 'named'])
})

it('mostUrgentSession follows beacon priority and board order; idle and queued alone return null', () => {
  const state = defaultState()
  addSession(state, 'error', { status: 'error' })
  addSession(state, 'request')
  addSession(state, 'request2')
  addSession(state, 'paused', { pausedUntil: '2026-11-09T00:00:00Z' })
  addSession(state, 'done', { unread: true })
  addSession(state, 'working', { status: 'running' })
  addSession(state, 'idle')
  addSession(state, 'queued', { status: 'queued' })
  const model = boardModel(state, { ...live, requests: [request('request'), request('request2')] })
  expect(mostUrgentSession(model)).toBe('request')
  model.needsYou = model.needsYou.filter((row) => !row.requestId)
  expect(mostUrgentSession(model)).toBe('error')
  model.needsYou = []
  expect(mostUrgentSession(model)).toBe('paused')
  for (const id of ['paused', 'done', 'working']) {
    for (const lane of model.lanes) lane.cards = lane.cards.filter((card) => card.sessionId !== id)
    expect(mostUrgentSession(model)).toBe(
      id === 'paused' ? 'done' : id === 'done' ? 'working' : null
    )
  }
})

it('indexes projects and spaces once per build across tasks and sessions', () => {
  const state = defaultState()
  for (const id of ['a', 'b', 'c']) addSession(state, id)
  const requests = [request('a'), request('b'), request('c')]
  const scans = [vi.spyOn(state.projects, 'find'), vi.spyOn(state.spaces, 'find')]
  const model = boardModel(state, { ...live, requests })
  expect(model.lanes.flatMap((lane) => lane.cards.map((card) => card.sessionId)).sort()).toEqual([
    'a',
    'b',
    'c'
  ])
  expect(model.needsYou.map((row) => row.sessionId)).toEqual(['a', 'b', 'c'])
  for (const scan of scans) expect(scan.mock.calls.length).toBeLessThanOrEqual(1)
})

it('space attention combines projects, preferring requests and ignoring archived sessions', () => {
  const state = defaultState()
  addSession(state, 'failed', { status: 'error' })
  addSession(state, 'asking')
  state.projects.push({ ...state.projects[0], id: 'second' })
  state.tasks = state.tasks.map((task) =>
    task.id === 'asking' ? { ...task, projectId: 'second' } : task
  )
  const spaceId = state.spaces[0].id
  expect(spaceAttention(state, [request('asking')], {}, spaceId, {})).toBe('waiting')
  expect(spaceAttention(state, [], {}, spaceId, {})).toBe('error')
  expect(spaceAttention(state, [request('asking')], {}, 'other', {})).toBeNull()
  state.sessions.forEach((session) => {
    session.archivedAt = now.toISOString()
  })
  expect(spaceAttention(state, [request('asking')], {}, spaceId, {})).toBeNull()
})

it('keeps the unanswered item in Needs you while the session works on another task', () => {
  const state = defaultState()
  const session = addSession(state, 'waiting', {
    status: 'running',
    operatorWait: { count: 0, reason: 'Choose blue or green', signalled: true }
  })
  const model = boardModel(state, live)
  expect(model.needsYou).toEqual([
    {
      kind: 'question',
      space: expect.any(Object),
      sessionId: session.id,
      requestId: null,
      questionRef: 'wait',
      title: 'Choose blue or green',
      since: session.lastActiveAt
    }
  ])
  expect(model.lanes[0].cards[0]).toMatchObject({
    status: 'running',
    needsYou: true,
    lastLine: 'Choose blue or green'
  })
  expect(projectAttention(state, [], {}, state.projects[0].id)).toBe('waiting')
  expect(spaceAttention(state, [], {}, state.spaces[0].id, {})).toBe('waiting')
  delete session.operatorWait
  expect(boardModel(state, live).needsYou).toEqual([])
})

function generatedReplies(question: string, loading = false): QuickReplyState {
  return { id: 'q', question, replies: [], kind: 'generated', loading }
}

it('a generated text question shows in Needs you with its question, until its replies are gone', () => {
  const state = defaultState()
  addSession(state, 'asking')
  const quickReplies = { asking: generatedReplies('Which colour?') }
  const asked = boardModel(state, { ...live, quickReplies })
  expect(asked.needsYou).toMatchObject([
    { kind: 'question', sessionId: 'asking', questionRef: 'reply/q', title: 'Which colour?' }
  ])
  expect(asked.lanes[0]?.cards[0]).toMatchObject({ needsYou: true, lastLine: 'Which colour?' })
  expect(sessionNeedsYou(state.sessions[0] as Session, [], quickReplies)).toBe(true)
  expect(projectAttention(state, [], quickReplies, 'project')).toBe('waiting')
  expect(spaceAttention(state, [], quickReplies, state.spaces[0].id, {})).toBe('waiting')
  expect(
    sessionMark(state.sessions[0] as Session, state.sessions, { ...live, quickReplies }).needsYou
  ).toBe(true)
  expect(boardModel(state, live).needsYou).toEqual([])
  expect(projectAttention(state, [], {}, 'project')).toBeNull()
})

it('replies still being prepared add no Needs you row; a native question does', () => {
  const state = defaultState()
  addSession(state, 'asking')
  const preparing = { asking: generatedReplies('Which colour?', true) }
  expect(boardModel(state, { ...live, quickReplies: preparing }).needsYou).toEqual([])
  const native: Record<string, QuickReplyState> = {
    asking: {
      id: 'q',
      question: 'Which colour?',
      replies: [],
      kind: 'native',
      loading: false,
      multiple: false,
      secret: false
    }
  }
  expect(boardModel(state, { ...live, quickReplies: native }).needsYou).toMatchObject([
    { kind: 'question', sessionId: 'asking', title: 'Which colour?' }
  ])
  expect(sessionNeedsYou(state.sessions[0] as Session, [], native)).toBe(true)
})

it('a bulk reply reaches live sessions and says why it skips the rest', () => {
  const state = defaultState()
  addSession(state, 'plain', { name: 'Plain' })
  addSession(state, 'removing', { name: 'Going', removing: true })
  addSession(state, 'check', {
    name: 'Check',
    checker: { chain: 'c', item: 'i', step: 's', reminders: 0 }
  })
  addSession(state, 'planner', { name: 'Planner', planner: true })
  addSession(state, 'archived', { name: 'Old', archivedAt: '2026-11-01T00:00:00.000Z' })
  addSession(state, 'home', { name: 'Conversation', taskId: 'home-task' })
  state.tasks.push(taskOf('home-task', { orchestratorHome: true }))
  addSession(state, 'builder', { name: 'Builder', taskId: 'build-task' })
  state.tasks.push(taskOf('build-task', { builderSessionId: 'builder' }))
  const ids = ['plain', 'removing', 'check', 'planner', 'archived', 'home', 'builder', 'missing']

  const { eligible, ineligible } = bulkTargets(state, live, [...ids, 'plain'])

  expect(eligible).toEqual([
    { sessionId: 'plain', name: 'Plain', worktree: 'plain', answers: false }
  ])
  expect(ineligible).toEqual([
    { sessionId: 'removing', name: 'Going', reason: 'removing' },
    { sessionId: 'check', name: 'Check', reason: 'checker' },
    { sessionId: 'planner', name: 'Planner', reason: 'led' },
    { sessionId: 'archived', name: 'Old', reason: 'gone' },
    { sessionId: 'home', name: 'Conversation', reason: 'led' },
    { sessionId: 'builder', name: 'Builder', reason: 'led' },
    { sessionId: 'missing', name: '', reason: 'gone' }
  ])
})

it('a bulk reply marks a session waiting on a question as taking the text as its answer', () => {
  const state = defaultState()
  addSession(state, 'asking')
  addSession(state, 'operator', { operatorWait: { count: 1, reason: 'Sign in', signalled: false } })
  addSession(state, 'offered')
  addSession(state, 'loading')
  const quickReplies: Record<string, QuickReplyState> = {
    asking: {
      id: 'q',
      question: 'Which colour?',
      replies: [],
      kind: 'native',
      loading: false,
      multiple: false,
      secret: false
    },
    offered: {
      id: 'g',
      question: 'Want me to continue?',
      replies: [],
      kind: 'generated',
      loading: false
    },
    loading: { id: 'l', question: 'Wait', replies: [], kind: 'generated', loading: true }
  }

  const { eligible } = bulkTargets(state, { quickReplies }, [
    'asking',
    'operator',
    'offered',
    'loading'
  ])

  expect(eligible.map(({ sessionId, answers }) => [sessionId, answers])).toEqual([
    ['asking', true],
    ['operator', true],
    ['offered', false],
    ['loading', false]
  ])
})

it('a reply recipient shows its session state, or the error glyph once a send missed it', () => {
  const state = defaultState()
  const running = addSession(state, 'running', { status: 'running' })
  expect(recipientGlyph(running, state.sessions, live, false)).toBe('running')
  expect(recipientGlyph(running, state.sessions, live, true)).toBe('error')
  expect(recipientGlyph(undefined, state.sessions, live, false)).toBe('idle')
})
