import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import { LoopbackServer } from '../../src/main/comms/loopback-server'
import { MolylabMcp } from '../../src/main/comms/molylab-mcp'
import type { runFullRun } from '../../src/main/orchestrator/full-run'
import { orchestratorRules } from '../../src/main/orchestrator/flow'
import { Orchestrators } from '../../src/main/orchestrator/orchestrators'
import { parseOrchestrator } from '../../src/main/orchestrator/schema'
import { OrchestratorTools } from '../../src/main/orchestrator/tools'
import { explainTask, orchestratorStatus } from '../../src/main/orchestrator/views'
import { OrchestratorWork } from '../../src/main/orchestrator/work'
import { StateStore } from '../../src/main/store'
import { approveEvent } from '../../src/shared/orchestrator/plan'
import { READY_BRANCH } from '../../src/shared/orchestrator/landing'
import type { OrchestratorEvent, OrchestratorTask } from '../../src/shared/orchestrator/state'
import type { LiveTestRun } from '../../src/shared/orchestrator/test-progress'
import type { SessionConfigOption } from '@agentclientprotocol/sdk'
import type { LimitSnapshot, TicketRef } from '../../src/shared/types'
import { en } from '../../src/renderer/src/strings/en'
import { t, tEnglish } from '../../src/renderer/src/strings/t'
import { fixtureGitEnv, runGit } from '../fixtures/git'
import { sessionOf, taskOf } from '../fixtures/session'

const ACCOUNT_TALK = /account|switch|limit/i
const ORCHESTRATOR_TOOLS = [
  'orchestrator_status',
  'add_goal',
  'reprioritise',
  'hold_goals',
  'resume_goals',
  'put_aside_task',
  'cancel_goal',
  'delete_goal',
  'resume_task',
  'retry_task',
  'stop_full_run',
  'run_full_run',
  'accept_task',
  'explain_goal',
  'explain_task',
  'change_plan',
  'propose_pull_requests',
  'open_pull_requests',
  'merge_pull_request',
  'fix_pull_request',
  'change_setting',
  'update_moly'
]
const now = new Date(2026, 10, 16, 10, 0)
const twoPm = new Date(2026, 10, 16, 14, 0).toISOString()
const ticket: TicketRef = { provider: 'linear', id: 'ENG-7', title: 'Dark theme', url: 'u' }

let root: string
let server: LoopbackServer
let mcp: MolylabMcp
let store: StateStore
let orchestrators: Orchestrators
let work: OrchestratorWork
let tools: OrchestratorTools
let reported: string[]
const sendPrompt = vi.fn(async () => ({}))
const cancel = vi.fn(async () => {})
const readTicket = vi.fn<(projectId: string, key: string) => Promise<TicketRef>>(async () => ticket)
const runBatch = vi.fn<typeof runFullRun>()
const readyCommit = vi.fn<() => string | null>()
const softRestart = vi.fn<() => void>()
const snapshot = vi.fn<(limitId: string) => LimitSnapshot | null>()
const getOptions = vi.fn<(sessionId: string) => SessionConfigOption[]>()
let replyFinished: boolean
const clients: Client[] = []
let texts: string[]

beforeEach(async () => {
  vi.clearAllMocks()
  runBatch.mockReset().mockImplementation(
    async ({ signal }) =>
      new Promise((_, reject) => {
        if (signal.aborted) reject(signal.reason)
        else signal.addEventListener('abort', () => reject(signal.reason), { once: true })
      })
  )
  readyCommit.mockReset().mockReturnValue(null)
  snapshot.mockReset().mockReturnValue(null)
  getOptions.mockReset().mockReturnValue([])
  softRestart.mockReset().mockImplementation(() => {
    expect(replyFinished).toBe(true)
  })
  replyFinished = false
  texts = []
  root = await mkdtemp(join(tmpdir(), 'moly-orchestrator-tools-'))
  const env = fixtureGitEnv(root)
  const repo = join(root, 'repo')
  await mkdir(repo)
  await runGit(env, repo, 'init', '-b', 'main')
  await writeFile(join(repo, 'README.md'), 'fixture\n')
  await runGit(env, repo, 'add', '.')
  await runGit(env, repo, 'commit', '-m', 'Initial')
  store = new StateStore(join(root, 'state.json'))
  store.update((state) => {
    state.projects = [
      {
        id: 'project',
        spaceId: state.spaces[0].id,
        name: 'Repo',
        slug: 'repo',
        repoPath: repo,
        secrets: [],
        overrides: {}
      }
    ]
    state.tasks = [taskOf('home', { orchestratorHome: true, worktreePath: repo }), taskOf('other')]
    state.sessions = [
      sessionOf('orchestrator', { taskId: 'home' }),
      sessionOf('plain', { taskId: 'other' }),
      sessionOf('helper', { taskId: 'home' })
    ]
  })
  reported = []
  orchestrators = new Orchestrators({
    agentsOf: () => [],
    dir: join(root, 'orchestrators'),
    linearConnected: () => true,
    report: (message) => reported.push(message),
    changed: () => {}
  })
  orchestrators.reconcile(['project'])
  orchestrators.dispatch('project', {
    type: 'session-opened',
    sessionId: 'orchestrator',
    at: now.toISOString()
  })
  work = new OrchestratorWork({
    orchestrators,
    state: () => store.get(),
    sessions: {
      markBuilder: () => {},
      answerQuestion: async () => ({}),
      createTask: async (input) => {
        const n = store.get().tasks.length
        const task = taskOf(`worktree-${n}`, {
          title: input.title,
          worktreePath: root,
          builderSessionId: `builder-${n}`
        })
        const session = sessionOf(`builder-${n}`, { taskId: task.id })
        store.update((draft) => {
          draft.tasks.push(task)
          draft.sessions.push(session)
        })
        return { task, session }
      },
      createSession: async (taskId, agent, options = {}) => {
        const session = sessionOf(`planner-${store.get().sessions.length}`, {
          taskId,
          agent,
          ...(options.planner ? { planner: true as const } : {})
        })
        store.update((draft) => {
          draft.sessions.push(session)
        })
        return { session }
      },
      renameSession: () => store.get(),
      transcriptSnapshot: () => [],
      savedSummary: async () => '',
      enqueue: async () => ({ queued: true }),
      sendPrompt,
      cancel,
      lockTask: () => {
        throw new Error('not used')
      },
      taskBusy: () => false,
      endedTurnsClosed: async () => {},
      notice: () => {},
      resumeQuitWork: async () => {
        throw new Error('not used')
      },
      removeAfterTurn: async () => {},
      archiveSession: async () => {
        throw new Error('not used')
      },
      setOfferedOption: async () => {},
      takeSkillFlow: async () => {},
      quitSignal: new AbortController().signal
    },
    limits: { snapshot, exhaustedUntil: () => null },
    startOptions: () => ({ startInBackground: true }),
    gitEnv: async () => env,
    testEnv: async () => env,
    commandShell: async () => ({ platform: 'mac', bash: null }),
    runTests: async () => ({ passed: true, code: 0, output: '' }),
    runFullRun: runBatch,
    report: (message) => reported.push(message),
    log: () => {},
    dropLimitWait: () => {},
    skillFlows: async () => [],
    checks: {
      built: async () => {},
      round: async () => ({ remarks: [], canRecheck: false }),
      testsFixed: () => {},
      resolved: async () => {}
    },
    pullRequests: async () => null,
    readPulls: () => {},
    notify: () => {},
    heavyWork: {
      enter: async () => ({ admitted: true, release: () => {} }),
      whenRoom: () => () => {},
      share: () => 1,
      autoCeiling: () => 6
    },
    reportMachineHeld: () => {},
    publishTestProgress: () => {}
  })
  server = new LoopbackServer()
  await server.start()
  mcp = new MolylabMcp({
    server: {
      port: server.port,
      route: (prefix, handler) =>
        server.route(prefix, (req, res) => {
          replyFinished = false
          res.once('finish', () => {
            replyFinished = true
          })
          handler(req, res)
        })
    },
    store,
    sessions: { transcriptSnapshot: () => [] }
  })
  tools = new OrchestratorTools({
    store,
    orchestrators,
    work,
    sessions: { getOptions },
    readTicket,
    readyCommit,
    softRestart,
    now: () => now
  })
  tools.register(mcp)
})

