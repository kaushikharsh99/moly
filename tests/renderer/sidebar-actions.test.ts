// @vitest-environment jsdom
import { sessionOf, taskOf } from '../fixtures/session'
import { act, createElement } from 'react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { defaultState } from '../../src/main/store'
import type { Settings } from '../../src/shared/types'
import App from '../../src/renderer/src/App'
import { Sidebar } from '../../src/renderer/src/components/Sidebar'
import {
  apply,
  closeNewTask,
  isBoardSelected,
  selectSpace,
  useMoly
} from '../../src/renderer/src/store'
import { t } from '../../src/renderer/src/strings/t'
import {
  render,
  button,
  click,
  change,
  get,
  mockMoly,
  stubResizeObserver,
  stubScrollIntoView
} from '../fixtures/dom'

beforeEach(() => {
  mockMoly({
    updateSettings: vi.fn(async (patch: Pick<Settings, 'expandedPreviousSessions'>) => {
      const state = useMoly.getState().state
      if (state)
        apply({ type: 'state', state: { ...state, settings: { ...state.settings, ...patch } } })
    })
  })
  stubResizeObserver()
  stubScrollIntoView()
})

const initial = useMoly.getState()
const state = defaultState()
state.projects = ['first', 'second'].map((id) => ({
  id,
  spaceId: state.spaces[0].id,
  name: id,
  slug: id,
  repoPath: `/work/${id}`,
  secrets: [],
  overrides: {}
}))
// The sidebar lists projects for a space; on the Board it shows the Board menu instead.
beforeEach(() => useMoly.setState({ ...initial, emptySpaceId: state.spaces[0].id }, true))
afterEach(() => vi.restoreAllMocks())

it.each([1, 2])('opens New worktree from an empty space with %i projects', async (count) => {
  const next = structuredClone(state)
  const spaceId = next.spaces[0].id
  next.projects = next.projects.slice(0, count)
  next.spaces.unshift({ ...next.spaces[0], id: 'elsewhere', name: 'Elsewhere' })
  next.projects.unshift({ ...next.projects[0], id: 'foreign', spaceId: 'elsewhere' })
  const getTaskBase = vi.fn().mockResolvedValue('main')
  mockMoly({ ...window.moly, getTaskBase })
  useMoly.setState({ state: next })
  selectSpace(spaceId)
  const { container } = render(createElement(App))
  const main = get(container, 'main')
  expect(main.textContent).toContain(t('space.noLiveSessions'))
  const header = get(container, 'header')
  expect(get(header, 'h1').textContent).toBe(next.spaces[1].name)
  expect(header.textContent).not.toContain(t('boardMenu.now'))
  await click(button(main, t('board.newTask')))
  const dialog = get(container, 'dialog')
  expect(dialog.open).toBe(true)
  expect(dialog.textContent).toContain(t('newTask.title'))
  expect(getTaskBase).toHaveBeenCalledWith('first')
  const picker = get(dialog, 'select')
  expect([...picker.options].map((option) => option.value)).toEqual(
    ['first', 'second'].slice(0, count)
  )
  if (count === 2) {
    expect(picker.value).toBe('first')
    await change(picker, 'second')
    expect(getTaskBase).toHaveBeenLastCalledWith('second')
  }
})

it('keeps the empty state without New worktree when the space has no projects', () => {
  const next = structuredClone(state)
  next.spaces.push({ ...next.spaces[0], id: 'empty', name: 'Empty' })
  useMoly.setState({ state: next })
  selectSpace('empty')
  const { container } = render(createElement(App))
  const main = get(container, 'main')
  expect(main.textContent).toContain(t('space.noLiveSessions'))
  expect(main.querySelector('button')).toBeNull()
  expect(container.querySelector('dialog')).toBeNull()
})

