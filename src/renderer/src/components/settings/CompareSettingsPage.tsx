import { MIN_COMPARED } from '../../../../shared/comparison'
import { ACCOUNT_LIMITS } from '../../../../shared/comparison-limit'
import { flowsOfKind } from '../../../../shared/skill-flows'
import {
  AGENT_KINDS,
  type AgentKind,
  type AppState,
  type CompareSettings,
  type SkillFlow
} from '../../../../shared/types'
import type { Choice } from '../../choice'
import { agentName } from '../../format'
import { boardAccounts } from '../../limits'
import { accountLoginBusy, openSettings, openSkillsPage, run, useMoly } from '../../store'
import { t } from '../../strings/t'
import { AccountRows } from '../AccountRows'
import { AgentLogo } from '../AgentLogo'
import { CheckMark } from '../CheckMark'
import { ChoiceMenu } from '../ChoiceMenu'
import { FlowWarning } from '../FlowWarning'
import { Page } from '../Page'
import { Row, RowGroup } from '../SettingRows'
import { useLoaded } from '../skills/hooks'

const save = (compare: Partial<CompareSettings>): void =>
  run(window.moly.updateSettings({ compare }))

export function CompareSettingsPage({ state }: { state: AppState }): React.JSX.Element {
  const { compare } = state.settings
  const limits = useMoly((store) => store.limits)
  const busy = accountLoginBusy(useMoly((store) => store.accountLogin))
  const vendors = new Set(boardAccounts(state, limits).map(({ vendor }) => vendor))
  const loaded = useLoaded(() => window.moly.readSkills(), [], 'skillFlows.loadFailed')
  const flows = loaded.value && flowsOfKind(loaded.value.skillFlows, 'code')
  return (
    <Page title={t('compare.settings.title')}>
      <RowGroup lead={t('compare.settings.lead')}>
        <DefaultAgents
          agents={compare.agents}
          without={compare.agents.filter((agent) => !vendors.has(agent))}
        />
      </RowGroup>
      <RowGroup title={t('compare.settings.checks')}>
        <Row
          name={t('compare.settings.needsPreset')}
          line={
            <>
              {t('compare.settings.needsPresetLine')}
              {flows?.length === 0 && (
                <span role="status" className="block text-[var(--st-wait-ink)]">
                  {t('compare.settings.noPresets')}
                </span>
              )}
            </>
          }
        >
          <button
            type="button"
            role="switch"
            className="toggle"
            aria-label={t('compare.settings.needsPreset')}
            aria-checked={compare.needsPreset}
            disabled={!compare.needsPreset && !flows?.length}
            onClick={() => save({ needsPreset: !compare.needsPreset })}
          />
        </Row>
        <DefaultPreset id={compare.skillFlowId} flows={flows} error={loaded.error} />
      </RowGroup>
      <RowGroup title={t('compare.settings.usage')}>
        <Row name={t('compare.settings.maxAccounts')} line={t('compare.settings.maxAccountsLine')}>
          <div className="seg" role="group" aria-label={t('compare.settings.maxAccounts')}>
            {ACCOUNT_LIMITS.map((maxAccounts) => (
              <button
                key={maxAccounts}
                type="button"
                aria-pressed={compare.maxAccounts === maxAccounts}
                onClick={() => save({ maxAccounts })}
              >
                {maxAccounts}
              </button>
            ))}
          </div>
        </Row>
        <section aria-label={t('compare.settings.accounts')} className="px-3.5 py-2.5 text-[13px]">
          <h3 className="mb-2 font-medium">{t('compare.settings.accounts')}</h3>
          {vendors.size > 0 ? (
            <AccountRows state={state} busy={busy} />
          ) : (
            <p className="text-xs text-muted">{t('compare.settings.noAccounts')}</p>
          )}
        </section>
      </RowGroup>
    </Page>
  )
}

function DefaultAgents({
  agents,
  without
}: {
  agents: readonly AgentKind[]
  // Those of them with no account left.
  without: readonly AgentKind[]
}): React.JSX.Element {
  const toggled = (agent: AgentKind): AgentKind[] =>
    AGENT_KINDS.filter((kind) => agents.includes(kind) !== (kind === agent))
  return (
    <Row
      name={t('compare.settings.agents')}
      line={
        <>
          {t('compare.settings.agentsLine')}
          {without.map((agent) => (
            <span key={agent} role="status" className="block text-[var(--st-wait-ink)]">
              {t('compare.settings.noAccount', { agent: agentName(agent) })}
            </span>
          ))}
        </>
      }
    >
      <div role="group" aria-label={t('compare.settings.agents')} className="flex gap-1.5">
        {AGENT_KINDS.map((agent) => {
          const on = agents.includes(agent)
          return (
            <button
              key={agent}
              type="button"
              role="checkbox"
              aria-checked={on}
              disabled={on && agents.length === MIN_COMPARED}
              className={`flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs ${on ? 'border-accent bg-sel' : 'border-line-strong'}`}
              onClick={() => save({ agents: toggled(agent) })}
            >
              <AgentLogo agent={agent} decorative />
              {agentName(agent)}
              <CheckMark checked={on} />
            </button>
          )
        })}
      </div>
    </Row>
  )
}

function DefaultPreset({
  id,
  flows,
  error
}: {
  id: string | null
  // Null until they are read.
  flows: SkillFlow[] | null
  error: string | null
}): React.JSX.Element {
  const gone = flows !== null && id !== null && !flows.some((flow) => flow.id === id)
  const choices: Choice<string | null>[] = [
    { value: null, label: t('skillFlows.none'), line: null },
    ...(flows ?? []).map(({ id, name, skills }) => ({
      value: id,
      label: name,
      line: skills.join(' → ')
    }))
  ]
  return (
    <Row
      name={t('compare.settings.preset')}
      line={
        <>
          {t('compare.settings.presetLine')}
          <FlowWarning text={error ?? (gone ? t('compare.settings.presetGone') : null)} />
        </>
      }
    >
      <ChoiceMenu
        label={t('compare.settings.preset')}
        choices={choices}
        value={gone ? null : id}
        disabled={!flows}
        onChoose={(skillFlowId) => save({ skillFlowId })}
      />
      <button
        type="button"
        className="btn btn-ghost"
        onClick={() => {
          openSkillsPage('flows')
          openSettings('config')
        }}
      >
        {t('compare.settings.editPresets')}
      </button>
    </Row>
  )
}
