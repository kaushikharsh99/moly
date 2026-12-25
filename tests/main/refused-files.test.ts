import { beforeEach, describe, expect, it, vi } from 'vitest'
import { leadToRefused } from '../../src/main/agents/refused-files'
import type { IsolationTarget } from '../../src/shared/isolation'

const { opens, lookedUp } = vi.hoisted(() => ({
  opens: new Map<string, string>(),
  lookedUp: [] as string[]
}))
vi.mock('../../src/main/platform', () => ({ platform: 'windows' }))
vi.mock('../../src/main/path-check', () => ({
  realPathOf: (path: string) => {
    lookedUp.push(path)
    return Promise.resolve(opens.get(path) ?? null)
  }
}))

const refused: IsolationTarget[] = [
  { kind: 'file', path: 'C:\\Users\\Test User\\.codex\\auth.json' },
  { kind: 'folder', path: 'C:\\stored\\codex-foreign' }
]

beforeEach(() => {
  opens.clear()
  lookedUp.length = 0
})

describe('leadToRefused on Windows', () => {
  it('finds a refused file behind a short name and a link, and lets a project file through', async () => {
    opens.set('C:\\Users\\TESTUS~1\\.codex\\auth.json', 'C:\\Users\\Test User\\.codex\\auth.json')
    opens.set('C:\\work\\tree\\link\\auth.json', 'C:\\stored\\codex-foreign\\auth.json')
    expect(await leadToRefused(['C:\\Users\\TESTUS~1\\.codex\\auth.json'], refused)).toBe(true)
    expect(await leadToRefused(['C:\\work\\tree\\link\\auth.json'], refused)).toBe(true)
    expect(await leadToRefused(['C:\\work\\tree\\src\\index.ts'], refused)).toBe(false)
  })

  it('compares with where the refused folder itself leads', async () => {
    opens.set('C:\\stored\\codex-foreign', 'D:\\stored\\codex-foreign')
    opens.set('C:\\work\\tree\\link\\auth.json', 'D:\\stored\\codex-foreign\\auth.json')
    expect(await leadToRefused(['C:\\work\\tree\\link\\auth.json'], refused)).toBe(true)
  })

  it('never looks up a network path', async () => {
    expect(await leadToRefused(['\\\\server\\share\\index.ts'], refused)).toBe(false)
    expect(lookedUp).not.toContain('\\\\server\\share\\index.ts')
  })
})
