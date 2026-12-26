import { isLiveSession, projectOfSession } from '../../shared/sessions'
import { frozenIn } from '../../shared/account-freeze'
import {
  accountIdsFor,
  defaultLimitId,
  AGENT_KINDS,
  EMPTY_IDENTITY,
  LIMIT_WINDOWS,
  type AgentKind,
  type AiAccount,
  type AppState,
  type GrokTurnUsage,
  type LimitSnapshot,
  type LimitWindow,
  type Project,
  type Session,
  type Space
} from '../../shared/types'
import { resolveIdentity, setOverrides } from '../../shared/overrides'
import { MODEL_FAMILIES, type ModelFamily } from '../../shared/model-family'
import {
  agentName,
  clockTime,
  countdownLabel,
  dayOrTime,
  minutesLabel,
  resetTime,
  usdLabel
} from './format'
import { TICKS_PER_USD, weekUsage } from '../../shared/grok-usage'
import { t } from './strings/t'

export const CLAUDE_USAGE_URL = 'https://claude.ai/settings/usage'

export function limitText(snapshot: LimitSnapshot | undefined): string {
  if (!snapshot || (!snapshot.fiveHour && !snapshot.weekly)) return t('limits.unavailable')
  const windows = LIMIT_WINDOWS.flatMap((key) => {
    const window = snapshot[key]
    if (!window) return []
    return [
      t(`limits.${key}`, { percent: ringPercent(window.usedPct) ?? 0 }) +
        (key === 'fiveHour' && window.resetsAt
          ? ` · ${t('limits.resets', { time: resetTime(window.resetsAt) })}`
          : '')
    ]
  })
  if (snapshot.stale) windows.push(t('limits.asOf', { time: clockTime(snapshot.fetchedAt) }))
  return windows.join(' · ')
}
function highestUsedShare(snapshot: LimitSnapshot): number {
  return Math.max(snapshot.fiveHour?.usedPct ?? -1, snapshot.weekly?.usedPct ?? -1)
}
export function nearLimit(snapshot: LimitSnapshot | undefined, threshold: number): boolean {
  return !!snapshot && highestUsedShare(snapshot) >= Math.min(90, 100 - threshold)
}
export function accountsProject(state: AppState, session: Session): Project | null {
  const project = projectOfSession(state, session)
  return project &&
    accountIdsFor({ ...EMPTY_IDENTITY, ...setOverrides(project.overrides) }, session.agent).length
    ? project
    : null
}
export function accountShortName(
  label: string | undefined,
  email: string | null | undefined,
  fallback: string
): string {
  return label || email?.split('@')[0] || fallback
}
export function pauseText(until: string, auto: boolean): string {
  return t(auto ? 'limits.pausedContinue' : 'limits.pausedReset', { time: resetTime(until) })
}
export function alternateAccounts(state: AppState, space: Space, session: Session): AiAccount[] {
  const project = projectOfSession(state, session)
  const ids = accountIdsFor(
    project ? resolveIdentity(space, project) : space.identity,
    session.agent
  )
  const current = session.accountId
  return ids.flatMap((id) => {
    const account = state.aiAccounts.find(
      (account) => account.id === id && account.vendor === session.agent
    )
    return account && id !== current ? [account] : []
  })
}
export function sessionLimitId(session: Session): string {
  return session.accountId ?? defaultLimitId(session.agent)
}

export interface BoardLimit {
  id: string
  spaces: Pick<Space, 'id' | 'name' | 'color' | 'icon'>[]
  vendor: AgentKind
  label: string
  accountLabel: string
  snapshot: LimitSnapshot | undefined
}
function wholePercent(percent: number): number {
  return Math.round(Math.max(0, Math.min(100, percent)))
}
export function ringPercent(percent: number | undefined): number | undefined {
  return percent === undefined ? undefined : wholePercent(percent)
}

export function hasFiveHourWindow(vendor: AgentKind): boolean {
  return vendor !== 'codex'
}

export function tightestWindow(
  snapshot: LimitSnapshot | undefined
): { window: (typeof LIMIT_WINDOWS)[number]; usedPct: number; resetsAt: string | null } | null {
  return (
    LIMIT_WINDOWS.flatMap((window) =>
      snapshot?.[window] ? [{ window, ...snapshot[window] }] : []
    ).sort((a, b) => b.usedPct - a.usedPct)[0] ?? null
  )
}
export function tightestPercent(
  vendor: AgentKind,
  fiveHour: number | undefined,
  weekly: number | undefined
): number | undefined {
  const used = [hasFiveHourWindow(vendor) ? fiveHour : undefined, weekly].filter(
    (value) => value !== undefined
  )
  return used.length === 0 ? undefined : ringPercent(Math.max(...used))
}

