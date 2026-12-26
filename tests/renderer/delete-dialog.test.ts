// @vitest-environment jsdom
import { act, createElement } from 'react'
import { beforeEach, expect, it, vi } from 'vitest'
import { defaultState } from '../../src/main/store'
import { createSpace } from '../../src/main/spaces'
import { Sidebar } from '../../src/renderer/src/components/Sidebar'
import { DeleteSpaceButton } from '../../src/renderer/src/components/DeleteSpaceButton'
import { SettingsPanel } from '../../src/renderer/src/components/SettingsPanel'
import { apply, useMoly } from '../../src/renderer/src/store'
import { t } from '../../src/renderer/src/strings/t'
import type { AppState, DeletionPreview, MolyApi } from '../../src/shared/types'
import { sessionOf, taskOf } from '../fixtures/session'
import {
  button,
  click,
  flush,
  mockMoly,
  render,
  stubResizeObserver,
  stubScrollIntoView
} from '../fixtures/dom'

function fixture(): AppState {
  const state = defaultState()
  state.projects = [
    {
      id: 'project',
      spaceId: state.spaces[0].id,
      name: 'notes',
      slug: 'notes',
      repoPath: '/work/notes',
      secrets: [],
      overrides: {}
    }
  ]
  state.tasks = [
    taskOf('a', { title: 'Fix reports', branch: 'moly/fix-reports' }),
    taskOf('b', { title: 'Add charts', adopted: true })
  ]
  state.sessions = [sessionOf('s-a', { taskId: 'a' }), sessionOf('s-b', { taskId: 'b' })]
  return state
}

let preview: ReturnType<typeof vi.fn<MolyApi['deletionPreview']>>
let deleteTarget: ReturnType<typeof vi.fn<MolyApi['deleteTarget']>>
beforeEach(() => {
  stubResizeObserver()
  stubScrollIntoView()
  useMoly.setState(useMoly.getInitialState(), true)
  preview = vi.fn<MolyApi['deletionPreview']>(async (target) => ({
    losses:
      target.kind === 'task'
        ? [{ taskId: target.id, uncommitted: 3, commits: 2 }]
        : [
            { taskId: 'a', uncommitted: 0, commits: 0 },
            { taskId: 'b', error: 'git broke' }
          ],
    missingRepos: [],
    fingerprint: 'seen'
  }))
  deleteTarget = vi.fn<MolyApi['deleteTarget']>(async () => null)
  mockMoly({
    deletionPreview: preview,
    deleteTarget,
    checkAccounts: vi.fn(async () => []),
    getAbout: vi.fn(async () => null),
    listPlugins: vi.fn(async () => [])
  })
})

function dialog(container: HTMLElement): HTMLDialogElement {
  const found = container.querySelector('dialog')
  if (!found) throw new Error('No dialog')
  return found
}

it('every task menu offers Delete task…; the dialog names what is lost and what stays', async () => {
  const state = fixture()
  useMoly.setState({ state, emptySpaceId: state.spaces[0].id })
  const { container } = render(createElement(Sidebar, { state }))
  await click(button(container, t('sidebar.taskMenu', { task: 'Add charts' })))
  expect(button(container, t('sidebar.forgetTask'))).toBeDefined()
  await click(button(container, t('sidebar.taskMenu', { task: 'Add charts' })))
  await click(button(container, t('sidebar.taskMenu', { task: 'Fix reports' })))
  expect(
    [...container.querySelectorAll('[role="menuitem"]')].map((item) => item.textContent)
  ).toEqual([
    t('sidebar.copyBranch'),
    t('sidebar.copyFolderPath'),
    t('schedules.menu'),
    t('delete.taskMenu')
  ])
  await click(button(container, t('delete.taskMenu')))
  await flush()
  expect(preview).toHaveBeenCalledWith({ kind: 'task', id: 'a' })
  const text = dialog(container).textContent
  expect(dialog(container).getAttribute('aria-label')).toBe(t('delete.taskTitle'))
  for (const line of [
    'Fix reports',
    t('delete.taskBody'),
    t('delete.uncommitted', { count: 3 }),
    t('delete.commits', { count: 2 }),
    t('delete.taskStays'),
    t('delete.undo')
  ])
    expect(text).toContain(line)
  await click(button(dialog(container), t('delete.confirm')))
  expect(deleteTarget).toHaveBeenCalledWith({ kind: 'task', id: 'a' }, 'seen')
  expect(container.querySelector('dialog')).toBeNull()
})

