import { ArrowRight, Plus } from 'lucide-react'
import { AGENT_KINDS, type AgentKind, type AppState } from '../../../shared/types'
import { usePopover } from '../hooks'
import {
  accountLoginBusy,
  loginNoticeKey,
  openSettings,
  startAccountLogin,
  useMoly
} from '../store'
import { t } from '../strings/t'
import { ACCOUNT_COLUMNS, AccountRows } from './AccountRows'
import { LoginNotice } from './AccountsPanel'
import { AgentLogo } from './AgentLogo'
import { BoardPage } from './BoardPage'

function isAgentKind(kind: string | null): kind is AgentKind {
  return AGENT_KINDS.some((agent) => agent === kind)
}

export function BoardAccounts({ state }: { state: AppState }): React.JSX.Element {
  const login = useMoly((store) => store.accountLogin)
  const loginKind = useMoly((store) => store.accountLoginKind)
  const busy = accountLoginBusy(login)
  return (
    <BoardPage action={<AddAccount busy={busy} />} lead={t('accountsPage.lead')}>
      <AccountRows state={state} busy={busy}>
        {login && isAgentKind(loginKind) && (
          <li className={`-mx-2 grid ${ACCOUNT_COLUMNS} min-h-[46px] items-center gap-x-2.5 px-2`}>
            <AgentLogo agent={loginKind} />
            <span className="truncate font-medium">{t(`accountsPage.vendor.${loginKind}`)}</span>
            <span className="col-span-2">
              <LoginNotice key={loginNoticeKey(login)} login={login} kind={loginKind} />
            </span>
          </li>
        )}
      </AccountRows>
      <p className="mt-3.5 text-xs text-muted">
        {t('accountsPage.settings')}{' '}
        <button
          type="button"
          className="link inline-flex items-center gap-1"
          onClick={() => openSettings('accounts')}
        >
          {t('accountsPage.openSettings')}
          <ArrowRight className="lucide size-3.5" />
        </button>
      </p>
    </BoardPage>
  )
}

function AddAccount({ busy }: { busy: boolean }): React.JSX.Element {
  const { ref, open, setOpen } = usePopover<HTMLDivElement>()
  return (
    <div ref={ref} className="relative ml-auto">
      <button
        type="button"
        className="btn"
        aria-haspopup="menu"
        aria-expanded={open}
        disabled={busy}
        onClick={() => setOpen(!open)}
      >
        <Plus />
        {t('accounts.add')}
      </button>
      {open && (
        <div role="menu" className="pop top-full right-0 mt-1 min-w-[180px]">
          {AGENT_KINDS.map((agent) => (
            <button
              key={agent}
              type="button"
              role="menuitem"
              className="menu-item"
              onClick={() => {
                setOpen(false)
                startAccountLogin(agent, {})
              }}
            >
              <AgentLogo agent={agent} decorative />
              {t(`accountsPage.vendor.${agent}`)}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
