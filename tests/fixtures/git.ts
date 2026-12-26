import { execFile } from 'node:child_process'
import { join, resolve } from 'node:path'
import { promisify } from 'node:util'
import { homeEnv } from '../../src/main/env/home-env'
import { hostPlatform, keptSystemEnv } from '../test-home'
import { fakeBin } from './fake-launchers'
import { pathOf } from './platform'

export const exec = promisify(execFile)

// Git that reads no system or user config and never prompts.
export function fixtureGitEnv(home: string): NodeJS.ProcessEnv {
  return {
    ...keptSystemEnv(process.env, hostPlatform),
    ...homeEnv(home, hostPlatform),
    GIT_CONFIG_NOSYSTEM: '1',
    // Git for Windows opens this name, but not Node's devNull there.
    GIT_CONFIG_GLOBAL: '/dev/null',
    GIT_TERMINAL_PROMPT: '0',
    GIT_AUTHOR_NAME: 'Fixture',
    GIT_AUTHOR_EMAIL: 'fixture@users.noreply.github.com',
    GIT_COMMITTER_NAME: 'Fixture',
    GIT_COMMITTER_EMAIL: 'fixture@users.noreply.github.com'
  }
}

export async function runGit(
  env: NodeJS.ProcessEnv,
  cwd: string,
  ...args: string[]
): Promise<string> {
  return (await exec('git', args, { cwd, env })).stdout.trim()
}

export function gitConfigEntries(env: NodeJS.ProcessEnv): (string | undefined)[][] {
  return Array.from({ length: Number(env['GIT_CONFIG_COUNT']) }, (_, i) => [
    env[`GIT_CONFIG_KEY_${i}`],
    env[`GIT_CONFIG_VALUE_${i}`]
  ])
}

// Git whose output ends every line in \r\n, as tools on Windows may. Only the env returned uses it;
// the PATH entry it adds comes first.
export async function crlfGitEnv(env: NodeJS.ProcessEnv, dir: string): Promise<NodeJS.ProcessEnv> {
  const bin = await fakeBin(join(dir, 'crlf-git'), { git: resolve('tests/fixtures/crlf-git.mjs') })
  return { ...env, PATH: pathOf(bin, env['PATH'] ?? '') }
}
