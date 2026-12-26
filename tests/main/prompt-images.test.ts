import * as fs from 'node:fs'
import * as asyncFs from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import {
  PromptImageStash,
  decodeImage,
  linkedImage,
  promptBlocks,
  requestFits
} from '../../src/main/agents/prompt-images'
import {
  base64Bytes,
  fromDataUrl,
  imageTypeOf,
  MAX_IMAGE_BYTES,
  messageImagesFit,
  toDataUrl
} from '../../src/shared/prompt-images'
import type { AppState, PromptImage, StoredImage } from '../../src/shared/types'
import { defaultState, StateStore } from '../../src/main/store'
import { t } from '../../src/renderer/src/strings/t'
import { solidPng } from '../fixtures/png'
import { onMac } from '../fixtures/platform'
import { expectMode, linkFolder } from '../fixtures/fs'

const system = vi.hoisted(() => ({ platform: 'mac' as 'mac' | 'windows' }))
vi.mock('../../src/main/platform', () => ({
  get platform() {
    return system.platform
  }
}))
vi.mock('node:fs', async (original) => {
  const actual = await original<typeof fs>()
  return {
    ...actual,
    renameSync: vi.fn(actual.renameSync),
    writeFileSync: vi.fn(actual.writeFileSync),
    lstatSync: vi.fn(actual.lstatSync),
    chmodSync: vi.fn(actual.chmodSync),
    unlinkSync: vi.fn(actual.unlinkSync)
  }
})
vi.mock('node:fs/promises', async (original) => {
  const actual = await original<typeof asyncFs>()
  return {
    ...actual,
    open: vi.fn(actual.open),
    rename: vi.fn(actual.rename),
    unlink: vi.fn(actual.unlink)
  }
})
const png: PromptImage = { mimeType: 'image/png', data: solidPng(10, 10).toString('base64') }
let root: string
let dir: string
let stash: PromptImageStash
beforeEach(() => {
  root = fs.mkdtempSync(join(tmpdir(), 'moly-images-'))
  dir = join(root, 'prompt-images')
  stash = new PromptImageStash(dir)
})
afterEach(() => {
  system.platform = 'mac'
  vi.resetAllMocks()
  vi.restoreAllMocks()
  fs.rmSync(root, { recursive: true, force: true })
})
function stateWith(images: StoredImage[], sessionId = 's'): AppState {
  return {
    ...defaultState(),
    pendingPrompts: [
      {
        id: 'p',
        sessionId,
        text: '',
        images,
        createdAt: '',
        status: 'queued',
        origin: 'user',
        fromSessionId: null,
        startsTurn: true
      }
    ]
  }
}
it('save writes private files and returns names only; load returns their bytes', async () => {
  const images = await stash.save([png, png])
  await expectMode(dir, 0o700)
  for (const image of images) {
    expect(image).toEqual({
      file: expect.stringMatching(/^[0-9a-f-]{36}\.png$/),
      mimeType: 'image/png'
    })
    await expectMode(join(dir, image.file), 0o600)
  }
  expect(await stash.load(images)).toEqual([png, png])
})
it('a failed write leaves no file of the batch behind', async () => {
  const actual = await vi.importActual<typeof asyncFs>('node:fs/promises')
  vi.mocked(asyncFs.rename)
    .mockImplementationOnce((a, b) => {
      return actual.rename(a, b)
    })
    .mockImplementationOnce(() => {
      throw Object.assign(new Error(), { code: 'EIO' })
    })
  await expect(stash.save([png, png])).rejects.toThrow(
    t('errors.images.saveFailed', { code: 'EIO' })
  )
  expect(fs.readdirSync(dir)).toEqual([])
})
it('an unsafe root is never written, read or swept', async () => {
  const outside = join(root, 'outside')
  fs.mkdirSync(outside)
  const file = '00000000-0000-0000-0000-000000000000.png'
  fs.writeFileSync(join(outside, file), solidPng(10, 10))
  await linkFolder(outside, dir)
  const log = vi.spyOn(console, 'error').mockImplementation(() => {})
  await expect(stash.save([png])).rejects.toThrow(t('errors.images.folderUnsafe'))
  await expect(stash.load([{ file, mimeType: 'image/png' }])).rejects.toThrow(
    t('errors.images.unreadable')
  )
  stash.sweep(defaultState(), (names) => names)
  stash.discard([{ file, mimeType: 'image/png' }])
  stash.track(stateWith([{ file, mimeType: 'image/png' }]))
  await stash.collect(stateWith([{ file, mimeType: 'image/png' }]))
  stash.track(defaultState())
  await stash.collect(defaultState())
  expect(log).toHaveBeenCalledWith('Prompt images folder is unsafe')
  expect(fs.readdirSync(outside)).toEqual([file])
  fs.unlinkSync(dir)
  fs.mkdirSync(dir, { mode: 0o755 })
  stash.sweep(defaultState(), (names) => names)
  await expectMode(dir, 0o700)
})
it.runIf(onMac)(
  'load refuses outside names, links, non-files, oversized files and mismatched bytes',
  async () => {
    const [stored] = await stash.save([png])
    const outside = join(root, 'outside.png')
    fs.writeFileSync(outside, solidPng(10, 10))
    const bad = { ...stored, file: '../outside.png' }
    await expect(stash.load([bad])).rejects.toThrow(t('errors.images.unreadable'))
    const file = join(dir, stored.file)
    fs.unlinkSync(file)
    fs.symlinkSync(outside, file)
    await expect(stash.load([stored])).rejects.toThrow(t('errors.images.unreadable'))
    fs.unlinkSync(file)
    fs.mkdirSync(file)
    await expect(stash.load([stored])).rejects.toThrow(t('errors.images.unreadable'))
    fs.rmdirSync(file)
    const oversized = Buffer.alloc(4 * 1024 * 1024)
    solidPng(10, 10).copy(oversized)
    for (const bytes of [oversized, Buffer.from([255, 216, 255])]) {
      fs.writeFileSync(file, bytes)
      await expect(stash.load([stored])).rejects.toThrow(t('errors.images.unreadable'))
    }
    fs.unlinkSync(file)
    await expect(stash.load([stored])).rejects.toThrow(t('errors.images.unreadable'))
    expect(fs.readFileSync(outside)).toEqual(solidPng(10, 10))
  }
)
function saved(state: AppState): Promise<void> {
  stash.track(state)
  return stash.collect(state)
}

