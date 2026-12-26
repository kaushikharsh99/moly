import { writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { expect, test, type Locator, type Page } from '@playwright/test'
import { t, tAround } from '../src/renderer/src/strings/t'
import type { OrchestratorState } from '../src/shared/orchestrator/state'
import { fixtureGitEnv, runGit } from '../tests/fixtures/git'
import { close, logTypes, openOrchestrator, TURN, type Launched } from './launch'
import { launchOrchestrated, tool } from './skill-flow-fixture'

// The fake planner makes the goal one task titled by it; the fake builder runs what follows SH in
// its worktree, here committing one file.
// Without Moly's git hooks: no test here checks them, and they slow the commit badly under load.
const GOAL =
  "SH printf 'hello\\n' > hello.txt && git add hello.txt && git -c core.hooksPath=/dev/null commit -qm 'Add hello'"

// notes-app gets a test script and the fake agent's scripted replies; setUp shapes the saved
// orchestrator, given main's tip.
function launchProject(
  testScript: string,
  replies: { when: string; text: string }[],
  setUp: (orchestrator: OrchestratorState, mainTip: string) => void
): Promise<Launched> {
  return launchOrchestrated(
    {
      'package.json': JSON.stringify({ scripts: { test: testScript } }),
      'fake-replies.json': JSON.stringify(replies)
    },
    (orchestrator, mainTip) => {
      orchestrator.settings.testsPerTask = 'all'
      setUp(orchestrator, mainTip)
    }
  )
}

// The fake orchestrator agent calls its add_goal tool when told to.
async function giveGoal(page: Page): Promise<void> {
  await openOrchestrator(page)
  const composer = page.getByRole('textbox', { name: t('chat.composerLabel') })
  await composer.fill(`MOLY_TOOL add_goal ${JSON.stringify({ goal: GOAL })}`)
  await composer.press('Enter')
}

const taskRow = (page: Page): Locator =>
  page.getByRole('region', { name: t('orchestrator.tasks'), exact: true }).getByRole('listitem')

const failedRounds = async (page: Page): Promise<number> =>
  (await logTypes(page)).filter((type) => type === 'task-round-failed').length

// The tests always fail, so the goal's task is stuck after three rounds.
async function launchStuckTask(): Promise<{ launched: Launched; card: Locator }> {
  const launched = await launchProject('test -f never.txt', [], () => {})
  const { page } = launched
  const card = page.getByRole('article', { name: t('orchestrator.stuck.label', { title: GOAL }) })
  try {
    await giveGoal(page)
    await expect.poll(() => logTypes(page), TURN).toContain('task-started')
    // One wait per round, so each gets its own TURN under load.
    for (const round of [1, 2, 3]) {
      await expect.poll(() => failedRounds(page), TURN).toBeGreaterThanOrEqual(round)
    }
    await expect(card).toContainText(t('orchestrator.stuck.rounds', { count: 3 }))
  } catch (error) {
    await close(launched)
    throw error
  }
  return { launched, card }
}

test('the checks run in their own sessions, the builder fixes their remark, and a failing test is fixed in round 2', async () => {
  const launched = await launchProject(
    'test -f fixed.txt',
    [
      {
        when: 'with alpha',
        text: tool('report_check', {
          item: 'W1',
          step: 'alpha',
          fresh: true,
          findings: [
            { where: 'hello.txt:1', finding: 'Says hello twice', severity: 'major', scope: 'item' }
          ]
        })
      },
      {
        when: 'with beta',
        text: tool('report_check', { item: 'W1', step: 'beta', fresh: true, findings: [] })
      },
      {
        when: 'the checks found these remarks',
        text: tool('report_fixes', {
          item: 'W1',
          decisions: [{ finding: 'F1', outcome: 'applied', change: 'Says it once' }]
        })
      },
      { when: 'tests failed', text: 'SH touch fixed.txt' }
    ],
    (orchestrator) => {
      orchestrator.settings.taskChecks = 'Build flow'
      orchestrator.settings.recheckAfterFixes = 'off'
    }
  )
  const { page } = launched
  try {
    await giveGoal(page)
    await expect(taskRow(page).getByRole('button', { name: t('orchestrator.accept') })).toBeVisible(
      TURN
    )
    const state = await page.evaluate(() => window.moly.getState())
    expect(state.sessions.find(({ checker }) => checker)).toBeUndefined()
    const builderId = state.tasks.find(
      ({ orchestratorHome }) => !orchestratorHome
    )?.builderSessionId
    expect(state.sessions.find(({ id }) => id === builderId)?.work?.items).toMatchObject([
      {
        id: 'W1',
        state: 'done',
        steps: [
          { skill: 'alpha', status: 'passed', findings: 1 },
          { skill: 'beta', status: 'passed', findings: 0 }
        ],
        fixes: 'passed',
        counts: { applied: 1 }
      }
    ])
    expect(await failedRounds(page)).toBe(1)
    await expect(page.getByText(t('orchestrator.noTests.line'))).toHaveCount(0)
  } finally {
    await close(launched)
  }
})

test('three failed rounds make the task stuck; Try once more runs a fourth, and it can go back to the backlog', async () => {
  const { launched, card } = await launchStuckTask()
  const { page } = launched
  try {
    await expect(card.getByRole('button', { name: t('orchestrator.stuck.show') })).toBeVisible()
    await expect(
      taskRow(page).getByText(t('orchestrator.word.stuck'), { exact: true })
    ).toBeVisible()

    await card.getByRole('button', { name: t('orchestrator.stuck.retry') }).click()
    await expect(card).toContainText(t('orchestrator.stuck.rounds', { count: 4 }), TURN)

    await card.getByRole('button', { name: t('orchestrator.stuck.putAside') }).click()
    await expect(card).toHaveCount(0)
    await page.getByRole('button', { name: `${t('orchestrator.section.putAside')} 1` }).click()
    await expect(taskRow(page)).toContainText(t('orchestrator.aside.by.author'))
    expect(await failedRounds(page)).toBe(4)
  } finally {
    await close(launched)
  }
})

test('the author asks in chat to try the stuck task again, and it runs a fourth round without another session', async () => {
  const { launched, card } = await launchStuckTask()
  const { page } = launched
  try {
    const before = await page.evaluate(() => window.moly.getState())

    const composer = page.getByRole('textbox', { name: t('chat.composerLabel') })
    await composer.fill('try the stuck task again')
    await composer.press('Enter')
    await expect(card).toContainText(t('orchestrator.stuck.rounds', { count: 4 }), TURN)
    const after = await page.evaluate(() => window.moly.getState())
    // The planner's session may still be closing, so only a new one counts.
    expect(before.sessions.map(({ id }) => id)).toEqual(
      expect.arrayContaining(after.sessions.map(({ id }) => id))
    )
  } finally {
    await close(launched)
  }
})

test('All tests turns red with the failed test and a fix task, and Run again turns it green once main is fixed', async () => {
  const failing = 'notes.test.ts > notes > saves a note'
  // The last run was red on main's tip, so no run is due until Run again; asking before every plan
  // keeps the fix task from building.
  const launched = await launchProject(
    `echo 'FAIL  ${failing}' && test -f fixed.txt`,
    [],
    (orchestrator, mainTip) => {
      orchestrator.settings.autopilot = 'ask-me'
      orchestrator.fullRun.last = {
        result: 'red',
        commit: mainTip,
        at: new Date().toISOString(),
        failed: ['an earlier failure']
      }
    }
  )
  const { page, dir, repo } = launched
  const row = page.getByRole('region', { name: t('orchestrator.allTests.label') })
  const runAgain = row.getByRole('button', { name: t('orchestrator.allTests.runAgain') })
  try {
    await openOrchestrator(page)
    await expect(row).toContainText('an earlier failure')

    await runAgain.click()
    await expect(
      row.getByRole('list', { name: t('orchestrator.allTests.failedTests') })
    ).toHaveText(failing, TURN)
    const fixGoal = t('orchestrator.fullRun.fixGoal', { failed: '', tasks: '' }).split('\n')[0]
    await expect(
      page.getByRole('article', { name: t('orchestrator.plan.label', { goal: fixGoal }) })
    ).toBeVisible()
    // Once the fix's plan waits for the author nothing moves on its own, so no run starts before
    // Run again.
    await expect.poll(() => logTypes(page), TURN).toContain('plan-proposed')

    const env = fixtureGitEnv(dir)
    await writeFile(join(repo, 'fixed.txt'), 'fixed\n')
    await runGit(env, repo, 'add', 'fixed.txt')
    await runGit(env, repo, 'commit', '-qm', 'Fix the notes test')
    await runAgain.click()
    await expect(row).toContainText(tAround('orchestrator.allTests.passed', ['time'])[0], TURN)
    await expect(runAgain).toHaveCount(0)
  } finally {
    await close(launched)
  }
})
