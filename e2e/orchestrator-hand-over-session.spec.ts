import { existsSync, realpathSync } from 'node:fs'
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { expect, test, type Locator, type Page } from '@playwright/test'
import { defaultState } from '../src/main/store'
import type { SessionStatus } from '../src/shared/types'
import { t } from '../src/renderer/src/strings/t'
import { fixtureGitEnv, runGit } from '../tests/fixtures/git'
import {
  TURN,
  ask,
  close,
  handOver,
  launch,
  openOrchestrator,
  openRecentlyDone,
  openSession
} from './launch'

async function seedProject(dir: string): Promise<void> {
  const state = defaultState()
  const space = state.spaces[0]
  space.identity.commitName = 'Fixture'
  space.identity.commitEmail = 'fixture@users.noreply.github.com'
  state.projects.push({
    id: 'project',
    spaceId: space.id,
    name: 'notes-app',
    slug: 'notes-app',
    repoPath: realpathSync(join(dir, 'notes-app')),
    // The default would merge the commit into the project folder at the turn end, leaving the
    // orchestrator nothing to merge.
    secrets: [],
    overrides: { localMerge: 'ask' }
  })
  await mkdir(join(dir, 'user-data'), { recursive: true })
  await writeFile(join(dir, 'user-data', 'state.json'), JSON.stringify(state))
}

// Accepts the orchestrator's only task not merged yet, titled title, once it is ready.
async function acceptReady(page: Page, title: string): Promise<void> {
  await openOrchestrator(page)
  const row = page
    .getByRole('region', { name: t('orchestrator.tasks'), exact: true })
    .locator('[data-orchestrator-task]')
    .and(page.getByRole('listitem', { name: title, exact: true }))
  const accept = row.getByRole('button', { name: t('orchestrator.accept'), exact: true })
  await expect(accept).toBeVisible(TURN)
  await accept.click()
  await openRecentlyDone(page)
  await expect(row.getByText(t('orchestrator.mergedBy.author'), { exact: true })).toBeVisible(TURN)
}

interface Snapshot {
  tasks: { id: string; branch: string; worktreePath: string }[]
  sessions: { id: string; name: string; taskId: string; status: SessionStatus }[]
}

const snapshot = (page: Page): Promise<Snapshot> =>
  page.evaluate(async () => {
    const { tasks, sessions } = await window.moly.getState()
    return {
      tasks: tasks
        .filter(({ orchestratorHome }) => !orchestratorHome)
        .map(({ id, branch, worktreePath }) => ({ id, branch, worktreePath })),
      sessions: sessions.map(({ id, name, taskId, status }) => ({ id, name, taskId, status }))
    }
  })

async function capture(dialog: Locator, name: string): Promise<void> {
  await test.info().attach(name, {
    body: await dialog.screenshot({ animations: 'disabled' }),
    contentType: 'image/png'
  })
}

