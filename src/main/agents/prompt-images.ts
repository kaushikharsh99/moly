import { randomUUID } from 'node:crypto'
import { chmodSync, lstatSync, mkdirSync, readdirSync, unlinkSync } from 'node:fs'
import { open, unlink } from 'node:fs/promises'
import { join } from 'node:path'
import type { ContentBlock } from '@agentclientprotocol/sdk'
import type { AppState, PromptImage, StoredImage } from '../../shared/types'
import { base64Bytes, fromDataUrl, imageTypeOf, MAX_IMAGE_BYTES } from '../../shared/prompt-images'
import { placingChips } from '../../shared/image-chips'
import { renameHeld } from '../busy-file'
import { codeOf, deleteFailed, unlinkGoneSync, hasCode } from '../errno'
import { t } from '../../renderer/src/strings/t'
import { openNoFollow } from '../open-no-follow'
import { platform } from '../platform'
import { hasModeBits, ownedByUser } from '../posix-owner'

export const MAX_PROMPT_REQUEST_BYTES = 31_457_280
const MAX_IMAGE_BASE64 = (MAX_IMAGE_BYTES / 3) * 4
const LINK_PREFIX = '[@image]('
const BLOCK_ALLOWANCE = 64
const ENVELOPE_ALLOWANCE = 1024
const BASE64 = /^[A-Za-z0-9+/]*={0,2}$/
const extensions = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/gif': 'gif',
  'image/webp': 'webp'
} as const

export function isStashName(file: string): boolean {
  return /^[0-9a-f-]{36}\.(png|jpg|gif|webp)$/.test(file)
}

export function decodeImage(image: PromptImage): Buffer | null {
  const { data } = image
  if (data.length > MAX_IMAGE_BASE64 || data.length % 4 !== 0) return null
  if (!BASE64.test(data)) return null
  const bytes = Buffer.from(data, 'base64')
  if (bytes.length !== base64Bytes(data) || imageTypeOf(bytes) !== image.mimeType) return null
  return bytes
}

export type PromptPart = string | { text: string; images: boolean }

export function joinPromptParts(parts: PromptPart[]): PromptPart[] {
  const joined: { text: string; images: boolean }[] = []
  for (const [index, part] of parts.entries()) {
    const value = typeof part === 'string' ? { text: part, images: true } : part
    const text = value.text + (index < parts.length - 1 ? '\n\n' : '')
    const previous = joined.at(-1)
    if (previous?.images === value.images) previous.text += text
    else joined.push({ text, images: value.images })
  }
  return joined
}

// An image goes where its chip is in the text, behind its label. An image no chip names goes first.
export function promptBlocks(text: string | PromptPart[], images: PromptImage[]): ContentBlock[] {
  const interleaved: ContentBlock[] = []
  const addText = (value: string): void => {
    if (value !== '') interleaved.push({ type: 'text', text: value })
  }
  const placed = new Set<number>()
  for (const part of [text].flat()) {
    const value = typeof part === 'string' ? part : part.text
    if (typeof part !== 'string' && !part.images) {
      addText(value)
      continue
    }
    let at = 0
    for (const { start, end, number } of placingChips(value, images.length)) {
      if (placed.has(number)) continue
      placed.add(number)
      addText(value.slice(at, start))
      addText(value.slice(start, end))
      interleaved.push({ type: 'image', ...images[number - 1] })
      at = end
    }
    addText(value.slice(at))
  }
  if (images.length === 0 && interleaved.length === 0) return [{ type: 'text', text: '' }]
  return [
    ...images.flatMap((image, i): ContentBlock[] =>
      placed.has(i + 1) ? [] : [{ type: 'image', ...image }]
    ),
    ...interleaved
  ]
}

export function requestFits(text: string, images: PromptImage[]): boolean {
  return (
    Buffer.byteLength(JSON.stringify(text)) +
      images.reduce((sum, image) => sum + image.data.length + BLOCK_ALLOWANCE, 0) +
      BLOCK_ALLOWANCE +
      ENVELOPE_ALLOWANCE <=
    MAX_PROMPT_REQUEST_BYTES
  )
}

export function linkedImage(block: ContentBlock): ContentBlock {
  if (block.type !== 'text' || !block.text.startsWith(LINK_PREFIX) || !block.text.endsWith(')'))
    return block
  const image = fromDataUrl(block.text.slice(LINK_PREFIX.length, -1))
  if (
    !image ||
    !BASE64.test(image.data) ||
    imageTypeOf(Buffer.from(image.data.slice(0, 16), 'base64')) !== image.mimeType
  )
    return block
  return { type: 'image', ...image }
}

function saveFailed(error: unknown): Error {
  return new Error(t('errors.images.saveFailed', { code: codeOf(error) }), { cause: error })
}

function namedImages(state: AppState): Set<string> {
  return new Set(
    state.pendingPrompts
      .flatMap((prompt) => prompt.images.map((image) => image.file))
      .filter(isStashName)
  )
}

// Logs a failed delete; false when the file was already gone.
function stillThere(error: unknown): boolean {
  if (hasCode(error, 'ENOENT')) return false
  console.error('Could not delete a prompt image', codeOf(error))
  return true
}

export class PromptImageStash {
  private live = new Set<string>()
  private saved = new Set<string>()
  // Every image a state named that may still be on disk, failed deletions included.
  private readonly known = new Set<string>()
  private readonly staged = new Set<string>()
  private collecting: Promise<void> = Promise.resolve()

  constructor(private readonly dir: string) {}

