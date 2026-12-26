import type { Project, Session, Task } from '../../src/shared/types'

const AT = '2026-11-08T12:00:00.000Z'

export function projectOf(id: string, spaceId: string): Project {
  return { id, spaceId, name: id, slug: id, repoPath: `/${id}`, secrets: [], overrides: {} }
}

export function taskOf(id: string, patch: Partial<Task> = {}): Task {
  return {
    id,
    adopted: false,
    ticket: null,
    projectId: 'project',
    title: id,
    branch: `moly/${id}`,
    worktreePath: `/worktrees/${id}`,
    baseRef: 'main',
    baseCommit: null,
    createdAt: AT,
    ...patch
  }
}

export function sessionOf(id: string, patch: Partial<Session> = {}): Session {
  return {
    preview: null,
    removing: false,
    deleteAfter: null,
    archivedAt: null,
    supersededBy: null,
    handoverFile: null,
    id,
    taskId: id,
    agent: 'claude',
    accountId: null,
    spawnedBySessionId: null,
    pausedUntil: null,
    limitHit: null,
    signInWait: null,
    failedTurn: null,
    acpSessionId: null,
    hasRunTurn: false,
    promptOrigins: [],
    policy: 'ask',
    status: 'idle',
    createdAt: AT,
    context: null,
    unread: false,
    lastActiveAt: AT,
    options: {},
    modelName: null,
    effortName: null,
    goal: null,
    frontend: false,
    name: 'New session',
    nameSetByHand: false,
    autoTitled: false,
    ...patch
  }
}
