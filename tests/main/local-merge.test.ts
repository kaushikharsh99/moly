import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  askSessionToFix,
  askToCommit,
  giveLocalMergeToOrchestrator,
  handToOrchestrator,
  hideLocalMerge,
  localMergeAtTurnEnd,
  localMergeAtTurnStart,
  mergeIntoLocal,
  notNowLocalMerge,
  openProjectFolder,
  readLocalMerge,
  saveLocalMergePatch,
  stopLocalMergeFix,
  undoLocalMerge,
  type LocalMergeDeps
} from '../../src/main/finish/local-merge'
import { KeyedQueue } from '../../src/main/keyed-queue'
import { defaultState, parseState } from '../../src/main/store'
import { byId } from '../../src/shared/by-id'
import { newOrchestrator } from '../../src/shared/orchestrator/state'
import type { AppState, ChatItem, Session, TurnEnd } from '../../src/shared/types'
import { t, tEnglish } from '../../src/renderer/src/strings/t'
import { fixtureGitEnv, runGit } from '../fixtures/git'
import { sessionOf, taskOf } from '../fixtures/session'

vi.mock('electron', () => ({ app: { getPath: () => '/tmp/moly' } }))

let root: string
let repo: string
let worktree: string
let env: NodeJS.ProcessEnv
let state: AppState
let d: LocalMergeDeps
let locked = false
const unlock = vi.fn(() => {
  locked = false
})
// The stand-in agent: a prompt starts its turn.
const sendPrompt = vi.fn<LocalMergeDeps['sessions']['sendPrompt']>(async (sessionId) => {
  byId(state.sessions, sessionId, 'session').status = 'running'
  return {}
})
const handOver = vi.fn<LocalMergeDeps['handOver']>(async () => null)
const cancel = vi.fn<LocalMergeDeps['sessions']['cancel']>(async () => undefined)
const notice = vi.fn<LocalMergeDeps['sessions']['notice']>()
let transcripts: Record<string, ChatItem[]> = {}
const fixPrompt = tEnglish('localMerge.agent.fixClash', { target: 'main', files: 'hello.txt' })

async function commit(cwd: string, file: string, text: string): Promise<string> {
  await writeFile(join(cwd, file), text)
  await runGit(env, cwd, 'add', file)
  await runGit(env, cwd, 'commit', '-qm', `Write ${file}`)
  return runGit(env, cwd, 'rev-parse', 'HEAD')
}

const head = (): Promise<string> => runGit(env, repo, 'rev-parse', 'main')
const bar = (): ReturnType<typeof readLocalMerge> => readLocalMerge(d, 's')

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'moly-session-merge-'))
  repo = join(root, 'repo')
  worktree = join(root, 'worktree')
  env = fixtureGitEnv(root)
  await runGit(env, root, 'init', '-q', '-b', 'main', repo)
  await commit(repo, 'README.md', 'fixture\n')
  await runGit(env, repo, 'worktree', 'add', '-q', '-b', 'moly/t', worktree, 'main')
  state = defaultState()
  state.projects.push({
    id: 'project',
    spaceId: state.spaces[0].id,
    repoPath: repo,
    name: 'repo',
    slug: 'repo',
    secrets: [],
    overrides: {}
  })
  state.tasks.push(taskOf('t', { branch: 'moly/t', worktreePath: worktree, baseRef: 'main' }))
  state.sessions.push(sessionOf('s', { taskId: 't' }))
  vi.clearAllMocks()
  locked = false
  transcripts = {}
  d = {
    store: {
      get: () => state,
      update: (fn) => {
        fn(state)
        return state
      }
    },
    sessions: {
      lockTask: vi.fn(() => {
        if (locked) throw new Error(t('localMerge.locked'))
        locked = true
        return { unlock, stopAdapters: vi.fn(), removeSessions: vi.fn(), forget: vi.fn() }
      }),
      sendPrompt,
      cancel,
      notice,
      transcriptSnapshot: (sessionId) => transcripts[sessionId] ?? [],
      // The step that ran the turn end handlers saves the session's status before the next one.
      transition: async (_sessionId, step) => {
        state.sessions[0].status = 'idle'
        return step()
      }
    },
    orchestrators: { get: () => newOrchestrator('project', []) },
    handOver,
    gitEnv: async () => env,
    report: (message) => {
      throw new Error(`unexpected report: ${message}`)
    },
    queue: new KeyedQueue()
  }
})

afterEach(async () => {
  await rm(root, { recursive: true, force: true })
})

it('merges nothing and records nothing when the branch has no commits the folder lacks', async () => {
  const before = await head()
  await mergeIntoLocal(d, 's', false)
  expect(await head()).toBe(before)
  expect(state.tasks[0].localMerge).toBeUndefined()
})

