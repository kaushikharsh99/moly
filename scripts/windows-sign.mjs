// @ts-check
// Signs Windows files with SSL.com's CodeSignTool against eSigner, the cloud key store that holds
// the code-signing certificate. Credentials travel via a 0600 Picocli @argfile instead of java
// argv flags and are stripped from java's environment. CI runs packaging as an unprivileged user
// and calls signOverSocket against windows-sign-broker.mjs so credentials never enter that user.
import { createReadStream, createWriteStream } from 'node:fs'
import { chmod, lstat, mkdtemp, rename, rm, writeFile } from 'node:fs/promises'
import { createConnection } from 'node:net'
import { randomBytes } from 'node:crypto'
import { tmpdir } from 'node:os'
import { basename, dirname, join } from 'node:path'
import { readdir } from 'node:fs/promises'
import { redact } from './mac-release-core.mjs'
import { run } from './mac-steps.mjs'

// The folder CodeSignTool was unpacked to; it also reads its settings from there.
export const CODE_SIGN_TOOL_VAR = 'CODE_SIGN_TOOL_PATH'
export const ESIGNER_VARS = ['ES_USERNAME', 'ES_PASSWORD', 'ES_CREDENTIAL_ID', 'ES_TOTP_SECRET']
export const MAX_SIGN_FILE_BYTES = 512 * 1024 * 1024
export const MAX_HEADER_BYTES = 4096

// CodeSignTool can print a failure and still exit with code 0.
const FAILURE = /Error|Exception|Missing required option|Unmatched arguments/

/** @typedef {{ tool: string; username: string; password: string; credentialId: string; totpSecret: string }} EsignerSetup */

/**
 * @param {Record<string, string | undefined>} env
 * @returns {EsignerSetup}
 */
export function esignerSetup(env) {
  /** @param {string} name */
  const value = (name) => env[name] ?? ''
  const missing = [CODE_SIGN_TOOL_VAR, ...ESIGNER_VARS].filter((name) => value(name).trim() === '')
  if (missing.length > 0)
    throw new Error(
      `${missing.join(', ')} not set. Windows signing needs ${CODE_SIGN_TOOL_VAR}, the folder SSL.com's CodeSignTool is unpacked to, and the eSigner sign-in in ${ESIGNER_VARS.join(', ')}.`
    )
  return {
    tool: value(CODE_SIGN_TOOL_VAR),
    username: value('ES_USERNAME'),
    password: value('ES_PASSWORD'),
    credentialId: value('ES_CREDENTIAL_ID'),
    totpSecret: value('ES_TOTP_SECRET')
  }
}

/**
 * Quotes one Picocli @argfile token. Picocli 4.6.1 splits quoted tokens on embedded newlines and
 * interprets backslash escapes inside double quotes.
 * @param {string} value
 */
export function quoteArgFileEntry(value) {
  if (/[\r\n\0]/.test(value))
    throw new Error('Windows signing arguments cannot contain newlines or NUL bytes.')
  return `"${value.replaceAll('\\', '\\\\').replaceAll('"', '\\"')}"`
}

/**
 * @param {EsignerSetup} setup
 * @param {string} file signed in place
 */
export function signArgFileContent(setup, file) {
  return [
    'sign',
    quoteArgFileEntry(`-username=${setup.username}`),
    quoteArgFileEntry(`-password=${setup.password}`),
    quoteArgFileEntry(`-credential_id=${setup.credentialId}`),
    quoteArgFileEntry(`-totp_secret=${setup.totpSecret}`),
    quoteArgFileEntry(`-input_file_path=${file}`),
    '-override=true'
  ].join('\n')
}

/**
 * Arguments for `java`, keeping all eSigner credentials inside `argFile`.
 * @param {string} jar
 * @param {string} argFile
 */
export function signArgs(jar, argFile) {
  return ['-Dfile.encoding=UTF-8', '-jar', jar, `@${argFile}`]
}

/**
 * @param {{ code: number; stdout: string; stderr: string }} result of CodeSignTool
 */
export function signed(result) {
  return result.code === 0 && !FAILURE.test(`${result.stdout}\n${result.stderr}`)
}

/** @param {EsignerSetup} setup */
export function secretsOf(setup) {
  return [setup.username, setup.password, setup.credentialId, setup.totpSecret].sort(
    (a, b) => b.length - a.length
  )
}

/** @param {string} tool */
async function codeSignToolJar(tool) {
  const jars = (await readdir(join(tool, 'jar'))).filter((name) =>
    /^code_sign_tool-.+\.jar$/.test(name)
  )
  const [only] = jars
  if (jars.length !== 1 || !only)
    throw new Error(
      `expected one code_sign_tool jar in ${join(tool, 'jar')}, found ${jars.length}.`
    )
  return join(tool, 'jar', only)
}

/**
 * @param {Record<string, string | undefined>} env
 * @param {string} tool
 * @returns {NodeJS.ProcessEnv}
 */
