import { describe, expect, it } from 'vitest'
import {
  builderForHandOver,
  handedContext,
  handedConversation,
  handOverEvents,
  runOf
} from '../../src/main/orchestrator/hand-over'
import { handOverCandidate } from '../../src/shared/orchestrator/hand-over'
import { newOrchestrator } from '../../src/shared/orchestrator/state'
import { reduceOrchestrator } from '../../src/shared/orchestrator/reducer'
import type { OrchestratorEvent, OrchestratorState } from '../../src/shared/orchestrator/state'
import { defaultState } from '../../src/main/store'
import { t, tEnglish } from '../../src/renderer/src/strings/t'
import type { AppState, ChatItem, Session } from '../../src/shared/types'
import { comparisonFor, memberFor } from '../fixtures/comparison'
import { sessionOf, taskOf } from '../fixtures/session'

function reduce(state: OrchestratorState, ...events: OrchestratorEvent[]): OrchestratorState {
  return events.reduce(reduceOrchestrator, state)
}

function stateWith(...sessions: Session[]): AppState {
  const state = defaultState()
  state.tasks.push(taskOf('w', { projectId: 'p' }))
  state.sessions.push(...sessions)
  return state
}

describe('builderForHandOver', () => {
  const orchestrator = newOrchestrator('p', [])

  it('prefers the session whose turn is running, then the latest active one', () => {
    const idle = sessionOf('idle', { taskId: 'w', lastActiveAt: '2026-11-08T13:00:00.000Z' })
    const older = sessionOf('older', { taskId: 'w', lastActiveAt: '2026-11-08T11:00:00.000Z' })
    const busy = sessionOf('busy', { taskId: 'w', status: 'running' })
    const state = stateWith(older, idle, busy)
    expect(builderForHandOver(state, orchestrator, 'w').id).toBe('busy')
    state.sessions = [older, idle]
    expect(builderForHandOver(state, orchestrator, 'w').id).toBe('idle')
  })

  it('skips archived sessions and refuses a worktree with none', () => {
    const state = stateWith(sessionOf('old', { taskId: 'w', archivedAt: '2026-11-08T10:00:00Z' }))
    expect(() => builderForHandOver(state, orchestrator, 'w')).toThrow(
      t('orchestrator.handOver.noSession')
    )
  })

  it('refuses the conversation worktree', () => {
    const state = stateWith(sessionOf('s', { taskId: 'w' }))
    state.tasks[0].orchestratorHome = true
    expect(() => builderForHandOver(state, orchestrator, 'w')).toThrow(
      t('orchestrator.handOver.home')
    )
  })

  it('refuses a worktree whose work is still being compared', () => {
    const state = stateWith(sessionOf('s', { taskId: 'w' }))
    state.comparisons = [comparisonFor([memberFor('claude', { taskId: 'w' }), memberFor('codex')])]
    expect(() => builderForHandOver(state, orchestrator, 'w')).toThrow(t('compare.held'))
  })

  it('refuses a worktree a task already works in, but not one whose task is merged', () => {
    const state = stateWith(sessionOf('s', { taskId: 'w' }))
    const led = reduce(
      orchestrator,
      ...handOverEvents(
        state.tasks[0],
        runOf(state.sessions[0]),
        { goalId: 'g', taskId: 'o' },
        '2026-11-16T10:00:00Z'
      )
    )
    expect(() => builderForHandOver(state, led, 'w')).toThrow(t('orchestrator.handOver.led'))
    const merged = reduce(led, {
      type: 'task-step-reached',
      taskId: 'o',
      step: 'merged',
      at: '2026-11-16T11:00:00Z'
    })
    expect(builderForHandOver(state, merged, 'w').id).toBe('s')
  })
})

describe('handOverEvents', () => {
  it('makes a task already building in the worktree, titled by the worktree, with no planner', () => {
    const state = stateWith(sessionOf('s', { taskId: 'w', agent: 'codex' }))
    state.tasks[0].title = 'Dashboard'
    const next = reduce(
      newOrchestrator('p', []),
      ...handOverEvents(
        state.tasks[0],
        runOf(state.sessions[0]),
        { goalId: 'g', taskId: 'o' },
        '2026-11-16T10:00:00Z'
      )
    )
    expect(next.tasks).toEqual([
      expect.objectContaining({
        id: 'o',
        title: 'Dashboard',
        molyTaskId: 'w',
        step: 'building',
        status: 'running',
        builder: { agent: 'codex', model: null, effort: null }
      })
    ])
    expect(next.goals[0].plan).toEqual({ state: 'planned' })
  })
})

describe('runOf', () => {
  it("carries the session's model and effort", () => {
    const session = sessionOf('s', { agent: 'codex', options: { model: 'gpt-5', effort: 'high' } })
    expect(runOf(session)).toEqual({ agent: 'codex', model: 'gpt-5', effort: 'high' })
    expect(runOf(sessionOf('t'))).toEqual({ agent: 'claude', model: null, effort: null })
  })
})

describe('handOverCandidate', () => {
  it('names the session open in the task, else the one mid-turn', () => {
    const open = sessionOf('open', { taskId: 'w' })
    const busy = sessionOf('busy', { taskId: 'w', status: 'running' })
    const elsewhere = sessionOf('elsewhere', { taskId: 'x' })
    expect(handOverCandidate([open, busy, elsewhere], 'w', 'open')?.id).toBe('open')
    expect(handOverCandidate([open, busy, elsewhere], 'w', 'elsewhere')?.id).toBe('busy')
  })
})

describe('handedConversation', () => {
  const said = (kind: ChatItem['kind'], text: string): ChatItem =>
    ({ kind, id: text, turnId: 't', content: [{ type: 'text', text }] }) as ChatItem

  it("keeps the author's and the agent's words, oldest first", () => {
    const items = [
      said('user', 'Add notes'),
      said('thought', 'Hmm'),
      { ...said('user', 'Task rules'), context: true } as ChatItem,
      said('agent', 'Done')
    ]
    expect(handedConversation(items)).toEqual({
      kind: 'transcript',
      text: 'user: Add notes\n\nagent: Done',
      cut: false
    })
  })

  it('cuts the earliest messages past the limit, and says so', () => {
    const items = [said('user', 'a'.repeat(20)), said('agent', 'b'.repeat(20))]
    expect(handedConversation(items, 30)).toMatchObject({
      text: `agent: ${'b'.repeat(20)}`,
      cut: true
    })
    expect(handedConversation(items, 10)).toMatchObject({ text: 'b'.repeat(10), cut: true })
    const context = handedContext({ name: 'Notes' }, 'moly/notes', handedConversation(items, 30))
    expect(context).toContain(tEnglish('orchestrator.agent.handedSession.cut'))
    expect(context).toContain('moly/notes')
  })

  it('names a summary as one, not as a cut conversation', () => {
    const context = handedContext({ name: 'Notes' }, 'moly/notes', {
      kind: 'summary',
      text: 'agent: Done'
    })
    expect(context).toContain(tEnglish('orchestrator.agent.handedSession.summary'))
    expect(context).not.toContain(tEnglish('orchestrator.agent.handedSession.cut'))
  })
})
