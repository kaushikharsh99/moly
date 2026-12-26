import { expect, test, type Locator, type Page } from '@playwright/test'
import { t } from '../src/renderer/src/strings/t'
import { escapeRegExp } from '../src/shared/reg-exp'
import { ask, close, handOver, openOrchestrator, openSession, TURN, type Launched } from './launch'
import { launchOrchestrated, tool } from './skill-flow-fixture'

const TITLE = 'Notes'
const REMARK = 'Says notes twice'

// Each worktree gets its own untracked copy of the replies, so the handed-over diff is the
// author's commit alone.
function launchProject(): Promise<Launched> {
  const replies = [
    {
      when: 'with alpha',
      text: tool('report_check', {
        item: 'W1',
        step: 'alpha',
        fresh: true,
        findings: [{ where: 'notes.txt:1', finding: REMARK, severity: 'major', scope: 'item' }]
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
    }
  ]
  return launchOrchestrated(
    {
      'package.json': JSON.stringify({ scripts: { test: 'true' } }),
      '.gitignore': 'fake-replies.json\n',
      '.worktreeinclude': 'fake-replies.json\n',
      'fake-replies.json': JSON.stringify(replies)
    },
    ({ settings }, _mainTip, project) => {
      settings.taskChecks = 'Build flow'
      settings.testsPerTask = 'all'
      settings.recheckAfterFixes = 'off'
      project.overrides.localMerge = 'ask'
    }
  )
}

const tasksOf = (page: Page): Locator =>
  page.getByRole('region', { name: t('orchestrator.tasks'), exact: true })

// The author's task with one session named as the task and no skill flow, as the author's own
// sessions had when their hand-over skipped the checks; opens it and commits one file. Gives the
// session's id.
async function startAuthorTaskWithCommit(page: Page): Promise<string> {
  const authorId = await page.evaluate(async (title) => {
    const { projects } = await window.moly.getState()
    const { session } = await window.moly.createTask({
      projectId: projects[0].id,
      title,
      agent: 'claude',
      skillFlowId: null
    })
    await window.moly.renameSession(session.id, title)
    return session.id
  }, TITLE)
  const { sessions } = await page.evaluate(() => window.moly.getState())
  expect(sessions.find(({ id }) => id === authorId)?.skillFlow).toBeUndefined()
  await openSession(page, TITLE)
  await ask(page, 'COMMIT notes.txt', /committed: notes\.txt/)
  return authorId
}

const WAYS = [
  {
    way: 'only this session',
    choice: t('orchestrator.handOver.dialog.session'),
    confirm: t('orchestrator.handOver.dialog.confirmSession'),
    builderIsAuthor: false
  },
  {
    way: 'the whole branch',
    choice: t('orchestrator.handOver.dialog.branch'),
    confirm: t('orchestrator.handOver.dialog.confirmBranch'),
    builderIsAuthor: true
  }
]

for (const { way, choice, confirm, builderIsAuthor } of WAYS) {
  test(`handing over ${way} as built with a commit runs the task checks, and their remark reaches the builder before Ready`, async () => {
    const launched = await launchProject()
    const { page } = launched
    try {
      await openOrchestrator(page)
      const authorId = await startAuthorTaskWithCommit(page)

      const dialog = await handOver(page, TITLE, t('orchestrator.handOver.built'))
      await dialog.getByRole('radio', { name: choice }).click()
      await dialog.getByRole('button', { name: confirm }).click()
      await expect(dialog).toHaveCount(0)

      await openOrchestrator(page)
      const row = tasksOf(page)
        .locator('[data-orchestrator-task]')
        .and(page.getByRole('listitem', { name: TITLE, exact: true }))
      await expect(row.getByRole('button', { name: t('orchestrator.accept') })).toBeVisible(TURN)

      const { projects, tasks, sessions } = await page.evaluate(() => window.moly.getState())
      const { tasks: orchestratorTasks } = await page.evaluate(
        (projectId) => window.moly.getOrchestrator(projectId),
        projects[0].id
      )
      await ask(
        page,
        tool('explain_task', { task: orchestratorTasks[0].id }),
        new RegExp(
          `tool:explain_task:.*"what":"${escapeRegExp(t('orchestrator.agent.history.phase.checks'))}".*"what":"${escapeRegExp(t('orchestrator.agent.history.ready'))}"`
        )
      )

      const builderId = tasks.find(
        ({ id }) => id === orchestratorTasks[0].molyTaskId
      )?.builderSessionId
      expect(builderId === authorId).toBe(builderIsAuthor)
      expect(sessions.find(({ id }) => id === builderId)?.work?.items).toMatchObject([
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
      await tasksOf(page).getByRole('button', { name: TITLE, exact: true }).click()
      await tasksOf(page)
        .getByRole('button', { name: t('orchestrator.task.openChat') })
        .click()
      await expect(
        page
          .getByRole('region', { name: t('chat.transcript') })
          .getByText(REMARK)
          .first()
      ).toBeVisible()
    } finally {
      await close(launched)
    }
  })
}
