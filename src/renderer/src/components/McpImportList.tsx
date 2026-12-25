import type { AgentKind } from '../../../shared/types'
import { AgentLogo } from './AgentLogo'
import {
  CircleEqual,
  CirclePlus,
  Globe,
  Info,
  KeyRound,
  Lock,
  SquareTerminal,
  SquareX,
  type LucideIcon
} from 'lucide-react'
import { useId } from 'react'
import type { McpImportRow } from '../../../shared/types'
import {
  importScope,
  missingValues,
  sharesName,
  SOURCE_LABEL,
  type McpImportGroup
} from '../mcp-import-view'
import { listNames, plural, t } from '../strings/t'

// Shape and words carry each state, colour only repeats them.
const STATUS: Record<McpImportRow['status'], { Icon: LucideIcon; tone: string }> = {
  new: { Icon: CirclePlus, tone: 'text-st-done' },
  added: { Icon: CircleEqual, tone: 'text-st-queue' },
  refused: { Icon: SquareX, tone: 'text-st-error' }
}

const SOURCE_AGENT: Record<McpImportGroup['source'], AgentKind> = {
  'claude-user': 'claude',
  'mcp-json': 'claude',
  codex: 'codex'
}

export function Note({ Icon, text }: { Icon: LucideIcon; text: string }): React.JSX.Element {
  return (
    <span className="mt-0.5 flex gap-1.5 text-xs text-fg-2">
      <Icon aria-hidden="true" className="mt-0.5 size-3 shrink-0 text-muted" />
      <span>{text}</span>
    </span>
  )
}

function ImportRow({
  row,
  rows,
  picked,
  disabled,
  onPick
}: {
  row: McpImportRow
  rows: readonly McpImportRow[]
  picked: boolean
  disabled: boolean
  onPick: () => void
}): React.JSX.Element {
  const id = useId()
  const { Icon, tone } = STATUS[row.status]
  const KindIcon = row.transport === 'stdio' ? SquareTerminal : Globe
  const fresh = row.status === 'new'
  const missing = missingValues(row)
  const copied = row.values?.copied ?? []
  const variables = row.values?.variables ?? []
  const scope = importScope(row)
  return (
    <li className="grid grid-cols-[16px_28px_minmax(0,1fr)_auto] items-start gap-x-2.5 px-4 py-2.5">
      {fresh ? (
        <input
          type="checkbox"
          className="mt-1.5 size-4 accent-accent"
          checked={picked}
          disabled={disabled}
          aria-label={t('mcp.import.pick', { name: row.name })}
          aria-describedby={id}
          onChange={onPick}
        />
      ) : (
        <span />
      )}
      <span
        className={`grid size-7 place-items-center rounded-[7px] bg-fill-2 text-fg-2 ${fresh ? '' : 'opacity-70'}`}
      >
        <KindIcon aria-hidden="true" className="size-4" />
      </span>
      <span id={id} className="min-w-0">
        <span className="flex flex-wrap items-center gap-2 font-medium">
          {row.name}
          {fresh && missing.length > 0 && (
            <span className="inline-flex items-center gap-1 rounded border border-dashed border-muted px-1.5 text-[11px] text-fg-2">
              <KeyRound aria-hidden="true" className="size-[11px]" />
              {t('mcp.import.needsValue')}
            </span>
          )}
        </span>
        {(row.detail !== null || scope !== null) && (
          <span className="num block truncate text-xs text-muted">
            {row.detail}
            {scope !== null && (
              <span className="font-sans text-[11px]">
                {row.detail === null ? '' : ' · '}
                {scope}
              </span>
            )}
          </span>
        )}
        {row.reason !== null && <Note Icon={Info} text={row.reason} />}
        {fresh && sharesName(rows, row) && (
          <Note Icon={Info} text={t('mcp.import.sameName', { name: row.name })} />
        )}
        {fresh && copied.length > 0 && (
          <Note Icon={Lock} text={t('mcp.import.copied', { names: listNames(copied) })} />
        )}
        {fresh && missing.length > 0 && (
          <Note
            Icon={KeyRound}
            text={
              variables.length > 0
                ? t('mcp.import.variable', { names: listNames(variables) })
                : t('mcp.import.missing', { names: listNames(missing) })
            }
          />
        )}
      </span>
      <span className="inline-flex items-center gap-1.5 pt-1 text-xs font-medium whitespace-nowrap">
        <Icon aria-hidden="true" className={`size-3.5 ${tone}`} />
        {t(`mcp.import.${row.status}`)}
      </span>
    </li>
  )
}

export function ImportGroup({
  group,
  rows,
  picked,
  disabled,
  onPick
}: {
  group: McpImportGroup
  rows: readonly McpImportRow[]
  picked: ReadonlySet<string>
  disabled: boolean
  onPick: (key: string) => void
}): React.JSX.Element {
  const headingId = useId()
  return (
    <section aria-labelledby={headingId}>
      <h3 className="sticky top-0 z-[1] flex h-[34px] items-center gap-2 border-b border-line bg-bg px-4 text-xs font-normal">
        <AgentLogo agent={SOURCE_AGENT[group.source]} title={null} decorative />
        <span id={headingId} className="num min-w-0 truncate font-semibold">
          {group.file}
        </span>
        <span className="shrink-0 text-muted">{t(SOURCE_LABEL[group.source])}</span>
        <span className="ml-auto shrink-0 text-[11px] text-muted">
          {plural('mcp.import.serverCount', group.rows.length)}
        </span>
      </h3>
      <ul className="divide-y divide-line">
        {group.rows.map((row) => (
          <ImportRow
            key={row.key}
            row={row}
            rows={rows}
            picked={picked.has(row.key)}
            disabled={disabled}
            onPick={() => onPick(row.key)}
          />
        ))}
      </ul>
    </section>
  )
}
