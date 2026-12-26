import { afterEach, beforeEach, expect, it, vi, type Mock } from 'vitest'
import { mkdtemp, mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { MediaStore } from '../../src/main/higgsfield/media-store'
import { MEDIA_LIMITS, mediaFileName } from '../../src/main/higgsfield/media'
import type { HiggsfieldMedia, MediaKind } from '../../src/shared/higgsfield'

const video: HiggsfieldMedia = { kind: 'video', url: 'https://cdn.higgsfield.ai/clip.mp4' }
const audio: HiggsfieldMedia = { kind: 'audio', url: 'https://cdn.higgsfield.ai/voice.mp3' }
const image: HiggsfieldMedia = { kind: 'image', url: 'https://cdn.higgsfield.ai/still.png' }
const media: Record<MediaKind, HiggsfieldMedia> = { image, video, audio }
const bytes = new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9, 10])

let root: string
let sessions: Set<string>
beforeEach(async () => {
  root = join(await mkdtemp(join(tmpdir(), 'moly-media-')), 'media')
  sessions = new Set(['s1', 's2'])
})
afterEach(async () => {
  vi.useRealTimers()
  await rm(join(root, '..'), { recursive: true, force: true })
})

function store(fetchImpl: typeof fetch): MediaStore {
  return new MediaStore({ root, fetchImpl, sessionExists: (id) => sessions.has(id) })
}

const serving = (body: Uint8Array = bytes, init?: ResponseInit): Mock<typeof fetch> =>
  vi.fn<typeof fetch>().mockImplementation(async () => new Response(new Uint8Array(body), init))

// A download that never answers until it is aborted; started settles once it is asked for.
function stalling(): { stalled: typeof fetch; started: Promise<void> } {
  let begin = (): void => {}
  const started = new Promise<void>((resolve) => (begin = resolve))
  const stalled: typeof fetch = (_url, init) =>
    new Promise((_resolve, reject) => {
      begin()
      init?.signal?.addEventListener('abort', () => reject(new Error('aborted')), { once: true })
    })
  return { stalled, started }
}

async function kept(sessionId = 's1'): Promise<string[]> {
  return readdir(join(root, sessionId)).catch(() => [])
}

it('keeps a finished video in its session folder and answers from it again', async () => {
  const fetchImpl = serving()
  const media = store(fetchImpl)
  const [first, second] = await Promise.all([media.load('s1', video), media.load('s1', video)])
  const file = mediaFileName(video)
  expect(first).toEqual({ src: `moly-media://media/s1/${file}` })
  expect(second).toEqual(first)
  expect(await media.load('s1', video)).toEqual(first)
  expect(fetchImpl).toHaveBeenCalledExactlyOnceWith(
    video.url,
    expect.objectContaining({ redirect: 'manual' })
  )
  expect(new Uint8Array(await readFile(join(root, 's1', file)))).toEqual(bytes)
})

it('replaces a part a quit or a crash left behind', async () => {
  const file = mediaFileName(video)
  await mkdir(join(root, 's1'), { recursive: true })
  await writeFile(join(root, 's1', `${file}.part`), new Uint8Array([9]))
  expect(await store(serving()).load('s1', video)).toEqual({
    src: `moly-media://media/s1/${file}`
  })
  expect(await kept()).toEqual([file])
  expect(new Uint8Array(await readFile(join(root, 's1', file)))).toEqual(bytes)
})

it.each(['image', 'video', 'audio'] as const)('refuses a redirected %s', async (kind) => {
  const fetchImpl = serving(new Uint8Array(), {
    status: 302,
    headers: { Location: 'https://foreign.test/a' }
  })
  expect(await store(fetchImpl).load('s1', media[kind])).toEqual({ failure: 'refused' })
  expect(fetchImpl).toHaveBeenCalledTimes(1)
  expect(await kept()).toEqual([])
})

