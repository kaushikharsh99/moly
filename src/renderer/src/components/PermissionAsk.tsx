import { CircleAlert, CircleHelp, Info, ShieldCheck } from 'lucide-react'
import { useState } from 'react'
import { commandOf, pathsOf, pickOptionId } from '../../../shared/permissions'
import type { PermissionRequest } from '../../../shared/types'
import { sendBoardReply } from '../board-answers'
import { commandRisk, requestRisk, riskLine, type Risk } from '../../../shared/command-risk'
import { fileEdits, previewEdits, type FileEdit } from '../edit-diff'
import { alwaysAllowLabel } from '../format'
import { optionForKey } from '../permission-keys'
import { currentPlatform } from '../platform'
import { run } from '../store'
import { t } from '../strings/t'
import {
  AskActions,
  AskBody,
  AskError,
  AskHead,
  OpenChat,
  ReplyField,
  type AskWho
} from './AskParts'

const PREVIEW_LINES = 6

const RISK_LOOK: Record<Risk['level'], { icon: typeof Info; tone: string }> = {
  safe: { icon: ShieldCheck, tone: 'text-muted' },
  local: { icon: Info, tone: 'text-muted' },
  outside: { icon: CircleAlert, tone: 'text-st-error' },
  unknown: { icon: CircleHelp, tone: 'text-muted' }
}

export function PermissionAsk({
  request,
  who,
  worktreePath,
  draftKey,
  now
}: {
  request: PermissionRequest
  who: AskWho
  worktreePath: string
  draftKey: string
  now: Date
}): React.JSX.Element {
  const [denying, setDenying] = useState(false)
  const command = commandOf(request)
  const edits = command === null ? fileEdits(request.toolCall?.content, worktreePath) : []
  const paths = pathsOf(request)
  const risk =
    command === null
      ? requestRisk(request.toolKind, paths, worktreePath, currentPlatform())
      : commandRisk(command, worktreePath)
  const allow = pickOptionId(request.options, 'allow')
  const always = pickOptionId(request.options, 'allow_always')
  const reject = pickOptionId(request.options, 'reject')
  const respond = (optionId: string | null): void =>
    run(window.moly.respondPermission(request.requestId, optionId), request.sessionId)
  const risky = risk.level === 'outside'
  const { icon: RiskIcon, tone } = RISK_LOOK[risk.level]
  const alwaysLabel = alwaysAllowLabel(who.agent, request.title)
  const keys = { allow: t('needsYou.allowKey'), deny: t('needsYou.denyKey') }

  return (
    <article
      className="ask"
      tabIndex={0}
      aria-label={t('permission.label')}
      aria-keyshortcuts={`${keys.allow} ${keys.deny}`}
      onKeyDown={(event) => {
        if (denying || event.target !== event.currentTarget) return
        const option = optionForKey(event, allow, reject, keys)
        if (option === undefined) return
        event.preventDefault()
        if (allow !== null && option === allow) respond(allow)
        else setDenying(true)
      }}
    >
      <AskHead who={who} now={now} />
      <AskBody>
        <p className={`flex items-center gap-1.5 text-xs font-medium ${tone}`}>
          <RiskIcon className="lucide size-3.5 shrink-0" />
          <span>{riskLine(risk, who.name)}</span>
        </p>
        {command !== null ? (
          <div className="well mt-1.5">
            <span aria-hidden="true" className="mr-2 text-muted select-none">
              {t('permission.prompt')}
            </span>
            {command}
          </div>
        ) : edits.length > 0 ? (
          <EditPreview edits={edits} />
        ) : paths.length > 0 ? (
          <div className="well mt-1.5">{paths.join('\n')}</div>
        ) : (
          request.title && <p className="mt-1.5 text-fg-2">{request.title}</p>
        )}
      </AskBody>
      <AskActions>
        {denying ? (
          <>
            <ReplyField
              draftKey={draftKey}
              label={t('needsYou.denyReason')}
              placeholder={t('chat.denyPlaceholder', { agent: who.name })}
              sendLabel={t('needsYou.denyWithReason')}
              autoFocus
              onSend={(text) => sendBoardReply(draftKey, request.sessionId, text, request)}
            />
            <button type="button" className="btn btn-ghost" onClick={() => respond(reject)}>
              {t('needsYou.denyWithoutReason')}
            </button>
          </>
        ) : (
          <>
            {allow && (
              <button
                type="button"
                className={`btn ${risky ? '' : 'btn-primary'}`}
                aria-keyshortcuts={keys.allow}
                onClick={() => respond(allow)}
              >
                {t('permission.allow')}
                <kbd aria-hidden="true">{keys.allow}</kbd>
              </button>
            )}
            {always && (
              <button
                type="button"
                className="btn max-w-[360px]"
                title={alwaysLabel}
                onClick={() => respond(always)}
              >
                <span className="truncate">{alwaysLabel}</span>
              </button>
            )}
            <button
              type="button"
              className={`btn ${risky ? 'btn-primary' : ''}`}
              aria-keyshortcuts={keys.deny}
              onClick={() => setDenying(true)}
            >
              {t('permission.deny')}
              <kbd aria-hidden="true">{keys.deny}</kbd>
            </button>
            <OpenChat sessionId={who.sessionId} />
          </>
        )}
      </AskActions>
      <AskError sessionId={who.sessionId} draftKey={draftKey} />
    </article>
  )
}

function EditPreview({ edits }: { edits: FileEdit[] }): React.JSX.Element {
  const [all, setAll] = useState(false)
  const preview = previewEdits(edits, PREVIEW_LINES)
  const shown = all ? edits : preview.edits
  return (
    <div className="mt-1.5">
      <div className="well overflow-x-auto whitespace-pre">
        {shown.map((edit) => (
          <div key={edit.file}>
            <div className="text-fg-2">
              {edit.file}
              {edit.created && <span className="ml-2 text-muted">{t('needsYou.newFile')}</span>}
            </div>
            {edit.lines.map((line, index) => (
              <div key={index} className={`diff-line ${line.kind}`}>
                {line.text}
              </div>
            ))}
          </div>
        ))}
      </div>
      {preview.hidden > 0 && (
        <button type="button" className="btn btn-ghost mt-1" onClick={() => setAll(!all)}>
          {t(all ? 'needsYou.showLess' : 'needsYou.showAll')}
        </button>
      )}
    </div>
  )
}