afterEach(async () => {
  await Promise.all(clients.splice(0).map((client) => client.close()))
  await server.stop()
  await work.dispose()
  await orchestrators.flush()
  await store.flush().catch(() => undefined)
  await rm(root, { recursive: true, force: true })
})

async function connect(sessionId: string): Promise<Client> {
  const auth = mcp.issueToken(sessionId)
  const client = new Client({ name: 'test', version: '1' })
  clients.push(client)
  await client.connect(
    new StreamableHTTPClientTransport(new URL(auth.url), {
      requestInit: { headers: { Authorization: `Bearer ${auth.token}` } }
    })
  )
  return client
}

async function call(
  name: string,
  args: Record<string, unknown> = {},
  sessionId = 'orchestrator'
): Promise<{ error: string } | Record<string, unknown>> {
  const result = await (await connect(sessionId)).callTool({ name, arguments: args })
  const text = (result.content as { type: string; text: string }[])[0].text
  texts.push(text)
  return result.isError ? { error: text } : (JSON.parse(text) as Record<string, unknown>)
}

const offered = async (sessionId: string): Promise<string[]> =>
  (await (await connect(sessionId)).listTools()).tools
    .map(({ name }) => name)
    .filter((name) => ORCHESTRATOR_TOOLS.includes(name))

const engine = (): ReturnType<Orchestrators['get']> => orchestrators.get('project')
const dispatch = (...events: OrchestratorEvent[]): void => {
  for (const event of events) orchestrators.dispatch('project', event)
}
const at = now.toISOString()

const summary = { line: 'You see it', details: 'Here is what you will see, and why.' }

const draft = (title: string, after: string[] = []): Record<string, unknown> => ({
  id: title,
  title,
  outcome: `You see ${title}`,
  approach: 'Plainly',
  complexity: 3,
  after
})

function plannerOf(goalId: string): string {
  const plan = engine().goals.find(({ id }) => id === goalId)?.plan
  if (plan?.state !== 'planning' || plan.plannerSessionId === null) throw new Error('No planner')
  return plan.plannerSessionId
}

// A goal its planner plans as one task with the goal's words.
async function goal(text: string): Promise<string> {
  const added = (await call('add_goal', { goal: text })) as { goal: { id: string } }
  await call('submit_plan', { summary, tasks: [draft(text)] }, plannerOf(added.goal.id))
  const planned = engine().tasks.at(-1)
  if (!planned) throw new Error('Not planned')
  return planned.id
}

