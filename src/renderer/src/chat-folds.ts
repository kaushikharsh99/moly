import type { ThreadMessageLike } from '@assistant-ui/react'
import { dayOf } from '../../shared/day'
import { plainText } from '../../shared/latest-sentence'
import type { DaySummary } from '../../shared/orchestrator/state'
import { firstText, type FoldMarker, type MessageMetadata } from './chat-thread'
import { currentLanguage, plural, t } from './strings/t'

// Rows of a merge that can still be undone stay in sight this long before they fold.
const OPEN_MERGE_MS = 48 * 60 * 60 * 1000

export interface FoldBlock {
  kind: 'fold'
  id: string
  // The author's calendar day the block holds, in the orchestrator's chat.
  day?: string
  messages: ThreadMessageLike[]
  // Lines from outside the chat, such as engine events, among the messages.
  events: number
  // What the archive holds of this day that the chat does not show yet; read when the block opens.
  archived?: DaySummary
  // What the block's marker tells the rail; the marker adds its label and size.
  digest: Pick<FoldMarker, 'first' | 'last' | 'from' | 'to' | 'merged' | 'stuck'>
}

export type FoldItem = { kind: 'message'; message: ThreadMessageLike } | FoldBlock

const customOf = (message: ThreadMessageLike): MessageMetadata =>
  (message.metadata?.custom ?? {}) as MessageMetadata

// When the message happened, or undefined when it has no readable time of its own.
const timeOf = (message: ThreadMessageLike): number | undefined => {
  const { lineAt, startedAt, createdAt } = customOf(message)
  const at = lineAt ?? startedAt ?? createdAt
  const time = at === undefined ? NaN : Date.parse(at)
  return Number.isNaN(time) ? undefined : time
}

const isLine = (message: ThreadMessageLike): boolean => customOf(message).lineAt !== undefined

function block(
  id: string,
  messages: ThreadMessageLike[],
  day?: string,
  archived?: DaySummary
): FoldBlock {
  const times = messages.flatMap((message) => timeOf(message) ?? []).sort((a, b) => a - b)
  const iso = (time: number | undefined): string | undefined =>
    time === undefined ? undefined : new Date(time).toISOString()
  const texts = messages
    .map((message) =>
      plainText(
        firstText(message).replace(
          /(?:^|\r?\n)[\t ]*(?:✅|⏳|⏸|⚠️)[\t ]+\*\*[^\r\n]+?\*\*[^\r\n]*$/u,
          ''
        )
      ).trim()
    )
    .filter(Boolean)
  return {
    kind: 'fold',
    id,
    day,
    archived,
    messages,
    events: messages.filter(isLine).length,
    digest: {
      from: iso(times[0]),
      to: iso(times.at(-1)),
      first: texts[0] ?? '',
      last: texts.at(-1) ?? '',
      merged:
        messages.filter((message) => customOf(message).lineOutcome === 'merged').length +
        (archived?.merged ?? 0),
      stuck:
        messages.filter((message) => customOf(message).lineOutcome === 'stuck').length +
        (archived?.stuck ?? 0)
    }
  }
}

const plain = (message: ThreadMessageLike): FoldItem => ({ kind: 'message', message })

// A Smart compact that wrote its handover; a running, failed or stopped one folds nothing.
const isFinishedCompact = (message: ThreadMessageLike): boolean => {
  const { process, compactOutcome } = customOf(message)
  return process === 'handover' && compactOutcome?.status === 'written'
}

// Everything before the session's last finished Smart compact is one block.
export function sessionFolds(messages: readonly ThreadMessageLike[]): FoldItem[] {
  const last = messages.findLastIndex(isFinishedCompact)
  if (last <= 0) return messages.map(plain)
  return [block('fold:earlier', messages.slice(0, last)), ...messages.slice(last).map(plain)]
}

// Each past day of the orchestrator's chat is one block; today stays open. A row of a merge that
// can still be undone stays outside its day's block until it is 48 hours old. A past day with
// events only in the archive is a block with no messages until they are read.
export function orchestratorFolds(
  messages: readonly ThreadMessageLike[],
  now: Date,
  archived: readonly DaySummary[] = []
): FoldItem[] {
  const today = dayOf(now)
  const days = daysOf(messages)
  const summaries = new Map(archived.map((summary) => [summary.day, summary]))
  type Entry =
    { day?: string; message: ThreadMessageLike } | { day: string; messages: ThreadMessageLike[] }
  const order: Entry[] = []
  const blocks = new Map<string, ThreadMessageLike[]>()
  messages.forEach((message, index) => {
    const day = days[index]
    if (day === undefined || day >= today || mergeStaysOpen(message, now)) {
      order.push({ day, message })
      return
    }
    const held = blocks.get(day)
    if (held) held.push(message)
    else {
      const opened = [message]
      blocks.set(day, opened)
      order.push({ day, messages: opened })
    }
  })
  for (const day of summaries.keys()) {
    if (day >= today || blocks.has(day)) continue
    const stub: ThreadMessageLike[] = []
    blocks.set(day, stub)
    const later = order.findIndex((entry) => entry.day === undefined || entry.day > day)
    order.splice(later < 0 ? order.length : later, 0, { day, messages: stub })
  }
  return order.map((entry) =>
    'message' in entry
      ? plain(entry.message)
      : block(`fold:${entry.day}`, entry.messages, entry.day, summaries.get(entry.day))
  )
}

