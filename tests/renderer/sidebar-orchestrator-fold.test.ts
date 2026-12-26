// @vitest-environment jsdom
import { act, createElement } from 'react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { defaultState } from '../../src/main/store'
import { addProject } from '../../src/main/spaces'
import { newOrchestrator, type OrchestratorTask } from '../../src/shared/orchestrator/state'
import type { AppState } from '../../src/shared/types'
import { Sidebar } from '../../src/renderer/src/components/Sidebar'
import { select, useMoly } from '../../src/renderer/src/store'
import { t } from '../../src/renderer/src/strings/t'
import {
  button,
  click,
  flush,
  mockMoly,
  render,
  stubResizeObserver,
  stubScrollIntoView
} from '../fixtures/dom'
import { TASK_PLAN } from '../fixtures/orchestrator'
import { sessionOf, taskOf } from '../fixtures/session'
import { workItem, workOf } from '../fixtures/work-item'

const initial = useMoly.getState()
const openOrchestrator = vi.fn(async () => ({ sessionId: 'check 1', created: false }))

const NOW = new Date('2026-11-17T15:00:00')

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(NOW)
  useMoly.setState(initial, true)
  openOrchestrator.mockClear()
  mockMoly({ openOrchestrator, openSession: async () => {} })
  stubResizeObserver()
  stubScrollIntoView()
})

afterEach(() => {
  vi.useRealTimers()
})

function led(id: string, patch: Partial<OrchestratorTask>): OrchestratorTask {
  return {
    id,
    goalId: 'g',
    title: id,
    dependsOn: [],
    ...TASK_PLAN,
    molyTaskId: null,
    step: 'building',
    status: 'running',
    waitsUntil: null,
    ...patch
  }
}

const waiting = (status: 'queued' | 'put-aside', count: number): OrchestratorTask[] =>
  Array.from({ length: count }, (_, index) =>
    led(`${status} ${index + 1}`, { status, step: 'planning' })
  )

function setup(): { state: AppState; here: string; other: string } {
  const state = defaultState()
  const here = addProject(state, '/repo', state.spaces[0].id).id
  const other = addProject(state, '/other', state.spaces[0].id).id
  state.tasks = [
    taskOf('Checked worktree', { projectId: here, builderSessionId: 'builder 1' }),
    taskOf('Built worktree', { projectId: here, builderSessionId: 'builder 2' }),
    taskOf('Foreign worktree', { projectId: here }),
    taskOf('Elsewhere', { projectId: other })
  ]
  state.sessions = [
    sessionOf('builder 1', {
      taskId: 'Checked worktree',
      name: 'Builder one',
      work: workOf([workItem()])
    }),
    sessionOf('check 1', { taskId: 'Checked worktree', name: 'Check one' }),
    sessionOf('builder 2', { taskId: 'Built worktree', name: 'Builder two' }),
    sessionOf('elsewhere', { taskId: 'Elsewhere', name: 'Elsewhere session' })
  ]
  const now = NOW.toISOString()
  useMoly.setState({
    state,
    emptySpaceId: state.spaces[0].id,
    selectedSessionId: 'check 1',
    orchestrators: {
      [here]: {
        ...newOrchestrator(here, []),
        tasks: [
          led('Checked', { molyTaskId: 'Checked worktree', step: 'checking' }),
          led('Built', { molyTaskId: 'Built worktree' }),
          led('Asks the author', { status: 'needs-you' }),
          ...waiting('queued', 8),
          ...waiting('put-aside', 2),
          led('Merged', { step: 'merged', status: 'idle' })
        ],
        log: [{ at: now, type: 'task-found-merged', taskId: 'Merged' }]
      },
      [other]: {
        ...newOrchestrator(other, []),
        tasks: [
          led('Led from afar', {
            molyTaskId: 'Foreign worktree',
            status: 'queued',
            step: 'planning'
          })
        ]
      }
    }
  })
  return { state, here, other }
}

function text(container: HTMLElement): string {
  return container.textContent ?? ''
}

it('gives working and waiting-for-you tasks a row with their step and checks count', () => {
  const { state } = setup()
  const { container } = render(createElement(Sidebar, { state }))
  expect(text(container)).toContain(
    t('orchestrator.row.checks', { word: t('orchestrator.word.checking'), done: 2, total: 5 })
  )
  expect(text(container)).toContain('Built worktree')
  expect(text(container)).toContain('Asks the author')
  expect(text(container)).toContain(t('orchestrator.word.needsYou'))
  expect(text(container)).toContain(t('orchestrator.row.finished', { count: 1 }))
})

