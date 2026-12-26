import type { ReactNode } from 'react'
import { Eye, MessageSquare, Undo2 } from 'lucide-react'
import {
  memberSession,
  pickable,
  type Comparison,
  type ComparisonMember,
  type MemberWord
} from '../../../shared/comparison'
import type { AppState } from '../../../shared/types'
import { agentName } from '../format'
import { selectTask, tryOut } from '../store'
import { t, type StringKey } from '../strings/t'

const PICKED_NOTE: Partial<Record<MemberWord, StringKey>> = {
  merged: 'compare.page.kept',
  undone: 'compare.page.undoneNote',
  kept: 'compare.page.goesOn'
}

export function CompareActions({
  state,
  comparison,
  member,
  word,
  busy,
  onUse,
  onUndo
}: {
  state: AppState
  comparison: Comparison
  member: ComparisonMember
  word: MemberWord
  busy: boolean
  onUse: () => void
  onUndo: (taskId: string) => void
}): React.JSX.Element | null {
  const { taskId, agent } = member
  const { decision } = comparison
  if (!taskId)
    return member.branch ? (
      <Bar>
        <span className="text-xs text-muted">{t('compare.page.deletedNote')}</span>
      </Bar>
    ) : null
  const sessionId = memberSession(state, member)?.id
  const openers = (
    <>
      {sessionId && word !== 'starting' && (
        <button type="button" className="btn btn-ghost" onClick={() => tryOut(sessionId)}>
          <Eye aria-hidden />
          {t('compare.page.tryIt')}
        </button>
      )}
      <button type="button" className="btn btn-ghost" onClick={() => selectTask(taskId)}>
        <MessageSquare aria-hidden />
        {t('compare.page.openChat')}
      </button>
    </>
  )
  const usable = pickable(state, member)
  if (!decision)
    return (
      <Bar>
        {openers}
        <button
          type="button"
          className="btn btn-primary ml-auto"
          disabled={busy || !usable}
          title={usable ? undefined : t('compare.page.stillWorking', { agent: agentName(agent) })}
          onClick={onUse}
        >
          {t('compare.page.use')}
        </button>
      </Bar>
    )
  const note = PICKED_NOTE[word]
  if (!note) return null
  return (
    <Bar>
      <span className="text-xs text-muted">{t(note)}</span>
      {openers}
      {word === 'merged' && (
        <button
          type="button"
          className="btn btn-ghost ml-auto"
          disabled={busy}
          onClick={() => onUndo(taskId)}
        >
          <Undo2 aria-hidden />
          {t('compare.page.undo')}
        </button>
      )}
    </Bar>
  )
}

function Bar({ children }: { children: ReactNode }): React.JSX.Element {
  return (
    <div className="flex min-h-[41px] flex-wrap items-center gap-1.5 border-b border-line bg-bg-well px-3 py-2">
      {children}
    </div>
  )
}
