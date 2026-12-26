import { useEffect, useRef, useState } from 'react'
import { deletionProjects, deletionRefusal, deletionTasks } from '../../../shared/deletion'
import type {
  AppState,
  DeletionPreview,
  DeletionTarget,
  Project,
  Task,
  TaskLoss
} from '../../../shared/types'
import { errorMessage } from '../format'
import { deleteTarget, useMoly } from '../store'
import { t } from '../strings/t'

const TITLES = {
  task: 'delete.taskTitle',
  project: 'delete.projectTitle',
  space: 'delete.spaceTitle'
} as const

function targetName(state: AppState, { kind, id }: DeletionTarget): string {
  if (kind === 'task') return state.tasks.find((task) => task.id === id)?.title ?? ''
  const items = kind === 'project' ? state.projects : state.spaces
  return items.find((item) => item.id === id)?.name ?? ''
}

function withMono(text: string, value: string): React.JSX.Element {
  const [before, after] = text.split('\0')
  return (
    <>
      {before}
      <span className="num">{value}</span>
      {after}
    </>
  )
}

function failureText(failure: unknown): string {
  return errorMessage(failure) || t('delete.noMessage')
}

function RepoMissing({
  project,
  text = 'delete.repoMissing',
  className
}: {
  project: Project
  text?: 'delete.repoMissing' | 'delete.taskRepoMissing'
  className?: string
}): React.JSX.Element {
  return <p className={className}>{withMono(t(text, { path: '\0' }), project.repoPath)}</p>
}

function lossLines(task: Task, losses: TaskLoss[] | null): Array<[string, React.ReactNode]> {
  const loss = losses?.find(({ taskId }) => taskId === task.id)
  if (!loss) return []
  if ('error' in loss) return [['error', t('delete.checkFailed', { message: loss.error })]]
  const lines: Array<[string, React.ReactNode]> = []
  if (loss.uncommitted > 0)
    lines.push(['uncommitted', t('delete.uncommitted', { count: loss.uncommitted })])
  if (loss.commits > 0) lines.push(['commits', t('delete.commits', { count: loss.commits })])
  return lines.length > 0 ? lines : [['none', t('delete.nothingLost')]]
}

function TaskLosses({
  tasks,
  losses
}: {
  tasks: Task[]
  losses: TaskLoss[] | null
}): React.JSX.Element {
  if (tasks.length === 0) return <p className="text-muted">{t('delete.noTasks')}</p>
  return (
    <ul className="grid gap-1.5">
      {tasks.map((task) => (
        <li key={task.id}>
          <span className="font-medium">{task.title}</span>
          <ul className="list-disc pl-5 text-muted">
            {lossLines(task, losses).map(([key, line]) => (
              <li key={key}>{line}</li>
            ))}
          </ul>
        </li>
      ))}
    </ul>
  )
}

function SingleTaskLosses({
  task,
  losses
}: {
  task: Task
  losses: TaskLoss[] | null
}): React.JSX.Element | null {
  const lines = lossLines(task, losses)
  if (lines.length === 0) return null
  if (lines.length === 1) return <p>{lines[0][1]}</p>
  return (
    <ul className="list-disc pl-5">
      {lines.map(([key, line]) => (
        <li key={key}>{line}</li>
      ))}
    </ul>
  )
}

function DeletionBody({
  state,
  target,
  preview
}: {
  state: AppState
  target: DeletionTarget
  preview: DeletionPreview | null
}): React.JSX.Element {
  const tasks = deletionTasks(state, target)
  const projects = deletionProjects(state, target)
  const losses = preview?.losses ?? null
  const missing = (project: Project): boolean => preview?.missingRepos.includes(project.id) ?? false
  switch (target.kind) {
    case 'task': {
      const project = state.projects.find(({ id }) => id === tasks[0]?.projectId)
      return (
        <>
          <p>{t('delete.taskBody')}</p>
          {tasks.map((task) => (
            <SingleTaskLosses key={task.id} task={task} losses={losses} />
          ))}
          {project && missing(project) ? (
            <RepoMissing project={project} text="delete.taskRepoMissing" />
          ) : (
            <p>{t('delete.taskStays')}</p>
          )}
        </>
      )
    }
    case 'project':
      return (
        <>
          <p>{t('delete.projectBody')}</p>
          <TaskLosses tasks={tasks} losses={losses} />
          {projects.map((project) =>
            missing(project) ? (
              <RepoMissing key={project.id} project={project} />
            ) : (
              <p key={project.id}>
                {withMono(t('delete.projectStays', { path: '\0' }), project.repoPath)}
              </p>
            )
          )}
        </>
      )
    case 'space':
      return (
        <>
          <p>{t('delete.spaceBody')}</p>
          <p>{t('delete.spaceAccounts')}</p>
          {projects.length === 0 && <p className="text-muted">{t('delete.noProjects')}</p>}
          <ul className="grid gap-3">
            {projects.map((project) => (
              <li key={project.id} className="grid gap-1.5">
                <span className="text-[11px] font-semibold text-muted">{project.name}</span>
                <TaskLosses
                  tasks={tasks.filter(({ projectId }) => projectId === project.id)}
                  losses={losses}
                />
                {missing(project) && <RepoMissing project={project} className="mt-2.5" />}
              </li>
            ))}
          </ul>
        </>
      )
  }
}

