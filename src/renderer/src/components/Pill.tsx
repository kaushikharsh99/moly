import type { ReactNode } from 'react'

const TONE = {
  info: 'text-accent bg-[color-mix(in_srgb,var(--accent)_14%,transparent)]',
  done: 'text-st-done bg-[color-mix(in_srgb,var(--st-done)_14%,transparent)]',
  error: 'text-st-error bg-[color-mix(in_srgb,var(--st-error)_14%,transparent)]',
  wait: 'text-[var(--st-wait-ink)] bg-[color-mix(in_srgb,var(--st-wait)_16%,transparent)]'
}

export type Tone = keyof typeof TONE

export function Pill({ tone, children }: { tone: Tone; children: ReactNode }): React.JSX.Element {
  return (
    <span
      className={`inline-flex h-[18px] shrink-0 items-center rounded-full px-1.5 text-[11px] font-medium whitespace-nowrap ${TONE[tone]}`}
    >
      {children}
    </span>
  )
}
