import { realpathSync } from 'node:fs'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { expect, test, type Locator, type Page } from '@playwright/test'
import { defaultState } from '../src/main/store'
import { newOrchestrator, type OrchestratorState } from '../src/shared/orchestrator/state'
import { t } from '../src/renderer/src/strings/t'
import { fixtureGitEnv, runGit } from '../tests/fixtures/git'
import { close, launch, logTypes, openOrchestrator, seedOrchestrator, TURN } from './launch'
import { tool } from './skill-flow-fixture'

const commit = (file: string): string =>
  `SH printf 'x\\n' > ${file} && git add ${file} && git commit -qm 'Add ${file}'`
const FIRST = commit('first.txt')
const SECOND = commit('second.txt')

// Commits files into notes-app and saves the project and its orchestrator state, which setUp
// adjusts given main's tip.
async function seedProject(
  dir: string,
  files: Record<string, string>,
  setUp: (orchestrator: OrchestratorState, mainTip: string) => void
): Promise<void> {
  const repo = join(dir, 'notes-app')
  for (const [file, content] of Object.entries(files)) await writeFile(join(repo, file), content)
  const env = fixtureGitEnv(dir)
  await runGit(env, repo, 'add', '.')
  await runGit(env, repo, 'commit', '-qm', 'Tests')
  const state = defaultState()
  const space = state.spaces[0]
  space.identity.commitName = 'Fixture'
  space.identity.commitEmail = 'fixture@users.noreply.github.com'
  const project = {
    id: 'project',
    spaceId: space.id,
    name: 'notes-app',
    slug: 'notes-app',
    repoPath: realpathSync(repo),
    secrets: [],
    overrides: {}
  }
  state.projects.push(project)
  await mkdir(join(dir, 'user-data'), { recursive: true })
  await writeFile(join(dir, 'user-data', 'state.json'), JSON.stringify(state))
  const orchestrator = newOrchestrator(project.id, [])
  setUp(orchestrator, await runGit(env, repo, 'rev-parse', 'HEAD'))
  await seedOrchestrator(dir, orchestrator)
}

// The project's tests take the project's lock and hold it until the test opens the gate, and fail
// when it is already taken, so a second full run that overlaps the first fails the task.
function seedLockedTests(dir: string): Promise<void> {
  const lock = join(dir, 'tests.lock')
  const runs = join(dir, 'tests.runs')
  const gate = join(dir, 'tests.gate')
  const scripts = {
    test: `mkdir '${lock}' && echo run >> '${runs}' && while [ ! -e '${gate}' ]; do sleep 0.1; done && rmdir '${lock}'`
  }
  // Tests per task is set to the whole suite: the tasks' own changes name no tests, so otherwise
  // they would run none.
  return seedProject(dir, { 'package.json': JSON.stringify({ scripts }) }, (orchestrator) => {
    orchestrator.settings.testsPerTask = 'all'
  })
}

async function giveGoal(page: Page, goal: string): Promise<void> {
  const composer = page.getByRole('textbox', { name: t('chat.composerLabel') })
  await composer.fill(`MOLY_TOOL add_goal ${JSON.stringify({ goal })}`)
  await composer.press('Enter')
}

const taskRow = (page: Page, title: string): Locator =>
  page
    .getByRole('region', { name: t('orchestrator.tasks'), exact: true })
    .getByRole('listitem', { name: title })

test("two tasks of one project never run the project's whole test command at once", async () => {
  const launched = await launch(seedLockedTests)
  const { page, dir } = launched
  try {
    await openOrchestrator(page)
    await giveGoal(page, FIRST)
    await giveGoal(page, SECOND)
    await expect
      .poll(() => readFile(join(dir, 'tests.runs'), 'utf8').catch(() => ''), TURN)
      .not.toBe('')
    await expect
      .poll(
        () =>
          page.evaluate(async () => {
            const [orchestrator] = await window.moly.listOrchestrators()
            return orchestrator.log.filter(
              (event) => event.type === 'task-checking' && event.phase === 'tests'
            ).length
          }),
        TURN
      )
      .toBe(2)
    await writeFile(join(dir, 'tests.gate'), '')
    for (const title of [FIRST, SECOND])
      await expect(
        taskRow(page, title).getByRole('button', { name: t('orchestrator.accept'), exact: true })
      ).toBeVisible(TURN)
    expect(await logTypes(page)).not.toContain('task-round-failed')
    expect((await readFile(join(dir, 'tests.runs'), 'utf8')).trim().split('\n')).toHaveLength(2)
  } finally {
    await close(launched)
  }
})

