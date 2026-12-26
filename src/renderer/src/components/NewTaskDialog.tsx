import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { FolderGit2, GitBranch, GitBranchPlus, Ticket } from 'lucide-react'
import {
  AGENT_KINDS,
  type AgentKind,
  type Ticket as TrackerTicket,
  type AppState,
  type ExistingTaskSource
} from '../../../shared/types'
import { startAccounts, startFrozen } from '../../../shared/start-accounts'
import {
  agentChoice,
  agentChoices,
  chosenAgents,
  firstLeftOut,
  startBlock
} from '../compare-choice'
import { AgentRadio } from './AgentRadio'
import { useNow } from '../hooks'
import { newTaskPresets } from '../preset-readiness'
import { newTaskProjectId, projectLabel, projectName } from '../board-model'
import { agentName, errorMessage, shortRef } from '../format'
import {
  closeNewTask,
  submitComparison,
  submitNewTask,
  useMoly,
  type NewTaskRequest
} from '../store'
import { plural, t } from '../strings/t'
import { AccountPills } from './AccountPills'
import { ChoiceMenu } from './ChoiceMenu'
import { CompareAccounts, CompareAgents, CompareSwitch, CompareText } from './CompareFields'
import { useLoaded } from './skills/hooks'
import { TicketPicker } from './TicketPicker'

