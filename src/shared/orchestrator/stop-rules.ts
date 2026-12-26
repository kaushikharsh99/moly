import { listNames, t } from '../../renderer/src/strings/t'
import { commandRisk, DELETERS } from '../command-risk'
import {
  ASK_BEFORE,
  type AskBefore,
  type OrchestratorEvent,
  type PlannedTask,
  type StopAbout
} from './state'
import { splitLines } from '../lines'

// What a plan or a task's changes do that the author wants to be asked about first, and where.
export interface StopMatch {
  reason: AskBefore
  what: string
}

export interface ChangedFile {
  path: string
  added: string[]
}

const DATABASE_FOLDERS = new Set(['migrations', 'migration', 'migrate', 'alembic'])
const PAYMENT_WORDS = new Set([
  'payment',
  'payments',
  'billing',
  'stripe',
  'paypal',
  'invoice',
  'invoices'
])
const ACCESS_WORDS = new Set([
  'auth',
  'oauth',
  'authentication',
  'authorization',
  'permission',
  'permissions',
  'rbac',
  'acl',
  'acls',
  'iam',
  'sso',
  'login'
])
const SECRET_FILE =
  /^(?:\.env(?:\.[\w.-]+)?|\.envrc|\.npmrc|\.netrc|\.pypirc|.+\.(?:pem|key|p12|pfx)|id_rsa|id_ed25519|credentials(?:\.\w+)?|secrets?(?:\.\w+)?)$/i
const SECRET_SAMPLE = /\.(?:example|sample|template|dist)$/i
const SQL_DELETES =
  /\b(?:DROP\s+(?:TABLE|DATABASE|SCHEMA|COLUMN|INDEX|VIEW)|TRUNCATE(?:\s+TABLE)?\s+\w+|DELETE\s+FROM)\b/
const SQL_DELETES_ANY_CASE = new RegExp(SQL_DELETES.source, 'i')
const DROPS_DATA = /\bdropdb\b|\bflush(?:all|db)\b/i
const MIGRATES =
  /\bmigrat(?:e|ion|ions)\b|\bdb:(?:migrate|rollback|reset|drop|push)\b|\bdb push\b|\balembic\s+(?:upgrade|downgrade)\b|\bdrizzle-kit\s+(?:push|drop)\b/i
const SCRIPT_FILE = /(?:\.(?:sh|bash|zsh)|(?:^|\/)Makefile)$/
// The classifier judges where a command reaches against a worktree; only what it deletes counts here.
const ANY_WORKTREE = '/worktree'
const SHOWN_PER_REASON = 3

// Words of a path, split at separators, case changes and digits: OAuth2Callback is oauth, callback.
function wordsOf(path: string): string[] {
  return path
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .toLowerCase()
    .split(/[^a-z]+/)
}

export function pathStops(path: string): AskBefore[] {
  const segments = path.split('/')
  const name = segments.pop() ?? ''
  const words = wordsOf(path)
  const has = (set: ReadonlySet<string>): boolean => words.some((word) => set.has(word))
  const found: Record<AskBefore, boolean> = {
    'deleting-data': false,
    // A folder of migrations holds database changes; a file merely named after one need not.
    'database-changes':
      segments.some((folder) => DATABASE_FOLDERS.has(folder.toLowerCase())) ||
      name === 'schema.prisma' ||
      name.toLowerCase().endsWith('.sql'),
    payments: has(PAYMENT_WORDS),
    access: has(ACCESS_WORDS),
    secrets: SECRET_FILE.test(name) && !SECRET_SAMPLE.test(name)
  }
  return ASK_BEFORE.filter((reason) => found[reason])
}

// A word of a command read as a file: one with a folder, a dot file, or a name with an extension.
function namesAFile(word: string): boolean {
  return (
    (word.includes('/') && word !== '/') ||
    /^\.[\w-]/.test(word) ||
    /^[\w-]+\.[A-Za-z0-9]{1,10}$/.test(word)
  )
}

// In prose a slash also joins words ("login/signup") and a capitalised name.js is a library
// ("Stripe.js"), so a file there is a dot file, a folder ending in a slash, or a name with an
// extension.
function proseNamesAFile(word: string): boolean {
  const name = word.split('/').pop() ?? ''
  if (word.includes('/')) return name === '' || /\.[A-Za-z0-9]{1,10}$/.test(name)
  return namesAFile(word) && !/^[A-Z][\w-]*\.js$/.test(word)
}

function isOneFile(span: string): boolean {
  return !/\s/.test(span) && namesAFile(span)
}

