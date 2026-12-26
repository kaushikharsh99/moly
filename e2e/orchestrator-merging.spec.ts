import { existsSync, realpathSync } from 'node:fs'
import { appendFile, mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { join } from 'node:path'
import { expect, test, type Locator, type Page } from '@playwright/test'
import { defaultState } from '../src/main/store'
import { escapeRegExp } from '../src/shared/reg-exp'
import { t } from '../src/renderer/src/strings/t'
import { fixtureGitEnv, runGit } from '../tests/fixtures/git'
import { sessionOf, taskOf } from '../tests/fixtures/session'
import { TURN, ask, close, launch, openOrchestrator, openRecentlyDone } from './launch'
import { tool } from './skill-flow-fixture'

// The fake planner makes one task per line of the goal, each after the line before; every builder
// runs what follows SH on the goal's first line in its worktree. This one commits the next step
// file, so the first task adds step-0.txt and the one after it, built on main, step-1.txt.
// Moly's git hooks are off: they start so many processes that on a busy machine one commit
// outlasts TURN. Keep STEP within 120 characters: the fake planner cuts the title there, and the
// row is found by it.
const STEP =
  'SH n=0;[ -e step-0.txt ]&&n=1;echo $n>step-$n.txt;g="git -c core.hooksPath=/dev/null";$g add .&&$g commit -qm "Step $n"'
const HELLO = "SH printf 'hello\\n' > hello.txt && git add hello.txt && git commit -qm 'Add hello'"
const PAGE =
  "SH printf 'p { color: red }\\n' > hello.css && git add hello.css && git commit -qm 'Add hello'"

async function seedProject(dir: string, previewUrl?: string): Promise<void> {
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
    secrets: [],
    overrides: {}
  })
  if (previewUrl) {
    const id = 'previewed'
    state.tasks.push(taskOf(id, { worktreePath: join(dir, 'worktrees', id) }))
    state.sessions.push(
      sessionOf(id, {
        archivedAt: '2026-11-08T12:00:00.000Z',
        preview: { url: previewUrl, device: null, open: false, placement: 'panel' }
      })
    )
  }
  await mkdir(join(dir, 'user-data'), { recursive: true })
  await writeFile(join(dir, 'user-data', 'state.json'), JSON.stringify(state))
}

// The fake orchestrator agent calls its add_goal tool when told to.
async function giveGoal(page: Page, goal: string): Promise<void> {
  await openOrchestrator(page)
  const composer = page.getByRole('textbox', { name: t('chat.composerLabel') })
  await composer.fill(`MOLY_TOOL add_goal ${JSON.stringify({ goal })}`)
  await composer.press('Enter')
}

const taskRow = (page: Page, title: string): Locator =>
  page
    .getByRole('region', { name: t('orchestrator.tasks'), exact: true })
    .locator('[data-orchestrator-task]')
    .and(page.getByRole('listitem', { name: title, exact: true }))

const accept = (row: Locator): Locator =>
  row.getByRole('button', { name: t('orchestrator.accept'), exact: true })

const worktreeOf = (page: Page, title: string): Promise<string | undefined> =>
  page.evaluate(
    async (title) =>
      (await window.moly.getState()).tasks.find((task) => task.title === title)?.worktreePath,
    title
  )

test('two dependent tasks merge into main in order: the second is built on the first once it is in', async () => {
  const launched = await launch(seedProject)
  const { page, repo, dir } = launched
  const env = fixtureGitEnv(dir)
  const second = 'Then the next step'
  try {
    await giveGoal(page, `${STEP}\n${second}`)
    const first = taskRow(page, STEP)
    await expect(accept(first)).toBeVisible(TURN)
    await expect(first.getByRole('button', { name: t('orchestrator.tryIt') })).toHaveCount(0)
    await accept(first).click()
    await openRecentlyDone(page)
    await expect(first.getByText(t('orchestrator.mergedBy.author'), { exact: true })).toBeVisible(
      TURN
    )

    const next = taskRow(page, second)
    await expect(accept(next)).toBeVisible(TURN)
    await accept(next).click()
    await openRecentlyDone(page)
    await expect(next.getByText(t('orchestrator.mergedBy.author'), { exact: true })).toBeVisible(
      TURN
    )
    expect(await runGit(env, repo, 'log', '--first-parent', '--format=%s', '-3')).toMatch(
      /^Merge branch '.+'\nMerge branch '.+'\nInitial fixture$/
    )
    expect(await runGit(env, repo, 'log', '-1', '--format=%s', 'HEAD^2')).toBe('Step 1')
    expect(await runGit(env, repo, 'log', '-1', '--format=%s', 'HEAD^1^2')).toBe('Step 0')
    for (const title of [STEP, second])
      await expect(
        page.getByText(
          t('orchestrator.line.accepted', { title, where: t('orchestrator.landed.main') }),
          { exact: true }
        )
      ).toBeVisible()
  } finally {
    await close(launched)
  }
})

