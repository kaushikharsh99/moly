import { rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'
import { plural, t } from '../src/renderer/src/strings/t'
import { fixtureGitEnv, runGit } from '../tests/fixtures/git'
import {
  bannerOf,
  branchOf,
  commitInFolder,
  compare,
  comparisonOn,
  gitView,
  inFolder,
  launchWithAgents,
  openResults,
  retry,
  pickResult,
  worktreeOf
} from './comparison'
import { close, TURN } from './launch'

test.setTimeout(90_000)

test('every refused merge says why, keeps every result, and the same pick works once its cause is gone', async () => {
  const launched = await launchWithAgents()
  const { page, repo, dir } = launched
  const env = fixtureGitEnv(dir)
  const git = (...args: string[]): Promise<string> => runGit(env, repo, ...args)
  const alert = page.getByRole('main').getByRole('alert')
  try {
    await compare(page, 'COMMIT tags.txt')
    await openResults(page)
    const ready = await gitView(launched)
    const nothingChanged = async (): Promise<void> => {
      expect(await gitView(launched)).toMatchObject({
        main: await git('rev-parse', 'main'),
        branches: ready.branches,
        worktrees: 3
      })
      expect((await comparisonOn(page)).decision).toBeNull()
    }

    await writeFile(join(repo, 'README.md'), 'edited by hand\n')
    await pickResult(page, 'claude')
    await expect(alert).toContainText(plural('localMerge.bar.refused.unsaved', 1), TURN)
    await expect(alert).toContainText('README.md')
    await nothingChanged()
    await git('checkout', '--', 'README.md')

    await git('checkout', '-qb', 'elsewhere')
    await retry(page)
    await expect(alert).toContainText(
      t('localMerge.bar.refused.notOnTarget', { current: 'elsewhere', target: 'main' }),
      TURN
    )
    expect((await gitView(launched)).main).toBe(ready.main)
    await git('checkout', '-q', 'main')
    await git('branch', '-D', 'elsewhere')

    await writeFile(join(repo, 'tags.txt'), 'in the way\n')
    await retry(page)
    await expect(alert).toContainText(plural('localMerge.bar.refused.untrackedDiffer', 1), TURN)
    await nothingChanged()
    await rm(join(repo, 'tags.txt'))

    const loose = join(await worktreeOf(page, 'claude'), 'loose.txt')
    await writeFile(loose, 'not committed\n')
    await retry(page)
    await expect(alert).toContainText(plural('localMerge.bar.refused.uncommitted', 1), TURN)
    await nothingChanged()
    await rm(loose)

    await commitInFolder(launched, 'tags.txt', 'by hand\n')
    await retry(page)
    await expect(alert).toContainText(
      t('compare.refused.clash', { agent: t('vendor.claude') }),
      TURN
    )
    await nothingChanged()
    await git('reset', '-q', '--hard', ready.main)

    await retry(page)
    await expect(
      bannerOf(page, t('compare.banner.merged', { agent: t('vendor.claude') }))
    ).toBeVisible(TURN)
    expect(inFolder(launched, 'tags.txt')).toBe(true)
    expect(await gitView(launched)).toMatchObject({
      branches: ['main', branchOf('claude')],
      worktrees: 1,
      status: ''
    })
  } finally {
    await close(launched)
  }
})
