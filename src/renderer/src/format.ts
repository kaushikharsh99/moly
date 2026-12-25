import { messageOf } from '../../shared/errors'
import { MAX_ADOPT_BYTES } from '../../shared/numbers'
import type { ModelFamily } from '../../shared/model-family'
import type { AgentKind, GoalSnapshot, LimitHit } from '../../shared/types'
import { currentLanguage, plural, t, tAround } from './strings/t'

const monthName = (month: number): string => t('date.months').split(' ')[month]

export function agentName(agent: AgentKind): string {
  return t(`vendor.${agent}`)
}

export function helperLabel(session: string, agent: AgentKind): string {
  return t('permission.sessionAgent', { session, agent: agentName(agent) })
}

// The chat and the Board word the scope of an always-allow rule the same way.
export function alwaysAllowLabel(agent: AgentKind, title: string): string {
  return title
    ? t(`permission.alwaysAllow.${agent}`, { title })
    : t(`permission.alwaysAllowPlain.${agent}`)
}

function spanLabel(minutes: number): string {
  if (minutes < 60) return t('age.minutes', { count: minutes })
  if (minutes < 24 * 60) return t('age.hours', { count: Math.floor(minutes / 60) })
  return t('age.days', { count: Math.floor(minutes / (24 * 60)) })
}

export function minutesLabel(minutes: number): string {
  if (minutes < 60 || minutes >= 24 * 60) return spanLabel(minutes)
  const rest = minutes % 60
  const hours = t('age.hours', { count: Math.floor(minutes / 60) })
  return rest === 0 ? hours : `${hours} ${t('age.minutes', { count: rest })}`
}

export function ageLabel(since: string, now: Date): string {
  const minutes = Math.floor((now.getTime() - Date.parse(since)) / 60_000)
  return minutes < 1 ? t('age.now') : spanLabel(minutes)
}

// The smaller unit is padded so a running time keeps its width.
export function durationLabel(seconds: number): string {
  const whole = Math.floor(seconds)
  if (whole < 60) return t('age.seconds', { count: whole })
  const minutes = Math.floor(whole / 60)
  if (minutes < 60) {
    return `${t('age.minutes', { count: minutes })} ${t('age.seconds', { count: pad(whole % 60) })}`
  }
  const hours = Math.floor(minutes / 60)
  if (hours >= 24)
    return `${t('age.days', { count: Math.floor(hours / 24) })} ${t('age.hours', { count: pad(hours % 24) })}`
  return `${t('age.hours', { count: hours })} ${t('age.minutes', { count: pad(minutes % 60) })}`
}

// Seconds below a minute, whole minutes from there.
export function roughDurationLabel(seconds: number): string {
  const whole = Math.round(seconds)
  return whole < 60 ? t('age.seconds', { count: whole }) : minutesLabel(Math.round(whole / 60))
}

// Thousands grouped the way the language groups them.
export function countLabel(count: number): string {
  return new Intl.NumberFormat(currentLanguage()).format(count)
}

export function countdownLabel(seconds: number): string {
  return spanLabel(Math.max(1, Math.floor(seconds / 60)))
}

function pad(count: number): string {
  return String(count).padStart(2, '0')
}

// The unit switches after rounding, so 999,950 reads 1.0M and never 1000.0k.
export function tokensLabel(count: number): string {
  if (count < 1000) return String(count)
  const thousands = (count / 1000).toFixed(1)
  if (Number(thousands) < 1000) return t('tokens.thousands', { count: thousands })
  const millions = (count / 1_000_000).toFixed(1)
  if (Number(millions) < 1000) return t('tokens.millions', { count: millions })
  return t('tokens.billions', { count: (count / 1_000_000_000).toFixed(1) })
}

export interface GoalStat {
  label: string
  mono: boolean
  title?: string
}

export function usdLabel(amount: number): string {
  return t('limits.cost', { amount: amount.toFixed(2) })
}

// What the agent reports about a goal's work so far; a counter it leaves out is left out here.
// Values (tokens, time) are set in mono; the iteration count reads as text.
export function goalStatsOf({ iterations, tokensUsed, timeUsedSeconds }: GoalSnapshot): GoalStat[] {
  return [
    iterations === undefined
      ? null
      : {
          label: plural('goal.iterations', iterations),
          mono: false
        },
    tokensUsed === undefined ? null : { label: tokensLabel(tokensUsed), mono: true },
    timeUsedSeconds === undefined ? null : { label: durationLabel(timeUsedSeconds), mono: true }
  ].filter((stat) => stat !== null)
}

