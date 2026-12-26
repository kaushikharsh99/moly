import { mkdir, readdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { z } from 'zod'
import { LocalizedError } from '../../shared/localized-error'
import { writeAtomically } from '../atomic-write'
import { codeOf, unlessCode, unlinkGone } from '../errno'
import type { Session } from '../../shared/types'
import { orphanChains } from './chain'
import { STATS_FILE } from './skill-stats'
import { decisionBase, findingSchema, type ItemChecks } from './work-items'

const CHAIN = /^[\w-]+$/
const TEMPORARY = /^\.[\w-]+\.tmp$/

const fileSchema = z.object({
  items: z.record(
    z.string(),
    z.object({
      reports: z.record(
        z.string(),
        z.object({
          fresh: z.boolean(),
          confirmed: z.number().int().min(0).optional(),
          skipped: z.literal(true).optional(),
          findings: z.array(findingSchema.extend({ id: z.string() }))
        })
      ),
      decisions: z.record(
        z.string(),
        decisionBase.omit({ finding: true }).extend({
          dismissed: z.literal(true).optional(),
          carried: z.literal(true).optional()
        })
      ),
      nextFinding: z.number().int().min(1),
      counted: z.string().optional(),
      moved: z.array(z.string()).optional()
    })
  )
})

type ChecksFile = { items: Record<string, ItemChecks> }

// One file per session chain, checks/<chain>.json; every change to a chain runs after the last one.
export class ChecksFiles {
  private readonly queues = new Map<string, Promise<unknown>>()

  constructor(private readonly dir: string) {}

  read(chain: string): Promise<ChecksFile> {
    return this.queued(chain, () => this.load(chain))
  }

  // saved runs once the file holds the change, before the chain's next change starts.
  update<T>(
    chain: string,
    change: (file: ChecksFile) => { file: ChecksFile; result: T },
    saved: (result: T) => void
  ): Promise<T> {
    return this.queued(chain, async () => {
      const { file, result } = change(await this.load(chain))
      try {
        await mkdir(this.dir, { recursive: true, mode: 0o700 })
        await writeAtomically(this.path(chain), JSON.stringify(file))
      } catch (error) {
        console.error('Saving a checks file failed', error)
        throw new LocalizedError('work.saveFailed', {}, { cause: error })
      }
      saved(result)
      return result
    })
  }

  async remove(chains: string[], deleted?: () => void): Promise<void> {
    await Promise.all(
      chains.map((chain) => this.queued(chain, () => unlinkGone(this.path(chain), deleted)))
    )
  }

  // Deletes the files of chains no session continues, and leftovers of writes a crash cut short.
  async sweep(
    sessions: Pick<Session, 'id' | 'work'>[],
    deletable: (chains: string[]) => string[]
  ): Promise<void> {
    const names = await unlessCode('ENOENT', [], readdir(this.dir))
    const chains = names.flatMap((name) => {
      const chain = name.endsWith('.json') ? name.slice(0, -'.json'.length) : ''
      return name !== STATS_FILE && CHAIN.test(chain) ? [chain] : []
    })
    await this.remove(deletable(orphanChains(chains, sessions)))
    await Promise.all(
      names.filter((name) => TEMPORARY.test(name)).map((name) => unlinkGone(join(this.dir, name)))
    )
  }

  private path(chain: string): string {
    if (!CHAIN.test(chain)) throw new LocalizedError('work.badChain')
    return join(this.dir, `${chain}.json`)
  }

  private async load(chain: string): Promise<ChecksFile> {
    const file = this.path(chain)
    let text: string | null
    try {
      text = await unlessCode('ENOENT', null, readFile(file, 'utf8'))
    } catch (error) {
      throw new LocalizedError('work.loadFailed', { code: codeOf(error) }, { cause: error })
    }
    if (text === null) return { items: {} }
    try {
      return fileSchema.parse(JSON.parse(text))
    } catch (error) {
      throw new LocalizedError('work.loadFailed', { code: 'invalid' }, { cause: error })
    }
  }

  private queued<T>(chain: string, run: () => Promise<T>): Promise<T> {
    const previous = this.queues.get(chain) ?? Promise.resolve()
    const next = previous.then(run, run)
    const settled = next.catch(() => undefined)
    this.queues.set(chain, settled)
    void settled.then(() => {
      if (this.queues.get(chain) === settled) this.queues.delete(chain)
    })
    return next
  }
}
