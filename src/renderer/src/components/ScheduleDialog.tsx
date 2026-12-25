import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { CircleX, CirclePlay, EyeOff, Pause, SkipForward, Trash2 } from 'lucide-react'
import { runState, type RunState } from '../../../shared/schedule-runs'
import { agentInSpace } from '../../../shared/start-accounts'
import {
  MAX_MISSES,
  MAX_RUNS_PER_DAY,
  nextRunAt,
  SCHEDULE_TIME
} from '../../../shared/schedule-time'
import {
  AGENT_KINDS,
  type AgentKind,
  type AppState,
  type RunNowOutcome,
  type Schedule,
  type Session
} from '../../../shared/types'
import { agentName, clockTime, dayClockTime, errorMessage, formatLocalDay } from '../format'
import { useNow } from '../hooks'
import { currentLanguage, t } from '../strings/t'
import { AgentRadio } from './AgentRadio'

// Monday first; values are Date.getDay() numbers.
const WEEK = [1, 2, 3, 4, 5, 6, 0]
const WORKDAYS = [1, 2, 3, 4, 5]
const DEFAULT_TIME = '09:00'

// The agent a new schedule starts with: the worktree's latest session's, when the space offers it.
function defaultAgent(state: AppState, taskId: string, offered: AgentKind[]): AgentKind | null {
  const latest = state.sessions
    .filter((session) => session.taskId === taskId)
    .reduce<Session | null>(
      (newest, session) => (!newest || session.createdAt > newest.createdAt ? session : newest),
      null
    )
  return latest && offered.includes(latest.agent) ? latest.agent : (offered[0] ?? null)
}

// 4 January 2026 was a Sunday, so day n of that week has Date.getDay() n.
const dayName = (day: number): string =>
  new Date(2026, 0, 4 + day).toLocaleDateString(currentLanguage(), { weekday: 'short' })

const at = (iso: string): string => `${formatLocalDay(iso)} ${clockTime(iso)}`

function RunIcon({ label }: { label: RunState }): React.JSX.Element {
  const className = 'lucide size-3.5 shrink-0'
  if (label === 'started') return <CirclePlay aria-hidden className={className} />
  if (label === 'unopened') return <EyeOff aria-hidden className={className} />
  if (label === 'failed') return <CircleX aria-hidden className={`${className} text-st-error`} />
  return <SkipForward aria-hidden className={`${className} text-muted`} />
}

function refusal(outcome: RunNowOutcome, schedule: Schedule): string | null {
  switch (outcome) {
    case 'started':
      return null
    case 'cap':
      return t('schedules.runRefused.cap', { count: MAX_RUNS_PER_DAY })
    case 'no-account':
      return t('schedules.runRefused.no-account', { agent: agentName(schedule.agent) })
    case 'working':
      return t('schedules.runRefused.working')
    case 'failed':
      return t('schedules.runRefused.failed')
  }
}

