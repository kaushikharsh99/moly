import { describe, expect, it } from 'vitest'
import { defaultState, parseState } from '../../src/main/store'
import {
  clashFixer,
  clashNext,
  clashTrail,
  commitAsks,
  endClashFixesAtLaunch,
  endedCleanly,
  hideLocalMergeOnTurnStart,
  localMergeBar,
  notReadyFor,
  offersLocalMerge,
  queuePlace,
  refusalCleared,
  turnEndAction,
  type LocalMergeFacts
} from '../../src/shared/local-merge'
import { reduceOrchestrator } from '../../src/shared/orchestrator/reducer'
import { newOrchestrator, type OrchestratorEvent } from '../../src/shared/orchestrator/state'
import type {
  AppState,
  ChatItem,
  ClashTrail,
  LocalMergeRecord,
  LocalMergeRefusal,
  PendingPrompt,
  Session,
  Task,
  TurnEnd
} from '../../src/shared/types'
import { TASK_PLAN } from '../fixtures/orchestrator'
import { sessionOf, taskOf } from '../fixtures/session'

const facts: LocalMergeFacts = {
  tip: 'tip-1',
  ahead: 2,
  inFolder: false,
  uncommitted: [],
  target: 'main',
  targetTip: 'main-1',
  current: 'main',
  unsaved: ['a.txt'],
  inTheWay: [],
  orchestrator: true,
  queuePlace: null,
  clashSession: 's',
  fixerGone: false
}

