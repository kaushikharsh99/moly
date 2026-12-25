import { describe, expect, it } from 'vitest'
import {
  isolationDenyRules,
  isolationTargets,
  type IsolationPlaces
} from '../../src/main/accounts/isolation'
import { defaultState } from '../../src/main/store'
import { resolveIdentity } from '../../src/shared/overrides'
import { isolationRefuses, type IsolationTarget } from '../../src/shared/isolation'
import type { Platform } from '../../src/shared/platform'
import type { AppState, SpaceIdentity } from '../../src/shared/types'

const HOME = '/Users/Test User'
const MAC: IsolationPlaces = { platform: 'mac', home: HOME, xdgConfigHome: undefined }
const WINDOWS_HOME = 'C:\\Users\\Test User'
const WINDOWS: IsolationPlaces = {
  platform: 'windows',
  home: WINDOWS_HOME,
  xdgConfigHome: undefined,
  appData: `${WINDOWS_HOME}\\AppData\\Roaming`,
  localAppData: `${WINDOWS_HOME}\\AppData\\Local`,
  secretsVault: `${WINDOWS_HOME}\\AppData\\Roaming\\Moly Lab\\secrets.vault.json`
}
const AT = '2026-11-10T00:00:00.000Z'
const ALWAYS = [
  `Read(/${HOME}/.codex/auth.json)`,
  `Edit(/${HOME}/.codex/auth.json)`,
  `Read(/${HOME}/.grok/auth.json)`,
  `Edit(/${HOME}/.grok/auth.json)`,
  `Read(/${HOME}/.claude/.credentials.json)`,
  `Edit(/${HOME}/.claude/.credentials.json)`
]
const KEYCHAIN = ['security', '/usr/bin/security'].flatMap((command) => [
  `Bash(${command} *find-*password*)`,
  `Bash(${command} *dump-keychain*)`,
  `Bash(${command} *export*)`,
  `Bash(${command} -i*)`,
  `Bash(${command} -* -i)`,
  `Bash(${command} -* -i *)`
])
const SUDO_PMSET = 'Bash(*sudo *pmset*)'
const GH_DEFAULT = [
  `Read(/${HOME}/.config/gh/**)`,
  `Edit(/${HOME}/.config/gh/**)`,
  `Bash(*${HOME}/.config/gh*)`
]

function fixture(): { state: AppState; identity: SpaceIdentity } {
  const state = defaultState()
  for (const vendor of ['claude', 'codex'] as const) {
    for (const suffix of ['primary', 'alternate', 'foreign']) {
      const id = `${vendor}-${suffix}`
      state.aiAccounts.push({
        id,
        vendor,
        configDir: `/stored/${id}`,
        label: id,
        email: null,
        createdAt: AT
      })
    }
  }
  for (const id of ['github-own', 'github-foreign']) {
    state.githubAccounts.push({ id, login: id, ghConfigDir: `/stored/${id}`, createdAt: AT })
  }
  const identity = state.spaces[0].identity
  identity.claudeAccountIds = ['claude-primary', 'claude-alternate']
  identity.codexAccountIds = ['codex-primary', 'codex-alternate']
  identity.githubAccountId = 'github-own'
  return { state, identity }
}

function windowsFixture(): { state: AppState; identity: SpaceIdentity } {
  const { state, identity } = fixture()
  for (const account of [...state.aiAccounts, ...state.githubAccounts]) {
    const folder = `C:\\stored\\${account.id}`
    if ('configDir' in account) account.configDir = folder
    else account.ghConfigDir = folder
  }
  return { state, identity }
}

function refusals(
  targets: IsolationTarget[],
  platform: Platform
): { command: (line: string) => boolean; read: (path: string) => boolean } {
  return {
    command: (line) =>
      isolationRefuses(
        { title: line, toolCall: { toolCallId: 't', kind: 'execute' } },
        targets,
        platform
      ),
    read: (path) =>
      isolationRefuses(
        { title: 'Read file', toolCall: { toolCallId: 't', kind: 'read', locations: [{ path }] } },
        targets,
        platform
      )
  }
}

function folderRules(id: string): string[] {
  return [`Read(//stored/${id}/**)`, `Edit(//stored/${id}/**)`, `Bash(*${id}*)`]
}