describe('orchestrator tools', () => {
  it("are offered only in the orchestrator's live conversation", async () => {
    expect(await offered('orchestrator')).toEqual(ORCHESTRATOR_TOOLS)
    expect(await offered('plain')).toEqual([])
    expect(await offered('helper')).toEqual([])
    expect(await call('orchestrator_status', {}, 'plain')).toEqual({
      error: en.comms.toolUnavailable
    })
    store.update((state) => {
      state.sessions[0].supersededBy = 'plain'
    })
    expect(await offered('orchestrator')).toEqual([])
  })

  it('orchestrator_status shows the engine, and a session that carries on after a handover sees the same', async () => {
    const taskId = await goal('Add hello')
    dispatch({ type: 'task-waits', at, taskId, until: twoPm })
    const status = await call('orchestrator_status')
    expect(status).toEqual(orchestratorStatus(engine(), now, (task) => task.builder))
    expect(status).toMatchObject({
      goals: [
        { text: 'Add hello', tasks: [{ title: 'Add hello', state: 'waits, continues at 14:00' }] }
      ]
    })
    store.update((state) => {
      state.sessions[0].supersededBy = 'successor'
      state.sessions.push(sessionOf('successor', { taskId: 'home' }))
    })
    expect(await call('orchestrator_status', {}, 'successor')).toEqual(status)
  })

  it("orchestrator_status carries this project's full run as it goes, not another project's", async () => {
    dispatch({ type: 'full-run-started', at, commit: 'c1' })
    const run: LiveTestRun = {
      mode: 'time',
      percent: 30,
      leftMs: 70_000,
      stages: [],
      failedTests: ['chat > sends']
    }
    vi.spyOn(work, 'testProgress').mockReturnValue({
      fullRuns: { project: run, other: { ...run, percent: 90 } },
      tasks: {}
    })
    expect(await call('orchestrator_status')).toMatchObject({
      tests: {
        running: { commit: 'c1', percent: 30, secondsLeft: 70, failedTests: ['chat > sends'] },
        last: null
      }
    })
  })

  it('add_goal adds a goal in words, urgent when asked, and has it planned', async () => {
    expect(await call('add_goal', { goal: 'Add hello', urgent: true })).toMatchObject({
      goal: { text: 'Add hello', urgent: true, plan: 'being planned', tasks: [] }
    })
    expect(engine().goals).toMatchObject([{ source: { kind: 'words' }, urgent: true }])
    const planner = plannerOf(engine().goals[0].id)
    expect(sendPrompt).toHaveBeenCalledWith(planner, expect.stringContaining('<goal>\nAdd hello'))
  })

  it('add_goal turns a ticket key into a goal from that ticket', async () => {
    expect(await call('add_goal', { ticket: 'eng-7' })).toMatchObject({
      goal: { text: 'Dark theme', ticket: 'ENG-7', urgent: false }
    })
    expect(readTicket).toHaveBeenCalledWith('project', 'eng-7')
    expect(engine().goals[0].source).toEqual({ kind: 'ticket', ticket })
  })

  it('add_goal refuses words and a ticket together, or neither, and passes on a tracker refusal', async () => {
    const refusal = { error: t('orchestrator.agent.refused.goalOrTicket') }
    expect(await call('add_goal', { goal: 'Add hello', ticket: 'ENG-7' })).toEqual(refusal)
    expect(await call('add_goal', { urgent: true })).toEqual(refusal)
    readTicket.mockRejectedValueOnce(new Error(t('linear.tools.noKey')))
    expect(await call('add_goal', { ticket: 'ENG-7' })).toEqual({ error: t('linear.tools.noKey') })
    expect(engine().goals).toEqual([])
  })

  it('reprioritise moves a goal and marks it urgent through the engine', async () => {
    dispatch({ type: 'settings-changed', at, settings: { tasksAtOnce: 1 } })
    await goal('First')
    const later = await goal('Second')
    const [first, second] = engine().goals.map(({ id }) => id)
    expect(await call('reprioritise', { goal: later, urgent: true, place: 1 })).toEqual({
      goals: [
        { id: second, text: 'Second', urgent: true },
        { id: first, text: 'First', urgent: false }
      ]
    })
    expect(
      engine()
        .log.slice(-2)
        .map(({ type }) => type)
    ).toEqual(['goal-urgency-set', 'goal-moved'])
    expect(await call('reprioritise', { goal: 'missing', urgent: true })).toEqual({
      error: t('orchestrator.agent.refused.unknownGoal', { id: 'missing' })
    })
  })

  it('put_aside_task and resume_task put a building task aside and carry it on', async () => {
    const taskId = await goal('Add hello')
    expect(await call('put_aside_task', { task: taskId })).toEqual({
      id: taskId,
      title: 'Add hello',
      step: 'building',
      state: t('orchestrator.agent.state.putAside', { step: 'building' }),
      complexity: 3,
      builder: 'Codex'
    })
    expect(cancel).toHaveBeenCalledWith('builder-2')
    expect(engine().tasks[0].molyTaskId).toBe('worktree-2')
    expect(await call('resume_task', { task: taskId })).toMatchObject({ state: 'building' })
    expect(sendPrompt).toHaveBeenLastCalledWith('builder-2', t('orchestrator.agent.carryOn'))
  })

  it('a refused change says why and leaves the engine as it was', async () => {
    const taskId = await goal('Add hello')
    dispatch({ type: 'task-step-reached', at, taskId, step: 'ready' })
    const log = engine().log.length
    const state = {
      title: 'Add hello',
      state: t('orchestrator.agent.state.ready', {
        reason: t('orchestrator.agent.authorWaits.mergeOff')
      })
    }
    expect(await call('resume_task', { task: taskId })).toEqual({
      error: t('orchestrator.agent.refused.resume', state)
    })
    expect(await call('put_aside_task', { task: 'missing' })).toEqual({
      error: t('orchestrator.agent.refused.unknownTask', { id: 'missing' })
    })
    expect(engine().log).toHaveLength(log)
  })

  it.each(['task-stuck', 'task-waits-connection'] as const)(
    'retry_task carries on a task after %s through the work command',
    async (type) => {
      const taskId = await goal('Add hello')
      dispatch(type === 'task-stuck' ? { type, kind: 'other', at, taskId } : { type, at, taskId })
      expect(await call('retry_task', { task: taskId })).toMatchObject({
        id: taskId,
        step: 'building',
        state: 'building'
      })
      expect(sendPrompt).toHaveBeenLastCalledWith('builder-2', t('orchestrator.agent.carryOn'))
      expect(engine().log.some((event) => event.type === 'task-retried')).toBe(true)
    }
  )

  it('retry_task resets the automatic tries only in a turn the author started', async () => {
    const taskId = await goal('Add hello')
    const retried = (): unknown[] =>
      engine()
        .log.filter((event) => event.type === 'task-retried')
        .map((event) => ('byAuthor' in event ? event.byAuthor : undefined))
    dispatch({ type: 'task-stuck', kind: 'other', at, taskId })
    tools.turnStarted('orchestrator', false)
    await call('retry_task', { task: taskId })
    dispatch({ type: 'task-stuck', kind: 'other', at, taskId })
    tools.turnStarted('orchestrator', true)
    await call('retry_task', { task: taskId })
    expect(retried()).toEqual([undefined, true])
  })

  it('retry_task keeps each refusal separate while retrying several tasks in one turn', async () => {
    const first = await goal('First')
    const second = await goal('Second')
    const stuck = await goal('Stuck')
    dispatch({ type: 'task-stuck', kind: 'other', at, taskId: stuck })
    tools.turnStarted('orchestrator', true)
    for (const [task, title] of [
      [first, 'First'],
      [second, 'Second']
    ]) {
      expect(await call('retry_task', { task })).toEqual({
        error: t('orchestrator.agent.refused.retry', { title, state: 'building' })
      })
    }
    expect(await call('retry_task', { task: stuck })).toMatchObject({ state: 'building' })
    expect(await call('retry_task', { task: 'missing' })).toEqual({
      error: t('orchestrator.agent.refused.unknownTask', { id: 'missing' })
    })
  })

  it('starts, stops and reruns the full run through the same work commands as the buttons', async () => {
    const run = vi.spyOn(work, 'runAllTests')
    const stop = vi.spyOn(work, 'stopFullRun')
    const started = await call('run_full_run')
    expect(run).toHaveBeenCalledExactlyOnceWith('project')
    expect(started).toEqual({ fullRun: engine().fullRun })
    expect(engine().fullRun.running).toMatchObject({ commit: expect.any(String), covers: [] })
    const commit = engine().fullRun.running?.commit
    await vi.waitFor(() => expect(runBatch).toHaveBeenCalledTimes(1))
    expect(await call('run_full_run')).toEqual({
      error: t('errors.orchestrator.fullRunGoing')
    })

    expect(await call('stop_full_run')).toEqual({ fullRun: engine().fullRun })
    expect(stop).toHaveBeenCalledExactlyOnceWith('project')
    expect(engine().fullRun).toMatchObject({ running: null, stopped: commit, last: null })
    expect(engine().goals).toEqual([])
    await work.checkSources(['project'])
    expect(runBatch).toHaveBeenCalledTimes(1)

    runBatch.mockResolvedValue({ kind: 'passed' })
    expect(await call('run_full_run')).toHaveProperty('fullRun')
    await vi.waitFor(() => expect(engine().fullRun.last?.result).toBe('green'))
    expect(runBatch).toHaveBeenCalledTimes(2)
    expect(reported).toEqual([])
  })

  it('refuses to stop when no full run is running without changing state', async () => {
    const before = engine()
    expect(await call('stop_full_run')).toEqual({ error: en.orchestrator.fullRun.notRunning })
    expect(engine()).toEqual(before)
    expect(runBatch).not.toHaveBeenCalled()
  })

  it.each(['stop_full_run', 'run_full_run'])(
    '%s refuses calls outside the orchestrator conversation',
    async (name) => {
      const run = vi.spyOn(work, 'runAllTests')
      const stop = vi.spyOn(work, 'stopFullRun')
      expect(await call(name, {}, 'helper')).toEqual({ error: en.comms.toolUnavailable })
      expect(run).not.toHaveBeenCalled()
      expect(stop).not.toHaveBeenCalled()
    }
  )

  it('accept_task requires an author turn in the caller session and revokes it on the next automatic turn', async () => {
    const taskId = await goal('Add hello')
    dispatch({ type: 'task-step-reached', at, taskId, step: 'ready' })
    const accept = vi.spyOn(work, 'acceptOrWait').mockResolvedValue(null)
    const refused = { error: en.orchestrator.agent.refused.acceptNotAsked }
    expect(await call('accept_task', { task: taskId })).toEqual(refused)
    tools.turnStarted('helper', true)
    expect(await call('accept_task', { task: taskId })).toEqual(refused)
    expect(await call('accept_task', { task: taskId }, 'helper')).toEqual({
      error: en.comms.toolUnavailable
    })
    expect(accept).not.toHaveBeenCalled()
    tools.turnStarted('orchestrator', true)
    expect(await call('accept_task', { task: taskId })).toMatchObject({ id: taskId, step: 'ready' })
    expect(accept).toHaveBeenCalledExactlyOnceWith('project', taskId)
    tools.turnStarted('orchestrator', false)
    expect(await call('accept_task', { task: taskId })).toEqual(refused)
    expect(accept).toHaveBeenCalledTimes(1)
  })

  it('accept_task tells the agent which files are in the way and that only the author sets them aside', async () => {
    const taskId = await goal('Add hello')
    dispatch({ type: 'task-step-reached', at, taskId, step: 'ready' })
    const accept = vi
      .spyOn(work, 'acceptOrWait')
      .mockResolvedValue({ taskId, title: 'Add hello', files: ['hello.txt'] })
    tools.turnStarted('orchestrator', true)
    expect(await call('accept_task', { task: taskId })).toEqual({
      error: tEnglish('orchestrator.agent.refused.filesInTheWay', {
        title: 'Add hello',
        paths: 'hello.txt'
      })
    })
    expect(accept).toHaveBeenCalledExactlyOnceWith('project', taskId)
  })

  it('accept_task tells the agent the task is accepted once its agents finish', async () => {
    const taskId = await goal('Add hello')
    dispatch({ type: 'task-step-reached', at, taskId, step: 'ready' })
    vi.spyOn(work, 'acceptOrWait').mockImplementation(async () => {
      dispatch({ type: 'task-accept-asked', at, taskId })
      return null
    })
    tools.turnStarted('orchestrator', true)
    expect(await call('accept_task', { task: taskId })).toMatchObject({
      id: taskId,
      acceptWaits: tEnglish('orchestrator.agent.acceptWaits')
    })
  })

  it('update_moly refuses other sessions and non-author turns without restarting', async () => {
    readyCommit.mockReturnValue('a'.repeat(40))
    const refused = { error: en.orchestrator.agent.refused.updateNotAsked }
    expect(await call('update_moly')).toEqual(refused)
    tools.turnStarted('helper', true)
    expect(await call('update_moly')).toEqual(refused)
    expect(await call('update_moly', {}, 'helper')).toEqual({ error: en.comms.toolUnavailable })
    expect(await call('update_moly', {}, 'plain')).toEqual({ error: en.comms.toolUnavailable })
    tools.turnStarted('orchestrator', true)
    tools.turnStarted('orchestrator', false)
    expect(await call('update_moly')).toEqual(refused)
    expect(readyCommit).not.toHaveBeenCalled()
    expect(softRestart).not.toHaveBeenCalled()
  })

  it('update_moly is refused through the dispatch path exactly as through MCP', async () => {
    readyCommit.mockReturnValue('a'.repeat(40))
    const ctx = {
      callerSessionId: 'orchestrator',
      spaceId: store.get().spaces[0].id,
      linear: false,
      jira: false
    }
    const refused = en.orchestrator.agent.refused.updateNotAsked
    expect(await mcp.commands.dispatch(ctx, 'update_moly', {})).toEqual({
      kind: 'failed',
      text: refused
    })
    expect(await call('update_moly')).toEqual({ error: refused })
    expect(
      await mcp.commands.dispatch({ ...ctx, callerSessionId: 'plain' }, 'update_moly', {})
    ).toEqual({ kind: 'unavailable' })
    expect(await call('update_moly', {}, 'plain')).toEqual({ error: en.comms.toolUnavailable })
    expect(softRestart).not.toHaveBeenCalled()
  })

  it('update_moly refuses when no verified update is ready', async () => {
    tools.turnStarted('orchestrator', true)
    expect(await call('update_moly', { commit: 'b'.repeat(40) })).toEqual({
      error: en.orchestrator.agent.refused.noUpdate
    })
    expect(softRestart).not.toHaveBeenCalled()
  })

  it('update_moly returns only the ready commit and restarts after its reply is sent', async () => {
    const commit = 'a'.repeat(40)
    readyCommit.mockReturnValue(commit)
    tools.turnStarted('orchestrator', true)
    expect(await call('update_moly', { commit: 'b'.repeat(40) })).toEqual({ updating: commit })
    expect(softRestart).toHaveBeenCalledOnce()
    expect(orchestratorRules('English').join('\n')).toContain('update_moly')
  })

  it('change_setting changes only the author-facing settings, in an author turn, and logs before and after', async () => {
    const refused = { error: en.orchestrator.agent.refused.settingNotAsked }
    const change = { setting: 'tasksAtOnce', value: 2 }
    expect(await call('change_setting', { change })).toEqual(refused)
    expect(engine().settings.tasksAtOnce).not.toBe(2)

    tools.turnStarted('orchestrator', true)
    const was = engine().settings
    expect(await call('change_setting', { change })).toEqual({
      setting: 'tasksAtOnce',
      before: was.tasksAtOnce,
      after: 2
    })
    expect(
      await call('change_setting', { change: { setting: 'mergeOnItsOwn', value: true } })
    ).toEqual({
      setting: 'mergeOnItsOwn',
      before: was.mergeOnItsOwn,
      after: true
    })
    const { agent, model, effort } = was.whoBuilds.levels[0]
    const rule = { ...was.whoBuilds, planner: { agent, model, effort } }
    expect(
      await call('change_setting', { change: { setting: 'whoBuilds', value: rule } })
    ).toMatchObject({
      setting: 'whoBuilds'
    })
    expect(engine().settings).toMatchObject({
      tasksAtOnce: 2,
      mergeOnItsOwn: true,
      whoBuilds: rule
    })
    const logged = engine().log.filter(({ type }) => type === 'settings-changed')
    expect(logged[0]).toMatchObject({
      settings: { tasksAtOnce: 2 },
      before: { tasksAtOnce: was.tasksAtOnce }
    })
    const parsed = parseOrchestrator(JSON.stringify(engine()), engine().projectId)
    expect(parsed.ok && parsed.state.log.filter(({ type }) => type === 'settings-changed')).toEqual(
      logged
    )
  })

  it('change_setting applies each remaining setting and logs its old and new value', async () => {
    tools.turnStarted('orchestrator', true)
    const was = engine().settings
    const changes = [
      { setting: 'runAllTests', value: 'off' },
      { setting: 'testsPerTask', value: 'all' },
      { setting: 'decideQuestionsAfterMinutes', value: 15 },
      { setting: 'alwaysAskBefore', value: [] }
    ] as const
    for (const change of changes) {
      expect(await call('change_setting', { change })).toEqual({
        setting: change.setting,
        before: was[change.setting],
        after: change.value
      })
    }
    expect(engine().settings).toMatchObject({
      runAllTests: 'off',
      testsPerTask: 'all',
      decideQuestionsAfterMinutes: 15,
      alwaysAskBefore: []
    })
    expect(
      engine().log.flatMap((event) => (event.type === 'settings-changed' ? [event.before] : []))
    ).toEqual(changes.map(({ setting }) => ({ [setting]: was[setting] })))
  })

  it('change_setting says a value is already set and logs nothing', async () => {
    tools.turnStarted('orchestrator', true)
    const { runAllTests } = engine().settings
    const logged = engine().log.length
    expect(
      await call('change_setting', { change: { setting: 'runAllTests', value: runAllTests } })
    ).toEqual({ setting: 'runAllTests', alreadySet: runAllTests })
    expect(engine().log).toHaveLength(logged)
  })

  describe('fast mode', () => {
    const model: SessionConfigOption = {
      id: 'model',
      name: 'Model',
      type: 'select',
      currentValue: 'default',
      options: [{ value: 'default', name: 'Default' }]
    }
    const fast: SessionConfigOption = {
      id: 'fast',
      name: 'Fast mode',
      type: 'select',
      currentValue: 'off',
      options: [
        { value: 'off', name: 'Off' },
        { value: 'on', name: 'On' }
      ]
    }

    afterEach(() => {
      vi.useRealTimers()
    })

    // A running Claude builder with fast mode, a running Codex builder without it, and a builder
    // whose agent has not started.
    beforeEach(() => {
      store.update((state) => {
        state.tasks.push(
          taskOf('search', { builderSessionId: 'claude-builder' }),
          taskOf('files', { builderSessionId: 'codex-builder' }),
          taskOf('later', { builderSessionId: 'idle-builder' })
        )
        state.sessions.push(
          sessionOf('claude-builder', { taskId: 'search', name: 'Add search' }),
          sessionOf('codex-builder', { taskId: 'files', agent: 'codex', name: 'Name the files' }),
          sessionOf('idle-builder', { taskId: 'later', agent: 'codex', name: 'Later' })
        )
      })
      const offered: Record<string, SessionConfigOption[]> = {
        'claude-builder': [model, fast],
        'codex-builder': [model]
      }
      getOptions.mockImplementation((sessionId) => offered[sessionId] ?? [])
    })

    it('change_setting turns it on and off in an author turn and names the running work without it', async () => {
      const on = { change: { setting: 'fastMode', value: 'on' } }
      expect(await call('change_setting', on)).toEqual({
        error: en.orchestrator.agent.refused.settingNotAsked
      })
      expect(engine().settings.fastMode).toBeNull()

      tools.turnStarted('orchestrator', true)
      const withoutFastMode = [{ session: 'Name the files', agent: 'codex' }]
      expect(await call('change_setting', on)).toEqual({
        setting: 'fastMode',
        before: 'off',
        after: 'on',
        withoutFastMode
      })
      expect(engine().settings.fastMode).toEqual({ until: null })
      expect(await call('change_setting', on)).toEqual({
        setting: 'fastMode',
        alreadySet: 'on',
        withoutFastMode
      })

      expect(
        await call('change_setting', { change: { setting: 'fastMode', value: 'off' } })
      ).toEqual({ setting: 'fastMode', before: 'on', after: 'off' })
      expect(engine().settings.fastMode).toBeNull()
      expect(texts.filter((text) => ACCOUNT_TALK.test(text))).toEqual([])
    })

    it('change_setting turns it on until the nearest weekly reset, from on or again from there, and refuses while none is known', async () => {
      vi.useFakeTimers({ toFake: ['Date'] })
      vi.setSystemTime(now)
      tools.turnStarted('orchestrator', true)
      const untilReset = { change: { setting: 'fastMode', value: 'until-reset' } }
      expect(await call('change_setting', untilReset)).toEqual({
        error: en.orchestrator.agent.refused.noFastModeReset
      })
      expect(engine().settings.fastMode).toBeNull()

      await call('change_setting', { change: { setting: 'fastMode', value: 'on' } })
      const weeklyResetAt = (resetsAt: string): void => {
        snapshot.mockReturnValue({
          accountId: 'default:claude',
          fiveHour: null,
          weekly: { usedPct: 40, resetsAt },
          fetchedAt: now.toISOString(),
          source: 'oauth-usage',
          stale: false
        })
      }
      const monday = new Date(2026, 10, 23, 10, 0).toISOString()
      weeklyResetAt(monday)
      const withoutFastMode = [{ session: 'Name the files', agent: 'codex' }]
      expect(await call('change_setting', untilReset)).toEqual({
        setting: 'fastMode',
        before: 'on',
        after: 'until-reset',
        until: monday,
        withoutFastMode
      })

      const sunday = new Date(2026, 10, 22, 10, 0).toISOString()
      weeklyResetAt(sunday)
      expect(await call('change_setting', untilReset)).toEqual({
        setting: 'fastMode',
        before: 'until-reset',
        after: 'until-reset',
        until: sunday,
        withoutFastMode
      })
      expect(engine().settings.fastMode).toEqual({ until: sunday })
      expect(
        engine().log.flatMap((event) =>
          event.type === 'settings-changed' && 'fastMode' in event.settings ? [event.before] : []
        )
      ).toEqual([
        { fastMode: null },
        { fastMode: { until: null } },
        { fastMode: { until: monday } }
      ])
      expect(texts.filter((text) => ACCOUNT_TALK.test(text))).toEqual([])
    })
  })

  it.each([
    { setting: 'fastMode', value: 'tomorrow' },
    { setting: 'setupCommand', value: 'rm -rf /' },
    { setting: 'selfUpdate', value: true },
    { setting: 'goalLimitUsd', value: 5 },
    { setting: 'runAllTests', value: 'sometimes' },
    {
      setting: 'whoBuilds',
      value: { levels: [], planner: { agent: 'codex', model: null, effort: null } }
    },
    { setting: 'alwaysAskBefore', value: ['merging', 'merging'] }
  ])('change_setting refuses %j and changes nothing', async (change) => {
    tools.turnStarted('orchestrator', true)
    const settings = engine().settings
    const result = await call('change_setting', { change })
    expect(result).toHaveProperty('error')
    expect(engine().settings).toEqual(settings)
  })

  it('loads a log whose settings change has no before', () => {
    const state = {
      ...engine(),
      log: [{ type: 'settings-changed', at, settings: { tasksAtOnce: 3 } }]
    }
    const parsed = parseOrchestrator(JSON.stringify(state), 'project')
    expect(parsed.ok && parsed.state.log).toEqual(state.log)
  })

  it('accept_task passes on the work command refusal when the task is not ready', async () => {
    const taskId = await goal('Add hello')
    tools.turnStarted('orchestrator', true)
    const log = engine().log.length
    expect(await call('accept_task', { task: taskId })).toEqual({
      error: en.orchestrator.acceptRefused.notReady
    })
    expect(engine().log).toHaveLength(log)
  })

  it('explain_goal returns finished goals and refuses unknown ids', async () => {
    const taskId = await goal('Add hello')
    const found = engine().goals[0]
    found.finishedAt = now.toISOString()
    expect(await call('explain_goal', { goal: found.id })).toMatchObject({
      id: found.id,
      tasks: [{ id: taskId }]
    })
    expect(await call('explain_goal', { goal: 'missing' })).toEqual({
      error: t('orchestrator.agent.refused.unknownGoal', { id: 'missing' })
    })
  })

  it("explain_task tells a task's plan, branch, checks and decisions", async () => {
    const taskId = await goal('Add hello')
    expect(await call('explain_task', { task: taskId })).toEqual(
      explainTask(engine(), taskId, 'moly/worktree-2', now, (task) => task.builder)
    )
    expect(await call('explain_task', { task: 'missing' })).toEqual({
      error: t('orchestrator.agent.refused.unknownTask', { id: 'missing' })
    })
  })
})

