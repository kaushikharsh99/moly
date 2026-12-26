import { CODEX_RUN, OPUS_RUN, SONNET_RUN } from '../../../src/shared/orchestrator/builders'
import { existsSync } from 'node:fs'
import { readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { plannerPrompt } from '../../../src/main/orchestrator/flow'
import { parsePayload } from '../../../src/main/ipc-payload'
import { LinearUnavailable } from '../../../src/main/linear/api'
import type { LinearWorkSource } from '../../../src/main/orchestrator/linear-source'
import type { OrchestratorWork } from '../../../src/main/orchestrator/work'
import { linearTicketOf, type LinearIssue } from '../../../src/shared/orchestrator/linear-work'
import type { OrchestratorGoal, OrchestratorState } from '../../../src/shared/orchestrator/state'
import { planDocumentPath } from '../../../src/shared/orchestrator/plan-check'
import { byId } from '../../../src/shared/by-id'
import type { AppState } from '../../../src/shared/types'
import { t } from '../../../src/renderer/src/strings/t'
import { MAX_GOAL_CHARS } from '../../../src/shared/orchestrator/goal-text'
import { dayOf } from '../../../src/shared/day'
import { runGit } from '../../fixtures/git'
import { TASK_PLAN } from '../../fixtures/orchestrator'
import { sessionOf, taskOf } from '../../fixtures/session'
import {
  builderCommits,
  built,
  created,
  deps,
  draft,
  env,
  GIT_STEP,
  goal,
  goals,
  newWork,
  notice,
  orchestrators,
  plannerOf,
  planWaiting,
  quit,
  readyTask,
  removeAfterTurn,
  repo,
  reported,
  resumeQuitWork,
  sendPrompt,
  sessionsCreated,
  setWork,
  state,
  summary,
  task,
  turn,
  withWorkHarness,
  withHome,
  work,
  worktree
} from './work-harness'

withWorkHarness()

describe('planning a goal', () => {
  const askMe = (): void => {
    orchestrators.dispatch('p', {
      type: 'settings-changed',
      at: new Date().toISOString(),
      settings: { autopilot: 'ask-me' }
    })
  }
  const plan = (): OrchestratorGoal['plan'] => goals()[0].plan
  const epic = [
    draft('Run state store', { id: 'store', complexity: 8 }),
    draft('Orchestrator page', { id: 'page', complexity: 5, after: ['store'] }),
    draft('Storage copy', { id: 'copy', complexity: 2 })
  ]

  it("starts a planner on Opus in the orchestrator's home worktree, named after the goal", async () => {
    withHome()
    await work.addGoal('p', { text: 'Add hello\n\nPrint it once.' })
    expect(sessionsCreated).toEqual([
      {
        taskId: 'home',
        agent: 'claude',
        options: {
          accountId: null,
          startInBackground: true,
          skillFlowId: null,
          model: 'opus',
          effort: null,
          planner: true
        }
      }
    ])
    expect(state.sessions[0]).toMatchObject({ id: 'session-in-home', name: 'Plan · Add hello' })
    expect(plan()).toEqual({ state: 'planning', plannerSessionId: 'session-in-home' })
    expect(sendPrompt).toHaveBeenCalledWith(
      'session-in-home',
      plannerPrompt({ text: 'Add hello\n\nPrint it once.', source: { kind: 'words' } })
    )
    expect(created).toEqual([])
  })

  it('plans a goal a session hands over, kept under the title the session had', async () => {
    withHome()
    state.tasks.push(taskOf('search', { projectId: 'p' }))
    state.sessions.push(sessionOf('chat', { taskId: 'search', name: 'Chat search' }))
    await work.handOverGoal('chat', 'Add\nhello ', 'Print it once.')
    const source = { kind: 'session', sessionId: 'chat', sessionTitle: 'Chat search' } as const
    expect(goals()).toMatchObject([{ text: 'Add hello\n\nPrint it once.', source }])
    expect(plan()).toMatchObject({ state: 'planning', plannerSessionId: 'session-in-home' })
    await expect(work.handOverGoal('gone', 'Add bye', '')).rejects.toThrow(
      t('comms.sessionNotFound')
    )
  })

  it('refuses work from its own conversation, the same work twice and work past the goal limit', async () => {
    withHome()
    state.tasks.push(taskOf('search', { projectId: 'p' }))
    state.sessions.push(
      sessionOf('own', { taskId: 'home' }),
      sessionOf('chat', { taskId: 'search' })
    )
    await expect(work.handOverGoal('own', 'Add hello', '')).rejects.toThrow(
      t('orchestrator.handOver.ownConversation')
    )
    await work.handOverGoal('chat', 'Add hello', 'Print it.')
    await expect(work.handOverGoal('chat', 'Add  hello', 'Print it. ')).rejects.toThrow(
      t('orchestrator.handOver.given')
    )
    await expect(work.handOverGoal('chat', 'Add bye', 'x'.repeat(MAX_GOAL_CHARS))).rejects.toThrow(
      t('orchestrator.handOver.tooLong', { max: MAX_GOAL_CHARS })
    )
    expect(goals()).toHaveLength(1)
  })

  it('refuses a goal or a handed over goal with the ticket or W number of one on the board', async () => {
    withHome()
    state.tasks.push(taskOf('search', { projectId: 'p' }))
    state.sessions.push(sessionOf('chat', { taskId: 'search' }))
    await work.addGoal('p', { text: 'W45 · Done goals\n\nAfter W12.' })
    const refused = t('orchestrator.goalThere.refused', {
      title: 'W45 · Done goals',
      state: t('orchestrator.goalThere.state.planning')
    })
    await expect(work.addGoal('p', { text: 'ENG-562 W45 · Done goals' })).rejects.toThrow(refused)
    await expect(work.handOverGoal('chat', 'Finish W45', 'Rest of it.')).rejects.toThrow(refused)
    await work.addGoal('p', { text: 'W12 · Quoted in a body' })
    expect(goals().map(({ text }) => text)).toEqual([
      'W45 · Done goals\n\nAfter W12.',
      'W12 · Quoted in a body'
    ])
  })

  it('plans on Opus also when the space lists no Claude account', async () => {
    withHome()
    Object.assign(state.spaces[0].identity, { codexAccountIds: ['x1'] })
    state.aiAccounts = [
      {
        id: 'x1',
        vendor: 'codex',
        label: 'x1',
        configDir: '/accounts/x1',
        email: null,
        createdAt: new Date().toISOString()
      }
    ]
    await work.addGoal('p', { text: 'Add hello' })
    expect(sessionsCreated.map(({ agent, options }) => [agent, options.model])).toEqual([
      ['claude', 'opus']
    ])
  })

  it('plans on the agent, model and effort chosen for the planner', async () => {
    withHome()
    orchestrators.dispatch('p', {
      type: 'settings-changed',
      at: new Date().toISOString(),
      settings: {
        whoBuilds: {
          levels: [{ ...OPUS_RUN, upTo: 10 }],
          planner: { agent: 'codex', model: 'gpt-5.1', effort: 'high' }
        }
      }
    })
    await work.addGoal('p', { text: 'Add hello' })
    expect(sessionsCreated).toEqual([
      {
        taskId: 'home',
        agent: 'codex',
        options: expect.objectContaining({ model: 'gpt-5.1', effort: 'high', planner: true })
      }
    ])
  })

  it('brings the home worktree up to main before each planner, and says when it cannot', async () => {
    await work.addGoal('p', { text: 'First' })
    const commit = async (cwd: string, file: string): Promise<void> => {
      await writeFile(join(cwd, file), `${file}\n`)
      await runGit(env, cwd, 'add', file)
      await runGit(env, cwd, 'commit', '-m', file)
    }
    await commit(repo, 'merged.txt')
    await work.addGoal('p', { text: 'Second' })
    expect(existsSync(join(worktree(), 'merged.txt'))).toBe(true)
    expect(reported).toEqual([])

    await commit(worktree(), 'home.txt')
    await commit(repo, 'later.txt')
    await work.addGoal('p', { text: 'Third' })
    expect(existsSync(join(worktree(), 'later.txt'))).toBe(false)
    expect(reported).toEqual([expect.stringContaining('behind main')])
    expect(goals()[2].plan).toMatchObject({
      state: 'planning',
      plannerSessionId: expect.any(String)
    })
  })

  it('makes the home worktree for the first planner when the project has none', async () => {
    await work.addGoal('p', { text: 'Add hello' })
    expect(created).toEqual([
      {
        input: { projectId: 'p', title: 'Repo', agent: 'claude', orchestratorHome: true },
        options: expect.objectContaining({ model: 'opus', planner: true })
      }
    ])
    expect(plan()).toEqual({ state: 'planning', plannerSessionId: 'session' })
  })

  it('on full autopilot starts a checked plan in order, each task with the builder its complexity gets', async () => {
    withHome()
    await work.addGoal('p', { text: 'Orchestrated runs' })
    expect(await work.submitPlan('p', plannerOf(), epic, summary())).toBe('planned')
    expect(plan()).toEqual({ state: 'planned' })
    const [store, page, copy] = orchestrators.get('p').tasks
    expect([store, page, copy].map(({ title, builder: who }) => [title, who])).toEqual([
      ['Run state store', OPUS_RUN],
      ['Orchestrator page', SONNET_RUN],
      ['Storage copy', CODEX_RUN]
    ])
    expect(page.dependsOn).toEqual([store.id])
    expect(page.status).toBe('queued')
    expect(created.map(({ input, options }) => [input.title, input.agent, options.model])).toEqual([
      ['Run state store', 'claude', 'opus'],
      ['Storage copy', 'codex', null]
    ])
  })

  it('refuses a plan with tasks that wait on each other, and keeps waiting for a plan', async () => {
    withHome()
    await work.addGoal('p', { text: 'Orchestrated runs' })
    const circle = [draft('a', { after: ['b'] }), draft('b', { after: ['a'] })]
    await expect(work.submitPlan('p', plannerOf(), circle, summary())).rejects.toThrow(
      t('orchestrator.agent.planner.refused.circle', { tasks: 'a → b → a' })
    )
    await expect(
      work.submitPlan('p', plannerOf(), [draft('a', { after: ['ghost'] })], summary())
    ).rejects.toThrow(t('orchestrator.agent.planner.refused.unknown', { task: 'a', id: 'ghost' }))
    expect(plan().state).toBe('planning')
    expect(orchestrators.get('p').tasks).toEqual([])
    expect(await work.submitPlan('p', plannerOf(), [draft('a')], summary())).toBe('planned')
  })

  it('takes a plan only from the planner of a goal that waits for one', async () => {
    await goal()
    await expect(
      work.submitPlan('p', 'session-in-home', [draft('again')], summary())
    ).rejects.toThrow(t('orchestrator.agent.planner.refused.notPlanning'))
    await expect(work.submitPlan('p', 'builder', [draft('again')], summary())).rejects.toThrow(
      t('orchestrator.agent.planner.refused.notPlanning')
    )
    expect(orchestrators.get('p').tasks).toHaveLength(1)
  })

  it('in Ask me holds the plan for Approve; dropped tasks stay out and a chosen builder builds', async () => {
    withHome()
    askMe()
    await work.addGoal('p', { text: 'Orchestrated runs' })
    expect(await work.submitPlan('p', plannerOf(), epic, summary())).toBe('proposed')
    expect(created).toEqual([])
    const proposal = plan()
    if (proposal.state !== 'proposed') throw new Error('No proposal')
    const [store, page, copy] = proposal.tasks
    work.editPlan('p', { goalId: goals()[0].id, taskId: store.id, dropped: true })
    work.editPlan('p', { goalId: goals()[0].id, taskId: copy.id, builder: OPUS_RUN })
    await work.approvePlan('p', goals()[0].id)
    expect(
      orchestrators.get('p').tasks.map(({ id, builder: who, dependsOn }) => [id, who, dependsOn])
    ).toEqual([
      [page.id, SONNET_RUN, []],
      [copy.id, OPUS_RUN, []]
    ])
    expect(created.map(({ input, options }) => [input.title, options.model])).toEqual([
      ['Orchestrator page', 'sonnet'],
      ['Storage copy', 'opus']
    ])
  })

  it("sends the author's changes to the same planner, and a new plan replaces the old", async () => {
    withHome()
    askMe()
    await work.addGoal('p', { text: 'Orchestrated runs' })
    const planner = plannerOf()
    await work.submitPlan('p', planner, epic, summary())
    await work.changePlan('p', goals()[0].id, 'Leave out the copy')
    expect(sendPrompt).toHaveBeenLastCalledWith(
      planner,
      t('orchestrator.agent.planner.changes', { changes: 'Leave out the copy' })
    )
    expect(plan()).toEqual({ state: 'planning', plannerSessionId: planner })
    await work.submitPlan('p', planner, epic.slice(0, 2), summary())
    expect(plan()).toMatchObject({ state: 'proposed', tasks: [{ title: 'Run state store' }, {}] })
    await work.approvePlan('p', goals()[0].id)
    await expect(work.changePlan('p', goals()[0].id, 'More')).rejects.toThrow(
      t('orchestrator.agent.refused.replanStarted', { tasks: 'Run state store' })
    )
  })

  it('gives the changes to a new planner when the one that planned is gone', async () => {
    withHome()
    askMe()
    await work.addGoal('p', { text: 'Orchestrated runs' })
    await work.submitPlan('p', plannerOf(), epic, summary())
    state.sessions = state.sessions.filter(({ id }) => id !== 'session-in-home')
    await work.changePlan('p', goals()[0].id, 'Smaller')
    expect(plannerOf()).toBe('session-in-home-2')
    expect(sendPrompt).toHaveBeenLastCalledWith(
      'session-in-home-2',
      `${plannerPrompt(goals()[0])}\n\n${t('orchestrator.agent.planner.changes', { changes: 'Smaller' })}`
    )
  })

  describe('re-planning a planned goal', () => {
    async function plannedGoals(): Promise<void> {
      withHome()
      await work.addGoal('p', { text: 'Orchestrated runs' })
      await work.addGoal('p', { text: 'Add bye' })
      orchestrators.dispatch('p', {
        type: 'tasks-planned',
        at: new Date().toISOString(),
        goalId: goals()[0].id,
        tasks: [
          { id: 'a', title: 'First', dependsOn: [], ...TASK_PLAN },
          { id: 'b', title: 'Second', dependsOn: ['a'], ...TASK_PLAN }
        ]
      })
    }
    const taskTitles = (): string[] => orchestrators.get('p').tasks.map(({ title }) => title)

    it('drops the queued tasks, keeps the goal in its place and plans it again', async () => {
      await plannedGoals()
      const [first, second] = goals()
      await work.changePlan('p', first.id, 'Fold them into one')
      expect(goals().map(({ id }) => id)).toEqual([first.id, second.id])
      expect(taskTitles()).toEqual([])
      expect(plan()).toEqual({ state: 'planning', plannerSessionId: 'session-in-home-3' })
      expect(sendPrompt).toHaveBeenLastCalledWith(
        'session-in-home-3',
        `${plannerPrompt(first)}\n\n${t('orchestrator.agent.planner.changes', { changes: 'Fold them into one' })}`
      )
    })

    it('names the tasks that started and leaves the plan as it was', async () => {
      await plannedGoals()
      orchestrators.dispatch('p', {
        type: 'task-started',
        at: new Date().toISOString(),
        taskId: 'a',
        molyTaskId: 'moly-task'
      })
      await expect(work.changePlan('p', goals()[0].id, 'Smaller')).rejects.toThrow(
        t('orchestrator.agent.refused.replanStarted', { tasks: 'First' })
      )
      expect(taskTitles()).toEqual(['First', 'Second'])
      expect(plan()).toEqual({ state: 'planned' })
    })

    it('plans again without onlyNotStarted once the tasks that started are put aside', async () => {
      await plannedGoals()
      for (const event of [
        { type: 'task-started' as const, taskId: 'a', molyTaskId: 'moly-task' },
        { type: 'task-put-aside' as const, taskId: 'a' }
      ])
        orchestrators.dispatch('p', { ...event, at: new Date().toISOString() })
      await work.changePlan('p', goals()[0].id, 'Smaller')
      expect(taskTitles()).toEqual(['First'])
      expect(plan()).toMatchObject({ state: 'planning' })
      expect(sendPrompt).toHaveBeenLastCalledWith(
        'session-in-home-3',
        `${plannerPrompt(goals()[0])}\n\n${t('orchestrator.agent.planner.changes', { changes: 'Smaller' })}`
      )
    })

    it('with onlyNotStarted removes only the tasks that have not started and tells the planner', async () => {
      await plannedGoals()
      orchestrators.dispatch('p', {
        type: 'task-started',
        at: new Date().toISOString(),
        taskId: 'a',
        molyTaskId: 'moly-task'
      })
      await work.changePlan('p', goals()[0].id, 'Smaller', true)
      expect(taskTitles()).toEqual(['First'])
      expect(sendPrompt).toHaveBeenLastCalledWith(
        'session-in-home-3',
        `${plannerPrompt(goals()[0])}\n\n${t('orchestrator.agent.planner.changes', { changes: 'Smaller' })}\n\n${t('orchestrator.agent.planner.keptTasks', { tasks: '- First' })}`
      )
    })
  })

  describe('deleting a goal', () => {
    it('removes a goal being planned with its planner, and refuses the plan it gives later', async () => {
      withHome()
      await work.addGoal('p', { text: 'Orchestrated runs' })
      const planner = plannerOf()
      await work.addGoal('p', { text: 'Add bye' })
      const [first, second] = goals()
      await work.deleteGoal('p', first.id)
      expect(goals().map(({ id }) => id)).toEqual([second.id])
      expect(removeAfterTurn).toHaveBeenCalledWith(planner)
      await expect(work.submitPlan('p', planner, epic, summary())).rejects.toThrow(
        t('orchestrator.agent.planner.refused.notPlanning')
      )
      expect(orchestrators.get('p').tasks).toEqual([])
    })

    it('removes the queued tasks of a planned goal, and refuses one with a task that started, also once put aside', async () => {
      withHome()
      await work.addGoal('p', { text: 'Orchestrated runs' })
      await work.addGoal('p', { text: 'Add bye' })
      const [first, second] = goals()
      const at = new Date().toISOString()
      for (const [goal, id, title] of [
        [first, 'a', 'First'],
        [second, 'b', 'Second']
      ] as const)
        orchestrators.dispatch('p', {
          type: 'tasks-planned',
          at,
          goalId: goal.id,
          tasks: [{ id, title, dependsOn: [], ...TASK_PLAN }]
        })
      orchestrators.dispatch('p', { type: 'task-started', at, taskId: 'a', molyTaskId: 'moly' })
      orchestrators.dispatch('p', { type: 'task-put-aside', at, taskId: 'a' })
      await expect(work.deleteGoal('p', first.id)).rejects.toThrow(
        t('orchestrator.agent.refused.deleteStarted', { tasks: 'First' })
      )
      await work.deleteGoal('p', second.id)
      expect(goals().map(({ id }) => id)).toEqual([first.id])
      expect(orchestrators.get('p').tasks.map(({ title }) => title)).toEqual(['First'])
    })
  })

  it('fails the plan when the planner ends without one, and plans again when the author asks', async () => {
    withHome()
    await work.addGoal('p', { text: 'Add hello' })
    work.onTurnEnd(turn({ sessionId: plannerOf(), retrying: true }))
    work.onTurnEnd(turn({ sessionId: plannerOf() }))
    await vi.waitFor(() => expect(plan()).toEqual({ state: 'failed', reason: 'no-plan' }))
    await work.planAgain('p', goals()[0].id)
    expect(plan()).toEqual({ state: 'planning', plannerSessionId: 'session-in-home-2' })
    work.onTurnEnd(
      turn({ sessionId: 'session-in-home-2', error: new Error('crash'), stopReason: null })
    )
    await vi.waitFor(() => expect(plan()).toEqual({ state: 'failed', reason: 'stopped' }))
    await work.planAgain('p', goals()[0].id)
    await expect(work.planAgain('p', goals()[0].id)).rejects.toThrow(
      t('errors.orchestrator.notFailed', { id: goals()[0].id })
    )
  })

  it('on the switch to full autopilot starts the plans that wait for Approve', async () => {
    withHome()
    askMe()
    await work.addGoal('p', { text: 'Orchestrated runs' })
    await work.submitPlan('p', plannerOf(), epic, summary())
    await work.changeSettings('p', { autopilot: 'full' })
    expect(plan()).toEqual({ state: 'planned' })
    expect(created.map(({ input }) => input.title)).toEqual(['Run state store', 'Storage copy'])
  })

  it('removes a planner once its plan is approved, used or failed, and keeps one whose plan waits', async () => {
    withHome()
    askMe()
    await work.addGoal('p', { text: 'Orchestrated runs' })
    const proposer = plannerOf()
    await work.submitPlan('p', proposer, epic, summary())
    await work.reconcile('p')
    expect(removeAfterTurn).not.toHaveBeenCalled()
    await work.approvePlan('p', goals()[0].id)
    expect(removeAfterTurn).toHaveBeenCalledWith(proposer)

    orchestrators.dispatch('p', {
      type: 'settings-changed',
      at: new Date().toISOString(),
      settings: { autopilot: 'full' }
    })
    await work.addGoal('p', { text: 'Second goal' })
    const inTurn = plannerOf()
    byId(state.sessions, inTurn, 'session').status = 'running'
    await work.submitPlan('p', inTurn, [draft('Second goal')], summary())
    expect(removeAfterTurn).not.toHaveBeenCalledWith(inTurn)
    work.onTurnEnd(turn({ sessionId: inTurn }))
    await vi.waitFor(() => expect(removeAfterTurn).toHaveBeenCalledWith(inTurn))

    await work.addGoal('p', { text: 'Third goal' })
    const failing = plannerOf()
    work.onTurnEnd(turn({ sessionId: failing }))
    await vi.waitFor(() => expect(removeAfterTurn).toHaveBeenCalledWith(failing))
    expect(goals()[2].plan).toEqual({ state: 'failed', reason: 'no-plan' })
  })

  it('reports nothing when quitting refuses to remove a planner', async () => {
    withHome()
    askMe()
    await work.addGoal('p', { text: 'Orchestrated runs' })
    await work.submitPlan('p', plannerOf(), epic, summary())
    removeAfterTurn.mockImplementationOnce(async () => {
      quit.abort()
      throw new Error(t('errors.quitting'))
    })
    await work.approvePlan('p', goals()[0].id)
    // Awaited after the orchestrator's own handler was attached, so that one has run by now.
    await expect(removeAfterTurn.mock.results[0].value).rejects.toThrow(t('errors.quitting'))
    expect(reported).toEqual([])
  })

  it('keeps a goal planning when quitting refuses its planner the goal or its held work', async () => {
    withHome()
    const refused = async (): Promise<never> => {
      quit.abort()
      throw new Error(t('errors.quitting'))
    }
    sendPrompt.mockImplementationOnce(refused)
    await work.addGoal('p', { text: 'Add hello' })
    expect(sendPrompt).toHaveBeenCalledTimes(1)
    expect(goals()[0].plan.state).toBe('planning')

    byId(state.sessions, plannerOf(), 'session').quitWork = []
    resumeQuitWork.mockImplementationOnce(refused)
    await work.reconcile('p')
    expect(resumeQuitWork).toHaveBeenCalledWith(plannerOf())
    expect(goals()[0].plan.state).toBe('planning')
    expect(reported).toEqual([])
  })

  it('fails the plan and says why when its planner cannot start', async () => {
    withHome()
    setWork(
      newWork({
        sessions: {
          ...deps().sessions,
          createSession: async () => {
            throw new Error('No sign-in')
          }
        }
      })
    )
    await work.addGoal('p', { text: 'Add hello' })
    expect(plan()).toEqual({ state: 'failed', reason: 'not-started' })
    expect(reported).toEqual(['No sign-in'])
  })

  it('reconciling gives a stopped planner a new one, resumes one a quit held, and leaves a running one', async () => {
    withHome()
    await work.addGoal('p', { text: 'Add hello' })
    const planner = (): AppState['sessions'][number] => byId(state.sessions, plannerOf(), 'session')
    planner().status = 'running'
    await work.reconcile('p')
    expect(plannerOf()).toBe('session-in-home')

    planner().quitWork = []
    await work.reconcile('p')
    expect(resumeQuitWork).toHaveBeenCalledWith('session-in-home')
    expect(plannerOf()).toBe('session-in-home')

    planner().quitWork = undefined
    planner().status = 'idle'
    await work.reconcile('p')
    expect(plannerOf()).toBe('session-in-home-2')
    expect(removeAfterTurn).toHaveBeenCalledWith('session-in-home')
  })

  it('reconciling leaves a planner that was handed over to a session at work', async () => {
    withHome()
    await work.addGoal('p', { text: 'Add hello' })
    const first = plannerOf()
    byId(state.sessions, first, 'session').supersededBy = 'successor'
    state.sessions.push(
      sessionOf('successor', { taskId: 'home', planner: true, status: 'running' })
    )
    await work.reconcile('p')
    expect(plannerOf()).toBe(first)
    expect(sessionsCreated).toHaveLength(1)
    expect(removeAfterTurn).not.toHaveBeenCalled()
  })
})

describe('the plan check', () => {
  const settings = (patch: Partial<OrchestratorState['settings']>): void => {
    orchestrators.dispatch('p', {
      type: 'settings-changed',
      at: new Date().toISOString(),
      settings: patch
    })
  }
  const plan = (): OrchestratorGoal['plan'] => goals()[0].plan
  const planner = (): AppState['sessions'][number] =>
    byId(state.sessions, 'session-in-home', 'session')
  const document = (): string => join(repo, planDocumentPath(goals()[0].id))
  // The planner as the session manager makes it with the plan check: its flow checks apart over
  // the plan document.
  async function checkedGoal(): Promise<void> {
    withHome()
    settings({ planChecks: 'Plan review' })
    await work.addGoal('p', { text: 'Add hello' })
    planner().planner = true
    planner().skillFlow = {
      name: 'Plan review',
      skills: ['alpha', 'beta'],
      fresh: { document: planDocumentPath(goals()[0].id) }
    }
  }
  // Every check of the planner's newest item is in, with remarks about the plan or none.
  function checksIn(remarks: boolean): void {
    const item = planner().work?.items.at(-1)
    if (!item) throw new Error('No item')
    item.steps = item.steps.map((step) => ({ ...step, status: 'passed' }))
    item.fixes = remarks ? 'waiting' : 'none'
  }

  it('gives a planner the flow it names, checking apart over its plan document', async () => {
    await checkedGoal()
    expect(sessionsCreated[0].options).toMatchObject({
      skillFlowId: 'plan-flow',
      freshChecks: { document: planDocumentPath(goals()[0].id) }
    })
  })

  it.each([
    ['Build flow', 'orchestrator.planChecksFlowWrongKind'],
    ['Gone', 'orchestrator.planChecksFlowGone']
  ] as const)(
    'fails to start the planner when the plan check names %s, not a plan preset',
    async (name, message) => {
      withHome()
      settings({ planChecks: name })
      await work.addGoal('p', { text: 'Add hello' })
      expect(plan()).toEqual({ state: 'failed', reason: 'not-started' })
      expect(reported).toEqual([t(message, { name })])
    }
  )

  it('checks the plan in fresh sessions over its document, and starts it once the check passes', async () => {
    await checkedGoal()
    expect(await work.submitPlan('p', 'session-in-home', [draft('Add hello')], summary())).toBe(
      'checking'
    )
    expect(plan()).toMatchObject({ state: 'checking', tasks: [{ title: 'Add hello' }] })
    expect(built).toHaveBeenCalledWith('session-in-home', { title: 'Plan · Add hello' })
    expect(await readFile(document(), 'utf8')).toContain('## 1. Add hello')
    expect(created).toEqual([])

    await work.planChecked('checker-alpha')
    expect(plan().state).toBe('checking')
    checksIn(false)
    await work.planChecked('session-in-home')
    expect(plan()).toEqual({ state: 'planned' })
    expect(task()).toMatchObject({ title: 'Add hello', step: 'building' })
    expect(existsSync(document())).toBe(false)
  })

  it('sends the first remarks back to the planner, and asks the author when the next plan fails too', async () => {
    await checkedGoal()
    await work.submitPlan('p', 'session-in-home', [draft('Add hello')], summary())
    checksIn(true)
    expect(await work.planChecked('session-in-home')).toBe(true)
    expect(plan()).toEqual({
      state: 'planning',
      plannerSessionId: 'session-in-home',
      checkFailed: true
    })
    await expect(
      work.submitPlan('p', 'session-in-home', [draft('Add hello')], summary())
    ).rejects.toThrow(t('orchestrator.agent.planner.refused.remarksOpen'))

    const item = planner().work?.items.at(-1)
    if (item) item.state = 'done'
    // The checkers of the first round went once they reported.
    state.sessions = state.sessions.filter(({ checker }) => !checker)
    // A check settled before the second round's item opens does not read the first round's.
    const openItem = built.getMockImplementation()
    let before: string | undefined
    built.mockImplementationOnce(async (builderId, input) => {
      await work.planChecked('session-in-home')
      before = plan().state
      await openItem?.(builderId, input)
    })
    expect(await work.submitPlan('p', 'session-in-home', [draft('Say hello')], summary())).toBe(
      'checking'
    )
    expect(before).toBe('checking')
    checksIn(true)
    expect(await work.planChecked('session-in-home')).toBe(false)
    expect(plan()).toMatchObject({
      state: 'proposed',
      held: 'check-failed',
      tasks: [{ title: 'Say hello', dropped: false }]
    })
    expect(created).toEqual([])
    await work.approvePlan('p', goals()[0].id)
    expect(task()).toMatchObject({ title: 'Say hello', step: 'building' })
  })

  it('asks the author when no checker is on the plan any more', async () => {
    await checkedGoal()
    await work.submitPlan('p', 'session-in-home', [draft('Add hello')], summary())
    for (const step of ['alpha', 'beta'])
      Object.assign(byId(state.sessions, `checker-${step}`, 'session'), { removing: true })
    await work.onTurnEnd(turn({ sessionId: 'checker-alpha' }))
    expect(plan()).toMatchObject({ state: 'proposed', held: 'check-stopped' })
  })

  it('asks the author when the check cannot start', async () => {
    await checkedGoal()
    built.mockRejectedValueOnce(new Error('No checks file'))
    expect(await work.submitPlan('p', 'session-in-home', [draft('Add hello')], summary())).toBe(
      'checking'
    )
    expect(plan()).toMatchObject({ state: 'proposed', held: 'check-stopped' })
    expect(reported).toContain('No checks file')
    expect(existsSync(document())).toBe(false)
  })

  it('holds a plan being checked for the author, who approves it', async () => {
    await checkedGoal()
    await work.submitPlan('p', 'session-in-home', [draft('Add hello')], summary())
    await work.holdPlan('p', goals()[0].id)
    expect(plan()).toMatchObject({ state: 'proposed', held: 'author' })
    expect(removeAfterTurn).toHaveBeenCalledWith('checker-alpha')
    expect(removeAfterTurn).toHaveBeenCalledWith('checker-beta')
    expect(existsSync(document())).toBe(false)
    checksIn(true)
    expect(await work.planChecked('session-in-home')).toBe(false)
    expect(plan()).toMatchObject({ state: 'proposed', held: 'author' })
    await work.changeSettings('p', { autopilot: 'full' })
    expect(plan().state).toBe('proposed')
    await expect(work.holdPlan('p', goals()[0].id)).rejects.toThrow(
      t('orchestrator.plan.notChecking')
    )
  })

  it('uses the plan at once in Ask me without a check, and on full when the planner has none', async () => {
    withHome()
    await work.addGoal('p', { text: 'Add hello' })
    settings({ planChecks: 'Plan review' })
    expect(await work.submitPlan('p', plannerOf(), [draft('Add hello')], summary())).toBe('planned')
    expect(built).not.toHaveBeenCalled()
  })

  it('keeps waiting for the plan when the planner ends its turn with the remarks queued', async () => {
    await checkedGoal()
    await work.submitPlan('p', 'session-in-home', [draft('Add hello')], summary())
    checksIn(true)
    await work.planChecked('session-in-home')
    state.pendingPrompts.push({
      id: 'remarks',
      sessionId: 'session-in-home',
      status: 'queued',
      startsTurn: true
    } as AppState['pendingPrompts'][number])
    work.onTurnEnd(turn({ sessionId: 'session-in-home' }))
    await work.reconcile('p')
    expect(plan().state).toBe('planning')
  })
})

it('accepts only a known source at the IPC boundary', () => {
  expect(() => parsePayload('setOrchestratorTakesWorkFrom', ['p', 'everything'])).toThrow()
  expect(() => parsePayload('setOrchestratorTakesWorkFrom', ['p', 'whole-backlog'])).toThrow()
})

describe('Linear as a source of work', () => {
  const issue = (id: string, children: LinearIssue['children'] = []): LinearIssue => ({
    id,
    title: `Title ${id}`,
    url: `https://linear.app/x/issue/${id}`,
    status: { name: 'Todo', type: 'unstarted' },
    children
  })
  let issues: LinearIssue[] | null | Error
  let moves: string[]
  let readCount: number
  let labels: string[]
  let statuses: Map<string, { name: string; type: string }> | Error

  const linear: LinearWorkSource = {
    ticketStates: async (_project, ids) => {
      if (statuses instanceof Error) throw statuses
      const known = [...statuses].filter(([id]) => ids.includes(id))
      return new Map(known)
    },
    readyIssues: async (_project, label) => {
      readCount += 1
      labels.push(label)
      if (issues instanceof Error) throw issues
      return issues
    },
    moveIssue: async (_project, id, stage, title, commentBody) => {
      moves.push([id, stage, title, commentBody].filter(Boolean).join(' '))
    }
  }
  const linked = (): OrchestratorWork => newWork({ linear })

  beforeEach(() => {
    issues = []
    moves = []
    readCount = 0
    labels = []
    statuses = new Map()
    setWork(linked())
  })

  it('builds a labelled issue as a task of its own, and an epic through its open children', async () => {
    const done = { ...issue('M-4'), status: { name: 'Done', type: 'completed' } }
    issues = [issue('M-1'), issue('M-2', [issue('M-3'), done])]
    withHome()
    await work.checkSources(['p'])
    expect(orchestrators.get('p').goals.map(({ source }) => source)).toMatchObject([
      { kind: 'ticket', ticket: { id: 'M-1' } },
      { kind: 'ticket', ticket: { id: 'M-3' } }
    ])
    await planWaiting()
    expect(orchestrators.get('p').tasks.map(({ title, step }) => [title, step])).toEqual([
      ['Title M-1', 'building'],
      ['Title M-3', 'building']
    ])
    expect(created[0].input).toMatchObject({
      ticket: { provider: 'linear', id: 'M-1', title: 'Title M-1' }
    })
  })

  it('passes over a ticket whose W number is already on the board, without using a free slot', async () => {
    orchestrators.dispatch('p', {
      type: 'settings-changed',
      at: new Date().toISOString(),
      settings: { tasksAtOnce: 3 }
    })
    await work.addGoal('p', { text: 'W45 · Done goals' })
    issues = [
      { ...issue('M-1'), title: 'W45 · Done goals' },
      issue('M-2'),
      issue('M-3'),
      issue('M-4')
    ]
    await work.checkSources(['p'])
    await work.checkSources(['p'])
    expect(goals().map(({ source }) => linearTicketOf(source)?.id ?? null)).toEqual([
      null,
      'M-2',
      'M-3'
    ])
  })

  it('drops a waiting goal whose ticket is closed, with the reason, and never starts its tasks', async () => {
    issues = [issue('M-1')]
    await work.checkSources(['p'])
    statuses = new Map([['M-1', { name: 'Done', type: 'completed' }]])
    await work.checkSources(['p'])
    expect(goals()[0].dropped).toMatchObject({ reason: 'ticket-closed', detail: 'Done' })
    expect(orchestrators.get('p').tasks).toEqual([])
  })

  it('drops nothing, and says so once, when Linear cannot be read', async () => {
    await work.openSession('p')
    issues = [issue('M-1')]
    await work.checkSources(['p'])
    issues = []
    statuses = new LinearUnavailable()
    await work.checkSources(['p'])
    await work.checkSources(['p'])
    expect(goals()[0].dropped).toBeUndefined()
    expect(notice).toHaveBeenCalledTimes(1)
    expect(notice).toHaveBeenCalledWith('session', t('orchestrator.linear.offline'))
  })

  it('drops a waiting goal whose work was merged into main, but not one that main only mentions', async () => {
    await work.addGoal('p', { text: 'W300 · Merged work' })
    await work.addGoal('p', { text: 'W301 · Only mentioned' })
    await runGit(env, repo, 'commit', '--allow-empty', '-m', "Merge branch 'w300-merged-work'")
    await runGit(env, repo, 'commit', '--allow-empty', '-m', 'Follow up on W301 later')
    await work.checkSources(['p'])
    const [merged, mentioned] = goals()
    expect(merged.dropped).toMatchObject({ reason: 'in-main', detail: expect.any(String) })
    expect(mentioned.dropped).toBeUndefined()
  })

  it('does not take a cancelled ticket again, also after a restart', async () => {
    issues = [issue('M-1')]
    await work.checkSources(['p'])
    await planWaiting()
    await work.cancelGoal('p', orchestrators.get('p').goals[0].id)
    await work.checkSources(['p'])
    await linked().checkSources(['p'])
    expect(orchestrators.get('p').goals).toEqual([])
  })

  it('takes a ticket once, also after a restart, and nothing when it takes only what it is given', async () => {
    issues = [issue('M-1')]
    await work.checkSources(['p'])
    await work.checkSources(['p'])
    await linked().checkSources(['p'])
    expect(orchestrators.get('p').goals).toHaveLength(1)

    issues = [issue('M-1'), issue('M-2')]
    await work.setTakesWorkFrom('p', 'only-given')
    readCount = 0
    await work.checkSources(['p'])
    expect(readCount).toBe(0)
    expect(orchestrators.get('p').goals).toHaveLength(1)
  })

  it('moves the ticket to In Progress, In Review and Done as its task goes', async () => {
    issues = [issue('M-1')]
    withHome()
    await work.checkSources(['p'])
    await planWaiting()
    await vi.waitFor(() => expect(moves).toEqual(['M-1 building Title M-1']))
    await builderCommits()
    work.onTurnEnd(turn())
    await vi.waitFor(() => expect(moves.at(-1)).toBe('M-1 ready Title M-1'))
    await work.accept('p', task().id)
    await work.dispose()
    expect(moves).toEqual(['M-1 building Title M-1', 'M-1 ready Title M-1', 'M-1 merged Title M-1'])
  })

  it('reads with the label the author picked', async () => {
    await work.setLinearLabel('p', '  Agents ok ')
    expect(labels.at(-1)).toBe('Agents ok')
    expect(orchestrators.get('p').settings.linearLabel).toBe('Agents ok')
  })

  it('reads with Ready for agents until the author picks another label', async () => {
    await work.checkSources(['p'])
    expect(labels).toEqual(['Ready for agents'])
  })

  it('moves the ticket to Done when a restart finds its branch already merged', async () => {
    issues = [issue('M-1')]
    withHome()
    await work.checkSources(['p'])
    await planWaiting()
    await vi.waitFor(() => expect(moves).toEqual(['M-1 building Title M-1']))
    await builderCommits()
    await runGit(env, repo, 'merge', '--no-ff', '-m', 'Merge', 'add-hello')
    await linked().reconcile('p')
    await work.dispose()
    expect(moves.at(-1)).toBe('M-1 merged Title M-1')
  })

  it('moves the ticket to Done with no code change only once the author closes its task', async () => {
    issues = [issue('M-1')]
    withHome()
    await work.checkSources(['p'])
    await planWaiting()
    await work.onTurnEnd(turn())
    await vi.waitFor(() => expect(task().noChangeFound).toBeDefined(), GIT_STEP)
    await work.checkSources(['p'])
    expect(moves.at(-1)).toBe('M-1 ready Title M-1')
    await work.closeUnchanged('p', task().id)
    await work.dispose()
    expect(moves.at(-1)).toBe(
      `M-1 merged Title M-1 ${t('orchestrator.linear.comment.closedUnchanged', {
        reason: t('orchestrator.noChangeUnexplained')
      })}`
    )
  })

  it('accepts a task while a read of Linear is still waiting', async () => {
    let hold = false
    const releases: (() => void)[] = []
    const readyIssues: LinearWorkSource['readyIssues'] = (projectId, label) =>
      hold
        ? new Promise((resolve) => releases.push(() => resolve([])))
        : linear.readyIssues(projectId, label)
    setWork(newWork({ linear: { ...linear, readyIssues } }))
    await readyTask()
    hold = true
    const reading = work.checkSources(['p'])
    await work.accept('p', task().id)
    expect(task().step).toBe('merged')
    for (const release of releases) release()
    await reading
  })

  it('takes nothing from a read of Linear that ends after a quit disposed the work', async () => {
    let release = (): void => {}
    const readyIssues: LinearWorkSource['readyIssues'] = () =>
      new Promise((resolve) => (release = () => resolve([issue('M-1')])))
    setWork(newWork({ linear: { ...linear, readyIssues } }))
    const reading = work.checkSources(['p'])
    await work.dispose()
    release()
    await reading
    expect(goals()).toEqual([])
  })

  it('leaves a goal in words without a ticket status to move', async () => {
    await work.addGoal('p', { text: 'Add hello' })
    await work.dispose()
    expect(moves).toEqual([])
  })

  it('says once in the conversation that Linear cannot be reached, again only after it was back, and carries on with its work', async () => {
    await work.openSession('p')
    issues = new LinearUnavailable()
    await work.addGoal('p', { text: 'Add hello' })
    await planWaiting()
    await work.checkSources(['p'])
    await work.checkSources(['p'])
    expect(notice).toHaveBeenCalledTimes(1)
    expect(notice).toHaveBeenCalledWith('session', t('orchestrator.linear.offline'))
    expect(task()).toMatchObject({ title: 'Add hello', step: 'building' })

    issues = [issue('M-1')]
    await work.checkSources(['p'])
    expect(orchestrators.get('p').goals).toHaveLength(2)
    issues = new LinearUnavailable()
    await work.checkSources(['p'])
    expect(notice).toHaveBeenCalledTimes(2)
  })

  it('takes no ticket at the day limit, and takes it once the limit is raised', async () => {
    await goal('First')
    const builder = state.sessions.find(({ id }) => id === 'builder')
    if (builder) builder.cost = { usd: 3, reported: 3, day: dayOf(new Date()), todayUsd: 3 }
    await work.setLimits('p', { goalLimitUsd: null, dayLimitUsd: 3 })
    issues = [issue('M-1')]
    await work.checkSources(['p'])
    expect(orchestrators.get('p').goals).toHaveLength(1)

    await work.setLimits('p', { goalLimitUsd: null, dayLimitUsd: 10 })
    expect(orchestrators.get('p').goals.map(({ source }) => source.kind)).toEqual([
      'words',
      'ticket'
    ])
  })
})