describe('localMergeBar', () => {
  it('asks on Ask me while the branch has commits the default branch lacks', () => {
    expect(localMergeBar('s', 'ask', facts)).toEqual({ kind: 'ask', ahead: 2, orchestrator: true })
    expect(localMergeBar('s', 'ask', { ...facts, orchestrator: false })).toEqual({
      kind: 'ask',
      ahead: 2,
      orchestrator: false
    })
    expect(localMergeBar('s', 'ask', { ...facts, ahead: 0 })).toEqual({ kind: 'none' })
  })

  it('asks about work not in the folder on every choice but Manual', () => {
    for (const policy of ['merge', 'orchestrator'] as const)
      expect(localMergeBar('s', policy, facts).kind).toBe('ask')
    expect(localMergeBar('s', 'manual', facts)).toEqual({ kind: 'none' })
  })

  it('says the work is in the folder already instead of asking or refusing', () => {
    const inFolder = { ...facts, inFolder: true }
    const refused = { kind: 'clash' as const, files: ['a.txt'], tip: 'tip-1' }
    expect(localMergeBar('s', 'ask', inFolder)).toEqual({ kind: 'in-folder' })
    expect(localMergeBar('s', 'merge', inFolder, { refused })).toEqual({ kind: 'in-folder' })
    expect(localMergeBar('s', 'manual', inFolder)).toEqual({ kind: 'none' })
  })

  it('hides the question after Not now until the branch moves on', () => {
    expect(localMergeBar('s', 'ask', facts, { notNowAt: 'tip-1' })).toEqual({ kind: 'none' })
    expect(localMergeBar('s', 'ask', { ...facts, tip: 'tip-2' }, { notNowAt: 'tip-1' }).kind).toBe(
      'ask'
    )
  })

  it('shows the merge while the default branch stands at it, whatever the choice', () => {
    const merge = { before: 'main-1', commit: 'merge-1', tip: 'tip-1', sessionId: 's' }
    const merged = { ...facts, ahead: 0, targetTip: 'merge-1' }
    expect(localMergeBar('s', 'ask', merged, { merge })).toEqual({ kind: 'merged' })
    expect(localMergeBar('s', 'manual', merged, { merge })).toEqual({ kind: 'merged' })
    expect(localMergeBar('s', 'ask', { ...merged, targetTip: 'main-2' }, { merge })).toEqual({
      kind: 'none'
    })
  })

  it('shows a merge only to its session while visible, and ignores legacy merges', () => {
    const merge = { before: 'main-1', commit: 'merge-1', tip: 'tip-1', sessionId: 's' }
    const merged = { ...facts, ahead: 0, targetTip: 'merge-1' }
    expect(localMergeBar('other', 'ask', merged, { merge })).toEqual({ kind: 'none' })
    expect(localMergeBar('s', 'ask', merged, { merge: { ...merge, hidden: true } })).toEqual({
      kind: 'none'
    })
    const legacy = { before: merge.before, commit: merge.commit, tip: merge.tip }
    expect(localMergeBar('s', 'ask', merged, { merge: legacy })).toEqual({ kind: 'none' })
    expect(localMergeBar('other', 'ask', facts, { merge }).kind).toBe('ask')
  })

  it('shows a refusal only while the branch stays at the tip it was made at', () => {
    const unsaved = { kind: 'unsaved' as const, files: ['a.txt'], tip: 'tip-1' }
    expect(localMergeBar('s', 'ask', facts, { refused: unsaved })).toEqual({
      kind: 'refused',
      reason: 'unsaved',
      files: ['a.txt']
    })
    expect(localMergeBar('s', 'merge', facts, { refused: { ...unsaved, kind: 'clash' } })).toEqual({
      kind: 'clash',
      files: ['a.txt'],
      orchestrator: true
    })
    expect(localMergeBar('s', 'ask', { ...facts, tip: 'tip-2' }, { refused: unsaved }).kind).toBe(
      'ask'
    )
    expect(localMergeBar('s', 'manual', facts, { refused: unsaved })).toEqual({ kind: 'none' })
  })

  it('lists the unsaved files as they are now and drops the refusal once there are none', () => {
    const unsaved = { kind: 'unsaved' as const, files: [], tip: 'tip-1' }
    expect(
      localMergeBar('s', 'ask', { ...facts, unsaved: ['b.txt'] }, { refused: unsaved })
    ).toEqual({ kind: 'refused', reason: 'unsaved', files: ['b.txt'] })
    expect(localMergeBar('s', 'ask', { ...facts, unsaved: [] }, { refused: unsaved }).kind).toBe(
      'ask'
    )
    const clash = { ...unsaved, kind: 'clash' as const }
    expect(localMergeBar('s', 'ask', { ...facts, unsaved: [] }, { refused: clash }).kind).toBe(
      'clash'
    )
  })

  it('holds each refusal only while its cause stands', () => {
    const refused = (
      kind: 'uncommitted' | 'detached' | 'notOnTarget' | 'untrackedDiffer'
    ): LocalMergeRecord => ({
      refused: { kind, files: [], tip: 'tip-1' }
    })
    const clean = { ...facts, unsaved: [] }
    expect(
      localMergeBar('s', 'ask', { ...clean, uncommitted: ['a.txt'] }, refused('uncommitted'))
    ).toEqual({ kind: 'refused', reason: 'uncommitted', files: ['a.txt'] })
    expect(localMergeBar('s', 'merge', clean, refused('uncommitted')).kind).toBe('ask')
    expect(localMergeBar('s', 'ask', { ...clean, current: null }, refused('detached'))).toEqual({
      kind: 'refused',
      reason: 'detached',
      target: 'main'
    })
    expect(localMergeBar('s', 'merge', clean, refused('detached')).kind).toBe('ask')
    const other = { ...clean, current: 'other' }
    expect(localMergeBar('s', 'ask', other, refused('notOnTarget'))).toEqual({
      kind: 'refused',
      reason: 'notOnTarget',
      current: 'other',
      target: 'main'
    })
    expect(
      localMergeBar('s', 'merge', { ...clean, current: null }, refused('notOnTarget')).kind
    ).toBe('ask')
    expect(localMergeBar('s', 'merge', clean, refused('notOnTarget')).kind).toBe('ask')
    const inTheWay = { ...clean, inTheWay: ['a.txt'] }
    expect(localMergeBar('s', 'ask', inTheWay, refused('untrackedDiffer'))).toEqual({
      kind: 'refused',
      reason: 'untrackedDiffer',
      files: ['a.txt']
    })
    expect(localMergeBar('s', 'ask', clean, refused('untrackedDiffer')).kind).toBe('ask')
    expect(
      localMergeBar('s', 'ask', { ...inTheWay, tip: 'tip-2' }, refused('untrackedDiffer')).kind
    ).toBe('ask')
  })

  it('says a refusal waits on Merge on its own', () => {
    const record = (kind: LocalMergeRefusal): LocalMergeRecord => ({
      refused: { kind, files: [], tip: 'tip-1' }
    })
    const clean = { ...facts, unsaved: [] }
    expect(
      localMergeBar('s', 'merge', { ...clean, uncommitted: ['a.txt'] }, record('uncommitted'))
    ).toEqual({ kind: 'refused', reason: 'uncommitted', files: ['a.txt'], waits: true })
    expect(localMergeBar('s', 'merge', facts, record('unsaved'))).toMatchObject({ waits: true })
    expect(
      localMergeBar('s', 'merge', { ...clean, current: null }, record('detached'))
    ).toMatchObject({ waits: true })
    expect(
      localMergeBar('s', 'merge', { ...clean, current: 'other' }, record('notOnTarget'))
    ).toMatchObject({ waits: true })
    expect(
      localMergeBar('s', 'merge', { ...clean, inTheWay: ['a.txt'] }, record('untrackedDiffer'))
    ).toMatchObject({ waits: true })
  })

  it('names what stops a merge before git tries it: the folder first, then the worktree', () => {
    const ready = { current: 'main', mainDirty: false, uncommitted: [] }
    expect(notReadyFor(ready, 'main')).toBeNull()
    const all = { current: null, mainDirty: true, uncommitted: ['a.txt'] }
    expect(notReadyFor(all, 'main')).toBe('unsaved')
    expect(notReadyFor({ ...all, mainDirty: false }, 'main')).toBe('detached')
    expect(notReadyFor({ ...all, mainDirty: false, current: 'other' }, 'main')).toBe('notOnTarget')
    expect(notReadyFor({ ...ready, uncommitted: ['a.txt'] }, 'main')).toBe('uncommitted')
  })

  it('shows a given task while it is in the merge queue', () => {
    expect(localMergeBar('s', 'ask', { ...facts, queuePlace: 2 }, { given: true })).toEqual({
      kind: 'given',
      place: 2
    })
    expect(localMergeBar('s', 'ask', facts, { given: true })).toEqual({ kind: 'none' })
  })
})

