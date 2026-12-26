// @ts-check
// Signs Windows files with SSL.com's CodeSignTool against eSigner, the cloud key store that holds
// the code-signing certificate. Credentials travel via a 0600 Picocli @argfile instead of java
// argv flags and are stripped from java's environment. CI runs packaging as an unprivileged user
// and calls signOverSocket against windows-sign-broker.mjs so credentials never enter that user.
import { randomBytes } from 'node:crypto'
import { createReadStream, createWriteStream } from 'node:fs'
import { chmod, lstat, mkdtemp, readdir, rename, rm, writeFile } from 'node:fs/promises'
import { createConnection } from 'node:net'
import { tmpdir } from 'node:os'
import { basename, dirname, join, resolve as absolute } from 'node:path'
import { redact } from './mac-release-core.mjs'
import { run } from './mac-steps.mjs'

// The folder CodeSignTool was unpacked to; it also reads its settings from there.
export const CODE_SIGN_TOOL_VAR = 'CODE_SIGN_TOOL_PATH'
export const ESIGNER_VARS = ['ES_USERNAME', 'ES_PASSWORD', 'ES_CREDENTIAL_ID', 'ES_TOTP_SECRET']
export const MAX_SIGN_FILE_BYTES = 512 * 1024 * 1024
const MAX_RESPONSE_LINE_BYTES = 4096