it('a task with a running turn asks to stop it first and cannot be deleted', async () => {
  const state = fixture()
  state.sessions[0].status = 'running'
  const found = await openDialog('task', state)
  expect(found.textContent).toContain(t('delete.busy', { task: 'Fix reports' }))
  expect(button(found, t('delete.confirm')).disabled).toBe(true)
})

it('the project menu offers Delete project…, listing its tasks and keeping the repository folder', async () => {
  const state = fixture()
  useMoly.setState({ state, emptySpaceId: state.spaces[0].id })
  const { container } = render(createElement(Sidebar, { state }))
  await click(button(container, t('space.menu', { name: 'notes' })))
  await click(button(container, t('delete.projectMenu')))
  await flush()
  expect(preview).toHaveBeenCalledWith({ kind: 'project', id: 'project' })
  const text = dialog(container).textContent
  for (const line of [
    t('delete.projectBody'),
    'Fix reports',
    t('delete.nothingLost'),
    'Add charts',
    t('delete.checkFailed', { message: 'git broke' }),
    t('delete.projectStays', { path: '/work/notes' })
  ])
    expect(text).toContain(line)
})

async function openProjectDialog(state: AppState): Promise<HTMLDialogElement> {
  useMoly.setState({ state, emptySpaceId: state.spaces[0].id })
  const { container } = render(createElement(Sidebar, { state }))
  await click(button(container, t('space.menu', { name: 'notes' })))
  await click(button(container, t('delete.projectMenu')))
  await flush()
  return dialog(container)
}

// The task list scrolls; a message inside it could sit below the fold.
function alertOutsideTheList(found: HTMLDialogElement): string | null {
  const alert = found.querySelector('[role="alert"]')
  return alert?.parentElement === found ? alert.textContent : null
}

it.each([
  [
    new Error(t('errors.delete.addedDuring', { name: 'notes' })),
    t('errors.delete.addedDuring', { name: 'notes' })
  ],
  [new Error(''), t('delete.noMessage')]
])(
  'a failed deletion keeps the dialog open with its message in view (%s)',
  async (failure, message) => {
    deleteTarget.mockRejectedValueOnce(failure)
    const found = await openProjectDialog(fixture())
    preview.mockResolvedValueOnce({ losses: [], missingRepos: [], fingerprint: 'recounted' })
    await click(button(found, t('delete.confirm')))
    await flush()
    expect(alertOutsideTheList(found)).toBe(message)
    await click(button(found, t('delete.confirm')))
    expect(deleteTarget.mock.calls.map(([, seen]) => seen)).toEqual(['seen', 'recounted'])
  }
)

it('a preview that fails shows why and leaves Delete disabled', async () => {
  preview.mockRejectedValueOnce(new Error('state unreadable'))
  const found = await openProjectDialog(fixture())
  expect(alertOutsideTheList(found)).toBe(
    t('delete.previewFailed', { message: 'state unreadable' })
  )
  for (const line of [
    t('delete.checking'),
    t('delete.projectStays', { path: '/work/notes' }),
    t('delete.undo')
  ])
    expect(found.textContent).not.toContain(line)
  expect(button(found, t('delete.confirm')).disabled).toBe(true)
})

async function openDialog(
  kind: 'task' | 'project' | 'space',
  state = fixture()
): Promise<HTMLDialogElement> {
  if (kind === 'project') return openProjectDialog(state)
  if (kind === 'space') {
    const pet = createSpace(state, 'Pet')
    state.projects[0].spaceId = pet.id
    useMoly.setState({ state, emptySpaceId: state.spaces[0].id })
    const { container } = render(createElement(DeleteSpaceButton, { state, space: pet }))
    await click(button(container, t('delete.spaceButton')))
    await flush()
    return dialog(container)
  }
  useMoly.setState({ state, emptySpaceId: state.spaces[0].id })
  const { container } = render(createElement(Sidebar, { state }))
  await click(button(container, t('sidebar.taskMenu', { task: 'Fix reports' })))
  await click(button(container, t('delete.taskMenu')))
  await flush()
  return dialog(container)
}

