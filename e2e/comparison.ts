import { existsSync } from 'node:fs'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { expect, type Locator, type Page } from '@playwright/test'
import { defaultState } from '../src/main/store'
import type { Comparison } from '../src/shared/comparison'
import { AGENT_KINDS, type AgentKind, type AppState, type Session } from '../src/shared/types'
import { t } from '../src/renderer/src/strings/t'
import { fixtureGitEnv, runGit } from '../tests/fixtures/git'
import { launch, launchApp, quitLastCopy, TURN, type Launched } from './launch'

export const accountOf = (agent: AgentKind): string => `${agent}-account`

export const branchOf = (agent: AgentKind): string => `moly/add-tags-${agent}`

export async function addAccounts(
  dir: string,
  state: AppState,
  agents: readonly AgentKind[]
): Promise<void> {
  const { identity } = state.spaces[0]
  for (const vendor of agents) {
    const configDir = join(dir, accountOf(vendor))
    await mkdir(configDir, { recursive: true })
    state.aiAccounts.push({
      id: accountOf(vendor),
      vendor,
      label: `${vendor} work`,
      configDir,
      email: null,
      createdAt: '2026-01-01T00:00:00Z'
    })
    if (vendor === 'grok') identity.grokAccountId = accountOf(vendor)
    else
      identity[vendor === 'claude' ? 'claudeAccountIds' : 'codexAccountIds'] = [accountOf(vendor)]
  }
}

export async function seedAgents(
  dir: string,
  agents: readonly AgentKind[] = AGENT_KINDS,
  change: (state: AppState) => void = () => undefined
): Promise<void> {
  const state = defaultState()
  await addAccounts(dir, state, agents)
  change(state)
  await mkdir(join(dir, 'user-data'), { recursive: true })
  await writeFile(join(dir, 'user-data', 'state.json'), JSON.stringify(state))
}

export function launchWithAgents(
  agents?: readonly AgentKind[],
  change?: (state: AppState) => void
): Promise<Launched> {
  return launch((dir) => seedAgents(dir, agents, change))
}

// Quits Moly as the author would and opens it again on the same folder.
export async function reopen(
  launched: Launched,
  change: (state: AppState) => void = () => undefined
): Promise<Launched> {
  const { dir, pid } = launched
  await quitLastCopy(launched.app, pid, join(dir, 'user-data'))
  const file = join(dir, 'user-data', 'state.json')
  const state: AppState = JSON.parse(await readFile(file, 'utf8'))
  state.settings.boardSelected = true
  change(state)
  await writeFile(file, JSON.stringify(state))
  const app = await launchApp({
    MOLY_USER_DATA: join(dir, 'user-data'),
    MOLY_WORKTREE_ROOT: join(dir, 'worktrees')
  })
  return { ...launched, app, pid: app.process().pid, page: await app.firstWindow() }
}

export const addProject = (page: Page): Promise<string> =>
  page.evaluate(async () => {
    const picked = await window.moly.pickRepo()
    if (!picked) throw new Error('Missing fixture repository')
    const { spaces } = await window.moly.getState()
    const { id } = await window.moly.addProject({
      repoPath: picked.repoPath,
      spaceId: spaces[0].id
    })
    return id
  })

export async function compare(
  page: Page,
  text: string,
  agents: readonly AgentKind[] = AGENT_KINDS,
  accounts: Partial<Record<AgentKind, string>> = {},
  skillFlowId: string | null = null
): Promise<string> {
  const projectId = await addProject(page)
  return page.evaluate((input) => window.moly.startComparison(input), {
    projectId,
    title: 'Add tags',
    text,
    skillFlowId,
    agents: agents.map((agent) => ({ agent, accountId: accounts[agent] ?? accountOf(agent) }))
  })
}

export const stateOf = (page: Page): Promise<AppState> =>
  page.evaluate(() => window.moly.getState())

export async function comparisonOn(page: Page): Promise<Comparison> {
  const [comparison] = (await stateOf(page)).comparisons
  return comparison
}

export async function sessionFor(page: Page, agent: AgentKind): Promise<Session> {
  const state = await stateOf(page)
  const member = state.comparisons[0].members.find((member) => member.agent === agent)
  const session = state.sessions.find(({ id }) => id === member?.sessionId)
  if (!session) throw new Error(`No session for ${agent}`)
  return session
}

export async function worktreeOf(page: Page, agent: AgentKind): Promise<string> {
  const state = await stateOf(page)
  const member = state.comparisons[0].members.find((member) => member.agent === agent)
  const task = state.tasks.find(({ id }) => id === member?.taskId)
  if (!task) throw new Error(`No worktree for ${agent}`)
  return task.worktreePath
}

export const columnOf = (page: Page, agent: AgentKind): Locator =>
  page.getByRole('main').getByRole('article', { name: t(`vendor.${agent}`), exact: true })

export async function openResults(page: Page): Promise<void> {
  await page
    .getByRole('region', { name: t('board.needsYou') })
    .getByRole('button', { name: t('compare.results') })
    .click(TURN)
}

export async function pickResult(page: Page, agent: AgentKind): Promise<void> {
  await columnOf(page, agent)
    .getByRole('button', { name: t('compare.page.use') })
    .click(TURN)
  await page
    .getByRole('dialog')
    .getByRole('button', {
      name: t('compare.pick.confirm', { agent: t(`vendor.${agent}`) })
    })
    .click()
}

export async function retry(page: Page): Promise<void> {
  await page
    .getByRole('main')
    .getByRole('button', { name: t('compare.refused.retry') })
    .click()
}

export const bannerOf = (page: Page, text: string): Locator =>
  page.getByRole('main').getByRole('status').filter({ hasText: text })

// What git itself holds of the project, whatever the page says.
export interface GitView {
  main: string
  branches: string[]
  worktrees: number
  status: string
}

export async function gitView({ dir, repo }: Pick<Launched, 'dir' | 'repo'>): Promise<GitView> {
  const env = fixtureGitEnv(dir)
  const lines = (text: string): string[] => text.split('\n').filter(Boolean)
  return {
    main: await runGit(env, repo, 'rev-parse', 'refs/heads/main'),
    branches: lines(
      await runGit(env, repo, 'for-each-ref', '--format=%(refname:short)', 'refs/heads')
    ),
    worktrees: lines(await runGit(env, repo, 'worktree', 'list')).length - 1,
    status: await runGit(env, repo, 'status', '--porcelain')
  }
}

export const inFolder = ({ repo }: Pick<Launched, 'repo'>, file: string): boolean =>
  existsSync(join(repo, file))

export async function commitInFolder(
  { dir, repo }: Pick<Launched, 'dir' | 'repo'>,
  file: string,
  text: string
): Promise<void> {
  const env = fixtureGitEnv(dir)
  await writeFile(join(repo, file), text)
  await runGit(env, repo, 'add', file)
  await runGit(env, repo, 'commit', '-qm', `Write ${file} by hand`)
}

export async function expectReady(page: Page): Promise<void> {
  await expect(
    page
      .getByRole('region', { name: t('board.needsYou') })
      .getByRole('button', { name: t('compare.results') })
  ).toBeVisible(TURN)
}
