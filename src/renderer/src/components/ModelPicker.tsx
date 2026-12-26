import type { SessionConfigOption } from '@agentclientprotocol/sdk'
import { Check, ChevronDown, Search } from 'lucide-react'
import { useId, useState } from 'react'
import type { AgentKind } from '../../../shared/types'
import {
  concreteChoices,
  FAST_OPTION,
  pickerLabel,
  selectByCategory,
  selectById,
  selectedName,
  type SelectOption
} from '../../../shared/config-options'
import { usePopover } from '../hooks'
import { run } from '../store'
import { t } from '../strings/t'
import { AgentLogo } from './AgentLogo'

interface ModelPickerProps {
  sessionId: string
  agent: AgentKind
  options: SessionConfigOption[]
  effortName: string | null
  modelName: string | null
}

export function ModelPicker({
  sessionId,
  agent,
  options,
  modelName,
  effortName: savedEffortName
}: ModelPickerProps): React.JSX.Element {
  const { open, setOpen, ref } = usePopover<HTMLDivElement>()
  const [query, setQuery] = useState('')
  const model = selectByCategory(options, 'model')
  const effort = selectByCategory(options, 'thought_level')
  const fast = selectById(options, FAST_OPTION)
  const { name, effortName } = pickerLabel(model, effort, modelName, savedEffortName)
  // Moly reads only Claude's `fast` option, so its absence says nothing about other agents' models.
  // `||`: a default model's description can be empty.
  const modelNameWithoutFast =
    !fast && agent === 'claude' && model ? name || selectedName(model) : null
  const reasonId = useId()
  const set = (option: SelectOption, value: string): void =>
    run(window.moly.setOption(sessionId, option.id, value), sessionId)
  const matches = model
    ? concreteChoices(model).filter((choice) =>
        `${choice.name} ${choice.description ?? ''}`.toLowerCase().includes(query.toLowerCase())
      )
    : []

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        className="ml-1 inline-flex h-[26px] items-center gap-1.5 rounded-md pr-1.5 pl-1 text-xs text-muted hover:bg-fill hover:text-fg disabled:pointer-events-none"
        aria-label={t('model.label')}
        aria-expanded={open}
        disabled={!model && !effort}
        onClick={() => {
          if (!open) setQuery('')
          setOpen(!open)
        }}
      >
        <AgentLogo agent={agent} />
        {(name || effortName) && (
          <span>
            {name}
            {name && effortName && <span className="sep">{'·'}</span>}
            {effortName}
          </span>
        )}
        {(model || effort) && <ChevronDown className="lucide size-3.5" />}
      </button>
      {open && (
        <div
          role="dialog"
          aria-label={t('model.label')}
          className="pop bottom-full left-0 mb-1 w-[340px] p-0"
        >
          {model && (
            <>
              <label className="flex h-10 items-center gap-2 border-b border-line px-3 text-muted">
                <Search className="lucide size-3.5" />
                <input
                  type="search"
                  autoFocus
                  aria-label={t('model.search')}
                  placeholder={t('model.search')}
                  className="min-w-0 flex-1 bg-transparent text-[13px] text-fg outline-none"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                />
              </label>
              <ul className="max-h-[min(320px,50vh)] overflow-auto p-1">
                {matches.length === 0 && (
                  <li className="px-2 py-1.5 text-xs text-muted">{t('model.noMatch')}</li>
                )}
                {matches.map((choice) => (
                  <li key={choice.value}>
                    <button
                      type="button"
                      className="menu-item items-start"
                      aria-pressed={choice.value === model.currentValue}
                      onClick={() => {
                        set(model, choice.value)
                        setOpen(false)
                      }}
                    >
                      <Check
                        className={`lucide mt-0.5 ${choice.value === model.currentValue ? '' : 'invisible'}`}
                      />
                      <span className="min-w-0">
                        <b className="block font-medium">{choice.name}</b>
                        {choice.description && (
                          <small className="block text-[11px] leading-[15px] text-muted">
                            {choice.description}
                          </small>
                        )}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
          {(effort || fast || modelNameWithoutFast) && (
            <div className="border-t border-line px-3 pt-1 pb-0.5 first:border-t-0">
              {effort && (
                <div className="flex min-h-9 flex-wrap items-center gap-x-2 gap-y-1 py-1 text-xs text-muted">
                  <span>{t('model.effort')}</span>
                  <div
                    className="seg h-auto max-w-full grow flex-wrap"
                    role="group"
                    aria-label={t('model.effort')}
                  >
                    {concreteChoices(effort).map((choice) => (
                      <button
                        key={choice.value}
                        type="button"
                        className="grow px-1"
                        aria-pressed={choice.value === effort.currentValue}
                        onClick={() => set(effort, choice.value)}
                      >
                        {choice.name}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              {(fast || modelNameWithoutFast) && (
                <div className="flex min-h-9 items-center justify-between gap-3 py-1 text-xs text-muted">
                  <span className="min-w-0 break-words">
                    {t('model.fast')}
                    {modelNameWithoutFast && (
                      <small id={reasonId} className="block text-[11px] leading-[15px]">
                        {t('model.fastUnavailable', { model: modelNameWithoutFast })}
                      </small>
                    )}
                  </span>
                  <button
                    type="button"
                    role="switch"
                    aria-label={t('model.fast')}
                    aria-describedby={modelNameWithoutFast ? reasonId : undefined}
                    aria-checked={fast?.currentValue === 'on'}
                    className="toggle"
                    disabled={!fast}
                    onClick={() => fast && set(fast, fast.currentValue === 'on' ? 'off' : 'on')}
                  />
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