it('keeps collapsed settings below and outside the flexible scrolling project list', () => {
  const next = structuredClone(state)
  next.settings.sidebarCollapsed = true
  const { container } = render(createElement(Sidebar, { state: next }))
  const footer = button(container, t('settings.title')).parentElement
  const list = button(container, 'first').closest('.overflow-y-auto')
  expect(list).not.toBeNull()
  expect(list?.classList.contains('min-h-0')).toBe(true)
  expect(list?.classList.contains('flex-1')).toBe(true)
  expect(footer).toBe(list?.nextElementSibling)
  for (const label of [t('config.title'), t('settings.title')]) {
    expect(footer?.contains(button(container, label))).toBe(true)
    expect(button(container, label).closest('.overflow-y-auto')).toBeNull()
  }
})

it('keeps the expanded settings footer outside the project scroller', () => {
  const { container } = render(createElement(Sidebar, { state }))
  const footer = button(container, t('settings.title')).parentElement
  const list = button(container, 'first').closest('.overflow-y-auto')
  expect(footer?.parentElement).toBe(list?.parentElement)
  expect(list?.contains(footer)).toBe(false)
  expect(footer?.closest('.overflow-y-auto')).toBeNull()
})

it.each(state.projects)(
  'opens New task in $name from its row and from its plus',
  async (project) => {
    const { container } = render(createElement(Sidebar, { state }))
    for (const label of [project.name, t('sidebar.addTask', { project: project.name })]) {
      act(() => closeNewTask())
      await click(button(container, label))
      expect(useMoly.getState().newTask).toEqual({ projectId: project.id })
    }
  }
)

it.each(['idle', 'running', 'error'] as const)(
  'a %s session offers Archive and Remove…, disabled during a turn',
  async (status) => {
    const next = structuredClone(state)
    next.tasks = [taskOf('task', { projectId: 'first' })]
    next.sessions = [sessionOf('s', { taskId: 'task', status })]
    useMoly.setState({ state: next })
    const { container } = render(createElement(Sidebar, { state: next }))
    await click(button(container, 'Menu for New session'))
    const remove = button(container, 'Remove…')
    expect(remove.disabled).toBe(status === 'running')
    expect(button(container, 'Archive').disabled).toBe(status === 'running')
    expect(container.querySelector('[role="separator"]')).not.toBeNull()
    expect(container.querySelectorAll('[role="menuitem"]')).toHaveLength(2)
    if (status !== 'running') {
      await click(remove)
      expect(container.querySelector('dialog')?.getAttribute('aria-label')).toBe(
        'Remove this session?'
      )
    }
  }
)
it('a previous session offers Remove… and an unfinished removal shows its error', async () => {
  const next = structuredClone(state)
  next.tasks = [taskOf('task', { projectId: 'first' })]
  next.sessions = [
    sessionOf('s', { taskId: 'task' }),
    sessionOf('old', { taskId: 'task', supersededBy: 's', removing: true, status: 'error' })
  ]
  useMoly.setState({ state: next, selectedSessionId: 'old', errors: { old: 'Deletion failed' } })
  const { container } = render(createElement(Sidebar, { state: next }))
  const row = button(container, t('compact.openHistory', { agent: 'Claude' })).closest('li')
  expect(row?.title).toContain('Removal did not finish. Remove it again.')
  expect(row?.title).toContain('Deletion failed')
  if (!row) throw new Error('Missing previous session')
  await click(button(row, 'Menu for New session'))
  expect(button(row, 'Remove…').disabled).toBe(false)
  expect(row.querySelectorAll('[role=menuitem]')).toHaveLength(1)
  expect(row.querySelector('[role=separator]')).toBeNull()
})

it('a removal in flight shows Removing instead of unfinished', () => {
  const next = structuredClone(state)
  next.tasks = [taskOf('task', { projectId: 'first' })]
  next.sessions = [sessionOf('s', { taskId: 'task', removing: true })]
  useMoly.setState({ state: next })
  const { container } = render(createElement(Sidebar, { state: next }))
  const row = button(container, t('board.openSession', { agent: 'Claude' })).closest('li')
  expect(row?.title).toBe(t('remove.removing'))
})

