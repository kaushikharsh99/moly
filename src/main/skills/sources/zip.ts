import { constants } from 'node:fs'
import { mkdir, open, stat, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { crc32, inflateRawSync } from 'node:zlib'
import { MAX_ADOPT_BYTES } from '../../../shared/numbers'
import { isExactPath } from '../../../shared/path-rules'
import { t } from '../../../renderer/src/strings/t'
import { platform } from '../../platform'

const EOCD_SIGNATURE = 0x06054b50
const CENTRAL_SIGNATURE = 0x02014b50
const LOCAL_SIGNATURE = 0x04034b50
const EOCD_SIZE = 22
const EOCD_SEARCH_SPAN = 65557
const LOCAL_HEADER_SIZE = 30
const CENTRAL_HEADER_SIZE = 46
const MADE_ON_WINDOWS = 0
const EOCD = {
  diskNumbers: 4,
  entriesOnDisk: 8,
  entryCount: 10,
  directorySize: 12,
  directoryOffset: 16,
  commentLength: 20
} as const
const CENTRAL = {
  madeOn: 5,
  flags: 8,
  method: 10,
  crc: 16,
  compressed: 20,
  size: 24,
  nameLength: 28,
  extraLength: 30,
  commentLength: 32,
  diskStart: 34,
  externalAttrs: 38,
  localOffset: 42
} as const
const LOCAL = { nameLength: 26, extraLength: 28 } as const

export async function extractSkillZip(file: string, destination: string): Promise<void> {
  const invalid = (): never => {
    throw new Error(t('skills.zipInvalid'))
  }
  const tooLarge = (): never => {
    throw new Error(t('skills.zipTooLarge'))
  }
  const notFile = (): never => {
    throw new Error(t('config.notFile', { path: file }))
  }
  if (!(await stat(file)).isFile()) return notFile()
  const handle = await open(file, constants.O_RDONLY | constants.O_NONBLOCK)
  let data: Buffer
  try {
    const info = await handle.stat()
    if (!info.isFile()) return notFile()
    if (info.size > MAX_ADOPT_BYTES) return tooLarge()
    data = await handle.readFile()
    if (data.length > MAX_ADOPT_BYTES) return tooLarge()
  } finally {
    await handle.close()
  }
  let end = data.length - EOCD_SIZE
  while (end >= Math.max(0, data.length - EOCD_SEARCH_SPAN)) {
    if (
      data.readUInt32LE(end) === EOCD_SIGNATURE &&
      end + EOCD_SIZE + data.readUInt16LE(end + EOCD.commentLength) === data.length
    )
      break
    end--
  }
  if (end < Math.max(0, data.length - EOCD_SEARCH_SPAN)) return invalid()
  const count = data.readUInt16LE(end + EOCD.entryCount)
  const directory = data.readUInt32LE(end + EOCD.directoryOffset)
  if (
    data.readUInt32LE(end + EOCD.diskNumbers) !== 0 ||
    data.readUInt16LE(end + EOCD.entriesOnDisk) !== count ||
    count === 65535 ||
    directory + data.readUInt32LE(end + EOCD.directorySize) !== end
  )
    return invalid()
  let cursor = directory
  let total = 0
  const entries: {
    name: string
    start: number
    compressed: number
    size: number
    method: number
    crc: number
    mode: number
  }[] = []
  const names = new Set<string>()
  for (let i = 0; i < count; i++) {
    if (cursor + CENTRAL_HEADER_SIZE > end || data.readUInt32LE(cursor) !== CENTRAL_SIGNATURE)
      return invalid()
    const flags = data.readUInt16LE(cursor + CENTRAL.flags)
    const method = data.readUInt16LE(cursor + CENTRAL.method)
    const compressed = data.readUInt32LE(cursor + CENTRAL.compressed)
    const size = data.readUInt32LE(cursor + CENTRAL.size)
    const nameLength = data.readUInt16LE(cursor + CENTRAL.nameLength)
    const extraLength = data.readUInt16LE(cursor + CENTRAL.extraLength)
    const commentLength = data.readUInt16LE(cursor + CENTRAL.commentLength)
    const mode = data.readUInt32LE(cursor + CENTRAL.externalAttrs) >>> 16
    const local = data.readUInt32LE(cursor + CENTRAL.localOffset)
    const next = cursor + CENTRAL_HEADER_SIZE + nameLength + extraLength + commentLength
    if (
      next > end ||
      local + LOCAL_HEADER_SIZE > directory ||
      data.readUInt32LE(local) !== LOCAL_SIGNATURE ||
      data.readUInt16LE(cursor + CENTRAL.diskStart) !== 0
    )
      return invalid()
    const written = data
      .subarray(cursor + CENTRAL_HEADER_SIZE, cursor + CENTRAL_HEADER_SIZE + nameLength)
      .toString('utf8')
    // Windows PowerShell separates folders with '\', which the ZIP format does not allow.
    const name =
      data.readUInt8(cursor + CENTRAL.madeOn) === MADE_ON_WINDOWS
        ? written.replaceAll('\\', '/')
        : written
    const components = name.replace(/\/$/, '').split('/')
    if (
      !name ||
      name.includes('\\') ||
      /^[a-z]:/i.test(name) ||
      Array.from(name).some((char) => char.charCodeAt(0) <= 0x1f) ||
      components.some((part) => !part || part === '..' || part === '.') ||
      !isExactPath(`/${name}`, platform)
    )
      throw new Error(t('skills.zipUnsafe', { path: name }))
    const kind = mode & 0o170000
    if (kind !== 0 && kind !== 0o100000 && kind !== 0o040000)
      throw new Error(t('skills.zipLink', { path: name }))
    if (names.has(name) || flags & 1 || ![0, 8].includes(method)) return invalid()
    names.add(name)
    total += size
    if (total > MAX_ADOPT_BYTES) return tooLarge()
    const localNameLength = data.readUInt16LE(local + LOCAL.nameLength)
    const start =
      local + LOCAL_HEADER_SIZE + localNameLength + data.readUInt16LE(local + LOCAL.extraLength)
    if (
      start + compressed > directory ||
      !data
        .subarray(local + LOCAL_HEADER_SIZE, local + LOCAL_HEADER_SIZE + localNameLength)
        .equals(
          data.subarray(cursor + CENTRAL_HEADER_SIZE, cursor + CENTRAL_HEADER_SIZE + nameLength)
        )
    )
      return invalid()
    entries.push({
      name,
      start,
      compressed,
      size,
      method,
      crc: data.readUInt32LE(cursor + CENTRAL.crc),
      mode
    })
    cursor = next
  }
  if (cursor !== end) return invalid()
  for (const entry of entries) {
    const target = join(destination, entry.name)
    if (entry.name.endsWith('/')) {
      await mkdir(target, { recursive: true })
      continue
    }
    const packed = data.subarray(entry.start, entry.start + entry.compressed)
    let content: Buffer
    try {
      content =
        entry.method === 0
          ? packed
          : inflateRawSync(packed, { maxOutputLength: Math.max(1, entry.size) })
    } catch {
      return invalid()
    }
    if (content.length !== entry.size || crc32(content) !== entry.crc) return invalid()
    await mkdir(dirname(target), { recursive: true })
    await writeFile(target, content, { flag: 'wx', mode: entry.mode & 0o100 ? 0o700 : 0o600 })
  }
}
