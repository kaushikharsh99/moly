import { sessionBackgroundRunning } from './background-count'
import { sessionGlyph, type GlyphState } from './glyphs'
import { isLiveSession } from '../../shared/sessions'
import { sidebarItems } from '../../shared/sidebar-order'
import { removalUnfinished } from '../../shared/sessions'
import type {
  AgentKind,
  ConversationResult,
  ConversationSnippetSegment,
  BackgroundItem,
  AppState,
  PermissionRequest,
  Project,
  QuickReplyState,
  Session,
  SessionStatus,
  Space,
  Task
} from '../../shared/types'

import type { OrchestratorState } from '../../shared/orchestrator/state'
import { t } from './strings/t'
import { agentName } from './format'
import { boardComparisons, comparedTasks, type BoardComparison } from './board-comparisons'
import { ledWork, type LedWork } from './board-orchestrators'
import { orderNeedsYou, questionRef, type NeedsYou } from './needs-you'
import { markWordStarts, searchWords, startsEveryWord } from './word-start-match'

export type SpaceTagData = Pick<Space, 'id' | 'name' | 'color' | 'icon'>

export interface BoardCard {
  name: string
  removing: boolean
  space: SpaceTagData
  sessionId: string
  agent: AgentKind
  status: SessionStatus
  paused: boolean
  needsYou: boolean
  backgroundRunning: number
  done: boolean
  lastLine: string
  lastActiveAt: string
  // The orchestrator's conversation or a task's builder: the orchestrator's group and cards on the
  // Board show it instead.
  led: boolean
}

export interface BoardLane {
  space: SpaceTagData
  taskId: string
  cleanable: boolean
  title: string
  cards: BoardCard[]
}

export interface BoardModel {
  lanes: BoardLane[]
  needsYou: NeedsYou[]
  led: LedWork
  comparisons: BoardComparison[]
}

const IDLE_URGENCY = 5
// From here the context bar warns and the session header emphasises Compact.
export const CONTEXT_WARN_FROM = 0.8

export function isDone(session: Pick<Session, 'status' | 'unread'>): boolean {
  return session.status === 'idle' && session.unread
}

export function contextOf({ context }: Pick<Session, 'context'>): number | null {
  return context && context.size > 0 ? context.used / context.size : null
}

function urgency(card: BoardCard): number {
  if (card.needsYou || (card.status === 'error' && !card.paused)) return 0
  if (card.paused) return 1
  if (card.done) return 2
  if (card.status === 'queued') return 4
  return card.status === 'running' || card.backgroundRunning > 0 ? 3 : IDLE_URGENCY
}

function laneUrgency(lane: BoardLane): number {
  return Math.min(IDLE_URGENCY, ...lane.cards.map(urgency))
}

type QuickReplies = Record<string, QuickReplyState>

// Run by an orchestrator: its conversation, its planner, or the session building a task.
function isLed(session: Session, task: Task | undefined): boolean {
  return Boolean(session.planner || task?.orchestratorHome || session.id === task?.builderSessionId)
}

// A question that waits for an answer: one the agent asked with its question tool, or one it ended
// its turn on that Moly offers replies for.
export function pendingQuestion(
  sessionId: string,
  quickReplies: QuickReplies
): QuickReplyState | undefined {
  const state = quickReplies[sessionId]
  return state && !state.loading && (state.question || state.kind === 'native') ? state : undefined
}

function sessionQuestionRef(session: Session, quickReplies: QuickReplies): string | null {
  return questionRef(pendingQuestion(session.id, quickReplies), session.operatorWait?.reason)
}

// Covers sessions whose question card is hidden for now, behind a permission or an orchestrator's
// own card: the card comes back with the same question, and its draft with it.
export function questionRefs(
  sessions: readonly Session[],
  quickReplies: QuickReplies
): Map<string, string> {
  return new Map(
    sessions.flatMap((session) => {
      const ref = sessionQuestionRef(session, quickReplies)
      return ref === null ? [] : [[session.id, ref] as const]
    })
  )
}

