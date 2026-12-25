import { expect, it } from 'vitest'
import { defaultState } from '../../src/main/store'
import { addProject, createSpace } from '../../src/main/spaces'
import {
  backdropColor,
  currentSpace,
  sessionAfterRemoval,
  spaceSwitchTarget
} from '../../src/renderer/src/space-navigation'
import type { AppState, Space } from '../../src/shared/types'
import { sessionOf, taskOf } from '../fixtures/session'

function setup(): {
  state: ReturnType<typeof defaultState>
  space: ReturnType<typeof createSpace>
} {
  const state = defaultState()
  const space = createSpace(state, 'Work')
  const project = addProject(state, '/work', space.id)
  state.tasks = [taskOf('task', { projectId: project.id })]
  state.sessions = [
    sessionOf('idle', { taskId: 'task', lastActiveAt: '2099-01-01' }),
    sessionOf('error', { taskId: 'task', status: 'error' })
  ]
  return { state, space }
}

it('resolves the session owner, remembered space, then the first ordered space', () => {
  const { state, space } = setup()
  expect(currentSpace(state, state.spaces[0].id, 'idle')).toBe(space)
  expect(currentSpace(state, space.id, null)).toBe(space)
  space.sidebarOrder = 0
  expect(currentSpace(state, 'deleted', null)).toBe(space)
  expect(currentSpace({ ...state, spaces: [] }, null, null)).toBeNull()
})

it('tints sessions and scoped settings but keeps global surfaces neutral', () => {
  const { state, space } = setup()
  const view = {
    emptySpaceId: null,
    selectedSessionId: 'idle',
    settingsView: null,
    settingsSpaceId: null,
    settingsProjectId: null
  }
  expect(backdropColor(state, view)).toBe(space.color)
  expect(backdropColor(state, { ...view, selectedSessionId: null })).toBeNull()
  expect(backdropColor(state, { ...view, selectedSessionId: null, emptySpaceId: space.id })).toBe(
    space.color
  )
  for (const settingsView of ['general', 'config', 'changelog', 'shortcuts'] as const) {
    expect(backdropColor(state, { ...view, settingsView })).toBeNull()
  }
  expect(
    backdropColor(state, { ...view, settingsView: 'general', settingsSpaceId: space.id })
  ).toBe(space.color)
  expect(
    backdropColor(state, {
      ...view,
      settingsView: 'general',
      settingsProjectId: state.projects[0].id
    })
  ).toBe(space.color)
  expect(
    backdropColor(state, { ...view, settingsView: 'config', settingsSpaceId: space.id })
  ).toBeNull()
})

it('switches to remembered sessions before urgency and skips unavailable history', () => {
  const { state, space } = setup()
  expect(
    spaceSwitchTarget(state, ['idle'], space.id, {
      requests: [],
      quickReplies: {},
      lastLine: {},
      background: {},
      orchestrators: {}
    })
  ).toBe('idle')
  expect(
    spaceSwitchTarget(state, [], space.id, {
      requests: [],
      quickReplies: {},
      lastLine: {},
      background: {},
      orchestrators: {}
    })
  ).toBe('error')
  state.sessions[0].archivedAt = '2026-01-01'
  expect(
    spaceSwitchTarget(state, ['idle'], space.id, {
      requests: [],
      quickReplies: {},
      lastLine: {},
      background: {},
      orchestrators: {}
    })
  ).toBe('error')
  state.sessions[1].removing = true
  expect(
    spaceSwitchTarget(state, [], space.id, {
      requests: [],
      quickReplies: {},
      lastLine: {},
      background: {},
      orchestrators: {}
    })
  ).toBeNull()
})

it('opens an idle session when there is no urgent session and Board only for an empty space', () => {
  const { state, space } = setup()
  state.sessions = state.sessions.slice(0, 1)
  expect(
    spaceSwitchTarget(state, [], space.id, {
      requests: [],
      quickReplies: {},
      lastLine: {},
      background: {},
      orchestrators: {}
    })
  ).toBe('idle')
  expect(
    spaceSwitchTarget(state, [], state.spaces[0].id, {
      requests: [],
      quickReplies: {},
      lastLine: {},
      background: {},
      orchestrators: {}
    })
  ).toBeNull()
})