it('collect deletes only files a saved state stopped naming', async () => {
  await saved(defaultState())
  expect(fs.existsSync(dir)).toBe(false)
  const [a, b] = await stash.save([png, png])
  const outside = { file: '../outside.png', mimeType: 'image/png' as const }
  fs.writeFileSync(join(root, 'outside.png'), 'safe')
  await saved(stateWith([a, b, outside]))
  const [inFlight] = await stash.save([png])
  await saved(stateWith([b], 'other-session'))
  expect(fs.readdirSync(dir).sort()).toEqual([b.file, inFlight.file].sort())
  expect(fs.readFileSync(join(root, 'outside.png'), 'utf8')).toBe('safe')
})
it('sweep keeps named files and removes orphans and parts, nothing else', async () => {
  const [kept, orphan] = await stash.save([png, png])
  fs.writeFileSync(join(dir, `${orphan.file}.part`), 'partial')
  fs.writeFileSync(join(dir, 'notes.txt'), 'safe')
  stash = new PromptImageStash(dir)
  stash.sweep(stateWith([kept]), (names) => names)
  expect(fs.readdirSync(dir).sort()).toEqual([kept.file, 'notes.txt'].sort())
  await saved(defaultState())
  expect(fs.readdirSync(dir)).toEqual(['notes.txt'])
})
it.runIf(onMac)('discard unlinks a symlink itself without touching its target', async () => {
  const [stored] = await stash.save([png])
  fs.writeFileSync(join(root, 'outside'), 'safe')
  fs.unlinkSync(join(dir, stored.file))
  fs.symlinkSync(join(root, 'outside'), join(dir, stored.file))
  stash.discard([stored, { ...stored, file: '../outside' }])
  expect(fs.readdirSync(dir)).toEqual([])
  expect(fs.readFileSync(join(root, 'outside'), 'utf8')).toBe('safe')
})
it('decodeImage accepts only matching base64 within the size limit', () => {
  expect(decodeImage(png)).toEqual(solidPng(10, 10))
  const padded = Buffer.concat([solidPng(10, 10), Buffer.alloc(2)]).toString('base64')
  for (const data of [
    padded.replace(/=+$/, ''),
    png.data.slice(0, 8) + '!!!!' + png.data.slice(8),
    toDataUrl(png),
    '/9j/',
    'iVBORw0KGgr7__4A',
    'A'.repeat(5_242_884)
  ]) {
    expect(decodeImage({ ...png, data })).toBeNull()
  }
  const max = Buffer.alloc(MAX_IMAGE_BYTES)
  solidPng(10, 10).copy(max)
  expect(decodeImage({ ...png, data: max.toString('base64') })?.length).toBe(MAX_IMAGE_BYTES)
})
it('image helpers recognize signatures, data URLs and message limits', () => {
  for (const [bytes, mime] of [
    [solidPng(1, 1), 'image/png'],
    [Buffer.from([255, 216, 255]), 'image/jpeg'],
    [Buffer.from('GIF87a'), 'image/gif'],
    [Buffer.from('GIF89a'), 'image/gif'],
    [Buffer.from('RIFF0000WEBP'), 'image/webp']
  ] as const)
    expect(imageTypeOf(bytes)).toBe(mime)
  expect(imageTypeOf(Buffer.from('not an image'))).toBeNull()
  expect(imageTypeOf(Buffer.from([137, 80]))).toBeNull()
  expect(fromDataUrl(toDataUrl(png))).toEqual(png)
  expect(fromDataUrl('data:text/html;base64,AAAA')).toBeNull()
  expect(base64Bytes(png.data)).toBe(solidPng(10, 10).length)
  expect(messageImagesFit(Array(21).fill(1))).toEqual({ fit: 20, reason: 'count' })
  expect(messageImagesFit([15 * 1024 ** 2, 6 * 1024 ** 2])).toEqual({ fit: 1, reason: 'bytes' })
  expect(messageImagesFit([10 * 1024 ** 2, 10 * 1024 ** 2])).toEqual({ fit: 2, reason: null })
})
it('promptBlocks puts images first when no chip names them and omits only empty text beside images', () => {
  const image = { type: 'image', ...png }
  expect(promptBlocks('hi', [png, png])).toEqual([image, image, { type: 'text', text: 'hi' }])
  expect(promptBlocks('', [png])).toEqual([image])
  expect(promptBlocks(['a', '', 'b'], [])).toEqual([
    { type: 'text', text: 'a' },
    { type: 'text', text: 'b' }
  ])
  expect(promptBlocks('', [])).toEqual([{ type: 'text', text: '' }])
})
it('promptBlocks puts each image behind its label where its chip is written', () => {
  const image = { type: 'image', ...png }
  const text = (value: string): { type: 'text'; text: string } => ({ type: 'text', text: value })
  expect(promptBlocks('before [Image #1] mid [Image #2] after', [png, png])).toEqual([
    text('before '),
    text('[Image #1]'),
    image,
    text(' mid '),
    text('[Image #2]'),
    image,
    text(' after')
  ])
  expect(
    promptBlocks('[Image #2] then [Image #1]', [
      { ...png, data: 'A' },
      { ...png, data: 'B' }
    ])
  ).toEqual([
    text('[Image #2]'),
    { type: 'image', ...png, data: 'B' },
    text(' then '),
    text('[Image #1]'),
    { type: 'image', ...png, data: 'A' }
  ])
  expect(promptBlocks('[Image #1]', [png])).toEqual([text('[Image #1]'), image])
})
it('promptBlocks keeps an image no chip names ahead of the text and treats a repeated chip as text', () => {
  const image = { type: 'image', ...png }
  expect(promptBlocks('see [Image #2] and [Image #2]', [png, png])).toEqual([
    image,
    { type: 'text', text: 'see ' },
    { type: 'text', text: '[Image #2]' },
    image,
    { type: 'text', text: ' and [Image #2]' }
  ])
  expect(promptBlocks('a [Image #5]', [png])).toEqual([
    image,
    { type: 'text', text: 'a [Image #5]' }
  ])
})
it('requestFits allows 20 MiB of images but refuses a request over 30 MiB', () => {
  const images = [{ ...png, data: 'A'.repeat(Math.ceil((20 * 1024 ** 2) / 3) * 4) }]
  expect(requestFits('x', images)).toBe(true)
  expect(requestFits('x'.repeat(4 * 1024 ** 2), images)).toBe(false)
  expect(requestFits('\n'.repeat(16 * 1024 ** 2), [])).toBe(false)
})
it('linkedImage converts only a whole matching image link', () => {
  const oversized = {
    ...png,
    data: Buffer.concat([solidPng(10, 10), Buffer.alloc(MAX_IMAGE_BYTES)]).toString('base64')
  }
  expect(linkedImage({ type: 'text', text: `[@image](${toDataUrl(oversized)})` })).toEqual({
    type: 'image',
    ...oversized
  })
  const link = `[@image](${toDataUrl(png)})`
  expect(linkedImage({ type: 'text', text: link })).toEqual({ type: 'image', ...png })
  for (const text of [
    `see ${link}`,
    '[@image](https://h/x.png)',
    '[@image](data:text/html;base64,AAAA)',
    '[@image](data:image/png;base64,/9j/)',
    '[@image](data:image/png;base64,iVBORw0KGgr7__4A)',
    link.replace('@image', '@picture')
  ]) {
    const block = { type: 'text' as const, text }
    expect(linkedImage(block)).toBe(block)
  }
})

