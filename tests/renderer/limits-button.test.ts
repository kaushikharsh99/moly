// @vitest-environment jsdom
import claudeLogo from '@lobehub/icons-static-svg/icons/claude.svg'
import codexLogo from '@lobehub/icons-static-svg/icons/codex.svg'
import { act, createElement } from 'react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { defaultState } from '../../src/main/store'
import { LimitsButton } from '../../src/renderer/src/components/LimitsButton'
import { resetTime } from '../../src/renderer/src/format'
import { CLAUDE_USAGE_URL } from '../../src/renderer/src/limits'
import { useMoly } from '../../src/renderer/src/store'
import { t } from '../../src/renderer/src/strings/t'
import type {
  AccountFreeze,
  AiAccount,
  AppState,
  LimitSnapshot,
  Session
} from '../../src/shared/types'
import { button, get, click, limitsRowOf, mockMoly, render } from '../fixtures/dom'
import { projectOf, sessionOf, taskOf } from '../fixtures/session'

const trigger = (container: ParentNode): HTMLButtonElement =>
  get(container, 'button[aria-haspopup="dialog"]')
const initial = useMoly.getState()
const RESET = '2026-11-14T15:00:00Z'

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-11-14T10:00:00Z'))
  useMoly.setState(initial, true)
  mockMoly({})
})
afterEach(() => vi.useRealTimers())

const account = (id: string, vendor: AiAccount['vendor'], label: string): AiAccount => ({
  id,
  vendor,
  label,
  email: null,
  configDir: `/${id}`,
  createdAt: ''
})
const snapshot = (
  accountId: string,
  fiveHour: number | null,
  weekly: number | null,
  resetsAt: string | null = null
): LimitSnapshot => ({
  accountId,
  fiveHour: fiveHour === null ? null : { usedPct: fiveHour, resetsAt },
  weekly: weekly === null ? null : { usedPct: weekly, resetsAt },
  fetchedAt: '2026-11-14T09:59:00Z',
  source: 'live-event',
  stale: false
})

function setup(
  limits: LimitSnapshot[],
  {
    rail = false,
    freeze,
    claudeIds = ['c1', 'c2'],
    codexIds = ['x1'],
    answering
  }: {
    rail?: boolean
    freeze?: AccountFreeze
    claudeIds?: string[]
    codexIds?: string[]
    answering?: Pick<Session, 'agent' | 'accountId'>
  } = {}
): ReturnType<typeof render> & { state: AppState } {
  const state = defaultState()
  const space = state.spaces[0]
  state.aiAccounts = [
    { ...account('c1', 'claude', 'Work'), freeze },
    account('c2', 'claude', 'Spare'),
    account('x1', 'codex', 'Codex main'),
    account('g1', 'grok', 'Grok main')
  ]
  space.identity.claudeAccountIds = claudeIds
  space.identity.codexAccountIds = codexIds
  space.identity.grokAccountId = 'g1'
  state.grokUsage = [
    { accountId: 'g1', endedAt: new Date().toISOString(), costUsdTicks: 5.7e9, tokens: 500_000 }
  ]
  if (answering) {
    state.projects = [projectOf('p', space.id)]
    state.tasks = [taskOf('t', { projectId: 'p' })]
    state.sessions = [sessionOf('s', { taskId: 't', status: 'running', ...answering })]
  }
  useMoly.setState({ state, limits })
  return { state, ...render(createElement(LimitsButton, { state, space, rail })) }
}

const marks = (container: ParentNode): { logo: string; state: string; pause: boolean }[] =>
  [...trigger(container).querySelectorAll('.limits-mark')].map((mark) => ({
    logo: mark.querySelector('.agent-logo')?.getAttribute('style') ?? '',
    state: mark.className,
    pause: mark.querySelector('svg') !== null
  }))
const open = (container: ParentNode): Promise<void> => click(trigger(container))
const dialog = (container: ParentNode): HTMLElement => {
  const found = container.querySelector<HTMLElement>('[role="dialog"]')
  if (!found) throw new Error('Popover is closed')
  return found
}