describe('give_to_orchestrator', () => {
  const offersGive = async (sessionId: string): Promise<boolean> =>
    (await (await connect(sessionId)).listTools()).tools.some(
      ({ name }) => name === 'give_to_orchestrator'
    )

  it("hands a session's work to its project's orchestrator as a goal its planner plans", async () => {
    store.update((state) => {
      state.sessions[1].name = 'Dark theme work'
    })
    expect(
      await call(
        'give_to_orchestrator',
        { title: '  Finish dark\n theme ', details: 'Colours done; toggle left.' },
        'plain'
      )
    ).toMatchObject({
      goal: {
        text: 'Finish dark theme Colours done; toggle left.',
        plan: 'being planned',
        tasks: []
      }
    })
    expect(engine().goals).toMatchObject([
      {
        text: 'Finish dark theme\n\nColours done; toggle left.',
        source: { kind: 'session', sessionId: 'plain', sessionTitle: 'Dark theme work' }
      }
    ])
    expect(sendPrompt).toHaveBeenCalledWith(
      plannerOf(engine().goals[0].id),
      expect.stringContaining('<goal>\nFinish dark theme\n\nColours done; toggle left.')
    )
  })

  it("is never offered in the orchestrator's worktree, nor in a project without an orchestrator", async () => {
    await call('add_goal', { goal: 'Add hello' })
    const planner = plannerOf(engine().goals[0].id)
    expect(await offersGive('plain')).toBe(true)
    for (const sessionId of ['orchestrator', 'helper', planner])
      expect(await offersGive(sessionId)).toBe(false)
    expect(await call('give_to_orchestrator', { title: 'Loop' })).toEqual({
      error: en.comms.toolUnavailable
    })
    store.update((state) => {
      state.projects.push({ ...state.projects[0], id: 'bare' })
      state.tasks[1].projectId = 'bare'
    })
    expect(await offersGive('plain')).toBe(false)
    expect(engine().goals).toHaveLength(1)
  })

  it('takes a title without details, and refuses an empty title', async () => {
    expect(await call('give_to_orchestrator', { title: 'Add search' }, 'plain')).toMatchObject({
      goal: { text: 'Add search' }
    })
    const refused = await call('give_to_orchestrator', { title: ' ', details: 'x' }, 'plain')
    expect(refused).toEqual({ error: expect.stringContaining('title') })
    expect(engine().goals).toHaveLength(1)
  })

  it('tells the agent nothing about accounts or limits', () => {
    expect(en.orchestrator.agent.tools.giveGoal).not.toMatch(ACCOUNT_TALK)
  })
})

