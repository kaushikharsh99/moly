import { listNames, t } from '../renderer/src/strings/t'
import { isWithin, pathIn } from './path-rules'
import type { Platform } from './platform'

export type SafeKind = 'tests' | 'checks' | 'history' | 'reads'
export type OutsideReason = 'deletes' | 'network' | 'publishes' | 'elsewhere'

export type Risk =
  | { level: 'safe'; kind: SafeKind }
  | { level: 'local' }
  | { level: 'outside'; reasons: OutsideReason[] }
  | { level: 'unknown' }

function setOf(list: string): Set<string> {
  return new Set(list.split(' '))
}

const SAFE_ORDER: SafeKind[] = ['tests', 'checks', 'history', 'reads']
const REASON_ORDER: OutsideReason[] = ['deletes', 'network', 'publishes', 'elsewhere']

const READS = setOf(
  'ls cat head tail wc grep ag pwd which file stat diff tree echo printf uniq cut tr jq du df basename dirname realpath readlink date nl less more true false test sleep export cd'
)
const TEST_RUNNERS = setOf('vitest jest mocha pytest')
const LOCAL_WRITERS = setOf('mkdir touch cp mv ln chmod tee patch')
export const DELETERS = setOf('rm rmdir unlink shred trash')
const NETWORK = setOf('curl wget ssh scp rsync nc ping brew')
const PATTERN_FIRST = setOf('grep rg ag sed awk')
const NULL_DEVICES = setOf('/dev/null /dev/stdout /dev/stderr')

const GIT_HISTORY = setOf(
  'status log diff show blame shortlog describe rev-parse ls-files grep reflog'
)
const GIT_LOCAL = setOf(
  'add commit checkout switch restore merge rebase cherry-pick revert mv stash tag branch reset'
)
const GIT_NETWORK = setOf('fetch pull clone ls-remote submodule')
const PACKAGE_MANAGERS = setOf('npm pnpm yarn bun')
const PACKAGE_NETWORK = setOf(
  'install i ci add update up upgrade remove rm uninstall audit outdated view info'
)
const GH_PUBLISH_ACTIONS = setOf('create merge edit close comment delete review upload reopen')

const HIDING_OPENERS = setOf('$( <( >( <<')

// `words` end with the files the command reads from through `<`.
interface SimpleCommand {
  words: string[]
  writes: string[]
}

const safe = (kind: SafeKind): Risk => ({ level: 'safe', kind })
const LOCAL: Risk = { level: 'local' }
const UNKNOWN: Risk = { level: 'unknown' }
const outside = (...reasons: OutsideReason[]): Risk => ({ level: 'outside', reasons })

// The character the shell reads at `at`: it drops a backslash-newline before it reads operators, so
// one can split `$(`.
function shellCharAt(line: string, at: number): string {
  let from = at
  while (line.startsWith('\\\n', from)) from += 2
  return line[from] ?? ''
}

