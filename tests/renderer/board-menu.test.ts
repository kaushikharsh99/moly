import { expect, it } from 'vitest'
import type {
  BoardCard,
  BoardLane,
  BoardModel,
  SpaceTagData
} from '../../src/renderer/src/board-model'
import {
  boardContent,
  boardTitleParts,
  filterBoardBy,
  filterRowSelected,
  menuCounts,
  nowBadge,
  openBoardPage,
  picksOnBoard,
  withPullCounts,
  BOARD_HOME
} from '../../src/renderer/src/board-menu'
import { t } from '../../src/renderer/src/strings/t'

const work: SpaceTagData = { id: 'work', name: 'Work', color: 0, icon: 'briefcase' }
const home: SpaceTagData = { id: 'home', name: 'Home', color: 1, icon: 'home' }
const spaces = [work, home]

function card(sessionId: string, space: SpaceTagData, patch: Partial<BoardCard> = {}): BoardCard {
  return {
    name: sessionId,
    removing: false,
    space,
    sessionId,
    agent: 'claude',
    status: 'idle',
    paused: false,
    needsYou: false,
    backgroundRunning: 0,
    done: false,
    lastLine: `${sessionId} line`,
    lastActiveAt: '2026-11-16T10:00:00Z',
    led: false,
    ...patch
  }
}

function lane(
  taskId: string,
  space: SpaceTagData,
  cards: BoardCard[],
  cleanable = false
): BoardLane {
  return { taskId, space, title: taskId, cleanable, cards }
}

function waitingRow(sessionId: string, space: SpaceTagData): BoardModel['needsYou'][number] {
  return {
    kind: 'question',
    space,
    sessionId,
    requestId: null,
    questionRef: 'wait',
    title: 'Question',
    since: ''
  }
}

const NO_LED: BoardModel['led'] = { needs: [], groups: [], asking: new Set() }

function busyModel(): BoardModel {
  return {
    led: NO_LED,
    comparisons: [],
    lanes: [
      lane('asking', work, [card('asking', work, { status: 'running', needsYou: true })]),
      lane('stopped', home, [card('stopped', home, { status: 'error' })]),
      lane('building', work, [
        card('builder', work, { status: 'running' }),
        card('reviewer', work, { status: 'error', paused: true }),
        card('finished-helper', work, { done: true })
      ]),
      lane('drafting', home, [card('drafter', home, { status: 'running' })]),
      lane('helpers', home, [card('helping', home, { backgroundRunning: 2 })]),
      lane('unread', work, [card('unread', work, { done: true })]),
      lane('merged', work, [card('merged', work)], true),
      lane('seen', home, [card('seen', home, { lastActiveAt: '2026-11-16T11:00:00Z' })])
    ],
    needsYou: [
      waitingRow('asking', work),
      {
        kind: 'stopped',
        space: home,
        sessionId: 'stopped',
        requestId: null,
        questionRef: null,
        title: 'stopped',
        since: ''
      }
    ]
  }
}

it('the Now badge counts what waits in every space whatever the filter, else the running count', () => {
  const model = busyModel()
  expect(nowBadge(menuCounts(model, null))).toEqual({ kind: 'waiting', count: 2 })
  expect(nowBadge(menuCounts(model, home.id))).toEqual({ kind: 'waiting', count: 2 })
  const calm = { ...model, needsYou: [] }
  expect(nowBadge(menuCounts(calm, work.id))).toEqual({ kind: 'running', count: 3 })
  expect(
    nowBadge(menuCounts({ lanes: [], needsYou: [], comparisons: [], led: NO_LED }, null))
  ).toBeNull()
})

it('counts what waits per space for the filter rows', () => {
  expect(menuCounts(busyModel(), null).waitingBySpace).toEqual({ work: 1, home: 1 })
  expect(
    menuCounts({ lanes: [], needsYou: [], comparisons: [], led: NO_LED }, null).waitingBySpace
  ).toEqual({})
})

it('Running groups working sessions by worktree; a paused session stays but is not counted', () => {
  const content = boardContent(busyModel(), null)
  expect(
    content.running.map(({ lane, cards }) => [lane.taskId, cards.map((c) => c.sessionId)])
  ).toEqual([
    ['building', ['builder', 'reviewer']],
    ['drafting', ['drafter']],
    ['helpers', ['helping']]
  ])
  expect(content.runningCount).toBe(3)
})