describe('a session with a commit the local folder lacks', () => {
  beforeEach(async () => {
    await commit(worktree, 'hello.txt', 'hello\n')
  })

  it('asks, merges into the default branch and keeps the worktree', async () => {
    expect(await bar()).toEqual({ kind: 'ask', ahead: 1, orchestrator: false })
    const before = await head()
    await mergeIntoLocal(d, 's', false)
    expect(await readFile(join(repo, 'hello.txt'), 'utf8')).toBe('hello\n')
    expect(await runGit(env, repo, 'rev-parse', 'main^1')).toBe(before)
    expect(await runGit(env, worktree, 'status', '--porcelain')).toBe('')
    expect(await bar()).toEqual({ kind: 'merged' })
    expect(state.tasks[0].localMerge?.merge?.sessionId).toBe('s')
    expect(state.projects[0].overrides.localMerge).toBeUndefined()
  })

  it('stores Hide for this merge across sessions and restarts, then shows a later merge', async () => {
    await mergeIntoLocal(d, 's', false)
    const merge = state.tasks[0].localMerge?.merge
    await hideLocalMerge(d, 't')
    expect(state.tasks[0].localMerge?.merge).toEqual({ ...merge, hidden: true })
    const restored = parseState(JSON.stringify(state))
    expect(restored).not.toBeNull()
    if (!restored) throw new Error('State did not restore')
    state = restored
    state.sessions.push(sessionOf('other', { taskId: 't' }))
    expect(await bar()).toEqual({ kind: 'none' })
    expect(await readLocalMerge(d, 'other')).toEqual({ kind: 'none' })
    await commit(worktree, 'more.txt', 'more\n')
    await mergeIntoLocal(d, 's', false)
    expect(state.tasks[0].localMerge?.merge?.hidden).toBeUndefined()
    expect(await bar()).toEqual({ kind: 'merged' })
  })

  it('queues Hide behind a merge of the same task', async () => {
    const merging = mergeIntoLocal(d, 's', false)
    const hiding = hideLocalMerge(d, 't')
    await Promise.all([merging, hiding])
    expect(state.tasks[0].localMerge?.merge?.hidden).toBe(true)
    expect(await bar()).toEqual({ kind: 'none' })
  })

  it('does nothing when there is no merge or it is already hidden', async () => {
    const update = vi.spyOn(d.store, 'update')
    await hideLocalMerge(d, 't')
    expect(update).not.toHaveBeenCalled()
    expect(state.tasks[0].localMerge).toBeUndefined()
    await mergeIntoLocal(d, 's', false)
    await hideLocalMerge(d, 't')
    update.mockClear()
    await hideLocalMerge(d, 't')
    expect(update).not.toHaveBeenCalled()
  })

  it('sets the project to merge on its own with Always merge', async () => {
    await mergeIntoLocal(d, 's', true)
    expect(state.projects[0].overrides.localMerge).toBe('merge')
  })

  it('takes the merge out with Undo and keeps the commits the session made since', async () => {
    const before = await head()
    await mergeIntoLocal(d, 's', false)
    const newer = await commit(worktree, 'more.txt', 'more\n')
    await undoLocalMerge(d, 't')
    expect(await head()).toBe(before)
    expect(await runGit(env, repo, 'ls-files')).toBe('README.md')
    expect(await runGit(env, repo, 'rev-parse', 'moly/t')).toBe(newer)
    expect(await bar()).toEqual({ kind: 'ask', ahead: 2, orchestrator: false })
  })

  it('shows the folder on another branch or none in the bar until it is back on its own', async () => {
    await runGit(env, repo, 'switch', '-q', '-c', 'other')
    await mergeIntoLocal(d, 's', false)
    expect(await bar()).toEqual({
      kind: 'refused',
      reason: 'notOnTarget',
      current: 'other',
      target: 'main',
      waits: true
    })
    await runGit(env, repo, 'switch', '-q', '--detach', 'main')
    await mergeIntoLocal(d, 's', false)
    expect(await bar()).toEqual({
      kind: 'refused',
      reason: 'detached',
      target: 'main',
      waits: true
    })
    await runGit(env, repo, 'switch', '-q', 'main')
    expect(await bar()).toEqual({ kind: 'merged' })
  })

  describe('after Always merge refused for files not committed', () => {
    let before: string

    beforeEach(async () => {
      await writeFile(join(worktree, 'hello.txt'), 'edited\n')
      await writeFile(join(worktree, 'new.txt'), 'new\n')
      before = await head()
      await mergeIntoLocal(d, 's', true)
    })

    it('keeps the choice, records the refusal and says it waits, without trying again', async () => {
      expect(state.projects[0].overrides.localMerge).toBe('merge')
      expect(state.tasks[0].localMerge?.refused?.kind).toBe('uncommitted')
      expect(await bar()).toEqual({
        kind: 'refused',
        reason: 'uncommitted',
        files: ['hello.txt', 'new.txt'],
        waits: true
      })
      expect(await bar()).toMatchObject({ kind: 'refused', waits: true })
      expect(d.sessions.lockTask).toHaveBeenCalledTimes(1)
      expect(await head()).toBe(before)
    })

    // A second session of the task wrote new.txt through a file tool.
    function docsWroteNewTxt(): void {
      state.sessions[0].name = 'Builder'
      state.sessions.push(sessionOf('o', { taskId: 't', name: 'Docs' }))
      transcripts.o = [
        {
          kind: 'tool',
          id: 'w',
          turnId: 'turn',
          title: 'Write new.txt',
          toolName: 'Write',
          status: 'completed',
          startedAt: '2026-12-19T10:00:00.000Z',
          content: [{ type: 'diff', path: join(worktree, 'new.txt'), newText: 'new\n' }]
        }
      ]
    }

    it('asks the session that wrote a file to commit it, and the bar’s session the rest', async () => {
      docsWroteNewTxt()
      await askToCommit(d, 's')
      expect(sendPrompt).toHaveBeenCalledTimes(2)
      expect(sendPrompt).toHaveBeenCalledWith(
        'o',
        tEnglish('localMerge.agent.commit', { files: 'new.txt' })
      )
      expect(sendPrompt).toHaveBeenCalledWith(
        's',
        tEnglish('localMerge.agent.commit', { files: 'hello.txt' })
      )
      expect(notice).toHaveBeenCalledWith(
        's',
        t('localMerge.askedToCommit', { sessions: 'Builder and Docs' })
      )
    })

    it('says nothing is left to commit once the files were committed meanwhile', async () => {
      await runGit(env, worktree, 'add', '-A')
      await runGit(env, worktree, 'commit', '-qm', 'Save the files')
      await expect(askToCommit(d, 's')).rejects.toThrow(t('localMerge.nothingToCommit'))
      expect(sendPrompt).not.toHaveBeenCalled()
    })

    it('notes the sessions already asked when a later ask fails', async () => {
      docsWroteNewTxt()
      sendPrompt.mockImplementationOnce(async () => ({})).mockRejectedValueOnce(new Error('gone'))
      await expect(askToCommit(d, 's')).rejects.toThrow('gone')
      expect(notice).toHaveBeenCalledWith(
        's',
        t('localMerge.askedToCommit', { sessions: 'Builder' })
      )
    })

    it('merges on its own once the files are committed', async () => {
      await runGit(env, worktree, 'add', '-A')
      await runGit(env, worktree, 'commit', '-qm', 'Save the files')
      expect(await bar()).toEqual({ kind: 'merged' })
      expect(await readFile(join(repo, 'new.txt'), 'utf8')).toBe('new\n')
    })

    it('merges on its own once the files are cleaned without a commit', async () => {
      await runGit(env, worktree, 'checkout', '--', 'hello.txt')
      await rm(join(worktree, 'new.txt'))
      expect(await bar()).toEqual({ kind: 'merged' })
      expect(await readFile(join(repo, 'hello.txt'), 'utf8')).toBe('hello\n')
    })

    it('reports a try that fails once the files are cleaned and does not make it again', async () => {
      await runGit(env, worktree, 'checkout', '--', 'hello.txt')
      await rm(join(worktree, 'new.txt'))
      await commit(repo, 'other.txt', 'other\n')
      const gitPath = ['rev-parse', '--path-format=absolute', '--git-path', 'index.lock']
      await writeFile(await runGit(env, worktree, ...gitPath), '')
      const report = vi.fn()
      d.report = report
      expect(await bar()).toEqual({ kind: 'ask', ahead: 1, orchestrator: false })
      expect(report).toHaveBeenCalledWith(
        expect.stringMatching(/Could not bring the newer changes of main/)
      )
      await bar()
      expect(d.sessions.lockTask).toHaveBeenCalledTimes(2)
    })

    it('leaves the merge to the end of a turn that holds the task', async () => {
      await runGit(env, worktree, 'checkout', '--', 'hello.txt')
      await rm(join(worktree, 'new.txt'))
      locked = true
      expect(await bar()).toEqual({ kind: 'ask', ahead: 1, orchestrator: false })
      expect(await head()).toBe(before)
      locked = false
      state.sessions[0].status = 'running'
      await localMergeAtTurnEnd(d, {
        started: true,
        retrying: false,
        sessionId: 's',
        origins: ['user'],
        stopReason: 'end_turn',
        error: null,
        finalMessage: ''
      })
      expect(await bar()).toEqual({ kind: 'merged' })
    })

    it('leaves the merge to another session of the task that is still working', async () => {
      await runGit(env, worktree, 'checkout', '--', 'hello.txt')
      await rm(join(worktree, 'new.txt'))
      state.sessions.push(sessionOf('s2', { taskId: 't', status: 'running' }))
      expect(await bar()).toEqual({ kind: 'ask', ahead: 1, orchestrator: false })
      expect(await head()).toBe(before)
    })
  })

  it('refuses Undo once the default branch has moved on, with nothing changed', async () => {
    await mergeIntoLocal(d, 's', false)
    const moved = await commit(repo, 'later.txt', 'later\n')
    await expect(undoLocalMerge(d, 't')).rejects.toThrow(
      t('localMerge.undo.moved', { target: 'main' })
    )
    expect(await head()).toBe(moved)
  })

  it('lists unsaved files and changes nothing when the folder has them, on Ask me', async () => {
    state.projects[0].overrides.localMerge = 'ask'
    await writeFile(join(repo, 'README.md'), 'edited\n')
    const before = await head()
    await mergeIntoLocal(d, 's', false)
    expect(await head()).toBe(before)
    expect(await readFile(join(repo, 'README.md'), 'utf8')).toBe('edited\n')
    expect(await bar()).toEqual({ kind: 'refused', reason: 'unsaved', files: ['README.md'] })
    await runGit(env, repo, 'checkout', '--', 'README.md')
    expect(await bar()).toEqual({ kind: 'ask', ahead: 1, orchestrator: false })
  })

  it('does not count files outside git as unsaved', async () => {
    await writeFile(join(repo, 'notes.txt'), 'mine\n')
    await mergeIntoLocal(d, 's', false)
    expect(await bar()).toEqual({ kind: 'merged' })
    expect(await readFile(join(repo, 'notes.txt'), 'utf8')).toBe('mine\n')
  })

  it('names a file outside git in the way in the bar, with nothing changed, and merges once it is moved', async () => {
    await writeFile(join(repo, 'hello.txt'), 'mine\n')
    const before = await head()
    await mergeIntoLocal(d, 's', false)
    expect(await bar()).toEqual({
      kind: 'refused',
      reason: 'untrackedDiffer',
      files: ['hello.txt'],
      waits: true
    })
    expect(await head()).toBe(before)
    expect(await readFile(join(repo, 'hello.txt'), 'utf8')).toBe('mine\n')
    await rm(join(repo, 'hello.txt'))
    expect(await bar()).toEqual({ kind: 'merged' })
  })

  it('keeps a refusal when the user starts ignoring the conflicting file', async () => {
    await writeFile(join(repo, 'hello.txt'), 'mine\n')
    const before = await head()
    await mergeIntoLocal(d, 's', false)
    const refused = {
      kind: 'refused',
      reason: 'untrackedDiffer',
      files: ['hello.txt'],
      waits: true
    }
    expect(await bar()).toEqual(refused)
    await writeFile(join(repo, '.git', 'info', 'exclude'), 'hello.txt\n')
    expect(await bar()).toEqual(refused)
    expect(await head()).toBe(before)
    expect(await readFile(join(repo, 'hello.txt'), 'utf8')).toBe('mine\n')
  })

  it('tries again once a file in the way is committed in the folder instead of moved', async () => {
    await writeFile(join(repo, 'hello.txt'), 'mine\n')
    await mergeIntoLocal(d, 's', false)
    await runGit(env, repo, 'add', 'hello.txt')
    await runGit(env, repo, 'commit', '-qm', 'Keep mine')
    await bar()
    expect(state.tasks[0].localMerge?.refused?.kind).toBe('clash')
  })

  it('names the clashing files and leaves the folder as it was', async () => {
    state.projects[0].overrides.localMerge = 'ask'
    const newer = await commit(repo, 'hello.txt', 'other\n')
    await mergeIntoLocal(d, 's', false)
    expect(await head()).toBe(newer)
    expect(await runGit(env, repo, 'status', '--porcelain')).toBe('')
    expect(await bar()).toEqual({ kind: 'clash', files: ['hello.txt'], orchestrator: false })
    await askSessionToFix(d, 's')
    expect(unlock).toHaveBeenCalledOnce()
    expect(sendPrompt).toHaveBeenCalledWith('s', fixPrompt)
  })

  it('takes the folder’s newer commits into the branch first and merges with no bar', async () => {
    const newer = await commit(repo, 'other.txt', 'other\n')
    await mergeIntoLocal(d, 's', false)
    expect(await bar()).toEqual({ kind: 'merged' })
    expect(await readFile(join(repo, 'hello.txt'), 'utf8')).toBe('hello\n')
    expect(await readFile(join(repo, 'other.txt'), 'utf8')).toBe('other\n')
    const { merge } = state.tasks[0].localMerge ?? {}
    expect(merge?.tip).toBe(await runGit(env, worktree, 'rev-parse', 'HEAD'))
    await runGit(env, worktree, 'merge-base', '--is-ancestor', newer, 'moly/t')
    expect(await runGit(env, worktree, 'status', '--porcelain')).toBe('')
  })

  it('leaves the worktree as it was and records both tips when the pull clashes', async () => {
    const tip = await runGit(env, worktree, 'rev-parse', 'HEAD')
    const newer = await commit(repo, 'hello.txt', 'other\n')
    await mergeIntoLocal(d, 's', false)
    expect(await runGit(env, worktree, 'rev-parse', 'HEAD')).toBe(tip)
    expect(await runGit(env, worktree, 'status', '--porcelain')).toBe('')
    await expect(
      runGit(env, worktree, 'rev-parse', '-q', '--verify', 'MERGE_HEAD')
    ).rejects.toThrow()
    expect(state.tasks[0].localMerge?.refused).toEqual({
      kind: 'clash',
      files: ['hello.txt'],
      tip,
      targetTip: newer,
      clash: { sessionId: 's', fixTurns: 1, fixing: true }
    })
    expect(state.tasks[0].localMerge?.merge).toBeUndefined()
  })

  it('says why the pull failed, not a clash, when git cannot make the merge', async () => {
    await commit(repo, 'other.txt', 'other\n')
    const lock = await runGit(
      env,
      worktree,
      'rev-parse',
      '--path-format=absolute',
      '--git-path',
      'index.lock'
    )
    await writeFile(lock, '')
    const tip = await runGit(env, worktree, 'rev-parse', 'HEAD')
    await expect(mergeIntoLocal(d, 's', false)).rejects.toThrow(
      /Could not bring the newer changes of main into moly\/t/
    )
    expect(await runGit(env, worktree, 'rev-parse', 'HEAD')).toBe(tip)
    expect(state.tasks[0].localMerge?.refused).toBeUndefined()
    expect(unlock).toHaveBeenCalledOnce()
  })

  it('saves a patch of the branch that git apply takes whatever the diff config, and nothing on cancel', async () => {
    await runGit(env, repo, 'config', 'diff.noprefix', 'true')
    const path = join(root, 'work.patch')
    const choosePath = vi.fn(async () => path)
    await saveLocalMergePatch(d, 't', choosePath)
    expect(choosePath).toHaveBeenCalledWith('moly-t.patch')
    await runGit(env, repo, 'apply', path)
    expect(await readFile(join(repo, 'hello.txt'), 'utf8')).toBe('hello\n')
    await rm(path)
    await saveLocalMergePatch(d, 't', async () => null)
    await expect(readFile(path)).rejects.toThrow()
  })

  it('hides the question after Not now until the session commits again', async () => {
    await notNowLocalMerge(d, 't')
    expect(await bar()).toEqual({ kind: 'none' })
    await commit(worktree, 'more.txt', 'more\n')
    expect(await bar()).toEqual({ kind: 'ask', ahead: 2, orchestrator: false })
  })

  it('hands the whole branch to the orchestrator and remembers it was given', async () => {
    await giveLocalMergeToOrchestrator(d, 's', 'branch')
    expect(handOver).toHaveBeenCalledWith('s', 'branch', true)
    expect(state.tasks[0].localMerge).toEqual({ given: true })
  })

  it.each([
    ['the bar', () => giveLocalMergeToOrchestrator(d, 's', 'session')],
    ['the menu', () => handToOrchestrator(d, 's', 'session', false)]
  ])(
    'hands only the session over from %s, and asks again once the branch moves on',
    async (_from, give) => {
      handOver.mockImplementationOnce(() => runGit(env, worktree, 'rev-parse', 'HEAD'))
      await give()
      expect(handOver).toHaveBeenCalledOnce()
      expect(await bar()).toEqual({ kind: 'none' })
      await commit(worktree, 'more.txt', 'more\n')
      expect(await bar()).toEqual({ kind: 'ask', ahead: 2, orchestrator: false })
    }
  )

  it('offers nothing in a project with a remote', async () => {
    await runGit(env, repo, 'remote', 'add', 'origin', 'https://example.invalid/repo.git')
    expect(await bar()).toEqual({ kind: 'none' })
    await expect(mergeIntoLocal(d, 's', false)).rejects.toThrow(t('localMerge.notOffered'))
  })
})