test('only this session goes to the orchestrator and leaves the task whole; the whole branch goes with exactly what the dialog listed', async () => {
  const launched = await launch(seedProject)
  const { page, repo, dir } = launched
  const env = fixtureGitEnv(dir)
  const hasBranch = async (branch: string): Promise<boolean> =>
    (await runGit(env, repo, 'branch', '--list', branch)) !== ''
  try {
    await openOrchestrator(page)
    const ids = await page.evaluate(async () => {
      const { task, session } = await window.moly.createTask({
        projectId: 'project',
        title: 'Notes',
        agent: 'claude'
      })
      const other = (await window.moly.createSession({ taskId: task.id, agent: 'claude' })).session
      await window.moly.renameSession(session.id, 'Sign in again')
      await window.moly.renameSession(other.id, 'Agent file')
      return { task: task.id, handed: session.id, other: other.id }
    })
    const [source] = (await snapshot(page)).tasks.filter(({ id }) => id === ids.task)
    const ofTask = async (taskId: string): Promise<Snapshot['sessions']> =>
      (await snapshot(page)).sessions
        .filter((session) => session.taskId === taskId)
        .sort((a, b) => a.id.localeCompare(b.id))

    await openSession(page, 'Sign in again')
    await ask(page, 'COMMIT notes.txt', /committed: notes\.txt/)
    // The other session stays mid-turn through the hand-over and the merge.
    await openSession(page, 'Agent file')
    const composer = page.getByRole('textbox', { name: t('chat.composerLabel') })
    await composer.fill('HOLD')
    await composer.press('Enter')
    const stop = page.getByRole('button', { name: t('chat.stop') })
    await expect(stop).toBeVisible()
    await openSession(page, 'Sign in again')
    const dialog = await handOver(page, 'Notes', t('orchestrator.handOver.action'))
    await expect(dialog).toContainText(`Notes · ${source.branch}`)
    await expect(
      dialog.getByRole('radio', { name: new RegExp(t('orchestrator.handOver.dialog.session')) })
    ).toBeChecked()
    await capture(dialog, 'hand-over-session')
    await dialog
      .getByRole('button', { name: t('orchestrator.handOver.dialog.confirmSession') })
      .click()
    await expect(dialog).toHaveCount(0)

    await expect.poll(async () => (await snapshot(page)).tasks).toHaveLength(2)
    const [carried] = (await snapshot(page)).tasks.filter(({ id }) => id !== source.id)
    expect(await ofTask(carried.id)).toHaveLength(1)
    expect(carried.branch).not.toBe(source.branch)
    expect(existsSync(carried.worktreePath)).toBe(true)

    await acceptReady(page, 'Sign in again')
    expect(await runGit(env, repo, 'log', '-1', '--format=%s', 'HEAD^2')).toBe('Add notes.txt')
    await expect.poll(async () => (await snapshot(page)).tasks).toEqual([source])
    expect(await ofTask(ids.task)).toEqual(
      [
        { id: ids.handed, name: 'Sign in again', taskId: ids.task, status: 'idle' },
        { id: ids.other, name: 'Agent file', taskId: ids.task, status: 'running' }
      ].sort((a, b) => a.id.localeCompare(b.id))
    )
    expect(await ofTask(carried.id)).toEqual([])
    expect(existsSync(source.worktreePath)).toBe(true)
    expect(await hasBranch(source.branch)).toBe(true)
    expect(existsSync(carried.worktreePath)).toBe(false)
    expect(await hasBranch(carried.branch)).toBe(false)

    await openSession(page, 'Agent file')
    await stop.click()
    await expect
      .poll(async () => (await snapshot(page)).sessions.find(({ id }) => id === ids.other)?.status)
      .not.toBe('running')
    await ask(page, 'COMMIT more.txt', /committed: more\.txt/)
    expect(await runGit(env, repo, 'log', '-1', '--format=%s', source.branch)).toBe('Add more.txt')

    await openSession(page, 'Sign in again')
    const whole = await handOver(page, 'Notes', t('orchestrator.handOver.built'))
    await whole.getByRole('radio', { name: t('orchestrator.handOver.dialog.branch') }).click()
    const listed = whole
      .getByRole('list', { name: t('orchestrator.handOver.dialog.branchBody') })
      .getByRole('listitem')
    await expect(listed).toHaveText([
      source.branch,
      source.worktreePath,
      'Sign in again',
      'Agent file'
    ])
    await capture(whole, 'hand-over-branch')
    await whole
      .getByRole('button', { name: t('orchestrator.handOver.dialog.confirmBranch') })
      .click()
    await expect(whole).toHaveCount(0)

    await acceptReady(page, 'Notes')
    await expect.poll(async () => (await snapshot(page)).tasks).toEqual([])
    expect(await ofTask(ids.task)).toEqual([])
    expect(existsSync(source.worktreePath)).toBe(false)
    expect(await hasBranch(source.branch)).toBe(false)
  } finally {
    await close(launched)
  }
})
