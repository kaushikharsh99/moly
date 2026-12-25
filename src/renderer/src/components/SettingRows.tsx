import { useId, useState, type KeyboardEvent, type ReactNode, type Ref } from 'react'
import { moveActive } from '../skill-menu'

// A setting with its one plain line; the control sits on the right, or under it when narrow.
export function SettingRow({
  title,
  line,
  control,
  children
}: {
  title: string
  line: string
  control?: ReactNode
  children?: ReactNode
}): React.JSX.Element {
  return (
    <div className="grid w-full gap-1.5 py-1.5">
      <div className="flex flex-wrap items-start gap-x-3 gap-y-1.5">
        <span className="min-w-0 flex-[1_1_180px]">
          <span className="block text-[13px] font-medium">{title}</span>
          <span className="block text-xs leading-[18px] text-muted">{line}</span>
        </span>
        {control && <span className="ml-auto max-w-full">{control}</span>}
      </div>
      {children}
    </div>
  )
}

const NEXT_KEYS: Partial<Record<string, 'ArrowDown' | 'ArrowUp'>> = {
  ArrowDown: 'ArrowDown',
  ArrowRight: 'ArrowDown',
  ArrowUp: 'ArrowUp',
  ArrowLeft: 'ArrowUp'
}

// Arrow keys pick the next choice in the surrounding radiogroup, wrapping at the ends.
function pickByArrow(event: KeyboardEvent<HTMLButtonElement>): void {
  const key = NEXT_KEYS[event.key]
  const group = event.currentTarget.closest('[role="radiogroup"]')
  if (!key || !group) return
  event.preventDefault()
  const radios = [...group.querySelectorAll<HTMLButtonElement>('[role="radio"]')]
  const next = radios[moveActive(radios.indexOf(event.currentTarget), key, radios.length)]
  next.focus()
  next.click()
}

// One of a few choices, shown with what it does; `inCard` lays it edge to edge as a row of a RowGroup.
export function OptionRow({
  checked,
  name,
  line,
  inCard = false,
  onSelect
}: {
  checked: boolean
  name: string
  line: string
  inCard?: boolean
  onSelect: () => void
}): React.JSX.Element {
  const id = useId()
  return (
    <button
      type="button"
      role="radio"
      aria-checked={checked}
      aria-label={name}
      aria-describedby={id}
      className={`grid w-full grid-cols-[16px_minmax(0,1fr)] items-start text-left ${inCard ? 'gap-3 px-3.5 py-2.5' : 'gap-2.5 rounded-md px-2 py-1.5'} ${checked ? 'bg-sel' : 'hover:bg-fill'}`}
      onClick={onSelect}
      onKeyDown={pickByArrow}
    >
      <span
        aria-hidden="true"
        className={`mt-px grid size-4 place-items-center rounded-full border-[1.5px] ${checked ? 'border-accent' : 'border-line-strong'}`}
      >
        {checked && <span className="size-2 rounded-full bg-accent" />}
      </span>
      <span className="min-w-0">
        <span className="block text-[13px] font-medium">{name}</span>
        <span id={id} className="block text-xs leading-[18px] text-muted">
          {line}
        </span>
      </span>
    </button>
  )
}

export function RowGroup({
  ref,
  title,
  lead,
  children
}: {
  ref?: Ref<HTMLElement>
  title?: string
  lead?: string
  children: ReactNode
}): React.JSX.Element {
  return (
    <section ref={ref} className="mt-5 first:mt-1">
      {title && <h2 className="mb-2 text-[13px] font-semibold text-fg">{title}</h2>}
      {lead && <p className="mb-2 max-w-[600px] text-xs leading-[18px] text-muted">{lead}</p>}
      <div className="card divide-y divide-line">{children}</div>
    </section>
  )
}

export function Row({
  icon,
  name,
  line,
  children
}: {
  icon?: ReactNode
  name: ReactNode
  line?: ReactNode
  children?: ReactNode
}): React.JSX.Element {
  return (
    <div className="flex min-h-12 items-center gap-4 px-3.5 py-2.5 text-[13px]">
      {icon && (
        <span aria-hidden="true" className="-mr-1.5 shrink-0 text-muted [&>svg]:size-4">
          {icon}
        </span>
      )}
      <span className="min-w-0 flex-1">
        <span className="block font-medium">{name}</span>
        {line && <span className="block text-xs leading-[18px] text-muted">{line}</span>}
      </span>
      {children}
    </div>
  )
}

// Typing keeps the draft while it is invalid; leaving the field shows the stored value again.
export function NumberRow({
  name,
  line,
  invalid,
  errorId,
  value,
  unit,
  min,
  max,
  step,
  parse,
  onValid
}: {
  name: string
  line?: string
  invalid: string
  errorId: string
  value: number
  unit: string
  min: number
  max?: number
  step: number | 'any'
  parse: (text: string) => number | null
  onValid: (value: number) => void
}): React.JSX.Element {
  const [draft, setDraft] = useState<string | null>(null)
  const text = draft ?? String(value)
  const valid = parse(text) !== null
  return (
    <Row
      name={name}
      line={
        valid ? (
          line
        ) : (
          <span id={errorId} role="alert" className="text-st-error">
            {invalid}
          </span>
        )
      }
    >
      <span className="flex items-center gap-2">
        <input
          type="number"
          min={min}
          max={max}
          step={step}
          className="input num w-14 text-right"
          aria-label={name}
          aria-invalid={!valid}
          aria-describedby={!valid ? errorId : undefined}
          value={text}
          onBlur={() => setDraft(null)}
          onChange={(event) => {
            const next = event.currentTarget.value
            setDraft(next)
            const parsed = parse(next)
            if (parsed !== null) onValid(parsed)
          }}
        />
        <span>{unit}</span>
      </span>
    </Row>
  )
}
