import type { CheckRow } from '../compare-checks'
import { t } from '../strings/t'
import { ComparePart } from './ComparePart'
import { StatusGlyph } from './StatusGlyph'

export function CompareChecks({
  preset,
  rows,
  notes,
  onRunTests
}: {
  preset: string | null
  rows: CheckRow[]
  notes: string[]
  // Null when a new run would find nothing new.
  onRunTests: (() => void) | null
}): React.JSX.Element {
  return (
    <ComparePart title={t('compare.result.checks')} note={preset}>
      {rows.length > 0 && (
        <ul className="grid gap-1.5 text-xs">
          {rows.map(({ name, glyph, told }) => (
            <li key={name} className="flex items-center gap-2">
              <StatusGlyph state={glyph} />
              <span className="min-w-0 truncate">{name}</span>
              <span className="ml-auto text-right text-muted">{told}</span>
            </li>
          ))}
        </ul>
      )}
      {notes.map((note) => (
        <p key={note} className="mt-1 text-xs text-muted">
          {note}
        </p>
      ))}
      {onRunTests && (
        <button type="button" className="btn mt-2" onClick={onRunTests}>
          {t('compare.result.runTests')}
        </button>
      )}
    </ComparePart>
  )
}