it('a partially failed write removes its part file', async () => {
  const actual = await vi.importActual<typeof asyncFs>('node:fs/promises')
  vi.mocked(asyncFs.open).mockImplementationOnce(async (...args) => {
    const handle = await actual.open(...args)
    const write = handle.writeFile.bind(handle)
    vi.spyOn(handle, 'writeFile').mockImplementationOnce(async (...writeArgs) => {
      await write(...writeArgs)
      throw Object.assign(new Error(), { code: 'ENOSPC' })
    })
    return handle
  })
  await expect(stash.save([png])).rejects.toThrow(t('errors.images.saveFailed', { code: 'ENOSPC' }))
  expect(fs.readdirSync(dir)).toEqual([])
})

it('refuses a root owned by another user or a root that is a file', async () => {
  fs.mkdirSync(dir)
  const stat = fs.lstatSync(dir)
  stat.uid += 1
  vi.mocked(fs.lstatSync).mockReturnValueOnce(stat)
  await expect(stash.save([png])).rejects.toThrow(t('errors.images.folderUnsafe'))
  expect(fs.readdirSync(dir)).toEqual([])
  fs.rmdirSync(dir)
  fs.writeFileSync(dir, 'safe')
  await expect(stash.save([png])).rejects.toThrow(t('errors.images.folderUnsafe'))
  expect(fs.readFileSync(dir, 'utf8')).toBe('safe')
})

