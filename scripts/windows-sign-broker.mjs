// @ts-check
// Holds the eSigner sign-in in memory for the runner user and serves signing requests from an
// unprivileged build user over a half-open Unix domain socket. Each request sends raw PE bytes
// and closes its write side; the broker reads the whole request before replying so refused
// requests do not race the client's upload.
import { createReadStream, createWriteStream } from 'node:fs'
import { lstat, mkdtemp, open, rm } from 'node:fs/promises'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { redact } from './mac-release-core.mjs'
import {
  ESIGNER_VARS,
  MAX_SIGN_FILE_BYTES,
  esignerSetup,
  secretsOf,
  signWithEsigner
} from './windows-sign.mjs'

export const DEFAULT_MAX_SIGNS = 4
const DEFAULT_IDLE_TIMEOUT_MS = 60_000
const DRAIN_SLACK_BYTES = 64 * 1024
const DOS_HEADER_BYTES = 0x40
const PE_OFFSET_POS = 0x3c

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
  socket.end(`${JSON.stringify({ ok: false, error })}\n`)
}

/**
 * Drains incoming bytes to EOF without storing them, bounded by `maxDrainBytes` and timeout.
 * @param {import('node:net').Socket} socket
 * @param {number} maxDrainBytes
 * @param {number} idleTimeoutMs
 * @returns {Promise<{ aborted: boolean }>}
 */
function drainSocket(socket, maxDrainBytes, idleTimeoutMs) {
  return new Promise((resolve) => {
    let received = 0
    let done = false

    /** @param {boolean} aborted */
    const finish = (aborted) => {
      if (done) return
      done = true
      socket.setTimeout(0)
      socket.off('timeout', onTimeout)
      socket.off('data', onData)
      socket.off('end', onEnd)
      socket.off('close', onAbort)
      socket.off('error', onAbort)
      resolve({ aborted })
    }

    const onTimeout = () => {
      socket.destroy()
      finish(true)
    }
    /** @param {Buffer} chunk */
    const onData = (chunk) => {
      received += chunk.length
      if (received > maxDrainBytes) {
        socket.destroy()
        finish(true)
      }
    }
    const onEnd = () => finish(false)
    const onAbort = () => finish(true)

    socket.setTimeout(idleTimeoutMs, onTimeout)
    socket.on('data', onData)
    socket.once('end', onEnd)
    socket.once('close', onAbort)
    socket.once('error', onAbort)
    if (socket.destroyed) onAbort()
    else if (socket.readableEnded) onEnd()
    else socket.resume()
  })
}

/**
 * Streams incoming bytes into `target` until EOF. If the request exceeds `maxBytes`, stops
 * writing to disk and drains up to `maxBytes + DRAIN_SLACK_BYTES` so the client receives the
 * size error instead of a reset.
 * @param {import('node:net').Socket} socket
 * @param {string} target
 * @param {number} maxBytes
 * @param {number} idleTimeoutMs
 * @returns {Promise<{ received: number; tooLarge: boolean; aborted: boolean; writeError: Error | null }>}
 */
function receiveToFile(socket, target, maxBytes, idleTimeoutMs) {
  return new Promise((resolve) => {
    const fileStream = createWriteStream(target, { mode: 0o600 })
    const maxDrainBytes = maxBytes + DRAIN_SLACK_BYTES
    let received = 0
    let tooLarge = false
    let done = false
    /** @type {Error | null} */
    let writeError = null

    fileStream.on('error', (error) => {
      writeError = error
    })

    const cleanup = () => {
      socket.setTimeout(0)
      socket.off('timeout', onTimeout)
      socket.off('data', onData)
      socket.off('end', onEnd)
      socket.off('close', onAbort)
      socket.off('error', onAbort)
    }

    /** @param {boolean} aborted */
    const finish = (aborted) => {
      if (done) return
      done = true
      cleanup()
      resolve({ received, tooLarge, aborted, writeError })
    }

    const onTimeout = () => {
      fileStream.destroy()
      socket.destroy()
      finish(true)
    }

    /** @param {Buffer} chunk */
    const onData = (chunk) => {
      if (done) return
      received += chunk.length
      if (received > maxDrainBytes) {
        fileStream.destroy()
        socket.destroy()
        finish(true)
        return
      }
      if (received > maxBytes) {
        if (!tooLarge) {
          tooLarge = true
          fileStream.destroy()
          if (!socket.destroyed) socket.resume()
        }
        return
      }
      if (writeError) {
        if (!socket.destroyed) socket.resume()
        return
      }
      if (!fileStream.write(chunk)) {
        socket.pause()
        const onDrain = () => {
          fileStream.off('error', onDrainError)
          if (!done && !tooLarge && !socket.destroyed) socket.resume()
        }
        /** @param {Error} error */
        const onDrainError = (error) => {
          fileStream.off('drain', onDrain)
          writeError = error
          if (!done && !socket.destroyed) socket.resume()
        }
        fileStream.once('drain', onDrain)
        fileStream.once('error', onDrainError)
      }
    }

    const onEnd = () => {
      if (done) return
      if (tooLarge || writeError) {
        fileStream.destroy()
        finish(false)
        return
      }
      cleanup()
      fileStream.once('finish', () => finish(false))
      fileStream.once('error', (error) => {
        writeError = error
        finish(false)
      })
      fileStream.end()
    }

    const onAbort = () => {
      fileStream.destroy()
      finish(true)
    }

    socket.setTimeout(idleTimeoutMs, onTimeout)
    socket.on('data', onData)
    socket.once('end', onEnd)
    socket.once('close', onAbort)
    socket.once('error', onAbort)
    if (socket.destroyed) onAbort()
    else if (socket.readableEnded) onEnd()
    else socket.resume()
  })
}

