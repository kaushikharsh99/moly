import { realpathSync } from 'node:fs'
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { expect, test, type Locator, type Page } from '@playwright/test'
import { defaultState } from '../src/main/store'
import type { OrchestratorState } from '../src/shared/orchestrator/state'
import { t } from '../src/renderer/src/strings/t'
import { fixtureGitEnv, runGit } from '../tests/fixtures/git'
import { close, launch, openOrchestrator, TURN } from './launch'

// The fake planner uses the goal as the task title; QUESTION_COMMIT asks "File the issue?"
// and commits the answer so the task has a change awaiting Accept.
const GOAL = 'QUESTION_COMMIT'
const DAY_MS = 24 * 60 * 60_000

// notes-app has tests that pass, so its task is tested and merges on its own once that is on.
async function seedProject(dir: string): Promise<void> {
  const repo = join(dir, 'notes-app')
  const env = fixtureGitEnv(dir)
  await writeFile(join(repo, 'package.json'), JSON.stringify({ scripts: { test: 'true' } }))
  await runGit(env, repo, 'add', '.')
  await runGit(env, repo, 'commit', '-qm', 'Tests')
  const state = defaultState()
  const space = state.spaces[0]
  space.identity.commitName = 'Fixture'
  space.identity.commitEmail = 'fixture@users.noreply.github.com'
  state.projects.push({
    id: 'project',
    spaceId: space.id,
    name: 'notes-app',
    slug: 'notes-app',
    repoPath: realpathSync(repo),
    secrets: [],
    overrides: {}
  })
  await mkdir(join(dir, 'user-data'), { recursive: true })
  await writeFile(join(dir, 'user-data', 'state.json'), JSON.stringify(state))
}

async function giveGoal(page: Page): Promise<void> {
  await openOrchestrator(page)
  const composer = page.getByRole('textbox', { name: t('chat.composerLabel') })
  await composer.fill(`MOLY_TOOL add_goal ${JSON.stringify({ goal: GOAL })}`)
  await composer.press('Enter')
}

const engine = (page: Page): Promise<OrchestratorState> =>
  page.evaluate(() => window.moly.getOrchestrator('project'))

async function asked(page: Page): Promise<void> {
  await expect
    .poll(
      async () =>
        (await engine(page)).questions.map(({ text, options, suggested }) => [
          text,
          options,
          suggested
        ]),
      TURN
    )
    .toEqual([['File the issue?', ['Yes, file it', 'No'], 'Yes, file it']])
}

const card = (page: Page): Locator =>
  page.getByRole('article', { name: new RegExp(`asks about ${GOAL}$`) })

test('a question answered on the Board reaches its task, which carries on to ready', async () => {
  const launched = await launch(seedProject)
  const { page } = launched
  try {
    await giveGoal(page)
    await asked(page)
    expect((await engine(page)).tasks[0].status).toBe('needs-you')

    await page
      .getByRole('group', { name: t('sidebar.boardAndSpaces') })
      .getByRole('button', { name: new RegExp(`^${t('sidebar.boardAll')}`) })
      .click()
    const needsYou = page.getByRole('region', { name: t('board.needsYou') })
    const question = needsYou.getByRole('article', { name: new RegExp(`asks about ${GOAL}$`) })
    await expect(question).toContainText('File the issue?')
    await expect(needsYou.getByRole('article')).toHaveCount(1)
    await expect(question.getByRole('button').first()).toHaveText('Yes, file it')
    await expect(question.getByRole('button').first()).toHaveClass(/btn-primary/)
    await expect(question).toContainText('picks “Yes, file it” at')
    await question.getByRole('button', { name: 'No', exact: true }).click()
    await expect(question).toHaveCount(0)

    await expect.poll(async () => (await engine(page)).tasks[0].step, TURN).toBe('ready')
    expect((await engine(page)).questions[0].answer).toMatchObject({ text: 'No', by: 'author' })

    await openOrchestrator(page)
    const transcript = page.getByRole('region', { name: t('chat.transcript') })
    await expect(
      transcript.getByText(t('orchestrator.line.answered', { title: GOAL, answer: 'No' }))
    ).toBeVisible()
    const tasks = page.getByRole('region', { name: t('orchestrator.tasks'), exact: true })
    await tasks.getByRole('button', { name: GOAL, exact: true }).click()
    await tasks.getByRole('button', { name: t('orchestrator.task.openChat') }).click()
    await expect(transcript.getByText('"question_0":"No"')).toBeVisible()
    const steps = page.getByRole('list', { name: t('orchestrator.strip.label', { title: GOAL }) })
    await expect(steps.getByRole('listitem')).toHaveText([
      'Planning',
      'Building',
      'Checking',
      'Ready'
    ])
    await expect(steps.locator('[aria-current="step"]')).toHaveText('Ready')
    await page
      .getByRole('main')
      .getByRole('button', { name: t('orchestrator.strip.open'), exact: true })
      .click()
    await expect(
      transcript.getByText(t('orchestrator.line.answered', { title: GOAL, answer: 'No' }))
    ).toBeVisible()
  } finally {
    await close(launched)
  }
})

test('an unanswered question is decided after the set time; its task waits for Accept, and merges once merging on its own is on', async () => {
  const launched = await launch(seedProject)
  const { app, page } = launched
  try {
    await giveGoal(page)
    await asked(page)
    await expect(card(page)).toContainText('picks “Yes, file it” at')

    // A day later on the Mac's clock: the four hours have passed outside any quiet hours.
    await app.evaluate((_, shift) => {
      const Real = Date
      globalThis.Date = new Proxy(Real, {
        construct: (target, args: unknown[]) =>
          args.length === 0 ? new target(target.now() + shift) : Reflect.construct(target, args),
        get: (target, key, receiver) =>
          key === 'now' ? () => target.now() + shift : Reflect.get(target, key, receiver)
      })
    }, DAY_MS)
    await page.evaluate(() =>
      window.moly.changeOrchestratorSettings('project', { decideQuestionsAfterMinutes: 240 })
    )

    await expect
      .poll(async () => (await engine(page)).questions[0].answer)
      .toMatchObject({ text: 'Yes, file it', by: 'timeout' })
    await expect(card(page)).toHaveCount(0)
    await expect
      .poll(async () => (await engine(page)).tasks[0], TURN)
      .toMatchObject({ step: 'ready', status: 'idle' })

    const transcript = page.getByRole('region', { name: t('chat.transcript') })
    await expect(
      transcript.getByText(t('orchestrator.line.decided', { title: GOAL, answer: 'Yes, file it' }))
    ).toBeVisible()
    const row = page
      .getByRole('region', { name: t('orchestrator.tasks'), exact: true })
      .getByRole('listitem', { name: GOAL })
    await expect(row).toContainText(
      t('orchestrator.question.timerAnswer', { answer: 'Yes, file it' })
    )
    await expect(row).toContainText(t('orchestrator.question.decidedLine'))
    await expect(
      row.getByRole('button', { name: t('orchestrator.accept'), exact: true })
    ).toBeVisible()

    // The clock's answer does not hold a tested task back from merging on its own.
    await page.evaluate(() =>
      window.moly.changeOrchestratorSettings('project', { mergeOnItsOwn: true })
    )
    await expect
      .poll(async () => (await engine(page)).tasks[0], TURN)
      .toMatchObject({ step: 'merged', merge: { by: 'autopilot' } })
  } finally {
    await close(launched)
  }
})