it('right-click opens Archive and archived sessions have a collapsed group with Restore and Remove', async () => {
  const next = structuredClone(state)
  next.tasks = [taskOf('task', { projectId: 'first' })]
  next.sessions = [sessionOf('s', { taskId: 'task' })]
  const archiveSession = vi.fn().mockResolvedValue(undefined)
  const restoreSession = vi.fn().mockResolvedValue(undefined)
  mockMoly({ ...window.moly, archiveSession, restoreSession })
  useMoly.setState({ state: next })
  const { container, rerender } = render(createElement(Sidebar, { state: next }))
  const row = button(container, t('board.openSession', { agent: 'Claude' })).closest('li')
  if (!row) throw new Error('Missing row')
  act(() => {
    row.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }))
  })
  await click(button(container, 'Archive'))
  expect(archiveSession).toHaveBeenCalledWith('s')
  next.sessions[0].archivedAt = '2026-11-10T12:00:00Z'
  rerender(createElement(Sidebar, { state: next }))
  const group = button(container, 'Archived sessions · 1')
  expect(group.getAttribute('aria-expanded')).toBe('false')
  expect(container.textContent).not.toContain('Restore')
  await click(group)
  const restore = button(container, 'Restore')
  expect(container.textContent).toContain('Archived')
  expect(container.textContent).not.toContain('Archived ·')
  expect(restore.classList.contains('btn')).toBe(true)
  expect(restore.classList.contains('opacity-0')).toBe(true)
  expect(restore.classList.contains('group-hover:opacity-100')).toBe(true)
  const archivedRow = restore.closest('li')
  if (!archivedRow) throw new Error('Missing archived row')
  expect(archivedRow.classList.contains('text-muted')).toBe(false)
  expect(
    archivedRow.querySelector('span.truncate')?.parentElement?.classList.contains('text-muted')
  ).toBe(true)
  expect(
    button(archivedRow, 'Menu for New session').parentElement?.classList.contains(
      '[&>button]:hidden'
    )
  ).toBe(true)
  await click(restore)
  expect(restoreSession).toHaveBeenCalledWith('s')
  act(() => {
    archivedRow.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }))
  })
  await click(button(container, 'Remove…'))
  expect(container.querySelector('dialog')?.getAttribute('aria-label')).toBe('Remove this session?')
})

it('restoring returns a session to its original position under its own task', async () => {
  const next = structuredClone(state)
  next.tasks = [taskOf('one', { projectId: 'first' }), taskOf('two', { projectId: 'first' })]
  next.sessions = [
    sessionOf('a', { taskId: 'one', agent: 'claude' }),
    sessionOf('b', { taskId: 'one', agent: 'codex', archivedAt: '2026-11-10T12:00:00Z' }),
    sessionOf('c', { taskId: 'two', archivedAt: '2026-11-10T12:00:00Z' })
  ]
  useMoly.setState({ state: next })
  const { container, rerender } = render(createElement(Sidebar, { state: next }))
  expect(
    [...container.querySelectorAll('button')].filter(
      (button) => button.textContent === 'Archived sessions · 1'
    )
  ).toHaveLength(2)
  next.sessions[1].archivedAt = null
  rerender(createElement(Sidebar, { state: next }))
  const active = [...container.querySelectorAll('.side-row button.row-open.rounded-md')].map(
    (button) => button.getAttribute('aria-label')
  )
  expect(active).toEqual([
    'first',
    t('orchestrator.title'),
    'one',
    t('board.openSession', { agent: 'Claude' }),
    t('board.openSession', { agent: 'Codex' }),
    'two',
    'second',
    t('orchestrator.title')
  ])
  expect(button(container, 'Archived sessions · 1').getAttribute('aria-expanded')).toBe('false')
})