describe('clashNext', () => {
  const clash = {
    policy: 'merge',
    outcome: 'clash',
    fixTurns: 0,
    session: 'idle',
    stopped: false
  } as const

  it('merges whenever the two branches combine cleanly', () => {
    for (const policy of ['ask', 'merge', 'orchestrator', 'manual'] as const)
      expect(clashNext({ ...clash, policy, outcome: 'clean' })).toBe('merge')
  })

  it('asks the idle session twice under Merge on its own, then shows the bar', () => {
    expect(clashNext(clash)).toBe('ask-session')
    expect(clashNext({ ...clash, fixTurns: 1 })).toBe('ask-session')
    expect(clashNext({ ...clash, fixTurns: 2 })).toBe('show-bar')
    expect(clashNext({ ...clash, fixTurns: 3 })).toBe('show-bar')
  })

  it('shows the bar at once for a gone session, a Stop or any other choice', () => {
    expect(clashNext({ ...clash, session: 'gone' })).toBe('show-bar')
    expect(clashNext({ ...clash, stopped: true })).toBe('show-bar')
    for (const policy of ['ask', 'orchestrator', 'manual'] as const)
      expect(clashNext({ ...clash, policy })).toBe('show-bar')
  })
})

describe('clashTrail', () => {
  const refused = (clash: Partial<ClashTrail> = {}): LocalMergeRecord['refused'] => ({
    kind: 'clash',
    files: ['a.txt'],
    tip: 'tip-1',
    targetTip: 'main-1',
    clash: { sessionId: 's', fixTurns: 1, fixing: true, ...clash }
  })

  it('keeps the count while the folder stays and the branch descends from the refused tip', () => {
    expect(clashTrail(refused(), 'main-1', true, 'other')).toEqual({ sessionId: 's', fixTurns: 1 })
    expect(clashTrail(refused({ stopped: true }), 'main-1', true, 'other').stopped).toBe(true)
  })

  it('starts again when the folder moves, the branch does not descend or none was recorded', () => {
    const fresh = { sessionId: 'other', fixTurns: 0 }
    expect(clashTrail(refused(), 'main-2', true, 'other')).toEqual(fresh)
    expect(clashTrail(refused(), 'main-1', false, 'other')).toEqual(fresh)
    expect(clashTrail(undefined, 'main-2', true, 'other')).toEqual(fresh)
    const legacy = { kind: 'clash' as const, files: [], tip: 'tip-1' }
    expect(clashTrail(legacy, 'main-2', true, 'other')).toEqual(fresh)
  })
})

