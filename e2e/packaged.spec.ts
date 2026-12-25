import { spawnSync, type SpawnSyncReturns } from 'node:child_process'
import { once } from 'node:events'
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, relative, resolve, sep } from 'node:path'
import { Readable, Writable } from 'node:stream'
import { client, methods, ndJsonStream } from '@agentclientprotocol/sdk'
import { FuseV1Options, getCurrentFuseWire } from '@electron/fuses'
import { _electron as electron, expect, test, type ElectronApplication } from '@playwright/test'
import { adapterCommand, ADAPTER_BIN } from '../src/main/agents/adapters'
import { installGuards } from '../src/main/finish/git-hooks'
import { resolveShellPath } from '../src/main/agents/shell-path'
import { nodeRunner } from '../src/main/process/node-runner'
import { spawnProcess } from '../src/main/process/spawn'
import { stopProcessTree } from '../src/main/process/stop-tree'
import { parseChangelog } from '../src/renderer/src/changelog'
import { formatDay } from '../src/renderer/src/format'
import { t } from '../src/renderer/src/strings/t'
import { expectCleanExitLog, stubPicker } from './launch'
import { fixtureGitEnv, runGit } from '../tests/fixtures/git'
import { fakeAgentCommand } from '../tests/fixtures/fake-agent-command'
import { fakeLaunchers } from '../tests/fixtures/fake-launchers'
import { hostPlatform, makeTestHome } from '../tests/test-home'
import { bundleProblems, fuseState } from '../scripts/windows-bundle.mjs'
import { missingPackagedApp } from '../scripts/suite-plan.mjs'
import {
  fixturePath,
  gitDirOnPath,
  guardFiles,
  MAC_VENDOR_BINARIES,
  minimalLaunchEnv,
  packagedLayout,
  shimCommand
} from './host'

const packaged = packagedLayout(hostPlatform, resolve('.'), process.env)
const runner = nodeRunner(hostPlatform === 'mac', true, packaged.executable)

function launchEnv(dir: string): Record<string, string> {
  makeTestHome(join(dir, 'home'), hostPlatform)
  return {
    ...minimalLaunchEnv(hostPlatform, dir, process.env, gitDirOnPath(hostPlatform, process.env)),
    MOLY_AGENT_COMMAND: fakeAgentCommand()
  }
}

test.beforeAll(() => {
  if (!existsSync(packaged.executable) || !existsSync(packaged.appRoot))
    throw new Error(missingPackagedApp(hostPlatform))
})

async function withBundle(
  run: (app: ElectronApplication, dir: string) => Promise<void>
): Promise<void> {
  const dir = mkdtempSync(join(tmpdir(), 'moly-packaged-'))
  let app: ElectronApplication | undefined
  try {
    app = await electron.launch({
      executablePath: packaged.executable,
      cwd: packaged.cwd,
      env: launchEnv(dir)
    })
    await run(app, dir)
    await app.close()
    expectCleanExitLog(join(dir, 'user-data'))
  } finally {
    await app?.close()
    rmSync(dir, { recursive: true, force: true })
  }
}

test('the bundle starts under its product name, hides on close, reopens on activate and quits', async () => {
  await withBundle(async (app) => {
    const page = await app.firstWindow()
    const { productName } = JSON.parse(readFileSync('package.json', 'utf8')) as {
      productName: string
    }
    expect(await app.evaluate(({ app }) => app.getName())).toBe(productName)
    await expect(page.getByRole('navigation', { name: t('sidebar.label') })).toBeVisible()
    expect(
      await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].getTitle())
    ).toBe(t('app.name'))
    if (hostPlatform === 'mac')
      for (const name of MAC_VENDOR_BINARIES)
        expect(existsSync(join(packaged.appRoot, 'node_modules', name))).toBe(false)
    else expect(await windowsBundleProblems()).toEqual([])
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].close())
    expect(
      await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].isVisible())
    ).toBe(false)
    // Windows has no activate; the second-launch test reopens the window there.
    if (hostPlatform === 'mac') {
      await app.evaluate(({ app }) => app.emit('activate'))
      expect(
        await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].isVisible())
      ).toBe(true)
    }
    const child = app.process()
    await app.evaluate(({ app }) => {
      setImmediate(() => app.quit())
    })
    await expect.poll(() => child.exitCode, { timeout: 5_000 }).toBe(0)
  })
})

test('a second bundle launch exits and reopens the first window', async () => {
  await withBundle(async (app, dir) => {
    await app.firstWindow()
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].hide())
    const second = spawnProcess(packaged.executable, [], {
      cwd: packaged.cwd,
      env: launchEnv(dir),
      stdio: 'ignore'
    })
    try {
      const [code] = await once(second, 'exit')
      expect(code).toBe(0)
      await expect
        .poll(() =>
          app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].isVisible())
        )
        .toBe(true)
      expect(await app.evaluate(({ BrowserWindow }) => BrowserWindow.getFocusedWindow())).toBeNull()
    } finally {
      if (second.exitCode === null) second.kill()
    }
  })
})