it('on windows a folder with no matching owner or mode is used as is', async () => {
  system.platform = 'windows'
  fs.mkdirSync(dir, { mode: 0o755 })
  const actual = await vi.importActual<typeof fs>('node:fs')
  // Windows reports no owner uid and no mode bits, so the folder's stats never match the POSIX checks.
  vi.mocked(fs.lstatSync).mockImplementation((path) => {
    const stat = actual.lstatSync(path)
    if (path === dir) stat.uid += 1
    return stat
  })
  const images = await stash.save([png])
  expect(await stash.load(images)).toEqual([png])
  expect(fs.chmodSync).not.toHaveBeenCalled()
})

it('collect logs only a deletion error code and the next save retries', async () => {
  const images = await stash.save([png])
  await saved(stateWith(images))
  const log = vi.spyOn(console, 'error').mockImplementation(() => {})
  vi.mocked(asyncFs.unlink).mockRejectedValueOnce(
    Object.assign(new Error('private image contents'), { code: 'EACCES', path: dir })
  )
  await expect(saved(defaultState())).resolves.toBeUndefined()
  expect(log.mock.calls).toEqual([['Could not delete a prompt image', 'EACCES']])
  expect(fs.readdirSync(dir)).toHaveLength(1)
  await saved(defaultState())
  expect(fs.readdirSync(dir)).toEqual([])
  stash.discard(images)
  expect(log).toHaveBeenCalledTimes(1)
})

