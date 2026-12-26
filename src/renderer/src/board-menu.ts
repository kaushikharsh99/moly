import { comparedTasks, type BoardComparison } from './board-comparisons'
import type { BoardCard, BoardLane, BoardModel } from './board-model'
import { ledRunning, type LedGroup, type LedNeed } from './board-orchestrators'
import type { NeedsYou } from './needs-you'
import { t } from './strings/t'

export type BoardPageId = 'now' | 'idle' | 'accounts' | 'storage'

export interface BoardView {
  page: BoardPageId
  spaceId: string | null
}

export const BOARD_HOME: BoardView = { page: 'now', spaceId: null }

export interface RunningGroup {
  lane: BoardLane
  cards: BoardCard[]
}

export interface IdleWorktree {
  lane: BoardLane
  group: 'review' | 'finished'
  stopped: boolean
  latest: BoardCard | null
}

export interface BoardContent {
  needsYou: NeedsYou[]
  led: { needs: LedNeed[]; groups: LedGroup[] }
  // Those still running, and those that wait for the author to decide or see the decision through.
  comparing: BoardComparison[]
  compared: BoardComparison[]
  running: RunningGroup[]
  runningCount: number
  idle: IdleWorktree[]
}

export interface MenuCounts {
  waiting: number
  running: number
  waitingBySpace: Record<string, number>
  idle: number
}

export function openBoardPage(view: BoardView, page: BoardPageId): BoardView {
  return { ...view, page }
}

// The filter narrows Now and Idle, so choosing a space from any other page shows Now.
export function filterBoardBy(view: BoardView, spaceId: string | null): BoardView {
  return { page: view.page === 'idle' ? 'idle' : 'now', spaceId }
}

function narrowedByFilter(page: BoardPageId): boolean {
  return page === 'now' || page === 'idle'
}

export function filterRowSelected(view: BoardView, spaceId: string | null): boolean {
  return narrowedByFilter(view.page) && view.spaceId === spaceId
}

// A filter on a space that no longer exists shows every space.
export function liveFilter(view: BoardView, spaces: readonly { id: string }[]): string | null {
  return spaces.some(({ id }) => id === view.spaceId) ? view.spaceId : null
}

export function boardTitleParts(
  view: BoardView,
  spaces: readonly { id: string; name: string }[]
): string[] {
  const page = t(`boardMenu.${view.page}`)
  const space = spaces.find(({ id }) => id === liveFilter(view, spaces))
  return narrowedByFilter(view.page) && space ? [page, space.name] : [page]
}

// Paused by a limit, a session keeps its place among the working ones but is not running.
function isRunning(card: BoardCard): boolean {
  return !card.needsYou && !card.paused && (card.status === 'running' || card.backgroundRunning > 0)
}

function showsInRunning(card: BoardCard): boolean {
  return isRunning(card) || (!card.needsYou && (card.paused || card.status === 'queued'))
}

function idleGroup(lane: BoardLane): IdleWorktree {
  const stopped = lane.cards.some((card) => card.status === 'error')
  const latest = lane.cards.reduce<BoardCard | null>(
    (newest, card) => (newest && newest.lastActiveAt >= card.lastActiveAt ? newest : card),
    null
  )
  return {
    lane,
    group: stopped || lane.cards.some((card) => card.done) ? 'review' : 'finished',
    stopped,
    latest
  }
}

const IDLE_ORDER = { review: 0, finished: 1 }

export function boardContent(model: BoardModel, spaceId: string | null): BoardContent {
  const inScope = (item: { space: { id: string } }): boolean =>
    spaceId === null || item.space.id === spaceId
  const waiting = new Set(model.needsYou.map((row) => row.sessionId))
  const comparisons = model.comparisons.filter(inScope)
  const comparing = comparisons.filter(({ phase }) => phase === 'running')
  const inComparison = comparedTasks(comparisons)
  const lanes = model.lanes.filter((lane) => inScope(lane) && !inComparison.has(lane.taskId))
  const running = lanes
    .map((lane) => ({
      lane,
      cards: lane.cards.filter((card) => !card.led && showsInRunning(card))
    }))
    .filter(({ cards }) => cards.length > 0)
  const idle = lanes
    .filter(
      (lane) =>
        !lane.cards.some(
          (card) => showsInRunning(card) || card.needsYou || waiting.has(card.sessionId)
        )
    )
    .map(idleGroup)
    .sort(
      (a, b) =>
        IDLE_ORDER[a.group] - IDLE_ORDER[b.group] ||
        (b.latest?.lastActiveAt ?? '').localeCompare(a.latest?.lastActiveAt ?? '')
    )
  const groups = model.led.groups.filter(inScope)
  return {
    needsYou: model.needsYou.filter(inScope),
    led: { needs: model.led.needs.filter(inScope), groups },
    comparing,
    compared: comparisons.filter(({ phase }) => phase !== 'running'),
    running,
    runningCount:
      running.flatMap(({ cards }) => cards).filter(isRunning).length +
      comparing.flatMap(({ members }) => members).filter(({ word }) => word === 'running').length +
      ledRunning(groups),
    idle
  }
}

export function menuCounts(model: BoardModel, spaceId: string | null): MenuCounts {
  const waitingBySpace: Record<string, number> = {}
  const { compared, runningCount } = boardContent(model, null)
  const waiting = [...model.needsYou, ...model.led.needs, ...compared]
  for (const row of waiting) waitingBySpace[row.space.id] = (waitingBySpace[row.space.id] ?? 0) + 1
  return {
    waiting: waiting.length,
    running: runningCount,
    waitingBySpace,
    idle: boardContent(model, spaceId).idle.length
  }
}

export function withPullCounts(
  counts: MenuCounts,
  pulls: readonly { space: { id: string } }[]
): MenuCounts {
  const waitingBySpace = { ...counts.waitingBySpace }
  for (const { space } of pulls) waitingBySpace[space.id] = (waitingBySpace[space.id] ?? 0) + 1
  return { ...counts, waiting: counts.waiting + pulls.length, waitingBySpace }
}

export function nowBadge(
  counts: MenuCounts
): { kind: 'waiting' | 'running'; count: number } | null {
  if (counts.waiting > 0) return { kind: 'waiting', count: counts.waiting }
  return counts.running > 0 ? { kind: 'running', count: counts.running } : null
}

// The picks the Now page still shows a box for: a session that left the Board is no longer picked.
export function picksOnBoard(content: BoardContent, picks: readonly string[]): string[] {
  const shown = new Set([
    ...content.needsYou.map(({ sessionId }) => sessionId),
    ...content.running.flatMap(({ cards }) => cards.map(({ sessionId }) => sessionId))
  ])
  return picks.filter((sessionId) => shown.has(sessionId))
}