test('a fix of a red run goes back to its builder until the failed test passes, then merges', async () => {
  const failing = 'notes.test.ts > notes > saves a note'
  const fixTitle = 'Repair the notes test'
  const fixGoal = t('orchestrator.fullRun.fixGoal', { failed: '', tasks: '' }).split('\n')[0]
  // The planner makes the fix one task; its builder first commits something that leaves the test
  // failing, and commits the fix once it is sent the failed test's output. Each commit takes the
  // fake agent's used-up replies along, so the worktree is clean to merge.
  const commitAll = (file: string): string =>
    `SH printf 'x\\n' > ${file} && git add -A && git commit -qm 'Add ${file}'`
  const replies = [
    {
      when: `<goal>\n${fixGoal}`,
      text: tool('submit_plan', {
        tasks: [
          {
            id: 't1',
            title: fixTitle,
            outcome: 'The notes test passes',
            approach: 'Plainly',
            risks: [],
            complexity: 3,
            after: []
          }
        ],
        summary: { line: fixTitle, details: 'One task.' }
      })
    },
    { when: fixTitle, text: commitAll('attempt.txt') },
    { when: `FAIL  ${failing}`, text: commitAll('fixed.txt') }
  ]
  // The suite records the files it was given and fails the named test until fixed.txt is there.
  const launched = await launch((dir) =>
    seedProject(
      dir,
      {
        'package.json': JSON.stringify({ scripts: { test: 'node notes-tests.cjs' } }),
        'notes-tests.cjs': [
          "const { appendFileSync, existsSync } = require('node:fs')",
          `appendFileSync(${JSON.stringify(join(dir, 'tests.runs'))}, process.argv.slice(2).join(' ') + '\\n')`,
          "if (!existsSync('fixed.txt')) {",
          `  console.log(${JSON.stringify(`FAIL  ${failing}`)})`,
          '  process.exit(1)',
          '}',
          ''
        ].join('\n'),
        'fake-replies.json': JSON.stringify(replies)
      },
      (orchestrator, mainTip) => {
        // The last run was red on main's tip, so none runs before Run again.
        orchestrator.fullRun.last = {
          result: 'red',
          commit: mainTip,
          at: new Date().toISOString(),
          failed: ['an earlier failure']
        }
        orchestrator.settings.mergeOnItsOwn = true
        // The task's own changes name no tests, so only the rerun of the failed test can stop it.
        orchestrator.settings.testsPerTask = 'own'
      }
    )
  )
  const { page, dir, repo } = launched
  const env = fixtureGitEnv(dir)
  try {
    await openOrchestrator(page)
    await page
      .getByRole('region', { name: t('orchestrator.allTests.label') })
      .getByRole('button', { name: t('orchestrator.allTests.runAgain') })
      .click()
    // One merge into main, holding the fix: the attempt that left the test failing never merged
    // alone.
    await expect
      .poll(() => runGit(env, repo, 'log', '--first-parent', '--format=%s', 'main'), TURN)
      .toMatch(/^Merge branch '.+'\nTests\nInitial fixture$/)
    expect(
      await runGit(env, repo, 'ls-tree', '--name-only', 'main', 'attempt.txt', 'fixed.txt')
    ).toBe('attempt.txt\nfixed.txt')
    // Both rounds ran the failed test by its file.
    const runs = (await readFile(join(dir, 'tests.runs'), 'utf8')).split('\n')
    expect(runs.filter((files) => files === 'notes.test.ts')).toHaveLength(2)
    expect((await logTypes(page)).filter((type) => type === 'task-round-failed')).toHaveLength(1)
  } finally {
    await close(launched)
  }
})