it('save yields before writing and protects staged files until committed', async () => {
  const actual = await vi.importActual<typeof asyncFs>('node:fs/promises')
  const release = Promise.withResolvers<void>()
  vi.mocked(asyncFs.open).mockImplementationOnce(async (...args) => {
    await release.promise
    return actual.open(...args)
  })
  const saving = stash.save([png])
  expect(fs.readdirSync(dir)).toEqual([])
  release.resolve()
  const images = await saving
  stash.sweep(defaultState(), (names) => names)
  expect(await stash.load(images)).toEqual([png])
  await saved(stateWith(images))
  await saved(defaultState())
  expect(fs.readdirSync(dir)).toEqual([])
})

it('sweep preserves an in-progress part and completed images in the same batch', async () => {
  const actual = await vi.importActual<typeof asyncFs>('node:fs/promises')
  const reached = Promise.withResolvers<void>()
  const release = Promise.withResolvers<void>()
  vi.mocked(asyncFs.rename)
    .mockImplementationOnce(actual.rename)
    .mockImplementationOnce(async (from, to) => {
      reached.resolve()
      await release.promise
      await actual.rename(from, to)
    })
  const saving = stash.save([png, png])
  await reached.promise
  stash.sweep(defaultState(), (names) => names)
  expect(fs.readdirSync(dir)).toHaveLength(2)
  release.resolve()
  const images = await saving
  expect(await stash.load(images)).toEqual([png, png])
  stash.discard(images)
  expect(fs.readdirSync(dir)).toEqual([])
})

it('an exclusive-create failure preserves a preexisting part', async () => {
  const actual = await vi.importActual<typeof asyncFs>('node:fs/promises')
  let existing: Parameters<typeof asyncFs.open>[0] | undefined
  vi.mocked(asyncFs.open).mockImplementationOnce(async (file, flags, mode) => {
    existing = file
    await actual.writeFile(file, 'existing')
    return actual.open(file, flags, mode)
  })
  await expect(stash.save([png])).rejects.toThrow(t('errors.images.saveFailed', { code: 'EEXIST' }))
  expect(existing).toBeDefined()
  expect(fs.readdirSync(dir)).toHaveLength(1)
  if (existing === undefined) throw new Error('Missing part')
  expect(await actual.readFile(existing, 'utf8')).toBe('existing')
})

