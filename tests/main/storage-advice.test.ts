import { expect, it, vi } from 'vitest'
import { buildAdvice, type AdviceInput, type BranchFacts } from '../../src/main/storage/advice'
import type { DiskEntry, StorageFs } from '../../src/main/storage/measure'
import { defaultState } from '../../src/main/store'
import {
  ADVICE_AGES,
  KEPT_LABEL_LIMIT,
  type AdviceResult,
  type FreeItem
} from '../../src/shared/storage'
import type { AppState, Task } from '../../src/shared/types'
import { comparisonFor, memberFor } from '../fixtures/comparison'
import { sessionOf, taskOf } from '../fixtures/session'

const DAY = 86_400_000
const NOW = Date.parse('2026-11-16T12:00:00.000Z')
const daysAgo = (days: number): string => new Date(NOW - days * DAY).toISOString()

class File {
  constructor(
    readonly bytes: number,
    readonly ageDays = 90
  ) {}
}
class Link {
  constructor(readonly to: string) {}
}
type Tree = { [name: string]: Tree | File | Link }

// Like readdir: a link on the way to the listed folder is followed; links inside it are listed as such.
function fakeFs(root: Tree): StorageFs {
  const find = (path: string): Tree | File | undefined => {
    const parts = path.split('/').filter(Boolean)
    let node: Tree | File | Link | undefined = root
    for (const [index, part] of parts.entries()) {
      if (node instanceof Link) return find([node.to, ...parts.slice(index)].join('/'))
      node = node instanceof File ? undefined : node?.[part]
    }
    return node instanceof Link ? find(node.to) : node
  }
  return {
    async entries(dir): Promise<DiskEntry[] | null> {
      const node = find(dir)
      if (node === undefined || node instanceof File) return null
      return Object.entries(node).map(([name, child]): DiskEntry => {
        if (child instanceof File)
          return { name, kind: 'file', bytes: child.bytes, modifiedMs: NOW - child.ageDays * DAY }
        if (child instanceof Link) return { name, kind: 'link', bytes: 1, modifiedMs: NOW }
        return { name, kind: 'dir' }
      })
    }
  }
}

const UUID = (n: number): string => `0000000${n}-0000-4000-8000-00000000000${n}`
const rollout = (n: number): string => `rollout-2026-09-01T10-00-00-${UUID(n)}.jsonl`

const folders = {
  worktrees: '/moly/worktrees',
  accounts: '/moly/accounts',
  spaces: '/moly/spaces',
  checkpoints: '/data/cp'
}
const merged = (tip = 'abc'): BranchFacts => ({
  tip,
  pr: { state: 'MERGED', head: tip },
  uncommitted: 0
})

function stateWith(
  tasks: Task[],
  sessions = tasks.map((task) => sessionOf(task.id, { taskId: task.id, lastActiveAt: daysAgo(20) }))
): AppState {
  const state = defaultState()
  const spaceId = state.spaces[0].id
  state.projects = [
    {
      id: 'project',
      spaceId,
      name: 'Repo',
      slug: 'repo',
      repoPath: '/repo',
      secrets: [],
      overrides: {}
    }
  ]
  state.tasks = tasks
  state.sessions = sessions
  return state
}

const worktreeTask = (id: string, patch: Partial<Task> = {}): Task =>
  taskOf(id, {
    worktreePath: `/moly/worktrees/default/repo/${id}`,
    createdAt: daysAgo(40),
    ...patch
  })

const worktreeTree = (ids: string[], withPackages = true): Tree => ({
  moly: {
    worktrees: {
      default: {
        repo: Object.fromEntries(
          ids.map((id) => [
            id,
            {
              'main.ts': new File(100),
              ...(withPackages ? { node_modules: { pkg: { 'index.js': new File(900) } } } : {})
            }
          ])
        )
      }
    }
  }
})

async function advise(
  tree: Tree,
  state: AppState,
  o: {
    facts?: Record<string, BranchFacts | null>
    live?: string[]
    ages?: AdviceInput['ages']
  } = {}
): Promise<AdviceResult & { branch: ReturnType<typeof vi.fn> }> {
  const branch = vi.fn(async (task: Task) => o.facts?.[task.id] ?? null)
  const result = await buildAdvice(
    { fs: fakeFs(tree), branch },
    {
      state,
      live: new Set(o.live),
      now: NOW,
      ages: o.ages ?? ADVICE_AGES,
      folders,
      home: '/moly',
      platform: 'mac'
    }
  )
  return { ...result, branch }
}

