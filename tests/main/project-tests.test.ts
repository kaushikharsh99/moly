import { EventEmitter } from 'node:events'
import { constants } from 'node:os'
import { PassThrough, type Readable } from 'node:stream'
import { describe, expect, it, vi } from 'vitest'
import {
  runProjectTests,
  type ProjectTestsDeps,
  type TestRun
} from '../../src/main/orchestrator/project-tests'
import type { ChildProcessByStdio } from '../../src/main/process/spawn'
import type { Platform } from '../../src/shared/platform'
import { t } from '../../src/renderer/src/strings/t'

const node = (script: string): string[] => [process.execPath, '-e', script]
const run = (
  script: string,
  o: { signal?: AbortSignal; timeoutMs?: number } = {}
): Promise<TestRun> =>
  runProjectTests(node(script), {
    cwd: process.cwd(),
    env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' },
    signal: o.signal ?? new AbortController().signal,
    timeoutMs: o.timeoutMs
  })

it('passes when the command exits 0 and keeps what it printed', async () => {
  expect(await run("console.log('12 passed')")).toEqual({
    passed: true,
    code: 0,
    output: '12 passed\n'
  })
})

it('fails on any other exit, with stdout and stderr together', async () => {
  const result = await run("console.log('ran'); console.error('1 failed'); process.exit(3)")
  expect(result.passed).toBe(false)
  expect(result.code).toBe(3)
  expect(result.output).toContain('ran')
  expect(result.output).toContain('1 failed')
})

it('keeps only the tail of a long output', async () => {
  const { output } = await run("process.stdout.write('a'.repeat(100000) + 'END')")
  expect(output.length).toBeLessThanOrEqual(4000)
  expect(output.endsWith('END')).toBe(true)
})

it('stops a run that takes too long and says so', async () => {
  const result = await run('setInterval(() => {}, 1000)', { timeoutMs: 100 })
  expect(result).toEqual({
    passed: false,
    code: null,
    output: t('orchestrator.testsTimedOut', { minutes: 0 })
  })
})

it('stops the run when it is aborted', async () => {
  const controller = new AbortController()
  const running = run("console.log('started'); setInterval(() => {}, 1000)", {
    signal: controller.signal
  })
  controller.abort(new Error('quitting'))
  await expect(running).rejects.toThrow('quitting')
})

it('rejects when the command cannot start', async () => {
  await expect(
    runProjectTests(['/no/such/test-runner'], {
      cwd: process.cwd(),
      env: process.env,
      signal: new AbortController().signal
    })
  ).rejects.toThrow('ENOENT')
})

it('hands on each line of stdout and stderr apart, the last one even without a newline', async () => {
  const lines: string[] = []
  await runProjectTests(
    node(
      "process.stdout.write('one\\ntw'); process.stderr.write('err\\n'); setTimeout(() => process.stdout.write('o\\nlast'), 20)"
    ),
    {
      cwd: process.cwd(),
      env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' },
      signal: new AbortController().signal,
      onLine: (line) => lines.push(line)
    }
  )
  expect(lines).toEqual(['one', 'err', 'two', 'last'])
})

describe('with a fake process', () => {
  interface Spawned {
    bin: string
    args: readonly string[]
    env: NodeJS.ProcessEnv
  }

  interface Fake {
    child: ChildProcessByStdio<null, Readable, Readable>
    deps: ProjectTestsDeps
    spawned: Spawned[]
  }

  function fake(platform: Platform, setPriority: ProjectTestsDeps['setPriority'] = vi.fn()): Fake {
    const spawned: Spawned[] = []
    const child = Object.assign(new EventEmitter(), {
      pid: 4242,
      stdout: new PassThrough(),
      stderr: new PassThrough()
    }) as unknown as ChildProcessByStdio<null, Readable, Readable>
    const deps: ProjectTestsDeps = {
      platform,
      spawn: (bin, args, options) => {
        spawned.push({ bin, args, env: options.env })
        return child
      },
      stop: vi.fn(async () => {}),
      setPriority
    }
    return { child, deps, spawned }
  }

  const start = (
    deps: ProjectTestsDeps,
    o: { lowPriority?: boolean; signal?: AbortSignal; timeoutMs?: number } = {}
  ): Promise<TestRun> =>
    runProjectTests(
      ['npm', 'test'],
      {
        cwd: '/repo',
        env: { A: '1' },
        signal: o.signal ?? new AbortController().signal,
        timeoutMs: o.timeoutMs,
        lowPriority: o.lowPriority
      },
      deps
    )

  it('lowers a Windows run through its priority class, not nice', async () => {
    const { child, deps, spawned } = fake('windows')
    const running = start(deps, { lowPriority: true })
    child.emit('close', 0)
    await running
    expect(spawned).toEqual([{ bin: 'npm', args: ['test'], env: { A: '1', CHERE_INVOKING: '1' } }])
    expect(deps.setPriority).toHaveBeenCalledOnce()
    expect(deps.setPriority).toHaveBeenCalledWith(4242, constants.priority.PRIORITY_BELOW_NORMAL)
  })

  it('goes on at normal priority when Windows refuses to lower it', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { child, deps } = fake('windows', () => {
      throw new Error('denied')
    })
    const running = start(deps, { lowPriority: true })
    child.emit('close', 0)
    expect(await running).toMatchObject({ passed: true })
    expect(error).toHaveBeenCalledOnce()
    error.mockRestore()
  })

  it('lowers a macOS run through nice, as before', async () => {
    const { child, deps, spawned } = fake('mac')
    const running = start(deps, { lowPriority: true })
    child.emit('close', 0)
    await running
    expect(spawned).toEqual([
      { bin: '/usr/bin/nice', args: ['-n', '10', 'npm', 'test'], env: { A: '1' } }
    ])
    expect(deps.setPriority).not.toHaveBeenCalled()
  })

  it('stops the tree once when the run closes', async () => {
    const { child, deps } = fake('mac')
    const running = start(deps)
    child.emit('close', 1)
    await running
    expect(deps.stop).toHaveBeenCalledOnce()
    expect(deps.stop).toHaveBeenCalledWith(child)
  })

  it('stops the tree once when the run is aborted', async () => {
    const { child, deps } = fake('mac')
    const controller = new AbortController()
    const running = start(deps, { signal: controller.signal })
    controller.abort(new Error('quitting'))
    await expect(running).rejects.toThrow('quitting')
    child.emit('close', null)
    expect(deps.stop).toHaveBeenCalledOnce()
    expect(deps.stop).toHaveBeenCalledWith(child)
  })

  it('settles an aborted run only after its tree has stopped', async () => {
    const { deps } = fake('mac')
    let stopped = (): void => {}
    deps.stop = () => new Promise((resolve) => (stopped = resolve))
    const controller = new AbortController()
    const settled = vi.fn()
    const running = start(deps, { signal: controller.signal }).catch(settled)
    controller.abort(new Error('quitting'))
    await new Promise(setImmediate)
    expect(settled).not.toHaveBeenCalled()
    stopped()
    await running
    expect(settled).toHaveBeenCalledWith(new Error('quitting'))
  })

  it('stops the tree once when the run takes too long', async () => {
    vi.useFakeTimers()
    try {
      const { child, deps } = fake('mac')
      const running = start(deps, { timeoutMs: 1000 })
      await vi.advanceTimersByTimeAsync(1000)
      expect(await running).toMatchObject({ passed: false, code: null })
      child.emit('close', null)
      expect(deps.stop).toHaveBeenCalledOnce()
      expect(deps.stop).toHaveBeenCalledWith(child)
    } finally {
      vi.useRealTimers()
    }
  })
})