it('delete removes the named files, counts missing ones as deleted and names a file it could not delete', async () => {
  const [first, second] = await stash.save([png, png])
  const deleted = vi.fn()
  stash.delete([first.file], deleted)
  expect(fs.existsSync(join(dir, first.file))).toBe(false)
  expect(deleted).toHaveBeenCalledTimes(1)
  stash.delete([first.file], deleted)
  expect(deleted).toHaveBeenCalledTimes(1)
  vi.mocked(fs.unlinkSync).mockImplementationOnce(() => {
    throw Object.assign(new Error(), { code: 'EACCES' })
  })
  expect(() => stash.delete([second.file], deleted)).toThrow(`${join(dir, second.file)} (EACCES)`)
  expect(deleted).toHaveBeenCalledTimes(1)
})
it('delete reports a partial deletion when a later file fails', async () => {
  const [first, second] = await stash.save([png, png])
  const actual = await vi.importActual<typeof fs>('node:fs')
  const deleted = vi.fn()
  vi.mocked(fs.unlinkSync).mockImplementation((file) => {
    if (file === join(dir, second.file)) throw Object.assign(new Error(), { code: 'EACCES' })
    actual.unlinkSync(file)
  })
  expect(() => stash.delete([first.file, second.file], deleted)).toThrow('EACCES')
  expect(deleted).toHaveBeenCalledTimes(1)
})

it('a failed state write keeps the images the saved state names, so reopening that state loads them', async () => {
  const file = join(root, 'state.json')
  const store = new StateStore(file)
  let collected = Promise.resolve()
  store.onWriteFailed(() => {})
  store.onChange((state) => stash.track(state))
  store.onSaved((state) => {
    collected = stash.collect(state)
  })
  const images = await stash.save([png])
  store.update((draft) => {
    draft.pendingPrompts = stateWith(images).pendingPrompts
  })
  await store.flush()
  vi.mocked(asyncFs.rename).mockRejectedValueOnce(Object.assign(new Error(), { code: 'EACCES' }))
  store.update((draft) => {
    draft.pendingPrompts = []
  })
  await expect(store.flush()).rejects.toThrow('EACCES')

  const reopened = new StateStore(file).get()
  expect(await stash.load(reopened.pendingPrompts[0].images)).toEqual([png])

  store.update(() => {})
  await store.flush()
  await collected
  expect(fs.readdirSync(dir)).toEqual([])
})

it('collect keeps a file the state in memory or a save in progress names, rechecked just before each delete', async () => {
  const [a, b] = await stash.save([png, png])
  await saved(stateWith([a, b]))
  stash.track(stateWith([a]))
  await stash.collect(defaultState())
  expect(fs.readdirSync(dir)).toEqual([a.file])

  const [c] = await stash.save([png])
  await saved(stateWith([a, c]))
  const actual = await vi.importActual<typeof asyncFs>('node:fs/promises')
  const reached = Promise.withResolvers<void>()
  const release = Promise.withResolvers<void>()
  vi.mocked(asyncFs.unlink).mockImplementationOnce(async (path) => {
    reached.resolve()
    await release.promise
    return actual.unlink(path)
  })
  const collecting = saved(defaultState())
  await reached.promise
  stash.track(stateWith([c]))
  release.resolve()
  await collecting
  expect(fs.readdirSync(dir)).toEqual([c.file])
})

it('collect deletes nothing more once the folder is swapped for a link during a delete', async () => {
  const [a, b] = await stash.save([png, png])
  await saved(stateWith([a, b]))
  const outside = join(root, 'outside')
  fs.mkdirSync(outside)
  for (const { file } of [a, b]) fs.writeFileSync(join(outside, file), 'safe')
  const actual = await vi.importActual<typeof asyncFs>('node:fs/promises')
  vi.mocked(asyncFs.unlink).mockImplementationOnce(async (path) => {
    await actual.unlink(path)
    fs.renameSync(dir, join(root, 'moved'))
    await linkFolder(outside, dir)
  })
  const log = vi.spyOn(console, 'error').mockImplementation(() => {})
  await saved(defaultState())
  expect(log).toHaveBeenCalledWith('Prompt images folder is unsafe')
  expect(fs.readdirSync(outside).sort()).toEqual([a.file, b.file].sort())
})