it('shows sessions only under the task in view and opens the others with their chevron', async () => {
  const { state } = setup()
  const { container } = render(createElement(Sidebar, { state }))
  expect(text(container)).toContain('Builder one')
  expect(text(container)).toContain('Check one')
  expect(text(container)).not.toContain('Builder two')
  const chevron = button(container, t('orchestrator.row.sessions', { task: 'Built worktree' }))
  await click(chevron)
  expect(text(container)).toContain('Builder two')
  await click(chevron)
  expect(text(container)).not.toContain('Builder two')
})

it('folds queued and backlog tasks into one line that lists the first six and points to the Tasks panel', async () => {
  const { state, here } = setup()
  const { container } = render(createElement(Sidebar, { state }))
  expect(text(container)).not.toContain('queued 1')
  await click(button(container, '8 queued · 2 put aside'))
  for (const n of [1, 2, 3, 4, 5, 6]) expect(text(container)).toContain(`queued ${n}`)
  expect(text(container)).not.toContain('queued 7')
  await click(button(container, t('orchestrator.row.more', { count: 4 })))
  await flush()
  expect(openOrchestrator).toHaveBeenCalledWith(here)
  expect(useMoly.getState().appError).toBeNull()
  expect(useMoly.getState().orchestratorPanels[here]).toMatchObject({ open: true, view: 'work' })
})

it('folds the line again when the author moves to another project', async () => {
  const { state } = setup()
  const { container, rerender } = render(createElement(Sidebar, { state }))
  await click(button(container, '8 queued · 2 put aside'))
  expect(text(container)).toContain('queued 1')
  act(() => useMoly.setState({ selectedSessionId: 'elsewhere' }))
  rerender(createElement(Sidebar, { state }))
  expect(text(container)).not.toContain('queued 1')
})

it("folds another project's orchestrator tasks that work here by the same rules", async () => {
  const { state } = setup()
  const { container } = render(createElement(Sidebar, { state }))
  const repo = [...container.querySelectorAll('li')].find((li) =>
    li.querySelector(':scope > .side-row')?.textContent?.includes('repo')
  )
  if (!repo) throw new Error('Missing the repo project')
  expect(text(repo)).not.toContain('Foreign worktree')
  await click(button(repo, t('orchestrator.row.folded.queued', { count: 1 })))
  expect(text(repo)).toContain('Foreign worktree')
})

it('keeps a waiting task the author is in out of the fold, with its sessions', () => {
  const { state, here } = setup()
  state.tasks.push(taskOf('Queued worktree', { projectId: here }))
  state.sessions.push(
    sessionOf('queued session', { taskId: 'Queued worktree', name: 'Queued one' })
  )
  const orchestrator = useMoly.getState().orchestrators[here]
  useMoly.setState({
    selectedSessionId: 'queued session',
    orchestrators: {
      ...useMoly.getState().orchestrators,
      [here]: {
        ...orchestrator,
        tasks: orchestrator.tasks.map((task) =>
          task.id === 'queued 8' ? { ...task, molyTaskId: 'Queued worktree' } : task
        )
      }
    }
  })
  const { container } = render(createElement(Sidebar, { state }))
  expect(text(container)).toContain('Queued one')
  expect(button(container, '7 queued · 2 put aside').getAttribute('aria-expanded')).toBe('false')
})

it.each(['answer', 'failure', 'selection'] as const)(
  'says the orchestrator is opening until the %s',
  async (end) => {
    const opened = Promise.withResolvers<{ sessionId: string; created: boolean }>()
    const answer = (): void => opened.resolve({ sessionId: 'check 1', created: false })
    openOrchestrator.mockImplementationOnce(() => opened.promise)
    const { state } = setup()
    const { container } = render(createElement(Sidebar, { state }))
    // The first project's row.
    const row = container.querySelector<HTMLButtonElement>(
      `button[aria-label="${t('orchestrator.title')}"]`
    )
    if (!row) throw new Error('Missing the orchestrator row')
    await click(row)
    expect(text(container)).toContain(t('orchestrator.row.opening'))
    expect(row.getAttribute('aria-busy')).toBe('true')
    await act(async () => {
      if (end === 'answer') answer()
      else if (end === 'failure') opened.reject(new Error('No chat'))
      else select('elsewhere')
    })
    expect(text(container)).not.toContain(t('orchestrator.row.opening'))
    expect(row.getAttribute('aria-busy')).toBe('false')
    expect(useMoly.getState().appError).toBe(end === 'failure' ? 'No chat' : null)
    await act(async () => answer())
  }
)
