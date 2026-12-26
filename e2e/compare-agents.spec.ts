import { mkdir, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { expect, test, type Page } from '@playwright/test'
import { t } from '../src/renderer/src/strings/t'
import type { DeletionTarget } from '../src/shared/types'
import {
  accountOf,
  bannerOf,
  branchOf,
  columnOf,
  compare,
  expectReady,
  gitView,
  launchWithAgents,
  openResults,
  sessionFor,
  stateOf,
  pickResult,
  worktreeOf
} from './comparison'
import { close, TURN } from './launch'

test.setTimeout(90_000)

const deleteUnasked = (page: Page, target: DeletionTarget): Promise<void> =>
  page.evaluate(async (target) => {
    const { fingerprint } = await window.moly.deletionPreview(target)
    await window.moly.deleteTarget(target, fingerprint)
  }, target)

test('a permission of one agent is answered on the Board like any other, and the group waits until every agent is done', async () => {
  const launched = await launchWithAgents(['claude', 'codex'], (state) => {
    state.spaces[0].permissionPolicy = 'ask'
  })
  const { page } = launched
  const needsYou = page.getByRole('region', { name: t('board.needsYou') })
  const running = page
    .getByRole('region', { name: t('board.runningTitle') })
    .getByRole('region', { name: 'Add tags' })
  const card = (agent: 'claude' | 'codex'): ReturnType<typeof needsYou.getByRole> =>
    needsYou
      .getByRole('article', { name: t('permission.label') })
      .filter({ has: page.getByRole('img', { name: t(`vendor.${agent}`) }) })
  try {
    await compare(page, 'PERMISSION npm test', ['claude', 'codex'])
    await expect(card('claude')).toBeVisible(TURN)
    await expect(card('codex')).toBeVisible(TURN)
    await card('claude')
      .getByRole('button', { name: t('permission.allow'), exact: true })
      .click()
    await expect(running).toContainText(t('compare.state.finished'), TURN)
    await expect(needsYou.getByRole('button', { name: t('compare.results') })).toHaveCount(0)
    await expect(needsYou.getByRole('button', { name: t('needsYou.seeResult') })).toHaveCount(0)

    await card('codex')
      .getByRole('button', { name: t('permission.deny'), exact: true })
      .click()
    await card('codex')
      .getByRole('button', { name: t('needsYou.denyWithoutReason') })
      .click()
    await openResults(page)
    await expect(columnOf(page, 'claude')).toContainText('allow')
    await expect(columnOf(page, 'codex')).toContainText('reject')
  } finally {
    await close(launched)
  }
})

test('an agent that cannot start and one that crashes leave the others alone, and the one usable result is picked', async () => {
  const launched = await launchWithAgents(['claude', 'codex', 'grok'])
  const { page, dir } = launched
  try {
    const folder = join(dir, accountOf('grok'))
    await rm(folder, { recursive: true })
    await writeFile(folder, 'not a folder')
    await compare(page, 'COMMIT tags.txt')
    await expectReady(page)
    const { id } = await sessionFor(page, 'claude')
    // Moly has a crashed agent carry on once, so the crash comes again.
    const crash = { when: 'Continue', text: 'CRASH' }
    const replies = join(await worktreeOf(page, 'claude'), 'fake-replies.json')
    await writeFile(replies, JSON.stringify(Array(5).fill(crash)))
    await page.evaluate((id) => window.moly.sendPrompt(id, 'CRASH'), id)
    await openResults(page)
    await expect(columnOf(page, 'claude')).toContainText(t('compare.state.failed'), TURN)
    await expect(columnOf(page, 'grok')).toContainText(t('compare.state.failed'))
    await expect(
      columnOf(page, 'grok').getByRole('button', { name: t('compare.page.use') })
    ).toBeDisabled()
    await rm(folder)
    await mkdir(folder)
    await pickResult(page, 'codex')
    await expect(
      bannerOf(page, t('compare.banner.merged', { agent: t('vendor.codex') }))
    ).toBeVisible(TURN)
    expect(await gitView(launched)).toMatchObject({
      branches: ['main', branchOf('codex')],
      worktrees: 1,
      status: ''
    })
  } finally {
    await close(launched)
  }
})

test('stopping one agent and deleting the worktree of another leaves the third to pick', async () => {
  const launched = await launchWithAgents()
  const { page } = launched
  try {
    await compare(page, 'HOLD')
    const grok = await sessionFor(page, 'grok')
    await expect.poll(async () => (await sessionFor(page, 'grok')).status, TURN).toBe('running')
    await page.evaluate((id) => window.moly.cancel(id), grok.id)
    const release = async (agent: 'claude' | 'codex'): Promise<void> =>
      writeFile(join(await worktreeOf(page, agent), 'fake-release'), '')
    await release('claude')
    await release('codex')
    await expectReady(page)
    const { taskId } = await sessionFor(page, 'claude')
    await deleteUnasked(page, { kind: 'task', id: taskId })
    await openResults(page)
    await expect(columnOf(page, 'claude')).toContainText(t('compare.state.removed'))
    await expect(columnOf(page, 'grok')).toContainText(t('compare.state.stopped'))

    const { projects } = await stateOf(page)
    await deleteUnasked(page, { kind: 'project', id: projects[0].id })
    const { comparisons, tasks } = await stateOf(page)
    expect([comparisons, tasks]).toEqual([[], []])
    expect(await gitView(launched)).toMatchObject({ branches: ['main'], worktrees: 0 })
  } finally {
    await close(launched)
  }
})