export function ownWindows(
  snapshot: LimitSnapshot | undefined,
  vendor: AgentKind
): LimitSnapshot | undefined {
  return snapshot && !hasFiveHourWindow(vendor) ? { ...snapshot, fiveHour: null } : snapshot
}
function spacesByAccount(state: AppState): Map<string, { vendor: AgentKind; spaces: Space[] }> {
  const accounts = new Map<string, { vendor: AgentKind; spaces: Space[] }>()
  for (const space of state.spaces) {
    const identities = state.projects
      .filter((project) => project.spaceId === space.id)
      .map((project) => resolveIdentity(space, project))
    identities.unshift(space.identity)
    for (const vendor of AGENT_KINDS) {
      const ids = new Set(
        identities.flatMap((identity) => {
          const resolved = accountIdsFor(identity, vendor)
          return resolved.length || vendor === 'grok' ? resolved : [defaultLimitId(vendor)]
        })
      )
      for (const id of ids) {
        const entry = accounts.get(id) ?? { vendor, spaces: [] }
        entry.spaces.push(space)
        accounts.set(id, entry)
      }
    }
  }
  return accounts
}

function byTightest(threshold: number): (a: BoardLimit, b: BoardLimit) => number {
  return (a, b) =>
    Number(nearLimit(b.snapshot, threshold)) - Number(nearLimit(a.snapshot, threshold)) ||
    (tightestWindow(b.snapshot)?.usedPct ?? -1) - (tightestWindow(a.snapshot)?.usedPct ?? -1)
}

export interface BoardAccount extends BoardLimit {
  email: string | null
}

export function boardAccounts(state: AppState, snapshots: LimitSnapshot[]): BoardAccount[] {
  const assigned = spacesByAccount(state)
  const accounts = [
    ...state.aiAccounts,
    ...[...assigned]
      .filter(
        ([id]) =>
          !id.startsWith('default:') && !state.aiAccounts.some((account) => account.id === id)
      )
      .map(([id, { vendor }]) => ({ id, vendor, label: t('accounts.defaultLogin'), email: null })),
    ...AGENT_KINDS.filter((vendor) => vendor !== 'grok').map((vendor) => ({
      id: defaultLimitId(vendor),
      vendor,
      label: t('accounts.defaultLogin'),
      email: null
    }))
  ]
  return accounts
    .map((account) => ({
      id: account.id,
      vendor: account.vendor,
      label: account.label,
      accountLabel: t('limits.account', {
        vendor: agentName(account.vendor),
        label: account.label
      }),
      email: account.email,
      spaces: assigned.get(account.id)?.spaces ?? [],
      snapshot: snapshots.find(({ accountId }) => accountId === account.id)
    }))
    .filter((row) => !row.id.startsWith('default:') || row.spaces.length || row.snapshot)
    .sort(byTightest(state.settings.switching.thresholdPct))
}

function liveWindows(
  snapshot: LimitSnapshot | undefined,
  vendor: AgentKind,
  now: Date
): LimitSnapshot | undefined {
  return withoutElapsed(ownWindows(snapshot, vendor), now)
}

function nextReset(snapshot: LimitSnapshot | undefined, now: Date): string | null {
  return (
    LIMIT_WINDOWS.flatMap((key) => {
      const window = snapshot?.[key]
      return window?.resetsAt && Date.parse(window.resetsAt) > now.getTime() ? [window] : []
    }).sort((a, b) => b.usedPct - a.usedPct)[0]?.resetsAt ?? null
  )
}

export function accountsInSpace(accounts: BoardAccount[], spaceId: string): BoardAccount[] {
  return accounts.filter(({ spaces }) => spaces.some(({ id }) => id === spaceId))
}

// Fixed on purpose: the switch threshold setting decides switching, not this warning.
const LOW_PERCENT = 80

interface RoomAccount {
  id: string
  label: string
  percent: number | undefined
}

export type AgentReserve = { vendor: AgentKind } & (
  | { state: 'room'; inUse: RoomAccount; resting: { label: string; until: string | null }[] }
  | { state: 'low'; inUse: RoomAccount; lastRoom: boolean }
  | { state: 'blocked'; freesAt: string | null }
)

// The used share of the window that resets soonest; an undated window counts as the furthest.
function closingPercent(snapshot: LimitSnapshot | undefined): number | undefined {
  const resetMs = (resetsAt: string | null): number =>
    resetsAt ? Date.parse(resetsAt) : Number.POSITIVE_INFINITY
  return ringPercent(
    LIMIT_WINDOWS.flatMap((key) => (snapshot?.[key] ? [snapshot[key]] : [])).sort(
      (a, b) => resetMs(a.resetsAt) - resetMs(b.resetsAt)
    )[0]?.usedPct
  )
}

