import { FileSearch, Info, KeyRound, Lock, ShieldCheck, X } from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'
import { byId } from '../../../shared/by-id'
import { sidebarItems } from '../../../shared/sidebar-order'
import type { AppState, McpImportScan } from '../../../shared/types'
import { errorMessage } from '../format'
import {
  firstNewKeys,
  importCounts,
  importedServers,
  importGroups,
  missingValues,
  needsAuthorization,
  togglePick,
  type McpImportedServer
} from '../mcp-import-view'
import { useMoly } from '../store'
import { listNames, plural, t } from '../strings/t'
import { ImportGroup, Note } from './McpImportList'
import { SpaceMark } from './SpaceMark'

export interface McpImported {
  spaceName: string
  servers: McpImportedServer[]
  skipped: { key: string; name: string; reason: string }[]
}

export function McpImport({
  state,
  onImported,
  onClose
}: {
  state: AppState
  onImported: (imported: McpImported) => void
  onClose: () => void
}): React.JSX.Element {
  const ref = useRef<HTMLDialogElement>(null)
  const targetId = useId()
  const selectedSpaceId = useMoly((store) => store.selectedSpaceId)
  const spaces = sidebarItems(state.spaces)
  const [spaceId, setSpaceId] = useState(
    () => spaces.find(({ id }) => id === selectedSpaceId)?.id ?? spaces[0]?.id ?? ''
  )
  const [scan, setScan] = useState<McpImportScan | null>(null)
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set())
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const load = (): void => {
    void window.moly
      .scanMcpImports()
      .then((found) => {
        setScan(found)
        setPicked(new Set(firstNewKeys(found.rows)))
      })
      .catch((failure: unknown) => setError(errorMessage(failure)))
  }
  const rescan = (): void => {
    setScan(null)
    setError(null)
    load()
  }
  useEffect(() => {
    ref.current?.showModal()
    load()
  }, [])

  const rows = scan?.rows ?? []
  const chosen = rows.filter(({ key }) => picked.has(key))
  const fresh = firstNewKeys(rows)
  const counts = importCounts(rows)
  const toFill = chosen.filter((row) => missingValues(row).length > 0)
  const pick = (key: string): void => setPicked(togglePick(rows, picked, key))

  const apply = async (): Promise<void> => {
    if (busy) return
    setBusy(true)
    setError(null)
    const keys = chosen.map(({ key }) => key)
    try {
      const spaceName = byId(state.spaces, spaceId, 'space').name
      const result = await window.moly.importMcpServers(spaceId, keys)
      onImported({
        spaceName,
        servers: importedServers(rows, keys, result),
        skipped: result.skipped.map(({ key, reason }) => ({
          key,
          name: rows.find((row) => row.key === key)?.name ?? key,
          reason
        }))
      })
    } catch (failure) {
      setError(errorMessage(failure))
      setBusy(false)
    }
  }

  return (
    <dialog
      ref={ref}
      onClose={() => {
        if (!busy) onClose()
      }}
      onCancel={(event) => {
        if (busy) event.preventDefault()
      }}
      aria-labelledby={`${targetId}-title`}
      className="m-auto flex max-h-[min(760px,calc(100vh-40px))] w-[700px] max-w-[calc(100vw-40px)] flex-col overflow-hidden rounded-[16px] bg-bg text-[13px] whitespace-normal text-fg shadow-pop backdrop:bg-scrim [&:not([open])]:hidden"
    >
      <header className="flex items-start gap-2.5 px-4 pt-3.5 pb-2.5">
        <div className="flex-1">
          <h2 id={`${targetId}-title`} className="font-semibold">
            {t('mcp.import.title')}
          </h2>
          <p className="text-xs text-muted">{t('mcp.import.subtitle')}</p>
        </div>
        <button
          type="button"
          className="grid size-[26px] place-items-center rounded-md text-muted hover:bg-fill-2 hover:text-fg"
          aria-label={t('common.close')}
          disabled={busy}
          onClick={onClose}
        >
          <X aria-hidden="true" className="size-4" />
        </button>
      </header>
      <div className="grid gap-2 px-4 pb-2.5">
        <div className="flex flex-wrap items-center gap-2 text-[12.5px]">
          <label htmlFor={targetId} className="text-muted">
            {t('mcp.import.target')}
          </label>
          {spaces.some(({ id }) => id === spaceId) && (
            <SpaceMark space={byId(spaces, spaceId, 'space')} />
          )}
          <select
            id={targetId}
            className="input w-auto font-medium"
            value={spaceId}
            disabled={busy}
            onChange={(event) => setSpaceId(event.target.value)}
          >
            {spaces.map((space) => (
              <option key={space.id} value={space.id}>
                {space.name}
              </option>
            ))}
          </select>
          <span className="text-xs text-muted">{t('mcp.import.targetHint')}</span>
        </div>
        <div className="grid gap-0.5 rounded-md bg-well px-2.5 py-2 text-xs text-fg-2">
          <Note Icon={Lock} text={t('mcp.import.keychain')} />
          <Note Icon={ShieldCheck} text={t('mcp.import.untouched')} />
        </div>
      </div>
      {scan === null && error === null && (
        <p role="status" className="border-t border-line px-4 py-8 text-center text-muted">
          {t('mcp.import.scanning')}
        </p>
      )}
      {scan !== null && rows.length === 0 && (
        <div className="grid justify-items-center gap-1.5 border-t border-line px-4 py-8 text-center text-muted">
          <FileSearch aria-hidden="true" className="size-4" />
          <b className="text-fg">{t('mcp.import.empty')}</b>
          <span>{t('mcp.import.emptyHint')}</span>
        </div>
      )}
      {rows.length > 0 && (
        <>
          <div className="flex items-center justify-between px-4 pb-1.5 text-xs text-muted">
            <span>
              {t('mcp.import.summary', {
                found: rows.length,
                fresh: counts.new,
                added: counts.added,
                refused: counts.refused
              })}
            </span>
            {fresh.length > 0 && (
              <button
                type="button"
                className="text-fg-2 underline"
                disabled={busy}
                onClick={() => setPicked(new Set(chosen.length === fresh.length ? [] : fresh))}
              >
                {t(chosen.length === fresh.length ? 'mcp.import.clearAll' : 'mcp.import.selectAll')}
              </button>
            )}
          </div>
          <div className="min-h-0 flex-1 overflow-auto border-t border-line">
            {importGroups(rows).map((group) => (
              <ImportGroup
                key={group.file}
                group={group}
                rows={rows}
                picked={picked}
                disabled={busy}
                onPick={pick}
              />
            ))}
          </div>
        </>
      )}
      <footer className="grid gap-2 border-t border-line px-4 py-2.5">
        {scan?.unreadable.map(({ file, reason }) => (
          <Note key={file} Icon={Info} text={t('mcp.import.unreadable', { file, reason })} />
        ))}
        {toFill.length > 0 && (
          <Note
            Icon={KeyRound}
            text={t('mcp.import.after', { names: listNames(toFill.map(({ name }) => name)) })}
          />
        )}
        {needsAuthorization(toFill) && <Note Icon={Info} text={t('mcp.authorizationHint')} />}
        {error && (
          <p role="alert" className="text-st-error">
            {error}
          </p>
        )}
        <div className="flex items-center gap-2">
          <span className="flex-1 text-xs text-muted">
            {rows.length > 0 &&
              (chosen.length === 0
                ? t('mcp.import.nothingSelected')
                : t('mcp.import.selected', { count: chosen.length }))}
          </span>
          {rows.length === 0 && (scan !== null || error !== null) ? (
            <>
              <button type="button" className="btn" onClick={rescan}>
                {t('mcp.import.rescan')}
              </button>
              <button type="button" className="btn" onClick={onClose}>
                {t('common.close')}
              </button>
            </>
          ) : (
            <>
              <button type="button" className="btn" disabled={busy} onClick={onClose}>
                {t('common.cancel')}
              </button>
              <button
                type="button"
                className="btn btn-primary"
                disabled={busy || chosen.length === 0}
                onClick={() => void apply()}
              >
                {busy ? t('mcp.import.importing') : plural('mcp.import.confirm', chosen.length)}
              </button>
            </>
          )}
        </div>
      </footer>
    </dialog>
  )
}
