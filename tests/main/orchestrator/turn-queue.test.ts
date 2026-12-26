import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { TurnQueue } from '../../../src/main/orchestrator/turn-queue'

const MINUTE_MS = 60_000

function held(): { work: () => Promise<void>; finish: () => void } {
  let finish = (): void => {}
  const ended = new Promise<void>((resolve) => (finish = resolve))
  return { work: () => ended, finish }
}

describe('the orchestrator turn queue', () => {
  let lines: string[]
  let turns: TurnQueue

  beforeEach(() => {
    vi.useFakeTimers()
    lines = []
    turns = new TurnQueue((line) => lines.push(line))
  })

  afterEach(() => vi.useRealTimers())

  it('logs a job that holds the turn for 2 minutes, once', async () => {
    const job = held()
    const done = turns.run('start-queued', 'project-1', job.work)
    await vi.advanceTimersByTimeAsync(2 * MINUTE_MS - 1)
    expect(lines).toEqual([])
    await vi.advanceTimersByTimeAsync(20 * MINUTE_MS)
    expect(lines).toEqual([
      'Orchestrator job start-queued of project project-1 has held the turn for 2 minutes'
    ])
    job.finish()
    await done
  })

  it('counts only the time a job holds the turn, not its wait for it', async () => {
    const first = held()
    const second = held()
    const done = [
      turns.run('accept', 'project-1', first.work),
      turns.run('start-queued', 'project-2', second.work)
    ]
    await vi.advanceTimersByTimeAsync(1.5 * MINUTE_MS)
    first.finish()
    await vi.advanceTimersByTimeAsync(1.5 * MINUTE_MS)
    second.finish()
    await Promise.all(done)
    expect(lines).toEqual([])
    expect(vi.getTimerCount()).toBe(0)
  })

  it('goes on after a job fails, and leaves no timer behind', async () => {
    const failed = turns.run('accept', 'project-1', () => Promise.reject(new Error('refused')))
    const next = turns.run('accept', 'project-1', () => Promise.resolve('accepted'))
    await expect(failed).rejects.toThrow('refused')
    await expect(next).resolves.toBe('accepted')
    expect(vi.getTimerCount()).toBe(0)
  })
})