it.each([null, 's', 'old'])(
  'archived successors keep history reachable with selection %s',
  async (selectedSessionId) => {
    const next = structuredClone(state)
    next.tasks = [taskOf('task', { projectId: 'first' })]
    next.sessions = [
      sessionOf('s', { taskId: 'task', archivedAt: '2026-11-10T12:00:00Z' }),
      sessionOf('old', { taskId: 'task', supersededBy: 's' })
    ]
    useMoly.setState({ state: next, selectedSessionId })
    const { container } = render(createElement(Sidebar, { state: next }))
    const group = button(container, t('sidebar.previousSessions', { count: 2 }))
    expect(group.getAttribute('aria-expanded')).toBe(selectedSessionId ? 'true' : 'false')
    if (!selectedSessionId) await click(group)
    const rows = [...container.querySelectorAll('li.side-row')]
    expect(rows).toHaveLength(2)
    expect(rows[0].querySelector('button.row-open')?.getAttribute('aria-label')).toBe(
      t('board.openSession', { agent: 'Claude' })
    )
    expect(rows[1].querySelector('button.row-open')?.getAttribute('aria-label')).toBe(
      t('compact.openHistory', { agent: 'Claude' })
    )
  }
)

it('shows the agent as its logo beside the session name', () => {
  const next = structuredClone(state)
  next.tasks = [taskOf('task', { projectId: 'first' })]
  next.sessions = [sessionOf('s', { taskId: 'task', name: 'Fix login' })]
  useMoly.setState({ state: next })
  const { container } = render(createElement(Sidebar, { state: next }))
  const row = button(container, t('board.openSession', { agent: 'Claude' })).closest('li')
  expect(row?.textContent).toBe('Fix login')
  expect(row?.querySelector('.agent-logo')?.getAttribute('aria-label')).toBe('Claude')
  expect(button(container, t('sidebar.sessionMenu', { name: 'Fix login' }))).toBeDefined()
  expect(row?.querySelector('.z-\\[1\\]:not(.absolute)')).toBeNull()
})

it('the space menu offers Delete space…, which opens the delete dialog for that space', async () => {
  const next = structuredClone(state)
  next.spaces.push({ ...structuredClone(next.spaces[0]), id: 'work', name: 'Work', slug: 'work' })
  const deletionPreview = vi.fn(async () => ({ losses: [], missingRepos: [], fingerprint: 'seen' }))
  mockMoly({ deletionPreview })
  useMoly.setState({ state: next })
  const { container } = render(createElement(Sidebar, { state: next }))
  await click(button(container, 'Work'))
  act(() => useMoly.setState({ settingsView: 'general' }))
  await click(button(container, t('space.menu', { name: 'Work' })))
  await click(button(container, t('delete.spaceButton')))
  expect(deletionPreview).toHaveBeenCalledWith({ kind: 'space', id: 'work' })
  expect(container.querySelector('dialog')).not.toBeNull()
})

it('a click on the open session’s name renames it; another session’s row opens that session', async () => {
  const next = structuredClone(state)
  next.tasks = [taskOf('task', { projectId: 'first' })]
  next.sessions = [
    sessionOf('open', { taskId: 'task', name: 'Open one' }),
    sessionOf('other', { taskId: 'task', name: 'Other one' })
  ]
  mockMoly({ openSession: vi.fn(async () => []), getOptions: vi.fn(async () => []) })
  useMoly.setState({ state: next, selectedSessionId: 'open' })
  const { container } = render(createElement(Sidebar, { state: next }))
  await click(button(container, 'Open one'))
  expect(container.querySelector('input')?.value).toBe('Open one')
  const otherRow = [...container.querySelectorAll('li')].findLast((li) =>
    li.textContent?.includes('Other one')
  )
  expect(otherRow?.querySelector('button.session-name')).toBeNull()
  const open = otherRow?.querySelector<HTMLButtonElement>('button.row-open')
  if (!open) throw new Error('Missing row')
  await click(open)
  expect(useMoly.getState().selectedSessionId).toBe('other')
})