for (const kind of ['claude', 'codex'] as const) {
  test(`the ${kind} adapter initializes from inside the bundle`, async () => {
    // Read before MOLY_HOME is set: the worker keeps the first login shell's env for later tests.
    const shellPath = await resolveShellPath()
    // Outside Electron Moly's home, which the CLI lookup reads, comes only from MOLY_HOME.
    const home = mkdtempSync(join(tmpdir(), 'moly-packaged-home-'))
    const previousHome = process.env['MOLY_HOME']
    process.env['MOLY_HOME'] = home
    try {
      const command = await adapterCommand(kind, shellPath, runner)
      const bundled = join(packaged.appRoot, 'node_modules', ADAPTER_BIN[kind])
      const args = command.args.map((arg) => (arg.endsWith(ADAPTER_BIN[kind]) ? bundled : arg))
      // The app writes the Codex wrapper into its home at its start and before agent starts; this
      // check does neither.
      await installGuards(bundledGuardPaths(home))
      const child = spawnProcess(command.command, args, {
        cwd: packaged.cwd,
        env: command.env,
        detached: true,
        stdio: ['pipe', 'pipe', 'pipe']
      })
      const closed = new Promise((done) => child.once('close', done))
      let stderr = ''
      child.stderr.on('data', (chunk: Buffer) => {
        stderr += chunk.toString()
      })
      const connection = client({ name: 'moly-package-check' }).connect(
        ndJsonStream(
          Writable.toWeb(child.stdin),
          Readable.toWeb(child.stdout) as ReadableStream<Uint8Array>
        )
      )
      child.once('error', (error) => connection.close(error))
      child.once('exit', () => connection.close(new Error('Adapter exited')))
      try {
        const result = await connection.agent.request(methods.agent.initialize, {
          protocolVersion: 1,
          clientCapabilities: {}
        })
        expect(result.protocolVersion).toBe(1)
      } catch (error) {
        // The connection drops when stdout ends; stderr, which says why, is whole only at close.
        await stopProcessTree(child)
        await closed
        throw new Error(`Adapter failed: ${stderr}`, { cause: error })
      } finally {
        connection.close()
        await stopProcessTree(child)
      }
    } finally {
      if (previousHome === undefined) delete process.env['MOLY_HOME']
      else process.env['MOLY_HOME'] = previousHome
      rmSync(home, { recursive: true, force: true })
    }
  })
}

function bundledGuardPaths(root: string): Parameters<typeof installGuards>[0] {
  const guards = join(root, 'guards')
  return {
    ...guardFiles(hostPlatform, guards),
    hooksDir: join(root, 'hooks'),
    shimsDir: join(root, 'shims'),
    hookSource: join(packaged.appRoot, 'resources/git-hooks/molylab-hook'),
    codexRulesSource: join(packaged.appRoot, 'resources/codex/molylab.rules'),
    codexRulesFile: join(guards, 'codex.rules'),
    policy: {
      runner,
      script: join(packaged.appRoot, 'out/main/guard-policy.js')
    }
  }
}

// The rules the installer's build checked, applied to what was installed. Mach-O files were refused
// when the installer was built on the Mac, so none is looked for here.
async function windowsBundleProblems(): Promise<string[]> {
  const root = dirname(packaged.executable)
  const files = readdirSync(root, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => relative(root, join(entry.parentPath, entry.name)).split(sep).join('/'))
  const wire = await getCurrentFuseWire(packaged.executable)
  return bundleProblems(files, [], fuseState(wire[FuseV1Options.RunAsNode]))
}