describe('planning tools', () => {
  const offeredTo = async (sessionId: string): Promise<string[]> =>
    (await (await connect(sessionId)).listTools()).tools
      .map(({ name }) => name)
      .filter((name) => [...ORCHESTRATOR_TOOLS, 'submit_plan'].includes(name))

  it('offers submit_plan only to a planner, and the orchestrator tools never to one', async () => {
    await call('add_goal', { goal: 'Add hello' })
    const planner = plannerOf(engine().goals[0].id)
    expect(await offeredTo(planner)).toEqual(['submit_plan'])
    expect(await offeredTo('orchestrator')).toEqual(ORCHESTRATOR_TOOLS)
    expect(await offeredTo('helper')).toEqual([])
    expect(await call('submit_plan', { summary, tasks: [draft('a')] }, 'helper')).toEqual({
      error: en.comms.toolUnavailable
    })
  })

  it('submit_plan refuses a plan that fails its check and says what to fix, then takes a fixed one', async () => {
    await call('add_goal', { goal: 'Add hello' })
    const planner = plannerOf(engine().goals[0].id)
    expect(
      await call('submit_plan', { summary, tasks: [draft('a', ['b']), draft('b', ['a'])] }, planner)
    ).toEqual({ error: t('orchestrator.agent.planner.refused.circle', { tasks: 'a → b → a' }) })
    expect(
      await call('submit_plan', { summary, tasks: [draft('a'), draft('b', ['a'])] }, planner)
    ).toEqual({
      plan: t('orchestrator.agent.planner.taken.planned')
    })
    expect(engine().tasks.map(({ title, dependsOn }) => [title, dependsOn.length])).toEqual([
      ['a', 0],
      ['b', 1]
    ])
    expect(await call('submit_plan', { summary, tasks: [draft('c')] }, planner)).toEqual({
      error: t('orchestrator.agent.planner.refused.notPlanning')
    })
  })

  it('submit_plan keeps the files a task names through the saved state, and takes a task without them', async () => {
    await call('add_goal', { goal: 'Add hello' })
    const files = ['src/hello.ts', 'tests/hello.test.ts']
    await call(
      'submit_plan',
      { summary, tasks: [{ ...draft('a'), files }, draft('b')] },
      plannerOf(engine().goals[0].id)
    )
    const parsed = parseOrchestrator(JSON.stringify(engine()), engine().projectId)
    expect(parsed.ok && parsed.state.tasks.map((task) => [task.title, task.files])).toEqual([
      ['a', files],
      ['b', undefined]
    ])
  })

  it('submit_plan refuses a plan without a summary and says what to add', async () => {
    await call('add_goal', { goal: 'Add hello' })
    const result = await call(
      'submit_plan',
      { tasks: [draft('a')] },
      plannerOf(engine().goals[0].id)
    )
    expect(result).toEqual({
      error: expect.stringContaining(t('orchestrator.agent.planner.refused.summaryMissing'))
    })
    expect(engine().goals[0].plan.state).toBe('planning')
  })

  it('submit_plan keeps the summary on the goal, also for a plan that waits for Approve, and a new plan replaces it', async () => {
    dispatch({ type: 'settings-changed', at, settings: { autopilot: 'ask-me' } })
    const added = (await call('add_goal', { goal: 'Add hello' })) as { goal: { id: string } }
    await call('submit_plan', { summary, tasks: [draft('a')] }, plannerOf(added.goal.id))
    expect(engine().goals[0].plainSummary).toEqual(summary)
    const parsed = parseOrchestrator(JSON.stringify(engine()), engine().projectId)
    expect(parsed.ok && parsed.state.goals[0].plainSummary).toEqual(summary)

    await call('change_plan', { goal: added.goal.id, changes: 'Smaller' })
    const again = { line: 'You see less', details: 'It is smaller, so it ships sooner.' }
    await call('submit_plan', { summary: again, tasks: [draft('a')] }, plannerOf(added.goal.id))
    expect(engine().goals[0].plainSummary).toEqual(again)
    dispatch(approveEvent(engine(), added.goal.id, at))
    expect(engine().goals[0].plainSummary).toEqual(again)
  })

  it("change_plan sends the author's changes to the planner of a plan that waits for Approve", async () => {
    dispatch({ type: 'settings-changed', at, settings: { autopilot: 'ask-me' } })
    const added = (await call('add_goal', { goal: 'Add hello' })) as { goal: { id: string } }
    const planner = plannerOf(added.goal.id)
    expect(await call('submit_plan', { summary, tasks: [draft('a')] }, planner)).toEqual({
      plan: t('orchestrator.agent.planner.taken.proposed')
    })
    expect(await call('orchestrator_status')).toMatchObject({
      goals: [
        {
          plan: "the plan waits for the author's Approve",
          proposed: [{ title: 'a', complexity: 3, builder: 'Codex' }]
        }
      ]
    })
    expect(
      await call('change_plan', { goal: added.goal.id, changes: 'Split it in two' })
    ).toMatchObject({ goal: { id: added.goal.id, plan: 'being planned' } })
    expect(sendPrompt).toHaveBeenLastCalledWith(
      planner,
      t('orchestrator.agent.planner.changes', { changes: 'Split it in two' })
    )
    expect(await call('change_plan', { goal: added.goal.id, changes: 'Again' })).toEqual({
      error: t('orchestrator.agent.refused.noPlan')
    })
  })

  it('change_plan names the started tasks of a planned goal, and onlyNotStarted plans the rest again', async () => {
    const added = (await call('add_goal', { goal: 'Add hello' })) as { goal: { id: string } }
    await call(
      'submit_plan',
      { summary, tasks: [draft('First'), draft('Second', ['First'])] },
      plannerOf(added.goal.id)
    )
    dispatch({ type: 'task-started', at, taskId: engine().tasks[0].id, molyTaskId: 'moly-task' })
    expect(await call('change_plan', { goal: added.goal.id, changes: 'Smaller' })).toEqual({
      error: t('orchestrator.agent.refused.replanStarted', { tasks: 'First' })
    })
    expect(
      await call('change_plan', { goal: added.goal.id, changes: 'Smaller', onlyNotStarted: true })
    ).toMatchObject({ goal: { id: added.goal.id, plan: 'being planned' } })
  })

  it('delete_goal deletes a goal and says which one', async () => {
    const added = (await call('add_goal', { goal: 'Add hello' })) as { goal: { id: string } }
    expect(await call('delete_goal', { goal: added.goal.id })).toEqual({ deleted: added.goal.id })
    expect(engine().goals).toEqual([])
  })
})