export function NewTaskDialog(props: { state: AppState } & NewTaskRequest): React.JSX.Element {
  const now = useNow().getTime()
  const titleId = useId()
  const [title, setTitle] = useState('')
  const titleEdited = useRef(false)
  const [chosenAgent, setAgent] = useState<AgentKind>('claude')
  const selectedSpaceId = useMoly((store) => store.selectedSpaceId)
  const [projectId, setProjectId] = useState(
    () => props.projectId ?? newTaskProjectId(props.state, props.spaceId ?? selectedSpaceId)
  )
  const choices =
    props.spaceId === undefined
      ? props.state.projects
      : props.state.projects.filter((project) => project.spaceId === props.spaceId)
  const limits = useMoly((store) => store.limits)
  const agent =
    [chosenAgent, ...AGENT_KINDS].find(
      (kind) => startAccounts(props.state, projectId, kind).length
    ) ?? chosenAgent
  const frozen = (id: string): boolean => startFrozen(props.state, projectId, id, now)
  const { accounts, best } = agentChoice(props.state, projectId, agent, limits, now)
  const [pickedAccount, setPickedAccount] = useState<{ context: string; id: string } | null>(null)
  const accountContext = `${projectId}:${agent}`
  const accountId =
    pickedAccount?.context === accountContext &&
    accounts.some((a) => a.id === pickedAccount.id && !frozen(a.id))
      ? pickedAccount.id
      : best
  const [from, setFrom] = useState<'fresh' | 'existing' | 'ticket'>(props.from ?? 'fresh')
  const [compareOn, setCompareOn] = useState(false)
  const [text, setText] = useState('')
  const [pickedLeftOut, setLeftOut] = useState<ReadonlySet<AgentKind> | null>(null)
  const [compareAccounts, setCompareAccounts] = useState<Partial<Record<AgentKind, string>>>({})
  const comparing = compareOn && from === 'fresh'
  const compareChoices = agentChoices(props.state, projectId, limits, now)
  const { compare: compareSettings } = props.state.settings
  const leftOut = pickedLeftOut ?? firstLeftOut(compareChoices, compareSettings)
  const compared = chosenAgents(compareChoices, leftOut, compareAccounts, frozen)
  const [ticket, setTicket] = useState<TrackerTicket | null>(null)
  const [sources, setSources] = useState<ExistingTaskSource[]>([])
  const [picked, setPicked] = useState('')
  const [baseBranch, setBaseBranch] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [chosenFlow, setChosenFlow] = useState<string | null | undefined>(undefined)
  const loadedSkills = useLoaded(() => window.moly.readSkills(), [], 'skillFlows.loadFailed')
  const spaceId = props.state.projects.find((project) => project.id === projectId)?.spaceId ?? ''
  const presets =
    loadedSkills.value &&
    newTaskPresets(
      loadedSkills.value,
      spaceId,
      comparing ? (compared[0]?.agent ?? agent) : agent,
      comparing ? compareSettings.skillFlowId : props.state.settings.newSessionSkillFlowId,
      chosenFlow
    )
  const presetsPending = !loadedSkills.value && !loadedSkills.error
  const anyPreset = presets?.choices.some(({ value }) => value !== null) ?? false
  const blocked = comparing
    ? startBlock(compared, presets?.value ?? null, compareSettings, anyPreset)
    : null
  const preset = presets?.choices.find((choice) => choice.value === presets.value)
  const dialogRef = useRef<HTMLDialogElement>(null)
  const titleRef = useRef<HTMLInputElement>(null)
  useEffect(() => {
    dialogRef.current?.showModal()
    titleRef.current?.focus()
  }, [])

  useEffect(() => {
    if (!projectId) return
    let active = true
    const load =
      from === 'existing'
        ? window.moly.listTaskSources(projectId).then((sources) => {
            if (active) setSources(sources)
          })
        : window.moly.getTaskBase(projectId).then((base) => {
            if (active) setBaseBranch(base)
          })
    void load
      .catch((failure: unknown) => {
        if (active) setError(errorMessage(failure))
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [from, projectId])

  const changeSource = (nextFrom: typeof from, nextProjectId: string): void => {
    if (nextFrom === from && nextProjectId === projectId) return
    setFrom(nextFrom)
    setProjectId(nextProjectId)
    setTicket(null)
    setPicked('')
    if (!titleEdited.current) setTitle('')
    setSources([])
    if (nextProjectId !== projectId) setBaseBranch(null)
    setError(null)
    setLoading(nextFrom === 'existing' && Boolean(nextProjectId))
  }

  const base = baseBranch ? shortRef(baseBranch) : ''
  const source = picked === '' ? undefined : sources[Number(picked)]
  const branchRow =
    from !== 'existing'
      ? projectId
        ? {
            label: comparing
              ? plural('compare.start.createsBranches', compared.length)
              : t('newTask.createsBranch'),
            value: base,
            title: base
          }
        : null
      : source?.kind === 'worktree'
        ? {
            label: t('newTask.usesWorktree'),
            value: folderOf(source.worktreePath),
            title: source.worktreePath
          }
        : source
          ? { label: t('newTask.createsWorktree'), value: source.branch, title: source.branch }
          : null
  const incomplete = comparing
    ? blocked !== null || !text.trim()
    : !accountId || (from === 'ticket' ? !ticket : from === 'existing' && (loading || !source))
  const submit = async (event: FormEvent): Promise<void> => {
    event.preventDefault()
    if (busy || presetsPending || incomplete) return
    setBusy(true)
    setError(null)
    const flowChoice = { skillFlowId: presets?.value ?? null }
    try {
      if (comparing)
        await submitComparison({
          projectId,
          ...flowChoice,
          title: title.trim(),
          text,
          agents: compared
        })
      else if (accountId)
        await submitNewTask(
          from === 'ticket' && ticket
            ? { projectId, ticket, agent, accountId, ...flowChoice }
            : {
                projectId,
                ...flowChoice,
                title: title.trim(),
                agent,
                accountId,
                ...(from === 'existing' && source ? { source } : {})
              }
        )
    } catch (failure) {
      setError(errorMessage(failure))
      setBusy(false)
    }
  }

  return (
    <dialog
      ref={dialogRef}
      closedby="any"
      aria-labelledby={titleId}
      className="m-auto w-[480px] max-w-[calc(100vw-48px)] rounded-[16px] bg-bg text-fg shadow-pop backdrop:bg-scrim"
      onClose={closeNewTask}
    >
      <form
        className="flex max-h-[calc(100vh-48px)] flex-col"
        onSubmit={(event) => void submit(event)}
      >
        <h2 id={titleId} className="px-4 pt-4 text-[15px] font-semibold">
          {t('newTask.title')}
        </h2>
        <div className="grid min-h-0 flex-1 gap-4 overflow-y-auto px-4 pt-3 pb-4">
          <div className="seg fill" role="group" aria-label={t('newTask.source')}>
            <button
              type="button"
              aria-pressed={from === 'fresh'}
              disabled={busy}
              onClick={() => changeSource('fresh', projectId)}
            >
              <GitBranchPlus />
              {t('newTask.fresh')}
            </button>
            <button
              type="button"
              aria-pressed={from === 'existing'}
              disabled={busy}
              onClick={() => changeSource('existing', projectId)}
            >
              <FolderGit2 />
              {t('newTask.existing')}
            </button>
            <button
              type="button"
              aria-pressed={from === 'ticket'}
              disabled={busy}
              onClick={() => changeSource('ticket', projectId)}
            >
              <Ticket />
              {t('tickets.fromTicket')}
            </button>
          </div>
          {from === 'ticket' ? (
            <TicketPicker
              key={projectId}
              projectId={projectId}
              selected={ticket}
              onSelect={setTicket}
              disabled={busy}
            />
          ) : (
            <label className="field">
              {t('newTask.titleLabel')}
              <input
                ref={titleRef}
                className="input"
                value={title}
                placeholder={t('newTask.titlePlaceholder')}
                onChange={(event) => {
                  titleEdited.current = true
                  setTitle(event.target.value)
                }}
              />
            </label>
          )}
          {props.projectId === null &&
            (props.spaceId !== undefined || props.state.projects.length > 1) && (
              <label className="field">
                {t('newTask.project')}
                <select
                  className="input"
                  value={projectId}
                  onChange={(event) => changeSource(from, event.target.value)}
                >
                  {choices.map((project) => (
                    <option key={project.id} value={project.id}>
                      {props.spaceId === undefined
                        ? projectLabel(props.state, project)
                        : projectName(props.state, project)}
                    </option>
                  ))}
                </select>
              </label>
            )}
          {from === 'existing' && (
            <label className="field">
              {t('newTask.pickExisting')}
              {!loading && sources.length === 0 && !error ? (
                <span className="text-xs font-normal text-muted">{t('newTask.noExisting')}</span>
              ) : (
                <select
                  className={`input ${source ? 'num' : 'text-muted'}`}
                  title={source?.kind === 'worktree' ? source.worktreePath : undefined}
                  value={picked}
                  disabled={busy || loading}
                  onChange={(event) => {
                    setPicked(event.target.value)
                    if (!titleEdited.current)
                      setTitle(event.target.value && sources[Number(event.target.value)].branch)
                  }}
                >
                  <option value="">
                    {t(loading ? 'newTask.loadingExisting' : 'newTask.chooseExisting')}
                  </option>
                  {sources.map((source, index) => (
                    <option key={index} value={index}>
                      {source.kind === 'worktree'
                        ? t('newTask.worktreeOption', {
                            branch: source.branch,
                            folder: folderOf(source.worktreePath)
                          })
                        : t('newTask.branchOption', { branch: source.branch })}
                    </option>
                  ))}
                </select>
              )}
            </label>
          )}
          {comparing && <CompareText text={text} disabled={busy} onChange={setText} />}
          {comparing ? (
            <CompareAgents
              choices={compareChoices}
              chosen={compared}
              disabled={busy}
              onToggle={(kind) => {
                const next = new Set(leftOut)
                if (!next.delete(kind)) next.add(kind)
                setLeftOut(next)
              }}
            />
          ) : (
            <div role="radiogroup" aria-label={t('newTask.agent')} className="field">
              {t('newTask.agent')}
              <AgentRadio
                agents={AGENT_KINDS}
                value={agent}
                onChange={setAgent}
                missing={(option) => startAccounts(props.state, projectId, option).length === 0}
              />
            </div>
          )}
          {from === 'fresh' && projectId && (
            <CompareSwitch on={comparing} disabled={busy} onChange={setCompareOn} />
          )}
          {comparing ? (
            <CompareAccounts
              choices={compareChoices}
              chosen={compared}
              limits={limits}
              now={now}
              frozen={frozen}
              disabled={busy}
              onAccount={(kind, id) => setCompareAccounts({ ...compareAccounts, [kind]: id })}
            />
          ) : (
            <div role="radiogroup" aria-label={t('newTask.account')} className="field">
              {t('newTask.account')}
              <div className="grid max-h-44 gap-1.5 overflow-y-auto">
                {!accounts.length ? (
                  <span className="font-normal text-muted">
                    {t('newTask.noAccount', { agent: agentName(agent) })}
                  </span>
                ) : (
                  <AccountPills
                    accounts={accounts}
                    value={accountId}
                    best={best}
                    limits={limits}
                    now={now}
                    frozen={frozen}
                    disabled={busy}
                    onChoose={(id) => setPickedAccount({ context: accountContext, id })}
                  />
                )}
              </div>
            </div>
          )}
          {presets && presets.choices.length > 1 && (
            <div className="field">
              {t('skillFlows.forSession')}
              <ChoiceMenu
                label={t('skillFlows.forSession')}
                choices={presets.choices}
                value={presets.value}
                onChoose={setChosenFlow}
                disabled={busy}
              />
              {preset?.line && (
                <span className="text-xs font-normal text-muted">{preset.line}</span>
              )}
            </div>
          )}
          {branchRow && (
            <p className="flex items-center gap-2 text-xs text-muted">
              <GitBranch className="lucide size-3.5" />
              {branchRow.label}
              <span className="num min-w-0 truncate text-fg" title={branchRow.title}>
                {branchRow.value}
              </span>
            </p>
          )}
          {(error ?? loadedSkills.error) && (
            <p role="alert" className="text-xs text-st-error">
              {error ?? loadedSkills.error}
            </p>
          )}
        </div>
        <footer className="flex items-center justify-end gap-2 px-4 pt-1 pb-4">
          {comparing && !presetsPending && (
            <span
              role="status"
              className={`mr-auto text-xs ${blocked ? 'text-[var(--st-wait-ink)]' : 'text-muted'}`}
            >
              {blocked ??
                plural('compare.start.uses', compared.length, {
                  limit: compareSettings.maxAccounts
                })}
            </span>
          )}
          <button type="button" className="btn" onClick={() => dialogRef.current?.close()}>
            {t('common.cancel')}
          </button>
          <button
            type="submit"
            className="btn btn-primary"
            aria-busy={busy}
            disabled={!projectId || presetsPending || incomplete}
          >
            {busy
              ? t('newTask.creating')
              : comparing
                ? plural('compare.start.submit', compared.length)
                : t('newTask.create')}
          </button>
        </footer>
      </form>
    </dialog>
  )
}

function folderOf(path: string): string {
  return path.slice(path.lastIndexOf('/') + 1)
}
