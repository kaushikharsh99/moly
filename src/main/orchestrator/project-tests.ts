import { constants, setPriority } from 'node:os'
import type { Readable } from 'node:stream'
import { t } from '../../renderer/src/strings/t'
import { OUTPUT_TAIL } from '../../shared/orchestrator/output-tail'
import type { Platform } from '../../shared/platform'
import { platform } from '../platform'
import { spawnProcess, type ChildProcessByStdio } from '../process/spawn'
import { stopProcessTree } from '../process/stop-tree'
import { readInWorktree } from '../worktree-fs'
import { commandEnv } from './command-shell'
import { detectedTaskTestCommands } from './test-command'

export interface TestRun {
  passed: boolean
  // null when the run was stopped before it exited.
  code: number | null
  // The tail of stdout and stderr together.
  output: string
}

// How a step's run ended, as far as telling a finished run from one cut short.
export type StepEnd = Pick<TestRun, 'passed' | 'code'>

export const FULL_RUN_OUTPUT_TAIL = 100_000
const TEST_TIMEOUT_MS = 30 * 60_000
const NICE = ['/usr/bin/nice', '-n', '10']

export interface ProjectTestsDeps {
  platform: Platform
  spawn: (
    command: string,
    args: readonly string[],
    options: {
      cwd: string
      env: NodeJS.ProcessEnv
      detached: boolean
      stdio: ['ignore', 'pipe', 'pipe']
    }
  ) => ChildProcessByStdio<null, Readable, Readable>
  stop: typeof stopProcessTree
  setPriority: typeof setPriority
}

const defaults: ProjectTestsDeps = {
  platform,
  spawn: (command, args, options) => spawnProcess(command, args, options),
  stop: stopProcessTree,
  setPriority
}

// The run's whole tree is stopped however it ends, so whatever the tests start goes with it.
export function runProjectTests(
  command: string[],
  o: {
    cwd: string
    env: NodeJS.ProcessEnv
    signal: AbortSignal
    timeoutMs?: number
    tailChars?: number
    // Each line of stdout and stderr as it ends; a line left open when the run closes comes last.
    onLine?: (line: string) => void
    // Task checks and full runs use below-normal process priority.
    lowPriority?: boolean
  },
  deps: ProjectTestsDeps = defaults
): Promise<TestRun> {
  const timeoutMs = o.timeoutMs ?? TEST_TIMEOUT_MS
  const tailChars = o.tailChars ?? OUTPUT_TAIL
  const lowered = o.lowPriority === true
  return new Promise((resolve, reject) => {
    const [bin, ...args] = lowered && deps.platform === 'mac' ? [...NICE, ...command] : command
    const child = deps.spawn(bin, args, {
      cwd: o.cwd,
      env: commandEnv(o.env, deps.platform),
      detached: true,
      stdio: ['ignore', 'pipe', 'pipe']
    })
    // Windows hands a below-normal class down to the processes the child starts.
    if (lowered && deps.platform === 'windows' && child.pid !== undefined) {
      try {
        deps.setPriority(child.pid, constants.priority.PRIORITY_BELOW_NORMAL)
      } catch (error) {
        console.error("Lowering the project command's priority failed", error)
      }
    }
    let output = ''
    const lines = o.onLine && { stdout: lineSplitter(o.onLine), stderr: lineSplitter(o.onLine) }
    const kept = (chunk: string): void => {
      output += chunk
      if (output.length > 2 * tailChars) output = output.slice(-tailChars)
    }
    const onData =
      (split?: LineSplitter) =>
      (chunk: string): void => {
        kept(chunk)
        split?.push(chunk)
      }
    const onStdout = onData(lines?.stdout)
    const onStderr = onData(lines?.stderr)
    const settle = (finish: () => void): void => {
      clearTimeout(deadline)
      o.signal.removeEventListener('abort', onAbort)
      child.off('error', onError).off('close', onClose)
      child.stdout.off('data', onStdout).destroy()
      child.stderr.off('data', onStderr).destroy()
      // The caller may remove the folder or start another run in it next.
      void deps
        .stop(child)
        .catch((error: unknown) => console.error("Stopping the project's tests failed", error))
        .then(finish)
    }
    const onError = (error: Error): void => settle(() => reject(error))
    const onClose = (code: number | null): void => {
      lines?.stdout.end()
      lines?.stderr.end()
      settle(() => resolve({ passed: code === 0, code, output: output.slice(-tailChars) }))
    }
    const onAbort = (): void => settle(() => reject(o.signal.reason))
    const deadline = setTimeout(
      () =>
        settle(() =>
          resolve({
            passed: false,
            code: null,
            output: t('orchestrator.testsTimedOut', { minutes: Math.floor(timeoutMs / 60_000) })
          })
        ),
      timeoutMs
    )
    child.stdout.setEncoding('utf8').on('data', onStdout)
    child.stderr.setEncoding('utf8').on('data', onStderr)
    child.once('error', onError)
    child.once('close', onClose)
    if (o.signal.aborted) onAbort()
    else o.signal.addEventListener('abort', onAbort, { once: true })
  })
}

// Each stream is split on its own, so a line stderr writes never breaks one stdout is writing.
interface LineSplitter {
  push(chunk: string): void
  end(): void
}

function lineSplitter(onLine: (line: string) => void): LineSplitter {
  let rest = ''
  return {
    push(chunk) {
      const lines = (rest + chunk).split('\n')
      rest = lines.pop() ?? ''
      lines.forEach(onLine)
    },
    end() {
      if (rest) onLine(rest)
      rest = ''
    }
  }
}

export async function readTaskTestCommands(repoPath: string): Promise<string[]> {
  const [packageJson, goMod] = await Promise.all([
    readInWorktree(repoPath, 'package.json'),
    readInWorktree(repoPath, 'go.mod')
  ])
  return detectedTaskTestCommands(packageJson?.toString('utf8') ?? null, goMod !== null)
}