describe('pull requests on request', () => {
  const url = 'https://github.com/acme/shop/pull/7'
  let sendPulls: ReturnType<typeof vi.fn<OrchestratorWork['sendPulls']>>

  // Two goals whose tasks were accepted into the ready-to-send branch.
  async function accepted(): Promise<string[]> {
    const ids = [await goal('Add hello'), await goal('Add bye')]
    for (const taskId of ids)
      dispatch(
        { type: 'task-started', at, taskId, molyTaskId: `worktree-${taskId}` },
        { type: 'task-step-reached', at, taskId, step: 'checking' },
        { type: 'task-step-reached', at, taskId, step: 'ready' },
        {
          type: 'task-step-reached',
          at,
          taskId,
          step: 'merged',
          merge: {
            branch: taskId,
            target: READY_BRANCH,
            before: 'b',
            commit: 'c',
            tip: `tip-${taskId}`,
            by: 'author'
          }
        }
      )
    return ids
  }

  beforeEach(() => {
    vi.spyOn(work, 'sendingCarries').mockResolvedValue(new Map())
    sendPulls = vi.fn<OrchestratorWork['sendPulls']>(async (_projectId, split) =>
      split.map((taskIds) => ({ title: 'Sent', url, taskIds: [...taskIds] }))
    )
    vi.spyOn(work, 'sendPulls').mockImplementation(sendPulls)
  })

  it('proposes one pull request per goal and opens nothing', async () => {
    const [hello, bye] = await accepted()
    expect(await call('propose_pull_requests')).toEqual({
      pullRequests: [
        { title: 'Add hello', tasks: [{ id: hello, title: 'Add hello' }] },
        { title: 'Add bye', tasks: [{ id: bye, title: 'Add bye' }] }
      ]
    })
    expect(sendPulls).not.toHaveBeenCalled()
  })

  it('refuses to open before a proposal, and before the author answered it', async () => {
    await accepted()
    expect(await call('open_pull_requests')).toEqual({
      error: en.orchestrator.send.refused.noProposal
    })
    await call('propose_pull_requests')
    tools.turnStarted('plain', true)
    expect(await call('open_pull_requests')).toEqual({
      error: en.orchestrator.send.refused.unconfirmed
    })
    expect(sendPulls).not.toHaveBeenCalled()
  })

  it('opens the proposal once the author answered, and only once', async () => {
    const [hello, bye] = await accepted()
    await call('propose_pull_requests')
    tools.turnStarted('orchestrator', true)
    expect(await call('open_pull_requests')).toEqual({
      opened: [
        { title: 'Sent', url, tasks: [hello] },
        { title: 'Sent', url, tasks: [bye] }
      ]
    })
    expect(sendPulls).toHaveBeenCalledWith('project', [[hello], [bye]])
    expect(await call('open_pull_requests')).toEqual({
      error: en.orchestrator.send.refused.noProposal
    })
  })

  it("opens the author's own split exactly as said", async () => {
    const [hello, bye] = await accepted()
    await call('propose_pull_requests')
    tools.turnStarted('orchestrator', true)
    await call('open_pull_requests', { split: [[bye, hello]] })
    expect(sendPulls).toHaveBeenCalledWith('project', [[bye, hello]])
  })

  it('opens a proposal only from the conversation it was made in', async () => {
    await accepted()
    await call('propose_pull_requests')
    store.update((state) => {
      state.sessions[0].supersededBy = 'successor'
      state.sessions.push(sessionOf('successor', { taskId: 'home' }))
    })
    tools.turnStarted('successor', true)
    expect(await call('open_pull_requests', {}, 'successor')).toEqual({
      error: en.orchestrator.send.refused.noProposal
    })
    expect(sendPulls).not.toHaveBeenCalled()
  })

  it('keeps the proposal when opening is refused', async () => {
    const [hello] = await accepted()
    await call('propose_pull_requests')
    tools.turnStarted('orchestrator', true)
    sendPulls.mockRejectedValueOnce(new Error('Refused'))
    expect(await call('open_pull_requests')).toEqual({ error: 'Refused' })
    expect(await call('open_pull_requests', { split: [[hello]] })).toMatchObject({
      opened: [{ tasks: [hello] }]
    })
  })

  it("merges an opened pull request only in a turn the author's own message started", async () => {
    const mergeSent = vi.spyOn(work, 'mergeSent').mockResolvedValue()
    tools.turnStarted('orchestrator', false)
    expect(await call('merge_pull_request', { pull: 7 })).toEqual({
      error: en.orchestrator.sentPull.refused.notAsked
    })
    expect(mergeSent).not.toHaveBeenCalled()
    tools.turnStarted('orchestrator', true)
    expect(await call('merge_pull_request', { pull: 7 })).toEqual({ merged: 7 })
    expect(mergeSent).toHaveBeenCalledWith('project', 7)
    tools.turnStarted('orchestrator', false)
    expect(await call('merge_pull_request', { pull: 7 })).toEqual({
      error: en.orchestrator.sentPull.refused.notAsked
    })
  })

  it('says when nothing waits to be sent', async () => {
    expect(await call('propose_pull_requests')).toEqual({
      error: en.orchestrator.send.refused.nothing
    })
  })
})

