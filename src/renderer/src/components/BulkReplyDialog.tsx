import { MessageCircleQuestion, Send, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { AppState } from '../../../shared/types'
import { replyToSessions, type BulkFailure } from '../board-answers'
import { recipientGlyph, type BulkRecipient } from '../board-model'
import { clearPicks, keepPicks, togglePick, useMoly } from '../store'
import { plural, t } from '../strings/t'
import { StatusGlyph } from './StatusGlyph'

interface PartialSend {
  sent: number
  total: number
  messages: Record<string, string>
}

// The recipients are the live picks, so a session that stops being eligible drops out before the
// next send. After a partial failure the picks shrink to the sessions that did not get the text.
export function BulkReplyDialog({
  state,
  recipients,
  onClose
}: {
  state: AppState
  recipients: BulkRecipient[]
  onClose: () => void
}): React.JSX.Element {
  const ref = useRef<HTMLDialogElement>(null)
  const field = useRef<HTMLTextAreaElement>(null)
  const pending = useRef(false)
  const [busy, setBusy] = useState(false)
  const [text, setText] = useState('')
  const [partial, setPartial] = useState<PartialSend | null>(null)
  const count = recipients.length
  useEffect(() => {
    ref.current?.showModal()
    field.current?.focus()
  }, [])
  useEffect(() => {
    if (count === 0 && !busy) onClose()
  }, [count, busy, onClose])
  const message = text.trim()
  const send = async (): Promise<void> => {
    if (pending.current || message === '' || count === 0) return
    pending.current = true
    setBusy(true)
    let failed: BulkFailure[]
    try {
      failed = await replyToSessions(recipients, message, window.moly.sendPrompt)
    } finally {
      pending.current = false
      setBusy(false)
    }
    if (failed.length === 0) {
      clearPicks()
      onClose()
      return
    }
    keepPicks(failed.map(({ recipient }) => recipient.sessionId))
    const before = partial?.sent ?? 0
    setPartial({
      sent: before + count - failed.length,
      total: before + count,
      messages: Object.fromEntries(
        failed.map(({ recipient, message }) => [recipient.sessionId, message])
      )
    })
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
      aria-label={plural('board.bulk.replyTo', count)}
      className="m-auto w-[520px] rounded-[16px] bg-bg text-[13px] whitespace-normal text-fg shadow-pop backdrop:bg-scrim"
    >
      <div className="grid gap-3 p-4">
        <h2 className="text-[15px] font-semibold">{plural('board.bulk.replyTo', count)}</h2>
        {partial && (
          <p
            role="alert"
            className="flex items-start gap-2 border-l-2 border-st-error pl-2 text-xs"
          >
            <StatusGlyph state="error" />
            {t('board.bulk.partial', { sent: partial.sent, total: partial.total })}
          </p>
        )}
        <div className="grid gap-1.5">
          <span className="text-xs text-muted">{plural('board.bulk.to', count)}</span>
          <ul className="max-h-[172px] overflow-auto rounded-md border border-line p-1">
            {recipients.map((recipient) => (
              <Recipient
                key={recipient.sessionId}
                state={state}
                recipient={recipient}
                failure={partial?.messages[recipient.sessionId]}
                busy={busy}
              />
            ))}
          </ul>
        </div>
        <textarea
          ref={field}
          aria-label={t('board.bulk.message')}
          placeholder={t('board.bulk.placeholder')}
          value={text}
          disabled={busy}
          rows={4}
          className="input h-auto resize-y py-1.5"
          onChange={(event) => setText(event.target.value)}
          onKeyDown={(event) => {
            if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing) return
            event.preventDefault()
            void send()
          }}
        />
      </div>
      <footer className="flex items-center gap-2 px-4 pt-1 pb-4">
        <span className="mr-auto text-xs text-muted">{t('board.bulk.sendKey')}</span>
        <button type="button" className="btn" disabled={busy} onClick={onClose}>
          {t('common.cancel')}
        </button>
        <button
          type="button"
          className="btn btn-primary"
          disabled={busy || message === ''}
          onClick={() => void send()}
        >
          <Send aria-hidden />
          {busy ? t('board.bulk.sending') : t('board.bulk.send')}
        </button>
      </footer>
    </dialog>
  )
}

function Recipient({
  state,
  recipient,
  failure,
  busy
}: {
  state: AppState
  recipient: BulkRecipient
  failure: string | undefined
  busy: boolean
}): React.JSX.Element {
  const requests = useMoly((store) => store.requests)
  const quickReplies = useMoly((store) => store.quickReplies)
  const background = useMoly((store) => store.background)
  const session = state.sessions.find(({ id }) => id === recipient.sessionId)
  const glyph = recipientGlyph(
    session,
    state.sessions,
    { requests, quickReplies, background },
    failure !== undefined
  )
  return (
    <li className="grid min-h-[30px] grid-cols-[14px_minmax(0,1fr)_auto_24px] items-center gap-x-2 rounded py-0.5 pr-1 pl-2 hover:bg-fill">
      <StatusGlyph state={glyph} />
      <span className="flex min-w-0 items-baseline gap-1.5">
        <span className="flex-none font-medium">{recipient.name}</span>
        <span className="truncate text-muted">{recipient.worktree}</span>
      </span>
      <span>
        {recipient.answers && !failure && (
          <span className="inline-flex h-5 items-center gap-1 rounded-full border border-dashed border-line-strong pr-2 pl-1.5 text-[11px] whitespace-nowrap text-fg-2">
            <MessageCircleQuestion aria-hidden className="size-3" />
            {t('board.bulk.answers')}
          </span>
        )}
      </span>
      <button
        type="button"
        className="grid size-6 place-items-center rounded text-muted hover:bg-fill hover:text-fg disabled:opacity-40"
        aria-label={t('board.bulk.remove', { name: recipient.name, worktree: recipient.worktree })}
        disabled={busy}
        onClick={() => togglePick(recipient.sessionId)}
      >
        <X aria-hidden className="size-3.5" />
      </button>
      {failure && (
        <span className="col-start-2 col-end-4 pb-1 text-xs text-fg-2">
          {t('board.bulk.failure', { name: recipient.name, message: failure })}
        </span>
      )}
    </li>
  )
}