describe('clashFixer', () => {
  const sessions = [
    sessionOf('a', { taskId: 't', createdAt: '2026-01-01T00:00:00Z' }),
    sessionOf('b', { taskId: 't', createdAt: '2026-01-02T00:00:00Z' }),
    sessionOf('c', {
      taskId: 't',
      createdAt: '2026-01-03T00:00:00Z',
      checker: undefined,
      planner: true
    }),
    sessionOf('x', { taskId: 'other', createdAt: '2026-01-04T00:00:00Z' })
  ]

  it('is the recorded session while it is there', () => {
    expect(clashFixer(sessions, 't', 'a')).toEqual({ sessionId: 'a', gone: false })
  })

  it('follows a compacted session to its successor', () => {
    const compacted = sessions.map((s) => (s.id === 'a' ? { ...s, supersededBy: 'b' } : s))
    expect(clashFixer(compacted, 't', 'a')).toEqual({ sessionId: 'b', gone: false })
  })

  it('falls back to the latest own-work live session of the task when it is gone or archived', () => {
    expect(clashFixer(sessions, 't', 'deleted')).toEqual({ sessionId: 'b', gone: true })
    expect(clashFixer(sessions, 't', undefined)).toEqual({ sessionId: 'b', gone: true })
    const archived = sessions.map((s) =>
      s.id === 'b' ? { ...s, archivedAt: '2026-02-01T00:00:00Z' } : s
    )
    expect(clashFixer(archived, 't', 'b')).toEqual({ sessionId: 'a', gone: true })
    expect(clashFixer([], 't', 'a')).toEqual({ sessionId: null, gone: true })
  })
})

