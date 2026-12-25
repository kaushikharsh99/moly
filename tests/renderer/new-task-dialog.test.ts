// @vitest-environment jsdom
import { act, createElement } from 'react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { startState, startLimits } from '../fixtures/start-accounts'
import { useMoly } from '../../src/renderer/src/store'
import { NewTaskDialog } from '../../src/renderer/src/components/NewTaskDialog'
import { t } from '../../src/renderer/src/strings/t'
import { submitNewTask, closeNewTask } from '../../src/renderer/src/store'
import { render, button, click, change, get, mockMoly } from '../fixtures/dom'

vi.mock('../../src/renderer/src/store', async (original) => ({
  ...(await original<typeof import('../../src/renderer/src/store')>()),
  closeNewTask: vi.fn(),
  submitNewTask: vi.fn()
}))

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

let view: ReturnType<typeof render>
beforeEach(async () => {
  vi.clearAllMocks()
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-11-14T00:00:00Z'))
  useMoly.setState({ limits: startLimits() })
  mockMoly({
    getTaskBase: vi.fn(async () => 'refs/heads/feature/current'),
    listTaskSources: vi.fn(async () => [
      { kind: 'branch', branch: 'first' },
      { kind: 'worktree', branch: 'second', worktreePath: '/second' }
    ])
  })
  view = render(createElement(NewTaskDialog, { state: startState(), projectId: 'p' }))
  await click(button(view.container, t('newTask.existing')))
})
const pick = (value: string): Promise<void> => change(get(view.container, 'select'), value)
const editTitle = (value: string): Promise<void> => change(get(view.container, 'input'), value)
const title = (): string => get(view.container, 'input').value

it('opens modally with the title focused', () => {
  view.unmount()
  view = render(createElement(NewTaskDialog, { state: startState(), projectId: 'p' }))
  expect(get(view.container, 'dialog').open).toBe(true)
  expect(document.activeElement).toBe(get(view.container, 'input'))
})
it('follows each picked source until the title is edited', async () => {
  await pick('0')
  expect(title()).toBe('first')
  await pick('1')
  expect(title()).toBe('second')
  await editTitle('My task')
  await pick('0')
  expect(title()).toBe('My task')
  expect(window.moly.listTaskSources).toHaveBeenCalledTimes(1)
})
it('preserves an explicitly cleared title and does not pick the first source for the placeholder', async () => {
  await pick('')
  expect(title()).toBe('')
  await pick('0')
  await editTitle('')
  await pick('1')
  expect(title()).toBe('')
})
it('clears an unedited source title when switching to a fresh task', async () => {
  await pick('0')
  expect(title()).toBe('first')
  await click(button(view.container, t('newTask.fresh')))
  expect(title()).toBe('')
})
it.each(['fresh', 'existing'] as const)(
  'keeps Create enabled during %s task creation and ignores repeated submissions',
  async (from) => {
    if (from === 'fresh') {
      await click(button(view.container, t('newTask.fresh')))
      await editTitle('My task')
    } else {
      await pick('0')
    }
    let finish = (): void => {}
    const pending = new Promise<void>((resolve) => {
      finish = resolve
    })
    vi.mocked(submitNewTask).mockReturnValueOnce(pending)
    try {
      await click(button(view.container, t('newTask.create')))
      const create = button(view.container, t('newTask.creating'))
      expect(create.getAttribute('aria-busy')).toBe('true')
      expect(create.disabled).toBe(false)
      await click(create)
      expect(submitNewTask).toHaveBeenCalledTimes(1)
    } finally {
      await act(async () => finish())
    }
  }
)
it('closes the mounted dialog through Cancel', async () => {
  await click(button(view.container, t('common.cancel')))
  expect(closeNewTask).toHaveBeenCalled()
})

it('names the folder branch used as the base of a new task', async () => {
  await click(button(view.container, t('newTask.fresh')))
  expect(view.container.textContent).toContain(t('newTask.createsBranch'))
  expect(view.container.querySelector('.num[title="feature/current"]')?.textContent).toBe(
    'feature/current'
  )
})

it('opens From ticket with the requested space first project and a project field', async () => {
  view.unmount()
  const state = startState()
  state.spaces.push({ ...state.spaces[0], id: 'other', name: 'Other' })
  state.projects = ['first', 'other'].map((id, index) => ({
    id,
    name: id,
    slug: id,
    repoPath: `/${id}`,
    spaceId: state.spaces[index].id,
    secrets: [],
    overrides: {}
  }))
  Object.assign(window.moly, { listTickets: vi.fn().mockResolvedValue([]) })
  view = render(
    createElement(NewTaskDialog, { state, projectId: null, from: 'ticket', spaceId: 'other' })
  )
  await act(async () => {})
  expect(button(view.container, t('tickets.fromTicket')).getAttribute('aria-pressed')).toBe('true')
  expect(get(view.container, 'select').value).toBe('other')
  expect(window.moly.listTickets).toHaveBeenCalledWith('other', expect.any(Object))
})