it('shows no agent mark while every account has room', () => {
  const { container } = setup([snapshot('c1', 20, 30), snapshot('c2', 5, 5)])
  expect(marks(container)).toEqual([])
  expect(trigger(container).title).toBe('Limits · all accounts have room')
  expect(trigger(container).getAttribute('aria-label')).toBe(trigger(container).title)
})

const CLAUDE = { agent: 'claude', accountId: 'c1' } as const
const CODEX = { agent: 'codex', accountId: 'x1' } as const
const share = (container: ParentNode): string | undefined =>
  trigger(container).querySelector('.num')?.textContent

it('shows the answering agent’s share beside its logo, and only the mark of a low idle agent', () => {
  const limits = [snapshot('c1', 14, 10), snapshot('x1', null, 96)]
  expect(share(setup(limits).container)).toBeUndefined()
  const { container } = setup(limits, { answering: CLAUDE })
  expect(share(container)).toBe('14%')
  expect(marks(container)).toEqual([
    { logo: expect.stringContaining(claudeLogo), state: 'limits-mark room', pause: false },
    { logo: expect.stringContaining(codexLogo), state: 'limits-mark low', pause: false }
  ])
})

it('shows one marked logo when the answering agent is itself low or blocked', () => {
  const low = setup([snapshot('x1', null, 96)], { answering: CODEX })
  expect(marks(low.container)).toEqual([
    { logo: expect.stringContaining(codexLogo), state: 'limits-mark low', pause: false }
  ])
  const blocked = setup([snapshot('c1', 100, 30, RESET), snapshot('c2', 100, 30, RESET)], {
    answering: CLAUDE
  })
  expect(share(blocked.container)).toBe('100%')
  expect(marks(blocked.container)).toEqual([
    { logo: expect.stringContaining(claudeLogo), state: 'limits-mark blocked', pause: true }
  ])
})

it('keeps the gauge and every mark on the collapsed rail while an agent answers', () => {
  const { container } = setup([snapshot('x1', null, 96)], { rail: true, answering: CODEX })
  expect(share(container)).toBeUndefined()
  expect(marks(container)).toEqual([
    { logo: expect.stringContaining(codexLogo), state: 'limits-mark low', pause: false }
  ])
})

it('marks a low agent with a half badge and a blocked one with a pause badge, side by side', () => {
  const low = setup([snapshot('c1', 85, 92), snapshot('c2', 85, 10)])
  expect(marks(low.container)).toEqual([
    { logo: expect.stringContaining(claudeLogo), state: 'limits-mark low', pause: false }
  ])
  const both = setup([
    snapshot('c1', 100, 30, RESET),
    snapshot('c2', 100, 30, RESET),
    snapshot('x1', null, 90)
  ])
  expect(trigger(both.container).title).toMatch(
    new RegExp(`^Limits · Claude blocked until ${resetTime(RESET)} — no account left · Codex`)
  )
  expect(trigger(both.container).getAttribute('aria-label')).toBe(trigger(both.container).title)
  expect(marks(both.container)).toEqual([
    { logo: expect.stringContaining(claudeLogo), state: 'limits-mark blocked', pause: true },
    { logo: expect.stringContaining(codexLogo), state: 'limits-mark low', pause: false }
  ])
})

const rowOf = (container: ParentNode, label: string): HTMLTableRowElement =>
  limitsRowOf(dialog(container), label)
const cellTexts = (row: HTMLTableRowElement): (string | null)[] =>
  [...row.querySelectorAll('td:not(.limits-actions)')].map((cell) => cell.textContent)
const meters = (row: HTMLTableRowElement): (string | null)[][] =>
  [...row.querySelectorAll('[role="meter"]')].map((meter) => [
    meter.getAttribute('aria-label'),
    meter.getAttribute('aria-valuenow'),
    (['full', 'warn'] as const).find((tone) => meter.classList.contains(tone)) ?? 'room'
  ])