const item = (items: FreeItem[], kind: FreeItem['kind']): FreeItem | undefined =>
  items.find((one) => one.kind === kind)

it('advises a merged worktree nobody opened for 14 days, whole, with its packages inside', async () => {
  const state = stateWith([worktreeTask('a')])
  const { items } = await advise(worktreeTree(['a']), state, { facts: { a: merged() } })
  expect(item(items, 'worktrees')).toEqual({
    kind: 'worktrees',
    bytes: 1000,
    targets: [{ id: 'a', bytes: 1000 }]
  })
  expect(item(items, 'packages')).toBeUndefined()
})

it('counts a squash-merged branch as merged: its commits are only in the merged pull request', async () => {
  const state = stateWith([worktreeTask('a')])
  const squashed: BranchFacts = {
    tip: 'feature-tip',
    pr: { state: 'MERGED', head: 'feature-tip' },
    uncommitted: 0
  }
  const { items } = await advise(worktreeTree(['a']), state, { facts: { a: squashed } })
  expect(item(items, 'worktrees')?.targets).toEqual([{ id: 'a', bytes: 1000 }])
})

it('keeps a worktree with uncommitted files and advises only its packages', async () => {
  const state = stateWith([worktreeTask('a')])
  const { kept, items } = await advise(worktreeTree(['a']), state, {
    facts: { a: { ...merged(), uncommitted: 2 } }
  })
  expect(item(items, 'worktrees')).toBeUndefined()
  expect(item(items, 'packages')?.targets).toEqual([{ id: 'a', bytes: 900 }])
  expect(kept).toEqual([{ kind: 'worktrees', reason: 'uncommitted', count: 1, labels: ['a'] }])
})

it('keeps a worktree with commits missing from the remote', async () => {
  const state = stateWith([worktreeTask('a')])
  const unpushed: BranchFacts = {
    tip: 'newer',
    pr: { state: 'MERGED', head: 'older' },
    uncommitted: 0
  }
  const { kept, items } = await advise(worktreeTree(['a']), state, { facts: { a: unpushed } })
  expect(item(items, 'worktrees')).toBeUndefined()
  expect(kept).toEqual([{ kind: 'worktrees', reason: 'unpushed', count: 1, labels: ['a'] }])
})

it('keeps a worktree whose pull request is open, closed, missing or unknown', async () => {
  const tasks = ['open', 'closed', 'none', 'unknown'].map((id) => worktreeTask(id))
  const { kept, items } = await advise(worktreeTree(tasks.map(({ id }) => id)), stateWith(tasks), {
    facts: {
      open: { tip: 'x', pr: { state: 'OPEN', head: 'x' }, uncommitted: 0 },
      closed: { tip: 'x', pr: { state: 'CLOSED', head: 'x' }, uncommitted: 0 },
      none: { tip: 'x', pr: null, uncommitted: 0 },
      unknown: null
    }
  })
  expect(item(items, 'worktrees')).toBeUndefined()
  expect(kept).toEqual([
    { kind: 'worktrees', reason: 'notMerged', count: 3, labels: ['open', 'closed', 'none'] },
    { kind: 'worktrees', reason: 'noGithub', count: 1, labels: ['unknown'] }
  ])
})

it('keeps a merged worktree someone opened in the last 14 days', async () => {
  const task = worktreeTask('a')
  const state = stateWith([task], [sessionOf('s', { taskId: 'a', lastActiveAt: daysAgo(3) })])
  const { kept, items, branch } = await advise(worktreeTree(['a']), state, {
    facts: { a: merged() }
  })
  expect(items).toEqual([])
  expect(branch).not.toHaveBeenCalled()
  expect(kept).toEqual(
    ['worktrees'].map((kind) => ({ kind, reason: 'recent', count: 1, labels: ['a'] }))
  )
})