it.each(['image', 'video', 'audio'] as const)(
  'stops an oversized %s by its length or its stream and keeps nothing',
  async (kind) => {
    const limit = MEDIA_LIMITS[kind].bytes
    const declared = serving(bytes, { headers: { 'Content-Length': String(limit + 1) } })
    expect(await store(declared).load('s1', media[kind])).toEqual({ failure: 'tooLarge' })
    const streamed = vi.fn<typeof fetch>().mockImplementation(
      async () =>
        new Response(
          new ReadableStream<Uint8Array>({
            start(controller) {
              controller.enqueue(new Uint8Array(limit))
              controller.enqueue(new Uint8Array(1))
              controller.close()
            }
          })
        )
    )
    expect(await store(streamed).load('s1', media[kind])).toEqual({ failure: 'tooLarge' })
    expect(await kept()).toEqual([])
  }
)

it.each(['image', 'video', 'audio'] as const)(
  'reports a %s that fails to download',
  async (kind) => {
    const missing = serving(bytes, { status: 404 })
    expect(await store(missing).load('s1', media[kind])).toEqual({ failure: 'failed' })
    const offline = vi.fn<typeof fetch>().mockRejectedValue(new Error('offline'))
    expect(await store(offline).load('s1', media[kind])).toEqual({ failure: 'failed' })
    expect(await kept()).toEqual([])
  }
)

it('gives up on a stalled download at its time limit and clears its timer', async () => {
  vi.useFakeTimers()
  const { stalled, started } = stalling()
  const pending = store(stalled).load('s1', video)
  await started
  await vi.advanceTimersByTimeAsync(MEDIA_LIMITS.video.timeoutMs - 1)
  expect(vi.getTimerCount()).toBe(1)
  await vi.advanceTimersByTimeAsync(MEDIA_LIMITS.video.timeoutMs)
  expect(await pending).toEqual({ failure: 'failed' })
  expect(vi.getTimerCount()).toBe(0)
})

it('loads nothing for a session that does not exist', async () => {
  const fetchImpl = serving()
  expect(await store(fetchImpl).load('gone', video)).toEqual({ failure: 'failed' })
  expect(await store(fetchImpl).load('../s1', video)).toEqual({ failure: 'failed' })
  expect(fetchImpl).not.toHaveBeenCalled()
})

it('cancels a download and removes the media when its session goes', async () => {
  const { stalled, started } = stalling()
  const fetchImpl = vi
    .fn<typeof fetch>()
    .mockImplementation(async (url, init) =>
      String(url) === audio.url ? new Response(new Uint8Array(bytes)) : stalled(url, init)
    )
  const media = store(fetchImpl)
  await media.load('s1', audio)
  await media.load('s2', audio)
  const pending = media.load('s1', video)
  await started
  await media.forget(new Set(['s1']))
  expect(await pending).toEqual({ failure: 'failed' })
  expect(await readdir(root)).toEqual(['s2'])
})

it('sweeps the media of sessions that no longer exist', async () => {
  await mkdir(join(root, 's1'), { recursive: true })
  await mkdir(join(root, 'old'), { recursive: true })
  await writeFile(join(root, 'old', mediaFileName(video)), bytes)
  await store(serving()).sweep(sessions, (names) => names)
  expect(await readdir(root)).toEqual(['s1'])
})

it('serves a kept file whole or by the range a player asks for', async () => {
  const media = store(serving())
  const loaded = await media.load('s1', video)
  if (!('src' in loaded)) throw new Error('expected a kept file')
  const whole = await media.serve(new Request(loaded.src))
  expect(whole.status).toBe(200)
  expect(whole.headers.get('Content-Type')).toBe('video/mp4')
  expect(whole.headers.get('Accept-Ranges')).toBe('bytes')
  expect(new Uint8Array(await whole.arrayBuffer())).toEqual(bytes)
  const part = await media.serve(new Request(loaded.src, { headers: { Range: 'bytes=2-4' } }))
  expect(part.status).toBe(206)
  expect(part.headers.get('Content-Range')).toBe('bytes 2-4/10')
  expect(new Uint8Array(await part.arrayBuffer())).toEqual(new Uint8Array([3, 4, 5]))
  const beyond = await media.serve(new Request(loaded.src, { headers: { Range: 'bytes=10-' } }))
  expect(beyond.status).toBe(416)
  for (const address of [
    `moly-media://media/s2/${mediaFileName(video)}`,
    'moly-media://media/s1/state.json'
  ])
    expect((await media.serve(new Request(address))).status).toBe(404)
})