it('an idle session shows no status mark; a running one does', () => {
  const next = structuredClone(state)
  next.tasks = [taskOf('task', { projectId: 'first' })]
  next.sessions = [
    sessionOf('idle', { taskId: 'task', name: 'Quiet' }),
    sessionOf('busy', { taskId: 'task', name: 'Busy', status: 'running' })
  ]
  useMoly.setState({ state: next })
  const { container } = render(createElement(Sidebar, { state: next }))
  const mark = (name: string): string | null | undefined =>
    [...container.querySelectorAll('li')]
      .findLast((li) => li.textContent?.includes(name))
      ?.querySelector('svg[role=img]')
      ?.getAttribute('aria-label')
  expect(mark('Quiet')).toBeUndefined()
  expect(mark('Busy')).toBe(t('status.running'))
})

it('space clicks reopen the last session', async () => {
  const next = structuredClone(state)
  next.spaces.push({ ...next.spaces[0], id: 'other', name: 'Other' })
  next.tasks = [taskOf('task', { projectId: 'first' })]
  next.sessions = [sessionOf('s', { taskId: 'task' })]
  mockMoly({
    openSession: async () => {},
    getOptions: async () => [],
    getSessionIdentity: async () => null
  })
  next.settings.openedSessions = ['s']
  useMoly.setState({ state: next, settingsView: 'general' })
  const { container } = render(createElement(Sidebar, { state: next }))
  await click(button(container, next.spaces[0].name))
  expect(useMoly.getState()).toMatchObject({ selectedSessionId: 's', settingsView: null })
})

it('clicking a task row opens its last opened session', async () => {
  const next = structuredClone(state)
  next.tasks = [taskOf('task', { projectId: 'first' })]
  next.sessions = [sessionOf('first', { taskId: 'task' }), sessionOf('last', { taskId: 'task' })]
  mockMoly({
    openSession: async () => {},
    getOptions: async () => [],
    getSessionIdentity: async () => null
  })
  next.settings.openedSessions = ['last']
  useMoly.setState({ state: next })
  const { container } = render(createElement(Sidebar, { state: next }))
  await click(button(container, 'task'))
  expect(useMoly.getState().selectedSessionId).toBe('last')
})

it('puts one newest-first archived sessions fold after all live sessions of the task', async () => {
  const next = structuredClone(state)
  next.tasks = [taskOf('task', { projectId: 'first' })]
  next.sessions = [
    sessionOf('oldest', {
      taskId: 'task',
      name: 'Oldest',
      supersededBy: 'middle',
      createdAt: '2026-01-01',
      sidebarOrder: 0
    }),
    sessionOf('live', { taskId: 'task', name: 'Main orchestrator', createdAt: '2026-03-01' }),
    sessionOf('middle', {
      taskId: 'task',
      name: 'Middle',
      supersededBy: 'live',
      createdAt: '2026-02-01'
    }),
    sessionOf('other', { taskId: 'task', name: 'Other worker', createdAt: '2026-04-01' }),
    sessionOf('handoff', {
      taskId: 'task',
      name: 'Handoff',
      supersededBy: 'other',
      createdAt: '2026-03-01'
    }),
    sessionOf('archive', {
      taskId: 'task',
      name: 'Archive',
      archivedAt: '2026-05-01',
      createdAt: '2026-04-01'
    }),
    sessionOf('foreign', { taskId: 'elsewhere', supersededBy: 'live' })
  ]
  const openSession = vi.fn(async () => [])
  mockMoly({ ...window.moly, openSession, getOptions: async () => [] })
  useMoly.setState({ state: next })
  const { container } = render(createElement(Sidebar, { state: next }))
  const fold = button(container, 'Archived sessions · 4')
  expect(
    [...container.querySelectorAll('button')].filter((button) =>
      button.textContent?.startsWith('Archived sessions ·')
    )
  ).toHaveLength(1)
  expect(fold.closest('li')?.previousElementSibling?.textContent).toBe('Other worker')
  await click(fold)
  const rows = [...(fold.closest('li')?.querySelectorAll('li.side-row') ?? [])]
  expect(rows.map((row) => row.querySelector('.session-name, span.truncate')?.textContent)).toEqual(
    ['Archive', 'Handoff', 'Middle', 'Oldest']
  )
  expect(rows[0].textContent).toContain('Archived')
  const archivedLabel = [...rows[0].querySelectorAll('span')].find(
    (span) => span.textContent === 'Archived'
  )
  expect(archivedLabel?.classList.contains('flex-none')).toBe(true)
  for (const label of [archivedLabel, rows[1].querySelector('[title="Other worker"]')]) {
    expect(label?.classList.contains('group-hover:hidden')).toBe(true)
    expect(label?.classList.contains('group-focus-within:hidden')).toBe(true)
  }
  expect(rows[1].querySelector('[title="Other worker"]')?.classList.contains('max-w-[50%]')).toBe(
    true
  )
  expect(rows[1].querySelector('[title="Other worker"]')?.classList.contains('shrink-[2]')).toBe(
    true
  )
  expect(rows[1].textContent).toContain('→ Other worker')
  expect(rows[2].textContent).toContain('→ Main orchestrator')
  expect(rows[3].textContent).toContain('→ Middle')
  await click(button(rows[3], 'Open archived Claude session'))
  expect(openSession).toHaveBeenCalledWith('oldest')
  expect(useMoly.getState().selectedSessionId).toBe('oldest')
})

