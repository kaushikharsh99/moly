import { crossfade } from '../../page-transition'
import {
  ArrowLeft,
  Bookmark,
  Bot,
  Check,
  Cloud,
  FileCog,
  Layers,
  LayoutGrid,
  List,
  ListChecks,
  Plus,
  RefreshCw,
  Sparkles,
  type LucideIcon
} from 'lucide-react'
import type { ReactNode } from 'react'
import { flowsOfKind } from '../../../../shared/skill-flows'
import {
  SKILL_FLOW_KINDS,
  type SkillFlow,
  type SkillPack,
  type SkillPreset,
  type SkillUsage
} from '../../../../shared/types'
import { presetGroupId } from '../../review-presets'
import { tokensLabel } from '../../format'
import { closeSettings, openSkillsPage, useMoly, type SkillsPage } from '../../store'
import { plural, t, type StringKey } from '../../strings/t'
import {
  fixedIn,
  packCalls,
  packCheck,
  packColor,
  packTick,
  projectLayers,
  usedCount,
  type Fixed,
  type PlaceChange,
  type PlaceRow,
  type PlaceWorld
} from './places'
import { PlaceGlyph } from './PlaceGlyph'
import { SidebarFoot } from '../SidebarFoot'
import { presetTotal } from './view-model'

const CHECKED = { on: 'true', mixed: 'mixed', off: 'false' } as const

const FIXED_PACK: Record<Fixed, StringKey> = {
  plugin: 'skills.pluginPerSpace',
  space: 'skills.fromSpace',
  unmanaged: 'skills.foreign'
}

export function SkillsSidebar({
  world,
  rows,
  busy,
  tickPack,
  openPack,
  presets,
  flows,
  usage,
  tidyCount,
  updateCount,
  addSkill,
  newPreset
}: {
  world: PlaceWorld | null
  rows: PlaceRow[]
  busy: boolean
  tickPack: (row: PlaceRow, pack: SkillPack, change: PlaceChange) => void
  openPack: (pack: SkillPack) => void
  presets: SkillPreset[]
  flows: SkillFlow[]
  usage: SkillUsage | null
  tidyCount: number
  updateCount: number
  addSkill: (() => void) | null
  newPreset: () => void
}): React.JSX.Element {
  const page = useMoly((store) => store.skillsPage)
  const state = useMoly((store) => store.state)
  const place = rows.find((row) => row.key === page)
  const widest = Math.max(1, ...rows.map((row) => row.tokens))
  function pageRow(
    value: SkillsPage,
    Icon: LucideIcon,
    label: string,
    count?: number | false
  ): ReactNode {
    const selected = page === value
    return (
      <button
        key={value}
        type="button"
        className={`side-row row ${selected ? 'is-selected' : ''}`}
        aria-label={label}
        aria-current={selected ? 'page' : undefined}
        onClick={() => crossfade(() => openSkillsPage(value))}
      >
        <Icon />
        <span className="min-w-0 truncate" title={label}>
          {label}
        </span>
        {typeof count === 'number' && (
          <span className="num ml-auto shrink-0 text-muted">{count}</span>
        )}
      </button>
    )
  }
  return (
    <nav aria-label={t('skills.sidebar')} className="side-panel flex min-h-0 min-w-0 flex-col">
      <div className="side-panel-head">
        <button
          type="button"
          className="icon-btn"
          aria-label={t('settings.back')}
          title={t('settings.back')}
          onClick={() => crossfade(closeSettings)}
        >
          <ArrowLeft />
        </button>
        <b>{t('config.title')}</b>
      </div>
      {pageRow('overview', LayoutGrid, t('skills.overview'))}
      {pageRow('tidy', Sparkles, t('skills.tidyUp'), tidyCount > 0 && tidyCount)}
      {pageRow('library', Layers, t('skills.library'), world?.skills.length ?? 0)}
      {pageRow('updates', RefreshCw, t('skills.updates'), updateCount > 0 && updateCount)}
      <div className="min-h-0 flex-1 overflow-auto pb-2">
        <h2 className="side-panel-label">{t('skills.where')}</h2>
        {rows.map((row) => (
          <PlaceButton key={row.key} row={row} selected={row === place} widest={widest} />
        ))}
        {world && place && (
          <>
            <h2 className="side-panel-label">
              {t(place.scope.scope.kind === 'project' ? 'skills.addedIn' : 'skills.packsIn', {
                place: place.scope.label
              })}
            </h2>
            <PackList
              world={world}
              row={place}
              usage={usage}
              busy={busy}
              tick={(pack, change) => tickPack(place, pack, change)}
              open={openPack}
            />
          </>
        )}
        <SectionLabel label={t('presets.title')} add={t('presets.new')} onAdd={newPreset} />
        {presets.map((preset) =>
          pageRow(
            `preset:${preset.id}`,
            Bookmark,
            preset.name,
            presetTotal(preset, world?.skills ?? [])
          )
        )}
        {pageRow('flows', ListChecks, t('skillFlows.title'))}
        {SKILL_FLOW_KINDS.map((kind) => (
          <button
            key={kind}
            type="button"
            className="side-row row pl-9"
            aria-label={t(`skillFlows.sidebar.${kind}`)}
            title={t(`skillFlows.sidebar.${kind}`)}
            onClick={() => openSkillsPage('flows', presetGroupId(kind))}
          >
            <span className="min-w-0 truncate">{t(`skillFlows.sidebar.${kind}`)}</span>
            <span className="num ml-auto shrink-0 text-muted">
              {flowsOfKind(flows, kind).length}
            </span>
          </button>
        ))}
      </div>
      <div className="skills-sidebar-tools">
        {pageRow('activity', List, t('skills.activity'))}
        {pageRow('backup', Cloud, t('skillBackup.title'))}
        {pageRow('agents', Bot, t('skillAccess.title'))}
        {pageRow('config', FileCog, t('skills.agentConfig'))}
      </div>
      <div className="skills-sidebar-foot">
        <button type="button" className="btn" disabled={!addSkill} onClick={addSkill ?? undefined}>
          <Plus aria-hidden="true" />
          {t('skills.add')}
        </button>
      </div>
      {state && <SidebarFoot state={state} />}
    </nav>
  )
}