describe('a clean turn end', () => {
  const turnEnd = (o: Partial<TurnEnd> = {}): Promise<void> => {
    const ending = state.sessions.find(({ id }) => id === (o.sessionId ?? 's'))
    if (ending) ending.status = 'idle'
    return localMergeAtTurnEnd(d, {
      started: true,
      retrying: false,
      sessionId: 's',
      origins: ['user'],
      stopReason: 'end_turn',
      error: null,
      finalMessage: '',
      ...o
    })
  }

  beforeEach(async () => {
    await commit(worktree, 'hello.txt', 'hello\n')
    // The turn end handlers run before the session's status leaves running.
    state.sessions[0].status = 'running'
  })

  it('preserves ignored local settings when a task starts tracking the same path', async () => {
    const file = 'settings.local.json'
    const local = '{"theme":"custom"}\n'
    await commit(repo, '.gitignore', file + '\n')
    await runGit(env, worktree, 'merge', '--no-edit', 'main')
    await writeFile(join(repo, file), local)
    await writeFile(join(worktree, '.gitignore'), '# Settings now tracked\n')
    await runGit(env, worktree, 'add', '.gitignore')
    await commit(worktree, file, '{"theme":"default"}\n')
    const before = await head()
    expect(await runGit(env, repo, 'check-ignore', file)).toBe(file)
    await turnEnd()
    expect(await readFile(join(repo, file), 'utf8')).toBe(local)
    expect(await head()).toBe(before)
    expect(await bar()).toEqual({
      kind: 'refused',
      reason: 'untrackedDiffer',
      files: [file],
      waits: true
    })
    await rm(join(repo, file))
    expect(await bar()).toEqual({ kind: 'merged' })
  })

  it.each([
    ['settings/local/theme.json', 'settings'],
    ['settings', 'settings/local/theme.json']
  ])('preserves ignored %s when the merge adds %s', async (local, incoming) => {
    const nestedRoot = local === 'settings' ? worktree : repo
    await mkdir(join(nestedRoot, 'settings', 'local'), { recursive: true })
    await commit(worktree, incoming, 'same bytes\n')
    await writeFile(join(repo, '.git', 'info', 'exclude'), 'settings\n')
    await writeFile(join(repo, local), 'same bytes\n')
    expect(await runGit(env, repo, 'check-ignore', local)).toBe(local)
    const before = await head()
    await turnEnd()
    expect(await readFile(join(repo, local), 'utf8')).toBe('same bytes\n')
    expect(await head()).toBe(before)
    expect(await bar()).toEqual({
      kind: 'refused',
      reason: 'untrackedDiffer',
      files: [local],
      waits: true
    })
    await rm(join(repo, local))
    expect(await bar()).toEqual({ kind: 'merged' })
    expect(await readFile(join(repo, incoming), 'utf8')).toBe('same bytes\n')
  })

  it('merges alongside an ignored sibling with a shared name prefix', async () => {
    await mkdir(join(worktree, 'settings'))
    await commit(worktree, 'settings/theme', 'incoming\n')
    await mkdir(join(repo, 'settings'))
    await writeFile(join(repo, '.git', 'info', 'exclude'), 'settings/\n')
    await writeFile(join(repo, 'settings/theme.local'), 'mine\n')
    await turnEnd()
    expect(await bar()).toEqual({ kind: 'merged' })
    expect(await readFile(join(repo, 'settings/theme.local'), 'utf8')).toBe('mine\n')
  })

  it('asks and changes nothing on Ask me', async () => {
    state.projects[0].overrides.localMerge = 'ask'
    const before = await head()
    await turnEnd()
    expect(await head()).toBe(before)
    expect(await bar()).toEqual({ kind: 'ask', ahead: 1, orchestrator: false })
  })

  it('merges by default, also on Give to the orchestrator in a project without one', async () => {
    await turnEnd()
    expect(await bar()).toEqual({ kind: 'merged' })
    await undoLocalMerge(d, 't')
    await commit(worktree, 'more.txt', 'more\n')
    state.projects[0].overrides.localMerge = 'orchestrator'
    await turnEnd()
    expect(handOver).not.toHaveBeenCalled()
    expect(await bar()).toEqual({ kind: 'merged' })
  })

  it('leaves work the folder already holds, committed or not, and says so', async () => {
    await writeFile(join(repo, 'hello.txt'), 'hello\n')
    const before = await head()
    await turnEnd()
    expect(await head()).toBe(before)
    expect(await bar()).toEqual({ kind: 'in-folder' })
    await runGit(env, repo, 'add', 'hello.txt')
    await runGit(env, repo, 'commit', '-qm', 'Apply the patch by hand')
    expect(await bar()).toEqual({ kind: 'in-folder' })
  })

  describe('on Merge on its own', () => {
    beforeEach(() => {
      state.projects[0].overrides.localMerge = 'merge'
    })

    it('merges without the question and shows only the merged bar', async () => {
      await turnEnd()
      expect(await readFile(join(repo, 'hello.txt'), 'utf8')).toBe('hello\n')
      expect(await bar()).toEqual({ kind: 'merged' })
      expect(state.tasks[0].localMerge?.merge?.sessionId).toBe('s')
      state.sessions.push(sessionOf('other', { taskId: 't' }))
      expect(await readLocalMerge(d, 'other')).toEqual({ kind: 'none' })
    })

    it('does nothing at a turn that did not end cleanly', async () => {
      const before = await head()
      await turnEnd({ stopReason: 'cancelled' })
      await turnEnd({ error: new Error('cut'), stopReason: 'error' })
      expect(await head()).toBe(before)
    })

    it.each<[string, Partial<Session>]>([
      ['planner', { planner: true }],
      ['checker', { checker: { chain: 'c', item: 'W1', step: 'alpha', reminders: 0 } }]
    ])("queues no step behind a %s's turn end", async (_role, role) => {
      Object.assign(state.sessions[0], role)
      const transition = vi.spyOn(d.sessions, 'transition')
      const before = await head()
      await turnEnd()
      expect(transition).not.toHaveBeenCalled()
      expect(await head()).toBe(before)
    })

    it('does nothing, quietly, for a session removed or a task locked meanwhile', async () => {
      d.sessions.transition = async () => {
        throw new Error(t('localMerge.locked'))
      }
      const before = await head()
      await turnEnd()
      expect(await head()).toBe(before)
    })

    it('does nothing, quietly, for a session removed while its turn end waits', async () => {
      d.sessions.transition = async (sessionId, step) => {
        byId(state.sessions, sessionId, 'session')
        return step()
      }
      const underWay = Promise.withResolvers<void>()
      const merging = d.queue.run('t', () => underWay.promise)
      const before = await head()
      const ended = turnEnd()
      state.sessions = []
      underWay.resolve()
      await Promise.all([merging, ended])
      expect(await head()).toBe(before)
    })

    it('does nothing, quietly, when a turn starts before the merge takes the task', async () => {
      locked = true
      const before = await head()
      await turnEnd()
      expect(await head()).toBe(before)
    })

    it('leaves the merge to another session of the task that is still working', async () => {
      state.sessions.push(sessionOf('s2', { taskId: 't', status: 'running' }))
      const before = await head()
      await turnEnd()
      expect(await head()).toBe(before)
    })

    it('shows the unsaved bar and leaves a folder with unsaved changes as it was', async () => {
      await writeFile(join(repo, 'README.md'), 'edited\n')
      const before = await head()
      await turnEnd()
      expect(await head()).toBe(before)
      expect(await readFile(join(repo, 'README.md'), 'utf8')).toBe('edited\n')
      expect(await bar()).toEqual({
        kind: 'refused',
        reason: 'unsaved',
        files: ['README.md'],
        waits: true
      })
      await runGit(env, repo, 'checkout', '--', 'README.md')
      expect(await bar()).toEqual({ kind: 'merged' })
    })

    it('shows the session’s uncommitted files, then merges once they are committed', async () => {
      await writeFile(join(worktree, 'more.txt'), 'more\n')
      const before = await head()
      await turnEnd()
      expect(await head()).toBe(before)
      expect(await bar()).toEqual({
        kind: 'refused',
        reason: 'uncommitted',
        files: ['more.txt'],
        waits: true
      })
      await commit(worktree, 'more.txt', 'more\n')
      state.sessions[0].status = 'running'
      await turnEnd()
      expect(await bar()).toEqual({ kind: 'merged' })
      expect(await readFile(join(repo, 'more.txt'), 'utf8')).toBe('more\n')
    })

    it('merges at the next turn end once the worktree has nothing uncommitted, at the same tip', async () => {
      await writeFile(join(worktree, 'scratch.txt'), 'scratch\n')
      await turnEnd()
      expect(await bar()).toEqual({
        kind: 'refused',
        reason: 'uncommitted',
        files: ['scratch.txt'],
        waits: true
      })
      await rm(join(worktree, 'scratch.txt'))
      state.sessions[0].status = 'running'
      await turnEnd()
      expect(await bar()).toEqual({ kind: 'merged' })
    })

    describe('with a clash with newer changes in the folder', () => {
      let newer: string

      beforeEach(async () => {
        newer = await commit(repo, 'hello.txt', 'other\n')
      })

      // The session's turn: it merges main into its branch and settles the file.
      async function resolve(): Promise<void> {
        await runGit(env, worktree, 'merge', '-q', '--no-commit', 'main').catch(() => undefined)
        await writeFile(join(worktree, 'hello.txt'), 'both\n')
        await runGit(env, worktree, 'add', 'hello.txt')
        await runGit(env, worktree, 'commit', '-qm', 'Combine')
      }

      it('asks the session to fix it, shows no bar meanwhile, and merges once it has', async () => {
        await turnEnd()
        expect(await head()).toBe(newer)
        expect(sendPrompt).toHaveBeenCalledOnce()
        expect(sendPrompt).toHaveBeenCalledWith('s', fixPrompt)
        expect(await bar()).toEqual({ kind: 'none' })
        await resolve()
        await turnEnd()
        expect(await readFile(join(repo, 'hello.txt'), 'utf8')).toBe('both\n')
        expect(await bar()).toEqual({ kind: 'merged' })
        expect(sendPrompt).toHaveBeenCalledOnce()
      })

      it('merges after Fix it on Ask me once the session’s turn resolved the clash', async () => {
        state.projects[0].overrides.localMerge = 'ask'
        await mergeIntoLocal(d, 's', false)
        expect(sendPrompt).not.toHaveBeenCalled()
        await askSessionToFix(d, 's')
        expect(sendPrompt).toHaveBeenCalledWith('s', fixPrompt)
        await resolve()
        await turnEnd()
        expect(await bar()).toEqual({ kind: 'merged' })
      })

      it('counts a turn that leaves its merge open as a failed try and keeps that merge', async () => {
        await turnEnd()
        await runGit(env, worktree, 'merge', '-q', 'main').catch(() => undefined)
        await turnEnd()
        expect(sendPrompt).toHaveBeenCalledTimes(2)
        await runGit(env, worktree, 'rev-parse', '-q', '--verify', 'MERGE_HEAD')
        expect(await head()).toBe(newer)
      })

      it('waits for the real end of a fix turn that is only being retried', async () => {
        await turnEnd()
        await turnEnd({ retrying: true, error: new Error('dropped'), stopReason: 'error' })
        expect(sendPrompt).toHaveBeenCalledOnce()
        expect(state.tasks[0].localMerge?.refused?.clash?.fixing).toBe(true)
      })

      it('keeps the fix going through a turn that Moly’s restart cut off', async () => {
        await turnEnd()
        await turnEnd({ stopReason: 'cancelled', shutdown: true })
        expect(sendPrompt).toHaveBeenCalledOnce()
        expect(state.tasks[0].localMerge?.refused?.clash).toMatchObject({ fixing: true })
        await resolve()
        await turnEnd()
        expect(await bar()).toEqual({ kind: 'merged' })
      })

      it('never takes another session’s turn end as the fix end once the fixer is gone', async () => {
        await turnEnd()
        state.sessions[0].status = 'idle'
        state.sessions[0].archivedAt = new Date(0).toISOString()
        state.sessions.push(sessionOf('s2', { taskId: 't' }))
        const before = await head()
        await turnEnd({ sessionId: 's2' })
        expect(state.tasks[0].localMerge?.refused?.clash?.fixing).toBe(true)
        expect(await head()).toBe(before)
      })

      it('stops the fix turn on Stop and shows the bar, asking no more', async () => {
        await turnEnd()
        state.sessions[0].status = 'running'
        await stopLocalMergeFix(d, 't')
        expect(cancel).toHaveBeenCalledWith('s')
        await turnEnd({ stopReason: 'cancelled' })
        expect(sendPrompt).toHaveBeenCalledOnce()
        expect(await bar()).toEqual({ kind: 'clash', files: ['hello.txt'], orchestrator: false })
      })

      it('shows the bar after two fix turns that leave the clash, and asks no more', async () => {
        await turnEnd()
        await turnEnd()
        expect(sendPrompt).toHaveBeenCalledTimes(2)
        expect(await bar()).toEqual({ kind: 'none' })
        await turnEnd()
        expect(sendPrompt).toHaveBeenCalledTimes(2)
        expect(await head()).toBe(newer)
        expect(await bar()).toEqual({ kind: 'clash', files: ['hello.txt'], orchestrator: false })
      })

      it('counts the fix turns across the session’s own commits', async () => {
        await turnEnd()
        await commit(worktree, 'notes.txt', 'one\n')
        await turnEnd()
        await commit(worktree, 'notes.txt', 'two\n')
        await turnEnd()
        expect(sendPrompt).toHaveBeenCalledTimes(2)
        expect((await bar()).kind).toBe('clash')
      })

      it('counts a fix turn that fails and then shows the bar', async () => {
        await turnEnd()
        await turnEnd({ error: new Error('cut'), stopReason: 'error' })
        expect(sendPrompt).toHaveBeenCalledTimes(2)
        await turnEnd({ error: new Error('cut'), stopReason: 'error' })
        expect(sendPrompt).toHaveBeenCalledTimes(2)
        expect((await bar()).kind).toBe('clash')
      })

      it('shows the bar, and asks no more, after the author stops the fix turn', async () => {
        await turnEnd()
        await turnEnd({ stopReason: 'cancelled' })
        expect(sendPrompt).toHaveBeenCalledOnce()
        expect((await bar()).kind).toBe('clash')
      })

      it('shows the bar when a clean fix turn ends with the merge not tried', async () => {
        await turnEnd()
        state.sessions.push(sessionOf('other', { taskId: 't', status: 'running' }))
        await turnEnd()
        expect(sendPrompt).toHaveBeenCalledOnce()
        expect((await bar()).kind).toBe('clash')
      })

      it('keeps the count through a folder with unsaved changes between the turns', async () => {
        await turnEnd()
        await writeFile(join(repo, 'README.md'), 'edited\n')
        await turnEnd()
        expect((await bar()).kind).toBe('refused')
        expect(sendPrompt).toHaveBeenCalledOnce()
        await runGit(env, repo, 'checkout', '--', 'README.md')
        await mergeIntoLocal(d, 's', false)
        expect(sendPrompt).toHaveBeenCalledTimes(2)
        await turnEnd()
        expect(sendPrompt).toHaveBeenCalledTimes(2)
        expect((await bar()).kind).toBe('clash')
      })

      it('starts the count again once the folder has a new tip', async () => {
        await turnEnd()
        await turnEnd()
        await turnEnd()
        expect(sendPrompt).toHaveBeenCalledTimes(2)
        await commit(repo, 'other.txt', 'newer\n')
        await mergeIntoLocal(d, 's', false)
        expect(sendPrompt).toHaveBeenCalledTimes(3)
        expect(await bar()).toEqual({ kind: 'none' })
      })

      it('shows the bar at once when the fix cannot be asked for', async () => {
        sendPrompt.mockRejectedValueOnce(new Error('gone'))
        d.report = vi.fn()
        await turnEnd()
        expect(await bar()).toEqual({ kind: 'clash', files: ['hello.txt'], orchestrator: false })
      })

      it('does not ask on Ask me', async () => {
        state.projects[0].overrides.localMerge = 'ask'
        await mergeIntoLocal(d, 's', false)
        expect(sendPrompt).not.toHaveBeenCalled()
      })
    })

    it('asks after Undo and does not merge again until the session commits again', async () => {
      await turnEnd()
      await undoLocalMerge(d, 't')
      const before = await head()
      await turnEnd()
      expect(await head()).toBe(before)
      expect(await bar()).toEqual({ kind: 'ask', ahead: 1, orchestrator: false })
      await commit(worktree, 'more.txt', 'more\n')
      await turnEnd()
      expect(await bar()).toEqual({ kind: 'merged' })
    })

    it('waits for a merge or an Undo of the same task under way', async () => {
      const transition = vi.spyOn(d.sessions, 'transition')
      const underWay = Promise.withResolvers<void>()
      const merging = d.queue.run('t', () => underWay.promise)
      const ended = turnEnd()
      await Promise.resolve()
      expect(transition).not.toHaveBeenCalled()
      underWay.resolve()
      await Promise.all([merging, ended])
      expect(await bar()).toEqual({ kind: 'merged' })
    })
  })

  describe('on Give to the orchestrator', () => {
    beforeEach(() => {
      state.tasks.push(taskOf('home', { orchestratorHome: true }))
      state.projects[0].overrides.localMerge = 'orchestrator'
    })

    it('hands the task over without the question, once', async () => {
      const before = await head()
      await turnEnd()
      expect(handOver).toHaveBeenCalledExactlyOnceWith('s', 'branch', true)
      expect(await head()).toBe(before)
      await commit(worktree, 'more.txt', 'more\n')
      state.sessions[0].status = 'running'
      await turnEnd()
      expect(handOver).toHaveBeenCalledOnce()
    })

    it('reports a failed hand-over once and asks instead', async () => {
      const reported = vi.fn()
      d.report = reported
      handOver.mockRejectedValueOnce(new Error('no room'))
      await turnEnd()
      state.sessions[0].status = 'running'
      await turnEnd()
      expect(reported).toHaveBeenCalledExactlyOnceWith('no room')
      expect(await bar()).toEqual({ kind: 'ask', ahead: 1, orchestrator: true })
    })
  })
})