it.each([
  ['project', 'delete.repoMissing'],
  ['space', 'delete.repoMissing'],
  ['task', 'delete.taskRepoMissing']
] as const)(
  'a %s whose repository folder is missing says so instead of what would stay',
  async (kind, note) => {
    preview.mockResolvedValueOnce({ losses: [], missingRepos: ['project'], fingerprint: 'gone' })
    const found = await openDialog(kind)
    const text = found.textContent
    expect(text).toContain(t(note, { path: '/work/notes' }))
    for (const line of [
      t('delete.projectStays', { path: '/work/notes' }),
      t('delete.taskStays'),
      t('delete.nothingLost')
    ])
      expect(text).not.toContain(line)
    expect(button(found, t('delete.confirm')).disabled).toBe(false)
  }
)

it.each(['task', 'project', 'space'] as const)(
  'a %s that changed since its preview shows the new losses and asks again',
  async (kind) => {
    deleteTarget.mockResolvedValueOnce(lossOf(7, 'changed'))
    const found = await openDialog(kind)
    await click(button(found, t('delete.confirm')))
    expect(alertOutsideTheList(found)).toBe(t('delete.changed'))
    expect(found.textContent).toContain(t('delete.uncommitted', { count: 7 }))
    await click(button(found, t('delete.confirm')))
    expect(deleteTarget.mock.calls.map(([, seen]) => seen)).toEqual(['seen', 'changed'])
    expect(found.isConnected).toBe(false)
  }
)

function holdNextPreview(): PromiseWithResolvers<DeletionPreview> {
  const held = Promise.withResolvers<DeletionPreview>()
  preview.mockImplementationOnce(() => held.promise)
  return held
}

async function setStatus(sessionId: string, status: 'running' | 'idle'): Promise<void> {
  const state = structuredClone(useMoly.getState().state)
  const session = state?.sessions.find(({ id }) => id === sessionId)
  if (!session) throw new Error('No session')
  session.status = status
  await act(async () => useMoly.setState({ state }))
}

function lossOf(uncommitted: number, fingerprint: string): DeletionPreview {
  return { losses: [{ taskId: 'a', uncommitted, commits: 0 }], missingRepos: [], fingerprint }
}

function expectChecking(found: HTMLDialogElement): void {
  expect(found.textContent).toContain(t('delete.checking'))
  expect(button(found, t('delete.confirm')).disabled).toBe(true)
}

it.each(['task', 'project', 'space'] as const)(
  'a turn that ends while a %s dialog is open counts the losses again before Delete can be pressed',
  async (kind) => {
    const state = fixture()
    state.sessions[0].status = 'running'
    const found = await openDialog(kind, state)
    const recount = holdNextPreview()
    await setStatus('s-a', 'idle')
    expectChecking(found)
    await act(async () => recount.resolve(lossOf(4, 'after the turn')))
    expect(found.textContent).toContain(t('delete.uncommitted', { count: 4 }))
    await click(button(found, t('delete.confirm')))
    expect(deleteTarget.mock.calls.map(([, seen]) => seen)).toEqual(['after the turn'])
  }
)

it('a turn that starts and ends while the dialog is open never brings the old count back', async () => {
  const found = await openDialog('task')
  const during = holdNextPreview()
  const after = holdNextPreview()
  await setStatus('s-a', 'running')
  await setStatus('s-a', 'idle')
  expectChecking(found)
  await act(async () => during.resolve(lossOf(1, 'during the turn')))
  expectChecking(found)
  await act(async () => after.resolve(lossOf(4, 'after the turn')))
  expect(found.textContent).toContain(t('delete.uncommitted', { count: 4 }))
})