export function sessionNeedsYou(
  session: Session,
  requests: PermissionRequest[],
  quickReplies: QuickReplies
): boolean {
  return (
    requests.some((request) => request.sessionId === session.id) ||
    Boolean(session.operatorWait?.reason) ||
    Boolean(quickReplies[session.id]?.restored) ||
    pendingQuestion(session.id, quickReplies) !== undefined
  )
}

export type BulkRefusal = 'gone' | 'removing' | 'checker' | 'led'

export interface BulkRecipient {
  sessionId: string
  name: string
  worktree: string
  // The text answers a question the session asked, or the operator wait it stopped on.
  answers: boolean
}

export interface BulkRefused {
  sessionId: string
  // Empty when the session no longer exists.
  name: string
  reason: BulkRefusal
}

export interface BulkTargets {
  eligible: BulkRecipient[]
  ineligible: BulkRefused[]
}

export function bulkRefusal(
  session: Session | undefined,
  task: Task | undefined
): BulkRefusal | null {
  if (!session || !isLiveSession(session, { includeRemoving: true })) return 'gone'
  if (session.removing) return 'removing'
  if (session.checker) return 'checker'
  return isLed(session, task) ? 'led' : null
}

export function refusalText(refusal: BulkRefusal): string {
  return t(`board.bulk.reason.${refusal}`)
}

// The reason a row cannot be picked, for its line. A session being removed already says so there.
export function pickReason(refusal: BulkRefusal | null): string | null {
  return refusal === null || refusal === 'removing' ? null : refusalText(refusal)
}

// Who a reply sent to several sessions can reach. The main process decides again when the text is
// sent; this only says what the picker may offer.
export function bulkTargets(
  state: AppState,
  live: { quickReplies: QuickReplies },
  selectedIds: readonly string[]
): BulkTargets {
  const targets: BulkTargets = { eligible: [], ineligible: [] }
  const sessionsById = new Map(state.sessions.map((session) => [session.id, session]))
  const tasksById = new Map(state.tasks.map((task) => [task.id, task]))
  for (const sessionId of new Set(selectedIds)) {
    const session = sessionsById.get(sessionId)
    const reason = bulkRefusal(session, session && tasksById.get(session.taskId))
    if (reason) targets.ineligible.push({ sessionId, name: session?.name ?? '', reason })
    else if (session)
      targets.eligible.push({
        sessionId,
        name: session.name,
        worktree: tasksById.get(session.taskId)?.title ?? '',
        answers:
          pendingQuestion(sessionId, live.quickReplies)?.kind === 'native' ||
          Boolean(session.operatorWait?.reason)
      })
  }
  return targets
}

export interface SessionMark {
  status: SessionStatus
  paused: boolean
  needsYou: boolean
  done: boolean
  backgroundRunning: number
}

export function sessionMark(
  session: Session,
  sessions: Session[],
  live: {
    requests: PermissionRequest[]
    quickReplies: QuickReplies
    background: Record<string, BackgroundItem[]>
  }
): SessionMark {
  return {
    status: session.status,
    paused: session.pausedUntil !== null,
    needsYou: sessionNeedsYou(session, live.requests, live.quickReplies),
    done: isDone(session),
    backgroundRunning: sessionBackgroundRunning(
      session.id,
      sessions,
      live.background,
      live.requests
    )
  }
}

export function recipientGlyph(
  session: Session | undefined,
  sessions: Session[],
  live: Parameters<typeof sessionMark>[2],
  failed: boolean
): GlyphState {
  if (failed) return 'error'
  return session ? sessionGlyph(sessionMark(session, sessions, live)) : 'idle'
}

function cardOf(
  session: Session,
  requests: PermissionRequest[],
  live: Parameters<typeof boardModel>[1],
  space: SpaceTagData,
  mark: SessionMark,
  led: boolean
): BoardCard {
  const question = pendingQuestion(session.id, live.quickReplies)?.question
  return {
    ...mark,
    space,
    sessionId: session.id,
    name: session.name,
    agent: session.agent,
    removing: session.removing,
    paused: !session.removing && mark.paused,
    done: !session.removing && mark.done,
    lastLine: session.removing
      ? t(removalUnfinished(session) ? 'remove.unfinished' : 'remove.removing')
      : requests[0]?.title ||
        session.operatorWait?.reason ||
        question ||
        (live.lastLine[session.id] ?? ''),
    lastActiveAt: session.lastActiveAt,
    led
  }
}

