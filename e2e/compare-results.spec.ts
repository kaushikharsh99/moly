import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import { expect, test, type Page } from '@playwright/test'
import { plural, t } from '../src/renderer/src/strings/t'
import { fixtureGitEnv, runGit } from '../tests/fixtures/git'
import {
  addAccounts,
  bannerOf,
  branchOf,
  columnOf,
  commitInFolder,
  compare,
  comparisonOn,
  expectReady,
  launchWithAgents,
  openResults,
  pickResult,
  reopen
} from './comparison'
import { close, openSpace, TURN, type Launched } from './launch'
import { launchWithSkillFlow, tool } from './skill-flow-fixture'

test.setTimeout(120_000)

// What each agent does goes by its branch, since all of them get the same text.
const BUILD = `
case "$(git branch --show-current)" in
  *claude)
    printf 'a\\nb\\nc\\n' > tags.txt; echo more >> README.md
    mkdir -p src/renderer/src/components/settings
    echo x > src/renderer/src/components/settings/NotificationSettingsPage.tsx
    printf '\\n## What changed\\n- Notes have tags\\n\\n## Left open\\nNothing\\n\\n## End\\n' ;;
  *codex)
    echo x > tags.txt; echo x > broken
    printf '\\n## What changed\\n- A tag menu\\n\\n## End\\n' ;;
  *) echo x > tags.txt; echo x > broken; echo 'All done, no sections.' ;;
esac
git add . && git commit -qm 'Add tags'
`
const CHECK = `
import { existsSync } from 'node:fs'
const broken = existsSync('broken')
console.log(' RUN  v5.0.0 /repo')
console.log(broken ? '      Tests  1 failed | 2 passed (3)' : '      Tests  3 passed (3)')
process.exit(broken ? 1 : 0)
`

// The results and lines of theirs that reach past the right edge of what holds them.
const cutOff = (page: Page): Promise<string[]> =>
  page.getByRole('main').evaluate((main) =>
    [...main.querySelectorAll('article, article li')]
      .filter((part) => {
        const holder = part.parentElement?.closest('article') ?? main
        return part.getBoundingClientRect().right > holder.getBoundingClientRect().right
      })
      .map((part) => part.textContent ?? '')
  )

async function addTests(launched: Launched): Promise<void> {
  await commitInFolder(launched, 'build.sh', BUILD)
  await commitInFolder(launched, 'check.mjs', CHECK)
  await commitInFolder(launched, 'package.json', '{"scripts":{"test":"node check.mjs"}}')
}

test('each result shows its own words, the files git counts and the tests that ran, and stays to read once decided', async () => {
  const launched = await launchWithAgents()
  const env = fixtureGitEnv(launched.dir)
  let current = launched
  try {
    const { app, page, repo } = launched
    await addTests(launched)
    await compare(page, 'SH sh build.sh')
    await expectReady(page)
    await openResults(page)
    const claude = columnOf(page, 'claude')
    await expect(claude).toContainText(plural('compare.result.testsPassed', 3), TURN)
    await expect(claude).toContainText('Notes have tags')
    await expect(claude).toContainText('Nothing')
    await expect(claude).toContainText(plural('compare.result.files', 3))
    const codex = columnOf(page, 'codex')
    await expect(codex).toContainText(
      t('compare.result.testsFailed', { failed: 1, total: 3 }),
      TURN
    )
    await expect(codex).toContainText(t('compare.result.openUnsaid', { agent: t('vendor.codex') }))
    const grok = columnOf(page, 'grok')
    await expect(grok).toContainText(t('compare.page.report', { agent: t('vendor.grok') }))
    await expect(grok).toContainText('All done, no sections.')
    await expect(page.getByRole('main')).toContainText(
      t('compare.result.why.only', { agent: t('vendor.claude') }),
      TURN
    )
    await expect(claude.getByText(t('compare.result.suggested'))).toBeVisible()

    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setSize(960, 600))
    await expect.poll(() => page.evaluate(() => innerWidth)).toBe(960)
    expect(await cutOff(page)).toEqual([])

    const { baseCommit, members } = await comparisonOn(page)
    for (const { agent, changes } of members)
      expect(
        changes?.files.map(({ path, added, removed }) => `${added}\t${removed}\t${path}`)
      ).toEqual(
        (await runGit(env, repo, 'diff', '--numstat', baseCommit, branchOf(agent))).split('\n')
      )

    await pickResult(page, 'claude')
    await expect(
      bannerOf(page, t('compare.banner.merged', { agent: t('vendor.claude') }))
    ).toBeVisible(TURN)
    expect(await runGit(env, repo, 'show', 'main:tags.txt')).toBe('a\nb\nc')

    current = await reopen(launched)
    await openSpace(current.page, 'Default')
    await current.page.getByRole('button', { name: 'Add tags', exact: true }).first().click()
    await expect(columnOf(current.page, 'codex')).toContainText('A tag menu', TURN)
    await expect(columnOf(current.page, 'codex')).toContainText(
      t('compare.result.testsFailed', { failed: 1, total: 3 })
    )
    await expect(columnOf(current.page, 'claude')).toContainText(plural('compare.result.files', 3))
  } finally {
    await close(current)
  }
})

