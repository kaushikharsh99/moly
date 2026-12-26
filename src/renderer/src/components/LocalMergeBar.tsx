import { useEffect, useState } from 'react'
import { ChevronDown, X } from 'lucide-react'
import { offersLocalMerge, queuePlace } from '../../../shared/local-merge'
import type { AppState, LocalMergeBar as Bar, Session, Task } from '../../../shared/types'
import type { GlyphState } from '../glyphs'
import { refusedText } from '../local-merge-text'
import { openOrchestratorTask, run, useMoly } from '../store'
import { plural, t } from '../strings/t'
import { Disclosure } from './Disclosure'
import { HandOverDialog } from './HandOverDialog'
import { RowMenu } from './RowMenu'
import { StatusGlyph } from './StatusGlyph'

const GLYPH: Record<Exclude<Bar['kind'], 'none'>, GlyphState> = {
  ask: 'info',
  given: 'info',
  merged: 'done',
  'in-folder': 'done',
  refused: 'warning',
  clash: 'warning'
}

// Under the chat of a finished session in a project without a remote: its work and the local
// folder. A new turn, a change to the task's record or its place in the queue hides the old bar
// until it is read anew; a return to the window, where the folder may have moved, and a failed
// action read it anew behind the bar shown.
export function LocalMergeBar({
  state,
  session,
  task
}: {
  state: AppState
  session: Session
  task: Task
}): React.JSX.Element | null {
  const offered = offersLocalMerge(state, session)
  const orchestratorTask = useMoly((store) =>
    store.orchestrators[task.projectId]?.tasks.find(({ molyTaskId }) => molyTaskId === task.id)
  )
  const place = useMoly((store) => {
    const orchestrator = store.orchestrators[task.projectId]
    return orchestrator ? queuePlace(orchestrator, task.id) : null
  })
  const [busy, setBusy] = useState(false)
  const [handing, setHanding] = useState(false)
  // The bar whose files are shown, so a list opened on one refusal is folded on the next.
  const [filesShownOn, setFilesShownOn] = useState<string | null>(null)
  const [rechecks, setRechecks] = useState(0)
  const [latest, setLatest] = useState<{ readFor: string; bar: Bar } | null>(null)
  const readFor = [
    session.id,
    session.status,
    JSON.stringify(task.localMerge ?? {}),
    task.localMerge?.given === true ? place : null
  ].join('|')
  const recheck = (): void => setRechecks((count) => count + 1)
  useEffect(() => {
    window.addEventListener('focus', recheck)
    return () => window.removeEventListener('focus', recheck)
  }, [])
  useEffect(() => {
    if (!offered) return
    let current = true
    run(
      window.moly.readLocalMerge(session.id).then((bar) => {
        if (current) setLatest({ readFor, bar })
      }),
      session.id
    )
    return () => {
      current = false
    }
  }, [offered, readFor, rechecks, session.id])

  const bar = offered && latest?.readFor === readFor ? latest.bar : null
  if (!bar || bar.kind === 'none') return null

  const perform = (action: () => Promise<unknown>): void => {
    setBusy(true)
    run(
      action()
        .catch((error: unknown) => {
          recheck()
          throw error
        })
        .finally(() => setBusy(false)),
      session.id
    )
  }
  const button = (
    label: string,
    action: () => Promise<unknown>,
    look: 'primary' | 'plain' | 'ghost' = 'plain'
  ): React.JSX.Element => (
    <button
      type="button"
      className={look === 'plain' ? 'btn' : `btn btn-${look}`}
      disabled={busy}
      onClick={() => perform(action)}
    >
      {label}
    </button>
  )
  const handOver = (): void => setHanding(true)
  const offersGive = 'orchestrator' in bar && bar.orchestrator
  const give = offersGive && (
    <button type="button" className="btn" disabled={busy} onClick={handOver}>
      {t('localMerge.bar.give')}
    </button>
  )
  const menuItem = (label: string, choose: () => void): React.JSX.Element => (
    <button type="button" role="menuitem" className="menu-item" onClick={choose}>
      {label}
    </button>
  )
  const savePatchAction = (): Promise<void> => window.moly.saveLocalMergePatch(task.id)
  const savePatch = button(t('localMerge.bar.savePatch'), savePatchAction)
  const openFolder = button(
    t('localMerge.bar.openFolder'),
    () => window.moly.openProjectFolder(task.projectId),
    'ghost'
  )
  const tryAgainAction = (): Promise<void> => window.moly.mergeIntoLocal(session.id, false)
  const tryAgain = button(t('localMerge.bar.tryAgain'), tryAgainAction)
  const askToCommit =
    bar.kind === 'refused' &&
    bar.reason === 'uncommitted' &&
    button(t('localMerge.bar.askToCommit'), () => window.moly.askToCommit(session.id))
  const listed = 'files' in bar ? bar.files : []
  const shownOn = bar.kind === 'refused' ? bar.reason : bar.kind
  const filesShown = filesShownOn === shownOn
  const filesToggle = listed.length > 0 && (
    <button
      type="button"
      className="btn btn-ghost"
      aria-expanded={filesShown}
      onClick={() => setFilesShownOn(filesShown ? null : shownOn)}
    >
      {t(filesShown ? 'localMerge.bar.hideFiles' : 'localMerge.bar.showFiles')}
    </button>
  )
  const fileList = (
    <ul
      aria-label={t('localMerge.bar.files')}
      className="max-h-24 w-full overflow-y-auto pl-[1.375rem] font-mono text-muted"
    >
      {listed.map((file) => (
        <li key={file} className="truncate" title={file}>
          {file}
        </li>
      ))}
    </ul>
  )

  const content = ((): { text: string; actions: React.ReactNode; below?: React.ReactNode } => {
    switch (bar.kind) {
      case 'ask':
        return {
          text: plural('localMerge.bar.ahead', bar.ahead),
          actions: (
            <>
              {button(
                t('localMerge.bar.merge'),
                () => window.moly.mergeIntoLocal(session.id, false),
                'primary'
              )}
              {give}
              {button(t('localMerge.bar.always'), () =>
                window.moly.mergeIntoLocal(session.id, true)
              )}
              {savePatch}
              {button(
                t('localMerge.bar.notNow'),
                () => window.moly.notNowLocalMerge(task.id),
                'ghost'
              )}
            </>
          )
        }
      case 'merged':
        return {
          text: t('localMerge.bar.merged'),
          actions: (
            <>
              {button(t('localMerge.bar.undo'), () => window.moly.undoLocalMerge(task.id))}
              {openFolder}
              <button
                type="button"
                className="icon-btn"
                aria-label={t('localMerge.bar.hide')}
                title={t('localMerge.bar.hide')}
                disabled={busy}
                onClick={() => perform(() => window.moly.hideLocalMerge(task.id))}
              >
                <X />
              </button>
            </>
          )
        }
      case 'in-folder':
        return { text: t('localMerge.bar.inFolder'), actions: openFolder }
      case 'refused':
        return {
          text: refusedText(bar),
          actions: (
            <>
              {filesToggle}
              {askToCommit}
              {tryAgain}
              {savePatch}
            </>
          ),
          below: filesShown && listed.length > 0 && fileList
        }
      case 'clash':
        return {
          text: t('localMerge.bar.clash'),
          actions: (
            <>
              {button(
                t('localMerge.bar.fixIt'),
                () => window.moly.askSessionToFix(session.id),
                'primary'
              )}
              <RowMenu
                label={t('localMerge.bar.more')}
                className=""
                width={200}
                disabled={busy}
                trigger={
                  <>
                    {t('localMerge.bar.more')}
                    <ChevronDown className="lucide size-3 text-muted" aria-hidden="true" />
                  </>
                }
              >
                {menuItem(t('localMerge.bar.tryAgain'), () => perform(tryAgainAction))}
                {offersGive && menuItem(t('localMerge.bar.give'), handOver)}
                {menuItem(t('localMerge.bar.savePatch'), () => perform(savePatchAction))}
              </RowMenu>
            </>
          ),
          below: listed.length > 0 && (
            <div className="w-full">
              <Disclosure
                label={plural('localMerge.bar.fileCount', listed.length)}
                expanded={filesShown}
                onExpandedChange={(open) => setFilesShownOn(open ? shownOn : null)}
              >
                {fileList}
              </Disclosure>
            </div>
          )
        }
      case 'given':
        return {
          text: t('localMerge.bar.given', { place: bar.place }),
          actions:
            orchestratorTask &&
            button(t('localMerge.bar.openInOrchestrator'), () =>
              openOrchestratorTask(task.projectId, orchestratorTask.id)
            )
        }
    }
  })()

  return (
    <section
      aria-label={t('localMerge.bar.label')}
      className="card mb-2 flex flex-wrap items-center gap-2.5 px-2.5 py-2 text-xs"
    >
      <p role="status" className="flex min-w-60 flex-1 items-center gap-2">
        <StatusGlyph state={GLYPH[bar.kind]} />
        <span>{content.text}</span>
      </p>
      {content.actions}
      {content.below}
      {handing && (
        <HandOverDialog
          sessionId={session.id}
          onConfirm={(way) =>
            window.moly.giveLocalMergeToOrchestrator(session.id, way).catch((error: unknown) => {
              recheck()
              throw error
            })
          }
          onClose={() => setHanding(false)}
        />
      )}
    </section>
  )
}