export function boardModel(
  state: AppState,
  live: {
    requests: PermissionRequest[]
    quickReplies: QuickReplies
    lastLine: Record<string, string>
    background: Record<string, BackgroundItem[]>
    orchestrators: Record<string, OrchestratorState>
  }
): BoardModel {
  const board: BoardModel = {
    lanes: [],
    needsYou: [],
    led: ledWork(state, live.orchestrators),
    comparisons: []
  }
  const projectsById = new Map(state.projects.map((project) => [project.id, project]))
  const spacesById = new Map(state.spaces.map((space) => [space.id, space]))
  const spaceOf = (project: Project | undefined): SpaceTagData | null => {
    const owner = project && spacesById.get(project.spaceId)
    return owner ? { id: owner.id, name: owner.name, color: owner.color, icon: owner.icon } : null
  }
  board.comparisons = boardComparisons(state, live, (id) => spaceOf(projectsById.get(id)))
  const compared = comparedTasks(board.comparisons)
  const sessionsByTaskId = Map.groupBy(
    state.sessions.filter((session) => isLiveSession(session, { includeRemoving: true })),
    (session) => session.taskId
  )
  const requestsBySessionId = Map.groupBy(live.requests, (request) => request.sessionId)
  for (const task of state.tasks) {
    const project = projectsById.get(task.projectId)
    const space = spaceOf(project)
    if (!project || !space) continue
    const cards = (sessionsByTaskId.get(task.id) ?? []).map((session) => {
      // The orchestrator's own cards say when a builder stops, and ask its questions.
      const builder = session.id === task.builderSessionId
      const led = isLed(session, task)
      const silent = session.removing || board.led.asking.has(session.id)
      const pending = session.removing ? [] : (requestsBySessionId.get(session.id) ?? [])
      const ask = (kind: NeedsYou['kind'], title: string, questionRef: string | null): void => {
        board.needsYou.push({
          kind,
          space,
          sessionId: session.id,
          requestId: null,
          questionRef,
          title,
          since: session.lastActiveAt
        })
      }
      const wait = silent ? undefined : session.operatorWait?.reason
      const question = silent ? undefined : pendingQuestion(session.id, live.quickReplies)
      if (pending.length > 0) {
        board.needsYou.push(
          ...pending.map((request) => ({
            kind: 'permission' as const,
            space,
            sessionId: session.id,
            requestId: request.requestId,
            questionRef: null,
            title: request.title,
            since: request.askedAt
          }))
        )
      } else if (question || wait)
        ask(
          'question',
          question?.question || wait || '',
          sessionQuestionRef(session, live.quickReplies)
        )
      else if (session.status === 'error' && session.pausedUntil === null) {
        if (!builder && !compared.has(task.id)) ask('stopped', task.title, null)
      } else if (!session.removing && !led && !compared.has(task.id) && isDone(session))
        ask('finished', task.title, null)
      return cardOf(session, pending, live, space, sessionMark(session, state.sessions, live), led)
    })
    const policy = project.overrides.mergePolicy ?? state.settings.mergePolicy
    board.lanes.push({
      cleanable: policy === 'pr' || policy === 'pr-auto',
      space,
      taskId: task.id,
      title: task.title,
      cards
    })
  }
  board.lanes.sort((a, b) => laneUrgency(a) - laneUrgency(b))
  board.needsYou = orderNeedsYou(board.needsYou)
  return board
}