// Moly runs on an account the space's sessions already use, else on the least used one with
// room; an account with no reading yet comes after any account with one.
function accountInUse(
  rooms: RoomAccount[],
  inUseIds: ReadonlySet<string>
): RoomAccount | undefined {
  const used = rooms.filter(({ id }) => inUseIds.has(id))
  const usage = ({ percent }: RoomAccount): number => percent ?? 100
  return (used.length ? used : rooms).toSorted((a, b) => usage(a) - usage(b))[0]
}

// When an account at its limit or frozen can work again; null when that is not known.
function freedAt(
  id: string,
  snapshot: LimitSnapshot | undefined,
  frozen: ReadonlyMap<string, string | null>,
  now: Date
): string | null {
  const ends = [
    ...(limitReached(snapshot) ? [accountLimitReset(snapshot, now)] : []),
    ...(frozen.has(id) ? [frozen.get(id) ?? null] : [])
  ]
  const dated = ends.filter((end): end is string => end !== null)
  if (dated.length < ends.length) return null
  return dated.toSorted((a, b) => Date.parse(b) - Date.parse(a))[0] ?? null
}

function earliest(times: (string | null)[]): string | null {
  return times.reduce<string | null>(
    (first, time) => (time && (!first || Date.parse(time) < Date.parse(first)) ? time : first),
    null
  )
}

export function spaceAccountIds(state: AppState, spaceId: string): Set<string> {
  return new Set(
    state.sessions
      .filter(
        (session) => isLiveSession(session) && projectOfSession(state, session)?.spaceId === spaceId
      )
      .map(sessionLimitId)
  )
}

// Each account frozen in the space, with when its freeze ends (null: until unfrozen by hand).
export function frozenAccounts(
  state: AppState,
  spaceId: string,
  now: Date
): Map<string, string | null> {
  return new Map(
    state.aiAccounts.flatMap((account) =>
      frozenIn(account, spaceId, now.getTime()) ? [[account.id, account.freeze?.until ?? null]] : []
    )
  )
}

// Grok reports no plan limit, so it never gets a reserve.
export function agentReserves(
  accounts: BoardAccount[],
  frozen: ReadonlyMap<string, string | null>,
  inUseIds: ReadonlySet<string>,
  now: Date
): AgentReserve[] {
  return accountsByAgent(accounts).flatMap(({ vendor, accounts: own }): AgentReserve[] => {
    if (vendor === 'grok') return []
    const live = own.map(({ id, label, snapshot }) => ({
      id,
      label,
      snapshot: liveWindows(snapshot, vendor, now)
    }))
    const open = live.filter(({ id }) => !frozen.has(id))
    const reached = open.filter(({ snapshot }) => limitReached(snapshot))
    const rooms = open
      .filter(({ snapshot }) => !limitReached(snapshot))
      .map(({ id, label, snapshot }) => ({ id, label, percent: closingPercent(snapshot) }))
    const inUse = accountInUse(rooms, inUseIds)
    if (!inUse) {
      const freesAt = earliest(live.map(({ id, snapshot }) => freedAt(id, snapshot, frozen, now)))
      return [{ vendor, state: 'blocked', freesAt }]
    }
    // A lone account is not "the last one left"; only the 80% rule warns about it.
    const lastRoom = rooms.length === 1 && own.length > 1
    if (lastRoom || rooms.every(({ percent }) => (percent ?? 0) >= LOW_PERCENT))
      return [{ vendor, state: 'low', inUse, lastRoom }]
    const resting = reached.map(({ label, snapshot }) => ({
      label,
      until: accountLimitReset(snapshot, now)
    }))
    return [{ vendor, state: 'room', inUse, resting }]
  })
}

function reserveHint(reserve: AgentReserve): string[] {
  const agent = agentName(reserve.vendor)
  switch (reserve.state) {
    case 'room':
      return reserve.resting.map(({ label, until }) =>
        until
          ? t('limits.hint.rests', {
              account: label,
              time: resetTime(until),
              inUse: reserve.inUse.label
            })
          : t('limits.hint.restsUndated', { account: label, inUse: reserve.inUse.label })
      )
    case 'low': {
      const { label, percent } = reserve.inUse
      const why = t(reserve.lastRoom ? 'limits.hint.lastRoom' : 'limits.hint.allPastLow', {
        percent: LOW_PERCENT
      })
      return [
        percent === undefined
          ? t('limits.hint.low', { agent, why, account: label })
          : t('limits.hint.lowPercent', { agent, why, account: label, percent })
      ]
    }
    case 'blocked':
      return [
        reserve.freesAt
          ? t('limits.hint.blocked', { agent, time: resetTime(reserve.freesAt) })
          : t('limits.hint.blockedUndated', { agent })
      ]
  }
}

