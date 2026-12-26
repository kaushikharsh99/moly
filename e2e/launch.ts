import { mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { mkdir, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { processExitLine, testCopyCrashLine, testCopyReportLine } from '../src/main/presence'
import { defaultState } from '../src/main/store'
import type { OrchestratorState } from '../src/shared/orchestrator/state'
import type { AppState } from '../src/shared/types'
import {
  _electron as electron,
  expect,
  type ElectronApplication,
  type Locator,
  type Page
} from '@playwright/test'
import { fakeAgentCommand } from '../tests/fixtures/fake-agent-command'
import { fakeLidEnv } from '../tests/fixtures/fake-lid'
import { fixtureGitEnv, runGit } from '../tests/fixtures/git'
import { hostPlatform, makeTestHome } from '../tests/test-home'
import { t } from '../src/renderer/src/strings/t'
import { expectedHidden } from './host'

export interface Launched {
  app: ElectronApplication
  // Kept from the start: Playwright drops the process once it has exited, and children it left behind
  // still have to be stopped before the folder is deleted.
  pid: number | undefined
  page: Page
  dir: string
  repo: string
  // While this file exists the fake agent does not answer initialize.
  hold: string
}

export function isolatedHome(userData: string): string {
  const home = join(dirname(userData), 'home')
  mkdirSync(home, { recursive: true })
  return home
}

export async function launchApp(
  env: NodeJS.ProcessEnv & { MOLY_USER_DATA: string }
): Promise<ElectronApplication> {
  const app = await electron.launch({
    args: ['.'],
    env: {
      ...process.env,
      // Gates the CLI updater off; see src/main/index.ts.
      MOLY_AGENT_COMMAND: fakeAgentCommand(),
      ...env,
      ...makeTestHome(isolatedHome(env.MOLY_USER_DATA), hostPlatform),
      MOLY_TEST_HIDDEN: '1',
      // Beside the user data, so a copy relaunched on it finds the lid where the last one left it.
      MOLY_TEST_LID: fakeLidEnv(join(dirname(env.MOLY_USER_DATA), 'lid')),
      MOLY_MEMORY_USED_PCT: '0',
      MOLY_LOAD: '0'
    }
  })
  try {
    await app.firstWindow()
    await expect
      .poll(() =>
        app.evaluate(({ app, BrowserWindow }) => ({
          hidden: app.isHidden?.() ?? null,
          dockVisible: app.dock?.isVisible() ?? null,
          focused: BrowserWindow.getFocusedWindow() !== null,
          windows: BrowserWindow.getAllWindows().map((window) => ({
            visible: window.isVisible(),
            opacity: window.getOpacity()
          }))
        }))
      )
      .toEqual(expectedHidden(hostPlatform))
    return app
  } catch (error) {
    await app.close()
    throw error
  }
}

// A fresh app on a temp profile with one git repo, "notes-app", that the folder picker returns.
export async function launch(
  seed?: (dir: string) => Promise<NodeJS.ProcessEnv | void>
): Promise<Launched> {
  const dir = mkdtempSync(join(tmpdir(), 'moly-e2e-'))
  const repo = join(dir, 'notes-app')
  const env = fixtureGitEnv(dir)
  await runGit(env, dir, 'init', '-b', 'main', repo)
  await writeFile(join(repo, 'README.md'), 'fixture\n')
  await runGit(env, repo, 'add', '.')
  await runGit(env, repo, 'commit', '-m', 'Initial fixture')

  const seededEnv = await seed?.(dir)
  const hold = join(dir, 'hold-init')
  const app = await launchApp({
    MOLY_USER_DATA: join(dir, 'user-data'),
    MOLY_WORKTREE_ROOT: join(dir, 'worktrees'),
    FAKE_AGENT_HOLD_INIT: hold,
    ...(seededEnv ?? {})
  })
  await stubPicker(app, repo)
  return { app, pid: app.process().pid, page: await app.firstWindow(), dir, hold, repo }
}

function running(app: ElectronApplication): boolean {
  // process() throws once the app has exited and its handle is disposed.
  try {
    return app.process().exitCode === null
  } catch {
    return false
  }
}

// A copy with work left asks whether to stop it before it quits; Quit now answers, so closing never
// waits on a question nobody sees.
export function answerQuitNow(app: ElectronApplication): Promise<void> {
  return app.evaluate(({ dialog }) => {
    Object.assign(dialog, {
      showMessageBox: async () => ({ response: 1, checkboxChecked: false })
    })
  })
}

async function closeCopy(app: ElectronApplication): Promise<void> {
  if (running(app)) await answerQuitNow(app)
  await app.close()
}

// Ends a running copy and leaves its folder for the next launch. Electron can wait on its helpers
// past any test wait, so the copy's process group is killed once Moly logs a clean exit line, which
// it writes after its last save, or once the wait for that line fails. exit.log is shared by every
// copy run on the folder, so the lines are counted before startExit runs. The close event says the
// process is gone, and its lock on the profile with it. On Windows there is no group to kill, so
// there Electron ends by itself.
async function endCopy(
  { app, pid, dir }: Pick<Launched, 'app' | 'pid' | 'dir'>,
  startExit: () => Promise<void>,
  wait?: { timeout: number }
): Promise<void> {
  const userData = join(dir, 'user-data')
  const cleanExits = (): number => exitLines(userData, `${processExitLine} 0`)
  const before = cleanExits()
  const closed = app.waitForEvent('close', { timeout: 0 })
  await startExit()
  try {
    await expect.poll(cleanExits, wait).toBeGreaterThan(before)
  } finally {
    killGroup(pid)
    await closed
  }
}

// For a copy whose Moly has already shut down and saved its state.
export async function exitCopy(copy: Pick<Launched, 'app' | 'pid' | 'dir'>): Promise<void> {
  await endCopy(
    copy,
    () =>
      copy.app.evaluate(({ app }) => {
        setImmediate(() => app.exit(0))
      }),
    TURN
  )
}

// Quits a copy the way a user does, for a test whose step is the quit: a copy that has already
// ended fails it, and no answer is set up, so a quit that asks when it should not fails the wait.
export async function quitRunningCopy(
  app: ElectronApplication,
  dir: string,
  wait?: { timeout: number }
): Promise<void> {
  const pid = app.process().pid
  await endCopy(
    { app, pid, dir },
    () =>
      app.evaluate(({ app }) => {
        setImmediate(() => app.quit())
      }),
    wait
  )
}

// For a restart partway through a test and for cleanup: a copy that has already ended has nothing
// left to quit, and its test's own failure and the exit log say why.
export async function quitCopy(app: ElectronApplication, dir: string): Promise<void> {
  if (!running(app)) return
  await answerQuitNow(app)
  await quitRunningCopy(app, dir, TURN)
}

// On a busy machine Electron's GPU and network helpers take many seconds to stop after Moly's
// process has exited, and app.close() waits for them. Moly's exit line is the end of the app, so
// the copy's process group is killed then. A copy the test already quit or ended has written its
// last exit line, so its group is killed at once; one ended with app.exit() skipped Moly's own
// shutdown, so a CLI it started, such as the sign-in check, may still be writing into the folder's
// home. On Windows Playwright does not start the copy as a group leader, so there it still
// waits for app.close().
export async function quitLastCopy(
  app: ElectronApplication,
  pid: number | undefined,
  userData: string
): Promise<void> {
  const exitsBefore = exitLines(userData)
  const exited = !running(app)
  let closed = false
  const closing = closeCopy(app).finally(() => {
    closed = true
  })
  closing.catch(() => {})
  if (!exited) {
    await expect
      .poll(() => closed || exitLines(userData) > exitsBefore, { intervals: [100], timeout: 0 })
      .toBe(true)
  }
  const ended = exited ? pid !== undefined && processGone(pid) : !closed
  if (ended) killGroup(pid)
  await closing
}

// A pid stays taken while it names a live process or the group of any member left, so once
// Playwright has reaped Moly, a process on its pid means the number now belongs to someone else's
// group, and Moly's own group is gone.
function processGone(pid: number): boolean {
  try {
    process.kill(pid, 0)
    return false
  } catch (error) {
    return error instanceof Error && 'code' in error && error.code === 'ESRCH'
  }
}

function exitLines(userData: string, text = processExitLine): number {
  return readExitLog(userData)
    .split('\n')
    .filter((line) => line.includes(text)).length
}

// A group already gone answers ESRCH; on macOS a group whose only member is Moly's exited process,
// not yet reaped by Playwright, answers EPERM. Either way nothing is left to stop.
function killGroup(pid: number | undefined): void {
  if (pid === undefined || hostPlatform === 'windows') return
  try {
    process.kill(-pid, 'SIGKILL')
  } catch (error) {
    const code = error instanceof Error && 'code' in error ? error.code : undefined
    if (code !== 'ESRCH' && code !== 'EPERM') throw error
  }
}

// reported lists, word for word, each message the test expects its copies to report.
export async function close(
  { app, pid, dir }: Pick<Launched, 'app' | 'pid' | 'dir'>,
  { reported = [] }: { reported?: readonly string[] } = {}
): Promise<void> {
  const userData = join(dir, 'user-data')
  await quitLastCopy(app, pid, userData)
  try {
    expectCleanExitLog(userData, reported)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

// exit.log is appended by every copy run on this user data folder, so one check after the last
// copy closes covers the copies a test relaunched on it too.
export function expectCleanExitLog(userData: string, reported: readonly string[] = []): void {
  const log = readExitLog(userData)
  expect(log, 'the app hit an uncaught exception; see the run output').not.toContain(
    testCopyCrashLine
  )
  const messages = reportedMessages(log)
  const undeclared = messages.filter((message) => !reported.includes(message))
  expect(
    undeclared,
    `the app reported what its test did not declare:\n${undeclared.join('\n')}\n`
  ).toEqual([])
  const missing = reported.filter((message) => !messages.includes(message))
  expect(
    missing,
    `the test declared what the app did not report:\n${missing.join('\n')}\n`
  ).toEqual([])
}

export function readExitLog(userData: string): string {
  try {
    return readFileSync(join(userData, 'exit.log'), 'utf8')
  } catch (error) {
    if (error instanceof Error && 'code' in error && error.code === 'ENOENT') return ''
    throw error
  }
}

// A report line is the time, the marker and the message as JSON.
function reportedMessages(log: string): string[] {
  const marker = `${testCopyReportLine} `
  return log.split('\n').flatMap((line) => {
    const entry = line.slice(line.indexOf(' ') + 1)
    if (!entry.startsWith(marker)) return []
    const message: unknown = JSON.parse(entry.slice(marker.length))
    if (typeof message !== 'string') throw new TypeError(`Not a reported message: ${line}`)
    return [message]
  })
}

export async function stubPicker(app: ElectronApplication, folder: string): Promise<void> {
  await app.evaluate(({ dialog }, folder) => {
    Object.assign(dialog, {
      showOpenDialog: async () => ({ canceled: false, filePaths: [folder] })
    })
  }, folder)
}

export async function seedStartAccount(
  dir: string,
  state: AppState = defaultState()
): Promise<void> {
  const configDir = join(dir, 'start-account')
  await mkdir(configDir, { recursive: true })
  state.aiAccounts.push({
    id: 'start-account',
    vendor: 'claude',
    label: 'Test account',
    configDir,
    email: null,
    createdAt: '2026-01-01T00:00:00Z'
  })
  state.spaces[0].identity.claudeAccountIds = ['start-account']
  await mkdir(join(dir, 'user-data'), { recursive: true })
  await writeFile(join(dir, 'user-data', 'state.json'), JSON.stringify(state))
}

// The wait for a step that needs an agent turn or slow disk work, steady under the full run's load.
export const TURN = { timeout: 60_000 }

export async function waitForAgentStart(
  page: Page,
  sessionId: string,
  wait?: { timeout: number }
): Promise<void> {
  await expect
    .poll(() => page.evaluate((id) => window.moly.getOptions(id), sessionId), wait)
    .not.toHaveLength(0)
}

// A session shows running from the moment its prompt is queued for the agent, but a quit before the
// agent replies puts that prompt back in the queue to be sent again. A test that quits mid-turn
// starts watching before the prompt goes out and waits for the reply first.
export async function watchReplies(
  page: Page
): Promise<(sessionId: string, wait?: { timeout: number }) => Promise<void>> {
  await page.evaluate(() => {
    const replied = new Set<string>()
    Object.assign(window, { repliedSessions: replied })
    window.moly.onEvent((event) => {
      if (event.type === 'chat' && event.item.kind === 'agent') replied.add(event.sessionId)
    })
  })
  return async (sessionId, wait) => {
    await expect
      .poll(
        () =>
          page.evaluate(
            (id) => (window as unknown as { repliedSessions: Set<string> }).repliedSessions.has(id),
            sessionId
          ),
        wait
      )
      .toBe(true)
  }
}

// On the Board the sidebar is the Board menu; a space tab brings back that space's projects and
// opens its most urgent or last opened session.
export async function openSpace(page: Page, name: string): Promise<void> {
  await page
    .getByRole('group', { name: t('sidebar.boardAndSpaces') })
    .getByRole('button', { name: new RegExp(`^${name}(,|$)`) })
    .click()
}

export const sidebarOf = (page: Page): Locator =>
  page.getByRole('navigation', { name: t('sidebar.label') })

// Opens the Claude session named name from its sidebar row.
export const openSession = (page: Page, name: string): Promise<void> =>
  sidebarOf(page)
    .locator('.side-row', { hasText: name })
    .getByRole('button', { name: t('board.openSession', { agent: 'Claude' }) })
    .click()

// Picks action, one of the hand-over items of task's add-session menu; gives the dialog it opens.
export async function handOver(page: Page, task: string, action: string): Promise<Locator> {
  await sidebarOf(page)
    .getByRole('button', { name: t('sidebar.addSession', { task }), exact: true })
    .click()
  await page.getByRole('menuitem', { name: action, exact: true }).click()
  return page.getByRole('dialog', { name: t('orchestrator.handOver.action') })
}

// Sends text to the open chat and gives the first matching reply after it; earlier ones do not count.
export async function ask(page: Page, text: string, reply: RegExp): Promise<Locator> {
  const composer = page.getByRole('textbox', { name: t('chat.composerLabel') })
  const replies = page.getByRole('region', { name: t('chat.transcript') }).getByText(reply)
  const before = await replies.count()
  await composer.fill(text)
  await composer.press('Enter')
  const said = replies.nth(before)
  await expect(said).toBeVisible(TURN)
  return said
}

// The Orchestrator row shows once the project's space is open; a fresh start may land on the Board.
export async function openOrchestrator(page: Page): Promise<void> {
  const sidebar = page.getByRole('navigation', { name: t('sidebar.label') })
  const row = sidebar.getByRole('button', { name: t('orchestrator.title'), exact: true })
  await row
    .or(page.getByRole('group', { name: t('sidebar.boardAndSpaces') }))
    .first()
    .waitFor()
  if (!(await row.isVisible())) await openSpace(page, 'Default')
  await row.click()
}

// Recently done is folded; a merged task's row shows once it is open.
export async function openRecentlyDone(page: Page): Promise<void> {
  const fold = page
    .getByRole('region', { name: t('orchestrator.tasks'), exact: true })
    .getByRole('button', { name: new RegExp(`^${t('orchestrator.section.done')}\\b`) })
  if ((await fold.getAttribute('aria-expanded')) === 'false') await fold.click()
}

// Autopilot sits behind the gear of the panel; in Ask me a plan waits for Approve.
export async function askMe(page: Page): Promise<void> {
  await page.getByRole('button', { name: t('orchestrator.panel.settings') }).click()
  await page.getByRole('radio', { name: t('orchestrator.autopilot.ask-me'), exact: true }).click()
  await expect(page.getByText(t('orchestrator.autopilot.askMeLine'))).toBeVisible()
  await page.getByRole('button', { name: t('orchestrator.tasks'), exact: true }).click()
}

export async function addProjectOnFirstRun(page: Page): Promise<void> {
  await page
    .getByRole('main')
    .getByRole('button', { name: t('board.addProjectFolder') })
    .click()
}

export async function seedOrchestrator(
  dir: string,
  orchestrator: OrchestratorState
): Promise<void> {
  const folder = join(dir, 'user-data', 'orchestrators')
  await mkdir(folder, { recursive: true })
  await writeFile(join(folder, `${orchestrator.projectId}.json`), JSON.stringify(orchestrator))
}

// The types of the first orchestrator's log events, oldest first.
export const logTypes = (page: Page): Promise<string[]> =>
  page.evaluate(async () => {
    const [orchestrator] = await window.moly.listOrchestrators()
    return orchestrator.log.map(({ type }) => type)
  })

// How many elements reach past the panel's right edge; text wraps instead. Half a pixel absorbs
// sub-pixel rounding of fractional widths.
export const overflowing = (panel: Locator): Promise<number> =>
  panel.evaluate((element) => {
    const right = element.getBoundingClientRect().right + 0.5
    return [...element.querySelectorAll('*')].filter(
      (child) => child.getBoundingClientRect().right > right
    ).length
  })

// The panel's body is its last child, the element that scrolls.
export const scrollsSideways = (panel: Locator): Promise<boolean> =>
  panel.evaluate((element) => {
    const body = element.lastElementChild
    return body !== null && body.scrollWidth > body.clientWidth
  })

export async function boxOf(
  locator: Locator
): Promise<NonNullable<Awaited<ReturnType<Locator['boundingBox']>>>> {
  const box = await locator.boundingBox()
  if (!box) throw new Error('The element is not on screen')
  return box
}