it('never advises anything of a live session: its worktree, packages or rewind points', async () => {
  const state = stateWith(
    [worktreeTask('a'), worktreeTask('b'), worktreeTask('c')],
    [
      sessionOf('live', { taskId: 'a', lastActiveAt: daysAgo(20) }),
      sessionOf('working', { taskId: 'b', lastActiveAt: daysAgo(20), status: 'running' }),
      sessionOf('queued', { taskId: 'c', lastActiveAt: daysAgo(20) })
    ]
  )
  state.pendingPrompts = [
    {
      id: 'p',
      sessionId: 'queued',
      text: 'next',
      status: 'queued',
      createdAt: daysAgo(20),
      origin: 'user',
      fromSessionId: null,
      startsTurn: true,
      images: []
    }
  ]
  const tree = {
    ...worktreeTree(['a', 'b', 'c']),
    data: { cp: { a: { 'turn.json': new File(50) } } }
  }
  const facts = { a: merged(), b: merged(), c: merged() }
  const { kept, items, branch } = await advise(tree, state, { facts, live: ['live'] })
  expect(items).toEqual([])
  expect(branch).not.toHaveBeenCalled()
  expect(kept).toEqual([
    ...['worktrees'].map((kind) => ({
      kind,
      reason: 'openSession',
      count: 3,
      labels: ['a', 'b', 'c']
    })),
    { kind: 'checkpoints', reason: 'onBoard', count: 1, labels: ['/data/cp/a'] }
  ])
})

it('never advises a worktree whose work is still being compared', async () => {
  const state = stateWith([worktreeTask('a')])
  state.comparisons = [comparisonFor([memberFor('claude', { taskId: 'a' }), memberFor('codex')])]
  const { kept, items } = await advise(worktreeTree(['a']), state, { facts: { a: merged() } })
  expect(items).toEqual([])
  expect(kept).toContainEqual({ kind: 'worktrees', reason: 'comparing', count: 1, labels: ['a'] })
})

it('never advises a worktree Moly did not create: adopted, or outside its worktree folder', async () => {
  const adopted = worktreeTask('a', { adopted: true })
  const outside = taskOf('b', { worktreePath: '/home/code/b', createdAt: daysAgo(40) })
  const shallow = taskOf('c', { worktreePath: '/moly/worktrees/c', createdAt: daysAgo(40) })
  const tree: Tree = {
    ...worktreeTree(['a']),
    home: { code: { b: { node_modules: { 'x.js': new File(500) } } } }
  }
  ;(tree.moly as Tree).worktrees = {
    ...((tree.moly as Tree).worktrees as Tree),
    c: { node_modules: { 'x.js': new File(500) } }
  }
  const { items, branch } = await advise(tree, stateWith([adopted, outside, shallow]), {
    facts: { a: merged(), b: merged(), c: merged() }
  })
  expect(items).toEqual([])
  expect(branch).not.toHaveBeenCalled()
})

it('removes merged worktrees only under a pull request merge policy', async () => {
  const state = stateWith([worktreeTask('a')])
  state.settings.mergePolicy = 'direct'
  const { kept, items, branch } = await advise(worktreeTree(['a']), state, {
    facts: { a: merged() }
  })
  expect(item(items, 'worktrees')).toBeUndefined()
  expect(item(items, 'packages')?.targets).toEqual([{ id: 'a', bytes: 900 }])
  expect(branch).not.toHaveBeenCalled()
  expect(kept).toEqual([{ kind: 'worktrees', reason: 'noPrPolicy', count: 1, labels: ['a'] }])
})

it('advises downloaded packages of idle worktrees, never a linked or missing package folder', async () => {
  const tasks = ['real', 'linked', 'none', 'gone'].map((id) => worktreeTask(id))
  const tree = worktreeTree(['real'])
  const repo = (((tree.moly as Tree).worktrees as Tree).default as Tree).repo as Tree
  repo.linked = { node_modules: new Link('/shared/node_modules') }
  tree.shared = { node_modules: { 'x.js': new File(700) } }
  repo.none = { 'main.ts': new File(10) }
  const { items } = await advise(tree, stateWith(tasks))
  expect(item(items, 'packages')).toEqual({
    kind: 'packages',
    bytes: 900,
    targets: [{ id: 'real', bytes: 900 }]
  })
})

it('uses the age it is given for worktrees and packages', async () => {
  const state = stateWith([worktreeTask('a')])
  const { kept, items } = await advise(worktreeTree(['a']), state, {
    ages: { worktrees: 30, packages: 30, chats: 30 },
    facts: { a: merged() }
  })
  expect(items).toEqual([])
  expect(kept).toEqual(
    ['worktrees'].map((kind) => ({ kind, reason: 'recent', count: 1, labels: ['a'] }))
  )
})