export function limitsHint(reserves: AgentReserve[]): string {
  const parts = reserves.flatMap(reserveHint)
  return [t('limits.button'), ...(parts.length ? parts : [t('limits.hint.allRoom')])].join(' · ')
}

export function accountsByAgent(
  accounts: BoardAccount[]
): { vendor: AgentKind; accounts: BoardAccount[] }[] {
  return AGENT_KINDS.flatMap((vendor) => {
    const own = accounts.filter((account) => account.vendor === vendor)
    return own.length ? [{ vendor, accounts: own }] : []
  })
}

export interface LimitsRow {
  account: BoardAccount
  fiveHour: number | undefined
  weekly: number | undefined
  reached: boolean
  resetsAt: string | null
}

export function limitsRow(account: BoardAccount, now: Date): LimitsRow {
  const live = liveWindows(account.snapshot, account.vendor, now)
  const reached = limitReached(live)
  return {
    account,
    fiveHour: ringPercent(live?.fiveHour?.usedPct),
    weekly: ringPercent(live?.weekly?.usedPct),
    reached,
    resetsAt: reached ? accountLimitReset(live, now) : nextReset(live, now)
  }
}

export interface ResetCell {
  text: string
  reached: boolean
}

// A Grok account shows its week spend until a limit blocks it; then its limits take over.
export function showsWeekSpend(account: BoardAccount, now: Date): boolean {
  return (
    account.vendor === 'grok' && !limitReached(liveWindows(account.snapshot, account.vendor, now))
  )
}

export function limitsResetCell(
  row: LimitsRow,
  turns: GrokTurnUsage[],
  now: Date
): ResetCell | null {
  if (showsWeekSpend(row.account, now)) {
    const cost = grokCostLabel(weekUsage(turns, row.account.id, now.getTime()).costUsdTicks)
    return { text: t('limits.grokSpend', { cost }), reached: false }
  }
  if (!row.resetsAt) return null
  if (row.reached)
    return { text: t('limits.reachedReset', { time: resetTime(row.resetsAt, now) }), reached: true }
  const countdown = countdownLabel((Date.parse(row.resetsAt) - now.getTime()) / 1000)
  return { text: t('limits.table.resetsIn', { time: countdown }), reached: false }
}

export type CellTone = 'room' | 'near' | 'full'

export interface WindowCell {
  percent: number
  tone: CellTone
  reset: string | null
}

// null when the agent has no such window or it has no live reading; the table shows "—".
export function windowCell(
  account: BoardAccount,
  key: (typeof LIMIT_WINDOWS)[number],
  now: Date
): WindowCell | null {
  const window = liveWindows(account.snapshot, account.vendor, now)?.[key]
  return window ? cellOf(window, key, now) : null
}

function cellOf(window: LimitWindow, key: (typeof LIMIT_WINDOWS)[number], now: Date): WindowCell {
  const tone: CellTone =
    window.usedPct >= 100 ? 'full' : window.usedPct >= LOW_PERCENT ? 'near' : 'room'
  return {
    percent: wholePercent(window.usedPct),
    tone,
    reset: cellReset(window, key, tone, now)
  }
}

export interface ModelRow extends WindowCell {
  family: ModelFamily
}

export function modelRows(account: BoardAccount, now: Date): ModelRow[] {
  const windows = account.snapshot?.weeklyModels ?? []
  return MODEL_FAMILIES.flatMap((family) => {
    const window = windows.find((row) => row.family === family)
    return window && !resetPassed(window, now) ? [{ family, ...cellOf(window, 'weekly', now) }] : []
  })
}

function cellReset(
  { resetsAt }: LimitWindow,
  key: (typeof LIMIT_WINDOWS)[number],
  tone: CellTone,
  now: Date
): string | null {
  const left = resetsAt ? Date.parse(resetsAt) - now.getTime() : 0
  if (!resetsAt || left <= 0) return tone === 'full' ? t('limits.reached') : null
  if (tone === 'full') return t('limits.cell.back', { time: resetTime(resetsAt, now) })
  if (key === 'weekly') return resetTime(resetsAt, now)
  const minutes = Math.max(1, Math.floor(left / 60_000))
  return t('limits.cell.countdown', { time: minutesLabel(minutes) })
}

