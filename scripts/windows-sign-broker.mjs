// @ts-check
// Holds the eSigner sign-in in memory for the runner user and serves signing requests from an
// unprivileged build user over a Unix domain socket. Only regular PE files within the size and
// request limits are signed, and all errors returned to the client have secrets masked.
import { lstat, mkdtemp, open, rm } from 'node:fs/promises'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { basename, join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { redact } from './mac-release-core.mjs'
import {
  ESIGNER_VARS,
  MAX_SIGN_FILE_BYTES,
  createSocketReader,
  encodeFrameHeader,
  esignerSetup,
  readFrameHeader,
  secretsOf,
  signWithEsigner,
  writeFileToSocket
} from './windows-sign.mjs'

export const DEFAULT_MAX_SIGNS = 4
const DEFAULT_IDLE_TIMEOUT_MS = 60_000
const DOS_HEADER_BYTES = 0x40
const PE_OFFSET_POS = 0x3c

/**
 * @param {string} name
 * @returns {string}
 */
export function safeLogName(name) {
  const cleaned = basename(name)
    .replace(/[^A-Za-z0-9._-]/g, '_')
    .slice(0, 120)
  return cleaned === '' || cleaned === '.' || cleaned === '..' ? 'file.exe' : cleaned
}

/**
 * @param {Record<string, unknown>} header
 * @param {number} signedCount
 * @param {number} maxSigns
 * @param {number} maxBytes
 * @returns {{ ok: true; name: string; size: number } | { ok: false; error: string }}
 */
export function validateSignRequest(header, signedCount, maxSigns, maxBytes) {
  if (signedCount >= maxSigns) return { ok: false, error: `signing limit reached (${maxSigns}).` }
  const { name, size } = header
  if (typeof name !== 'string') return { ok: false, error: 'request name must be a string.' }
  if (typeof size !== 'number' || !Number.isSafeInteger(size) || size <= 0 || size > maxBytes)
    return { ok: false, error: `request size must be between 1 and ${maxBytes} bytes.` }
  return { ok: true, name: safeLogName(name), size }
}

/**
 * Checks DOS `MZ` magic and the `PE\0\0` signature at `e_lfanew`.
 * @param {string} file
 * @param {number} fileSize
 */
export async function isPeFile(file, fileSize) {
  if (fileSize < DOS_HEADER_BYTES + 4) return false
  const handle = await open(file, 'r')
  try {
    const dos = Buffer.allocUnsafe(DOS_HEADER_BYTES)
    const { bytesRead: dosRead } = await handle.read(dos, 0, DOS_HEADER_BYTES, 0)
    if (dosRead < DOS_HEADER_BYTES || dos[0] !== 0x4d || dos[1] !== 0x5a) return false
    const peOffset = dos.readUInt32LE(PE_OFFSET_POS)
    if (peOffset < DOS_HEADER_BYTES || peOffset + 4 > fileSize) return false
    const sig = Buffer.allocUnsafe(4)
    const { bytesRead: sigRead } = await handle.read(sig, 0, 4, peOffset)
    return sigRead === 4 && sig[0] === 0x50 && sig[1] === 0x45 && sig[2] === 0x00 && sig[3] === 0x00
  } finally {
    await handle.close()
  }
}

/**
 * @param {import('node:net').Socket} socket
 * @param {string} error
 */
function sendError(socket, error) {
  if (socket.destroyed || !socket.writable) return
  socket.end(encodeFrameHeader({ ok: false, error }))
}

/**
 * @param {{
 *   socketPath: string
 *   setup: import('./windows-sign.mjs').EsignerSetup
 *   sign?: (file: string) => Promise<void>
 *   maxSigns?: number
 *   maxBytes?: number
 *   idleTimeoutMs?: number
 * }} options
 */
export async function startSigningBroker({
  socketPath,
  setup,
  sign = (file) => signWithEsigner(file, setup),
  maxSigns = DEFAULT_MAX_SIGNS,
  maxBytes = MAX_SIGN_FILE_BYTES,
  idleTimeoutMs = DEFAULT_IDLE_TIMEOUT_MS
}) {
  const workDir = await mkdtemp(join(tmpdir(), 'moly-broker-'))
  const secrets = secretsOf(setup)
  /** @type {Set<import('node:net').Socket>} */
  const sockets = new Set()
  let signedCount = 0
  let busy = false

  /** @param {import('node:net').Socket} socket */
  const handleConnection = async (socket) => {
    sockets.add(socket)
    socket.once('close', () => sockets.delete(socket))
    socket.on('error', () => {})
    if (busy) {
      sendError(socket, 'another signing request is in progress.')
      return
    }
    busy = true
    const reader = createSocketReader(socket)
    /** @type {string | null} */
    let jobDir = null
    /** @type {string | null} */
    let errorToSend = null
    const onTimeout = () => socket.destroy(new Error('signing request timed out.'))
    socket.setTimeout(idleTimeoutMs, onTimeout)
    try {
      const header = await readFrameHeader(reader)
      const request = validateSignRequest(header, signedCount, maxSigns, maxBytes)
      if (!request.ok) {
        errorToSend = request.error
        return
      }
      jobDir = await mkdtemp(join(workDir, 'job-'))
      const target = join(jobDir, 'target.exe')
      await reader.readToFile(target, request.size, { rejectTrailing: true })
      socket.setTimeout(0)
      socket.off('timeout', onTimeout)
      if (!(await isPeFile(target, request.size))) {
        errorToSend = `${request.name} is not a PE executable.`
        return
      }
      signedCount += 1
      await sign(target)
      const signedInfo = await lstat(target)
      if (
        signedInfo.isSymbolicLink() ||
        !signedInfo.isFile() ||
        signedInfo.size <= 0 ||
        signedInfo.size > maxBytes
      ) {
        errorToSend = `signed output for ${request.name} is invalid.`
        return
      }
      socket.write(encodeFrameHeader({ ok: true, size: signedInfo.size }))
      await writeFileToSocket(socket, target)
    } catch (error) {
      errorToSend = redact(error instanceof Error ? error.message : String(error), secrets)
    } finally {
      reader.dispose()
      socket.off('timeout', onTimeout)
      if (jobDir) await rm(jobDir, { recursive: true, force: true })
      busy = false
      if (errorToSend !== null) sendError(socket, errorToSend)
      else if (!socket.destroyed) socket.end()
    }
  }

  const server = createServer((socket) => {
    void handleConnection(socket)
  })

  await new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(socketPath, () => {
      server.off('error', reject)
      resolve(undefined)
    })
  })

  async function close() {
    for (const socket of sockets) socket.destroy()
    await new Promise((resolve) => server.close(() => resolve(undefined)))
    await rm(socketPath, { force: true })
    await rm(workDir, { recursive: true, force: true })
  }

  return { server, close, getSignedCount: () => signedCount }
}

/** @param {string[]} argv */
function parseSocketArg(argv) {
  const index = argv.indexOf('--socket')
  const socketPath = index === -1 ? undefined : argv[index + 1]
  if (!socketPath || socketPath.trim() === '')
    throw new Error('usage: node scripts/windows-sign-broker.mjs --socket <path>')
  return socketPath
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const socketPath = parseSocketArg(process.argv.slice(2))
  const setup = esignerSetup(process.env)
  for (const name of ESIGNER_VARS) delete process.env[name]
  const broker = await startSigningBroker({ socketPath, setup })
  const shutdown = () => {
    void broker.close().finally(() => process.exit(0))
  }
  process.once('SIGINT', shutdown)
  process.once('SIGTERM', shutdown)
  console.log('ready')
}
