import type { ReactNode } from 'react'

export function Page({
  title,
  children
}: {
  title: string
  children: ReactNode
}): React.JSX.Element {
  return (
    <section aria-label={title} className="flex min-h-0 flex-1 flex-col bg-[var(--canvas)]">
      <div className="min-h-0 flex-1 overflow-auto">
        <div className="mx-auto max-w-[760px] px-6 pt-4 pb-16">{children}</div>
      </div>
    </section>
  )
}
