import { createReadStream } from 'node:fs'
import { lstat, mkdir, open, readdir, rm, unlink } from 'node:fs/promises'
import { join } from 'node:path'
import { Readable } from 'node:stream'
import type { HiggsfieldMedia, MediaLoad } from '../../shared/higgsfield'
import { renameHeld } from '../busy-file'
import { hasCode } from '../errno'
import { DownloadRefused, boundedDownload } from './download'
import {
  MEDIA_BUDGET_BYTES,
  MEDIA_LIMITS,
  byteRange,
  isMediaSessionId,
  mediaAddress,
  mediaContentType,
  mediaFileName,
  mediaToEvict,
  parseMediaAddress,
  type StoredMedia
} from './media'

const PART = '.part'

// Generated media the chat shows, kept per session under Moly's user data.
export class MediaStore {
  private readonly loads = new Map<
    string,
    { sessionId: string; controller: AbortController; promise: Promise<MediaLoad> }
  >()

  constructor(
    private readonly deps: {
      root: string
      fetchImpl?: typeof fetch
      sessionExists: (id: string) => boolean
    }
  ) {}

  load(sessionId: string, media: HiggsfieldMedia): Promise<MediaLoad> {
    if (!this.deps.sessionExists(sessionId)) return Promise.resolve({ failure: 'failed' })
    const key = `${sessionId}\0${media.url}`
    const running = this.loads.get(key)
    if (running) return running.promise
    const controller = new AbortController()
    const promise = this.keep(sessionId, media, controller.signal).finally(() => {
      if (this.loads.get(key)?.promise === promise) this.loads.delete(key)
    })
    this.loads.set(key, { sessionId, controller, promise })
    return promise
  }

  private async keep(
    sessionId: string,
    media: HiggsfieldMedia,
    signal: AbortSignal
  ): Promise<MediaLoad> {
    const dir = join(this.deps.root, sessionId)
    const file = mediaFileName(media)
    const path = join(dir, file)
    const src = mediaAddress(sessionId, file)
    try {
      if ((await lstat(path)).isFile()) return { src }
    } catch (error) {
      if (!hasCode(error, 'ENOENT')) return { failure: 'failed' }
    }
    const part = `${path}${PART}`
    try {
      await mkdir(dir, { recursive: true, mode: 0o700 })
      await this.download(media, part, signal)
      signal.throwIfAborted()
      await renameHeld(part, path)
    } catch (error) {
      await rm(part, { force: true })
      return { failure: error instanceof DownloadRefused ? error.failure : 'failed' }
    }
    await this.evict(path)
    return { src }
  }

  // A part left by a crash or a quit mid-download is stale, never another load's.
  private async download(media: HiggsfieldMedia, part: string, signal: AbortSignal): Promise<void> {
    await rm(part, { force: true })
    const handle = await open(part, 'wx', 0o600)
    const chunks = boundedDownload(
      media.url,
      MEDIA_LIMITS[media.kind],
      this.deps.fetchImpl ?? fetch,
      signal
    )
    try {
      for await (const chunk of chunks) await handle.write(chunk)
    } finally {
      await handle.close()
    }
  }

  private async evict(keep: string): Promise<void> {
    try {
      const files: StoredMedia[] = []
      for (const session of await readdir(this.deps.root)) {
        const dir = join(this.deps.root, session)
        if (!(await lstat(dir)).isDirectory()) continue
        for (const name of await readdir(dir)) {
          if (name.endsWith(PART)) continue
          const path = join(dir, name)
          const stat = await lstat(path)
          if (stat.isFile()) files.push({ path, size: stat.size, modifiedMs: stat.mtimeMs })
        }
      }
      const evicted = mediaToEvict(files, MEDIA_BUDGET_BYTES, keep)
      await Promise.all(
        evicted.map((path) =>
          unlink(path).catch((error: unknown) => {
            if (!hasCode(error, 'ENOENT')) console.error('Could not remove kept media', error)
          })
        )
      )
    } catch (error) {
      console.error('Could not trim kept media', error)
    }
  }

  async forget(ids: ReadonlySet<string>): Promise<void> {
    const stopped: Promise<MediaLoad>[] = []
    for (const load of this.loads.values()) {
      if (!ids.has(load.sessionId)) continue
      load.controller.abort()
      stopped.push(load.promise)
    }
    await Promise.allSettled(stopped)
    await Promise.all(
      [...ids]
        .filter(isMediaSessionId)
        .map((id) =>
          rm(join(this.deps.root, id), { recursive: true, force: true }).catch((error: unknown) =>
            console.error('Could not remove kept media', error)
          )
        )
    )
  }

  // Media of sessions removed while Moly was not running.
  async sweep(
    sessionIds: ReadonlySet<string>,
    deletable: (dirs: string[]) => string[]
  ): Promise<void> {
    let dirs: string[] = []
    try {
      dirs = await readdir(this.deps.root)
    } catch (error) {
      if (!hasCode(error, 'ENOENT')) {
        console.error('Could not read kept media', error)
        return
      }
    }
    await this.forget(new Set(deletable(dirs.filter((dir) => !sessionIds.has(dir)))))
  }

  async serve(request: Request): Promise<Response> {
    const address = parseMediaAddress(request.url)
    const type = address && mediaContentType(address.file)
    if (!address || !type) return new Response(null, { status: 404 })
    const path = join(this.deps.root, address.sessionId, address.file)
    let size: number
    try {
      const stat = await lstat(path)
      if (!stat.isFile()) return new Response(null, { status: 404 })
      size = stat.size
    } catch {
      return new Response(null, { status: 404 })
    }
    const range = byteRange(request.headers.get('Range'), size)
    if (range === 'unsatisfiable')
      return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${size}` } })
    const { start, end } = range ?? { start: 0, end: size - 1 }
    const body =
      size === 0
        ? null
        : (Readable.toWeb(createReadStream(path, { start, end })) as ReadableStream<Uint8Array>)
    return new Response(body, {
      status: range ? 206 : 200,
      headers: {
        'Content-Type': type,
        'Content-Length': String(size === 0 ? 0 : end - start + 1),
        'Accept-Ranges': 'bytes',
        ...(range ? { 'Content-Range': `bytes ${start}-${end}/${size}` } : {})
      }
    })
  }

  dispose(): void {
    for (const load of this.loads.values()) load.controller.abort()
  }
}