export function DeleteDialog({
  target,
  onClose
}: {
  target: DeletionTarget
  onClose: () => void
}): React.JSX.Element | null {
  const ref = useRef<HTMLDialogElement>(null)
  const cancel = useRef<HTMLButtonElement>(null)
  const pending = useRef(false)
  const mounted = useRef(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [preview, setPreview] = useState<DeletionPreview | null>(null)
  const [previewError, setPreviewError] = useState<string | null>(null)
  const state = useMoly((store) => store.state)
  const [name] = useState(() => (state ? targetName(state, target) : ''))
  const [failures, setFailures] = useState(0)
  const tasks = state ? deletionTasks(state, target) : []
  const running = (state?.sessions ?? []).filter(
    ({ taskId, status }) => status === 'running' && tasks.some(({ id }) => id === taskId)
  )
  const working = tasks.filter(({ id }) => running.some(({ taskId }) => taskId === id))
  // A turn that starts or ends changes what would be lost.
  const runningIds = running.map(({ id }) => id).join(' ')
  const [previewedIds, setPreviewedIds] = useState(runningIds)
  if (previewedIds !== runningIds) {
    setPreviewedIds(runningIds)
    setPreview(null)
    setPreviewError(null)
    setError(null)
  }
  useEffect(() => {
    mounted.current = true
    ref.current?.showModal()
    cancel.current?.focus()
    return () => {
      mounted.current = false
    }
  }, [])
  useEffect(() => {
    let current = true
    window.moly.deletionPreview(target).then(
      (next) => {
        if (current) setPreview(next)
      },
      (failure: unknown) => {
        if (current) setPreviewError(t('delete.previewFailed', { message: failureText(failure) }))
      }
    )
    return () => {
      current = false
    }
  }, [target, runningIds, failures])
  if (!state) return null
  const refusals = [
    deletionRefusal(state, target),
    ...working.map((task) => t('delete.busy', { task: task.title }))
  ].filter((line): line is string => line !== null)
  const title = t(TITLES[target.kind])
  // A dialog left while its deletion ran would take the message with it.
  const report = (message: string): void => {
    if (mounted.current) setError(message)
    else useMoly.setState({ appError: t('delete.failedNotice', { name, message }) })
  }
  const remove = async (): Promise<void> => {
    if (pending.current || preview === null) return
    pending.current = true
    setBusy(true)
    setError(null)
    try {
      const changed = await deleteTarget(target, preview.fingerprint)
      if (changed) {
        setPreview(changed)
        report(t('delete.changed'))
      } else onClose()
    } catch (failure) {
      setPreview(null)
      setFailures((count) => count + 1)
      report(failureText(failure))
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
      className="m-auto w-[440px] rounded-[16px] bg-bg text-[13px] text-fg shadow-pop backdrop:bg-scrim"
    >
      <div className="grid max-h-[70vh] gap-4 overflow-auto p-4 [overflow-wrap:anywhere]">
        <header>
          <h2 className="text-[15px] font-semibold">{title}</h2>
          <p className="mt-0.5 text-xs text-muted">{name}</p>
        </header>
        {preview === null && previewError === null && (
          <p className="text-muted">{t('delete.checking')}</p>
        )}
        {previewError === null && <DeletionBody state={state} target={target} preview={preview} />}
        {refusals.map((line) => (
          <p key={line} className="text-st-error">
            {line}
          </p>
        ))}
        {previewError === null && <p>{t('delete.undo')}</p>}
      </div>
      {(previewError ?? error) && (
        <p
          role="alert"
          className="border-t border-line px-4 py-3 text-st-error [overflow-wrap:anywhere]"
        >
          {previewError ?? error}
        </p>
      )}
      <footer className="flex justify-end gap-2 px-4 pt-1 pb-4">
        <button ref={cancel} type="button" className="btn" disabled={busy} onClick={onClose}>
          {t('common.cancel')}
        </button>
        <button
          type="button"
          className="btn btn-primary"
          disabled={busy || preview === null || refusals.length > 0}
          onClick={() => void remove()}
        >
          {t(busy ? 'delete.deleting' : 'delete.confirm')}
        </button>
      </footer>
    </dialog>
  )
}