it('Idle lists worktrees with no agent working: not reviewed yet, then finished', () => {
  const model = busyModel()
  model.needsYou = model.needsYou.filter(({ sessionId }) => sessionId !== 'stopped')
  const idle = boardContent(model, null).idle
  expect(idle.map(({ lane, group, stopped }) => [lane.taskId, group, stopped])).toEqual([
    ['stopped', 'review', true],
    ['unread', 'review', false],
    ['seen', 'finished', false],
    ['merged', 'finished', false]
  ])
  expect(idle.find(({ lane }) => lane.taskId === 'seen')?.latest?.sessionId).toBe('seen')
  expect(menuCounts(model, null).idle).toBe(4)
})

it('a worktree with no live session is finished and a waiting one is never idle', () => {
  const model: BoardModel = {
    led: NO_LED,
    comparisons: [],
    lanes: [lane('empty', work, []), lane('asking', work, [card('asking', work)])],
    needsYou: [waitingRow('asking', work)]
  }
  expect(boardContent(model, null).idle).toEqual([
    { lane: model.lanes[0], group: 'finished', stopped: false, latest: null }
  ])
})

it('a space filter narrows Needs you, Running and Idle', () => {
  const content = boardContent(busyModel(), home.id)
  expect(content.needsYou.map(({ sessionId }) => sessionId)).toEqual(['stopped'])
  expect(content.running.map(({ lane }) => lane.taskId)).toEqual(['drafting', 'helpers'])
  expect(content.runningCount).toBe(2)
  expect(content.idle.map(({ lane }) => lane.taskId)).toEqual(['seen'])
  expect(menuCounts(busyModel(), work.id).idle).toBe(2)
})

it('choosing a space keeps Idle open and leaves Accounts for Now', () => {
  const idle = openBoardPage(BOARD_HOME, 'idle')
  expect(filterBoardBy(idle, home.id)).toEqual({ page: 'idle', spaceId: home.id })
  const accounts = openBoardPage(filterBoardBy(BOARD_HOME, work.id), 'accounts')
  expect(accounts).toEqual({ page: 'accounts', spaceId: work.id })
  expect(filterBoardBy(accounts, null)).toEqual({ page: 'now', spaceId: null })
})

it('highlights the filter row only on Now and Idle', () => {
  const view = filterBoardBy(BOARD_HOME, work.id)
  expect(filterRowSelected(view, work.id)).toBe(true)
  expect(filterRowSelected(view, null)).toBe(false)
  expect(filterRowSelected(BOARD_HOME, null)).toBe(true)
  expect(filterRowSelected(openBoardPage(view, 'accounts'), work.id)).toBe(false)
  expect(filterRowSelected(openBoardPage(view, 'storage'), work.id)).toBe(false)
})

it('titles the Board with the page and the filter', () => {
  const view = filterBoardBy(BOARD_HOME, home.id)
  expect(boardTitleParts(view, spaces)).toEqual([t('boardMenu.now'), 'Home'])
  expect(boardTitleParts(openBoardPage(view, 'idle'), spaces)).toEqual([
    t('boardMenu.idle'),
    'Home'
  ])
  expect(boardTitleParts(openBoardPage(view, 'accounts'), spaces)).toEqual([
    t('boardMenu.accounts')
  ])
  expect(boardTitleParts(openBoardPage(view, 'storage'), spaces)).toEqual([t('boardMenu.storage')])
  expect(boardTitleParts(view, [work])).toEqual([t('boardMenu.now')])
})

it('counts pull requests that wait on the author with what waits, per space too', () => {
  const counts = withPullCounts(menuCounts(busyModel(), null), [{ space: home }, { space: home }])
  expect(counts.waiting).toBe(4)
  expect(counts.waitingBySpace).toEqual({ work: 1, home: 3 })
  expect(
    nowBadge(
      withPullCounts(menuCounts({ lanes: [], needsYou: [], comparisons: [], led: NO_LED }, null), [
        { space: work }
      ])
    )
  ).toEqual({
    kind: 'waiting',
    count: 1
  })
})

it('keeps only the picks the Now page shows, waiting or running', () => {
  const content = boardContent(busyModel(), null)
  expect(picksOnBoard(content, ['seen', 'asking', 'builder', 'gone'])).toEqual([
    'asking',
    'builder'
  ])
})
