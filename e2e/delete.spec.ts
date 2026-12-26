import { existsSync, realpathSync } from 'node:fs'
import { mkdir, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'
import { addProject } from '../src/main/spaces'
import { defaultState } from '../src/main/store'
import { t } from '../src/renderer/src/strings/t'
import { fixtureGitEnv, runGit } from '../tests/fixtures/git'
import { addProjectOnFirstRun, close, launch, openOrchestrator, TURN } from './launch'

test('delete a task, then its project; the repository and its other work stay', async () => {
  const launched = await launch()
  const { page, repo, dir } = launched
  try {
    const sidebar = page.getByRole('navigation', { name: t('sidebar.label') })
    await addProjectOnFirstRun(page)
    await page.getByRole('button', { name: t('project.openFolder'), exact: true }).click()
    await expect(sidebar.getByText('notes-app')).toBeVisible()
    const tasks = await page.evaluate(async () => {
      const [project] = (await window.moly.getState()).projects
      const created = []
      for (const title of ['Add notes', 'Fix typo'])
        created.push(
          (await window.moly.createTask({ projectId: project.id, title, agent: 'claude' })).task
        )
      return created
    })
    const [notes, typo] = tasks
    await writeFile(join(notes.worktreePath, 'draft.txt'), 'unsaved\n')
    await expect(sidebar.getByText('Add notes')).toBeVisible()

    await sidebar
      .getByRole('button', { name: t('sidebar.taskMenu', { task: 'Add notes' }) })
      .click()
    await sidebar.getByRole('menuitem', { name: t('delete.taskMenu') }).click()
    const taskDialog = page.getByRole('dialog', { name: t('delete.taskTitle') })
    await expect(taskDialog.getByText(t('delete.uncommitted', { count: 1 }))).toBeVisible()
    await expect(taskDialog.getByText(t('delete.taskStays'))).toBeVisible()
    await writeFile(join(notes.worktreePath, 'late.txt'), 'unsaved\n')
    await taskDialog.getByRole('button', { name: t('delete.confirm'), exact: true }).click()
    await expect(taskDialog.getByRole('alert')).toHaveText(t('delete.changed'))
    await expect(taskDialog.getByText(t('delete.uncommitted', { count: 2 }))).toBeVisible()
    expect(existsSync(join(notes.worktreePath, 'late.txt'))).toBe(true)
    await taskDialog.getByRole('button', { name: t('delete.confirm'), exact: true }).click()
    await expect(taskDialog).toHaveCount(0)
    await expect(sidebar.getByText('Add notes')).toHaveCount(0)
    expect(existsSync(notes.worktreePath)).toBe(false)
    const env = fixtureGitEnv(dir)
    expect(await runGit(env, repo, 'branch', '--list', notes.branch)).toBe('')

    await sidebar.getByRole('button', { name: t('space.menu', { name: 'notes-app' }) }).click()
    await sidebar.getByRole('menuitem', { name: t('delete.projectMenu') }).click()
    const projectDialog = page.getByRole('dialog', { name: t('delete.projectTitle') })
    await expect(projectDialog.getByText('Fix typo')).toBeVisible()
    await expect(projectDialog.getByText(t('delete.nothingLost'))).toBeVisible()
    await projectDialog.getByRole('button', { name: t('delete.confirm'), exact: true }).click()
    await expect(sidebar.getByText(t('sidebar.noProjects'))).toBeVisible()
    expect(existsSync(typo.worktreePath)).toBe(false)
    expect(existsSync(join(repo, 'README.md'))).toBe(true)
    expect(await page.evaluate(() => window.moly.getState().then((s) => s.tasks))).toEqual([])
  } finally {
    await close(launched)
  }
})

test('delete a space from its settings; the last space cannot be deleted', async () => {
  const launched = await launch(async (dir) => ({ MOLY_HOME: join(dir, 'moly') }))
  const { page, repo, dir } = launched
  try {
    const space = await page.evaluate(async (repoPath) => {
      const created = await window.moly.createSpace('Pet')
      const project = await window.moly.addProject({ repoPath, spaceId: created.id })
      await window.moly.createTask({ projectId: project.id, title: 'Pet task', agent: 'claude' })
      return created
    }, repo)
    const strictHome = join(dir, 'moly', 'homes', space.id)
    await mkdir(strictHome, { recursive: true })
    const sidebar = page.getByRole('navigation', { name: t('sidebar.label') })
    await sidebar.getByRole('button', { name: 'Pet', exact: true }).click()
    await sidebar.getByRole('button', { name: t('space.menu', { name: 'Pet' }) }).click()
    await sidebar.getByRole('menuitem', { name: t('settings.title'), exact: true }).click()
    await page.getByRole('button', { name: t('delete.spaceButton') }).click()
    const dialog = page.getByRole('dialog', { name: t('delete.spaceTitle') })
    await expect(dialog.getByText(t('delete.spaceAccounts'))).toBeVisible()
    await expect(dialog.getByText('Pet task')).toBeVisible()
    await dialog.getByRole('button', { name: t('delete.confirm'), exact: true }).click()
    await expect(dialog).toHaveCount(0)
    const state = await page.evaluate(() => window.moly.getState())
    expect(state.spaces.map(({ name }) => name)).toEqual(['Default'])
    expect(state.projects).toEqual([])
    expect(existsSync(strictHome)).toBe(false)
    expect(existsSync(join(repo, 'README.md'))).toBe(true)
    await page
      .getByRole('navigation', { name: t('settings.sidebar') })
      .getByRole('button', { name: 'Default', exact: true })
      .click()
    await expect(page.getByRole('button', { name: t('delete.spaceButton') })).toBeDisabled()
    await expect(page.getByText(t('delete.lastSpace'))).toBeVisible()
  } finally {
    await close(launched)
  }
})

test('delete a project whose repository folder is gone; the dialog says so', async () => {
  const launched = await launch()
  const { page } = launched
  try {
    const sidebar = page.getByRole('navigation', { name: t('sidebar.label') })
    await addProjectOnFirstRun(page)
    await page.getByRole('button', { name: t('project.openFolder'), exact: true }).click()
    await expect(sidebar.getByText('notes-app')).toBeVisible()
    const { task, repoPath } = await page.evaluate(async () => {
      const [project] = (await window.moly.getState()).projects
      const created = await window.moly.createTask({
        projectId: project.id,
        title: 'Orphan',
        agent: 'claude'
      })
      return { task: created.task, repoPath: project.repoPath }
    })
    await expect(sidebar.getByText('Orphan')).toBeVisible()
    await rm(repoPath, { recursive: true })

    await sidebar.getByRole('button', { name: t('space.menu', { name: 'notes-app' }) }).click()
    await sidebar.getByRole('menuitem', { name: t('delete.projectMenu') }).click()
    const dialog = page.getByRole('dialog', { name: t('delete.projectTitle') })
    await expect(dialog.getByText(t('delete.repoMissing', { path: repoPath }))).toBeVisible()
    await dialog.getByRole('button', { name: t('delete.confirm'), exact: true }).click()
    await expect(dialog).toHaveCount(0)
    await expect(sidebar.getByText(t('sidebar.noProjects'))).toBeVisible()
    expect(existsSync(task.worktreePath)).toBe(false)
    const state = await page.evaluate(() => window.moly.getState())
    expect(state.tasks).toEqual([])
    expect(state.projects).toEqual([])
  } finally {
    await close(launched)
  }
})

test('deleting the open worktree goes back to the orchestrator conversation', async () => {
  const goal =
    "SH printf 'goodbye\\n' > goodbye.txt && git add goodbye.txt && git commit -qm 'Say goodbye'"
  const launched = await launch(async (dir) => {
    const state = defaultState()
    const space = state.spaces[0]
    space.identity.commitName = 'Fixture'
    space.identity.commitEmail = 'fixture@users.noreply.github.com'
    addProject(state, realpathSync(join(dir, 'notes-app')), space.id)
    await mkdir(join(dir, 'user-data'), { recursive: true })
    await writeFile(join(dir, 'user-data', 'state.json'), JSON.stringify(state))
  })
  const { page } = launched
  try {
    const sidebar = page.getByRole('navigation', { name: t('sidebar.label') })
    const composer = page.getByRole('textbox', { name: t('chat.composerLabel') })
    const tasks = page.getByRole('region', { name: t('orchestrator.tasks'), exact: true })
    await openOrchestrator(page)
    await composer.fill(`MOLY_TOOL add_goal ${JSON.stringify({ goal })}`)
    await composer.press('Enter')
    await expect
      .poll(async () => {
        const [project] = (await page.evaluate(() => window.moly.getState())).projects
        return page.evaluate(
          (projectId) =>
            window.moly.getOrchestrator(projectId).then((state) => state.tasks[0]?.step),
          project.id
        )
      }, TURN)
      .toBe('ready')
    await tasks.getByRole('button', { name: goal, exact: true }).click()
    await tasks.getByRole('button', { name: t('orchestrator.task.openChat') }).click()
    await expect(tasks).toHaveCount(0)

    await sidebar.getByRole('button', { name: t('sidebar.taskMenu', { task: goal }) }).click()
    await sidebar.getByRole('menuitem', { name: t('delete.taskMenu') }).click()
    const dialog = page.getByRole('dialog', { name: t('delete.taskTitle') })
    await dialog.getByRole('button', { name: t('delete.confirm'), exact: true }).click()
    await expect(dialog).toHaveCount(0)
    await expect(tasks).toBeVisible()
  } finally {
    await close(launched)
  }
})
