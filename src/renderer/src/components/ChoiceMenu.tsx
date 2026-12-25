import { Check, ChevronDown } from 'lucide-react'
import { useId, type ReactNode } from 'react'
import { useAnchoredMenu } from '../hooks'
import { t } from '../strings/t'
import type { Choice } from '../choice'
import { ReadinessGlyph } from './skills/ReadinessGlyph'
import { WarningGlyph } from './WarningGlyph'

const MENU_WIDTH = 260

function ChoiceTag({ tag }: { tag: string }): React.JSX.Element {
  return (
    <span className="ml-1.5 shrink-0 rounded border border-line-strong px-1.5 text-[11px] text-muted">
      {tag}
    </span>
  )
}

// A setting's choices in Moly's own menu, each with the plain line that says what it does. A
// trigger of its own names itself by its content; a note heads the menu under its label.
export function ChoiceMenu<T extends string | number | null>({
  label,
  choices,
  value,
  onChoose,
  trigger,
  note,
  disabled = false
}: {
  label: string
  choices: readonly Choice<T>[]
  value: T
  onChoose: (value: T) => void
  trigger?: { content: ReactNode; className: string }
  note?: string
  disabled?: boolean
}): React.JSX.Element {
  const { open, setOpen, ref, trigger: button, menu, style } = useAnchoredMenu(MENU_WIDTH)
  const id = useId()
  const current = choices.find((choice) => choice.value === value)
  return (
    <div ref={ref} className="max-w-full">
      <button
        ref={button}
        type="button"
        className={trigger?.className ?? 'btn max-w-full'}
        aria-label={trigger ? undefined : label}
        aria-haspopup="menu"
        aria-expanded={open}
        disabled={disabled}
        onClick={() => setOpen(!open)}
      >
        {trigger?.content ?? (
          <>
            {current?.readiness && <ReadinessGlyph readiness={current.readiness} />}
            <span className="truncate">{current?.label}</span>
            {current?.tag && <ChoiceTag tag={current.tag} />}
            <ChevronDown className="lucide size-3 shrink-0 text-muted" aria-hidden="true" />
          </>
        )}
      </button>
      {open && (
        <div
          ref={menu}
          className="pop overflow-x-hidden overflow-y-auto break-words whitespace-normal"
          style={style}
        >
          {note && (
            <div className="px-2 pt-1 pb-1.5">
              <b className="block text-[13px] font-semibold">{label}</b>
              <span id={`${id}-note`} className="block text-[11px] leading-[15px] text-muted">
                {note}
              </span>
            </div>
          )}
          <div role="menu" aria-label={label} aria-describedby={note ? `${id}-note` : undefined}>
            {choices.map((choice, index) => (
              <button
                key={String(choice.value)}
                type="button"
                role="menuitemradio"
                aria-checked={choice.value === value}
                aria-disabled={choice.disabled}
                aria-label={
                  choice.tag
                    ? t('common.labelTag', { label: choice.label, tag: choice.tag })
                    : choice.label
                }
                aria-describedby={choice.line ? `${id}-${index}` : undefined}
                className="menu-item items-start"
                onClick={() => {
                  if (choice.disabled) return
                  setOpen(false)
                  button.current?.focus()
                  if (choice.value !== value) onChoose(choice.value)
                }}
              >
                <Check
                  className={`lucide mt-0.5 size-3.5 shrink-0 text-accent-ink ${choice.value === value ? '' : 'invisible'}`}
                  aria-hidden="true"
                />
                {choice.readiness && (
                  <span className="mt-0.5 flex">
                    <ReadinessGlyph readiness={choice.readiness} />
                  </span>
                )}
                <span className="min-w-0">
                  <span className="block text-[13px]">
                    {choice.label}
                    {choice.tag && <ChoiceTag tag={choice.tag} />}
                  </span>
                  {choice.line && (
                    <span
                      id={`${id}-${index}`}
                      className={`block text-[11px] leading-[15px] ${choice.warning ? 'text-fg-2' : 'text-muted'}`}
                    >
                      {choice.warning && <WarningGlyph />}
                      {choice.line}
                    </span>
                  )}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
