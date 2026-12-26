import { writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'
import { plural, t } from '../src/renderer/src/strings/t'
import { fixtureGitEnv, runGit } from '../tests/fixtures/git'
import {
  bannerOf,
  branchOf,
  compare,
  comparisonOn,
  expectReady,
  gitView,
  launchWithAgents,
  openResults,
  reopen,
  sessionFor,
  worktreeOf,
  pickResult
} from './comparison'
import { close, TURN } from './launch'

const AGENTS = ['claude', 'codex'] as const

test.setTimeout(90_000)

test('quit while the agents work: nothing merges after the restart, and the work goes on where it stopped', async () => {
  const launched = await launchWithAgents(AGENTS)
  let current = launched
  try {
    await compare(launched.page, 'HOLD', AGENTS)
    for (const agent of AGENTS)
      await expect
        .poll(async () => (await sessionFor(launched.page, agent)).status, TURN)
        .toBe('running')
    const before = await gitView(launched)

    const next = await reopen(launched)
    current = next
    const running = next.page
      .getByRole('region', { name: t('board.runningTitle') })
      .getByRole('region', { name: 'Add tags' })
    await expect(running).toContainText(t('compare.state.paused'), TURN)
    const offer = next.page.getByRole('status').filter({ hasText: plural('quitOffer.stopped', 2) })
    await offer.getByRole('button', { name: t('quitOffer.resumeAll') }).click()
    await expect(offer).toHaveCount(0)
    // An agent cut off before it took the text gets it again, and holds again.
    for (const agent of AGENTS)
      await writeFile(join(await worktreeOf(next.page, agent), 'fake-release'), '')
    await expectReady(next.page)
    expect(await gitView(launched)).toEqual(before)
  } finally {
    await close(current)
  }
})

test('quit while the results wait: reading the merge bar after the restart merges nothing, and the pick still works', async () => {
  const launched = await launchWithAgents(AGENTS)
  let current = launched
  try {
    await compare(launched.page, 'COMMIT tags.txt', AGENTS)
    await expectReady(launched.page)
    const before = await gitView(launched)

    const next = await reopen(launched)
    current = next
    await expectReady(next.page)
    for (const agent of AGENTS) {
      const { id } = await sessionFor(next.page, agent)
      expect(await next.page.evaluate((id) => window.moly.readLocalMerge(id), id)).toEqual({
        kind: 'none'
      })
    }
    expect(await gitView(launched)).toEqual(before)
    await openResults(next.page)
    await pickResult(next.page, 'claude')
    await expect(
      bannerOf(next.page, t('compare.banner.merged', { agent: t('vendor.claude') }))
    ).toBeVisible(TURN)
    expect(await gitView(launched)).toMatchObject({
      branches: ['main', branchOf('claude')],
      worktrees: 1
    })
  } finally {
    await close(current)
  }
})

test('a quit after git merged and before anything was deleted is finished once at the next start, never merged twice', async () => {
  const launched = await launchWithAgents(AGENTS)
  const { dir, repo } = launched
  const env = fixtureGitEnv(dir)
  let current = launched
  try {
    await compare(launched.page, 'COMMIT tags.txt', AGENTS)
    await expectReady(launched.page)
    await runGit(env, repo, 'merge', '-q', '--no-ff', '-m', 'Merge', branchOf('codex'))
    const merge = await runGit(env, repo, 'rev-parse', 'main')

    const next = await reopen(launched, (state) => {
      state.comparisons[0].decision = { kind: 'pick', agent: 'codex', step: 'merging' }
    })
    current = next
    await expect
      .poll(async () => (await comparisonOn(next.page)).decision, TURN)
      .toEqual({ kind: 'pick', agent: 'codex', step: 'done', commit: merge })
    expect(await gitView(launched)).toEqual({
      main: merge,
      branches: ['main', branchOf('codex')],
      worktrees: 1,
      status: ''
    })
  } finally {
    await close(current)
  }
})

test('a quit before git merged leaves the comparison undecided with every result', async () => {
  const launched = await launchWithAgents(AGENTS)
  let current = launched
  try {
    await compare(launched.page, 'COMMIT tags.txt', AGENTS)
    await expectReady(launched.page)
    const before = await gitView(launched)
    const next = await reopen(launched, (state) => {
      state.comparisons[0].decision = { kind: 'pick', agent: 'codex', step: 'merging' }
    })
    current = next
    await expect.poll(async () => (await comparisonOn(next.page)).decision, TURN).toBeNull()
    await expectReady(next.page)
    expect(await gitView(launched)).toEqual(before)
  } finally {
    await close(current)
  }
})