describe('the clash bar', () => {
  const clashed = (clash?: Partial<ClashTrail>): LocalMergeRecord => ({
    refused: {
      kind: 'clash',
      files: ['a.txt'],
      tip: 'tip-1',
      ...(clash && { clash: { sessionId: 's', fixTurns: 0, ...clash } })
    }
  })
  const bar = { kind: 'clash', files: ['a.txt'], orchestrator: true }

  it('waits while the automatic fix is not over', () => {
    expect(localMergeBar('s', 'merge', facts, clashed({ fixTurns: 1 }))).toEqual({ kind: 'none' })
    expect(localMergeBar('s', 'merge', facts, clashed({ fixTurns: 2, fixing: true }))).toEqual({
      kind: 'none'
    })
  })

  it('shows once the session asked to fix is gone', () => {
    const fixing = clashed({ fixTurns: 1, fixing: true })
    expect(localMergeBar('s', 'merge', { ...facts, fixerGone: true }, fixing)).toEqual(bar)
  })

  describe('endClashFixesAtLaunch', () => {
    const fixPrompt: PendingPrompt = {
      id: 'q',
      sessionId: 's',
      text: 'Fix',
      status: 'dispatched',
      createdAt: '2026-01-01T00:00:00.000Z',
      origin: 'user',
      fromSessionId: null,
      startsTurn: true,
      images: []
    }
    const launch = (
      pendingPrompts: PendingPrompt[],
      closedByQuit = false
    ): LocalMergeRecord | undefined => {
      const state = { ...defaultState(), pendingPrompts }
      state.tasks = [taskOf('t', { localMerge: clashed({ fixTurns: 1, fixing: true }) })]
      endClashFixesAtLaunch(state, closedByQuit)
      return state.tasks[0].localMerge
    }

    it('keeps the mark once the sessions resumed while a fix prompt still runs', () => {
      expect(launch([fixPrompt])?.refused?.clash?.fixing).toBe(true)
      expect(launch([{ ...fixPrompt, status: 'queued' }])?.refused?.clash?.fixing).toBe(true)
    })

    it('stops the fix, so the bar shows, after a quit or with no prompt left to run', () => {
      const stopped = { sessionId: 's', fixTurns: 1, stopped: true }
      expect(launch([fixPrompt], true)?.refused?.clash).toEqual(stopped)
      expect(launch([{ ...fixPrompt, status: 'failed' }])?.refused?.clash).toEqual(stopped)
      expect(localMergeBar('s', 'merge', facts, launch([]))).toEqual(bar)
    })
  })

  it('shows after two fix turns, a Stop, a gone session or another project choice', () => {
    expect(localMergeBar('s', 'merge', facts, clashed({ fixTurns: 2 }))).toEqual(bar)
    expect(localMergeBar('s', 'merge', facts, clashed({ stopped: true }))).toEqual(bar)
    expect(localMergeBar('s', 'merge', { ...facts, fixerGone: true }, clashed())).toEqual(bar)
    expect(localMergeBar('s', 'ask', facts, clashed())).toEqual(bar)
  })

  it('reads a clash saved without a trail as a finished fix', () => {
    expect(localMergeBar('s', 'merge', facts, clashed())).toEqual(bar)
  })

  it('shows under the one session only', () => {
    expect(localMergeBar('other', 'merge', facts, clashed({ fixTurns: 2 }))).toEqual({
      kind: 'none'
    })
    expect(localMergeBar('s', 'merge', { ...facts, clashSession: null }, clashed()).kind).toBe(
      'none'
    )
  })
})

describe('hideLocalMergeOnTurnStart', () => {
  it('hides only the merging session’s bar and keeps it hidden through a restart', () => {
    const state = defaultState()
    state.tasks = [
      taskOf('t', {
        localMerge: { merge: { before: 'a', commit: 'b', tip: 'c', sessionId: 's' } }
      })
    ]
    state.sessions = [sessionOf('s', { taskId: 't' }), sessionOf('other', { taskId: 't' })]
    hideLocalMergeOnTurnStart(state, 'other')
    expect(state.tasks[0].localMerge?.merge?.hidden).toBeUndefined()
    hideLocalMergeOnTurnStart(state, 's')
    const restored = parseState(JSON.stringify(state))
    expect(restored?.tasks[0].localMerge?.merge?.hidden).toBe(true)
    expect(
      localMergeBar(
        's',
        'ask',
        { ...facts, ahead: 0, targetTip: 'b' },
        restored?.tasks[0].localMerge
      )
    ).toEqual({ kind: 'none' })
  })

  it('does nothing when the session, task or merge has gone', () => {
    const state = defaultState()
    expect(() => hideLocalMergeOnTurnStart(state, 's')).not.toThrow()
    state.sessions = [sessionOf('s', { taskId: 't' })]
    expect(() => hideLocalMergeOnTurnStart(state, 's')).not.toThrow()
    state.tasks = [taskOf('t')]
    expect(() => hideLocalMergeOnTurnStart(state, 's')).not.toThrow()
    expect(state.tasks[0].localMerge).toBeUndefined()
  })
})

