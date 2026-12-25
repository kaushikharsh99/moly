import { handoffTargets } from '../../../shared/handoff'
import type { Session, Vendor } from '../../../shared/types'
import { agentName } from '../format'
import { usePopover } from '../hooks'
import { useMoly } from '../store'
import { t } from '../strings/t'
import { AgentLogo } from './AgentLogo'

export function HandoffControl({
  session,
  className,
  disabled = false,
  onPick
}: {
  session: Session
  className: string
  disabled?: boolean
  onPick: (vendor: Vendor) => void
}): React.JSX.Element | null {
  const state = useMoly((store) => store.state)
  const { open, setOpen, ref } = usePopover<HTMLDivElement>()
  if (disabled && open) setOpen(false)
  const targets = state ? handoffTargets(state, session) : []
  if (targets.length === 0) return null
  if (targets.length === 1)
    return (
      <button
        type="button"
        className={className}
        disabled={disabled}
        onClick={() => onPick(targets[0])}
      >
        {t('limits.handoffTo', { agent: agentName(targets[0]) })}
      </button>
    )
  return (
    <div ref={ref} className="relative inline-block min-w-0">
      <button
        type="button"
        className={className}
        disabled={disabled}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        {t('limits.handoff')}
      </button>
      {open && !disabled && (
        <div role="menu" className="pop top-full left-0 z-10 mt-1 min-w-48">
          {targets.map((vendor) => (
            <button
              key={vendor}
              type="button"
              role="menuitem"
              className="menu-item flex items-center gap-2"
              onClick={() => {
                setOpen(false)
                onPick(vendor)
              }}
            >
              <AgentLogo agent={vendor} title={null} decorative />
              {agentName(vendor)}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