it("advises Moly's old chat logs of sessions it no longer shows, in its accounts and isolated spaces", async () => {
  const state = stateWith([])
  state.sessions = [sessionOf('shown', { acpSessionId: UUID(2), agent: 'codex' })]
  const tree: Tree = {
    moly: {
      accounts: {
        codex: {
          acct: {
            sessions: {
              '2026': {
                '09': { '01': { [rollout(1)]: new File(400), [rollout(2)]: new File(300) } }
              }
            },
            archived_sessions: { [rollout(3)]: new File(200), [rollout(4)]: new File(100, 5) }
          }
        },
        claude: { acct: { projects: { '-repo': { [`${UUID(5)}.jsonl`]: new File(50) } } } }
      },
      spaces: {
        own: {
          history: {
            projects: { '-repo': { [`${UUID(6)}.jsonl`]: new File(30) } },
            sessions: { [rollout(7)]: new File(20) }
          }
        }
      }
    }
  }
  const { items } = await advise(tree, state)
  expect(item(items, 'chats')).toEqual({
    kind: 'chats',
    bytes: 700,
    targets: [
      { id: `/moly/accounts/codex/acct/sessions/2026/09/01/${rollout(1)}`, bytes: 400 },
      { id: `/moly/accounts/codex/acct/archived_sessions/${rollout(3)}`, bytes: 200 },
      { id: `/moly/accounts/claude/acct/projects/-repo/${UUID(5)}.jsonl`, bytes: 50 },
      { id: `/moly/spaces/own/history/projects/-repo/${UUID(6)}.jsonl`, bytes: 30 },
      { id: `/moly/spaces/own/history/sessions/${rollout(7)}`, bytes: 20 }
    ]
  })
})

it('never advises a file Moly did not create as a chat log, nor the agents’ own chat folders', async () => {
  const state = stateWith([])
  const accounts: Tree = {
    claude: {
      acct: {
        projects: new Link('/home/.claude/projects'),
        'history.jsonl': new File(900),
        'settings.json': new File(900),
        sessions: { [`${UUID(1)}.jsonl`]: new File(900) }
      },
      linked: { projects: { '-repo': new Link('/home/.claude/projects/-repo') } }
    },
    codex: {
      acct: {
        sessions: new Link('/home/.codex/sessions'),
        archived_sessions: {
          'notes.jsonl': new File(900),
          'rollout-latest.jsonl': new File(900),
          link: new Link(`/home/.codex/sessions/${rollout(4)}`)
        },
        'session_index.jsonl': new File(900)
      }
    },
    grok: { acct: { sessions: { [`${UUID(2)}.jsonl`]: new File(900) } } }
  }
  const spaces: Tree = {
    shared: { history: new Link('/home/.claude') },
    own: { config: { projects: { '-repo': { [`${UUID(8)}.jsonl`]: new File(900) } } } }
  }
  const home: Tree = {
    '.claude': { projects: { '-repo': { [`${UUID(3)}.jsonl`]: new File(900) } } },
    '.codex': { sessions: { [rollout(4)]: new File(900) } }
  }
  const { items } = await advise({ moly: { accounts, spaces }, home }, state)
  expect(items).toEqual([])
})

it('advises rewind points only of chats that are gone', async () => {
  const state = stateWith(
    [worktreeTask('kept'), worktreeTask('emptied', { createdAt: daysAgo(1) })],
    [sessionOf('s', { taskId: 'kept', lastActiveAt: daysAgo(1) })]
  )
  const tree: Tree = {
    data: {
      elsewhere: { 'd.json': new File(60) },
      cp: {
        kept: { 'a.json': new File(10) },
        emptied: { 'b.json': new File(20) },
        deleted: { 'c.json': new File(30), objects: { ab: { cdef: new File(40) } } },
        linked: new Link('/data/elsewhere'),
        'stray.json': new File(5)
      }
    }
  }
  const { kept, items } = await advise(tree, state)
  expect(item(items, 'checkpoints')).toEqual({
    kind: 'checkpoints',
    bytes: 90,
    targets: [
      { id: '/data/cp/emptied', bytes: 20 },
      { id: '/data/cp/deleted', bytes: 70 }
    ]
  })
  expect(kept).toContainEqual({
    kind: 'checkpoints',
    reason: 'onBoard',
    count: 1,
    labels: ['/data/cp/kept']
  })
})

it('leaves out a kind with nothing to free', async () => {
  const { items } = await advise({}, stateWith([]))
  expect(items).toEqual([])
})