it('shows no archived sessions fold when the task has no past sessions', () => {
  const next = structuredClone(state)
  next.tasks = [taskOf('task', { projectId: 'first' })]
  next.sessions = [sessionOf('live', { taskId: 'task' })]
  useMoly.setState({ state: next })
  const { container } = render(createElement(Sidebar, { state: next }))
  expect(container.textContent).not.toContain('Archived sessions')
})

it('defaults closed and restores the saved fold state after a renderer restart', async () => {
  const next = structuredClone(state)
  next.tasks = [taskOf('task', { projectId: 'first' })]
  next.sessions = [sessionOf('old', { taskId: 'task', supersededBy: 'live' })]
  const updateSettings = window.moly.updateSettings
  useMoly.setState({ state: next })
  const view = render(createElement(Sidebar, { state: next }))
  expect(button(view.container, 'Archived sessions · 1').getAttribute('aria-expanded')).toBe(
    'false'
  )
  await click(button(view.container, 'Archived sessions · 1'))
  expect(updateSettings).toHaveBeenCalledWith({ expandedPreviousSessions: ['task'] })
  view.unmount()
  const saved = structuredClone(useMoly.getState().state)
  act(() => useMoly.setState({ ...initial, emptySpaceId: state.spaces[0].id, state: saved }, true))
  const reopened = render(createElement(Sidebar, { state: next }))
  expect(button(reopened.container, 'Archived sessions · 1').getAttribute('aria-expanded')).toBe(
    'true'
  )
  await click(button(reopened.container, 'Archived sessions · 1'))
  expect(updateSettings).toHaveBeenLastCalledWith({ expandedPreviousSessions: [] })
})

it('reports a failure to save the archived sessions fold', async () => {
  const next = structuredClone(state)
  next.tasks = [taskOf('task', { projectId: 'first' })]
  next.sessions = [sessionOf('old', { taskId: 'task', supersededBy: 'live' })]
  mockMoly({
    updateSettings: vi.fn(async () => {
      throw new Error('Could not save settings')
    })
  })
  useMoly.setState({ state: next })
  const { container } = render(createElement(Sidebar, { state: next }))
  await click(button(container, 'Archived sessions · 1'))
  expect(useMoly.getState().appError).toBe('Could not save settings')
  expect(button(container, 'Archived sessions · 1').getAttribute('aria-expanded')).toBe('false')
  expect(useMoly.getState().state?.settings.expandedPreviousSessions).toEqual([])
})

