import { describe, expect, it } from 'vitest'
import {
  CODE_SIGN_TOOL_VAR,
  esignerConfig,
  esignerSetup,
  quoteArgFileEntry,
  signArgFileContent,
  signArgs,
  signed,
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
    { code: 0, stdout: 'Missing required option: credential_id', stderr: '' }
  ])('takes $code / $stdout$stderr as a failure', (result) => {
    expect(signed(result)).toBe(false)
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
