import { ChevronRight, FolderOpen, FolderPlus, type LucideIcon } from 'lucide-react'
import { withTilde } from '../../../shared/home-path'
import type { Platform } from '../../../shared/platform'
import { sidebarItems } from '../../../shared/sidebar-order'
import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import type { AppState, CommitAuthor, ProjectLocation } from '../../../shared/types'
import { errorMessage } from '../format'
import { currentPlatform } from '../platform'
import { pickProject, revealProject, useMoly } from '../store'
import { t } from '../strings/t'
import { commitChanges, type CommitEdits } from '../commit-changes'
import { CommitAuthorFields } from './CommitAuthorFields'
import { StatusGlyph } from './StatusGlyph'

function childPath(parent: string, name: string, platform: Platform): string {
  return platform === 'windows'
    ? `${parent.replace(/[\\/]$/, '')}\\${name}`
    : `${parent.replace(/\/$/, '')}/${name}`
}

export function NewProjectDialog({
  state,
  repoPath = '',
  isRepository = false
}: {
  state: AppState
  repoPath?: string
  isRepository?: boolean
}): React.JSX.Element {
  const [creating, setCreating] = useState(false)
  const [name, setName] = useState('')
  const [location, setLocation] = useState<ProjectLocation | null>(null)
  const [checked, setChecked] = useState<{ path: string; error: string | null } | null>(null)
  const target = location ? childPath(location.parentPath, name, currentPlatform()) : ''
  const shownPath = location ? withTilde(target, location.homePath, currentPlatform()) : target
  const choosing = !repoPath && !creating
  const titleId = useId()
  const separator = repoPath.lastIndexOf('/') + 1
  const selected = useMoly((store) => store.selectedSpaceId)
  const [spaceId, setSpaceId] = useState(selected ?? sidebarItems(state.spaces)[0]?.id ?? '')
  const space = state.spaces.find((candidate) => candidate.id === spaceId)
  const [author, setAuthor] = useState<CommitAuthor | null>(null)
  // Typing belongs to the space it was typed for; another space starts from its own values.
  const [typed, setTyped] = useState<{ spaceId: string; edits: CommitEdits }>({
    spaceId,
    edits: {}
  })
  const edits = typed.spaceId === spaceId ? typed.edits : {}
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const ref = useRef<HTMLDialogElement>(null)
  const pending = useRef(false)
  const close = (): void => useMoly.setState({ newProject: null })
  useEffect(() => ref.current?.showModal(), [])
  useEffect(() => {
    if (!creating) return
    let active = true
    window.moly.projectLocation().then(
      (value) => {
        if (active) setLocation(value)
      },
      (error) => {
        if (active) setError(errorMessage(error))
      }
    )
    window.moly.gitCommitAuthor().then(
      (value) => {
        if (active) setAuthor(value)
      },
      (error) => {
        if (active) setError(errorMessage(error))
      }
    )
    return () => {
      active = false
    }
  }, [creating])
  useEffect(() => {
    if (!creating || !location || !name) return
    let active = true
    window.moly.checkProjectFolder(location.parentPath, name).then(
      (error) => {
        if (active) setChecked({ path: target, error })
      },
      (error) => {
        if (active) setChecked({ path: target, error: errorMessage(error) })
      }
    )
    return () => {
      active = false
    }
  }, [creating, location, name, target])
  const ready = !creating || (!!name && checked?.path === target && !checked.error)
  const chooseParent = async (): Promise<void> => {
    if (!location) return
    try {
      const parentPath = await window.moly.pickProjectParent(location.parentPath)
      if (parentPath) {
        setChecked(null)
        setLocation({ ...location, parentPath })
      }
    } catch (error) {
      setError(errorMessage(error))
    }
  }
  const openFolder = async (): Promise<void> => {
    pending.current = true
    setBusy(true)
    setError(null)
    try {
      await pickProject()
    } catch (error) {
      setError(errorMessage(error))
    } finally {
      pending.current = false
      setBusy(false)
    }
  }
  const submit = async (event: FormEvent): Promise<void> => {
    event.preventDefault()
    if (pending.current || !ready || choosing) return
    pending.current = true
    setBusy(true)
    setError(null)
    try {
      const project =
        creating && location
          ? await window.moly.createProject({
              parentPath: location.parentPath,
              name,
              spaceId,
              ...(space && commitChanges(space.identity, edits))
            })
          : await window.moly.addProject({ repoPath, spaceId })
      revealProject(project)
    } catch (error) {
      setError(errorMessage(error))
      pending.current = false
      setBusy(false)
    }
  }
  return (
    <dialog
      ref={ref}
      onClose={() => {
        if (!pending.current) close()
      }}
      onCancel={(event) => {
        if (pending.current) event.preventDefault()
      }}
      closedby={busy ? 'none' : 'any'}
      aria-labelledby={titleId}
      className="mx-auto mt-[20vh] mb-auto w-[480px] max-w-[calc(100vw-48px)] rounded-[16px] bg-bg text-fg shadow-pop backdrop:bg-scrim"
    >
      <form onSubmit={(event) => void submit(event)}>
        <header className="px-4 pt-4">
          <h2 id={titleId} className="text-[15px] font-semibold">
            {t('sidebar.addProject')}
          </h2>
          {repoPath && (
            <p className="num mt-0.5 flex text-xs text-muted" title={repoPath}>
              <span className="truncate">{repoPath.slice(0, separator)}</span>
              <span className="max-w-full shrink-0 truncate">{repoPath.slice(separator)}</span>
            </p>
          )}
        </header>
        <div className={`grid ${choosing ? 'gap-2' : 'gap-4'} px-4 pt-3 pb-4`}>
          {choosing && (
            <>
              <ProjectChoice
                Icon={FolderOpen}
                title={t('project.openFolder')}
                hint={t('project.openFolderHint')}
                disabled={busy}
                onClick={() => void openFolder()}
              />
              <ProjectChoice
                Icon={FolderPlus}
                title={t('project.createNew')}
                hint={t('project.createNewHint')}
                disabled={busy}
                onClick={() => setCreating(true)}
              />
            </>
          )}
          {creating && (
            <>
              <label className="field">
                {t('project.name')}
                <input
                  autoFocus
                  className="input"
                  value={name}
                  disabled={busy}
                  onChange={(event) => {
                    setChecked(null)
                    setName(event.target.value)
                  }}
                />
              </label>
              <div className="field">
                <span>{t('project.location')}</span>
                <div className="flex min-w-0 items-center gap-2">
                  <span className="min-w-0 flex-1 truncate text-xs text-muted" title={target}>
                    {shownPath}
                  </span>
                  <button
                    type="button"
                    className="btn"
                    disabled={busy || !location}
                    onClick={() => void chooseParent()}
                  >
                    {t('project.choose')}
                  </button>
                </div>
              </div>
              {checked?.path === target && checked.error && (
                <p role="alert" className="text-xs text-st-error">
                  {checked.error}
                </p>
              )}
            </>
          )}
          {!choosing && !creating && !isRepository && <p>{t('project.createRepositoryHint')}</p>}
          {!choosing && (creating || state.spaces.length > 1) && (
            <label className="field">
              {t('space.picker')}
              <select
                className="input"
                disabled={busy}
                value={spaceId}
                onChange={(event) => setSpaceId(event.target.value)}
              >
                {state.spaces.map((space) => (
                  <option key={space.id} value={space.id}>
                    {space.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          {creating && space && (
            <CommitAuthorFields
              space={space}
              author={author}
              edits={edits}
              disabled={busy}
              onEdit={(next) => setTyped({ spaceId, edits: next })}
            />
          )}
          {error && (
            <p role="alert" className="flex items-start gap-2 text-xs text-st-error">
              <StatusGlyph state="error" />
              <span className="min-w-0 [overflow-wrap:anywhere]">{error}</span>
            </p>
          )}
        </div>
        <footer className="flex justify-end gap-2 px-4 pt-1 pb-4">
          <button type="button" className="btn" disabled={busy} onClick={close}>
            {t('common.cancel')}
          </button>
          <button
            className="btn btn-primary"
            hidden={choosing}
            disabled={busy || !spaceId || !ready}
          >
            {t(
              creating
                ? 'project.create'
                : isRepository
                  ? 'sidebar.addProject'
                  : 'project.createRepository'
            )}
          </button>
        </footer>
      </form>
    </dialog>
  )
}

function ProjectChoice({
  Icon,
  title,
  hint,
  disabled,
  onClick
}: {
  Icon: LucideIcon
  title: string
  hint: string
  disabled: boolean
  onClick: () => void
}): React.JSX.Element {
  const id = useId()
  return (
    <button
      type="button"
      className="choice-card"
      aria-label={title}
      aria-describedby={id}
      disabled={disabled}
      onClick={onClick}
    >
      <span className="choice-mark">
        <Icon aria-hidden="true" />
      </span>
      <span className="min-w-0">
        <span className="block text-[13px] font-medium">{title}</span>
        <span id={id} className="block text-xs text-muted">
          {hint}
        </span>
      </span>
      <ChevronRight className="lucide" aria-hidden="true" />
    </button>
  )
}