it('lets the operator collapse selected history and reopens only for a new past selection', async () => {
  const next = structuredClone(state)
  next.tasks = [taskOf('task', { projectId: 'first' })]
  next.sessions = [
    sessionOf('old', { taskId: 'task', supersededBy: 'live' }),
    sessionOf('older', { taskId: 'task', supersededBy: 'old' })
  ]
  useMoly.setState({ state: next, selectedSessionId: 'old' })
  const { container } = render(createElement(Sidebar, { state: next }))
  const fold = button(container, 'Archived sessions · 2')
  expect(fold.getAttribute('aria-expanded')).toBe('true')
  await click(fold)
  expect(fold.getAttribute('aria-expanded')).toBe('false')
  act(() => useMoly.setState({ selectedSessionId: 'older' }))
  expect(fold.getAttribute('aria-expanded')).toBe('true')
})

it('confirms clearing the fold and shows deletion tooltips and Restore for both kinds of previous session', async () => {
  const now = new Date(2026, 10, 14, 10).getTime()
  vi.spyOn(Date, 'now').mockReturnValue(now)
  const next = structuredClone(state)
  next.tasks = [taskOf('task', { projectId: 'first' })]
  next.sessions = [
    sessionOf('live', { taskId: 'task' }),
    sessionOf('archived', {
      taskId: 'task',
      archivedAt: new Date(now).toISOString(),
      deleteAfter: new Date(2026, 11, 7, 9).toISOString()
    }),
    sessionOf('replaced', {
      taskId: 'task',
      supersededBy: 'live',
      deleteAfter: new Date(2026, 10, 14, 18).toISOString()
    })
  ]
  const clearPreviousSessions = vi.fn(async () => {})
  const restoreSession = vi.fn(async () => {})
  mockMoly({ ...window.moly, clearPreviousSessions, restoreSession })
  useMoly.setState({ state: next })
  const { container } = render(createElement(Sidebar, { state: next }))
  const clear = button(container, 'Clear archived sessions')
  expect(clear.title).toBe('Clear archived sessions')
  expect(clear.className).toContain('group-hover/disclosure:opacity-100')
  const heading = button(container, 'Archived sessions · 2')
  expect(clear.parentElement).toBe(heading.parentElement)
  expect(heading.nextElementSibling).toBe(clear)
  expect(clear.parentElement?.tagName).toBe('DIV')
  expect(clear.parentElement?.querySelector('ul')).toBeNull()
  await click(clear)
  expect(container.querySelector('dialog')?.textContent).toContain(
    'Delete 2 archived sessions of this worktree? This cannot be undone.'
  )
  expect(clearPreviousSessions).not.toHaveBeenCalled()
  await click(button(container, t('common.cancel')))
  expect(clearPreviousSessions).not.toHaveBeenCalled()
  await click(clear)
  await click(button(container, t('sidebar.deletePrevious')))
  expect(clearPreviousSessions).toHaveBeenCalledWith('task')
  await click(button(container, 'Archived sessions · 2'))
  expect(container.querySelector('[title="Deleted in 23 days"]')).not.toBeNull()
  expect(container.querySelector('[title="Deleted today"]')).not.toBeNull()
  for (const id of ['archived', 'replaced']) {
    const row = container.querySelector(`[data-sidebar-id="${id}"]`)
    if (!row) throw new Error('Missing row')
    await click(button(row, 'Restore'))
    expect(restoreSession).toHaveBeenCalledWith(id)
  }
})