it('one of two turns in a task that ends counts the losses again', async () => {
  const state = fixture()
  state.sessions[0].status = 'running'
  state.sessions.push(sessionOf('s-a2', { taskId: 'a', status: 'running' }))
  const found = await openDialog('task', state)
  holdNextPreview()
  await setStatus('s-a', 'idle')
  expectChecking(found)
})

it('a recount that fails after a refusal shows its own reason', async () => {
  deleteTarget.mockResolvedValueOnce({ losses: [], missingRepos: [], fingerprint: 'changed' })
  const found = await openDialog('task')
  await click(button(found, t('delete.confirm')))
  expect(alertOutsideTheList(found)).toBe(t('delete.changed'))
  await setStatus('s-a', 'running')
  preview.mockRejectedValueOnce(new Error('state unreadable'))
  await setStatus('s-a', 'idle')
  expect(alertOutsideTheList(found)).toBe(
    t('delete.previewFailed', { message: 'state unreadable' })
  )
  expect(button(found, t('delete.confirm')).disabled).toBe(true)
  await setStatus('s-a', 'running')
  expect(alertOutsideTheList(found)).toBeNull()
})

it.each([
  [
    'fails',
    (answer: PromiseWithResolvers<DeletionPreview | null>) =>
      answer.reject(new Error('index locked')),
    'index locked'
  ],
  [
    'is refused for a change',
    (answer: PromiseWithResolvers<DeletionPreview | null>) =>
      answer.resolve({ losses: [], missingRepos: [], fingerprint: 'changed' }),
    t('delete.changed')
  ]
] as const)(
  'a deletion that %s after its dialog was left shows as an app notice',
  async (_, settle, message) => {
    const state = fixture()
    const pet = createSpace(state, 'Pet')
    state.projects[0].spaceId = pet.id
    const answer = Promise.withResolvers<DeletionPreview | null>()
    deleteTarget.mockImplementationOnce(() => answer.promise)
    useMoly.setState({ state, settingsView: 'general', settingsSpaceId: pet.id })
    const view = render(createElement(SettingsPanel, { state }))
    await flush()
    await click(button(view.container, t('delete.spaceButton')))
    await flush()
    await click(button(dialog(view.container), t('delete.confirm')))
    useMoly.setState({ settingsSpaceId: state.spaces[0].id })
    view.rerender(createElement(SettingsPanel, { state }))
    expect(view.container.querySelector('dialog')).toBeNull()
    await act(async () => settle(answer))
    expect(useMoly.getState().appError).toBe(t('delete.failedNotice', { name: 'Pet', message }))
  }
)

it('space settings delete a space after listing its projects, tasks and what happens to accounts', async () => {
  const state = fixture()
  const pet = createSpace(state, 'Pet')
  state.projects[0].spaceId = pet.id
  useMoly.setState({ state, selectedSpaceId: pet.id })
  const { container } = render(createElement(DeleteSpaceButton, { state, space: pet }))
  await click(button(container, t('delete.spaceButton')))
  await flush()
  expect(preview).toHaveBeenCalledWith({ kind: 'space', id: pet.id })
  const text = dialog(container).textContent
  for (const line of [
    t('delete.spaceBody'),
    t('delete.spaceAccounts'),
    'notes',
    'Fix reports',
    'Add charts'
  ])
    expect(text).toContain(line)
  await click(button(dialog(container), t('delete.confirm')))
  expect(deleteTarget).toHaveBeenCalledWith({ kind: 'space', id: pet.id }, 'seen')
  apply({
    type: 'state',
    state: { ...state, spaces: state.spaces.filter(({ id }) => id !== pet.id) }
  })
  expect(useMoly.getState().selectedSpaceId).toBeNull()
})

it('the last space cannot be deleted', async () => {
  const state = fixture()
  useMoly.setState({ state, emptySpaceId: state.spaces[0].id })
  const { container } = render(createElement(DeleteSpaceButton, { state, space: state.spaces[0] }))
  expect(button(container, t('delete.spaceButton')).disabled).toBe(true)
  expect(container.textContent).toContain(t('delete.lastSpace'))
})
