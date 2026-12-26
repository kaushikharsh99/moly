import { chmod, mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises'
import { createConnection } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { isPeFile, startSigningBroker } from '../../scripts/windows-sign-broker.mjs'
import { CODE_SIGN_TOOL_VAR, esignerSetup, signOverSocket } from '../../scripts/windows-sign.mjs'

const setup = esignerSetup({
  [CODE_SIGN_TOOL_VAR]: '/tools/CodeSignTool',
  ES_USERNAME: 'signer@example.com',
  ES_PASSWORD: 'super-secret-password',
  ES_CREDENTIAL_ID: 'cred-secret-id',
  ES_TOTP_SECRET: 'totp-secret-value'
})

function fakePe(payload = 'unsigned'): Buffer {
  const header = Buffer.alloc(0x80)
  header[0] = 0x4d
  header[1] = 0x5a
  header.writeUInt32LE(0x40, 0x3c)
  header.write('PE\0\0', 0x40, 'binary')
  return Buffer.concat([header, Buffer.from(payload, 'utf8')])
}

function sendRaw(socketPath: string, payload: Buffer): Promise<string> {
  return new Promise((resolve, reject) => {
    const socket = createConnection(socketPath)
    const chunks: Buffer[] = []
    socket.on('data', (chunk) => chunks.push(chunk))
    socket.once('error', reject)
    socket.once('end', () => resolve(Buffer.concat(chunks).toString('utf8')))
    socket.end(payload)
  })
}

describe('isPeFile', () => {
  let dir = ''

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'moly-pe-test-'))
  })

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true })
  })

  it('accepts a valid PE header and rejects non-PE files', async () => {
    const good = join(dir, 'good.exe')
    const pe = fakePe()
    await writeFile(good, pe)
    expect(await isPeFile(good, pe.length)).toBe(true)

    const badMagic = join(dir, 'bad.exe')
    const mzOnly = Buffer.alloc(0x80)
    mzOnly[0] = 0x4d
    mzOnly[1] = 0x5a
    mzOnly.writeUInt32LE(0x40, 0x3c)
    await writeFile(badMagic, mzOnly)
    expect(await isPeFile(badMagic, mzOnly.length)).toBe(false)

    const badOffset = join(dir, 'oob.exe')
    const oob = Buffer.alloc(0x80)
    oob[0] = 0x4d
    oob[1] = 0x5a
    oob.writeUInt32LE(0x400, 0x3c)
    await writeFile(badOffset, oob)
    expect(await isPeFile(badOffset, oob.length)).toBe(false)
  })
})

