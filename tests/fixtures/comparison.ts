import type { Comparison, ComparisonMember } from '../../src/shared/comparison'
import type { AgentKind } from '../../src/shared/types'

export function memberFor(
  agent: AgentKind,
  patch: Partial<ComparisonMember> = {}
): ComparisonMember {
  return {
    agent,
    accountId: `${agent}-account`,
    taskId: agent,
    sessionId: agent,
    branch: `moly/${agent}`,
    sent: true,
    ...patch
  }
}

export function comparisonFor(
  members: ComparisonMember[],
  patch: Partial<Comparison> = {}
): Comparison {
  return {
    id: 'comparison',
    projectId: 'project',
    title: 'Add tags',
    text: 'Add tags to notes',
    baseCommit: 'base',
    createdAt: '2026-11-08T12:00:00.000Z',
    skillFlowId: null,
    members,
    decision: null,
    ...patch
  }
}
