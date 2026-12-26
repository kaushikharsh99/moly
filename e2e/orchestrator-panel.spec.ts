import { expect, test, type Locator, type Page } from '@playwright/test'
import { t } from '../src/renderer/src/strings/t'
import type { OrchestratorSettings } from '../src/shared/orchestrator/state'
import { runLabel } from '../src/shared/orchestrator/builders'
import { close, logTypes, openOrchestrator, overflowing, TURN, type Launched } from './launch'
import { launchOrchestrated, tool } from './skill-flow-fixture'

// The fake planner makes the goal one task titled by it; the fake builder runs what follows SH in
// its worktree, here committing one file.
const GOAL = "SH printf 'hello\\n' > hello.txt && git add hello.txt && git commit -qm 'Add hello'"

// notes-app gets passing tests and the fake checkers' replies: alpha finds two remarks, beta none,
// and the builder fixes one and declines the other.
const REPLIES = [
  {
    when: 'with alpha',
    text: tool('report_check', {
      item: 'W1',
      step: 'alpha',
      fresh: true,
      findings: [
        { where: 'hello.txt:1', finding: 'Says hello twice', severity: 'major', scope: 'item' },
        { where: 'hello.txt:1', finding: 'Say hi instead', severity: 'minor', scope: 'item' }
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
      decisions: [
        { finding: 'F1', outcome: 'applied', change: 'Says it once' },
        { finding: 'F2', outcome: 'rejected', reason: 'Hello is the word asked for' }
      ]
    })
  }
]

function launchProject(): Promise<Launched> {
  return launchOrchestrated(
    {
      'package.json': JSON.stringify({ scripts: { test: 'true' } }),
      'fake-replies.json': JSON.stringify(REPLIES)
    },
    ({ settings }) => {
      settings.taskChecks = 'Build flow'
      settings.recheckAfterFixes = 'off'
    }
  )
}

const panelOf = (page: Page): Locator =>
  page.getByRole('region', { name: t('orchestrator.tasks'), exact: true })

const engineSettings = (page: Page): Promise<OrchestratorSettings> =>
  page.evaluate(async () => (await window.moly.listOrchestrators())[0].settings)

test('a task opens in place with its steps, every check with its remarks, then the tests', async () => {
  const launched = await launchProject()
  const { page } = launched
  try {
    await openOrchestrator(page)
    const composer = page.getByRole('textbox', { name: t('chat.composerLabel') })
    await composer.fill(tool('add_goal', { goal: GOAL }))
    await composer.press('Enter')
    const panel = panelOf(page)
    const row = panel.getByRole('listitem', { name: GOAL })
    await expect.poll(() => logTypes(page), TURN).toContain('task-checking')
    await expect(row.getByRole('button', { name: t('orchestrator.accept') })).toBeVisible(TURN)
    const needsYouRow = panel
      .getByRole('list', { name: t('orchestrator.section.needsYou') })
      .getByRole('listitem', { name: GOAL })
    await expect(needsYouRow).toContainText(
      t('orchestrator.goal.where', {
        done: 0,
        total: 1,
        now: t('orchestrator.goal.now.ready')
      })
    )
    await expect(needsYouRow).toContainText(t('orchestrator.now.accept'))
    await expect(panel.getByRole('heading', { name: GOAL })).toHaveCount(0)

    const toggle = row.getByRole('button', { name: GOAL, exact: true })
    await toggle.click()
    await expect(toggle).toHaveAttribute('aria-expanded', 'true')
    await expect(row.getByText(t('orchestrator.task.see'))).toBeVisible()
    const checks = row.getByRole('group', {
      name: t('orchestrator.task.checks', { title: GOAL })
    })
    const round = checks.getByRole('list', { name: t('orchestrator.task.round', { round: 1 }) })
    await expect(round.getByRole('listitem')).toHaveText([
      'alpha2 remarks · 1 fixed · 1 declined',
      'betano remarks',
      'Fixesdone',
      `${t('orchestrator.task.tests')}${t('orchestrator.task.testsPassed')}`
    ])
    const [engineTask] = (await page.evaluate(() => window.moly.listOrchestrators()))[0].tasks
    await expect(row.getByRole('definition')).toContainText([
      t('orchestrator.task.complexityValue', { complexity: engineTask.complexity }),
      runLabel(engineTask.builder)
    ])
    await expect(row).toContainText(t('orchestrator.task.waits.accept'))
    await expect(row.getByRole('button', { name: t('orchestrator.task.openChat') })).toBeVisible()
    const checking = row.getByRole('button', { name: t('orchestrator.word.checking') })
    await checking.click()
    await expect(checks).toBeHidden()
    await checking.click()
    await expect(round).toBeVisible()
    await row.getByRole('button', { name: t('orchestrator.task.technical') }).click()
    await expect(row).toContainText(t('orchestrator.task.noPullRequest'))
    expect(await overflowing(panel)).toBe(0)

    await toggle.click()
    await expect(checks).toHaveCount(0)
  } finally {
    await close(launched)
  }
})

test('the gear opens Autopilot and checks, and each setting changes the engine', async () => {
  const launched = await launchProject()
  const { page } = launched
  try {
    await openOrchestrator(page)
    const panel = panelOf(page)
    await panel.getByRole('button', { name: t('orchestrator.panel.settings') }).click()
    await expect(
      panel.getByRole('heading', { name: t('orchestrator.panel.settings') })
    ).toBeVisible()

    await panel.getByRole('button', { name: t('orchestrator.pace.tasksAtOnce') }).click()
    await page
      .getByRole('menuitemradio', { name: t('orchestrator.pace.atOnce', { count: 1 }) })
      .click()
    await expect.poll(async () => (await engineSettings(page)).tasksAtOnce).toBe(1)

    const merge = panel.getByRole('switch', { name: t('orchestrator.autopilot.merge') })
    await merge.click()
    await expect(merge).toHaveAttribute('aria-checked', 'true')
    await panel.getByRole('button', { name: t('orchestrator.pace.reasons.payments') }).click()
    await panel.getByRole('button', { name: t('orchestrator.checks.afterTask') }).click()
    await page.getByRole('menuitemradio', { name: t('orchestrator.checks.noFlow') }).click()
    await panel
      .getByRole('radio', { name: t('orchestrator.autopilot.ask-me'), exact: true })
      .click()
    await expect(merge).toBeDisabled()
    await expect
      .poll(() => engineSettings(page))
      .toMatchObject({
        autopilot: 'ask-me',
        mergeOnItsOwn: true,
        taskChecks: null,
        alwaysAskBefore: ['deleting-data', 'database-changes', 'access', 'secrets']
      })
    expect(await overflowing(panel)).toBe(0)

    await panel.getByRole('button', { name: t('orchestrator.tasks'), exact: true }).click()
    const summary = panel.getByRole('button', {
      name: `${t('orchestrator.summary.autopilot.ask-me')} · ${t('orchestrator.takesWorkFrom.short.ready-for-agents')} · ${t('orchestrator.checks.none')}`
    })
    await summary.click()
    await expect(
      panel.getByRole('heading', { name: t('orchestrator.panel.settings') })
    ).toBeVisible()
  } finally {
    await close(launched)
  }
})
