import { realpathSync } from 'node:fs'
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { expect, test, type Page } from '@playwright/test'
import { addProject } from '../src/main/spaces'
import { defaultState } from '../src/main/store'
import { t } from '../src/renderer/src/strings/t'
import { newOrchestrator, type OrchestratorState } from '../src/shared/orchestrator/state'
import { fixtureGitEnv, runGit } from '../tests/fixtures/git'
import { orchestratorGoal } from '../tests/fixtures/orchestrator'
import {
  ask,
  close,
  launch,
  type Launched,
  openOrchestrator,
  overflowing,
  scrollsSideways,
  seedOrchestrator,
  TURN
} from './launch'

// The fake planner makes one task titled by the goal; the fake builder runs what follows SH in its
// worktree, here committing one file. The fake agent rewrites its replies file, so the fix commits
// it too.
const GOAL = "SH printf 'hello\\n' > hello.txt && git add hello.txt && git commit -qm 'Add hello'"
const LESSON = t('orchestrator.lesson.tests.text')
const LONG_GOAL = 'Teach the notes app to sync every note across devices '.repeat(6).trim()
const LONG_LESSON = `Run ${'node_modules/.bin/'.repeat(12)}vitest before every commit`

async function giveGoal(page: Page, goal: string): Promise<void> {
  const composer = page.getByRole('textbox', { name: t('chat.composerLabel') })
  await composer.fill(`MOLY_TOOL add_goal ${JSON.stringify({ goal })}`)
  await composer.press('Enter')
}

// A project whose tests fail until the builder commits fixed.txt, holding the given lessons.
function launchNotesApp(lessons: OrchestratorState['lessons']): Promise<Launched> {
  return launch(async (dir) => {
    const repo = join(dir, 'notes-app')
    const env = fixtureGitEnv(dir)
    await writeFile(
      join(repo, 'package.json'),
      JSON.stringify({ scripts: { test: 'test -f fixed.txt' } })
    )
    await writeFile(
      join(repo, 'fake-replies.json'),
      JSON.stringify([
        {
          when: 'tests failed',
          text: 'SH touch fixed.txt && git add -A && git commit -qm Fix'
        }
      ])
    )
    await runGit(env, repo, 'add', '.')
    await runGit(env, repo, 'commit', '-qm', 'Tests and replies')
    const state = defaultState()
    const space = state.spaces[0]
    space.identity.commitName = 'Fixture'
    space.identity.commitEmail = 'fixture@users.noreply.github.com'
    const project = addProject(state, realpathSync(repo), space.id)
    await mkdir(join(dir, 'user-data'), { recursive: true })
    await writeFile(join(dir, 'user-data', 'state.json'), JSON.stringify(state))
    await seedOrchestrator(dir, { ...newOrchestrator(project.id, []), lessons })
  })
}

test('a goal whose tests failed tells its story and proposes no tests lesson', async () => {
  const launched = await launchNotesApp([])
  const { page } = launched
  const tasks = page.getByRole('region', { name: t('orchestrator.tasks'), exact: true })
  try {
    await openOrchestrator(page)
    await giveGoal(page, GOAL)
    await tasks.getByRole('button', { name: t('orchestrator.accept') }).click({ timeout: 30_000 })

    // The goal's lead without its title and time.
    const done = t('orchestrator.story.goalDone.lead', {
      goal: '',
      tasks: t('orchestrator.story.goalDone.tasks.one'),
      where: t('orchestrator.landed.main'),
      time: ''
    })
    await expect(page.getByText(done.slice(0, -1).trim())).toBeVisible()
    await expect(page.getByRole('article', { name: /^Lessons from / })).toHaveCount(0)
  } finally {
    await close(launched)
  }
})

test('a kept tests lesson is in the preamble of the next task', async () => {
  test.setTimeout(180_000)
  const launched = await launchNotesApp([
    { id: 'lesson-1', goalId: 'goal-0', text: LESSON, why: 'Kept earlier', status: 'kept' }
  ])
  const { page } = launched
  const tasks = page.getByRole('region', { name: t('orchestrator.tasks'), exact: true })
  try {
    await openOrchestrator(page)
    // A task with a commit waits for Accept, so its session is still there to ask.
    await giveGoal(page, GOAL)
    await tasks.getByRole('button', { name: GOAL, exact: true }).click(TURN)
    await tasks.getByRole('button', { name: t('orchestrator.task.openChat') }).click()
    await ask(page, 'RULES', /rules:/)
    await expect(page.getByText(t('orchestrator.agent.lessons'))).toBeVisible()
    await expect(page.getByText(LESSON).last()).toBeVisible()
  } finally {
    await close(launched)
  }
})

test('a lessons card stays inside the Tasks panel however long the goal and the lesson', async () => {
  const launched = await launch(async (dir) => {
    const state = defaultState()
    const project = addProject(state, realpathSync(join(dir, 'notes-app')), state.spaces[0].id)
    const orchestrator = newOrchestrator(project.id, [])
    orchestrator.goals.push(
      orchestratorGoal({ id: 'goal-1', text: LONG_GOAL, finishedAt: new Date(0).toISOString() })
    )
    orchestrator.lessons.push({
      id: 'lesson-1',
      goalId: 'goal-1',
      text: LONG_LESSON,
      why: LONG_GOAL,
      status: 'proposed'
    })
    await mkdir(join(dir, 'user-data'), { recursive: true })
    await writeFile(join(dir, 'user-data', 'state.json'), JSON.stringify(state))
    await seedOrchestrator(dir, orchestrator)
  })
  const { page } = launched
  try {
    await openOrchestrator(page)
    const panel = page.getByRole('region', { name: t('orchestrator.tasks'), exact: true })
    const card = panel.getByRole('article', {
      name: t('orchestrator.lesson.label', { goal: LONG_GOAL })
    })
    await expect(card).toContainText(LONG_LESSON.slice(0, 20))
    const title = card.getByText(t('orchestrator.lesson.title', { goal: LONG_GOAL }))
    expect(
      await title.evaluate(
        (element) =>
          getComputedStyle(element).textOverflow === 'ellipsis' &&
          element.scrollWidth > element.clientWidth
      )
    ).toBe(true)
    expect(await overflowing(panel)).toBe(0)
    // The card ends inside the body's padding, not merely inside the panel's edge.
    const spill = await panel.evaluate(
      (element, article) => {
        const body = element.lastElementChild
        if (body === null) return Infinity
        const contentRight =
          body.getBoundingClientRect().right - parseFloat(getComputedStyle(body).paddingRight)
        return article.getBoundingClientRect().right - contentRight
      },
      await card.elementHandle()
    )
    expect(spill).toBeLessThanOrEqual(0.5)
    expect(await scrollsSideways(panel)).toBe(false)
  } finally {
    await close(launched)
  }
})
