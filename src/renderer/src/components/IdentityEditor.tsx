import { Fragment, useState, type FormEvent } from 'react'
import { ArrowUp, X } from 'lucide-react'
import { setOverrides } from '../../../shared/overrides'
import {
  IDENTITY_FIELDS,
  type AppState,
  type Project,
  type Space,
  type SpaceIdentity
} from '../../../shared/types'
import { errorMessage } from '../format'
import { singleAccountOptions } from '../single-accounts'
import { t } from '../strings/t'
import { Section } from './Section'
import { AgentLogo } from './AgentLogo'

function isSingleAccount(key: keyof SpaceIdentity): key is 'grokAccountId' | 'githubAccountId' {
  return key === 'grokAccountId' || key === 'githubAccountId'
}

// A project's identity: each field inherits the space's value or sets its own.
export function IdentityEditor({
  state,
  space,
  project
}: {
  state: AppState
  space: Space
  project: Project
}): React.JSX.Element {
  const [draft, setDraft] = useState<Partial<SpaceIdentity>>(() => setOverrides(project.overrides))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const set = (key: keyof SpaceIdentity, value: string | string[] | null): void =>
    setDraft((current) => ({ ...current, [key]: value }))
  const inherited = (key: keyof SpaceIdentity): string => {
    const value = space.identity[key]
    if (Array.isArray(value))
      return (
        value.map((id) => state.aiAccounts.find((a) => a.id === id)?.label ?? id).join(', ') ||
        t('identity.default')
      )
    if (key === 'grokAccountId')
      return state.aiAccounts.find((a) => a.id === value)?.label ?? t('identity.grokNone')
    if (key === 'githubAccountId')
      return state.githubAccounts.find((a) => a.id === value)?.login ?? t('identity.default')
    return value || t('identity.unset')
  }
  const save = async (event: FormEvent): Promise<void> => {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    setError(null)
    try {
      const updated = await window.moly.updateProjectOverrides(project.id, draft)
      const saved = updated.projects.find(({ id }) => id === project.id)
      if (saved) setDraft(setOverrides(saved.overrides))
    } catch (failure) {
      setError(errorMessage(failure))
    } finally {
      setBusy(false)
    }
  }
  return (
    <Section title={t('identity.title')}>
      <form onSubmit={(event) => void save(event)} className="grid w-full gap-3">
        <fieldset
          disabled={busy}
          className="grid grid-cols-[120px_minmax(0,1fr)] items-center gap-x-3 gap-y-4"
        >
          {IDENTITY_FIELDS.map((key) => {
            const value = draft[key]
            const isList = key === 'claudeAccountIds' || key === 'codexAccountIds'
            const active = value !== undefined
            const label = t(`identity.${key}`)
            const ids = Array.isArray(value) ? value : []
            const vendor = key === 'claudeAccountIds' ? 'claude' : 'codex'
            return (
              <Fragment key={key}>
                <span className={`text-xs text-muted ${isList ? 'self-start leading-9' : ''}`}>
                  {label}
                </span>
                <div className="grid gap-2">
                  <select
                    className="input w-auto justify-self-start"
                    aria-label={t('identity.source', { field: label })}
                    value={active ? 'value' : 'inherit'}
                    onChange={(event) => {
                      if (event.target.value === 'inherit')
                        setDraft((current) => {
                          const next = { ...current }
                          delete next[key]
                          return next
                        })
                      else
                        set(
                          key,
                          isSingleAccount(key)
                            ? (space.identity[key] ??
                                singleAccountOptions(state, key)[0]?.[0] ??
                                null)
                            : (space.identity[key] ?? null)
                        )
                    }}
                  >
                    <option value="inherit">
                      {t('identity.inherit', { value: inherited(key) })}
                    </option>
                    <option value="value">{t('identity.override')}</option>
                  </select>
                  {active &&
                    (isList ? (
                      <div className="grid gap-2">
                        {ids.length > 0 && (
                          <ol>
                            {ids.map((id, index) => {
                              const account = state.aiAccounts.find((a) => a.id === id)
                              const name = account?.label ?? id
                              return (
                                <li
                                  key={id}
                                  className="flex min-h-9 items-center gap-2 border-b border-line last:border-b-0"
                                >
                                  <AgentLogo agent={vendor} title={null} decorative />
                                  <span className="font-medium">{name}</span>
                                  <span className="text-[11px] text-muted">
                                    {t(index === 0 ? 'identity.primary' : 'identity.alternate')}
                                  </span>
                                  {account?.email && (
                                    <span className="text-xs text-muted">{account.email}</span>
                                  )}
                                  <div className="ml-auto flex gap-2">
                                    <button
                                      type="button"
                                      className="icon-btn"
                                      disabled={index === 0}
                                      aria-label={t('identity.up', { name })}
                                      onClick={() => {
                                        const next = [...ids]
                                        next.splice(index, 1)
                                        next.splice(index - 1, 0, id)
                                        set(key, next)
                                      }}
                                    >
                                      <ArrowUp size={14} />
                                    </button>
                                    <button
                                      type="button"
                                      className="icon-btn"
                                      aria-label={t('identity.remove', { name })}
                                      onClick={() =>
                                        set(
                                          key,
                                          ids.filter((item) => item !== id)
                                        )
                                      }
                                    >
                                      <X size={14} />
                                    </button>
                                  </div>
                                </li>
                              )
                            })}
                          </ol>
                        )}
                        <select
                          className="input w-auto justify-self-start"
                          aria-label={label}
                          value=""
                          onChange={(event) => {
                            if (event.target.value) set(key, [...ids, event.target.value])
                          }}
                        >
                          <option value="">{t('identity.addAccount')}</option>
                          {state.aiAccounts
                            .filter(
                              (account) => account.vendor === vendor && !ids.includes(account.id)
                            )
                            .map((account) => (
                              <option key={account.id} value={account.id}>
                                {account.label}
                              </option>
                            ))}
                        </select>
                      </div>
                    ) : isSingleAccount(key) ? (
                      <div className="flex items-center gap-2">
                        {key === 'grokAccountId' && value && (
                          <AgentLogo agent="grok" title={null} decorative />
                        )}
                        <select
                          className="input w-auto justify-self-start"
                          aria-label={label}
                          value={typeof value === 'string' ? value : ''}
                          onChange={(event) => set(key, event.target.value || null)}
                        >
                          {singleAccountOptions(state, key).map(([id, name]) => (
                            <option key={id} value={id}>
                              {name}
                            </option>
                          ))}
                        </select>
                      </div>
                    ) : (
                      <div className="flex items-center gap-2">
                        <input
                          aria-label={label}
                          className={
                            key === 'sshKeyPath' ? 'input num flex-1 text-xs' : 'input flex-1'
                          }
                          placeholder={
                            key === 'sshKeyPath' ? t('identity.sshPlaceholder') : undefined
                          }
                          value={typeof value === 'string' ? value : ''}
                          onChange={(event) => set(key, event.target.value || null)}
                        />
                        {key === 'sshKeyPath' && (
                          <button
                            type="button"
                            className="btn"
                            onClick={() => {
                              void window.moly
                                .pickSshKey()
                                .then((path) => {
                                  if (path) set(key, path)
                                })
                                .catch((error: unknown) => setError(errorMessage(error)))
                            }}
                          >
                            {t('identity.pickKey')}
                          </button>
                        )}
                      </div>
                    ))}
                </div>
              </Fragment>
            )
          })}
          <button className="btn btn-primary col-start-2 justify-self-start">
            {t('identity.save')}
          </button>
          {error && (
            <p role="alert" className="col-start-2 text-st-error">
              {error}
            </p>
          )}
        </fieldset>
      </form>
    </Section>
  )
}
