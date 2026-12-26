import { splitLines } from './lines'

// What an agent wrote under the two headings Moly asks its last message to end with.
export interface AgentReport {
  changed: string
  // Null when the agent left the section out, which is not the same as nothing left open.
  open: string | null
}

const SECTIONS = new Map<string, 'changed' | 'open'>([
  ['what changed', 'changed'],
  ['left open', 'open']
])

// "## What changed", "**What changed:**" or "What changed:" on a line of its own.
const HEADING = /^\s*(?:#{1,6}\s+(.+)|\*\*(.+)\*\*:?|([^:*#]+):)\s*$/

function headingOf(line: string): string | null {
  const [, hashed, bold, plain] = HEADING.exec(line) ?? []
  const text = hashed ?? bold ?? plain
  return text === undefined ? null : text.replace(/[*:#]/g, '').trim().toLowerCase()
}

// Null when the message has nothing under "What changed": the caller shows the message itself. Of a
// section written twice the last one counts.
export function reportOf(message: string): AgentReport | null {
  const found: Partial<Record<'changed' | 'open', string[]>> = {}
  let into: string[] | undefined
  for (const line of splitLines(message)) {
    const section = SECTIONS.get(headingOf(line) ?? '')
    if (section) into = found[section] = []
    else if (/^\s*#{1,6}\s/.test(line)) into = undefined
    else into?.push(line)
  }
  const textOf = (lines: string[] | undefined): string | null => lines?.join('\n').trim() || null
  const changed = textOf(found.changed)
  return changed === null ? null : { changed, open: textOf(found.open) }
}