export function monogram(name: string): string {
  const words = name.split(/[^\p{L}\p{N}]+/u).filter(Boolean)
  const letters = words.length > 1 ? `${words[0][0]}${words[1][0]}` : name.slice(0, 2)
  return letters.toUpperCase()
}

// ipcRenderer.invoke wraps a handler's error as "Error invoking remote method '<channel>': Error: <message>".
export function errorMessage(error: unknown): string {
  return messageOf(error).replace(/^Error invoking remote method '[^']*': (?:\w*Error: )?/, '')
}

export const failure = (error: unknown, fallback: string): string =>
  error instanceof Error ? errorMessage(error) : fallback

// Read from the message's own template, so a path with spaces comes back whole and a message that
// merely mentions a path gives nothing.
export function missingFolderIn(message: string): string | null {
  const [before, after] = tAround('errors.taskFolderMissing', ['path'])
  if (!message.startsWith(before) || !message.endsWith(after)) return null
  const path = message.slice(before.length, message.length - after.length)
  return path.startsWith('/') ? path : null
}

export function formatDay(isoDate: string): string {
  const [year, month, day] = isoDate.slice(0, 10).split('-').map(Number)
  return t('date.day', { day, month: monthName(month - 1), year })
}

// The day a moment falls on here, which a UTC time's date part is not.
export function formatLocalDay(iso: string): string {
  const date = new Date(iso)
  return t('date.day', {
    day: date.getDate(),
    month: monthName(date.getMonth()),
    year: date.getFullYear()
  })
}

export function shortRef(ref: string): string {
  return ref.replace(/^refs\/(?:heads|remotes)\//, '')
}

// Intl writes the names of months and languages in lowercase in most languages.
export function capitalized(name: string, language: string): string {
  return name.charAt(0).toLocaleUpperCase(language) + name.slice(1)
}

export function clockTime(iso: string): string {
  return new Date(iso).toLocaleTimeString(currentLanguage(), {
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23'
  })
}
export function dayClockTime(iso: string): string {
  return new Date(iso).toLocaleString(currentLanguage(), {
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23'
  })
}

function isSameDay(iso: string, now: Date): boolean {
  return new Date(iso).toDateString() === now.toDateString()
}

// A moment within the last few weeks: weekday, day, month and time.
export function dayDateTime(iso: string): string {
  return new Date(iso).toLocaleString(currentLanguage(), {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23'
  })
}

export function resetTime(iso: string, now = new Date()): string {
  return isSameDay(iso, now) ? clockTime(iso) : dayClockTime(iso)
}

export function dayOrTime(iso: string, now: Date): string {
  return isSameDay(iso, now)
    ? clockTime(iso)
    : new Date(iso).toLocaleDateString(currentLanguage(), { weekday: 'short' })
}

export function messageTimeLabel(value: string, now: Date, say: typeof t = t): string {
  const date = new Date(value)
  const time = clockTime(value)
  if (date.toDateString() === now.toDateString()) return time
  const month = say('date.months').split(' ')[date.getMonth()]
  return say('chat.messageDate', { month, day: date.getDate(), time })
}

const BADGE_MAX = 99

export function badgeLabel(count: number): string {
  return count > BADGE_MAX ? t('board.countCapped', { count: BADGE_MAX }) : String(count)
}

export function sizeLabel(bytes: number): string {
  if (bytes < 1e6) return t('size.kb', { count: Math.max(1, Math.round(bytes / 1e3)) })
  const mb = bytes / 1e6
  if (mb < 1000) {
    const roundsToLimit = bytes > MAX_ADOPT_BYTES && Math.round(mb) * 1e6 <= MAX_ADOPT_BYTES
    if (roundsToLimit) return t('size.mb', { count: (Math.ceil(mb * 10) / 10).toFixed(1) })
    return t('size.mb', { count: mb < 10 ? mb.toFixed(1) : Math.round(mb) })
  }
  return t('size.gb', { count: (mb / 1000).toFixed(1) })
}

export function limitHitWindow({
  window,
  family
}: {
  window: LimitHit['window']
  family?: ModelFamily | null
}): string {
  return family
    ? t('limits.modelWeeklyLimit', { model: t(`limits.model.${family}`) })
    : t(`limits.window.${window ?? 'usage'}`)
}

const REASON_MAX = 120

// An installer's or updater's error can run to many lines; a row shows the first, cut at REASON_MAX.
export function oneLine(reason: string): string {
  const first = reason.trim().split(/\r?\n/, 1)[0]?.trim() ?? ''
  return first.length > REASON_MAX ? `${first.slice(0, REASON_MAX - 1).trimEnd()}…` : first
}