function javaEnv(env, tool) {
  /** @type {NodeJS.ProcessEnv} */
  const next = { ...env, [CODE_SIGN_TOOL_VAR]: tool }
  for (const name of ESIGNER_VARS) delete next[name]
  return next
}

/**
 * @param {string} file
 * @param {EsignerSetup} setup
 */
export async function signWithEsigner(file, setup) {
  const jar = await codeSignToolJar(setup.tool)
  const dir = await mkdtemp(join(tmpdir(), 'moly-sign-'))
  const argFile = join(dir, 'sign.args')
  try {
    await writeFile(argFile, `${signArgFileContent(setup, file)}\n`, {
      encoding: 'utf8',
      mode: 0o600
    })
    const result = await run('java', signArgs(jar, argFile), {
      env: javaEnv(process.env, setup.tool)
    }).catch((error) => {
      throw new Error(
        `could not start java to sign ${basename(file)}; CodeSignTool needs Java 11 or newer: ${redact(error instanceof Error ? error.message : String(error), secretsOf(setup))}`
      )
    })
    if (!signed(result))
      throw new Error(
        `CodeSignTool did not sign ${basename(file)} (exit code ${result.code}):\n${redact(`${result.stdout}\n${result.stderr}`.trim(), secretsOf(setup))}`
      )
    console.log(`Signed ${basename(file)}`)
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
}

/**
 * @param {object} header
 * @returns {Buffer}
 */
export function encodeFrameHeader(header) {
  const body = Buffer.from(JSON.stringify(header), 'utf8')
  if (body.length === 0 || body.length > MAX_HEADER_BYTES)
    throw new Error('signing frame header is out of bounds.')
  const prefix = Buffer.allocUnsafe(4)
  prefix.writeUInt32BE(body.length, 0)
  return Buffer.concat([prefix, body])
}

/**
 * Buffers socket reads so leftover bytes after a length-prefixed header are not lost before
 * streaming the frame payload to disk.
 * @param {import('node:net').Socket} socket
 */
export function createSocketReader(socket) {
  /** @type {Buffer[]} */
  const chunks = []
  let buffered = 0
  let ended = false
  /** @type {Error | null} */
  let failed = null
  /** @type {(() => void) | null} */
  let wake = null

  const notify = () => {
    const fn = wake
    wake = null
    if (fn) fn()
  }

  const HIGH_WATER_BYTES = 16 * 1024 * 1024
  const LOW_WATER_BYTES = 4 * 1024 * 1024
  let paused = false

  /** @param {Buffer} chunk */
  const onData = (chunk) => {
    chunks.push(chunk)
    buffered += chunk.length
    if (!paused && buffered >= HIGH_WATER_BYTES) {
      paused = true
      socket.pause()
    }
    notify()
  }
  const maybeResume = () => {
    if (paused && buffered <= LOW_WATER_BYTES) {
      paused = false
      socket.resume()
    }
  }
  const onEnd = () => {
    ended = true
    notify()
  }
  /** @param {Error} error */
  const onError = (error) => {
    failed = error
    notify()
  }
  const onClose = () => {
    ended = true
    notify()
  }

  socket.on('data', onData)
  socket.on('end', onEnd)
  socket.on('error', onError)
  socket.on('close', onClose)

  /** @returns {Promise<void>} */
  const wait = () =>
    new Promise((resolve) => {
      wake = resolve
    })

  /** @param {number} count */
  async function readExact(count) {
    while (buffered < count) {
      if (failed) throw failed
      if (ended) throw new Error('signing socket closed before sending the full frame.')
      await wait()
    }
    const out = Buffer.allocUnsafe(count)
    let offset = 0
    while (offset < count) {
      const head = chunks[0]
      if (!head) break
      const take = Math.min(head.length, count - offset)
      head.copy(out, offset, 0, take)
      offset += take
      buffered -= take
      if (take === head.length) chunks.shift()
      else chunks[0] = head.subarray(take)
    }
    maybeResume()
    return out
  }

  /**
   * @param {string} dest
   * @param {number} expectedSize
   * @param {{ rejectTrailing?: boolean }} [options]
   */
  async function readToFile(dest, expectedSize, { rejectTrailing = false } = {}) {
    const stream = createWriteStream(dest, { mode: 0o600 })
    /** @type {Error | null} */
    let streamError = null
    stream.on('error', (error) => {
      streamError = error
    })
    let written = 0
    try {
      while (written < expectedSize) {
        if (streamError) throw streamError
        if (failed) throw failed
        if (chunks.length === 0) {
          if (ended) throw new Error('signing socket closed before sending the full payload.')
          await wait()
          continue
        }
        const head = chunks.shift()
        if (!head) continue
        buffered -= head.length
        const remaining = expectedSize - written
        const slice = head.length > remaining ? head.subarray(0, remaining) : head
        if (head.length > remaining) {
          const rest = head.subarray(remaining)
          chunks.unshift(rest)
          buffered += rest.length
        }
        maybeResume()
        if (!stream.write(slice)) {
          await new Promise((resolve, reject) => {
            const onDrain = () => {
              stream.off('error', onErr)
              resolve(undefined)
            }
            /** @param {Error} error */
            const onErr = (error) => {
              stream.off('drain', onDrain)
              reject(error)
            }
            stream.once('drain', onDrain)
            stream.once('error', onErr)
          })
        }
        written += slice.length
      }
      if (rejectTrailing && buffered > 0) throw new Error('unexpected trailing bytes in request.')
      if (streamError) throw streamError
      await new Promise((resolve, reject) => {
        stream.once('finish', () => resolve(undefined))
        stream.once('error', reject)
        stream.end()
      })
    } catch (error) {
      stream.destroy()
      throw error
    }
  }

  function dispose() {
    socket.off('data', onData)
    socket.off('end', onEnd)
    socket.off('error', onError)
    socket.off('close', onClose)
  }

  return { readExact, readToFile, dispose }
}

/**
 * @param {ReturnType<typeof createSocketReader>} reader
 * @returns {Promise<Record<string, unknown>>}
 */
export async function readFrameHeader(reader) {
  const length = (await reader.readExact(4)).readUInt32BE(0)
  if (length === 0 || length > MAX_HEADER_BYTES)
    throw new Error('signing frame header length is out of bounds.')
  const parsed = JSON.parse((await reader.readExact(length)).toString('utf8'))
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed))
    throw new Error('signing frame header must be a JSON object.')
  return /** @type {Record<string, unknown>} */ (parsed)
}