test('tests that found no packages run again from the page once the packages are there', async () => {
  const launched = await launchWithAgents(['claude', 'codex'])
  try {
    const { page, repo } = launched
    await commitInFolder(launched, '.gitignore', 'node_modules\n')
    await commitInFolder(launched, 'package-lock.json', '{}')
    await commitInFolder(launched, 'package.json', '{"scripts":{"test":"node -e 0"}}')
    await compare(page, 'COMMIT tags.txt', ['claude', 'codex'])
    await expectReady(page)
    await openResults(page)
    const claude = columnOf(page, 'claude')
    await expect(claude).toContainText(t('compare.result.noTests.dependencies'), TURN)
    await mkdir(join(repo, 'node_modules'))
    await claude.getByRole('button', { name: t('compare.result.runTests') }).click()
    await expect(claude).toContainText(t('compare.result.testsAllPassed'), TURN)
    await expect(claude.getByRole('button', { name: t('compare.result.runTests') })).toHaveCount(0)
  } finally {
    await close(launched)
  }
})

test('a comparison saved without these details opens, reads them, and suggests nothing when no check ran', async () => {
  const launched = await launchWithAgents(['claude', 'codex'])
  let current = launched
  try {
    await compare(launched.page, 'COMMIT tags.txt', ['claude', 'codex'])
    await expectReady(launched.page)
    current = await reopen(launched, (state) => {
      for (const member of state.comparisons[0].members) {
        delete member.changes
        delete member.tests
        delete member.review
      }
    })
    const { page } = current
    await openResults(page)
    for (const agent of ['claude', 'codex'] as const) {
      await expect(columnOf(page, agent)).toContainText(plural('compare.result.files', 1), TURN)
      await expect(columnOf(page, agent)).toContainText(t('compare.result.noTests.noCommand'), TURN)
    }
    await expect(page.getByText(t('compare.result.suggested'))).toHaveCount(0)

    await columnOf(page, 'codex')
      .getByRole('button', { name: t('compare.page.tryIt') })
      .click()
    await expect(page.getByRole('textbox', { name: t('chat.composerLabel') })).toBeVisible()
    await expect(page.getByRole('region', { name: t('preview.title') })).toBeVisible()
  } finally {
    await close(current)
  }
})

test('the review preset shows the checks that reported, and says so where none did', async () => {
  const launched = await launchWithSkillFlow((dir, state) => addAccounts(dir, state, ['codex']))
  const { page } = launched
  const check = (step: string): string =>
    tool('report_check', { item: 'W1', step, fresh: true, findings: [] })
  try {
    await compare(
      page,
      [
        tool('start_work', { title: 'Tags' }),
        tool('work_built', { item: 'W1' }),
        check('alpha'),
        check('beta')
      ].join('\n'),
      ['claude', 'codex'],
      { claude: 'start-account' },
      'flow'
    )
    await expectReady(page)
    await openResults(page)
    const checks = columnOf(page, 'claude').getByRole('listitem')
    for (const step of ['alpha', 'beta'])
      await expect(checks.filter({ hasText: step })).toContainText(
        t('compare.result.step.passed'),
        TURN
      )
    await expect(columnOf(page, 'claude')).toContainText(plural('compare.result.verdict.passed', 2))
    // The stand-in for this agent has no tools, so it reports nothing.
    await expect(columnOf(page, 'codex')).toContainText(t('compare.result.noReview'))
  } finally {
    await close(launched)
  }
})
