import { Check } from 'lucide-react'

export function CheckMark({ checked }: { checked: boolean }): React.JSX.Element {
  return (
    <span
      className={`grid size-3.5 flex-none place-items-center rounded border ${checked ? 'border-accent bg-accent' : 'border-line-strong'}`}
    >
      {checked && (
        <Check aria-hidden className="size-2.5 text-[var(--on-accent)]" strokeWidth={3} />
      )}
    </span>
  )
}
