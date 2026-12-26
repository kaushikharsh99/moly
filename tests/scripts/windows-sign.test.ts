import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync
} from 'node:fs'
import { tmpdir } from 'node:os'
import { delimiter, join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import {
  CODE_SIGN_TOOL_VAR,
  esignerConfig,
  esignerSetup,
  quoteArgFileEntry,
  signArgFileContent,
  signArgs,
  signed,
  signWithEsigner,
  socketSigningConfig
} from '../../scripts/windows-sign.mjs'

const env = {
  [CODE_SIGN_TOOL_VAR]: '/tools/CodeSignTool',
  ES_USERNAME: 'signer@example.com',
  ES_PASSWORD: ' pass word ',
  ES_CREDENTIAL_ID: 'cred-1',
  ES_TOTP_SECRET: 'totp-secret'
}

describe('esignerSetup', () => {
  it('names every value that is missing or blank, and none of the values', () => {
    const error = (() => {
      try {
        esignerSetup({ ...env, ES_PASSWORD: '  ', ES_TOTP_SECRET: undefined })
      } catch (thrown) {
        return thrown instanceof Error ? thrown.message : ''
      }
      return ''
    })()
    expect(error).toMatch(/^ES_PASSWORD, ES_TOTP_SECRET not set\./)
    expect(error).not.toContain('signer@example.com')
  })

  it('keeps the values as given, spaces in a password included', () => {
    expect(esignerSetup(env)).toEqual({
      tool: '/tools/CodeSignTool',
      username: 'signer@example.com',
      password: ' pass word ',
      credentialId: 'cred-1',
      totpSecret: 'totp-secret'
    })
  })
})

describe('quoteArgFileEntry', () => {
  it('escapes backslashes and double quotes for Picocli @argfiles', () => {
    expect(quoteArgFileEntry('-password=a\\"b c')).toBe('"-password=a\\\\\\"b c"')
  })

  it.each(['line\none', 'line\rtwo', 'nul\0byte'])('rejects %j', (value) => {
    expect(() => quoteArgFileEntry(value)).toThrow('newlines or NUL bytes')
  })
})

describe('signArgFileContent', () => {
  it('encodes all eSigner values and the target path for CodeSignTool', () => {
    expect(signArgFileContent(esignerSetup(env), 'C:\\out\\Moly.exe')).toBe(
      [
        'sign',
        '"-username=signer@example.com"',
        '"-password= pass word "',
        '"-credential_id=cred-1"',
        '"-totp_secret=totp-secret"',
        '"-input_file_path=C:\\\\out\\\\Moly.exe"',
        '-override=true'
      ].join('\n')
    )
  })
})

describe('signArgs', () => {
  it('passes CodeSignTool arguments via an @argfile with no credentials in argv', () => {
    const args = signArgs('/tools/jar/code_sign_tool-1.3.2.jar', '/tmp/moly-sign/sign.args')
    expect(args).toEqual([
      '-Dfile.encoding=UTF-8',
      '-jar',
      '/tools/jar/code_sign_tool-1.3.2.jar',
      '@/tmp/moly-sign/sign.args'
    ])
    expect(args.join(' ')).not.toContain('signer@example.com')
    expect(args.join(' ')).not.toContain('totp-secret')
  })
})

describe('signed', () => {
  it('takes a clean exit as signed', () => {
    expect(signed({ code: 0, stdout: 'Code signed successfully', stderr: '' })).toBe(true)
  })

  it.each([
    { code: 1, stdout: '', stderr: '' },
    { code: 0, stdout: 'Error: invalid credentials', stderr: '' },
    { code: 0, stdout: '', stderr: 'java.lang.IllegalStateException' },
    { code: 0, stdout: 'Missing required option: credential_id', stderr: '' },
    { code: 0, stdout: 'This code object cannot be signed using eSigner', stderr: '' }
  ])('takes $code / $stdout$stderr as a failure', (result) => {
    expect(signed(result)).toBe(false)
  })
})

// The stand-in for Java is a shell script, and root can write to every folder.
describe.skipIf(process.platform === 'win32' || process.getuid?.() === 0)('signWithEsigner', () => {
  it('runs CodeSignTool where it can write its log, and leaves no log behind', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'moly-sign-test-'))
    const startedIn = process.cwd()
    try {
      mkdirSync(join(dir, 'tool', 'jar'), { recursive: true })
      writeFileSync(join(dir, 'tool', 'jar', 'code_sign_tool-1.3.2.jar'), '')
      // Like CodeSignTool, which logs to ./logs and exits with 0 when it cannot.
      writeFileSync(
        join(dir, 'java'),
        '#!/bin/sh\nmkdir ./logs || echo java.io.IOException\npwd > "$RAN_IN"\n',
        { mode: 0o755 }
      )
      vi.stubEnv('PATH', `${dir}${delimiter}${process.env['PATH']}`)
      vi.stubEnv('RAN_IN', join(dir, 'ran-in'))
      vi.spyOn(console, 'log').mockImplementation(() => {})
      mkdirSync(join(dir, 'read-only'), { mode: 0o500 })
      process.chdir(join(dir, 'read-only'))
      await signWithEsigner(
        join(dir, 'Moly.exe'),
        esignerSetup({ ...env, [CODE_SIGN_TOOL_VAR]: join(dir, 'tool') })
      )
      expect(existsSync(readFileSync(join(dir, 'ran-in'), 'utf8').trim())).toBe(false)
    } finally {
      process.chdir(startedIn)
      vi.unstubAllEnvs()
      vi.restoreAllMocks()
      chmodSync(join(dir, 'read-only'), 0o700)
      rmSync(dir, { recursive: true, force: true })
    }
  })
})

describe('esignerConfig and socketSigningConfig', () => {
  it('forces signing with one SHA-256 signature per file', () => {
    const direct = esignerConfig(esignerSetup(env))
    expect(direct.forceCodeSigning).toBe(true)
    expect(direct.win?.signtoolOptions?.signingHashAlgorithms).toEqual(['sha256'])
    expect(typeof direct.win?.signtoolOptions?.sign).toBe('function')

    const socket = socketSigningConfig('/tmp/sign.sock')
    expect(socket.forceCodeSigning).toBe(true)
    expect(socket.win?.signtoolOptions?.signingHashAlgorithms).toEqual(['sha256'])
    expect(typeof socket.win?.signtoolOptions?.sign).toBe('function')
  })
})