function wordsIn(text: string): string[] {
  return text.split(/\s+/).map((word) => word.replace(/^["'(<[{]+|["')>\]},;:.!?]+$/g, ''))
}

// The classifier cannot read a command that hides what runs (bash -c, xargs, $(...)), so the words
// of every command are also searched for a program that deletes.
function namesADeleter(command: string): boolean {
  const words = command.split(/[\s;|&()<>`$"'=]+/).map((word) => word.split('/').pop() ?? '')
  return (
    words.some((word) => DELETERS.has(word)) ||
    (words.includes('find') && words.includes('-delete'))
  )
}

export function commandStops(command: string): AskBefore[] {
  const risk = commandRisk(command, ANY_WORKTREE)
  const reasons = new Set<AskBefore>(wordsIn(command).filter(namesAFile).flatMap(pathStops))
  if (
    (risk.level === 'outside' && risk.reasons.includes('deletes')) ||
    namesADeleter(command) ||
    SQL_DELETES_ANY_CASE.test(command) ||
    DROPS_DATA.test(command)
  )
    reasons.add('deleting-data')
  if (MIGRATES.test(command)) reasons.add('database-changes')
  return ASK_BEFORE.filter((reason) => reasons.has(reason))
}

// A plan is prose: only what it writes as code, the files it names and SQL in capitals count, so
// a plain word such as "migration" or "billing" stops nothing. Code that is one file name is that
// file, not a command, so a file named after a migration runs none.
export function planStops(
  task: Pick<PlannedTask, 'title' | 'outcome' | 'approach' | 'risks'>,
  asks: readonly AskBefore[]
): StopMatch[] {
  const matches = [task.title, task.outcome, task.approach, ...task.risks].flatMap((text) => {
    const spans = [...text.matchAll(/`([^`]+)`/g)].map(([, span]) => span.trim())
    const prose = text.replace(/`[^`]*`/g, ' ')
    return [
      ...spans.flatMap((span) =>
        (isOneFile(span) ? pathStops(span) : commandStops(span)).map((reason) => ({
          reason,
          what: span
        }))
      ),
      ...wordsIn(prose)
        .filter(proseNamesAFile)
        .flatMap((path) => pathStops(path).map((reason) => ({ reason, what: path }))),
      ...(SQL_DELETES.test(prose) ? [{ reason: 'deleting-data' as const, what: text.trim() }] : [])
    ]
  })
  return ordered(matches, asks)
}

// A changed file stops by its path, by SQL that deletes in its added lines, and, in a shell
// script, by the commands it adds. Outside .sql files only SQL in capitals counts, so prose and
// comments such as "drop view state" stop nothing.
export function changeStops(
  files: readonly ChangedFile[],
  asks: readonly AskBefore[]
): StopMatch[] {
  const matches = files.flatMap(({ path, added }) => {
    const reasons = new Set(pathStops(path))
    const deletes = path.toLowerCase().endsWith('.sql') ? SQL_DELETES_ANY_CASE : SQL_DELETES
    if (added.some((line) => deletes.test(line))) reasons.add('deleting-data')
    if (SCRIPT_FILE.test(path))
      for (const line of added)
        if (!line.trim().startsWith('#'))
          for (const reason of commandStops(line)) reasons.add(reason)
    return [...reasons].map((reason) => ({ reason, what: path }))
  })
  return ordered(matches, asks)
}

// By reason in the settings' order, each place once.
function ordered(matches: readonly StopMatch[], asks: readonly AskBefore[]): StopMatch[] {
  const seen = new Set<string>()
  return ASK_BEFORE.filter((reason) => asks.includes(reason)).flatMap((reason) =>
    matches.filter((match) => {
      const key = `${match.reason}\n${match.what}`
      if (match.reason !== reason || seen.has(key)) return false
      seen.add(key)
      return true
    })
  )
}

// `git diff` output as the files it changes, each with the lines it adds; a deleted file is named
// by its old path.
export function parseDiff(diff: string): ChangedFile[] {
  const files: ChangedFile[] = []
  let current: ChangedFile | null = null
  let inHunk = false
  for (const line of splitLines(diff)) {
    if (line.startsWith('diff --git ')) {
      current = { path: samePath(line.slice('diff --git '.length)), added: [] }
      files.push(current)
      inHunk = false
    } else if (!current) continue
    else if (line.startsWith('@@')) inHunk = true
    else if (inHunk) {
      if (line.startsWith('+')) current.added.push(line.slice(1))
    } else if (/^(?:--- "?a|\+\+\+ "?b)\//.test(line)) current.path = pathOf(line.slice(4))
  }
  return files
}

// Git ends a name that has a space with a tab, and quotes one that has a quote or a backslash.
function pathOf(name: string): string {
  const written = name.replace(/\t$/, '')
  const plain = written.startsWith('"') ? written.slice(1, -1).replace(/\\(.)/g, '$1') : written
  return plain.slice(2)
}

// "a/<path> b/<path>" of a file that kept its name; a binary file has no other header naming it.
function samePath(names: string): string {
  return pathOf(names.slice((names.length + 1) / 2))
}

export function stopEvent(
  about: StopAbout,
  taskId: string,
  matches: readonly StopMatch[],
  at: string,
  id: string
): Extract<OrchestratorEvent, { type: 'stop-raised' }> {
  return {
    type: 'stop-raised',
    at,
    stop: { id, taskId, about, reason: matches[0].reason, text: stopText(about, matches) }
  }
}

function stopText(about: StopAbout, matches: readonly StopMatch[]): string {
  const reasons = ASK_BEFORE.filter((reason) => matches.some((match) => match.reason === reason))
  const parts = reasons.map((reason) => {
    const places = matches.filter((match) => match.reason === reason).map(({ what }) => what)
    const shown = places.slice(0, SHOWN_PER_REASON).join(', ')
    const more = places.length - SHOWN_PER_REASON
    return t(`orchestrator.stop.does.${reason}`, {
      where: more > 0 ? t('orchestrator.stop.more', { shown, count: more }) : shown
    })
  })
  return t(`orchestrator.stop.${about}`, { what: listNames(parts) })
}