// A message with no time of its own, such as a prompt replayed from the agent's history, belongs
// to the day of the next message that has one, as chat-lines.ts orders it; the last ones to the
// day before them.
function daysOf(messages: readonly ThreadMessageLike[]): (string | undefined)[] {
  const days = messages.map((message) => {
    const time = timeOf(message)
    return time === undefined ? undefined : dayOf(new Date(time))
  })
  for (let index = days.length - 2; index >= 0; index--) days[index] ??= days[index + 1]
  for (let index = 1; index < days.length; index++) days[index] ??= days[index - 1]
  return days
}

// An undoable merge with no readable time stays open: folding it would hide its undo.
function mergeStaysOpen(message: ThreadMessageLike, now: Date): boolean {
  if (customOf(message).undoMerge === undefined) return false
  const time = timeOf(message)
  return time === undefined || now.getTime() - time < OPEN_MERGE_MS
}

// The events and messages a block holds, the archived ones included.
function foldCounts(fold: FoldBlock): Pick<FoldMarker, 'events' | 'messages'> {
  return {
    events: fold.events + (fold.archived?.events ?? 0),
    messages: fold.messages.length - fold.events + (fold.archived?.messages ?? 0)
  }
}

export function foldLabel(fold: FoldBlock, now: Date): string {
  const { events, messages } = foldCounts(fold)
  if (fold.day === undefined)
    return [plural('chat.fold.earlier', messages), ...dateRange(fold, now)].join(' · ')
  return [
    dayName(fold.day, now),
    ...(events > 0 ? [plural('chat.fold.events', events)] : []),
    ...(messages > 0 ? [plural('chat.fold.messages', messages)] : [])
  ].join(' · ')
}

// What an orchestrator day came to, such as "22 tasks merged, 4 got stuck in checks"; empty when
// no line of the block tells of a merge or a stuck task.
export function foldSummary({ merged, stuck }: Pick<FoldMarker, 'merged' | 'stuck'>): string {
  return [
    ...(merged > 0 ? [plural('orchestrator.dayMerged', merged)] : []),
    ...(stuck > 0 ? [plural('chat.fold.stuck', stuck)] : [])
  ].join(', ')
}

function dateRange({ digest: { from, to } }: FoldBlock, now: Date): string[] {
  if (from === undefined || to === undefined) return []
  return [dayRange(dayOf(new Date(from)), dayOf(new Date(to)), now)]
}

// "Nov 5 – Nov 30", or the one day when both ends fall on it.
export function dayRange(from: string, to: string, now: Date): string {
  const first = dayName(from, now)
  const last = dayName(to, now)
  return first === last ? first : t('chat.fold.range', { from: first, to: last })
}

export function dayName(day: string, now: Date): string {
  const [year, month, date] = day.split('-').map(Number)
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1)
  if (day === dayOf(yesterday)) return t('chat.fold.yesterday')
  return new Date(year, month - 1, date).toLocaleDateString(currentLanguage(), {
    month: 'short',
    day: 'numeric',
    ...(year === now.getFullYear() ? {} : { year: 'numeric' })
  })
}

// The live message is never folded, whatever day it started on. It is the last message that is not
// a line from outside the chat; the lines interleaveLines appends after it stay open too, so no
// day gets a second block with the same id.
export function foldChat(
  messages: readonly ThreadMessageLike[],
  options: {
    kind: 'session' | 'orchestrator'
    now: Date
    running: boolean
    // Past days whose archived events the chat does not show yet.
    archived?: readonly DaySummary[]
  }
): FoldItem[] {
  const fold = (part: readonly ThreadMessageLike[]): FoldItem[] =>
    options.kind === 'orchestrator'
      ? orchestratorFolds(part, options.now, options.archived)
      : sessionFolds(part)
  const live = options.running ? messages.findLastIndex((message) => !isLine(message)) : -1
  if (live < 0) return fold(messages)
  return [
    ...fold(messages.slice(0, live)),
    plain(messages[live]),
    ...messages.slice(live + 1).map(plain)
  ]
}

// A folded block shows as one marker message; an open one is followed by its messages, so the
// thread and the rail read what the chat shows.
export function visibleMessages(
  items: readonly FoldItem[],
  open: ReadonlySet<string>,
  now: Date
): ThreadMessageLike[] {
  return items.flatMap((item) => {
    if (item.kind === 'message') return [item.message]
    const isOpen = open.has(item.id)
    const marker: ThreadMessageLike = {
      id: item.id,
      role: 'system',
      content: [{ type: 'text', text: '' }],
      metadata: {
        custom: {
          fold: {
            ...item.digest,
            ...foldCounts(item),
            id: item.id,
            day: item.day,
            label: foldLabel(item, now),
            size: item.messages.length
          },
          foldOpen: isOpen
        } satisfies MessageMetadata
      }
    }
    return isOpen ? [marker, ...item.messages] : [marker]
  })
}
