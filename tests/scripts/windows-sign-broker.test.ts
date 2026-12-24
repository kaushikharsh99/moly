import { chmod, mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  isPeFile,
  safeLogName,
  startSigningBroker,
  validateSignRequest
} from '../../scripts/windows-sign-broker.mjs'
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

describe('safeLogName and validateSignRequest', () => {
  it('strips directory segments and unsafe characters', () => {
    expect(safeLogName('../../evil\nfile name.exe')).toBe('evil_file_name.exe')
    expect(safeLogName('')).toBe('file.exe')
  })

  it('rejects requests past the signing cap or with bad metadata', () => {
    expect(validateSignRequest({ name: 'a.exe', size: 10 }, 2, 2, 100)).toEqual({
      ok: false,
      error: 'signing limit reached (2).'
    })
    expect(validateSignRequest({ name: 1, size: 10 }, 0, 2, 100).ok).toBe(false)
    expect(validateSignRequest({ name: 'a.exe', size: 0 }, 0, 2, 100).ok).toBe(false)
    expect(validateSignRequest({ name: 'a.exe', size: 101 }, 0, 2, 100).ok).toBe(false)
    expect(validateSignRequest({ name: 'Moly.exe', size: 64 }, 0, 2, 100)).toEqual({
      ok: true,
      name: 'Moly.exe',
      size: 64
    })
  })
})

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
})
