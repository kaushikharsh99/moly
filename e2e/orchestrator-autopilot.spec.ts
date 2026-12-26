import { realpathSync } from 'node:fs'
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { expect, test, type Page } from '@playwright/test'
import { defaultState } from '../src/main/store'
import type { OrchestratorTask } from '../src/shared/orchestrator/state'
import { t } from '../src/renderer/src/strings/t'
import { TURN, close, launch, openOrchestrator, watchReplies } from './launch'

async function seedProject(dir: string): Promise<void> {
  const state = defaultState()
  state.projects.push({
    id: 'project',
    spaceId: state.spaces[0].id,
    name: 'notes-app',
    slug: 'notes-app',
    repoPath: realpathSync(join(dir, 'notes-app')),
    secrets: [],
    overrides: {}
  })
  await mkdir(join(dir, 'user-data'), { recursive: true })
  await writeFile(join(dir, 'user-data', 'state.json'), JSON.stringify(state))
}

// The fake orchestrator agent calls its add_goal tool when told to; the fake planner makes one task
// of each line, whose approach is what follows its [N].
async function giveGoal(page: Page, goal: string): Promise<void> {
  const composer = page.getByRole('textbox', { name: t('chat.composerLabel') })
  await composer.fill(`MOLY_TOOL add_goal ${JSON.stringify({ goal })}`)
  await composer.press('Enter')
}

async function engineTask(page: Page): Promise<OrchestratorTask | undefined> {
  const { tasks } = await page.evaluate(() => window.moly.getOrchestrator('project'))
  return tasks[0]
}

async function builderSessionId(page: Page): Promise<string | null> {
  const { tasks } = await page.evaluate(() => window.moly.getState())
  return (
    tasks.find(({ builderSessionId }) => builderSessionId !== undefined)?.builderSessionId ?? null
  )
}

test('on full autopilot a plan that adds a migration stops, and Approve this plan lets it carry on', async () => {
  const launched = await launch(seedProject)
  const { page } = launched
  try {
    const replied = await watchReplies(page)
    await openOrchestrator(page)
    await page.getByRole('button', { name: t('orchestrator.panel.settings') }).click()
    await expect(page.getByText(t('orchestrator.autopilot.fullLineUnchecked'))).toBeVisible()
    await giveGoal(page, 'Archive old notes [3] Add db/migrations/0002_archived.sql')

    const card = page.getByRole('article', {
      name: t('orchestrator.stopped.label', { title: 'Archive old notes' })
    })
    await expect(card).toBeVisible(TURN)
    await expect(card).toContainText(
      'This plan changes the database (db/migrations/0002_archived.sql).'
    )
    await expect(
      card.getByRole('button', { name: t('orchestrator.stopped.show.plan') })
    ).toBeVisible()
    await expect(
      card.getByRole('button', { name: t('orchestrator.stopped.keep.plan') })
    ).toBeVisible()
    expect(await engineTask(page)).toMatchObject({ status: 'needs-you', molyTaskId: null })

    await card.getByRole('button', { name: t('orchestrator.stopped.approve.plan') }).click()
    await expect(card).toHaveCount(0)
    await expect.poll(async () => (await engineTask(page))?.molyTaskId ?? null, TURN).not.toBeNull()
    await expect.poll(() => builderSessionId(page), TURN).not.toBeNull()
    await replied((await builderSessionId(page)) ?? '', TURN)
    await expect(
      page
        .getByRole('region', { name: t('chat.transcript') })
        .getByText(t('orchestrator.line.stopApproved', { title: 'Archive old notes' }))
    ).toBeVisible()
  } finally {
    await close(launched)
  }
})