describe('startSigningBroker and signOverSocket', () => {
  let dir = ''

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'moly-broker-test-'))
  })

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true })
  })

  it('signs PE files over the Unix socket and replaces them atomically', async () => {
    const socketPath = join(dir, 'sign.sock')
    const seen: string[] = []
    const broker = await startSigningBroker({
      socketPath,
      setup,
      maxSigns: 2,
      sign: async (file) => {
        seen.push(file)
        const bytes = await readFile(file)
        await writeFile(file, Buffer.concat([bytes, Buffer.from(':signed')]))
      }
    })
    try {
      const target = join(dir, 'Moly.exe')
      const original = fakePe('hello')
      await writeFile(target, original, { mode: 0o755 })
      await chmod(target, 0o755)
      await signOverSocket(target, socketPath)

      expect(await readFile(target)).toEqual(Buffer.concat([original, Buffer.from(':signed')]))
      expect(broker.getSignedCount()).toBe(1)
      expect(seen[0]).not.toBe(target)
    } finally {
      await broker.close()
    }
  })

  it('rejects symlinks, non-PE files, and requests past maxSigns without corrupting inputs', async () => {
    const socketPath = join(dir, 'sign.sock')
    const broker = await startSigningBroker({
      socketPath,
      setup,
      maxSigns: 1,
      sign: async (file) => {
        const bytes = await readFile(file)
        await writeFile(file, Buffer.concat([bytes, Buffer.from(':ok')]))
      }
    })
    try {
      const real = join(dir, 'real.exe')
      await writeFile(real, fakePe())
      const link = join(dir, 'link.exe')
      await symlink(real, link)
      await expect(signOverSocket(link, socketPath)).rejects.toThrow('not a regular file')

      const notPe = join(dir, 'plain.bin')
      await writeFile(notPe, 'not a pe executable')
      await expect(signOverSocket(notPe, socketPath)).rejects.toThrow('not a PE executable')
      expect(await readFile(notPe, 'utf8')).toBe('not a pe executable')
      expect(broker.getSignedCount()).toBe(0)

      await signOverSocket(real, socketPath)
      expect(broker.getSignedCount()).toBe(1)

      const second = join(dir, 'second.exe')
      const secondBytes = fakePe('two')
      await writeFile(second, secondBytes)
      await expect(signOverSocket(second, socketPath)).rejects.toThrow('signing limit reached')
      expect(await readFile(second)).toEqual(secondBytes)
    } finally {
      await broker.close()
    }
  })

  it('drains refused large requests before answering with the exact error', async () => {
    const socketPath = join(dir, 'sign.sock')
    const broker = await startSigningBroker({
      socketPath,
      setup,
      maxSigns: 1,
      maxBytes: 2048,
      sign: async (file) => {
        const bytes = await readFile(file)
        await writeFile(file, Buffer.concat([bytes, Buffer.from(':ok')]))
      }
    })
    try {
      const largeNonPe = join(dir, 'big.bin')
      await writeFile(largeNonPe, Buffer.alloc(1500, 0x41))
      await expect(signOverSocket(largeNonPe, socketPath)).rejects.toThrow('not a PE executable')

      const overMax = await sendRaw(socketPath, Buffer.alloc(4096, 0x42))
      expect(JSON.parse(overMax)).toEqual({
        ok: false,
        error: 'request size must be between 1 and 2048 bytes.'
      })

      const bigOverMaxSocket = join(dir, 'big-max.sock')
      const bigOverMaxBroker = await startSigningBroker({
        socketPath: bigOverMaxSocket,
        setup,
        maxBytes: 256 * 1024
      })
      try {
        const bigOverMax = await sendRaw(bigOverMaxSocket, Buffer.alloc(300 * 1024, 0x43))
        expect(JSON.parse(bigOverMax)).toEqual({
          ok: false,
          error: `request size must be between 1 and ${256 * 1024} bytes.`
        })
      } finally {
        await bigOverMaxBroker.close()
      }

      const empty = await sendRaw(socketPath, Buffer.alloc(0))
      expect(JSON.parse(empty)).toEqual({ ok: false, error: 'request is empty.' })

      const target = join(dir, 'valid.exe')
      await writeFile(target, fakePe('x'.repeat(512)))
      await signOverSocket(target, socketPath)

      const extraLarge = join(dir, 'extra.exe')
      await writeFile(extraLarge, fakePe('y'.repeat(512)))
      await expect(signOverSocket(extraLarge, socketPath)).rejects.toThrow('signing limit reached')
    } finally {
      await broker.close()
    }
  })

  it('rejects a second concurrent request cleanly after reading it', async () => {
    const socketPath = join(dir, 'sign.sock')
    let releaseSign: () => void = () => {}
    let signStarted: () => void = () => {}
    const started = new Promise<void>((resolve) => {
      signStarted = resolve
    })
    const gate = new Promise<void>((resolve) => {
      releaseSign = resolve
    })
    const broker = await startSigningBroker({
      socketPath,
      setup,
      maxSigns: 2,
      sign: async () => {
        signStarted()
        await gate
      }
    })
    try {
      const first = join(dir, 'first.exe')
      const second = join(dir, 'second.exe')
      await writeFile(first, fakePe('first'))
      await writeFile(second, fakePe('second'))

      const firstPromise = signOverSocket(first, socketPath)
      await started
      await expect(signOverSocket(second, socketPath)).rejects.toThrow(
        'another signing request is in progress'
      )
      releaseSign()
      await firstPromise
    } finally {
      releaseSign()
      await broker.close()
    }
  })

  it('redacts eSigner secrets from errors returned over the socket', async () => {
    const socketPath = join(dir, 'sign.sock')
    const broker = await startSigningBroker({
      socketPath,
      setup,
      sign: async () => {
        throw new Error(
          `auth failed for ${setup.username} ${setup.password} ${setup.credentialId} ${setup.totpSecret}`
        )
      }
    })
    try {
      const target = join(dir, 'Moly.exe')
      await writeFile(target, fakePe())
      let message = ''
      try {
        await signOverSocket(target, socketPath)
      } catch (error) {
        message = error instanceof Error ? error.message : String(error)
      }
      expect(message).toContain('auth failed')
      expect(message).not.toContain(setup.username)
      expect(message).not.toContain(setup.password)
      expect(message).not.toContain(setup.credentialId)
      expect(message).not.toContain(setup.totpSecret)
    } finally {
      await broker.close()
    }
  })

  it('answers a long failure with its first line and logs all of it without the secrets', async () => {
    const socketPath = join(dir, 'sign.sock')
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {})
    const broker = await startSigningBroker({
      socketPath,
      setup,
      sign: async () => {
        throw new Error(
          `CodeSignTool did not sign target.exe (exit code 0):\n${'\tat a.Java.frame(A.java:1)\n'.repeat(400)}for ${setup.password}`
        )
      }
    })
    try {
      const target = join(dir, 'Moly.exe')
      await writeFile(target, fakePe())
      await expect(signOverSocket(target, socketPath)).rejects.toThrow(
        'CodeSignTool did not sign target.exe (exit code 0)'
      )
      const log = logged.mock.calls.join('\n')
      expect(log.match(/A\.java:1/g)).toHaveLength(400)
      expect(log).toContain('\nfor ')
      expect(log).not.toContain(setup.password)
    } finally {
      logged.mockRestore()
      await broker.close()
    }
  })
})