// What a project's rail monogram marks: a request waiting for you first, then a stopped session.
export function projectAttention(
  state: AppState,
  requests: PermissionRequest[],
  quickReplies: QuickReplies,
  projectId: string
): 'waiting' | 'error' | null {
  const taskIds = new Set(
    state.tasks.filter((task) => task.projectId === projectId).map(({ id }) => id)
  )
  const sessions = state.sessions.filter(
    (session) => taskIds.has(session.taskId) && isLiveSession(session, { includeRemoving: true })
  )
  if (sessions.some((session) => sessionNeedsYou(session, requests, quickReplies))) {
    return 'waiting'
  }
  return sessions.some(({ status, pausedUntil }) => status === 'error' && pausedUntil === null)
    ? 'error'
    : null
}

export function spaceAttention(
  state: AppState,
  requests: PermissionRequest[],
  quickReplies: QuickReplies,
  spaceId: string,
  background: Record<string, BackgroundItem[]>
): 'waiting' | 'error' | 'running' | null {
  const projects = state.projects.filter((project) => project.spaceId === spaceId)
  const attention = projects.map((project) =>
    projectAttention(state, requests, quickReplies, project.id)
  )
  if (attention.includes('waiting')) return 'waiting'
  if (attention.includes('error')) return 'error'
  const projectIds = new Set(projects.map(({ id }) => id))
  const taskIds = new Set(
    state.tasks.filter((task) => projectIds.has(task.projectId)).map(({ id }) => id)
  )
  const sessions = state.sessions.filter(
    (session) => taskIds.has(session.taskId) && isLiveSession(session)
  )
  return sessions.some(
    (session) =>
      sessionGlyph(sessionMark(session, state.sessions, { requests, quickReplies, background })) ===
      'running'
  )
    ? 'running'
    : null
}

export function needsAttention(
  status: ReturnType<typeof spaceAttention>
): status is 'waiting' | 'error' {
  return status === 'waiting' || status === 'error'
}

// A session that waits for you is still running, but it counts once, as waiting.
function isWorking(card: BoardCard): boolean {
  return card.status === 'running' && !card.needsYou
}

interface SessionRowText {
  title: ConversationSnippetSegment[]
  untitled: boolean
  detail: ConversationSnippetSegment[]
}

interface ActionRow {
  kind: 'needs-you' | 'space' | 'project' | 'task' | 'action'
  id: string
  label: string
}

interface SessionPaletteRow {
  kind: 'session'
  id: string
  label: string
  text: SessionRowText
}

export type PaletteRow = ActionRow | SessionPaletteRow

export interface ConversationRow extends ConversationResult {
  kind: 'conversation'
  id: string
  label: string
  heading: string
  session: Session
}

function chatTitle(session: Session): string {
  return session.nameSetByHand || !isDefaultName(session.name) ? session.name : ''
}

function chatDetail(state: AppState, session: Session): string {
  return t('palette.session', {
    agent: agentName(session.agent),
    task: state.tasks.find((task) => task.id === session.taskId)?.title ?? ''
  })
}

function sessionLabel(title: string, detail: string, archived: boolean): string {
  return [title || t('palette.untitled'), detail, archived ? t('palette.archived') : '']
    .filter(Boolean)
    .join(' · ')
}

export function paletteSessionLabel(state: AppState, session: Session): string {
  return sessionLabel(chatTitle(session), chatDetail(state, session), Boolean(session.archivedAt))
}

export function conversationRows(
  state: AppState,
  matches: ConversationResult[]
): ConversationRow[] {
  return matches.flatMap((match): ConversationRow[] => {
    const session = state.sessions.find(
      (session) => session.id === match.sessionId && !session.supersededBy
    )
    if (!session) return []
    const title = chatTitle(session)
    const detail = chatDetail(state, session)
    return [
      {
        ...match,
        kind: 'conversation',
        id: `${match.sessionId}:${match.itemId}`,
        label: sessionLabel(title, detail, Boolean(session.archivedAt)),
        heading: sessionLabel(title, detail, false),
        session
      }
    ]
  })
}

export function newTaskProjectId(state: AppState, selectedSpaceId: string | null): string {
  const spaceId = selectedSpaceId ?? sidebarItems(state.spaces)[0]?.id
  return (
    (state.projects.find((project) => project.spaceId === spaceId) ?? state.projects[0])?.id ?? ''
  )
}

