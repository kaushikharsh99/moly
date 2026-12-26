export const MOLY_STORAGE = ['worktrees', 'chats', 'checkpoints'] as const
export const OTHER_STORAGE = ['claudeProjects', 'codexSessions'] as const
export const STORAGE_KEYS = [...MOLY_STORAGE, ...OTHER_STORAGE] as const

export type StorageKey = (typeof STORAGE_KEYS)[number]

export interface StorageReport {
  // Absent until a measurement has finished.
  bytes: Partial<Record<StorageKey, number>>
  measuring: boolean
  failed: boolean
  // Folders shown to the person, with the home folder written as ~.
  places: Record<StorageKey, string>
  // Deleted items Windows would not take into the Recycle Bin, with the home folder written as ~.
  stuckDeletes: readonly string[]
}

export function keptByMoly(bytes: StorageReport['bytes']): number {
  return MOLY_STORAGE.reduce((sum, key) => sum + (bytes[key] ?? 0), 0)
}

export const FREE_KINDS = ['worktrees', 'packages', 'chats', 'checkpoints'] as const
export type FreeKind = (typeof FREE_KINDS)[number]

// Days since last use or change before Free up advises an item.
export type AdviceAges = Record<Exclude<FreeKind, 'checkpoints'>, number>
export const ADVICE_AGES: AdviceAges = { worktrees: 14, packages: 14, chats: 30 }

export const CLEANUP_AGES = [14, 30, 60] as const
export type CleanupAge = (typeof CLEANUP_AGES)[number]

// Chats and rewind points go to the Trash; worktrees and packages are deleted.
export function goesToTrash(kind: FreeKind): boolean {
  return kind === 'chats' || kind === 'checkpoints'
}

// A worktree or package target is named by its task id; a chat log or rewind point by its path.
export interface FreeTarget {
  id: string
  bytes: number
}

export interface FreeItem {
  kind: FreeKind
  bytes: number
  targets: FreeTarget[]
}

export const KEEP_REASONS = [
  'openSession',
  'comparing',
  'recent',
  'noPrPolicy',
  'noGithub',
  'notMerged',
  'unpushed',
  'uncommitted',
  'onBoard',
  'refused'
] as const
export type KeepReason = (typeof KEEP_REASONS)[number]

export const KEPT_LABEL_LIMIT = 5

export interface KeptItem {
  kind: FreeKind
  reason: KeepReason
  count: number
  labels: string[]
}

export function addKept(
  groups: KeptItem[],
  kind: FreeKind,
  reason: KeepReason,
  label: string
): void {
  let group = groups.find((item) => item.kind === kind && item.reason === reason)
  if (!group) {
    group = { kind, reason, count: 0, labels: [] }
    groups.push(group)
  }
  group.count++
  if (group.labels.length < KEPT_LABEL_LIMIT) group.labels.push(label)
}

export interface AdviceResult {
  items: FreeItem[]
  kept: KeptItem[]
}

export interface FreeRequest {
  kind: FreeKind
  ids: string[]
}

export interface StorageAdvice {
  items: FreeItem[]
  // What this run of the app freed, by kind.
  freed: Partial<Record<FreeKind, FreeTarget[]>>
  checking: boolean
  freeing: boolean
}

export interface AutoCleanup {
  on: boolean
  ageDays: CleanupAge
  kinds: FreeKind[]
}

export const CLEANUP_RUN_LIMIT = 10
export const CLEANUP_ITEM_LIMIT = 50

export interface CleanupRun {
  ageDays: CleanupAge
  kept: KeptItem[]
  at: string
  bytes: number
  // What went, as shown to the person; `more` counts what did not fit.
  items: string[]
  more: number
}

export function appendCleanupRun(runs: CleanupRun[], run: CleanupRun): CleanupRun[] {
  return [run, ...runs].slice(0, CLEANUP_RUN_LIMIT)
}

export function canBeFreed(advice: StorageAdvice | null): number {
  return advice?.items.reduce((sum, item) => sum + item.bytes, 0) ?? 0
}