describe('holding goals from the chat', () => {
  async function goalOn(text: string): Promise<string> {
    const added = (await call('add_goal', { goal: text })) as { goal: { id: string } }
    await call('submit_plan', { summary, tasks: [draft(text)] }, plannerOf(added.goal.id))
    return added.goal.id
  }

  const task = (title: string): OrchestratorTask | undefined =>
    engine().tasks.find((candidate) => candidate.title === title)

  beforeEach(() => {
    dispatch({ type: 'settings-changed', at, settings: { tasksAtOnce: 1 } })
  })

  it('act only in a turn the author started', async () => {
    const alpha = await goalOn('Alpha')
    expect(await call('hold_goals', { goals: [alpha] })).toEqual({
      error: en.orchestrator.agent.refused.holdNotAsked
    })
    expect(await call('resume_goals', { goals: 'all' })).toEqual({
      error: en.orchestrator.agent.refused.resumeNotAsked
    })
    expect(engine().goals[0].heldAt).toBeUndefined()
  })

  it('hold stops the goal, says what it freed and what goes next, and the status lists it apart', async () => {
    const alpha = await goalOn('Alpha')
    const beta = await goalOn('Beta')
    const gamma = await goalOn('Gamma')
    expect(task('Beta')?.status).toBe('queued')
    tools.turnStarted('orchestrator', true)

    const held = await call('hold_goals', { goals: [alpha] })

    expect(cancel).toHaveBeenCalledWith('builder-2')
    expect(held).toEqual({
      held: [{ id: alpha, text: 'Alpha', stopped: ['Alpha'] }],
      freedSlots: 1,
      started: [{ id: task('Beta')?.id, title: 'Beta' }],
      next: [{ id: gamma, text: 'Gamma' }]
    })
    const status = (await call('orchestrator_status')) as { goals: { id: string }[] }
    expect(status.goals.map(({ id }) => id)).toEqual([beta, gamma, alpha])
    expect(status.goals[2]).toMatchObject({
      held: true,
      heldSince: expect.any(String),
      tasks: [{ state: t('orchestrator.agent.state.putAsideHeld', { step: 'building' }) }]
    })
  })

  it('holds several goals before freeing slots, so a task of a goal about to be held never starts', async () => {
    const alpha = await goalOn('Alpha')
    const beta = await goalOn('Beta')
    await goalOn('Gamma')
    tools.turnStarted('orchestrator', true)

    expect(await call('hold_goals', { goals: [alpha, beta] })).toEqual({
      held: [
        { id: alpha, text: 'Alpha', stopped: ['Alpha'] },
        { id: beta, text: 'Beta', stopped: [] }
      ],
      freedSlots: 1,
      started: [{ id: task('Gamma')?.id, title: 'Gamma' }],
      next: []
    })
    expect(task('Beta')).toMatchObject({ status: 'queued' })
    expect(task('Beta')?.molyTaskId).toBeNull()
  })

  it('resume brings goals back, all in their old order, and says which tasks went on or wait', async () => {
    dispatch({ type: 'settings-changed', at, settings: { tasksAtOnce: 2 } })
    const alpha = await goalOn('Alpha')
    const beta = await goalOn('Beta')
    tools.turnStarted('orchestrator', true)
    await call('hold_goals', { goals: [alpha, beta] })
    dispatch({ type: 'settings-changed', at, settings: { tasksAtOnce: 1 } })

    expect(await call('resume_goals', { goals: [alpha] })).toMatchObject({
      resumed: [{ id: alpha, text: 'Alpha' }],
      wentOn: ['Alpha'],
      waitingForASlot: [],
      next: []
    })
    expect(sendPrompt).toHaveBeenLastCalledWith('builder-2', t('orchestrator.agent.continueHeld'))

    expect(await call('resume_goals', { goals: 'all' })).toMatchObject({
      resumed: [{ id: beta, text: 'Beta' }],
      wentOn: [],
      waitingForASlot: ['Beta'],
      next: [{ id: beta, text: 'Beta' }]
    })
    expect(engine().goals.some((goal) => goal.heldAt !== undefined)).toBe(false)
  })

  it('refuses a goal that cannot be held or resumed and holds or resumes none of the others', async () => {
    const alpha = await goalOn('Alpha')
    tools.turnStarted('orchestrator', true)
    const log = engine().log.length
    expect(await call('hold_goals', { goals: [alpha, 'missing'] })).toEqual({
      error: t('orchestrator.agent.refused.unknownGoal', { id: 'missing' })
    })
    expect(await call('resume_goals', { goals: [alpha] })).toEqual({
      error: t('orchestrator.agent.refused.notHeld', { id: alpha })
    })
    expect(await call('resume_goals', { goals: 'all' })).toEqual({
      error: en.orchestrator.agent.refused.nothingHeld
    })
    expect(engine().log).toHaveLength(log)

    await call('hold_goals', { goals: [alpha] })
    expect(await call('hold_goals', { goals: [alpha] })).toEqual({
      error: t('orchestrator.agent.refused.alreadyHeld', { id: alpha })
    })
    expect(engine().log.filter(({ type }) => type === 'goal-held')).toHaveLength(1)
  })
})