// Same-named projects in one space are told apart by the shortest end of their parent path that differs.
export function projectFolder(state: AppState, project: Project): string {
  const twins = state.projects.filter(
    (other) =>
      other.id !== project.id && other.spaceId === project.spaceId && other.name === project.name
  )
  if (twins.length === 0) return ''
  const parents = (path: string): string[] => path.split('/').slice(0, -1)
  const own = parents(project.repoPath)
  for (let depth = 1; depth < own.length; depth++) {
    const end = own.slice(-depth).join('/')
    if (!twins.some((twin) => parents(twin.repoPath).slice(-depth).join('/') === end))
      return `${end}/`
  }
  return `${own.join('/')}/`
}

export function projectName(state: AppState, project: Project): string {
  return `${projectFolder(state, project)}${project.name}`
}

export function projectLabel(state: AppState, project: Project): string {
  const space = state.spaces.find((space) => space.id === project.spaceId)
  const name = projectName(state, project)
  return state.spaces.length > 1 && space
    ? t('newTask.projectInSpace', { project: name, space: space.name })
    : name
}

function isDefaultName(name: string): boolean {
  const base = t('session.defaultName')
  return name.startsWith(base) && /^( \d+)?$/.test(name.slice(base.length))
}

export function paletteModel(state: AppState, board: BoardModel, query: string): PaletteRow[] {
  const search = query.trim()
  if (search.startsWith('>')) {
    const typed = search.slice(1).trim()
    const words = searchWords(typed)
    return (['newTask', 'newSession', 'settings', 'toggleSidebar', 'appearance'] as const)
      .map((id) => ({ kind: 'action' as const, id, label: t(`palette.${id}`) }))
      .filter((row) => !typed || startsEveryWord(row.label, words))
  }
  const words = searchWords(search)
  const sessions = [...state.sessions]
    .filter((session) => !session.supersededBy)
    .sort((a, b) => b.lastActiveAt.localeCompare(a.lastActiveAt))
    .map((session) => {
      const title = chatTitle(session)
      const detail = chatDetail(state, session)
      const archived = Boolean(session.archivedAt)
      const row: SessionPaletteRow = {
        kind: 'session',
        id: session.id,
        label: sessionLabel(title, detail, archived),
        text: {
          title: markWordStarts(title || t('palette.untitled'), title ? words : []),
          untitled: !title,
          detail: markWordStarts(detail, words)
        }
      }
      return {
        row,
        searchable: `${title} ${detail} ${archived ? t('palette.archived') : ''}`,
        nameHit: startsEveryWord(title, words)
      }
    })
  const attention: PaletteRow[] = board.needsYou.map((row) => ({
    kind: 'needs-you',
    id: row.requestId ?? row.sessionId,
    label: row.title
  }))
  if (!search) return [...attention, ...sessions.map(({ row }) => row)]
  const matchingSessions = sessions
    .filter(({ searchable }) => startsEveryWord(searchable, words))
    .sort((a, b) => Number(b.nameHit) - Number(a.nameHit))
    .map(({ row }) => row)
  const labelled: PaletteRow[] = [
    ...attention,
    ...state.spaces
      .filter((space) => !space.hidden)
      .map((space) => ({ kind: 'space' as const, id: space.id, label: space.name })),
    ...state.projects.map((project) => ({
      kind: 'project' as const,
      id: project.id,
      label: projectName(state, project)
    })),
    ...state.tasks.map((task) => ({ kind: 'task' as const, id: task.id, label: task.title }))
  ]
  return [...labelled.filter((row) => startsEveryWord(row.label, words)), ...matchingSessions]
}

export function mostUrgentSession(model: BoardModel): string | null {
  const waiting = model.needsYou.filter((row) => row.kind !== 'finished')
  const attention = waiting.find((row) => row.requestId !== null) ?? waiting[0]
  if (attention) return attention.sessionId
  const cards = model.lanes.flatMap((lane) => lane.cards)
  return (
    (cards.find((card) => card.paused) ?? cards.find((card) => card.done) ?? cards.find(isWorking))
      ?.sessionId ?? null
  )
}