// Local time, so it is a Monday in every timezone.
const WEEK_RESET = new Date(2026, 10, 16, 12).toISOString()

it('shows a table with 5 hours and Week columns and accounts grouped under each agent', async () => {
  const { container } = setup([snapshot('c1', 30, 40, RESET)])
  await open(container)
  const card = dialog(container)
  expect(card.querySelector('h2')?.textContent).toBe(t('limits.popoverTitle', { space: 'Default' }))
  expect([...card.querySelectorAll('thead th')].map((head) => head.textContent)).toEqual([
    t('limits.table.account'),
    t('limits.shortWindow.fiveHour'),
    t('limits.shortWindow.weekly')
  ])
  expect(
    [...card.querySelectorAll('tbody')].map((group) => [
      group.getAttribute('aria-label'),
      ...[...group.querySelectorAll('.limits-row th')].map((name) => name.textContent)
    ])
  ).toEqual([
    ['Claude', 'Work', 'Spare'],
    ['Codex', 'Codex main'],
    ['Grok', 'Grok main']
  ])
})

it('gives each cell a named bar, its percentage and when that window resets, and a dash for a missing window', async () => {
  const { container } = setup([
    { ...snapshot('c1', 30, 40, RESET), weekly: { usedPct: 40, resetsAt: WEEK_RESET } },
    {
      ...snapshot('x1', null, 55),
      weekly: { usedPct: 55, resetsAt: WEEK_RESET }
    }
  ])
  await open(container)
  const work = rowOf(container, 'Work')
  expect(meters(work)).toEqual([
    ['Work · 5 hours', '30', 'room'],
    ['Work · Week', '40', 'room']
  ])
  expect(cellTexts(work)).toEqual([
    `30%${t('limits.cell.countdown', { time: '5h' })}`,
    `40%${resetTime(WEEK_RESET, new Date())}`
  ])
  expect(cellTexts(rowOf(container, 'Codex main'))).toEqual([
    t('limits.table.empty'),
    `55%${resetTime(WEEK_RESET, new Date())}`
  ])
  expect(cellTexts(rowOf(container, 'Spare'))).toEqual([
    t('limits.table.empty'),
    t('limits.table.empty')
  ])
})

it('stripes a bar from 80% and cross-hatches it at the limit, where the reset says in bold when it is back', async () => {
  const { container } = setup([snapshot('c1', 100, 85, RESET)])
  await open(container)
  const work = rowOf(container, 'Work')
  expect(meters(work).map(([, , tone]) => tone)).toEqual(['full', 'warn'])
  const resets = [...work.querySelectorAll('.limits-reset')]
  expect(resets.map((reset) => [reset.textContent, reset.classList.contains('full')])).toEqual([
    [t('limits.cell.back', { time: resetTime(RESET, new Date()) }), true],
    [resetTime(RESET, new Date()), false]
  ])
})

it('shows the frozen tag under a frozen account’s name', async () => {
  const { container } = setup([snapshot('c1', 30, 40)], {
    freeze: { spaceId: null, until: WEEK_RESET }
  })
  await open(container)
  expect(rowOf(container, 'Work').querySelector('th')?.lastElementChild?.textContent).toBe(
    t('limits.frozenTag.until', { time: 'Mon' })
  )
  expect(rowOf(container, 'Spare').querySelector('.limits-tag')).toBeNull()
})

it('shows Grok’s spend this week across both window columns', async () => {
  const { container } = setup([])
  await open(container)
  const spend = rowOf(container, 'Grok main').querySelector('td')
  expect(spend?.colSpan).toBe(2)
  expect(spend?.textContent).toBe(t('limits.grokSpend', { cost: '$0.57' }))
})

