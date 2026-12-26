import type { OrchestratorTask } from '../../shared/orchestrator/state'
import type { TestRun } from './project-tests'

// The first lockfile found wins. package-lock.json comes after the other JavaScript lockfiles: a
// stray one is what a plain npm install leaves in a project that uses another package manager.
interface LockfileSetup {
  lockfile: string
  command: string
  folder: string
}

export const NODE_MODULES = 'node_modules'

const js = (lockfile: string, command: string): LockfileSetup => ({
  lockfile,
  command,
  folder: NODE_MODULES
})

const BY_LOCKFILE: readonly LockfileSetup[] = [
  js('pnpm-lock.yaml', 'pnpm install --frozen-lockfile'),
  js('yarn.lock', 'yarn install --frozen-lockfile'),
  js('bun.lock', 'bun install'),
  js('bun.lockb', 'bun install'),
  js('package-lock.json', 'npm ci'),
  js('npm-shrinkwrap.json', 'npm ci'),
  { lockfile: 'uv.lock', command: 'uv sync', folder: '.venv' }
]

export function setupOf(files: readonly string[]): LockfileSetup | null {
  const names = new Set(files)
  return BY_LOCKFILE.find(({ lockfile }) => names.has(lockfile)) ?? null
}

// Recorded as the lockfile hash of a task whose setup failed, so it is never taken for set up.
export const SETUP_FAILED = 'failed'

// A task still building whose setup did not stand: its builder never got the task, so it is set up
// again and then given it, never told to carry on.
export function isUnbriefed(task: Pick<OrchestratorTask, 'step' | 'setUpFrom'>): boolean {
  return task.step === 'building' && task.setUpFrom === SETUP_FAILED
}

// Why a task's dependencies are installed again before its tests, or null when they stand. A task
// with no recorded lockfile hash predates the record: it is checked by its folder alone. A link to
// the main folder's packages goes once they no longer suit the task, as when main's lockfile changed.
export function setupReason(o: {
  recorded: string | undefined
  hash: string
  folderPresent: boolean
  staleLink: boolean
}): 'folder' | 'lockfile' | 'main' | null {
  if (!o.folderPresent) return 'folder'
  if (o.recorded !== undefined && o.recorded !== o.hash) return 'lockfile'
  return o.staleLink ? 'main' : null
}

// The command that installs the project's dependencies, from the names of the files at its root;
// null when no lockfile says, as in a Go module, which fetches its dependencies as it builds.
export function detectedSetupCommand(files: readonly string[]): string | null {
  const names = new Set(files)
  const command = setupOf(files)?.command ?? null
  // Yarn 1 ignores --immutable and installs without holding to the lockfile; Yarn 2 and later take
  // --frozen-lockfile as an old name for it, so only a project known to be on Yarn 2 gets the new one.
  return command === 'yarn install --frozen-lockfile' && names.has('.yarnrc.yml')
    ? 'yarn install --immutable'
    : command
}

// Whether a task may use the main folder's node_modules instead of installing its own: a JavaScript
// project without workspaces, whose task lockfile is the main folder's, and whose main folder has
// its packages installed. Workspaces are left out because each package keeps a node_modules of its
// own that a single link at the root would not bring.
export function canLinkMain(o: {
  files: readonly string[]
  packageJson: unknown
  taskLock: string
  mainLock: string | null
  mainModulesExists: boolean
}): boolean {
  const { packageJson } = o
  if (typeof packageJson !== 'object' || packageJson === null) return false
  return (
    setupOf(o.files)?.folder === NODE_MODULES &&
    !('workspaces' in packageJson) &&
    !o.files.includes('pnpm-workspace.yaml') &&
    o.taskLock === o.mainLock &&
    o.mainModulesExists
  )
}

// A shell exits 127 when it cannot find a command, as when a package script calls a tool the
// dependencies should have installed; a runner that hides the code still prints the shell's line:
// "sh: tsc: command not found" (macOS sh), "bash: line 1: tsc: command not found" (bash 4+),
// "sh: 1: tsc: not found" (dash), "zsh: command not found: tsc". A line merely mentioning "not found" is a test's own output.
// `$` in a multiline pattern also ends a line at the \r of a Windows tool's CRLF.
const SHELL_MISSING_COMMAND =
  /^(?:\S*\/)?(?:ba|z|da)?sh: (?:(?:line )?\d+: )?(?:\S+: (?:command )?not found|command not found: \S+)$/m
// cmd.exe, which runs npm's package scripts on Windows and does not exit 127, prints this in English only.
const CMD_MISSING_COMMAND = /^'[^'\r\n]+' is not recognized as an internal or external command,$/m

export function isMissingCommand(run: TestRun): boolean {
  return (
    !run.passed &&
    (run.code === 127 ||
      SHELL_MISSING_COMMAND.test(run.output) ||
      CMD_MISSING_COMMAND.test(run.output))
  )
}