// Splits a shell line into simple commands. Anything that hides what runs (command substitution,
// process substitution, here-documents, unbalanced quotes) makes the whole line unreadable: null.
export function parseCommandLine(line: string): SimpleCommand[] | null {
  const commands: SimpleCommand[] = []
  let words: string[] = []
  let reads: string[] = []
  let writes: string[] = []
  let word = ''
  let quoted = false
  // The redirect whose word comes next: `<`, `<&`, `>` or `>&`.
  let redirect = ''
  const endWord = (): void => {
    if (word || quoted) {
      const list = redirect === '' ? words : redirect.startsWith('<') ? reads : writes
      // After `&` a number is a stream and `-` closes one; anything else is a file.
      if (!redirect.endsWith('&') || !/^[\d-]+$/.test(word)) list.push(word)
      redirect = ''
    }
    word = ''
    quoted = false
  }
  const endCommand = (): boolean => {
    endWord()
    if (redirect) return false
    if (words.length || reads.length || writes.length)
      commands.push({ words: [...words, ...reads], writes })
    words = []
    reads = []
    writes = []
    return true
  }
  for (let i = 0; i < line.length; i++) {
    const char = line[i]
    const next = line[i + 1]
    if (char === '`' || HIDING_OPENERS.has(char + shellCharAt(line, i + 1))) return null
    if (char === "'") {
      const end = line.indexOf("'", i + 1)
      if (end < 0) return null
      word += line.slice(i + 1, end)
      quoted = true
      i = end
    } else if (char === '"') {
      let end = i + 1
      while (end < line.length && line[end] !== '"') end += line[end] === '\\' ? 2 : 1
      if (end >= line.length) return null
      const inner = line.slice(i + 1, end)
      if (/\$(?:\\\n)*\(|`/.test(inner)) return null
      word += inner.replace(/\\(?:\n|(.))/g, '$1')
      quoted = true
      i = end
    } else if (char === '\\') {
      if (next !== '\n') word += next ?? ''
      i++
    } else if (char === '&' && (redirect === '<' || redirect === '>') && !word && !quoted) {
      redirect += '&'
    } else if (char === '<' || char === '>' || (char === '&' && next === '>')) {
      if (/^\d+$/.test(word) && !quoted) word = ''
      else endWord()
      if (char === '&') i++
      redirect = char === '<' ? '<' : '>'
    } else if (char === ';' || char === '|' || char === '&' || char === '\n') {
      if (!endCommand()) return null
      if ((char === '|' || char === '&') && next === char) i++
    } else if (char === ' ' || char === '\t') {
      endWord()
    } else if (char === '#' && !word && !quoted) {
      while (i + 1 < line.length && line[i + 1] !== '\n') i++
    } else {
      word += char
    }
  }
  return endCommand() ? commands : null
}

function lexicalPath(path: string, worktree: string): string | null {
  if (path.startsWith('~') || path.startsWith('$')) return null
  const parts: string[] = []
  for (const part of (path.startsWith('/') ? path : `${worktree}/${path}`).split('/')) {
    if (part === '..') parts.pop()
    else if (part && part !== '.') parts.push(part)
  }
  return `/${parts.join('/')}`
}

function isInside(path: string, worktree: string): boolean {
  if (NULL_DEVICES.has(path)) return true
  const root = lexicalPath(worktree, '/')
  const resolved = lexicalPath(path, worktree)
  return (
    resolved !== null && root !== null && (resolved === root || resolved.startsWith(`${root}/`))
  )
}

function looksLikePath(word: string): boolean {
  return /^[/~$]/.test(word) || word.split('/').includes('..')
}

function reachesOutside(
  args: string[],
  writes: string[],
  worktree: string,
  skipFirst: boolean
): boolean {
  let positional = 0
  return [
    ...args.filter((arg) => {
      if (arg.startsWith('-')) return arg.includes('=')
      positional++
      return !(skipFirst && positional === 1)
    }),
    ...writes
  ]
    .map((word) => (word.startsWith('-') ? word.slice(word.indexOf('=') + 1) : word))
    .some((word) => looksLikePath(word) && !isInside(word, worktree))
}

// Script names are matched whole, so a "test-and-deploy" or a "build:publish" is not taken for a test
// or a build.
function scriptRisk(script: string | undefined): Risk {
  if (!script || /publish|deploy|release|push/.test(script)) return UNKNOWN
  if (/^(build|format|fix)(:[\w-]+)?$|^[\w-]+:fix$/.test(script)) return LOCAL
  if (/^test(:[\w-]+)?$/.test(script)) return safe('tests')
  if (/^(lint|typecheck|type-check|check|tsc)(:[\w-]+)?$/.test(script)) return safe('checks')
  return UNKNOWN
}

function packageRisk(args: string[]): Risk {
  const [sub, ...rest] = args.filter((arg) => !arg.startsWith('-'))
  if (sub === undefined) return outside('network')
  if (sub === 'test' || sub === 't') return safe('tests')
  if (sub === 'publish') return outside('publishes')
  if (PACKAGE_NETWORK.has(sub)) return outside('network')
  if (sub === 'ls' || sub === 'list') return safe('reads')
  if (sub === 'run' || sub === 'run-script') return scriptRisk(rest[0])
  return scriptRisk(sub)
}

// Throws away uncommitted work or a ref of the repository every worktree shares.
function gitDiscards(sub: string, options: string[]): boolean {
  const has = (...flags: string[]): boolean => options.some((option) => flags.includes(option))
  switch (sub) {
    case 'clean':
    case 'rm':
      return true
    case 'reset':
      return has('--hard')
    case 'checkout':
      return (
        has('--', '.', '-f', '--force', '-p', '--patch', '--ours', '--theirs') ||
        options.filter((option) => !option.startsWith('-')).length > 1
      )
    case 'switch':
      return has('-f', '--force', '--discard-changes')
    case 'restore':
      return !has('--staged', '-S') || has('--worktree', '-W')
    case 'stash':
      return options[0] === 'drop' || options[0] === 'clear'
    case 'branch':
      return has('-d', '-D', '--delete', '-f', '--force')
    case 'tag':
      return has('-d', '--delete')
    default:
      return false
  }
}

function gitRisk(args: string[]): Risk {
  const rest = [...args]
  while (rest[0]?.startsWith('-')) rest.splice(0, rest[0] === '-C' || rest[0] === '-c' ? 2 : 1)
  const [sub, ...options] = rest
  if (sub === undefined) return UNKNOWN
  if (sub === 'push') return outside('publishes')
  if (gitDiscards(sub, options)) return outside('deletes')
  if (GIT_NETWORK.has(sub)) return outside('network')
  if (GIT_HISTORY.has(sub)) return safe('history')
  const listing = options.every((option) => option.startsWith('-') && !/^-[dDmM]$/.test(option))
  if ((sub === 'branch' || sub === 'tag' || sub === 'remote') && listing) return safe('history')
  if (sub === 'stash' && (options[0] === 'list' || options[0] === 'show')) return safe('history')
  return GIT_LOCAL.has(sub) ? LOCAL : UNKNOWN
}

function toolRisk(program: string, args: string[]): Risk {
  if (TEST_RUNNERS.has(program)) return safe('tests')
  if (program === 'playwright') return args[0] === 'test' ? safe('tests') : UNKNOWN
  if (program === 'go' || program === 'cargo') return args[0] === 'test' ? safe('tests') : UNKNOWN
  if (program === 'tsc') return args.includes('--noEmit') ? safe('checks') : LOCAL
  if (program === 'eslint') return args.includes('--fix') ? LOCAL : safe('checks')
  if (program === 'prettier') {
    if (args.some((arg) => arg === '--write' || arg === '-w')) return LOCAL
    return args.some((arg) => ['--check', '-c', '--list-different', '-l'].includes(arg))
      ? safe('checks')
      : safe('reads')
  }
  return UNKNOWN
}

// A sed script that only prints, deletes from its output or substitutes. Its e and w commands and
// flags run commands and write files, so anything outside this grammar is not read.
const SED_ADDRESS = String.raw`(?:\d+(?:~\d+)?|\$|/(?:[^/\\]|\\.)*/[IM]?)`

function sedCommand(group: number): string {
  const delimiter = `\\${group}`
  const part = String.raw`(?:(?!` + delimiter + String.raw`)[^\\\n]|\\.)*`
  return (
    String.raw`\s*(?:${SED_ADDRESS}(?:,${SED_ADDRESS})?)?\s*!?\s*(?:s([^\\\n\s])` +
    part +
    delimiter +
    part +
    delimiter +
    String.raw`[gpiImM\d]*|[pdqQ=lnNPDgGhHx])\s*`
  )
}

const SED_READS = new RegExp(`^${sedCommand(1)}(?:[;\n]${sedCommand(2)})*;?\\s*$`)

function sedRisk(args: string[]): Risk {
  const scripts: string[] = []
  const operands: string[] = []
  let inPlace = false
  for (let i = 0; i < args.length; i++) {
    const arg = args[i]
    if (arg.startsWith('--in-place')) inPlace = true
    else if (arg === '--expression') scripts.push(args[++i] ?? '')
    else if (arg.startsWith('--expression=')) scripts.push(arg.slice('--expression='.length))
    else if (arg.startsWith('--file') || /^-[^-]*f/.test(arg)) return UNKNOWN
    else if (arg.startsWith('--')) continue
    else if (/^-./.test(arg)) {
      const flags = arg.slice(1)
      if (flags.includes('i')) inPlace = true
      const script = flags.indexOf('e')
      if (script >= 0) scripts.push(flags.slice(script + 1) || (args[++i] ?? ''))
    } else operands.push(arg)
  }
  if (scripts.length === 0) scripts.push(operands.find((operand) => operand !== '') ?? '')
  if (!scripts.every((script) => SED_READS.test(script))) return UNKNOWN
  return inPlace ? LOCAL : safe('reads')
}

function programRisk(program: string, args: string[]): Risk {
  if (program === 'sudo') return outside('elsewhere')
  if (program === 'cd' && args.length === 0) return outside('elsewhere')
  if (program === 'npx' || program === 'bunx') {
    const [tool, ...rest] = args.filter((arg) => !['-y', '--yes', '--no-install'].includes(arg))
    return tool === undefined ? UNKNOWN : toolRisk(tool, rest)
  }
  if (PACKAGE_MANAGERS.has(program)) return packageRisk(args)
  if (program === 'git') return gitRisk(args)
  if (program === 'gh') {
    const [area, action] = args
    return ['pr', 'release', 'gist', 'repo', 'issue'].includes(area ?? '') &&
      GH_PUBLISH_ACTIONS.has(action ?? '')
      ? outside('publishes')
      : outside('network')
  }
  if (program === 'pip' || program === 'pip3') return outside('network')
  if (DELETERS.has(program)) return outside('deletes')
  if (NETWORK.has(program)) return outside('network')
  if (program === 'find') {
    if (args.includes('-delete')) return outside('deletes')
    if (args.some((arg) => ['-exec', '-execdir', '-ok', '-okdir'].includes(arg))) return UNKNOWN
    return args.some((arg) => arg.startsWith('-fprint') || arg === '-fls') ? LOCAL : safe('reads')
  }
  if (program === 'sed') return sedRisk(args)
  if (program === 'sort')
    return args.some((arg) => /^-[^-]*o/.test(arg) || arg.startsWith('--output'))
      ? LOCAL
      : safe('reads')
  if (program === 'rg')
    return args.some((arg) => arg === '--pre' || arg.startsWith('--pre=')) ? UNKNOWN : safe('reads')
  if (program === 'make') return args[0] === 'test' ? safe('tests') : UNKNOWN
  if (program === 'node') return args[0] === '--test' ? safe('tests') : UNKNOWN
  if (LOCAL_WRITERS.has(program)) return LOCAL
  if (READS.has(program)) return safe('reads')
  return toolRisk(program, args)
}

function simpleRisk({ words, writes }: SimpleCommand, worktree: string): Risk {
  const rest = [...words]
  while (rest[0] === 'env' || rest[0] === 'time' || /^[A-Za-z_]\w*=/.test(rest[0] ?? ''))
    rest.shift()
  const [path, ...args] = rest
  const program = path?.split('/').pop() ?? ''
  const own = program ? programRisk(program, args) : safe('reads')
  const away = reachesOutside(args, writes, worktree, PATTERN_FIRST.has(program))
  if (own.level === 'outside') return away ? outside(...own.reasons, 'elsewhere') : own
  if (away) return outside('elsewhere')
  return writes.some((target) => !NULL_DEVICES.has(target)) && own.level === 'safe' ? LOCAL : own
}

function combine(risks: Risk[]): Risk {
  const reasons = new Set(risks.flatMap((risk) => (risk.level === 'outside' ? risk.reasons : [])))
  if (reasons.size) return outside(...REASON_ORDER.filter((reason) => reasons.has(reason)))
  if (risks.length === 0 || risks.some((risk) => risk.level === 'unknown')) return UNKNOWN
  if (risks.some((risk) => risk.level === 'local')) return LOCAL
  const kinds = new Set(risks.flatMap((risk) => (risk.level === 'safe' ? [risk.kind] : [])))
  return safe(SAFE_ORDER.find((kind) => kinds.has(kind)) ?? 'reads')
}

export function commandRisk(command: string, worktree: string): Risk {
  const commands = parseCommandLine(command)
  if (commands === null) return UNKNOWN
  return combine(commands.map((simple) => simpleRisk(simple, worktree)))
}

// A request that is not a shell command, judged by its kind and the files it names.
export function requestRisk(
  kind: string | null,
  paths: string[],
  worktree: string,
  platform: Platform
): Risk {
  if (kind === 'delete') return outside('deletes')
  if (kind === 'fetch') return outside('network')
  if (kind !== 'read' && kind !== 'search' && kind !== 'edit' && kind !== 'move') return UNKNOWN
  if (paths.length === 0) return kind === 'search' ? safe('reads') : UNKNOWN
  const inside = (path: string): boolean =>
    platform === 'windows'
      ? !/^[~$%]/.test(path) && isWithin(pathIn(worktree, path, platform), worktree, platform)
      : isInside(path, worktree)
  if (!paths.every(inside)) return outside('elsewhere')
  return kind === 'read' || kind === 'search' ? safe('reads') : LOCAL
}

export function riskLine(risk: Risk, agent: string): string {
  switch (risk.level) {
    case 'safe':
      return t(`risk.safe.${risk.kind}`)
    case 'local':
      return t('risk.local')
    case 'outside':
      return t('risk.outside', {
        what: listNames(risk.reasons.map((reason) => t(`risk.reasons.${reason}`)))
      })
    case 'unknown':
      return t('risk.unknown', { agent })
  }
}
