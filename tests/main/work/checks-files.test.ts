import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { ChecksFiles } from '../../../src/main/work/checks-files'
import { emptyChecks } from '../../../src/main/work/work-items'
import { en } from '../../../src/renderer/src/strings/en'
import { sessionOf } from '../../fixtures/session'

let dir: string
let files: ChecksFiles

beforeEach(async () => {
  dir = join(await mkdtemp(join(tmpdir(), 'moly-checks-')), 'checks')
  files = new ChecksFiles(dir)
})
afterEach(async () => {
  await rm(join(dir, '..'), { recursive: true, force: true })
})

const put = (chain: string, item = 'W1'): Promise<void> =>
  files.update(
    chain,
    (file) => ({ file: { items: { ...file.items, [item]: emptyChecks() } }, result: undefined }),
    () => {}
  )

describe('ChecksFiles', () => {
  it('reads an empty file for a new chain and writes changes in order', async () => {
    expect(await files.read('a')).toEqual({ items: {} })
    await Promise.all([put('a', 'W1'), put('a', 'W2')])
    expect(Object.keys((await files.read('a')).items)).toEqual(['W1', 'W2'])
    expect(JSON.parse(await readFile(join(dir, 'a.json'), 'utf8')).items.W2).toEqual(emptyChecks())
  })

  it('keeps a dismissed decision when the file is read back', async () => {
    const decisions = {
      F1: { outcome: 'rejected' as const, reason: 'Not yet', dismissed: true as const }
    }
    await files.update(
      'a',
      () => ({
        file: { items: { W1: { ...emptyChecks(), decisions } } },
        result: undefined
      }),
      () => {}
    )
    expect((await files.read('a')).items.W1.decisions).toEqual(decisions)
  })

  it('writes nothing when a change is refused', async () => {
    await expect(
      files.update(
        'a',
        () => {
          throw new Error('refused')
        },
        () => {}
      )
    ).rejects.toThrow('refused')
    expect(await readdir(join(dir, '..'))).toEqual([])
  })

  it('refuses a file it cannot read with a clear message', async () => {
    await mkdir(dir, { recursive: true })
    await writeFile(join(dir, 'a.json'), '{"items":{"W1":{}}}')
    await expect(files.read('a')).rejects.toThrow(
      'Could not read the checks of this session (invalid).'
    )
  })

  it('refuses a chain id that is no file name with its own message', async () => {
    await expect(put('../a')).rejects.toThrow(en.work.badChain)
  })

  it('removes chain files, counting deletions', async () => {
    await put('a')
    let deleted = 0
    await files.remove(['a', 'missing'], () => deleted++)
    expect(deleted).toBe(1)
    expect(await readdir(dir)).toEqual([])
  })

  it('leaves the skill totals when a deleted session frees its chain', async () => {
    await put('a')
    await writeFile(join(dir, 'stats.json'), '{"days":{}}')
    await files.remove(['a'], () => {})
    expect(await readdir(dir)).toEqual(['stats.json'])
  })

  it('sweeps files whose whole chain is gone and leftovers of cut writes, and leaves the skill totals', async () => {
    await put('a')
    await put('b')
    await put('gone')
    await writeFile(join(dir, '.0b6f.tmp'), '')
    await writeFile(join(dir, 'notes.txt'), '')
    await writeFile(join(dir, 'stats.json'), '{"days":{}}')
    await files.sweep(
      [sessionOf('b2', { work: { chain: 'b', items: [], unchecked: [] } }), sessionOf('a')],
      (names) => names
    )
    expect((await readdir(dir)).sort()).toEqual(['a.json', 'b.json', 'notes.txt', 'stats.json'])
  })
})