  private ensureRoot(): boolean {
    try {
      mkdirSync(this.dir, { mode: 0o700 })
    } catch (error) {
      if (!hasCode(error, 'EEXIST')) throw error
    }
    const stat = lstatSync(this.dir)
    if (!stat.isDirectory() || stat.isSymbolicLink() || !ownedByUser(stat, platform)) return false
    if (hasModeBits(platform) && (stat.mode & 0o7777) !== 0o700) chmodSync(this.dir, 0o700)
    return true
  }

  private deletionRoot(): boolean {
    try {
      if (this.ensureRoot()) return true
      console.error('Prompt images folder is unsafe')
    } catch (error) {
      console.error('Could not open the prompt images folder', codeOf(error))
    }
    return false
  }

  private remove(file: string): void {
    try {
      unlinkSync(join(this.dir, file))
    } catch (error) {
      stillThere(error)
    }
  }

  async save(images: PromptImage[]): Promise<StoredImage[]> {
    const decoded = images.map((image) => {
      const bytes = decodeImage(image)
      if (!bytes) throw new Error(t('errors.images.unreadable'))
      return { image, bytes }
    })
    let safe: boolean
    try {
      safe = this.ensureRoot()
    } catch (error) {
      throw saveFailed(error)
    }
    if (!safe) throw new Error(t('errors.images.folderUnsafe'))
    const stored: StoredImage[] = []
    const created: string[] = []
    const staged: string[] = []
    try {
      for (const { image, bytes } of decoded) {
        const file = `${randomUUID()}.${extensions[image.mimeType]}`
        const part = `${file}.part`
        staged.push(file)
        this.staged.add(file)
        const handle = await open(join(this.dir, part), 'wx', 0o600)
        created.push(part)
        try {
          await handle.writeFile(bytes)
        } finally {
          await handle.close()
        }
        await renameHeld(join(this.dir, part), join(this.dir, file))
        created.push(file)
        stored.push({ file, mimeType: image.mimeType })
      }
      return stored
    } catch (error) {
      for (const file of created) this.remove(file)
      for (const file of staged) this.staged.delete(file)
      throw saveFailed(error)
    }
  }

  async load(images: StoredImage[]): Promise<PromptImage[]> {
    try {
      if (!this.ensureRoot()) throw new Error()
      const loaded: PromptImage[] = []
      for (const image of images) {
        if (!isStashName(image.file)) throw new Error()
        const handle = await openNoFollow(join(this.dir, image.file), 'read')
        try {
          const stat = await handle.stat()
          if (!stat.isFile() || stat.size > MAX_IMAGE_BYTES) throw new Error()
          const bytes = await handle.readFile()
          if (bytes.length > MAX_IMAGE_BYTES || imageTypeOf(bytes) !== image.mimeType)
            throw new Error()
          loaded.push({ mimeType: image.mimeType, data: bytes.toString('base64') })
        } finally {
          await handle.close()
        }
      }
      return loaded
    } catch (error) {
      throw new Error(t('errors.images.unreadable'), { cause: error })
    }
  }

  discard(images: StoredImage[]): void {
    for (const { file } of images) this.staged.delete(file)
    if (!this.deletionRoot()) return
    for (const { file } of images) {
      if (isStashName(file)) this.remove(file)
    }
  }

  delete(files: string[], deleted?: () => void): void {
    let safe: boolean
    try {
      safe = this.ensureRoot()
    } catch (error) {
      throw deleteFailed(this.dir, error)
    }
    if (!safe) throw new Error(t('errors.images.folderUnsafe'))
    for (const file of files) {
      if (!isStashName(file)) continue
      unlinkGoneSync(join(this.dir, file), deleted)
    }
  }

  sweep(state: AppState, deletable: (files: string[]) => string[]): void {
    if (!this.deletionRoot()) return
    this.track(state)
    this.saved = new Set(this.live)
    try {
      const files = readdirSync(this.dir)
      for (const file of files) {
        const whole = file.slice(0, -5)
        if (file.endsWith('.part') && isStashName(whole) && !this.staged.has(whole))
          this.remove(file)
      }
      const orphans = files.filter(
        (file) => isStashName(file) && !this.live.has(file) && !this.staged.has(file)
      )
      for (const file of deletable(orphans)) this.remove(file)
    } catch (error) {
      console.error('Could not list the prompt images folder', codeOf(error))
    }
  }

  // The state in memory, which may not be saved yet.
  track(state: AppState): void {
    this.live = namedImages(state)
    for (const file of this.live) {
      this.staged.delete(file)
      this.known.add(file)
    }
  }

  // The state just saved. An image is deleted only once a saved state stops naming it, so a state
  // file left by a failed write or an app crash never names a deleted image. Resolves once the
  // images no state names any more are deleted; a failed deletion is retried by the next call.
  collect(saved: AppState): Promise<void> {
    this.saved = namedImages(saved)
    for (const file of this.saved) this.known.add(file)
    this.collecting = this.collecting.then(() => this.deleteUnnamed())
    return this.collecting
  }

  private named(file: string): boolean {
    return this.saved.has(file) || this.live.has(file) || this.staged.has(file)
  }

  // Names and the folder are checked again before each delete: either may change while one awaits.
  private async deleteUnnamed(): Promise<void> {
    for (const file of [...this.known]) {
      if (this.named(file)) continue
      if (!this.deletionRoot()) return
      try {
        await unlink(join(this.dir, file))
      } catch (error) {
        if (stillThere(error)) continue
      }
      this.known.delete(file)
    }
  }
}