test('Try it opens the ready task with its preview, and Undo this merge in the conversation puts main back', async () => {
  const site = createServer((_request, response) => response.end('<p>notes</p>'))
  await new Promise<void>((done) => site.listen(0, '127.0.0.1', done))
  const address = site.address()
  if (!address || typeof address === 'string') throw new Error('No site address')
  const url = `http://127.0.0.1:${address.port}/`
  const launched = await launch((dir) => seedProject(dir, url))
  const { page, repo, dir } = launched
  const env = fixtureGitEnv(dir)
  try {
    await giveGoal(page, PAGE)
    const row = taskRow(page, PAGE)
    await row.getByRole('button', { name: t('orchestrator.tryIt') }).click()
    await expect(page.getByRole('region', { name: 'Preview', exact: true })).toBeVisible()
    await expect
      .poll(async () =>
        page.evaluate(async (title) => {
          const builder = (await window.moly.getState()).tasks.find(
            (task) => task.title === title
          )?.builderSessionId
          return (await window.moly.getPreviews()).find(({ sessionId }) => sessionId === builder)
            ?.url
        }, PAGE)
      )
      .toBe(url)
    await openOrchestrator(page)
    const before = await runGit(env, repo, 'rev-parse', 'HEAD')
    await accept(row).click()
    await openRecentlyDone(page)
    await expect(row.getByText(t('orchestrator.mergedBy.author'), { exact: true })).toBeVisible()
    expect(existsSync(join(repo, 'hello.css'))).toBe(true)
    const branch = await runGit(env, repo, 'log', '-1', '--format=%s')

    await page.getByRole('button', { name: t('orchestrator.undo.action') }).click()
    await page.getByRole('button', { name: `${t('orchestrator.section.putAside')} 1` }).click()
    await expect(row).toContainText(t('orchestrator.aside.by.author'))
    expect(await runGit(env, repo, 'rev-parse', 'HEAD')).toBe(before)
    expect(existsSync(join(repo, 'hello.css'))).toBe(false)
    const name = branch.replace(/^Merge branch '(.+)'$/, '$1')
    expect(await runGit(env, repo, 'log', '-1', '--format=%s', name)).toBe('Add hello')
    await expect(
      page.getByText(
        t('orchestrator.line.undone.restore', { title: PAGE, target: 'main', branch: name }),
        { exact: true }
      )
    ).toBeVisible()
    await expect(page.getByRole('button', { name: t('orchestrator.undo.action') })).toHaveCount(0)
  } finally {
    await close(launched)
    site.close()
  }
})

test('a task that conflicts with main goes back to its builder, which merges main in, then it merges', async () => {
  const launched = await launch(seedProject)
  const { page, repo, dir } = launched
  const env = fixtureGitEnv(dir)
  try {
    await giveGoal(page, HELLO)
    const row = taskRow(page, HELLO)
    await expect(accept(row)).toBeVisible(TURN)
    const worktree = await worktreeOf(page, HELLO)
    if (!worktree) throw new Error('No worktree')
    // The builder's answer to the prompt to merge main in; kept out of git so the tree stays clean.
    await appendFile(join(repo, '.git', 'info', 'exclude'), 'fake-replies.json\n')
    await writeFile(
      join(worktree, 'fake-replies.json'),
      JSON.stringify([
        { when: 'conflict with this branch', text: 'SH git merge -X ours --no-edit main' }
      ])
    )
    await writeFile(join(repo, 'hello.txt'), 'main\n')
    await runGit(env, repo, 'add', 'hello.txt')
    await runGit(env, repo, 'commit', '-qm', 'Hello from main')
    const head = await runGit(env, repo, 'rev-parse', 'HEAD')

    await accept(row).click()
    await expect(
      page.getByText(t('orchestrator.line.mergeConflict', { title: HELLO, target: 'main' }), {
        exact: true
      })
    ).toBeVisible(TURN)
    expect(await runGit(env, repo, 'rev-parse', 'HEAD')).toBe(head)
    expect(await runGit(env, repo, 'status', '--porcelain')).toBe('')

    await accept(row).click()
    await openRecentlyDone(page)
    await expect(row.getByText(t('orchestrator.mergedBy.author'), { exact: true })).toBeVisible(
      TURN
    )
    expect(await runGit(env, repo, 'rev-parse', 'HEAD^1')).toBe(head)
    expect(await readFile(join(repo, 'hello.txt'), 'utf8')).toBe('hello\n')
  } finally {
    await close(launched)
  }
})

