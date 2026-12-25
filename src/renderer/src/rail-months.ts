import { capitalized } from './format'
import { currentLanguage } from './strings/t'
import type { FoldMarker } from './chat-thread'
import type { RailEntry } from './turn-rail'

const monthOf = (day: string): string => day.slice(0, 7)

type DayBlock = FoldMarker & { day: string }

// The day block an entry belongs to: a bar's own, or the open block a tick is grouped in.
function dayBlockOf(entry: RailEntry): DayBlock | undefined {
  const block = entry.kind === 'bar' ? entry.fold : entry.kind === 'tick' ? entry.group : undefined
  return isDayBlock(block) ? block : undefined
}

const isDayBlock = (block: FoldMarker | undefined): block is DayBlock => block?.day !== undefined

// Everything from a past month's first day to its last becomes one month entry: the ticks of an
// open day, and any entry without a day between them, go into it too. It takes the id of its first
// day's marker, so the rail measures and jumps to it as it did to that day. The current month's
// first entry after the past months gets the month's short name as its label. Entries without a
// day outside a past month, such as a session's earlier block, stay as they are. The chat holds
// days in order. today is dayOf(now).
export function foldMonths(entries: readonly RailEntry[], today: string): RailEntry[] {
  const current = monthOf(today)
  const result: RailEntry[] = []
  let labelled = false
  for (let index = 0; index < entries.length; index++) {
    const entry = entries[index]
    const block = dayBlockOf(entry)
    if (block === undefined || monthOf(block.day) >= current) {
      // The kind check only narrows the type: a month entry has no day block.
      const starts =
        !labelled &&
        entry.kind !== 'month' &&
        (block !== undefined || result.at(-1)?.kind === 'month')
      if (starts) labelled = true
      result.push(starts ? { ...entry, label: shortMonth(current) } : entry)
      continue
    }
    const month = monthOf(block.day)
    const last = entries.findLastIndex((later) => dayBlockOf(later)?.day.startsWith(month))
    result.push(monthEntry(block.id, month, entries.slice(index, last + 1)))
    index = last
  }
  return result
}

function monthEntry(id: string, month: string, entries: readonly RailEntry[]): RailEntry {
  const days = new Map<string, DayBlock>()
  for (const entry of entries) {
    const block = dayBlockOf(entry)
    if (block && monthOf(block.day) === month) days.set(block.id, block)
  }
  const ordered = [...days.values()].sort((a, b) => a.day.localeCompare(b.day))
  const sum = (key: 'events' | 'messages' | 'merged' | 'stuck'): number =>
    ordered.reduce((total, block) => total + block[key], 0)
  const busiest = ordered.reduce<DayBlock | undefined>(
    (best, block) => (block.merged > (best?.merged ?? 0) ? block : best),
    undefined
  )
  return {
    kind: 'month',
    id,
    month: {
      month,
      days: ordered.length,
      events: sum('events'),
      messages: sum('messages'),
      merged: sum('merged'),
      stuck: sum('stuck'),
      busiest: busiest && { day: busiest.day, merged: busiest.merged },
      from: ordered[0].day,
      to: ordered[ordered.length - 1].day
    }
  }
}

const dateOf = (month: string): Date => {
  const [year, index] = month.split('-').map(Number)
  return new Date(year, index - 1, 1)
}

function shortMonth(month: string): string {
  return dateOf(month).toLocaleDateString(currentLanguage(), { month: 'short' })
}

// "November", or "November 2025" for a month of another year than now's.
export function monthName(month: string, now: Date): string {
  const date = dateOf(month)
  const name = date.toLocaleDateString(currentLanguage(), {
    month: 'long',
    ...(date.getFullYear() === now.getFullYear() ? {} : { year: 'numeric' })
  })
  return capitalized(name, currentLanguage())
}
