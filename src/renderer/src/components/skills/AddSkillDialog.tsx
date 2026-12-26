import { useState } from 'react'
import { Archive, Folder, GitBranch, type LucideIcon } from 'lucide-react'
import type { Platform } from '../../../../shared/platform'
import type {
  SkillCandidate,
  SkillImportInput,
  SkillSourcePick,
  SkillsSnapshot
} from '../../../../shared/types'
import { failure } from '../../format'
import { currentPlatform } from '../../platform'
import { plural, t } from '../../strings/t'
import { ErrorBanner } from '../ErrorBanner'
import { detectSource } from './source-kind'
import { placeable, scopeKey } from './view-model'
import { useModal } from './hooks'

const KIND = {
  git: [GitBranch, 'skills.sourceGit'],
  folder: [Folder, 'skills.sourceFolder'],
  zip: [Archive, 'skills.sourceZip']
} as const satisfies Record<SkillImportInput['kind'], readonly [LucideIcon, string]>

const PICKS = {
  mac: [['any', Folder, 'skills.choose']],
  windows: [
    ['folder', Folder, 'skills.chooseFolder'],
    ['zip', Archive, 'skills.chooseZip']
  ]
} as const satisfies Record<Platform, readonly (readonly [SkillSourcePick, LucideIcon, string])[]>

