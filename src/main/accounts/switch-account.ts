import { sessionDeletionDate } from '../../shared/sessions'
import { handoffTargets } from '../../shared/handoff'
import { isLiveSession, projectOfSession } from '../../shared/sessions'
import { resolveIdentity } from '../../shared/overrides'
import {
  accountIdsFor,
  type AgentKind,
  type AiAccount,
  type AppState,
  type BackgroundItem,
  type ChatItem,
  type Session,
  type Vendor
} from '../../shared/types'
import { t, tEnglish } from '../../renderer/src/strings/t'
import { handOn } from '../agents/hand-on'
import { saveHandover } from '../agents/handover'
import type { SessionManager } from '../agents/session-manager'
import { byId } from '../../shared/by-id'
import { overAccountLimit } from '../../shared/comparison-limit'
import { unfrozenAccountId } from '../identity'
import { textOf } from '../../shared/content'
import type { StateStore } from '../store'

export const HANDOFF_PROMPT = tEnglish('prompts.handoff')
export interface SwitchDeps {
  store: StateStore
  sessions: SessionManager
  handoffsDir: string
}

export function transferPrompt(input: {
  taskTitle: string
  branch: string
  summary: string
  baseRef: string
}): string {
  return tEnglish('prompts.transfer', input)
}

export function stoppedWorkLine(item: BackgroundItem): string {
  const name = item.name || item.command
  if (!name) return ''
  if (item.command && item.command !== name) return `- ${name} — ${item.command}`
  return `- ${name}`
}

export function withStoppedWork(
  lines: readonly string[],
  text: string,
  template:
    | 'prompts.stoppedWork'
    | 'prompts.restartStoppedWork'
    | 'prompts.quitStoppedWork' = 'prompts.stoppedWork'
): string {
  const tasks = lines.filter(Boolean).join('\n')
  return tasks ? `${tEnglish(template, { tasks })}\n${text}` : text
}

export function switchContinuation(input: {
  turnRunning: boolean
  turnEndedCleanly: boolean
  turnStoppedByOperator: boolean
  stopped: readonly string[]
  queued: boolean
  thenContinue: boolean | undefined
  paused: boolean
}): { continuing: boolean; prompt: string | null } {
  if (input.turnStoppedByOperator) return { continuing: input.queued, prompt: null }
  const continuing =
    (input.turnRunning && !input.turnEndedCleanly) ||
    input.stopped.length > 0 ||
    input.queued ||
    (input.thenContinue ?? input.paused)
  const tasks = input.stopped.filter(Boolean).join('\n')
  if (!continuing || (input.queued && !tasks)) return { continuing, prompt: null }
  const prompt = withStoppedWork(input.stopped, tEnglish('prompts.continue'))
  return { continuing, prompt }
}

export function transcriptDigest(
  items: readonly ChatItem[],
  maxItems = 10,
  maxChars = 8000
): string {
  if (maxItems <= 0 || maxChars <= 0) return ''
  const kept: string[] = []
  let chars = 0
  for (let i = items.length - 1; i >= 0 && kept.length < maxItems && chars < maxChars; i--) {
    const item = items[i]
    if (item.kind !== 'user' && item.kind !== 'agent') continue
    const text = `${item.kind}: ${textOf(item.content)}`
    chars += text.length + (kept.length > 0 ? 2 : 0)
    kept.push(text)
  }
  return kept.reverse().join('\n\n').slice(-maxChars)
}

export function spaceSwitchPeers(
  state: AppState,
  source: Session,
  fromAccountId: string | null,
  toAccountId: string
): Session[] {
  const sourceProject = projectOfSession(state, source)
  const space = state.spaces.find(({ id }) => id === sourceProject?.spaceId)
  if (!sourceProject || !space) return []
  return state.sessions.filter((peer) => {
    const project = projectOfSession(state, peer)
    return (
      peer.id !== source.id &&
      peer.agent === source.agent &&
      peer.accountId === fromAccountId &&
      isLiveSession(peer) &&
      project?.spaceId === space.id &&
      accountIdsFor(resolveIdentity(space, project), source.agent).includes(toAccountId) &&
      !overAccountLimit(state, peer.taskId, toAccountId)
    )
  })
}

export function switchTarget(state: AppState, session: Session, toAccountId: string): AiAccount {
  const task = byId(state.tasks, session.taskId, 'task')
  const project = byId(state.projects, task.projectId, 'project')
  const space = byId(state.spaces, project.spaceId, 'space')
  const target = state.aiAccounts.find((account) => account.id === toAccountId)
  const ids = accountIdsFor(resolveIdentity(space, project), session.agent)
  if (!target || target.vendor !== session.agent || !ids.includes(toAccountId)) {
    throw new Error(t('switching.notAssigned', { label: target?.label ?? toAccountId }))
  }
  if (session.accountId === toAccountId) {
    throw new Error(t('switching.alreadyOn', { label: target.label }))
  }
  return target
}