function SectionLabel({
  label,
  add,
  onAdd
}: {
  label: string
  add: string
  onAdd: () => void
}): React.JSX.Element {
  return (
    <div className="mx-4 mt-3.5 mb-1 flex items-center justify-between">
      <h2 className="text-[11px] font-semibold text-muted">{label}</h2>
      <button type="button" className="icon-btn sm" aria-label={add} title={add} onClick={onAdd}>
        <Plus aria-hidden="true" />
      </button>
    </div>
  )
}

function PlaceButton({
  row,
  selected,
  widest
}: {
  row: PlaceRow
  selected: boolean
  widest: number
}): React.JSX.Element {
  return (
    <button
      type="button"
      className={`skills-place ${row.nested ? 'is-nested' : ''} ${selected ? 'is-selected' : ''}`}
      aria-label={row.scope.label}
      aria-current={selected ? 'page' : undefined}
      title={plural('skills.placeCost', row.count, { tokens: tokensLabel(row.tokens) })}
      onClick={() => openSkillsPage(row.key)}
    >
      <PlaceGlyph scope={row.scope} />
      <span className="skills-place-name">
        {row.scope.label}
        {row.follows && <em>{t('skills.followsAll')}</em>}
        {row.own && <em>{t('skills.ownSkills')}</em>}
      </span>
      <span className="num text-muted">{row.count}</span>
      <span className="skills-budget" aria-hidden="true">
        <span style={{ width: `${(100 * row.tokens) / widest}%` }} />
      </span>
    </button>
  )
}

function PackList({
  world,
  row,
  usage,
  busy,
  tick,
  open
}: {
  world: PlaceWorld
  row: PlaceRow
  usage: SkillUsage | null
  busy: boolean
  tick: (pack: SkillPack, change: PlaceChange) => void
  open: (pack: SkillPack) => void
}): React.JSX.Element {
  const packs = world.packs
    .map((pack) => ({ pack, calls: packCalls(pack, usage) }))
    .sort((a, b) => b.calls - a.calls || a.pack.name.localeCompare(b.pack.name))
  const fixed = fixedIn(world, row.scope)
  const layers = projectLayers(world, row)
  return (
    <ul className="skills-packlist">
      {packs.map(({ pack }) => {
        const layer = layers?.packs.get(pack.id)
        const locked = layers !== null && layer?.full === true
        const check = layer ? (locked || layer.added > 0 ? 'on' : 'off') : packCheck(pack, row.on)
        const used = usedCount(pack, usage)
        const change = packTick(row, pack, fixed)
        return (
          <li key={pack.id} className="skills-pack">
            <button
              type="button"
              role="checkbox"
              aria-checked={CHECKED[check]}
              aria-label={pack.name}
              title={
                locked
                  ? t('skills.comesFrom', { space: layers.space.label })
                  : 'fixed' in change
                    ? t(FIXED_PACK[change.fixed])
                    : undefined
              }
              disabled={locked || busy || 'fixed' in change}
              className={`skills-check is-${locked ? 'lock' : check}`}
              onClick={() => {
                if (!('fixed' in change)) tick(pack, change)
              }}
            >
              {check === 'on' && <Check aria-hidden="true" />}
              {check === 'mixed' && <i />}
            </button>
            <span className="skills-swatch" style={{ background: packColor(world.packs, pack) }} />
            <button type="button" className="truncate text-left" onClick={() => open(pack)}>
              {pack.name}
            </button>
            {layer ? (
              <span className="num text-muted">
                {layer.full
                  ? t('skills.fixedWord.space')
                  : layer.added > 0 && t('skills.packAdded', { count: layer.added })}
              </span>
            ) : (
              <span
                className={`num ${used > 0 ? '' : 'text-faint'}`}
                title={t('skills.packUse', { used, count: pack.skills.length })}
              >
                {t('skills.packUsed', { used, count: pack.skills.length })}
              </span>
            )}
          </li>
        )
      })}
    </ul>
  )
}