describe('a saved clash', () => {
  const stored = (clash?: unknown): string => {
    const state = defaultState()
    state.tasks = [
      taskOf('t', {
        localMerge: { refused: { kind: 'clash', files: ['a'], tip: 'tip-1', clash } as never }
      })
    ]
    return JSON.stringify(state)
  }

  it('loads from before its trail existed and reads as a finished fix', () => {
    const record = parseState(stored())?.tasks[0].localMerge
    expect(record?.refused?.clash).toBeUndefined()
    expect(localMergeBar('s', 'merge', facts, record).kind).toBe('clash')
  })

  it('keeps its trail, and ends a fix that a restart cut short', () => {
    const trail = { sessionId: 's', fixTurns: 1 }
    expect(parseState(stored(trail))?.tasks[0].localMerge?.refused?.clash).toEqual(trail)
    const cut = parseState(stored({ ...trail, fixing: true }))?.tasks[0].localMerge
    expect(cut?.refused?.clash).toEqual({ ...trail, stopped: true })
    expect(localMergeBar('s', 'merge', facts, cut).kind).toBe('clash')
  })

  it.each([
    { sessionId: 's', fixTurns: -1 },
    { sessionId: 's', fixTurns: 1.5 },
    { fixTurns: 1 },
    { sessionId: 's', fixTurns: 1, stopped: false }
  ])('is not loaded with a malformed trail %#', (trail) => {
    expect(parseState(stored(trail))).toBeNull()
  })
})

describe('offersLocalMerge', () => {
  const stateOf = (task: Task, session: Session): AppState =>
    ({ tasks: [task], sessions: [session] }) as unknown as AppState
  const offered = (task: Partial<Task>, patch: Partial<Session> = {}): boolean => {
    const session = sessionOf('s', { taskId: 't', ...patch })
    return offersLocalMerge(stateOf(taskOf('t', task), session), session)
  }

  it('offers the bar under an author’s session whose turn has ended', () => {
    expect(offered({})).toBe(true)
    expect(offered({}, { status: 'running' })).toBe(false)
    expect(offered({}, { status: 'queued' })).toBe(false)
  })

  it('never offers it to orchestrator work, planners, checkers or adopted tasks', () => {
    expect(offered({ builderSessionId: 's' })).toBe(false)
    expect(offered({ orchestratorHome: true })).toBe(false)
    expect(offered({ adopted: true })).toBe(false)
    expect(offered({}, { planner: true })).toBe(false)
    expect(offered({}, { checker: { chain: 'c', item: 'W1', step: 'review', reminders: 0 } })).toBe(
      false
    )
    expect(offered({ builderSessionId: 's', localMerge: { given: true } })).toBe(true)
  })
})

describe('queuePlace', () => {
  const at = '2026-11-20T09:00:00.000Z'
  const events: OrchestratorEvent[] = [
    {
      type: 'goal-added',
      at,
      goal: { id: 'g', text: 'g', source: { kind: 'words' }, urgent: false }
    },
    {
      type: 'goal-added',
      at,
      goal: { id: 'u', text: 'u', source: { kind: 'words' }, urgent: true }
    },
    {
      type: 'tasks-planned',
      at,
      goalId: 'g',
      tasks: ['a', 'b', 'c'].map((id) => ({ id, title: id, dependsOn: [], ...TASK_PLAN }))
    },
    {
      type: 'tasks-planned',
      at,
      goalId: 'u',
      tasks: [{ id: 'd', title: 'd', dependsOn: [], ...TASK_PLAN }]
    },
    ...['a', 'b', 'd'].map((taskId): OrchestratorEvent => ({
      type: 'task-started',
      at,
      taskId,
      molyTaskId: `m-${taskId}`
    })),
    { type: 'task-step-reached', at, taskId: 'a', step: 'merged' }
  ]
  const state = events.reduce(reduceOrchestrator, newOrchestrator('p', []))

  it('counts the started tasks not merged yet, urgent goals first', () => {
    expect(queuePlace(state, 'm-d')).toBe(1)
    expect(queuePlace(state, 'm-b')).toBe(2)
    expect(queuePlace(state, 'm-a')).toBeNull()
    expect(queuePlace(state, 'm-x')).toBeNull()
  })
})

describe('endedCleanly', () => {
  const turn: TurnEnd = {
    started: true,
    retrying: false,
    sessionId: 's',
    origins: ['user'],
    stopReason: 'end_turn',
    error: null,
    finalMessage: ''
  }

  it('takes only a turn that ran to its end without an error and is not retried', () => {
    expect(endedCleanly(turn)).toBe(true)
    expect(endedCleanly({ ...turn, started: false })).toBe(false)
    expect(endedCleanly({ ...turn, retrying: true })).toBe(false)
    expect(endedCleanly({ ...turn, stopReason: 'cancelled' })).toBe(false)
    expect(endedCleanly({ ...turn, stopReason: 'error', error: new Error('cut') })).toBe(false)
  })
})

