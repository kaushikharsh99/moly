import {
  memberSession,
  memberWord,
  workMsOf,
  type Comparison,
  type ComparisonMember,
  type MemberWord
} from '../../shared/comparison'
import type { Verdict } from '../../shared/comparison-results'
import { accountName } from '../../shared/start-accounts'
import { taskSessions } from '../../shared/sessions'
import type { AppState, PermissionRequest, QuickReplyState } from '../../shared/types'
import { sessionNeedsYou } from './board-model'
import type { GlyphState } from './glyphs'

export interface Asking {
  requests: PermissionRequest[]
  quickReplies: Record<string, QuickReplyState>
}

export const WORD_GLYPH: Record<MemberWord, GlyphState> = {
  starting: 'queued',
  running: 'running',
  waiting: 'waiting',
  paused: 'paused',
  finished: 'done',
  stopped: 'idle',
  failed: 'error',
  removed: 'idle',
  merged: 'done',
  undone: 'idle',
  kept: 'done',
  discarded: 'idle'
}

const VERDICT_GLYPH: Record<Verdict['kind'], GlyphState> = {
  passed: 'done',
  failed: 'error',
  left: 'waiting',
  waiting: 'queued'
}

// The mark beside a result: its checks say more than that the agent finished.
export function resultGlyph(word: MemberWord, verdict: Verdict | null): GlyphState {
  return word === 'finished' && verdict ? VERDICT_GLYPH[verdict.kind] : WORD_GLYPH[word]
}

export function wordOf(
  state: AppState,
  comparison: Comparison,
  member: ComparisonMember,
  { requests, quickReplies }: Asking
): MemberWord {
  const waits =
    member.taskId !== null &&
    taskSessions(state.sessions, member.taskId).some((session) =>
      sessionNeedsYou(session, requests, quickReplies)
    )
  return memberWord(state, comparison, member, waits)
}

export interface MemberFacts {
  account: string
  // Null before any work.
  workMs: number | null
}

// turnStartedAt: when the turn running now began, whose time is not in the session's total yet.
export function memberFacts(
  state: AppState,
  member: ComparisonMember,
  turnStartedAt: string | undefined,
  now: number
): MemberFacts {
  const session = memberSession(state, member)
  if (!member.taskId || !session)
    return {
      account: member.ended?.account ?? accountName(state, member.accountId),
      workMs: member.ended?.workMs ?? null
    }
  const running = turnStartedAt ? Math.max(0, now - Date.parse(turnStartedAt)) : 0
  const workMs = workMsOf(state, member.taskId) + running
  return { account: accountName(state, session.accountId), workMs: workMs || null }
}
