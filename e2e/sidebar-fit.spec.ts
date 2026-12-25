import { realpathSync } from 'node:fs'
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { expect, test, type Page } from '@playwright/test'
import { MIN_WINDOW_WIDTH } from '../src/main/window-placement'
import { defaultState } from '../src/main/store'
import { addProject, createSpace } from '../src/main/spaces'
import { SPACE_NAME_MAX_CHARS } from '../src/shared/space-look'
import { newOrchestrator, type OrchestratorTask } from '../src/shared/orchestrator/state'
import { MAX_MISSES } from '../src/shared/schedule-time'
import type { Task } from '../src/shared/types'
import { SESSION_NAME_MAX_CHARS } from '../src/shared/sessions'
import { t } from '../src/renderer/src/strings/t'
import { fixtureGitEnv, runGit } from '../tests/fixtures/git'
import { orchestratorGoal, orchestratorTask } from '../tests/fixtures/orchestrator'
import { sessionOf, taskOf } from '../tests/fixtures/session'
import { workItem, workOf } from '../tests/fixtures/work-item'
import { close, launch, openSpace, seedOrchestrator, sidebarOf } from './launch'

// Padded with one unbroken run of characters that wraps nowhere, the hardest case for a row to fit.
const named = (what: string, length = 90): string => `${what} `.padEnd(length, 'x')

const SPACE = named('Space', SPACE_NAME_MAX_CHARS)
const PROJECT = named('Project')
const TASK = named('Worktree being checked')
const FOREIGN = named('Worktree led from elsewhere')
const SESSION = named('Session', SESSION_NAME_MAX_CHARS)
const QUEUED = 3
const PUT_ASIDE = 2
const ON_HOLD = 3
// The fold lists six tasks and sums up the rest.
const FOLD_HIDDEN = QUEUED + PUT_ASIDE + ON_HOLD - 6

// Tasks the fold holds: on hold ones are put aside with their held goal.
function waitingTasks(fold: 'queued' | 'put-aside' | 'on-hold', count: number): OrchestratorTask[] {
  return Array.from({ length: count }, (_, index) =>
    orchestratorTask({
      id: `${fold}-${index}`,
      title: named(`Waiting ${fold} ${index}`),
      step: 'building',
      molyTaskId: null,
      status: fold === 'queued' ? 'queued' : 'put-aside',
      ...(fold === 'on-hold' ? { goalId: 'held', putAside: 'held' } : {})
    })
  )
}

async function seedLongNames(dir: string): Promise<NodeJS.ProcessEnv> {
  const state = defaultState()
  const space = createSpace(state, SPACE)
  const env = fixtureGitEnv(dir)
  const repo = async (name: string): Promise<string> => {
    await runGit(env, dir, 'init', '-b', 'main', name)
    await runGit(env, join(dir, name), 'commit', '--allow-empty', '-m', 'Initial fixture')
    return realpathSync(join(dir, name))
  }
  const project = addProject(state, await repo(PROJECT), space.id)
  const leader = addProject(state, await repo('leader'), space.id)
  // Real worktrees, so the orchestrators find their tasks where they left them.
  const worktree = async (id: string, title: string): Promise<Task> => {
    const path = join(dir, 'worktrees', id)
    await runGit(env, project.repoPath, 'worktree', 'add', '-b', `moly/${id}`, path)
    await runGit(env, path, 'commit', '--allow-empty', '-m', title)
    return taskOf(id, { projectId: project.id, title, worktreePath: realpathSync(path) })
  }
  state.tasks.push(
    { ...(await worktree('worktree', TASK)), builderSessionId: 'worktree' },
    await worktree('foreign', FOREIGN)
  )
  state.sessions.push(
    sessionOf('worktree', {
      name: SESSION,
      nameSetByHand: true,
      work: workOf([workItem()])
    }),
    sessionOf('previous', { taskId: 'worktree', name: SESSION, supersededBy: 'worktree' })
  )
  state.settings.expandedPreviousSessions = ['worktree']
  state.schedules.push({
    taskId: 'worktree',
    agent: 'claude',
    prompt: 'Run the nightly checks',
    days: [1],
    time: '09:00',
    pausedAt: new Date(0).toISOString(),
    resumedAt: null,
    runs: []
  })

  const own = newOrchestrator(project.id, [])
  own.goals.push(
    orchestratorGoal({ text: named('Goal') }),
    orchestratorGoal({ id: 'held', text: named('Held goal'), heldAt: new Date(0).toISOString() })
  )
  own.tasks.push(
    orchestratorTask({
      id: 'checking',
      title: TASK,
      molyTaskId: 'worktree',
      check: { phase: 'checks', failedRounds: 0, extraRounds: 0 }
    }),
    ...waitingTasks('queued', QUEUED),
    ...waitingTasks('put-aside', PUT_ASIDE),
    ...waitingTasks('on-hold', ON_HOLD)
  )
  const foreign = newOrchestrator(leader.id, [])
  foreign.goals.push(orchestratorGoal({ text: named('Goal') }))
  foreign.tasks.push(
    // Waiting for the author, so the long space has a waiting badge in the board menu.
    orchestratorTask({
      id: 'led',
      title: FOREIGN,
      molyTaskId: 'foreign',
      step: 'building',
      status: 'needs-you'
    })
  )

  await mkdir(join(dir, 'user-data'), { recursive: true })
  await writeFile(join(dir, 'user-data', 'state.json'), JSON.stringify(state))
  await seedOrchestrator(dir, own)
  await seedOrchestrator(dir, foreign)
  // Windows draws the collapsed rail at its narrowest.
  return { MOLY_RENDERER_PLATFORM: 'windows' }
}

