import { useEffect, useRef } from 'react'
import { Plus, X } from 'lucide-react'
import { remainingPct } from '../../../shared/start-accounts'
import type { AppState, Space, SpaceIdentity } from '../../../shared/types'
import { agentName } from '../format'
import { usePopover, useNow } from '../hooks'
import { snapshotOf } from '../limits'
import { menuItems } from '../menu-keys'
import { singleAccountOptions, type SingleAccountKey } from '../single-accounts'
import { useSpaceIdentitySave } from '../space-identity-save'
import { accountLoginBusy, openSettings, startAccountLogin, useMoly } from '../store'
import { t, type StringKey } from '../strings/t'
import { AgentLogo } from './AgentLogo'
import { Row, RowGroup } from './SettingRows'

type ListAgent = 'claude' | 'codex'
type ListKey = 'claudeAccountIds' | 'codexAccountIds'

const LIST_KEY: Record<ListAgent, ListKey> = {
  claude: 'claudeAccountIds',
  codex: 'codexAccountIds'
}

const SINGLES: { key: SingleAccountKey; name: StringKey; none: StringKey }[] = [
  { key: 'grokAccountId', name: 'spaceAccounts.grok', none: 'identity.grokNone' },
  { key: 'githubAccountId', name: 'spaceAccounts.github', none: 'identity.default' },
  { key: 'linearAccountId', name: 'spaceAccounts.linear', none: 'linear.none' },
  { key: 'jiraAccountId', name: 'spaceAccounts.jira', none: 'jira.none' },
  { key: 'higgsfieldAccountId', name: 'spaceAccounts.higgsfield', none: 'higgsfield.none' }
]

// What is left on the account, or why nothing can be read.
function useAccountNote(): (accountId: string) => string {
  const limits = useMoly((store) => store.limits)
  const health = useMoly((store) => store.accountHealth)
  const now = useNow().getTime()
  return (accountId) => {
    const state = health[accountId]?.state
    if (state === 'signed-out') return t('accounts.signedOut')
    if (state === 'folder-missing') return t('accounts.folderMissing')
    const left = remainingPct(snapshotOf(limits, accountId), now)
    return left === null
      ? t('spaceAccounts.notRead')
      : t('spaceAccounts.left', { percent: Math.round(left) })
  }
}