// Gives the goal HELLO and waits for its task to be ready to accept.
async function readyHello(page: Page): Promise<{ row: Locator; worktree: string; task: string }> {
  await giveGoal(page, HELLO)
  const row = taskRow(page, HELLO)
  await expect(accept(row)).toBeVisible(TURN)
  const worktree = await worktreeOf(page, HELLO)
  const task = await page.evaluate(
    async (title) =>
      (await window.moly.getOrchestrator('project')).tasks.find((one) => one.title === title)?.id,
    HELLO
  )
  if (!worktree || !task) throw new Error('No ready task')
  return { row, worktree, task }
}

async function expectMergedByAuthor(page: Page, row: Locator): Promise<void> {
  await expect(
    page.getByText(
      t('orchestrator.line.accepted', { title: HELLO, where: t('orchestrator.landed.main') }),
      { exact: true }
    )
  ).toBeVisible(TURN)
  await openRecentlyDone(page)
  await expect(row.getByText(t('orchestrator.mergedBy.author'), { exact: true })).toBeVisible()
}

test('an accept the author asks for while another agent works in the task waits for its turn to end, then merges', async () => {
  const launched = await launch(seedProject)
  const { page, repo, dir } = launched
  const env = fixtureGitEnv(dir)
  try {
    const { row, worktree, task } = await readyHello(page)
    // The file that ends the agent's turn; kept out of git so the worktree stays clean.
    await appendFile(join(repo, '.git', 'info', 'exclude'), 'fake-release\n')
    const agent = await page.evaluate(async (title) => {
      const molyTask = (await window.moly.getState()).tasks.find((one) => one.title === title)
      if (!molyTask) throw new Error('No task')
      const { session } = await window.moly.createSession({ taskId: molyTask.id, agent: 'claude' })
      await window.moly.sendPrompt(session.id, 'HOLD')
      return session.id
    }, HELLO)
    await expect
      .poll(async () =>
        page.evaluate(
          async (id) =>
            (await window.moly.getState()).sessions.find((session) => session.id === id)?.status,
          agent
        )
      )
      .toBe('running')
    const head = await runGit(env, repo, 'rev-parse', 'HEAD')

    await openOrchestrator(page)
    await ask(page, tool('accept_task', { task }), /tool:accept_task:.*"acceptWaits"/)
    await expect(accept(row)).toBeVisible()
    expect(await runGit(env, repo, 'rev-parse', 'HEAD')).toBe(head)

    await writeFile(join(worktree, 'fake-release'), '')
    await expectMergedByAuthor(page, row)
    expect(await runGit(env, repo, 'rev-parse', 'HEAD^1')).toBe(head)
    expect(await readFile(join(repo, 'hello.txt'), 'utf8')).toBe('hello\n')
  } finally {
    await close(launched)
  }
})

test('an accept the author asks for names the uncommitted files in the worktree, and merges at once when no agent works', async () => {
  const launched = await launch(seedProject)
  const { page, repo, dir } = launched
  const env = fixtureGitEnv(dir)
  try {
    const { row, worktree, task } = await readyHello(page)
    await writeFile(join(worktree, 'draft.txt'), 'draft\n')
    const head = await runGit(env, repo, 'rev-parse', 'HEAD')

    const refusal = t('orchestrator.acceptRefused.worktreeDirty', { paths: 'draft.txt' })
    await ask(
      page,
      tool('accept_task', { task }),
      new RegExp(`tool:accept_task:.*${escapeRegExp(refusal)}`)
    )
    await expect(accept(row)).toBeVisible()
    expect(await runGit(env, repo, 'rev-parse', 'HEAD')).toBe(head)

    await rm(join(worktree, 'draft.txt'))
    const reply = await ask(page, tool('accept_task', { task }), /tool:accept_task:\{/)
    await expect(reply).not.toContainText('acceptWaits')
    await expectMergedByAuthor(page, row)
    expect(await runGit(env, repo, 'rev-parse', 'HEAD^1')).toBe(head)
  } finally {
    await close(launched)
  }
})