it('counts only removable archived sessions and uses singular deletion copy', async () => {
  vi.spyOn(Date, 'now').mockReturnValue(new Date(2026, 10, 14, 10).getTime())
  const next = structuredClone(state)
  next.tasks = [taskOf('task', { projectId: 'first' })]
  next.sessions = [
    sessionOf('previous', {
      taskId: 'task',
      archivedAt: '2026-11-14',
      deleteAfter: new Date(2026, 10, 15, 9).toISOString()
    }),
    sessionOf('removing', { taskId: 'task', archivedAt: '2026-11-14', removing: true })
  ]
  useMoly.setState({ state: next })
  const { container, rerender } = render(createElement(Sidebar, { state: next }))
  await click(button(container, 'Clear archived sessions'))
  expect(container.querySelector('dialog')?.getAttribute('aria-label')).toBe(
    'Delete archived sessions'
  )
  expect(container.querySelector('dialog')?.textContent).toContain(
    'Delete 1 archived session of this worktree? This cannot be undone.'
  )
  await click(button(container, t('common.cancel')))
  await click(button(container, 'Archived sessions · 2'))
  expect(container.querySelector('[title="Deleted in 1 day"]')).not.toBeNull()
  const removing = {
    ...next,
    sessions: next.sessions.map((session) => ({ ...session, removing: true }))
  }
  useMoly.setState({ state: removing })
  rerender(createElement(Sidebar, { state: removing }))
  expect(container.querySelector('[aria-label="Clear archived sessions"]')).toBeNull()
})

it.each([
  {
    name: 'opens the previous live session in the same space',
    opened: ['s', 'foreign', 'archived', 'previous', 'first'],
    remaining: true,
    selected: 's',
    expected: 'previous'
  },
  {
    name: 'opens the most recently active live session when there is no previous session',
    opened: ['s', 'foreign', 'archived'],
    remaining: true,
    selected: 's',
    expected: 'previous'
  },
  {
    name: 'shows the space empty screen when its last live session is archived',
    opened: ['s', 'foreign', 'archived'],
    remaining: false,
    selected: 's',
    expected: null
  },
  {
    name: 'leaves selection unchanged when archiving another session',
    opened: ['previous', 's'],
    remaining: true,
    selected: 'previous',
    expected: 'previous'
  }
])('$name', async ({ opened, remaining, selected, expected }) => {
  const next = structuredClone(state)
  const spaceId = next.spaces[0].id
  next.spaces.push({ ...next.spaces[0], id: 'elsewhere', name: 'Elsewhere' })
  next.projects.push({ ...next.projects[0], id: 'foreign-project', spaceId: 'elsewhere' })
  next.tasks = [
    taskOf('task', { projectId: 'first' }),
    taskOf('other-task', { projectId: 'second' }),
    taskOf('foreign-task', { projectId: 'foreign-project' })
  ]
  next.sessions = [
    sessionOf('s', { taskId: 'task', name: 'Archive me' }),
    sessionOf('foreign', { taskId: 'foreign-task' }),
    sessionOf('archived', { taskId: 'task', archivedAt: '2026-11-01' }),
    ...(remaining
      ? [
          sessionOf('first', { taskId: 'task', lastActiveAt: '2026-11-01' }),
          sessionOf('previous', { taskId: 'other-task', lastActiveAt: '2026-11-14' })
        ]
      : [])
  ]
  next.settings.openedSessions = opened
  const archiveSession = vi.fn(async () => {})
  mockMoly({
    ...window.moly,
    archiveSession,
    openSession: async () => {},
    getOptions: async () => [],
    getSessionIdentity: async () => null
  })
  useMoly.setState({
    state: next,
    selectedSpaceId: spaceId,
    selectedSessionId: selected,
    emptySpaceId: selected === null ? spaceId : null
  })
  const view = render(createElement(Sidebar, { state: next }))
  await click(button(view.container, 'Menu for Archive me'))
  await click(button(view.container, 'Archive'))
  expect(archiveSession).toHaveBeenCalledWith('s')
  expect(useMoly.getState()).toMatchObject({
    selectedSessionId: expected,
    selectedSpaceId: spaceId,
    emptySpaceId: expected === null ? spaceId : null
  })
  if (expected === null) {
    expect(isBoardSelected(useMoly.getState())).toBe(false)
    view.unmount()
    const app = render(createElement(App))
    expect(app.container.querySelector('main')?.textContent).toContain(t('space.noLiveSessions'))
    expect(app.container.querySelector('main')?.textContent).not.toContain('Elsewhere')
  }
})
