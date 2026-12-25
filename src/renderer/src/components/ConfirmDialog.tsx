import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Trash2 } from 'lucide-react'
import { errorMessage } from '../format'
import { t } from '../strings/t'

export function ConfirmDialog({
  title,
  subtitle,
  children,
  confirmLabel,
  busyLabel,
  cancelLabel = t('common.cancel'),
  aside,
  danger = false,
  icon,
  blocked = false,
  width = 'w-[400px]',
  onConfirm,
  onClose
}: {
  title: string
  subtitle?: string
  children: ReactNode
  confirmLabel: string
  busyLabel: string
  cancelLabel?: string
  aside?: ReactNode
  // Red with a bin, so a confirm that deletes differs by shape and words, not colour alone.
  danger?: boolean
  icon?: ReactNode
  // Struck through as well as disabled, so a refused confirm differs by shape.
  blocked?: boolean
  width?: string
  onConfirm: () => Promise<void>
  onClose: () => void
}): React.JSX.Element {
  const ref = useRef<HTMLDialogElement>(null)
  const cancel = useRef<HTMLButtonElement>(null)
  const pending = useRef(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    ref.current?.showModal()
    cancel.current?.focus()
  }, [])
  const confirm = async (): Promise<void> => {
    if (pending.current) return
    pending.current = true
    setBusy(true)
    setError(null)
    try {
      await onConfirm()
      onClose()
    } catch (failure) {
      setError(errorMessage(failure))
    } finally {
      pending.current = false
      setBusy(false)
    }
  }
  return (
    <dialog
      ref={ref}
      onClose={() => {
        if (!pending.current) onClose()
      }}
      onCancel={(event) => {
        if (pending.current) event.preventDefault()
      }}
      closedby={busy ? 'none' : 'any'}
      aria-label={title}
      className={`m-auto ${width} rounded-[16px] bg-bg text-[13px] whitespace-normal text-fg shadow-pop backdrop:bg-scrim`}
    >
      <div className="grid gap-4 p-4">
        <header>
          <h2 className="text-[15px] font-semibold">{title}</h2>
          {subtitle && <p className="mt-1 text-muted">{subtitle}</p>}
        </header>
        {children}
        {error && (
          <p role="alert" className="text-st-error">
            {error}
          </p>
        )}
      </div>
      <footer className="flex justify-end gap-2 px-4 pt-1 pb-4">
        {aside}
        <button ref={cancel} type="button" className="btn" disabled={busy} onClick={onClose}>
          {cancelLabel}
        </button>
        <button
          type="button"
          className={`${danger ? 'btn btn-danger' : 'btn btn-primary'}${blocked ? ' line-through' : ''}`}
          disabled={busy || blocked}
          onClick={() => void confirm()}
        >
          {danger ? <Trash2 aria-hidden /> : icon}
          {busy ? busyLabel : confirmLabel}
        </button>
      </footer>
    </dialog>
  )
}