it('reports the first refusal in removal order when branch checks overlap', async () => {
  const tasks = ['notMerged', 'unpushed', 'dirty'].map((id) => worktreeTask(id))
  const { kept } = await advise(worktreeTree(tasks.map(({ id }) => id)), stateWith(tasks), {
    facts: {
      notMerged: { tip: 'new', pr: { state: 'OPEN', head: 'old' }, uncommitted: 1 },
      unpushed: { tip: 'new', pr: { state: 'MERGED', head: 'old' }, uncommitted: 1 },
      dirty: { ...merged(), uncommitted: 1 }
    }
  })
  expect(kept.map(({ reason }) => reason)).toEqual(['notMerged', 'unpushed', 'uncommitted'])
})

it('counts thousands of recent logs with only the first labels, and checks board presence first', async () => {
  const count = 2000
  const logs = Object.fromEntries(
    Array.from({ length: count }, (_, n) => [
      `${n.toString(16).padStart(8, '0')}-0000-4000-8000-000000000000.jsonl`,
      new File(1, 1)
    ])
  )
  const state = stateWith([])
  state.sessions = [sessionOf('s', { acpSessionId: Object.keys(logs)[0].slice(0, -6) })]
  const { items, kept } = await advise(
    { moly: { accounts: { claude: { acct: { projects: { repo: logs } } } } } },
    state
  )
  expect(items).toEqual([])
  expect(kept).toEqual([
    {
      kind: 'chats',
      reason: 'onBoard',
      count: 1,
      labels: [`~/accounts/claude/acct/projects/repo/${Object.keys(logs)[0]}`]
    },
    {
      kind: 'chats',
      reason: 'recent',
      count: count - 1,
      labels: Object.keys(logs)
        .slice(1, 1 + KEPT_LABEL_LIMIT)
        .map((name) => `~/accounts/claude/acct/projects/repo/${name}`)
    }
  ])
})

it('does not list active or recent worktree folders to discover kept packages', async () => {
  const fs = { entries: vi.fn(async () => null) }
  const branch = vi.fn(async () => merged())
  const state = stateWith(
    [worktreeTask('recent'), worktreeTask('active')],
    [
      sessionOf('recent', { taskId: 'recent', lastActiveAt: daysAgo(1) }),
      sessionOf('active', { taskId: 'active', status: 'running', lastActiveAt: daysAgo(1) })
    ]
  )
  const { kept } = await buildAdvice(
    { fs, branch },
    { state, live: new Set(), now: NOW, ages: ADVICE_AGES, folders, home: '/moly', platform: 'mac' }
  )
  expect(kept.map(({ reason }) => reason)).toEqual(['recent', 'openSession'])
  expect(fs.entries.mock.calls.flat()).not.toContain(state.tasks[0].worktreePath)
  expect(fs.entries.mock.calls.flat()).not.toContain(state.tasks[1].worktreePath)
  expect(branch).not.toHaveBeenCalled()
})

it('keeps only known packages when their age is longer than the worktree age', async () => {
  const { items, kept, branch } = await advise(
    worktreeTree(['a']),
    stateWith([worktreeTask('a', { title: 'Task title' })]),
    {
      ages: { worktrees: 14, packages: 30, chats: 30 },
      facts: { a: null }
    }
  )
  expect(kept).toEqual([
    { kind: 'worktrees', reason: 'noGithub', count: 1, labels: ['Task title'] },
    { kind: 'packages', reason: 'recent', count: 1, labels: ['Task title'] }
  ])
  expect(items).toEqual([])
  expect(branch).toHaveBeenCalledTimes(1)
})

it('advises packages without branch facts when only the worktree is recent', async () => {
  const { items, kept, branch } = await advise(
    worktreeTree(['a']),
    stateWith([worktreeTask('a', { title: 'Task title' })]),
    {
      ages: { worktrees: 30, packages: 14, chats: 30 }
    }
  )
  expect(kept).toEqual([{ kind: 'worktrees', reason: 'recent', count: 1, labels: ['Task title'] }])
  expect(branch).not.toHaveBeenCalled()
  expect(item(items, 'packages')?.targets).toEqual([{ id: 'a', bytes: 900 }])
})

it('omits empty package folders because they free no storage', async () => {
  const tree = worktreeTree(['a'])
  const repo = (((tree.moly as Tree).worktrees as Tree).default as Tree).repo as Tree
  repo.a = { node_modules: {} }
  const { items, kept } = await advise(tree, stateWith([worktreeTask('a')]))
  expect(items).toEqual([])
  expect(kept).toEqual([{ kind: 'worktrees', reason: 'noGithub', count: 1, labels: ['a'] }])
})