// Every sidebar element that scrolls, with the names of those wider than their box. scrollWidth
// still counts what overflow-x: hidden clips, so a guard on the list cannot hide a wide row.
function sidewaysScrollers(page: Page): Promise<{ scrolling: number; wide: string[] }> {
  return page.evaluate(
    ({ labels }) => {
      const found = labels
        .flatMap((label) => [...document.querySelectorAll(`nav[aria-label="${label}"]`)])
        .flatMap((nav) => [nav, ...nav.querySelectorAll('*')])
        .filter((element) => {
          const { overflowX, overflowY } = getComputedStyle(element)
          return /auto|scroll/.test(`${overflowX} ${overflowY}`)
        })
      return {
        scrolling: found.length,
        wide: found
          .filter((element) => element.scrollWidth > element.clientWidth)
          .map(
            (element) =>
              `${element.tagName}.${element.className} ${element.scrollWidth}>${element.clientWidth}`
          )
      }
    },
    { labels: [t('sidebar.label'), t('sidebar.rail')] }
  )
}

test('no sidebar scroll area scrolls sideways, with long names, at the default and the narrowest window', async () => {
  const launched = await launch(seedLongNames)
  const { app, page } = launched
  try {
    const sidebar = sidebarOf(page)
    const fold = sidebar.getByRole('button', {
      name: [
        t('orchestrator.row.folded.queued', { count: QUEUED }),
        t('orchestrator.row.folded.putAside', { count: PUT_ASIDE }),
        t('orchestrator.row.folded.onHold', { count: ON_HOLD })
      ].join(' · ')
    })

    const layouts = [
      {
        name: 'projects',
        show: async () => {
          await openSpace(page, SPACE)
          if ((await fold.getAttribute('aria-expanded')) === 'false') await fold.click()
        },
        shown: [
          sidebar.getByRole('button', {
            name: t('orchestrator.row.more', { count: FOLD_HIDDEN })
          }),
          sidebar.getByText(
            new RegExp(
              `^${t('orchestrator.row.checks', { word: t('orchestrator.word.checking'), done: '\\d+', total: '\\d+' })}$`
            )
          ),
          sidebar.getByRole('img', { name: t('orchestrator.row.ledBy', { project: 'leader' }) }),
          sidebar.getByText(t('sidebar.continuedTo', { name: SESSION })),
          sidebar.getByLabel(t('schedules.pausedHint', { count: MAX_MISSES }))
        ]
      },
      {
        name: 'board menu',
        show: () =>
          page
            .getByRole('group', { name: t('sidebar.boardAndSpaces') })
            .getByRole('button', { name: new RegExp(`^${t('sidebar.board')}`) })
            .click(),
        shown: [
          page
            .getByRole('button', { name: t('boardMenu.onlySpace', { space: SPACE }) })
            .locator('.badge')
        ]
      },
      {
        name: 'rail',
        show: () => page.evaluate(() => window.moly.updateSettings({ sidebarCollapsed: true })),
        shown: [page.getByRole('navigation', { name: t('sidebar.rail') })]
      }
    ]

    for (const width of [null, MIN_WINDOW_WIDTH]) {
      if (width !== null) {
        await app.evaluate(
          ({ BrowserWindow }, width) => BrowserWindow.getAllWindows()[0].setSize(width, 820),
          width
        )
        await expect.poll(() => page.evaluate(() => window.innerWidth)).toBe(width)
      }
      for (const { name, show, shown } of layouts) {
        await show()
        for (const element of shown) await expect(element).toBeVisible()
        const { scrolling, wide } = await sidewaysScrollers(page)
        expect(scrolling, `${name} at ${width ?? 'default'}: no scroll area found`).toBeGreaterThan(
          0
        )
        expect(wide, `${name} at ${width ?? 'default'} scrolls sideways`).toEqual([])
      }
      await expect(page.getByRole('navigation', { name: t('sidebar.rail') })).toHaveCSS(
        'width',
        '64px'
      )
      await page.evaluate(() => window.moly.updateSettings({ sidebarCollapsed: false }))
    }
  } finally {
    await close(launched)
  }
})

test('sidebar rows keep apart, also a session under its worktree', async () => {
  const launched = await launch(seedLongNames)
  try {
    await openSpace(launched.page, SPACE)
    const rows = sidebarOf(launched.page).locator('.side-row')
    await expect(rows.filter({ hasText: SESSION })).toHaveCount(2)
    const gaps = await rows.evaluateAll((elements) => {
      const boxes = elements.map((element) => element.getBoundingClientRect())
      return boxes.slice(1).map((box, index) => box.top - boxes[index].bottom)
    })
    expect(Math.min(...gaps)).toBeGreaterThanOrEqual(2)
  } finally {
    await close(launched)
  }
})
