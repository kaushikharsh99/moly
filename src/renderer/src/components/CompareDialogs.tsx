import { Undo2 } from 'lucide-react'
import { byId } from '../../../shared/by-id'
import {
  comparisonPhase,
  memberOf,
  memberState,
  type Comparison,
  type ComparisonMember
} from '../../../shared/comparison'
import type { AgentKind, AppState } from '../../../shared/types'
import { agentName } from '../format'
import { listNames, t } from '../strings/t'
import { ConfirmDialog } from './ConfirmDialog'

function othersOf(
  state: AppState,
  { members }: Comparison,
  agent: AgentKind
): { others: ComparisonMember[]; working: boolean } {
  const others = members.filter((member) => member.agent !== agent && member.taskId)
  return {
    others,
    working: others.some((member) => memberState(state, member) === 'running')
  }
}

export function PickDialog({
  state,
  comparison,
  agent,
  onConfirm,
  onClose
}: {
  state: AppState
  comparison: Comparison
  agent: AgentKind
  onConfirm: () => Promise<void>
  onClose: () => void
}): React.JSX.Element {
  const { others, working } = othersOf(state, comparison, agent)
  const name = agentName(agent)
  return (
    <ConfirmDialog
      title={t('compare.pick.title', { agent: name })}
      confirmLabel={t('compare.pick.confirm', { agent: name })}
      busyLabel={t('compare.pick.busy')}
      onConfirm={onConfirm}
      onClose={onClose}
    >
      <p>
        {t('compare.pick.merge', { branch: memberOf(comparison, agent).branch ?? '' })}{' '}
        {others.length > 0 &&
          t('compare.pick.deletes', {
            agents: listNames(others.map((member) => agentName(member.agent)))
          })}
      </p>
      <p className="text-muted">
        {working && `${t('compare.pick.stops')} `}
        {t('compare.pick.refused')}
      </p>
    </ConfirmDialog>
  )
}

// In a project with a remote, whose merge policy says what becomes of the branch.
export function KeepDialog({
  state,
  comparison,
  agent,
  onConfirm,
  onClose
}: {
  state: AppState
  comparison: Comparison
  agent: AgentKind
  onConfirm: () => Promise<void>
  onClose: () => void
}): React.JSX.Element {
  const { others, working } = othersOf(state, comparison, agent)
  const name = agentName(agent)
  const project = byId(state.projects, comparison.projectId, 'project')
  const policy = project.overrides.mergePolicy ?? state.settings.mergePolicy
  return (
    <ConfirmDialog
      title={t('compare.keep.title', { agent: name })}
      confirmLabel={t('compare.keep.confirm', { agent: name })}
      busyLabel={t('compare.keep.busy')}
      onConfirm={onConfirm}
      onClose={onClose}
    >
      <p>
        {t(`compare.keep.${policy}`, {
          agent: name,
          branch: memberOf(comparison, agent).branch ?? ''
        })}
      </p>
      {others.length > 0 && (
        <p>
          {t('compare.keep.deletes', {
            agents: listNames(others.map((member) => agentName(member.agent)))
          })}
        </p>
      )}
      {working && <p className="text-muted">{t('compare.pick.stops')}</p>}
    </ConfirmDialog>
  )
}

export function RejectDialog({
  state,
  comparison,
  onClose
}: {
  state: AppState
  comparison: Comparison
  onClose: () => void
}): React.JSX.Element {
  return (
    <ConfirmDialog
      danger
      title={t('compare.reject.title')}
      confirmLabel={t('compare.reject.confirm')}
      busyLabel={t('compare.reject.busy')}
      onConfirm={() => window.moly.rejectComparison(comparison.id)}
      onClose={onClose}
    >
      <p>{t('compare.reject.body')}</p>
      {comparisonPhase(state, comparison) === 'running' && (
        <p className="text-muted">{t('compare.pick.stops')}</p>
      )}
    </ConfirmDialog>
  )
}

export function UndoDialog({
  agent,
  taskId,
  onClose
}: {
  agent: AgentKind
  taskId: string
  onClose: () => void
}): React.JSX.Element {
  const name = agentName(agent)
  return (
    <ConfirmDialog
      title={t('compare.undo.title', { agent: name })}
      confirmLabel={t('compare.undo.confirm')}
      busyLabel={t('compare.undo.busy')}
      icon={<Undo2 aria-hidden />}
      onConfirm={() => window.moly.undoLocalMerge(taskId)}
      onClose={onClose}
    >
      <p>{t('compare.undo.body', { agent: name })}</p>
    </ConfirmDialog>
  )
}