it('opens no account card: each row keeps Freeze and Move sessions in a ⋯ menu', async () => {
  const { container } = setup([snapshot('c1', 20, 30, RESET)])
  await open(container)
  const row = rowOf(container, 'Work')
  expect(row.closest('button')).toBeNull()
  await click(row)
  expect(dialog(container).querySelector('h2')).not.toBeNull()
  const more = button(row, t('limits.rowMenu', { account: 'Work' }))
  await click(more)
  expect(
    [...container.querySelectorAll('[role="menuitem"]')].map((item) => item.textContent)
  ).toEqual([t('limits.freeze.action'), t('limits.noSessionsToMove'), t('limits.openClaudeUsage')])
})

it('opens Claude usage from the Claude rows’ ⋯ menu, with Freeze and Move only on own accounts', async () => {
  const openExternal = vi.fn(async () => {})
  mockMoly({ openExternal })
  const { container } = setup([snapshot('c1', 20, 30)])
  await open(container)
  const rowMenu = (label: string): string => t('limits.rowMenu', { account: label })
  const items = (): (string | null)[] =>
    [...container.querySelectorAll('button[role="menuitem"]')].map((item) => item.textContent)
  await click(button(rowOf(container, 'Work'), rowMenu('Work')))
  expect(items()).toContain(t('limits.openClaudeUsage'))
  await click(button(container, t('limits.openClaudeUsage')))
  expect(openExternal).toHaveBeenCalledExactlyOnceWith(CLAUDE_USAGE_URL)
  for (const label of ['Codex main', 'Grok main']) {
    await click(button(rowOf(container, label), rowMenu(label)))
    expect(items()).not.toContain(t('limits.openClaudeUsage'))
    await click(button(rowOf(container, label), rowMenu(label)))
  }
})

it('gives the Default login Claude row a ⋯ menu holding only Open Claude usage, and the Codex one none', async () => {
  const openExternal = vi.fn(async () => {})
  mockMoly({ openExternal })
  const { container } = setup(
    [snapshot('default:claude', 20, 30), snapshot('default:codex', 20, 30)],
    { claudeIds: [], codexIds: [] }
  )
  await open(container)
  const label = t('limits.rowMenu', { account: t('accounts.defaultLogin') })
  expect(container.querySelectorAll(`button[aria-label="${label}"]`)).toHaveLength(1)
  await click(button(container, label))
  expect(
    [...container.querySelectorAll('[role="menuitem"]')].map((item) => item.textContent)
  ).toEqual([t('limits.openClaudeUsage')])
  await click(button(container, t('limits.openClaudeUsage')))
  expect(openExternal).toHaveBeenCalledExactlyOnceWith(CLAUDE_USAGE_URL)
})

it('closes only the row menu on Escape and returns focus to its ⋯ button', async () => {
  const { container } = setup([snapshot('c1', 20, 30)])
  await open(container)
  const more = button(container, t('limits.rowMenu', { account: 'Work' }))
  await click(more)
  await act(async () =>
    document.activeElement?.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })
    )
  )
  expect(container.querySelector('[role="menu"]')).toBeNull()
  expect(dialog(container)).toBeTruthy()
  expect(document.activeElement).toBe(more)
})

it('opens Settings on Accounts and closes the popover', async () => {
  const { container } = setup([])
  await open(container)
  await click(button(container, t('limits.openSettings')))
  expect(container.querySelector('[role="dialog"]')).toBeNull()
  expect(useMoly.getState().settingsView).toBe('accounts')
})

it('closes on Escape and returns focus to the button, and on a click outside', async () => {
  const { container } = setup([])
  await open(container)
  const opener = trigger(container)
  await act(async () =>
    document.activeElement?.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })
    )
  )
  expect(container.querySelector('[role="dialog"]')).toBeNull()
  expect(document.activeElement).toBe(opener)
  await open(container)
  await act(async () => {
    document.body.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }))
  })
  expect(container.querySelector('[role="dialog"]')).toBeNull()
})

it('opens from the collapsed rail too', async () => {
  const { container } = setup([snapshot('c1', 95, 10)], { rail: true })
  expect(trigger(container).classList.contains('rail-item')).toBe(true)
  await open(container)
  expect(dialog(container).style.position).toBe('fixed')
})