export function AddSkillDialog({
  data,
  close,
  added
}: {
  data: SkillsSnapshot
  close: () => void
  added: (skipped: string[]) => void
}): React.JSX.Element {
  const [location, setLocation] = useState('')
  const [found, setFound] = useState<SkillCandidate[] | null>(null)
  const [selected, setSelected] = useState<string[]>([])
  const scopes = data.scopes.filter(placeable)
  const [scopeId, setScopeId] = useState(scopes[0] ? scopeKey(scopes[0].scope) : '')
  const [busy, setBusy] = useState<'finding' | 'adding' | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [dragging, setDragging] = useState(false)
  const modal = useModal(close, busy !== null)
  const scope = scopes.find((scope) => scopeKey(scope.scope) === scopeId)
  const platform = currentPlatform()
  const kind = detectSource(location, platform)
  const source = location.trim()
  const [KindIcon, kindLabel] = kind ? KIND[kind] : ([null, 'skills.sourceUnknown'] as const)
  const importError = (error: unknown): string =>
    failure(error, t('skills.importFailed', { source, reason: t('skills.importUnknown') }))
  function fill(value: string): void {
    setLocation(value)
    setFound(null)
    setError(null)
  }
  async function choose(pick: SkillSourcePick): Promise<void> {
    if (busy) return
    try {
      const picked = await window.moly.pickSkillSource(pick)
      if (picked !== null) fill(picked)
    } catch (error) {
      setError(failure(error, t('skills.importUnknown')))
    }
  }
  async function find(): Promise<void> {
    if (busy || !kind) return
    setBusy('finding')
    try {
      setError(null)
      setFound(null)
      const result = await window.moly.inspectSkillSource({ kind, location: source })
      setFound(result)
      setSelected(result.filter((skill) => !skill.exists).map((skill) => skill.name))
    } catch (error) {
      setError(importError(error))
    } finally {
      setBusy(null)
    }
  }
  async function add(): Promise<void> {
    if (busy || !selected.length || !kind) return
    setBusy('adding')
    setError(null)
    try {
      const targets = scope?.targets.map((target) => target.id) ?? []
      const result = await window.moly.addSkills({ kind, location: source }, selected, targets)
      added(result.skipped)
    } catch (error) {
      setError(importError(error))
    } finally {
      setBusy(null)
    }
  }
  return (
    <dialog
      {...modal}
      className="skills-decision skills-add"
      aria-labelledby="add-skill-title"
      onDragOver={(event) => {
        if (!event.dataTransfer.types.includes('Files')) return
        event.preventDefault()
        setDragging(true)
      }}
      onDragLeave={(event) => {
        if (!(
          event.relatedTarget instanceof Node && event.currentTarget.contains(event.relatedTarget)
        ))
          setDragging(false)
      }}
      onDrop={(event) => {
        if (!event.dataTransfer.types.includes('Files')) return
        event.preventDefault()
        setDragging(false)
        const file = event.dataTransfer.files[0]
        if (file && !busy) fill(window.moly.droppedPath(file))
      }}
    >
      <h2 id="add-skill-title">{t('skills.add')}</h2>
      <div className="skills-add-body">
        <div className={`skills-add-source ${dragging ? 'dragging' : ''}`}>
          <input
            className="input mono"
            autoFocus
            aria-label={t('skills.sourcePlaceholder')}
            placeholder={t('skills.sourcePlaceholder')}
            value={location}
            disabled={!!busy}
            onChange={(event) => fill(event.target.value)}
          />
          <div className="skills-add-kind">
            <span className="skills-add-hint">
              {KindIcon && <KindIcon aria-hidden="true" />}
              {t(kindLabel)}
            </span>
            <div className="flex flex-none gap-2">
              {PICKS[platform].map(([pick, PickIcon, label]) => (
                <button
                  key={pick}
                  type="button"
                  className="btn"
                  disabled={!!busy}
                  onClick={() => void choose(pick)}
                >
                  <PickIcon aria-hidden="true" />
                  {t(label)}
                </button>
              ))}
            </div>
          </div>
        </div>
        {busy && (
          <p className="skills-note" role="status">
            {t(busy === 'finding' ? 'skills.finding' : 'skills.adding')}
          </p>
        )}
        {error && <ErrorBanner message={error} />}
        {found && (
          <>
            <p className="skills-found-count">{plural('skills.found', found.length)}</p>
            <div className="skills-found">
              {found.map((skill) => (
                <label className="skills-found-row" key={skill.name}>
                  <input
                    type="checkbox"
                    disabled={skill.exists || !!busy}
                    checked={selected.includes(skill.name)}
                    onChange={() =>
                      setSelected((current) =>
                        current.includes(skill.name)
                          ? current.filter((name) => name !== skill.name)
                          : [...current, skill.name]
                      )
                    }
                  />
                  <span className="skills-found-meta">
                    <strong>{skill.name}</strong>
                    {skill.exists && (
                      <span className="skills-add-existing">{t('skills.alreadyInLibrary')}</span>
                    )}
                    <span>{skill.description}</span>
                  </span>
                  <span className="mono skills-add-path">{skill.path}</span>
                </label>
              ))}
            </div>
            <div className="skills-add-placement">
              <label className="field">
                {t('skills.turnOnIn')}
                <select
                  className="input"
                  value={scopeId}
                  disabled={busy !== null}
                  onChange={(event) => setScopeId(event.target.value)}
                >
                  {scopes.map((entry) => (
                    <option key={scopeKey(entry.scope)} value={scopeKey(entry.scope)}>
                      {entry.label}
                    </option>
                  ))}
                  <option value="">{t('skills.nowhere')}</option>
                </select>
                <span className="skills-add-hint">{t('skills.turnOnNote')}</span>
              </label>
            </div>
          </>
        )}
      </div>
      <footer>
        <button type="button" className="btn btn-lg" disabled={!!busy} onClick={close}>
          {t('common.cancel')}
        </button>
        {found ? (
          <button
            type="button"
            className="btn btn-lg btn-primary"
            disabled={!!busy || !selected.length}
            onClick={() => void add()}
          >
            {plural('skills.addCount', selected.length)}
          </button>
        ) : (
          <button
            type="button"
            className="btn btn-lg btn-primary"
            disabled={!!busy || !kind}
            onClick={() => void find()}
          >
            {t('skills.find')}
          </button>
        )}
      </footer>
    </dialog>
  )
}
