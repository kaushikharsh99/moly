import { useState } from 'react'
import { File } from 'lucide-react'
import type { MemberChanges } from '../../../shared/comparison'
import { plural, t } from '../strings/t'
import { ComparePart } from './ComparePart'

const FIRST = 8

export function CompareFiles({
  changes: { files, total, uncommitted }
}: {
  changes: MemberChanges
}): React.JSX.Element {
  const [all, setAll] = useState(false)
  const shown = all ? files : files.slice(0, FIRST)
  const unlisted = total.files - files.length
  return (
    <ComparePart
      title={plural('compare.result.files', total.files)}
      note={total.files > 0 && <Delta added={total.added} removed={total.removed} />}
    >
      {total.files === 0 ? (
        <p className="text-muted">{t('compare.result.noFiles')}</p>
      ) : (
        <ul className="grid gap-1 text-xs">
          {shown.map(({ path, added, removed }) => (
            <li key={path} className="flex min-w-0 items-center gap-2">
              <File className="size-3.5 flex-none text-muted" aria-hidden />
              <span className="min-w-0 flex-1 truncate font-mono text-[11.5px]" title={path}>
                {path}
              </span>
              {added === null || removed === null ? (
                <span className="text-muted">{t('compare.result.binary')}</span>
              ) : (
                <Delta added={added} removed={removed} />
              )}
            </li>
          ))}
        </ul>
      )}
      {shown.length < files.length ? (
        <button type="button" className="btn btn-ghost mt-1" onClick={() => setAll(true)}>
          {plural('compare.result.moreFiles', total.files - shown.length)}
        </button>
      ) : (
        unlisted > 0 && (
          <p className="mt-1 text-xs text-muted">{plural('compare.result.unlisted', unlisted)}</p>
        )
      )}
      {uncommitted > 0 && (
        <p className="mt-1.5 text-xs text-[var(--st-wait-ink)]">
          {plural('compare.result.uncommitted', uncommitted)}
        </p>
      )}
    </ComparePart>
  )
}

function Delta({ added, removed }: { added: number; removed: number }): React.JSX.Element {
  const plus = `+${added}`
  const minus = `−${removed}`
  return (
    <span className="num flex flex-none gap-1.5 text-[11px] font-normal">
      {(added > 0 || removed === 0) && <span className="text-st-done">{plus}</span>}
      {removed > 0 && <span className="text-st-error">{minus}</span>}
    </span>
  )
}
