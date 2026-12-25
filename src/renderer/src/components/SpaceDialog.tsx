import {
  DEFAULT_SPACE_ICON,
  firstSpaceColor,
  SPACE_NAME_MAX_CHARS
} from '../../../shared/space-look'
import { useMoly } from '../store'
import { SpaceColorPicker, SpaceIconPicker } from './SpaceLook'
import { SpaceMark } from './SpaceMark'
import { useEffect, useRef, useState, type CSSProperties, type FormEvent } from 'react'
import type { Space } from '../../../shared/types'
import { errorMessage } from '../format'
import { t } from '../strings/t'

export function SpaceDialog({
  space,
  onClose
}: {
  space?: Space
  onClose: () => void
}): React.JSX.Element {
  const ref = useRef<HTMLDialogElement>(null)
  const spaces = useMoly((store) => store.state?.spaces)
  const [look, setLook] = useState({
    icon: space?.icon ?? DEFAULT_SPACE_ICON,
    color: space?.color ?? firstSpaceColor(spaces ?? [])
  })
  const [name, setName] = useState(space?.name ?? '')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  useEffect(() => ref.current?.showModal(), [])
  const changeLook = (patch: Partial<typeof look>): void =>
    setLook((current) => ({ ...current, ...patch }))
  const submit = async (event: FormEvent): Promise<void> => {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    setError(null)
    try {
      if (space) await window.moly.updateSpace(space.id, { name, ...look })
      else await window.moly.createSpace(name, look)
      onClose()
    } catch (error) {
      setError(errorMessage(error))
      setBusy(false)
    }
  }
  return (
    <dialog
      ref={ref}
      onClose={onClose}
      closedby="any"
      aria-label={t(space ? 'space.edit' : 'space.create')}
      className="m-auto w-[400px] overflow-hidden rounded-[16px] bg-bg p-0 text-fg shadow-pop backdrop:bg-scrim"
    >
      <div
        role="group"
        aria-label={t('space.preview')}
        className="space-hero"
        style={{ '--space-color': `var(--space-${look.color})` } as CSSProperties}
      >
        <span className="space-tile">
          <SpaceMark key={look.icon} space={look} />
        </span>
        <span className="max-w-full truncate text-[17px] font-semibold">
          {name.trim() || t('space.new')}
        </span>
      </div>
      <form onSubmit={(event) => void submit(event)} className="grid gap-4 p-4">
        <label className="field">
          {t('space.name')}
          <input
            className="input"
            value={name}
            maxLength={SPACE_NAME_MAX_CHARS}
            onChange={(event) => setName(event.target.value)}
          />
        </label>
        <div className="grid gap-2">
          <span className="font-medium">{t('space.icon')}</span>
          <SpaceIconPicker value={look} onChange={changeLook} disabled={busy} />
        </div>
        <div className="grid gap-2">
          <span className="font-medium">{t('space.color')}</span>
          <SpaceColorPicker value={look} onChange={changeLook} disabled={busy} />
        </div>
        {error && (
          <p role="alert" className="text-st-error">
            {error}
          </p>
        )}
        <footer className="flex justify-end gap-2">
          <button type="button" className="btn" onClick={onClose}>
            {t('common.cancel')}
          </button>
          <button className="btn btn-primary" disabled={busy || !name.trim()}>
            {t(space ? 'space.save' : 'space.create')}
          </button>
        </footer>
      </form>
    </dialog>
  )
}
