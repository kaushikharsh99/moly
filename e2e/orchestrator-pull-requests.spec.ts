import { readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { expect, test, type Locator, type Page } from '@playwright/test'
import { t } from '../src/renderer/src/strings/t'
import { fixtureGitEnv, runGit } from '../tests/fixtures/git'
import { ghCalls, launchGithubProject, listing, pullNode } from './github-fixture'
import { close, openOrchestrator, openRecentlyDone, TURN } from './launch'

// The fake planner makes one task of the goal's line; its builder runs what follows SH.
const HELLO = "SH printf 'hello\\n' > hello.txt && git add hello.txt && git commit -qm 'Add hello'"

async function giveGoal(page: Page, goal: string): Promise<void> {
  await openOrchestrator(page)
  const composer = page.getByRole('textbox', { name: t('chat.composerLabel') })
  await composer.fill(`MOLY_TOOL add_goal ${JSON.stringify({ goal })}`)
  await composer.press('Enter')
}

const taskRow = (page: Page, title: string): Locator =>
  page
    .getByRole('region', { name: t('orchestrator.tasks'), exact: true })
    .getByRole('listitem', { name: title })

const line = (page: Page, text: string): Locator => page.getByText(text, { exact: true })

test('a task opens a pull request, its builder fixes a failed GitHub check, and it merges through gh', async () => {
  // The project sends each task to GitHub on its own, so its task goes through a pull request.
  const launched = await launchGithubProject({ sendEachTask: true })
  const { page, repo, dir, fixture } = launched
  const { remote, log, pulls } = fixture
  const passing = join(dir, 'passing.json')
  const env = fixtureGitEnv(dir)
  try {
    await giveGoal(page, HELLO)
    const row = taskRow(page, HELLO)
    const accept = row.getByRole('button', { name: t('orchestrator.accept'), exact: true })
    await expect(accept).toBeVisible(TURN)
    const molyTask = await page.evaluate(
      async (title) => (await window.moly.getState()).tasks.find((task) => task.title === title),
      HELLO
    )
    if (!molyTask) throw new Error('No worktree')
    const { branch, worktreePath } = molyTask
    const built = await runGit(env, repo, 'rev-parse', branch)

    // GitHub fails a check on what Accept pushes; the builder's fix turns it green, as GitHub
    // would on the fixed commit.
    await writeFile(fixture.opened, listing([pullNode(branch, built, 'FAILURE')]))
    await writeFile(passing, listing([pullNode(branch, 'HEAD_SHA', 'SUCCESS')]))
    await writeFile(
      join(worktreePath, 'fake-replies.json'),
      JSON.stringify([
        {
          when: 'cannot merge yet',
          text: `SH printf 'fixed\\n' > fix.txt && git add fix.txt && git commit -qm 'Fix the check' && sed "s/HEAD_SHA/$(git rev-parse HEAD)/" ${passing} > ${pulls}`
        }
      ])
    )

    // Accept can send work to GitHub only after the full run finishes on main. The board is read
    // through listOrchestrators: getOrchestrator reconciles the project on every call, and polling
    // it queues that work ahead of the Accept.
    const main = await runGit(env, repo, 'rev-parse', 'main')
    await expect
      .poll(
        async () =>
          (await page.evaluate(() => window.moly.listOrchestrators())).find(
            ({ projectId }) => projectId === 'project'
          )?.fullRun.last,
        TURN
      )
      .toMatchObject({ result: 'nothing-to-run', commit: main })
    await accept.click()
    await expect(
      line(page, t('orchestrator.line.pullOpened', { title: HELLO, number: 1 }))
    ).toBeVisible(TURN)
    expect(await runGit(env, remote, 'rev-parse', `refs/heads/${branch}`)).toBe(built)
    await expect(
      line(
        page,
        t('orchestrator.line.pullFailed', {
          title: HELLO,
          problems: t('orchestrator.line.pullProblem.checks')
        })
      )
    ).toBeVisible(TURN)
    await expect(line(page, t('orchestrator.line.pullPushed', { title: HELLO }))).toBeVisible(TURN)
    await expect(
      line(
        page,
        t('orchestrator.line.acceptedPull', {
          title: HELLO,
          number: 1,
          where: t('orchestrator.landed.pull')
        })
      )
    ).toBeVisible(TURN)
    await openRecentlyDone(page)
    await expect(row.getByText(t('orchestrator.mergedBy.author'), { exact: true })).toBeVisible()

    const fixed = await runGit(env, remote, 'rev-parse', 'refs/heads/main')
    expect(await runGit(env, remote, 'log', '-1', '--format=%s', fixed)).toBe('Fix the check')
    expect(await runGit(env, repo, 'rev-parse', 'main')).toBe(fixed)
    expect(await readFile(join(repo, 'fix.txt'), 'utf8')).toBe('fixed\n')
    const calls = (await ghCalls(log)).filter(([command]) => command === 'pr')
    expect(calls).toEqual([
      [
        'pr',
        'create',
        '--base',
        'main',
        '--head',
        branch,
        '--title',
        HELLO,
        '--body',
        `You see ${HELLO}`
      ],
      ['pr', 'merge', '1', '--merge', '--match-head-commit', fixed]
    ])
  } finally {
    await close(launched)
  }
})