it('shows Account pills with rings, the tighter remaining percent and Best, and submits an optional title', async () => {
  await click(button(view.container, t('newTask.fresh')))
  const row = get(view.container, 'div[aria-label="Account"]')
  expect(row.querySelectorAll('.usage-ring')).toHaveLength(2)
  expect(row.querySelector('.usage-ring .usage-value')?.getAttribute('stroke-dasharray')).toBe(
    '10 100'
  )
  expect(
    row
      .querySelectorAll('.usage-ring')[1]
      ?.querySelector('.usage-value')
      ?.getAttribute('stroke-dasharray')
  ).toBe('20 100')
  expect(
    [...row.querySelectorAll('.usage-ring')].map((ring) =>
      ring.querySelector('.usage-value.usage-inner')?.getAttribute('stroke-dasharray')
    )
  ).toEqual([`${'7.8 2.2 '.repeat(7)}0 70`, '7.8 2.2 7.8 2.2 1 9 0 70'])
  expect([...row.querySelectorAll('.num')].map((node) => node.textContent)).toEqual(['0%', '70%'])
  expect(row.textContent).toContain('0% left')
  expect(row.textContent).toBe('AccountA · 0% leftB · 70% left Best')
  expect(row.querySelectorAll('button[role=radio]')).toHaveLength(2)
  expect(get(row, 'button[aria-checked="true"]').textContent).toContain('B')
  expect(button(view.container, t('newTask.create')).disabled).toBe(false)
  expect(view.container.textContent).toContain('Title (optional)')
  await click(button(view.container, t('newTask.create')))
  expect(submitNewTask).toHaveBeenCalledWith(expect.objectContaining({ title: '', accountId: 'b' }))
})
it('shows a frozen account grey, cannot be picked and never becomes Best', async () => {
  view.unmount()
  const state = startState()
  state.aiAccounts[1].freeze = { spaceId: state.spaces[0].id, until: null }
  view = render(createElement(NewTaskDialog, { state, projectId: 'p' }))
  await click(button(view.container, t('newTask.fresh')))
  const row = get(view.container, 'div[aria-label="Account"]')
  const [first, second] = [...row.querySelectorAll<HTMLButtonElement>('button[role=radio]')]
  expect(second.disabled).toBe(true)
  expect(second.textContent).toContain(t('limits.freeze.frozen'))
  expect(second.querySelector('.usage-ring.frozen')).not.toBeNull()
  expect(first.getAttribute('aria-checked')).toBe('true')
  expect(row.textContent).toContain(t('newTask.best'))
  await click(second)
  await click(button(view.container, t('newTask.create')))
  expect(submitNewTask).toHaveBeenCalledWith(expect.objectContaining({ accountId: 'a' }))
})
it('keeps an account frozen in another space pickable', () => {
  view.unmount()
  const state = startState()
  state.aiAccounts[1].freeze = { spaceId: 'elsewhere', until: null }
  view = render(createElement(NewTaskDialog, { state, projectId: 'p' }))
  expect(
    get(get(view.container, 'div[aria-label="Account"]'), 'button[aria-checked="true"]').textContent
  ).toContain('B')
})
it('shows both reset windows on hover and lets an exhausted, dimmed account be chosen', async () => {
  await click(button(view.container, t('newTask.fresh')))
  const row = get(view.container, 'div[aria-label="Account"]')
  const exhausted = get(row, 'button')
  expect(exhausted.title).toContain('5-hour: 90% left')
  expect(exhausted.title).toContain(`weekly: ${t('limits.reached')}`)
  expect(exhausted.title.match(/resets/g)).toHaveLength(2)
  expect(exhausted.querySelector('.opacity-50')).not.toBeNull()
  expect(exhausted.disabled).toBe(false)
  await click(exhausted)
  await click(button(view.container, t('newTask.create')))
  expect(submitNewTask).toHaveBeenCalledWith(expect.objectContaining({ accountId: 'a' }))
})
it('shows a single account with its figure and disables agents without an account or default login', () => {
  view.unmount()
  const state = startState()
  state.spaces[0].identity.claudeAccountIds = ['a']
  view = render(createElement(NewTaskDialog, { state, projectId: 'p' }))
  const row = get(view.container, 'div[aria-label="Account"]')
  expect(row.querySelectorAll('button')).toHaveLength(1)
  expect(row.textContent).toContain('0% left')
  const agents = get(view.container, 'div[aria-label="Agent"]')
  expect([...agents.querySelectorAll('button')].map((b) => b.disabled)).toEqual([
    false,
    false,
    true
  ])
})

it('explains when the agent has no available account', () => {
  view.unmount()
  const state = startState()
  state.aiAccounts = []
  state.spaces[0].identity.codexAccountIds = ['removed']
  view = render(createElement(NewTaskDialog, { state, projectId: 'p' }))
  const row = get(view.container, 'div[aria-label="Account"]')
  expect(row.textContent).toBe('Account' + t('newTask.noAccount', { agent: 'Claude' }))
  expect(row.querySelectorAll('button')).toHaveLength(0)
})
it('shows unavailable usage without a ring for the default login', () => {
  view.unmount()
  const state = startState()
  state.spaces[0].identity.claudeAccountIds = []
  view = render(createElement(NewTaskDialog, { state, projectId: 'p' }))
  const row = get(view.container, 'div[aria-label="Account"]')
  expect(row.textContent).toContain('Default login · Usage unavailable Best')
  expect(row.querySelector('.usage-ring')).toBeNull()
})

it('ignores an expired five-hour window in the account ring and remaining text', async () => {
  act(() =>
    useMoly.setState({
      limits: startLimits().map((snapshot) => ({
        ...snapshot,
        fiveHour: { usedPct: 100, resetsAt: '2026-11-13T00:00:00Z' },
        weekly: { usedPct: 30, resetsAt: null }
      }))
    })
  )
  await click(button(view.container, t('newTask.fresh')))
  const row = get(view.container, 'div[aria-label="Account"]')
  const account = get(row, 'button')
  expect(account.textContent).toContain('70% left')
  expect(account.querySelector('.usage-ring.compact.none')).toBeNull()
  expect(account.querySelector('.usage-ring.full')).toBeNull()
  expect(account.querySelector('.usage-value:not(.usage-inner)')).toBeNull()
  expect(account.querySelector('.usage-value.usage-inner')?.getAttribute('stroke-dasharray')).toBe(
    '7.8 2.2 7.8 2.2 1 9 0 70'
  )
})