/**
 * @param {import('node:net').Socket} socket
 * @param {string} file
 */
export async function writeFileToSocket(socket, file) {
  await new Promise((resolve, reject) => {
    const stream = createReadStream(file)
    /** @param {Error} error */
    const onSocketError = (error) => {
      stream.destroy()
      reject(error)
    }
    stream.on('error', (error) => {
      socket.off('error', onSocketError)
      reject(error)
    })
    socket.on('error', onSocketError)
    stream.on('end', () => {
      socket.off('error', onSocketError)
      resolve(undefined)
    })
    stream.pipe(socket, { end: false })
  })
}

/**
 * Sends a file over a Unix domain socket to `windows-sign-broker.mjs` and atomically replaces it
 * with the signed bytes.
 * @param {string} file
 * @param {string} socketPath
 */
export async function signOverSocket(file, socketPath) {
  const info = await lstat(file)
  if (info.isSymbolicLink() || !info.isFile())
    throw new Error(`${basename(file)} is not a regular file.`)
  if (info.size === 0 || info.size > MAX_SIGN_FILE_BYTES)
    throw new Error(`${basename(file)} size (${info.size}) is out of bounds for signing.`)

  const socket = createConnection(socketPath)
  const reader = createSocketReader(socket)
  const tempFile = join(dirname(file), `.moly-signed-${randomBytes(8).toString('hex')}`)
  try {
    await new Promise((resolve, reject) => {
      socket.once('connect', () => {
        socket.off('error', reject)
        resolve(undefined)
      })
      socket.once('error', reject)
    })
    socket.write(encodeFrameHeader({ name: basename(file), size: info.size }))
    await writeFileToSocket(socket, file)
    const response = await readFrameHeader(reader)
    if (response.ok !== true) {
      const reason = typeof response.error === 'string' ? response.error : 'request rejected'
      throw new Error(`signing broker did not sign ${basename(file)}: ${reason}`)
    }
    const size = response.size
    if (
      typeof size !== 'number' ||
      !Number.isSafeInteger(size) ||
      size <= 0 ||
      size > MAX_SIGN_FILE_BYTES
    )
      throw new Error(`signing broker returned an invalid size for ${basename(file)}.`)
    await reader.readToFile(tempFile, size)
    await chmod(tempFile, info.mode & 0o777)
    await rename(tempFile, file)
    console.log(`Signed ${basename(file)}`)
  } catch (error) {
    await rm(tempFile, { force: true })
    throw error
  } finally {
    reader.dispose()
    socket.end()
  }
}

/**
 * The part of the build config that signs every Windows file through eSigner and fails the build
 * when one is left unsigned. One SHA-256 signature per file: each one counts against the eSigner
 * plan's signings.
 * @param {EsignerSetup} setup
 * @returns {import('electron-builder').Configuration}
 */
export function esignerConfig(setup) {
  return {
    forceCodeSigning: true,
    win: {
      signtoolOptions: {
        signingHashAlgorithms: ['sha256'],
        sign: (task) => signWithEsigner(task.path, setup)
      }
    }
  }
}

/**
 * @param {string} socketPath
 * @returns {import('electron-builder').Configuration}
 */
export function socketSigningConfig(socketPath) {
  return {
    forceCodeSigning: true,
    win: {
      signtoolOptions: {
        signingHashAlgorithms: ['sha256'],
        sign: (task) => signOverSocket(task.path, socketPath)
      }
    }
  }
}