export async function handoffToAccount(
  d: SwitchDeps,
  sessionId: string,
  to: { agent: AgentKind; accountId: string | null },
  o: { summary?: string; signal?: AbortSignal; carryQueued?: boolean } = {}
): Promise<Session> {
  return d.sessions.duringHandoff(sessionId, async () => {
    o.signal?.throwIfAborted()
    const state = d.store.get()
    const old = byId(state.sessions, sessionId, 'session')
    const task = byId(state.tasks, old.taskId, 'task')
    const summary =
      o.summary ??
      (old.pausedUntil
        ? await d.sessions.savedSummary(sessionId)
        : await handoffSummary(d, sessionId, o.signal))
    await saveHandover(d.handoffsDir, sessionId, summary)
    const { session } = await d.sessions.createSession(old.taskId, to.agent, {
      accountId: to.accountId,
      requireStart: true,
      spawnedBySessionId: old.spawnedBySessionId ?? undefined,
      policy: old.policy,
      frontend: old.frontend,
      namedAfter: old.id,
      ...(to.agent === old.agent ? { optionValues: old.options } : {})
    })
    await d.sessions.enqueue(session.id, {
      origin: 'transfer',
      text: transferPrompt({
        taskTitle: task.title,
        branch: task.branch,
        summary,
        baseRef: task.baseRef
      }),
      startsTurn: true
    })
    d.store.update((draft) => {
      const source = byId(draft.sessions, sessionId, 'session')
      byId(draft.sessions, session.id, 'session').preview = source.preview
      source.preview = null
      if (o.carryQueued) {
        const carried = draft.pendingPrompts.filter(
          (prompt) => prompt.sessionId === sessionId && prompt.status === 'queued'
        )
        draft.pendingPrompts = draft.pendingPrompts.filter((prompt) => !carried.includes(prompt))
        draft.pendingPrompts.push(
          ...carried.map((prompt) => ({ ...prompt, sessionId: session.id }))
        )
      }
      handOn(draft, sessionId, session.id)
      source.deleteAfter = sessionDeletionDate()
      source.pausedUntil = null
      source.limitHit = null
      source.frontend = false
    })
    const label =
      state.aiAccounts.find((account) => account.id === to.accountId)?.label ??
      t(`vendor.${to.agent}`)
    d.sessions.notice(sessionId, t('switching.handedOff', { label }))
    return session
  })
}

async function handoffSummary(
  d: SwitchDeps,
  sessionId: string,
  signal?: AbortSignal
): Promise<string> {
  const { sessions } = d
  const stop = signal ? AbortSignal.any([sessions.quitSignal, signal]) : sessions.quitSignal
  stop.throwIfAborted()
  const result = Promise.withResolvers<string>()
  const onQuit = (): void => result.reject(stop.reason)
  stop.addEventListener('abort', onQuit, { once: true })
  const unsubscribe = sessions.onTurnEnd((event) => {
    if (event.sessionId !== sessionId || !event.origins.includes('handoff')) return
    if (event.error) result.reject(event.error)
    else if (event.stopReason !== 'end_turn')
      result.reject(new Error(t('switching.summaryUnfinished')))
    else result.resolve(event.finalMessage)
  })
  try {
    const queued = sessions.enqueue(sessionId, {
      origin: 'handoff',
      text: HANDOFF_PROMPT,
      startsTurn: true
    })
    const [summary] = await Promise.all([result.promise, queued])
    return summary
  } catch (error) {
    d.store.update((draft) => {
      draft.pendingPrompts = draft.pendingPrompts.filter(
        (p) => !(p.sessionId === sessionId && p.origin === 'handoff')
      )
    })
    throw error
  } finally {
    unsubscribe()
    stop.removeEventListener('abort', onQuit)
  }
}

export async function transferToVendor(
  d: SwitchDeps,
  sessionId: string,
  vendor: Vendor,
  signal?: AbortSignal
): Promise<Session> {
  const state = d.store.get()
  const session = byId(state.sessions, sessionId, 'session')
  if (session.agent === vendor)
    throw new Error(t('switching.alreadyOn', { label: t(`vendor.${vendor}`) }))
  if (!handoffTargets(state, session).includes(vendor))
    throw new Error(t('switching.noTarget', { agent: t(`vendor.${vendor}`) }))
  const task = byId(state.tasks, session.taskId, 'task')
  const project = byId(state.projects, task.projectId, 'project')
  const space = byId(state.spaces, project.spaceId, 'space')
  return handoffToAccount(
    d,
    sessionId,
    {
      agent: vendor,
      accountId:
        unfrozenAccountId(state, space.id, resolveIdentity(space, project), vendor, undefined) ??
        null
    },
    { signal }
  )
}