export function frozenTag(until: string | null, now: Date): string {
  return until
    ? t('limits.frozenTag.until', { time: dayOrTime(until, now) })
    : t('limits.frozenTag.plain')
}

export function accountLimitReset(snapshot: LimitSnapshot | undefined, now: Date): string | null {
  return (
    LIMIT_WINDOWS.flatMap((key) => {
      const window = snapshot?.[key]
      return window &&
        window.usedPct >= 100 &&
        window.resetsAt &&
        Date.parse(window.resetsAt) > now.getTime()
        ? [window.resetsAt]
        : []
    }).sort((a, b) => Date.parse(b) - Date.parse(a))[0] ?? null
  )
}

export function resetPassed(window: LimitWindow | null | undefined, now: Date): boolean {
  return (
    !!window &&
    window.usedPct >= 100 &&
    window.resetsAt !== null &&
    Date.parse(window.resetsAt) <= now.getTime()
  )
}

export function withoutElapsed(
  snapshot: LimitSnapshot | undefined,
  now: Date
): LimitSnapshot | undefined {
  if (!snapshot) return undefined
  return {
    ...snapshot,
    fiveHour: resetPassed(snapshot.fiveHour, now) ? null : snapshot.fiveHour,
    weekly: resetPassed(snapshot.weekly, now) ? null : snapshot.weekly
  }
}

export function reachedText(window: LimitWindow | null | undefined, now: Date): string | null {
  if (!window || window.usedPct < 100 || !window.resetsAt) return null
  const time = resetTime(window.resetsAt)
  return t(resetPassed(window, now) ? 'limits.resetAt' : 'limits.reachedReset', { time })
}

export function limitReached(snapshot: LimitSnapshot | undefined): boolean {
  return LIMIT_WINDOWS.some((key) => (snapshot?.[key]?.usedPct ?? 0) >= 100)
}

export function grokCostLabel(costUsdTicks: number): string {
  return usdLabel(costUsdTicks / TICKS_PER_USD)
}

export function accountTooltip(snapshot: LimitSnapshot | undefined, now: Date): string {
  const lines = LIMIT_WINDOWS.map((key) => {
    const window = snapshot?.[key]
    const reached = reachedText(window, now)
    if (reached)
      return t('limits.windowLine', { window: t(`limits.window.${key}`), state: reached })
    return t('newTask.accountWindow', {
      window: t(`limits.window.${key}`),
      percent: window
        ? t('newTask.remaining', { percent: ringPercent(100 - window.usedPct) ?? 0 })
        : t('limits.unavailable'),
      reset: window?.resetsAt ? resetTime(window.resetsAt) : t('limits.unavailable')
    })
  })
  if (snapshot?.stale) lines.push(t('limits.asOf', { time: clockTime(snapshot.fetchedAt) }))
  return lines.join('\n')
}

export function snapshotOf(limits: LimitSnapshot[], id: string): LimitSnapshot | undefined {
  return limits.find((snapshot) => snapshot.accountId === id)
}

export function windowPace(
  window: (typeof LIMIT_WINDOWS)[number],
  resetsAt: string | null,
  now: Date
): number | null {
  if (!resetsAt) return null
  const duration = (window === 'fiveHour' ? 5 : 7 * 24) * 3_600_000
  return Math.max(0, Math.min(100, (1 - (Date.parse(resetsAt) - now.getTime()) / duration) * 100))
}

// Whose number the sidebar shows: the fullest account among the space's sessions answering now,
// else the account of the one that answered last.
export function currentAgentLimit(
  state: AppState,
  accounts: BoardAccount[],
  spaceId: string,
  now: Date
): { vendor: AgentKind; percent: number } | undefined {
  const own = state.sessions.filter(
    (session) => projectOfSession(state, session)?.spaceId === spaceId
  )
  const running = own.filter(({ status }) => status === 'running')
  const current = running.length
    ? running
    : own
        .filter(({ hasRunTurn }) => hasRunTurn)
        .toSorted((a, b) => b.lastActiveAt.localeCompare(a.lastActiveAt))
        .slice(0, 1)
  const ids = new Set(current.map(sessionLimitId))
  return accounts
    .filter(({ id }) => ids.has(id))
    .flatMap((account) => {
      const { fiveHour, weekly } = limitsRow(account, now)
      const percent = tightestPercent(account.vendor, fiveHour, weekly)
      return percent === undefined ? [] : [{ vendor: account.vendor, percent }]
    })
    .toSorted((a, b) => b.percent - a.percent)[0]
}