describe('what the orchestrator agent hears', () => {
  it('never mentions accounts, switches or limits: descriptions, results, refusals and preamble', async () => {
    const taskId = await goal('Add hello')
    const planner = store.get().sessions.find((session) => session.planner)?.id ?? ''
    const plannerTools = (await (await connect(planner)).listTools()).tools
    const listed = [
      ...(await (await connect('orchestrator')).listTools()).tools.filter(({ name }) =>
        ORCHESTRATOR_TOOLS.includes(name)
      ),
      ...plannerTools.filter(({ name }) => name === 'submit_plan')
    ]
    dispatch(
      {
        type: 'question-asked',
        at,
        question: { id: 'q', taskId, text: 'Which colour?', options: ['Blue'], suggested: 'Blue' }
      },
      { type: 'question-answered', at, questionId: 'q', answer: 'Blue', by: 'timeout' },
      { type: 'task-waits', at, taskId, until: twoPm }
    )
    await call('orchestrator_status')
    await call('explain_task', { task: taskId })
    await call('put_aside_task', { task: taskId })
    await call('reprioritise', { goal: taskId })
    tools.turnStarted('orchestrator', true)
    await call('hold_goals', { goals: [engine().tasks[0].goalId] })
    await call('resume_goals', { goals: 'all' })
    await call('add_goal', {})
    const agentStrings: string[] = []
    const collect = (node: object): void => {
      for (const value of Object.values(node))
        if (typeof value === 'string') agentStrings.push(value)
        else if (typeof value === 'object' && value !== null) collect(value)
    }
    collect(en.orchestrator.agent)
    const heard = [
      ...listed.map(({ description }) => description ?? ''),
      ...texts,
      ...orchestratorRules('English'),
      ...agentStrings
    ]
    expect(texts.some((text) => text.includes('waits, continues at 14:00'))).toBe(true)
    expect(heard.filter((line) => ACCOUNT_TALK.test(line))).toEqual([])
  })
})