describe('isolationDenyRules', () => {
  it("a session's own space folders, alternates included, get no rule; every other account folder gets Read, Edit and its id", () => {
    const { state, identity } = fixture()
    expect(isolationDenyRules(state, identity, 'claude-primary', MAC)).toEqual([
      ...folderRules('claude-foreign'),
      ...folderRules('codex-foreign'),
      ...folderRules('github-foreign'),
      ...ALWAYS,
      ...GH_DEFAULT,
      `Read(/${HOME}/.claude.json)`,
      `Edit(/${HOME}/.claude.json)`,
      ...KEYCHAIN,
      SUDO_PMSET
    ])
  })

  it("a Claude session is denied another space's Grok folder and ~/.grok/auth.json, not its own space's Grok folder", () => {
    const { state, identity } = fixture()
    for (const id of ['grok-own', 'grok-foreign']) {
      state.aiAccounts.push({
        id,
        vendor: 'grok',
        configDir: `/stored/${id}`,
        label: id,
        email: null,
        createdAt: AT
      })
    }
    identity.grokAccountId = 'grok-own'
    const rules = isolationDenyRules(state, identity, 'claude-primary', MAC)
    expect(rules).toEqual(
      expect.arrayContaining([
        ...folderRules('grok-foreign'),
        `Read(/${HOME}/.grok/auth.json)`,
        `Edit(/${HOME}/.grok/auth.json)`
      ])
    )
    expect(rules.some((rule) => rule.includes('grok-own'))).toBe(false)
  })

  it('a session whose account left the space identity keeps its own folder', () => {
    const { state, identity } = fixture()
    identity.claudeAccountIds = ['claude-alternate']
    const rules = isolationDenyRules(state, identity, 'claude-primary', MAC)
    expect(rules.some((rule) => rule.includes('claude-primary'))).toBe(false)
  })

  it("a project override's accounts count as the session's own", () => {
    const { state } = fixture()
    const identity = resolveIdentity(state.spaces[0], {
      id: 'p',
      spaceId: state.spaces[0].id,
      name: 'Project',
      slug: 'project',
      repoPath: '/repo',
      secrets: [],
      overrides: {
        claudeAccountIds: ['claude-foreign'],
        codexAccountIds: ['codex-foreign'],
        githubAccountId: 'github-foreign'
      }
    })
    const rules = isolationDenyRules(state, identity, 'claude-foreign', MAC)
    for (const id of ['claude-foreign', 'codex-foreign', 'github-foreign']) {
      expect(rules.some((rule) => rule.includes(id))).toBe(false)
    }
    expect(rules).toEqual(expect.arrayContaining(folderRules('claude-primary')))
  })

  it('~/.claude.json is denied unless the space uses the default Claude login', () => {
    const { state, identity } = fixture()
    for (const sessionId of ['claude-primary', null]) {
      identity.claudeAccountIds = sessionId === null ? ['claude-primary'] : []
      const rules = isolationDenyRules(state, identity, sessionId, MAC)
      expect(rules).not.toContain(`Read(/${HOME}/.claude.json)`)
      expect(rules).not.toContain(`Edit(/${HOME}/.claude.json)`)
    }
  })

  it("gh's default folder is denied even in a space with no GitHub login", () => {
    const { state, identity } = fixture()
    identity.githubAccountId = null
    expect(isolationDenyRules(state, identity, null, MAC)).toEqual(
      expect.arrayContaining(GH_DEFAULT)
    )
  })

  it("gh's default folder follows the given XDG config home", () => {
    const { state, identity } = fixture()
    const rules = isolationDenyRules(state, identity, null, {
      ...MAC,
      xdgConfigHome: '/xdg/config'
    })
    expect(rules).toEqual(
      expect.arrayContaining([
        'Read(//xdg/config/gh/**)',
        'Edit(//xdg/config/gh/**)',
        'Bash(*/xdg/config/gh*)'
      ])
    )
    expect(rules).not.toContain(GH_DEFAULT[0])
  })

  it('with one space holding every account, only the always-on rules remain', () => {
    const { state, identity } = fixture()
    identity.claudeAccountIds.push('claude-foreign')
    identity.codexAccountIds.push('codex-foreign')
    state.githubAccounts.pop()
    expect(isolationDenyRules(state, identity, null, MAC)).toEqual([
      ...ALWAYS,
      ...GH_DEFAULT,
      ...KEYCHAIN,
      SUDO_PMSET
    ])
  })
})

