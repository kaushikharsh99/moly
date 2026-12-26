// @ts-check
import { spawn } from 'node:child_process'
import { lstat, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createInterface } from 'node:readline'
import { redact, releaseEnv } from './mac-release-core.mjs'

const ELECTRON_BUILDER = join('node_modules', '.bin', 'electron-builder')

/**
 * A runner for the named steps of `command`: each prints its name, and the first that fails runs
 * `cleanup`, prints why with `secrets` masked and exits with code 1.
 * @param {string} command
 * @param {() => Promise<void>} [cleanup]
 */
export function stepsOf(command, cleanup = async () => {}) {
  /**
   * @template T
   * @param {string} name
   * @param {string[]} secrets masked in the failure message
   * @param {() => Promise<T>} work
   * @returns {Promise<T>}
   */
  return async function step(name, secrets, work) {
    console.log(`\n> ${name}`)
    try {
      return await work()
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      await cleanup()
      console.error(`${command} failed to ${name}: ${redact(message, secrets)}`)
      process.exit(1)
    }
  }
}

/**
 * @param {string} path
 * @returns {Promise<import('node:fs').Stats | null>} null when nothing is there; any other failure throws
 */
export function entryAt(path) {
  return lstat(path).catch((error) => {
    if (error?.code === 'ENOENT') return null
    throw error
  })
}

export async function checkNodeModules() {
  const modules = await entryAt('node_modules')
  if (!modules) throw new Error('node_modules is missing. Run `npm ci` here first.')
  // electron-builder cannot walk a linked node_modules and leaves most dependencies out of the app.
  if (modules.isSymbolicLink())
    throw new Error(
      'node_modules is a link to another folder, so the app would ship without most of its dependencies. Delete the link and run `npm ci` here first.'
    )
}

/**
 * Runs electron-builder with a build config that holds for this run only, signing from the keychain.
 * @param {(build: { mac?: object; dmg?: object; directories?: object }) => object} configOf
 *   the config to use, made from package.json's
 * @param {string[]} secrets masked in electron-builder's log
 */
export async function packageWith(configOf, secrets) {
  const manifest = JSON.parse(await readFile('package.json', 'utf8'))
  const configDir = await mkdtemp(join(tmpdir(), 'moly-package-'))
  try {
    const config = join(configDir, 'electron-builder.json')
    await writeFile(config, JSON.stringify(configOf(manifest.build)))
    const packaged = await run(
      ELECTRON_BUILDER,
      ['--mac', '--config', config, '--publish', 'never'],
      { env: releaseEnv(process.env), echo: secrets }
    )
    // Started without a terminal, codesign cannot show the keychain's prompt for the key and fails
    // with errSecInternalComponent.
    if (packaged.code !== 0)
      throw new Error(
        `electron-builder exited with code ${packaged.code}; its log is above. If codesign failed with errSecInternalComponent or waited at a keychain prompt, allow codesign to use the certificate's private key: choose Always Allow when macOS asks, or in Keychain Access open the key's Get Info > Access Control and add /usr/bin/codesign.`
      )
  } finally {
    await rm(configDir, { recursive: true, force: true })
  }
}

/**
 * Runs a command to its end. With `echo`, its output is printed line by line as it comes, with
 * those secrets masked; without, it is only returned.
 * @param {string} command
 * @param {string[]} args
 * @param {{ env?: NodeJS.ProcessEnv; echo?: string[]; cwd?: string }} [options]
 * @returns {Promise<{ code: number; stdout: string; stderr: string }>}
 */
export function run(command, args, { env = process.env, echo, cwd } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { cwd, env, stdio: ['ignore', 'pipe', 'pipe'] })
    /** @type {{ stdout: string[]; stderr: string[] }} */
    const lines = { stdout: [], stderr: [] }
    const streams = /** @type {const} */ (['stdout', 'stderr']).map(
      (stream) =>
        new Promise((done) => {
          const reader = createInterface({ input: child[stream] })
          reader.on('line', (line) => {
            lines[stream].push(line)
            if (echo) (stream === 'stdout' ? console.log : console.error)(redact(line, echo))
          })
          reader.on('close', done)
        })
    )
    child.on('error', reject)
    child.on('close', (code) => {
      void Promise.all(streams).then(() =>
        resolve({
          code: code ?? 1,
          stdout: lines.stdout.join('\n'),
          stderr: lines.stderr.join('\n')
        })
      )
    })
  })
}