describe('refusalCleared', () => {
  const ready = { current: 'main', mainDirty: false, uncommitted: [], inTheWay: [] }
  const refused = (kind: LocalMergeRefusal): LocalMergeRecord['refused'] => ({
    kind,
    files: [],
    tip: 'tip-1'
  })

  it('clears a refusal once the folder and worktree are ready and nothing is in the way', () => {
    for (const kind of [
      'uncommitted',
      'unsaved',
      'detached',
      'notOnTarget',
      'untrackedDiffer'
    ] as const)
      expect(refusalCleared(refused(kind), ready, 'main')).toBe(true)
    expect(refusalCleared(refused('uncommitted'), { ...ready, uncommitted: ['a'] }, 'main')).toBe(
      false
    )
    expect(refusalCleared(refused('uncommitted'), { ...ready, mainDirty: true }, 'main')).toBe(
      false
    )
    expect(refusalCleared(refused('notOnTarget'), { ...ready, current: 'other' }, 'main')).toBe(
      false
    )
  })

  it('never clears a clash, files still in the way or no refusal', () => {
    expect(refusalCleared(refused('clash'), ready, 'main')).toBe(false)
    expect(
      refusalCleared(refused('untrackedDiffer'), { ...ready, inTheWay: ['a.txt'] }, 'main')
    ).toBe(false)
    expect(refusalCleared(undefined, ready, 'main')).toBe(false)
  })
})

describe('turnEndAction', () => {
  const branch = {
    tip: 'tip-1',
    ahead: 1,
    inFolder: false,
    target: 'main',
    current: 'main',
    mainDirty: false,
    uncommitted: [],
    inTheWay: []
  }

  it('merges or hands over by the project’s own choice, and does nothing otherwise', () => {
    expect(turnEndAction('merge', branch, false)).toBe('merge')
    expect(turnEndAction('orchestrator', branch, false)).toBe('hand-over')
    expect(turnEndAction('ask', branch, false)).toBeNull()
    expect(turnEndAction('manual', branch, false)).toBeNull()
  })

  it('acts once per branch tip and never on a given task', () => {
    expect(turnEndAction('merge', branch, false, { triedAt: 'tip-1' })).toBeNull()
    expect(turnEndAction('merge', { ...branch, tip: 'tip-2' }, false, { triedAt: 'tip-1' })).toBe(
      'merge'
    )
    expect(turnEndAction('orchestrator', branch, false, { given: true })).toBeNull()
  })

  it('tries a cleared refusal again at the same tip only on Merge on its own', () => {
    const refused = { kind: 'uncommitted' as const, files: [], tip: 'tip-1' }
    const tried = { triedAt: 'tip-1', refused }
    expect(turnEndAction('merge', branch, false, tried)).toBe('merge')
    expect(turnEndAction('orchestrator', branch, false, tried)).toBeNull()
    const dirty = { ...branch, uncommitted: ['a.txt'] }
    expect(turnEndAction('merge', dirty, false, tried)).toBeNull()
    const clash = { ...refused, kind: 'clash' as const }
    expect(turnEndAction('merge', branch, false, { triedAt: 'tip-1', refused: clash })).toBeNull()
  })

  it('waits for the other sessions of the task and needs commits to bring in', () => {
    expect(turnEndAction('merge', branch, true)).toBeNull()
    expect(turnEndAction('merge', { ...branch, ahead: 0 }, false)).toBeNull()
    expect(turnEndAction('merge', { ...branch, inFolder: true }, false)).toBeNull()
  })
})