// CodeSignTool can print a failure and still exit with code 0.
const FAILURE = /Error|Exception|Missing required option|Unmatched arguments|cannot be signed/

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
  const tool = absolute(setup.tool)
  const jar = await codeSignToolJar(tool)
  const dir = await mkdtemp(join(tmpdir(), 'moly-sign-'))
  const argFile = join(dir, 'sign.args')
  try {
    await writeFile(argFile, `${signArgFileContent(setup, absolute(file))}\n`, {
      encoding: 'utf8',
      mode: 0o600
    })
    // CodeSignTool logs to ./logs and prints an exception where it cannot.
    const result = await run('java', signArgs(jar, argFile), {
      cwd: dir,
      env: javaEnv(process.env, tool)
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
 * Pipes `file` to `socket` and ends the write side so a half-open server can read to EOF.
 * Stops reading immediately if the socket closes or errors.
 * @param {import('node:net').Socket} socket
 * @param {string} file
 * @param {boolean} end
 * @returns {() => void}
 */
function pipeFileToSocket(socket, file, end) {
  const stream = createReadStream(file)
  let stopped = false
  const stop = () => {
    if (stopped) return
    stopped = true
    socket.off('close', stop)
    socket.off('error', stop)
    stream.destroy()
  }
  socket.once('close', stop)
  socket.once('error', stop)
  stream.once('error', (error) => {
    stop()
    if (!socket.destroyed) socket.destroy(error)
  })
  stream.once('end', () => {
    socket.off('close', stop)
    socket.off('error', stop)
  })
  stream.pipe(socket, { end })
  return stop
}

/**
 * Reads a newline-terminated JSON response line and streams any following bytes to `tempFile`
 * until the broker closes its write side.
 * @param {import('node:net').Socket} socket
 * @param {string} tempFile
 * @param {number} maxBytes
 * @returns {Promise<{ ok: true } | { ok: false; error: string }>}
 */
function readBrokerResponse(socket, tempFile, maxBytes) {
  return new Promise((resolve, reject) => {
    /** @type {Buffer[]} */
    let headerChunks = []
    let headerBytes = 0
    let headerDone = false
    let expectedSize = 0
    let written = 0
    let settled = false
    let ended = false
    /** @type {import('node:fs').WriteStream | null} */
    let fileStream = null
    /** @type {Error | null} */
    let writeError = null

    /** @param {() => void} finish */
    const settle = (finish) => {
      if (settled) return
      settled = true
      cleanup()
      finish()
    }

    const cleanup = () => {
      socket.off('data', onData)
      socket.off('end', onEnd)
      socket.off('error', onError)
      socket.off('close', onClose)
    }

    /** @param {Error} error */
    const fail = (error) => {
      if (fileStream) fileStream.destroy()
      settle(() => reject(error))
    }

    /** @param {Buffer} chunk */
    const writePayload = (chunk) => {
      if (chunk.length === 0 || !fileStream || settled) return
      written += chunk.length
      if (written > expectedSize || written > maxBytes) {
        fail(new Error('signing broker sent more bytes than declared.'))
        return
      }
      if (!fileStream.write(chunk)) {
        socket.pause()
        const stream = fileStream
        const onDrain = () => {
          stream.off('error', onDrainError)
          if (!settled && !socket.destroyed) socket.resume()
        }
        /** @param {Error} error */
        const onDrainError = (error) => {
          stream.off('drain', onDrain)
          fail(error)
        }
        stream.once('drain', onDrain)
        stream.once('error', onDrainError)
      }
    }

    /** @param {Buffer} chunk */
    const onData = (chunk) => {
      if (settled) return
      if (headerDone) {
        writePayload(chunk)
        return
      }
      const newline = chunk.indexOf(0x0a)
      if (newline === -1) {
        headerBytes += chunk.length
        if (headerBytes > MAX_RESPONSE_LINE_BYTES) {
          fail(new Error('signing broker response header is too large.'))
          return
        }
        headerChunks.push(chunk)
        return
      }
      const headPart = chunk.subarray(0, newline)
      if (headerBytes + headPart.length > MAX_RESPONSE_LINE_BYTES) {
        fail(new Error('signing broker response header is too large.'))
        return
      }
      headerChunks.push(headPart)
      headerDone = true
      const rawLine = Buffer.concat(headerChunks).toString('utf8')
      headerChunks = []
      /** @type {unknown} */
      let parsed
      try {
        parsed = JSON.parse(rawLine)
      } catch {
        fail(new Error('signing broker returned an invalid response.'))
        return
      }
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        fail(new Error('signing broker returned an invalid response.'))
        return
      }
      const response = /** @type {Record<string, unknown>} */ (parsed)
      if (response.ok !== true) {
        const reason = typeof response.error === 'string' ? response.error : 'request rejected'
        settle(() => resolve({ ok: false, error: reason }))
        return
      }
      const size = response.size
      if (typeof size !== 'number' || !Number.isSafeInteger(size) || size <= 0 || size > maxBytes) {
        fail(new Error('signing broker returned an invalid size.'))
        return
      }
      expectedSize = size
      fileStream = createWriteStream(tempFile, { mode: 0o600 })
      fileStream.on('error', (error) => {
        writeError = error
      })
      writePayload(chunk.subarray(newline + 1))
    }

    const onEnd = () => {
      ended = true
      if (settled) return
      if (!headerDone) {
        fail(new Error('signing socket closed before responding.'))
        return
      }
      if (!fileStream) {
        fail(new Error('signing broker did not send a file.'))
        return
      }
      if (writeError) {
        fail(writeError)
        return
      }
      const stream = fileStream
      stream.once('error', fail)
      stream.once('finish', () => {
        if (writeError) {
          fail(writeError)
          return
        }
        if (written !== expectedSize) {
          fail(new Error('signing broker closed before sending the full file.'))
          return
        }
        settle(() => resolve({ ok: true }))
      })
      stream.end()
    }

    /** @param {Error} error */
    const onError = (error) => {
      if (!ended) fail(error)
    }

    const onClose = () => {
      if (!ended) fail(new Error('signing socket closed before responding.'))
    }

    socket.on('data', onData)
    socket.once('end', onEnd)
    socket.once('error', onError)
    socket.once('close', onClose)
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
  const tempFile = join(dirname(file), `.moly-signed-${randomBytes(8).toString('hex')}`)
  const responsePromise = readBrokerResponse(socket, tempFile, MAX_SIGN_FILE_BYTES)
  const stopUpload = pipeFileToSocket(socket, file, true)
  try {
    const response = await responsePromise
    if (!response.ok)
      throw new Error(`signing broker did not sign ${basename(file)}: ${response.error}`)
    await chmod(tempFile, info.mode & 0o777)
    await rename(tempFile, file)
    console.log(`Signed ${basename(file)}`)
  } catch (error) {
    await rm(tempFile, { force: true })
    throw error
  } finally {
    stopUpload()
    socket.destroy()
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