test('the gh launcher asks the bundled policy and passes arguments through unchanged', async () => {
  const root = mkdtempSync(join(tmpdir(), 'moly-packaged-gh-'))
  try {
    const paths = bundledGuardPaths(root)
    await installGuards(paths)
    const bin = join(root, 'bin')
    mkdirSync(bin)
    const printArgs = join(root, 'print-args.cjs')
    writeFileSync(printArgs, 'for (const arg of process.argv.slice(2)) console.log(arg)\n')
    for (const file of fakeLaunchers('gh', process.execPath, printArgs, hostPlatform))
      writeFileSync(join(bin, file.name), file.text, { mode: file.mode })
    const env = {
      PATH: fixturePath([paths.shimsDir, bin]),
      MOLY_SESSION_ID: 's1',
      GH_TOKEN: 'dummy',
      MOLY_MERGE_POLICY: 'pr'
    }
    const gh = (args: string[]): SpawnSyncReturns<string> => {
      const command = shimCommand(hostPlatform, paths.shimsDir, 'gh', args)
      return spawnSync(command.file, command.args, { env, encoding: 'utf8' })
    }
    const merge = gh(['pr', 'merge', '1'])
    expect(merge.status).toBe(1)
    expect(merge.stderr).toContain(t('mergeGuards.prMerge', { policy: 'pr' }))
    const passed = gh(['--inspect-brk', '-e', 'x'])
    expect(passed).toMatchObject({ status: 0, stdout: '--inspect-brk\n-e\nx\n' })
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('About shows version, build date and changelog', async () => {
  await withBundle(async (app) => {
    const page = await app.firstWindow()
    const { builtAt } = await page.evaluate(() => window.moly.getAbout())
    expect(builtAt).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    const { version } = JSON.parse(readFileSync('package.json', 'utf8')) as { version: string }
    await page.getByRole('button', { name: t('settings.aboutVersion', { version }) }).click()
    await expect(
      page.getByText(t('settings.build', { version, builtAt: formatDay(builtAt) }), { exact: true })
    ).toBeVisible()
    await page.getByRole('button', { name: t('settings.openChangelog'), exact: true }).click()
    const entry = parseChangelog(readFileSync('CHANGELOG.md', 'utf8'))[0]
    const changelog = page.getByRole('region', { name: t('settings.changelog') })
    await expect(changelog).toContainText(entry.version)
    await expect(changelog).toContainText(entry.groups[0].changes[0].text)
  })
})

test('Add project handles repositories, chosen spaces and plain folders from Finder', async () => {
  await withBundle(async (app, dir) => {
    const page = await app.firstWindow()
    const sidebar = page.getByRole('navigation', { name: t('sidebar.label') })
    const dialog = page.getByRole('dialog', { name: t('sidebar.addProject') })
    const env = fixtureGitEnv(dir)
    const pick = async (folder: string): Promise<void> => {
      await stubPicker(app, folder)
      await page
        .getByRole('main')
        .getByRole('button', { name: t('board.addProjectFolder'), exact: true })
        .or(sidebar.getByRole('button', { name: t('sidebar.addProject'), exact: true }))
        .click()
      await page.getByRole('button', { name: t('project.openFolder'), exact: true }).click()
    }
    const repo = join(dir, 'fixture-repository')
    await runGit(env, dir, 'init', '-b', 'main', repo)
    await runGit(env, repo, 'commit', '--allow-empty', '-m', 'Fixture')
    await pick(repo)
    await expect(sidebar.getByText('fixture-repository', { exact: true })).toBeVisible()
    await expect(dialog).not.toBeVisible()

    await page.evaluate(async () => {
      const { spaces } = await window.moly.getState()
      await window.moly.updateSpaceIdentity(spaces[0].id, {
        ...spaces[0].identity,
        commitName: 'Space Author',
        commitEmail: 'space@users.noreply.github.com'
      })
    })
    const plain = join(dir, 'plain-folder')
    mkdirSync(plain)
    await pick(plain)
    await expect(dialog).toBeVisible()
    await expect(dialog).toContainText(t('project.createRepositoryHint'))
    await expect(dialog).toContainText('plain-folder')
    await expect(dialog.getByRole('combobox', { name: t('space.picker') })).toHaveCount(0)
    expect(existsSync(join(plain, '.git'))).toBe(false)
    await dialog.getByRole('button', { name: t('project.createRepository'), exact: true }).click()
    await expect(dialog).not.toBeVisible()
    await expect(sidebar.getByText('plain-folder', { exact: true })).toBeVisible()
    expect(await runGit(env, plain, 'rev-list', '--count', 'HEAD')).toBe('1')
    expect(await runGit(env, plain, 'ls-tree', 'HEAD')).toBe('')
    expect(await runGit(env, plain, 'show', '-s', '--format=%an <%ae>')).toBe(
      'Space Author <space@users.noreply.github.com>'
    )

    const second = await page.evaluate(() => window.moly.createSpace('Work'))
    const other = join(dir, 'work-repository')
    await runGit(env, dir, 'init', '-b', 'main', other)
    await runGit(env, other, 'commit', '--allow-empty', '-m', 'Fixture')
    await pick(other)
    await expect(dialog).toBeVisible()
    await dialog.getByRole('combobox', { name: t('space.picker') }).selectOption(second.id)
    await dialog.getByRole('button', { name: t('sidebar.addProject'), exact: true }).click()
    await expect(dialog).not.toBeVisible()
    await expect(sidebar.getByText('work-repository', { exact: true })).toBeVisible()
    const state = await page.evaluate(() => window.moly.getState())
    expect(state.projects).toHaveLength(3)
    expect(state.projects.find((project) => project.name === 'work-repository')?.spaceId).toBe(
      second.id
    )
    expect(state.projects.find((project) => project.name === 'plain-folder')?.spaceId).toBe(
      state.spaces[0].id
    )
  })
})
