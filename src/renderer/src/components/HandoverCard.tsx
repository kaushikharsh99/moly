import { Copy, FileText, Pencil, X } from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'
import { errorMessage } from '../format'
import { run } from '../store'
import { t } from '../strings/t'

export function HandoverCard({
  file,
  readOnly
}: {
  file: string
  readOnly: boolean
}): React.JSX.Element {
  const [mode, setMode] = useState<'view' | 'edit' | null>(null)
  return (
    <section
      className="card grid grid-cols-[32px_minmax(0,1fr)_auto] items-center gap-x-2.5 gap-y-0.5 px-3 py-2.5"
      aria-label={t('compact.handover')}
    >
      <div className="row-span-3 grid size-8 place-items-center rounded-md bg-bg-well">
        <FileText className="lucide" />
      </div>
      <h3 className="text-[13px] font-semibold">{t('compact.handover')}</h3>
      <div className="col-start-3 row-start-1 row-span-3 flex items-center gap-2">
        <button className="btn" onClick={() => setMode('view')}>
          {t('compact.view')}
        </button>
        {!readOnly && (
          <button className="btn btn-ghost" onClick={() => setMode('edit')}>
            <Pencil className="lucide" />
            {t('common.edit')}
          </button>
        )}
        <button className="btn btn-ghost" onClick={() => run(navigator.clipboard.writeText(file))}>
          <Copy className="lucide" />
          {t('chat.copyPath')}
        </button>
      </div>
      <p className="num truncate text-[11px] leading-4 text-muted" title={file}>
        {file}
      </p>
      <p className="text-xs text-muted">{t('compact.contents')}</p>
      {mode && (
        <HandoverDialog file={file} editing={mode === 'edit'} onClose={() => setMode(null)} />
      )}
    </section>
  )
}

export function HandoverDialog({
  file,
  editing,
  onClose
}: {
  file: string
  editing: boolean
  onClose: () => void
}): React.JSX.Element {
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  const [text, setText] = useState<string | null>(null)
  const ready = text !== null
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    ref.current?.showModal()
    let active = true
    void window.moly.readHandover(file).then(
      (value) => {
        if (active) setText(value)
      },
      (failure: unknown) => {
        if (active) setError(errorMessage(failure))
      }
    )
    return () => {
      active = false
    }
  }, [file])
  const save = async (): Promise<void> => {
    if (busy || !ready) return
    setBusy(true)
    setError(null)
    try {
      await window.moly.writeHandover(file, text)
      onClose()
    } catch (failure) {
      setError(errorMessage(failure))
      setBusy(false)
    }
  }
  return (
    <dialog
      ref={ref}
      onClose={onClose}
      closedby="any"
      aria-labelledby={titleId}
      className="m-auto w-[560px] max-w-[calc(100vw-48px)] rounded-[16px] bg-bg text-fg shadow-pop backdrop:bg-scrim"
    >
      <header className="flex items-start gap-2 px-4 pt-4">
        <div className="min-w-0 flex-1">
          <h2 id={titleId} className="text-[15px] font-semibold">
            {t('compact.handover')}
          </h2>
          <p className="num truncate text-[11px] leading-4 text-muted" title={file}>
            {file}
          </p>
        </div>
        <button className="icon-btn" aria-label={t('common.close')} onClick={onClose}>
          <X />
        </button>
      </header>
      <div className="px-4 pt-3 pb-4">
        <label className="field">
          {t('compact.file')}
          <textarea
            className="input num h-[264px] resize-y px-2 py-1.5 text-xs leading-[18px]"
            readOnly={!editing || !ready}
            value={text ?? ''}
            onChange={(event) => setText(event.target.value)}
          />
        </label>
        <p className="mt-1.5 text-[11px] text-muted">{t('compact.fileHelp')}</p>
        {error && (
          <p role="alert" className="mt-2 text-xs text-st-error">
            {error}
          </p>
        )}
      </div>
      <footer className="flex items-center gap-2 px-4 pt-1 pb-4">
        <span className="mr-auto text-xs text-muted">{t('compact.kept')}</span>
        <button className="btn btn-lg" onClick={() => run(navigator.clipboard.writeText(file))}>
          <Copy className="lucide" />
          {t('chat.copyPath')}
        </button>
        {editing && (
          <button
            className="btn btn-primary btn-lg"
            disabled={!ready || busy}
            onClick={() => void save()}
          >
            {t('compact.save')}
          </button>
        )}
      </footer>
    </dialog>
  )
}