/**
 * Streams a signed file to the client without ending the socket so the broker can delete the
 * temp directory and clear `busy` before sending FIN.
 * @param {import('node:net').Socket} socket
 * @param {string} file
 */
function streamResponseFile(socket, file) {
  return new Promise((resolve, reject) => {
    const stream = createReadStream(file)
    let settled = false
    const cleanup = () => {
      socket.off('close', onSocketClose)
      socket.off('error', onSocketError)
    }
    const onSocketClose = () => {
      if (settled) return
      settled = true
      cleanup()
      stream.destroy()
      resolve(undefined)
    }
    /** @param {Error} error */
    const onSocketError = (error) => {
      if (settled) return
      settled = true
      cleanup()
      stream.destroy()
      reject(error)
    }
    stream.once('error', (error) => {
      if (settled) return
      settled = true
      cleanup()
      reject(error)
    })
    stream.once('end', () => {
      if (settled) return
      settled = true
      cleanup()
      resolve(undefined)
    })
    socket.once('close', onSocketClose)
    socket.once('error', onSocketError)
    stream.pipe(socket, { end: false })
  })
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
    socket.pause()
    sockets.add(socket)
    socket.once('close', () => sockets.delete(socket))
    socket.on('error', () => {})

    const acquired = !busy
    if (acquired) busy = true
    /** @type {string | null} */
    let jobDir = null
    /** @type {string | null} */
    let errorToSend = null
    let headerSent = false

    try {
      if (!acquired) {
        const drained = await drainSocket(socket, maxBytes + DRAIN_SLACK_BYTES, idleTimeoutMs)
        if (drained.aborted) return
        errorToSend = 'another signing request is in progress.'
        return
      }
      if (signedCount >= maxSigns) {
        const drained = await drainSocket(socket, maxBytes + DRAIN_SLACK_BYTES, idleTimeoutMs)
        if (drained.aborted) return
        errorToSend = `signing limit reached (${maxSigns}).`
        return
      }
      jobDir = await mkdtemp(join(workDir, 'job-'))
      const target = join(jobDir, 'target.exe')
      const received = await receiveToFile(socket, target, maxBytes, idleTimeoutMs)
      if (received.aborted) return
      if (received.tooLarge) {
        errorToSend = `request size must be between 1 and ${maxBytes} bytes.`
        return
      }
      if (received.writeError) {
        errorToSend = received.writeError.message
        return
      }
      if (received.received === 0) {
        errorToSend = 'request is empty.'
        return
      }
      if (!(await isPeFile(target, received.received))) {
        errorToSend = 'not a PE executable.'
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
        errorToSend = 'signed output is invalid.'
        return
      }
      if (socket.destroyed || !socket.writable) return
      headerSent = true
      socket.write(`${JSON.stringify({ ok: true, size: signedInfo.size })}\n`)
      await streamResponseFile(socket, target)
    } catch (error) {
      if (headerSent) {
        if (!socket.destroyed) socket.destroy()
      } else {
        const reason = redact(error instanceof Error ? error.message : String(error), secrets)
        // The client reads a short reply only, so the log carries the tool's whole output.
        console.error(reason)
        errorToSend = reason.split('\n', 1)[0] ?? ''
      }
    } finally {
      if (jobDir) await rm(jobDir, { recursive: true, force: true })
      if (acquired) busy = false
      if (!headerSent && errorToSend !== null) sendError(socket, errorToSend)
      else if (!socket.destroyed) socket.end()
    }
  }

  const server = createServer({ allowHalfOpen: true }, (socket) => {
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