describe('Open folder', () => {
  it('opens the project folder and names the project when it cannot', async () => {
    const openPath = vi.fn(async () => '')
    await openProjectFolder({ store: d.store, openPath }, 'project')
    expect(openPath).toHaveBeenCalledWith(repo)
    openPath.mockResolvedValueOnce('No application knows how to open it')
    await expect(openProjectFolder({ store: d.store, openPath }, 'project')).rejects.toThrow(
      t('localMerge.openFailed', { project: 'repo' })
    )
  })
})

it('saves a hidden merge only when its owner starts another turn', () => {
  const update = vi.spyOn(d.store, 'update')
  localMergeAtTurnStart(d, 'missing')
  localMergeAtTurnStart(d, 's')
  state.tasks[0].localMerge = { merge: { before: 'a', commit: 'b', tip: 'c', sessionId: 's' } }
  state.sessions.push(sessionOf('other', { taskId: 't' }))
  localMergeAtTurnStart(d, 'other')
  expect(update).not.toHaveBeenCalled()
  localMergeAtTurnStart(d, 's')
  expect(state.tasks[0].localMerge.merge?.hidden).toBe(true)
  expect(update).toHaveBeenCalledTimes(1)
  localMergeAtTurnStart(d, 's')
  expect(update).toHaveBeenCalledTimes(1)
})