export function ScheduleDialog({
  state,
  taskId,
  onClose
}: {
  state: AppState
  taskId: string
  onClose: () => void
}): React.JSX.Element {
  const titleId = useId()
  const now = useNow().getTime()
  const ref = useRef<HTMLDialogElement>(null)
  const task = state.tasks.find(({ id }) => id === taskId)
  const saved = state.schedules.find((schedule) => schedule.taskId === taskId)
  const offered = task
    ? AGENT_KINDS.filter((kind) => agentInSpace(state, task.projectId, kind))
    : []
  const [prompt, setPrompt] = useState(saved?.prompt ?? '')
  const [agent, setAgent] = useState<AgentKind | null>(
    () => saved?.agent ?? defaultAgent(state, taskId, offered)
  )
  const [days, setDays] = useState<number[]>(saved?.days ?? WORKDAYS)
  const [time, setTime] = useState(saved?.time ?? DEFAULT_TIME)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  useEffect(() => {
    ref.current?.showModal()
  }, [])

  const sortedDays = [...days].sort((a, b) => a - b)
  const valid =
    prompt.trim() !== '' &&
    days.length > 0 &&
    agent !== null &&
    offered.includes(agent) &&
    SCHEDULE_TIME.test(time)
  const changed =
    !saved ||
    saved.prompt !== prompt ||
    saved.agent !== agent ||
    saved.time !== time ||
    saved.days.join() !== sortedDays.join()
  const next = saved && saved.pausedAt === null ? nextRunAt(saved, now) : null

  const act = async (action: () => Promise<void>): Promise<void> => {
    if (busy) return
    setBusy(true)
    setError(null)
    setNotice(null)
    try {
      await action()
    } catch (failure) {
      setError(errorMessage(failure))
    } finally {
      setBusy(false)
    }
  }
  const submit = (event: FormEvent): void => {
    event.preventDefault()
    if (!valid || agent === null) return
    void act(async () => {
      await window.moly.saveSchedule({ taskId, agent, prompt, days: sortedDays, time })
      onClose()
    })
  }
  const runNow = (schedule: Schedule): Promise<void> =>
    act(async () => {
      const outcome = await window.moly.runScheduleNow(taskId)
      const refused = refusal(outcome, schedule)
      if (refused) setError(refused)
      else setNotice(t('schedules.runStarted'))
    })
  const toggleDay = (day: number): void =>
    setDays(days.includes(day) ? days.filter((one) => one !== day) : [...days, day])

  return (
    <dialog
      ref={ref}
      closedby={busy ? 'none' : 'any'}
      aria-labelledby={titleId}
      className="m-auto w-[520px] max-w-[calc(100vw-48px)] rounded-[16px] bg-bg text-[13px] whitespace-normal text-fg shadow-pop backdrop:bg-scrim"
      onClose={onClose}
    >
      <form onSubmit={submit}>
        <h2 id={titleId} className="truncate px-4 pt-4 text-[15px] font-semibold">
          {t('schedules.title', { task: task?.title ?? '' })}
        </h2>
        <div className="grid gap-4 px-4 pt-3 pb-4">
          {saved?.pausedAt && (
            <div
              role="status"
              className="flex items-center gap-2 rounded-md border border-line-strong px-2.5 py-2"
            >
              <Pause aria-hidden className="lucide size-3.5 shrink-0" />
              <span className="flex-1">
                {t('schedules.paused', { when: at(saved.pausedAt), count: MAX_MISSES })}
              </span>
              <button
                type="button"
                className="btn"
                disabled={busy}
                onClick={() => void act(() => window.moly.resumeSchedule(taskId))}
              >
                {t('schedules.resume')}
              </button>
            </div>
          )}
          <label className="field">
            {t('schedules.prompt')}
            <textarea
              className="input min-h-20 resize-y"
              value={prompt}
              placeholder={t('schedules.promptPlaceholder')}
              onChange={(event) => setPrompt(event.target.value)}
            />
          </label>
          <div role="radiogroup" aria-label={t('schedules.agent')} className="field">
            {t('schedules.agent')}
            {offered.length === 0 ? (
              <span className="font-normal text-muted">{t('schedules.noAgent')}</span>
            ) : (
              <AgentRadio agents={offered} value={agent} onChange={setAgent} />
            )}
          </div>
          <div className="flex flex-wrap items-end gap-4">
            <div className="field">
              {t('schedules.days')}
              <div className="seg" role="group" aria-label={t('schedules.days')}>
                {WEEK.map((day) => (
                  <button
                    key={day}
                    type="button"
                    aria-pressed={days.includes(day)}
                    onClick={() => toggleDay(day)}
                  >
                    {dayName(day)}
                  </button>
                ))}
              </div>
            </div>
            <label className="field">
              {t('schedules.time')}
              <input
                type="time"
                className="input num"
                value={time}
                onChange={(event) => setTime(event.target.value)}
              />
            </label>
          </div>
          {next !== null && (
            <p>{t('schedules.next', { when: dayClockTime(new Date(next).toISOString()) })}</p>
          )}
          <p className="text-muted">{t('schedules.awake')}</p>
          {saved && (
            <section aria-label={t('schedules.recent')} className="grid gap-1.5">
              <h3 className="font-medium">{t('schedules.recent')}</h3>
              {saved.runs.length === 0 ? (
                <p className="text-muted">{t('schedules.noRuns')}</p>
              ) : (
                <ul className="grid max-h-40 gap-1 overflow-y-auto">
                  {saved.runs.map((run, index) => {
                    const label = runState(run, state.sessions)
                    return (
                      <li key={`${run.at}-${index}`} className="flex items-center gap-2">
                        <RunIcon label={label} />
                        <span className="num shrink-0 text-muted">{at(run.at)}</span>
                        <span className="truncate">{t(`schedules.outcome.${label}`)}</span>
                      </li>
                    )
                  })}
                </ul>
              )}
            </section>
          )}
          {error && (
            <p role="alert" className="text-st-error">
              {error}
            </p>
          )}
          {notice && <p role="status">{notice}</p>}
        </div>
        <footer className="flex items-center gap-2 px-4 pt-1 pb-4">
          {saved && (
            <>
              <button
                type="button"
                className="btn"
                disabled={busy}
                onClick={() =>
                  void act(async () => {
                    await window.moly.removeSchedule(taskId)
                    onClose()
                  })
                }
              >
                <Trash2 aria-hidden />
                {t('schedules.remove')}
              </button>
              <button
                type="button"
                className="btn"
                disabled={busy || changed}
                title={changed ? t('schedules.runNowUnsaved') : undefined}
                onClick={() => void runNow(saved)}
              >
                {t('schedules.runNow')}
              </button>
            </>
          )}
          <span className="flex-1" />
          <button type="button" className="btn" disabled={busy} onClick={onClose}>
            {t('common.cancel')}
          </button>
          <button type="submit" className="btn btn-primary" disabled={busy || !valid}>
            {t('schedules.save')}
          </button>
        </footer>
      </form>
    </dialog>
  )
}