describe('commitAsks', () => {
  const edit = (
    path: string,
    startedAt: string,
    how: 'diff' | 'input' = 'diff',
    status: 'completed' | 'failed' = 'completed'
  ): ChatItem => ({
    kind: 'tool',
    id: `${path}-${startedAt}`,
    turnId: 'turn',
    title: 'Edit',
    toolName: 'Edit',
    status,
    startedAt,
    content: how === 'diff' ? [{ type: 'diff', path, newText: '' }] : [],
    input: how === 'input' ? { file_path: path } : undefined
  })

  it('gives each file to the session that last edited it and the rest to the fallback', () => {
    const asks = commitAsks(
      ['a.ts', 'b.ts', 'c.ts', 'd.ts'],
      [
        { sessionId: 'one', items: [edit('/wt/a.ts', '1'), edit('/wt/b.ts', '1', 'input')] },
        {
          sessionId: 'two',
          items: [edit('/wt/b.ts', '2'), edit('/wt/d.ts', '2', 'diff', 'failed')]
        }
      ],
      '/wt',
      'bar',
      'mac'
    )
    expect(asks).toEqual([
      { sessionId: 'one', files: ['a.ts'] },
      { sessionId: 'two', files: ['b.ts'] },
      { sessionId: 'bar', files: ['c.ts', 'd.ts'] }
    ])
  })

  it('reads paths relative to the worktree and ignores those outside it', () => {
    const asks = commitAsks(
      ['x.ts', 'src/Jos\u00e9.ts', 'y.ts'],
      [
        {
          sessionId: 'one',
          items: [
            edit('x.ts', '1', 'input'),
            edit('./src/Jose\u0301.ts', '1'),
            edit('/elsewhere/y.ts', '1')
          ]
        }
      ],
      '/wt',
      'bar',
      'mac'
    )
    expect(asks).toEqual([
      { sessionId: 'one', files: ['x.ts', 'src/Jos\u00e9.ts'] },
      { sessionId: 'bar', files: ['y.ts'] }
    ])
  })

  it('asks the Windows session that wrote the file and leaves the rest to the fallback', () => {
    const asks = commitAsks(
      ['hello.txt', 'src/new.txt'],
      [{ sessionId: 'docs', items: [edit('C:\\wt\\src\\new.txt', '1')] }],
      'C:\\wt',
      'builder',
      'windows'
    )
    expect(asks).toEqual([
      { sessionId: 'builder', files: ['hello.txt'] },
      { sessionId: 'docs', files: ['src/new.txt'] }
    ])
  })

  it('uses the last Windows file_path edit and keeps the spelling from git', () => {
    const asks = commitAsks(
      ['src/App.ts', 'src/view.ts'],
      [
        { sessionId: 'one', items: [edit('src/App.ts', '1')] },
        {
          sessionId: 'two',
          items: [edit('c:/WT/src\\APP.ts', '2', 'input'), edit('src\\view.ts', '2', 'input')]
        },
        { sessionId: 'other', items: [edit('C:\\wt-old\\src\\App.ts', '3')] }
      ],
      'C:\\wt',
      'bar',
      'windows'
    )
    expect(asks).toEqual([{ sessionId: 'two', files: ['src/App.ts', 'src/view.ts'] }])
  })

  it.each([
    ['C:\\wt', '/c/wt/src/a.ts'],
    ['C:\\wt', '\\wt\\src\\a.ts'],
    ['\\\\srv\\share\\wt', '\\\\srv\\share\\wt\\src\\a.ts']
  ])('knows a file of %s by the name %s', (worktree, path) => {
    const asks = commitAsks(
      ['src/a.ts'],
      [{ sessionId: 'one', items: [edit(path, '1')] }],
      worktree,
      'bar',
      'windows'
    )
    expect(asks).toEqual([{ sessionId: 'one', files: ['src/a.ts'] }])
  })

  it('resolves a Windows edit relative to the worktree without matching a sibling', () => {
    const asks = commitAsks(
      ['src/a.ts'],
      [
        { sessionId: 'one', items: [edit('.\\src\\a.ts', '1')] },
        { sessionId: 'two', items: [edit('..\\other\\src\\a.ts', '2')] }
      ],
      'C:\\wt',
      'bar',
      'windows'
    )
    expect(asks).toEqual([{ sessionId: 'one', files: ['src/a.ts'] }])
  })
})