// The space's accounts; every change is saved at once.
export function SpaceAccounts({
  state,
  space
}: {
  state: AppState
  space: Space
}): React.JSX.Element {
  const ref = useRef<HTMLElement>(null)
  const settingsFocus = useMoly((store) => store.settingsFocus)
  useEffect(() => {
    if (settingsFocus === 'identity') ref.current?.scrollIntoView({ block: 'start' })
  }, [settingsFocus])
  const { save, errors } = useSpaceIdentitySave<ListKey | SingleAccountKey>(space.id)
  return (
    <RowGroup ref={ref} title={t('spaceAccounts.title')} lead={t('spaceAccounts.lead')}>
      {(['claude', 'codex'] as const).map((agent) => (
        <AccountChips key={agent} agent={agent} state={state} space={space} save={save} />
      ))}
      {SINGLES.map(({ key, name, none }) => (
        <Row key={key} name={t(name)}>
          <select
            className="input w-auto max-w-[260px]"
            aria-label={t(name)}
            value={space.identity[key] ?? ''}
            onChange={(event) => {
              const value = event.target.value || null
              save(key, (identity) => ({ ...identity, [key]: value }))
            }}
          >
            <option value="">{t(none)}</option>
            {singleAccountOptions(state, key).map(([id, label]) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </select>
        </Row>
      ))}
      {errors.map(([field, error]) => (
        <p key={field} role="alert" className="px-3.5 py-2.5 text-xs text-st-error">
          {error}
        </p>
      ))}
    </RowGroup>
  )
}

function AccountChips({
  agent,
  state,
  space,
  save
}: {
  agent: ListAgent
  state: AppState
  space: Space
  save: (field: ListKey, change: (identity: SpaceIdentity) => SpaceIdentity) => void
}): React.JSX.Element {
  const key = LIST_KEY[agent]
  const ids = space.identity[key]
  const note = useAccountNote()
  const label = (id: string): string =>
    state.aiAccounts.find((a) => a.id === id)?.label ?? t('spaceAccounts.unknown')
  const others = state.aiAccounts.filter((a) => a.vendor === agent && !ids.includes(a.id))
  const remove = (id: string): void =>
    save(key, (identity) => ({
      ...identity,
      [key]: identity[key].filter((item) => item !== id)
    }))
  const add = (id: string): void =>
    save(key, (identity) => ({
      ...identity,
      [key]: [...identity[key].filter((item) => item !== id), id]
    }))
  return (
    <div className="grid gap-2 px-3.5 py-2.5 text-[13px]">
      <span className="flex items-center gap-2.5 font-medium">
        <AgentLogo agent={agent} decorative />
        {agentName(agent)}
      </span>
      <div className="flex flex-wrap items-center gap-1.5">
        {ids.length === 0 && <span className="text-xs text-muted">{t('identity.default')}</span>}
        {ids.map((id) => (
          <span
            key={id}
            className="inline-flex h-[26px] items-center gap-1.5 rounded-full bg-fill-2 pr-px pl-2 text-[12.5px]"
          >
            <AgentLogo agent={agent} decorative />
            {label(id)}
            <span className="text-[11.5px] text-muted">
              <span aria-hidden="true">{t('newSession.separator')}</span> {note(id)}
            </span>
            <button
              type="button"
              className="grid size-6 place-items-center rounded-full text-muted hover:bg-fill hover:text-fg"
              aria-label={t('spaceAccounts.remove', { name: label(id) })}
              onClick={() => remove(id)}
            >
              <X size={12} aria-hidden="true" />
            </button>
          </span>
        ))}
        <AddAccount agent={agent} others={others} note={note} onAdd={add} />
      </div>
    </div>
  )
}

function AddAccount({
  agent,
  others,
  note,
  onAdd
}: {
  agent: ListAgent
  others: AppState['aiAccounts']
  note: (accountId: string) => string
  onAdd: (accountId: string) => void
}): React.JSX.Element {
  const { open, setOpen, ref } = usePopover<HTMLDivElement>()
  useEffect(() => {
    if (open) menuItems(ref.current)[0]?.focus()
  }, [open, ref])
  const loginBusy = useMoly((store) => accountLoginBusy(store.accountLogin))
  const menuLabel = t('spaceAccounts.addTo', { agent: agentName(agent) })
  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        className="inline-flex h-[26px] items-center gap-1 rounded-full border border-dashed border-line-strong px-2.5 text-[12.5px] text-fg-2 hover:bg-fill"
        aria-label={menuLabel}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <Plus size={12} aria-hidden="true" />
        {t('spaceAccounts.add')}
      </button>
      {open && (
        <div
          role="menu"
          aria-label={menuLabel}
          className="pop top-full left-0 mt-1 w-[260px] max-w-[calc(100vw-16px)]"
        >
          {others.map((account) => (
            <button
              key={account.id}
              type="button"
              role="menuitem"
              className="menu-item text-[12.5px]"
              onClick={() => {
                setOpen(false)
                onAdd(account.id)
              }}
            >
              <AgentLogo agent={agent} decorative />
              <span className="min-w-0 truncate">{account.label}</span>
              <span className="ml-auto shrink-0 text-[11.5px] text-muted">{note(account.id)}</span>
            </button>
          ))}
          {others.length > 0 && <div role="separator" className="mx-1.5 my-1 h-px bg-line" />}
          <button
            type="button"
            role="menuitem"
            className="menu-item text-[12.5px] text-accent-ink"
            disabled={loginBusy}
            onClick={() => {
              setOpen(false)
              openSettings('accounts', null, null, null, 'push')
              startAccountLogin(agent, {})
            }}
          >
            <Plus size={13} aria-hidden="true" />
            {t('spaceAccounts.signIn')}
          </button>
        </div>
      )}
    </div>
  )
}