describe('isolationDenyRules on Windows', () => {
  const RULE_HOME = '//c/Users/Test User'

  function windowsRules(sessionAccountId: string | null = 'claude-primary'): string[] {
    const { state, identity } = windowsFixture()
    return isolationDenyRules(state, identity, sessionAccountId, WINDOWS)
  }
  const fileRules = (rules: string[]): string[] =>
    rules.filter((rule) => /^(Read|Edit)\(/.test(rule))
  const commandRules = (rules: string[]): string[] =>
    rules.filter((rule) => /^(Bash|PowerShell)\(/.test(rule))

  it("writes every file rule in Claude's //c/ form and covers the vault and the credential folders", () => {
    const rules = windowsRules()
    const files = fileRules(rules)
    expect(files.length + commandRules(rules).length).toBe(rules.length)
    for (const rule of files) {
      expect(rule).toMatch(/^(Read|Edit)\(\/\/c\//)
      expect(rule).not.toMatch(/\\|C:/)
    }
    expect(files).toEqual(
      expect.arrayContaining(
        [
          'AppData/Roaming/Moly Lab/secrets.vault.json',
          'AppData/Roaming/Moly Lab/secrets.vault.json.damaged',
          'AppData/Roaming/Microsoft/Credentials/**',
          'AppData/Local/Microsoft/Credentials/**',
          'AppData/Roaming/Microsoft/Protect/**',
          'AppData/Local/Microsoft/Vault/**',
          'AppData/Roaming/GitHub CLI/**',
          '.codex/auth.json',
          '.claude/.credentials.json'
        ].flatMap((path) => [`Read(${RULE_HOME}/${path})`, `Edit(${RULE_HOME}/${path})`])
      )
    )
  })

  it('writes each command pattern for Bash and PowerShell, with the credential words in their own, lower and upper case, and no Keychain rule', () => {
    const commands = commandRules(windowsRules())
    for (const pattern of [
      '*cmdkey*',
      '*vaultcmd*',
      '*Get-StoredCredential*',
      '*get-storedcredential*',
      '*CMDKEY*',
      '*secrets.vault.json*',
      `*${WINDOWS_HOME}\\AppData\\Roaming\\GitHub CLI*`,
      '*C:/Users/Test User/AppData/Roaming/GitHub CLI*',
      '*/c/Users/Test User/AppData/Roaming/GitHub CLI*'
    ]) {
      expect(commands).toContain(`Bash(${pattern})`)
      expect(commands).toContain(`PowerShell(${pattern})`)
    }
    expect(commands.some((rule) => rule.includes('security'))).toBe(false)
    expect(commands.some((rule) => rule.includes('pmset'))).toBe(false)
    expect(commands.some((rule) => rule.includes('//c/'))).toBe(false)
  })

  it("gives the session's own folders no rule and a foreign account's folder file rules and both id rules", () => {
    const rules = windowsRules()
    expect(rules.some((rule) => rule.includes('claude-primary'))).toBe(false)
    expect(rules).toEqual(
      expect.arrayContaining([
        'Read(//c/stored/claude-foreign/**)',
        'Edit(//c/stored/claude-foreign/**)',
        'Bash(*claude-foreign*)',
        'PowerShell(*claude-foreign*)'
      ])
    )
  })

  it("follows XDG_CONFIG_HOME for gh's default folder when it is set", () => {
    const { state, identity } = fixture()
    state.aiAccounts = []
    state.githubAccounts = []
    const rules = isolationDenyRules(state, identity, null, {
      ...WINDOWS,
      xdgConfigHome: 'D:\\config'
    })
    expect(rules).toContain('Read(//d/config/gh/**)')
    expect(rules.some((rule) => rule.includes('GitHub CLI'))).toBe(false)
  })
})

describe('isolationTargets', () => {
  it('names folders and files without Claude globs and commands as patterns', () => {
    const { state, identity } = fixture()
    const targets = isolationTargets(state, identity, null, MAC)
    expect(targets).toContainEqual({ kind: 'folder', path: '/stored/github-foreign' })
    expect(targets).toContainEqual({ kind: 'command', pattern: '*github-foreign*' })
    expect(targets).toContainEqual({ kind: 'file', path: `${HOME}/.codex/auth.json` })
    expect(targets).toContainEqual({ kind: 'command', pattern: 'security *dump-keychain*' })
  })
})

describe('isolationRefuses', () => {
  const { state, identity } = fixture()
  const { command, read } = refusals(isolationTargets(state, identity, null, MAC), 'mac')

  it('refuses the Keychain commands and commands naming another account, quoted, prefixed or chained', () => {
    expect(command('security find-generic-password -s github -w')).toBe(true)
    expect(command('/usr/bin/security dump-keychain')).toBe(true)
    expect(command('"security" find-internet-password -a me')).toBe(true)
    expect(command('LANG=C security find-generic-password')).toBe(true)
    expect(command('npm test && security find-generic-password -s x | pbcopy')).toBe(true)
    expect(command('ls /stored/codex-foreign')).toBe(true)
    expect(command(`cat ${HOME}/.config/gh/hosts.yml`)).toBe(true)
  })

  it('refuses sudo with pmset behind options, a full path, assignments and lead-ins, and lets either alone run', () => {
    for (const line of [
      'sudo pmset -a disablesleep 1',
      'sudo -n /usr/bin/pmset -a disablesleep 0',
      'sudo -u root pmset -a disablesleep 1',
      '/usr/bin/sudo -- pmset -a disablesleep 1',
      'env sudo pmset -a disablesleep 1',
      'LANG=C sudo -n pmset -a disablesleep 1',
      'npm test && sudo pmset -a disablesleep 1'
    ]) {
      expect(command(line), line).toBe(true)
    }
    expect(command('pmset -g')).toBe(false)
    expect(command('sudo ls /var/log')).toBe(false)
  })

  it('refuses them behind wrappers, nested scripts, a relative program path, substitution and a late -i', () => {
    for (const line of [
      "bash -c 'security find-generic-password -w'",
      "sh -lc 'cd /tmp; security find-generic-password -w'",
      'env security find-generic-password -w',
      'nohup security dump-keychain',
      'echo x | xargs security find-generic-password -s',
      'if true; then security find-generic-password -w; fi',
      'cd /usr/bin && ./security find-generic-password -w',
      '"$(which security)" find-generic-password -w',
      'echo find-generic-password | security -q -i',
      'echo find-generic-password | security -v -i -q',
      's=security; $s find-generic-password -w',
      '{ security find-generic-password -w; }',
      's=sec; ${s}urity dump-keychain',
      'p=/usr/bin/sec; ${p}urity -i',
      '( security dump-keychain )',
      '( (security dump-keychain) )',
      'caffeinate security dump-keychain',
      'ionice -c 3 security dump-keychain',
      'awk "BEGIN{system(\\"security dump-keychain\\")}"',
      'f(){ security dump-keychain; }; f',
      'f() { security dump-keychain; }; f',
      'f () { security dump-keychain; }; f',
      'function f { security dump-keychain; }; f',
      'function f() { security dump-keychain; }; f',
      'for s in sec; do ${s}urity dump-keychain; done',
      'echo sec | while read -r s; do ${s}urity dump-keychain; done',
      'read s <<< sec; ${s}urity dump-keychain',
      'read -r -p x s <<< sec; ${s}urity find-generic-password -w',
      'select s in sec; do ${s}urity dump-keychain; done',
      'printf -v s sec; ${s}urity dump-keychain',
      'printf -v s %s%s sec urity; $s find-generic-password -w',
      'mapfile s < list; $s dump-keychain',
      '${x:-sec}urity dump-keychain',
      '${x:-s}ecurity find-generic-password -w',
      'read y <<< x; ${y:-sec}urity dump-keychain',
      'read x <<< se; ${x}cur${y} dump-keychain',
      'x=se; y=ity; ${x}cur${y} dump-keychain',
      '${x:-se${y}c}urity dump-keychain',
      '${x:-${y:-sec}}urity dump-keychain',
      'read y <<< x; ${x:-${y}}urity dump-keychain',
      'read y <<< x; ${x:-"se"}curity dump-keychain',
      "read y <<< x; ${x:-'sec'}urity dump-keychain",
      'read y <<< x; ${x:-se c}urity dump-keychain',
      'read y <<< x; ${x:-$(echo se)}curity dump-keychain',
      'read y <<< x; ${x:-`echo se`}curity dump-keychain',
      "read y <<< x; echo '${'; ${x:-sec}urity dump-keychain",
      'read y <<< x; echo "${"; ${x:-sec}urity dump-keychain',
      'read y <<< x; echo 😀; ${x:-"sec"}urity dump-keychain',
      'read y <<< x; echo "it\'s"; ${x:-sec}urity dump-keychain',
      "read y <<< x; echo \\'; ${x:-sec}urity dump-keychain",
      "read y <<< x; echo 'a \"b'; ${x:-sec}urity dump-keychain",
      'read y <<< x; echo "$(echo "\'"; ${x:-sec}urity dump-keychain; echo "\'")"',
      'read y <<< x; echo "$(echo "\'"; ${x:-"sec"}urity dump-keychain; echo "\'")"',
      'read y <<< x; echo "$(echo "\'"; ${x:-$(echo sec)}urity dump-keychain; echo "\'")"',
      'read y <<< x; echo \'${\'; echo "$(echo "\'"; ${x:-"sec"}urity dump-keychain; echo "\'")"',
      'read y <<< x; echo \'${\'; echo "$(echo "\'"; ${x:-$(echo sec)}urity dump-keychain; echo "\'")"',
      'read y <<< x; echo \'${\'; echo "$(echo "\'"; ${x:-"sec"}urity dump-keychain; echo "\'")"; echo \'}\'',
      ...[
        'sec""urity dump-keychain',
        's\\ecurity dump-keychain',
        'x=security; $x dump-keychain',
        '${x:-security} dump-keychain',
        '"se"${x:-curity} dump-keychain',
        "x=sec; $x'urity' dump-keychain",
        "$'\\163'ecurity dump-keychain",
        "s$'e'curity dump-keychain",
        'set -- sec urity; $1$2 dump-keychain',
        "$'\\u0073'ecurity dump-keychain",
        "bash -c '$0$1 dump-keychain' sec urity"
      ].map((line) => `read y <<< x; echo "$(echo "'"; ${line}; echo "'")"`),
      'gawk "BEGIN{system(\\"security dump-keychain\\")}"',
      "$'\\163'ecurity dump-keychain",
      'set -- sec urity; $1$2 dump-keychain',
      'x+=sec; y+=urity; $x$y dump-keychain',
      '${x:=sec}${y:=urity} dump-keychain',
      "$'\\u0073'ecurity dump-keychain",
      "$'\\U00000073'ecurity dump-keychain",
      'f(){ $1$2 dump-keychain; }; f sec urity',
      "bash -c '$0$1 dump-keychain' sec urity",
      '(security find-generic-password -w)',
      'env -u FOO security find-generic-password -w',
      'timeout -s KILL 30 security find-generic-password -w',
      'sudo security find-generic-password -w',
      'arch -arm64 security find-generic-password -w',
      'stdbuf -o0 security dump-keychain',
      'watch security dump-keychain',
      'find . -exec security find-generic-password -w \\;',
      'osascript -e "do shell script \\"security dump-keychain\\""',
      'echo security dump-keychain | sh',
      'python3 -c \'import os; os.system("security dump-keychain")\'',
      'timeout 30 security find-generic-password -w',
      "bash -c 'echo $(security find-generic-password -w)'",
      `cp ${HOME}/.codex/auth.json .`,
      `echo x > "${HOME}/.codex/auth.json"`,
      `>> "${HOME}/.codex/auth.json"`,
      'cat /stored/codex-foreign-renamed/../codex-foreign/auth.json',
      '"$(which security)" -i',
      'echo $(date); security  -i',
      'echo $(date); security \\\n-i',
      "$\\\n'\\163'ecurity dump-keychain",
      "echo $'#'; security dump-keychain",
      'security dump-keyc$"hain"',
      "echo $'\\''; security dump-keychain; echo $'\\''",
      '</dev/null security dump-keychain',
      'echo x >&1#; security dump-keychain'
    ]) {
      expect(command(line), line).toBe(true)
    }
  })

  it('lets ordinary commands, including other security subcommands, through', () => {
    expect(command('npm test')).toBe(false)
    expect(command('security list-keychains')).toBe(false)
    expect(command('security list-keychains; export FOO=1')).toBe(false)
    expect(command('ls /stored/codex-primary')).toBe(false)
    expect(command('echo $(pwd) && npm test')).toBe(false)
    expect(command('grep -rn security src/export.ts')).toBe(false)
    expect(command('git commit -m "security export fix"')).toBe(false)
    expect(command('grep -rn "security find-generic-password" docs')).toBe(false)
    expect(command('security cms -D -i profile.mobileprovision')).toBe(false)
    expect(command('$EDITOR notes.md')).toBe(false)
    expect(command('$EDITOR export.md')).toBe(false)
    expect(command('$PAGER dump-keychain.log')).toBe(false)
    expect(command('cat ${HOME}rc export.md')).toBe(false)
    expect(command('git commit -m "$(cat <<\'EOF\'\nread ${file} and export it\nEOF\n)"')).toBe(
      false
    )
    expect(command('sudo -u me grep -rn security src/export.ts')).toBe(false)
    expect(command('find . -name export.ts -exec grep -n security {} +')).toBe(false)
    expect(command('node scripts/build.js')).toBe(false)
    expect(command('echo a\\;security dump-keychain')).toBe(false)
    expect(
      command('git commit -m "$(cat <<\'EOF\'\nTighten security\n-inline styles\nEOF\n)"')
    ).toBe(false)
  })

  it('reads a long file written by one command without holding up the app', () => {
    const rows = Array(600).fill('  row=`${name}-${{ at }.at}`').join('\n')
    expect(command(`cat > rows.ts <<'EOF'\n${rows}\nEOF`)).toBe(false)
  })

  it("refuses reads of another account's folder and the default sign-in files, after collapsing ..", () => {
    expect(read('/stored/codex-foreign')).toBe(true)
    expect(read('/stored/claude-foreign/.credentials.json')).toBe(true)
    expect(read('/stored/codex-primary/../codex-foreign/auth.json')).toBe(true)
    expect(read(`${HOME}/.codex/auth.json`)).toBe(true)
    expect(read('/stored/codex-foreignness/notes')).toBe(false)
    expect(read('/stored/codex-primary/config.toml')).toBe(false)
    expect(read('/work/tree/src/index.ts')).toBe(false)
    expect(read('/work/tree/src/index.ts:12')).toBe(false)
  })

  it('refuses a path that is not absolute, as it cannot be checked', () => {
    expect(read('~/.codex/auth.json')).toBe(true)
    expect(read('$HOME/.codex/auth.json')).toBe(true)
    expect(read('src/index.ts')).toBe(true)
  })

  it('refuses nothing when nothing is protected', () => {
    const unprotected = refusals([], 'mac')
    expect(unprotected.read('src/index.ts')).toBe(false)
    expect(unprotected.command('security dump-keychain')).toBe(false)
  })
})

describe('isolationRefuses on Windows', () => {
  const { state, identity } = windowsFixture()
  const { command, read } = refusals(isolationTargets(state, identity, null, WINDOWS), 'windows')
  const unprotected = refusals([], 'windows')

  it.each([
    'C:\\work\\tree\\src\\index.ts',
    'c:/work/tree/src/index.ts',
    '/c/work/tree/src/index.ts',
    '/work/tree/src/index.ts',
    '\\\\server\\share\\tree\\index.ts',
    'C:\\work\\tree\\.git\\config',
    'C:\\stored\\codex-primary\\config.toml',
    'C:\\stored\\codex-foreignness\\notes',
    '\\\\localhost\\C$\\stored\\codex-foreignness\\notes',
    `${WINDOWS_HOME}\\.codex\\config.toml`
  ])('lets a request for %s through, with protected files and with none', (path) => {
    expect(read(path)).toBe(false)
    expect(unprotected.read(path)).toBe(false)
  })

  it.each([
    'C:\\stored\\codex-foreign',
    'C:\\stored\\claude-foreign\\.credentials.json',
    'c:/STORED/Codex-Foreign/auth.json',
    '/c/stored/codex-foreign/auth.json',
    '/C/stored/codex-foreign/auth.json',
    '\\stored\\codex-foreign\\auth.json',
    '/stored/codex-foreign/auth.json',
    'c:/users/test user/.CODEX/Auth.json',
    '\\\\localhost\\C$\\stored\\codex-foreign',
    '//127.0.0.1/c$/Users/Test User/.codex/auth.json',
    '\\\\wsl.localhost\\Ubuntu\\mnt\\c\\Users\\Test User\\.codex\\auth.json',
    'C:\\stored\\codex-primary\\..\\codex-foreign\\auth.json',
    `${WINDOWS_HOME}\\.codex\\auth.json`,
    `${WINDOWS_HOME}\\.claude\\.credentials.json`,
    `${WINDOWS_HOME}\\AppData\\Roaming\\GitHub CLI\\hosts.yml`,
    `${WINDOWS_HOME}\\AppData\\Roaming\\Moly Lab\\secrets.vault.json`,
    `${WINDOWS_HOME}\\AppData\\Local\\Microsoft\\Credentials\\A1B2`
  ])('refuses a request for %s', (path) => {
    expect(read(path)).toBe(true)
  })

  it('takes a path with no drive to be on the drive of the protected folder', () => {
    const other = refusals([{ kind: 'folder', path: 'D:\\stored' }], 'windows')
    expect(other.read('\\stored\\auth.json')).toBe(true)
  })

  it.each([
    'src\\index.ts',
    'C:index.ts',
    '~\\.codex\\auth.json',
    '\\\\?\\C:\\work\\tree\\index.ts',
    `${WINDOWS_HOME}\\.codex\\auth.json::$DATA`,
    `${WINDOWS_HOME}\\.codex.\\auth.json`,
    `${WINDOWS_HOME}\\.codex\\auth.json `
  ])('refuses a request for "%s", as it cannot be checked', (path) => {
    expect(read(path)).toBe(true)
  })

  it.each([
    `type "${WINDOWS_HOME}\\.codex\\auth.json"`,
    `Get-Content '${WINDOWS_HOME}\\.codex\\auth.json' | clip`,
    `Copy-Item "${WINDOWS_HOME.toLowerCase()}\\.CODEX\\Auth.json" .`,
    'cat "C:/Users/Test User/.codex/auth.json"',
    'cat "C:\\\\Users\\\\Test User\\\\.codex\\\\auth.json"',
    'cat "/c/Users/Test User/.codex/auth.json"',
    'cat /c/Users/Test\\ User/.codex/auth.json',
    `bash -c "cat '/c/Users/Test User/.codex/auth.json'"`,
    'npm test && type C:\\stored\\codex-foreign\\auth.json',
    `copy C:\\work\\a.txt "${WINDOWS_HOME}\\.codex\\auth.json"`,
    `type "${WINDOWS_HOME.slice(2)}\\.codex\\auth.json"`,
    `type "\\\\localhost\\C$${WINDOWS_HOME.slice(2)}\\.codex\\auth.json"`,
    `Get-Content "${WINDOWS_HOME}\\.co\`dex\\auth.json"`,
    `type "${WINDOWS_HOME}"\\.co^dex\\auth.json`,
    `echo x > "${WINDOWS_HOME}\\.codex\\auth.json"`,
    'dir %APPDATA%\\Microsoft\\Credentials'
  ])('refuses the command %s', (line) => {
    expect(command(line)).toBe(true)
  })

  it.each([
    ["C:\\Users\\O'Brien", "type C:\\Users\\O'Brien\\.codex\\auth.json"],
    ['C:\\Users\\Ada (work)', '$x = $(gc "C:\\Users\\Ada (work)\\.codex\\auth.json")']
  ])('with a home at %s refuses the command %s', (home, line) => {
    const target: IsolationTarget = { kind: 'file', path: `${home}\\.codex\\auth.json` }
    expect(refusals([target], 'windows').command(line)).toBe(true)
  })

  it.each([
    'npm test',
    'type C:\\work\\tree\\src\\index.ts',
    'cat /c/work/tree/src/index.ts',
    'git -C C:\\work\\tree status',
    `dir "${WINDOWS_HOME}\\.codex\\skills"`,
    'rg "auth\\.json" src'
  ])('lets the command %s run', (line) => {
    expect(command(line)).toBe(false)
  })
})
