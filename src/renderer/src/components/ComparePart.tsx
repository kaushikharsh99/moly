import type { ReactNode } from 'react'

export function ComparePart({
  title,
  note,
  children
}: {
  title: ReactNode
  note?: ReactNode
  children: ReactNode
}): React.JSX.Element {
  return (
    <section className="min-w-0 border-line not-first:border-t not-first:pt-3">
      <h4 className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold text-muted">
        {title}
        {note && <span className="font-normal">{note}</span>}
      </h4>
      {children}
    </section>
  )
}