it('prefers a waiting request over an error and ignores other spaces', () => {
  const { state, space } = setup()
  const request = {
    type: 'permission-request' as const,
    askedAt: '2026-01-01T00:00:00.000Z',
    toolKind: null,
    acpSessionId: 'root',
    sessionId: 'idle',
    requestId: 'request',
    title: 'Permission',
    options: []
  }
  expect(
    spaceSwitchTarget(state, [], space.id, {
      requests: [request],
      quickReplies: {},
      lastLine: {},
      background: {},
      orchestrators: {}
    })
  ).toBe('idle')
  expect(
    spaceSwitchTarget(state, [], state.spaces[0].id, {
      requests: [request],
      quickReplies: {},
      lastLine: {},
      background: {},
      orchestrators: {}
    })
  ).toBeNull()
  expect(
    spaceSwitchTarget(state, [], 'deleted', {
      requests: [request],
      quickReplies: {},
      lastLine: {},
      background: {},
      orchestrators: {}
    })
  ).toBeNull()
})

function spaceWithSessions(): { previous: AppState; space: Space } {
  const previous = defaultState()
  const space = createSpace(previous, 'Work')
  const project = addProject(previous, '/work', space.id)
  const other = addProject(previous, '/other', previous.spaces[0].id)
  previous.tasks = [
    taskOf('orchestrator', { projectId: project.id }),
    taskOf('worktree', { projectId: project.id }),
    taskOf('recent', { projectId: project.id }),
    taskOf('elsewhere', { projectId: other.id })
  ]
  previous.sessions = [
    sessionOf('orchestrator', { lastActiveAt: '2026-01-01' }),
    sessionOf('worktree', { lastActiveAt: '2026-01-03' }),
    sessionOf('recent', { lastActiveAt: '2026-01-02' }),
    sessionOf('elsewhere', { lastActiveAt: '2026-01-04' })
  ]
  return { previous, space }
}

function without(
  state: AppState,
  removed: (id: string) => boolean,
  openedSessions: string[]
): AppState {
  return {
    ...state,
    settings: { ...state.settings, openedSessions },
    tasks: state.tasks.filter(({ id }) => !removed(id)),
    sessions: state.sessions.filter(({ id }) => !removed(id))
  }
}

it('after a removal opens the session viewed before it in the same space', () => {
  const { previous, space } = spaceWithSessions()
  const next = without(previous, (id) => id === 'worktree', ['elsewhere', 'orchestrator', 'recent'])
  expect(sessionAfterRemoval(previous, next, 'worktree')).toEqual({
    spaceId: space.id,
    sessionId: 'orchestrator'
  })
})

it("after a removal with nothing viewed before opens the space's live session", () => {
  const { previous, space } = spaceWithSessions()
  const next = without(previous, (id) => id === 'worktree', ['elsewhere'])
  expect(sessionAfterRemoval(previous, next, 'worktree')).toEqual({
    spaceId: space.id,
    sessionId: 'recent'
  })
})

it("after removing the space's last live session keeps its empty space", () => {
  const { previous, space } = spaceWithSessions()
  const next = without(previous, (id) => id !== 'elsewhere', ['elsewhere'])
  expect(sessionAfterRemoval(previous, next, 'worktree')).toEqual({
    spaceId: space.id,
    sessionId: null
  })
})

it("after removing the session's whole space has no space to keep", () => {
  const { previous, space } = spaceWithSessions()
  const next = {
    ...without(previous, (id) => id !== 'elsewhere', ['orchestrator']),
    spaces: previous.spaces.filter(({ id }) => id !== space.id)
  }
  expect(sessionAfterRemoval(previous, next, 'worktree')).toBeNull()
})
