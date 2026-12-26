import { openPalette, useMoly } from '../store'
import { shortcutLabel, type Shortcuts } from '../../../shared/shortcuts'
import { currentPlatform } from '../platform'
import type { Space } from '../../../shared/types'
import { Search } from 'lucide-react'
import { Fragment } from 'react'
import { boardTitleParts } from '../board-menu'
import { t } from '../strings/t'

export function BoardTitle({
  shortcuts,
  spaces,
  spaceName,
  comparisonTitle,
  searchable
}: {
  shortcuts: Shortcuts
  spaces: Space[]
  spaceName?: string
  comparisonTitle?: string
  /** The open sidebar has its own search button right beside this row. */
  searchable: boolean
}): React.JSX.Element {
  const view = useMoly((store) => store.boardView)
  const compared = comparisonTitle !== undefined
  const parts = compared ? [comparisonTitle] : boardTitleParts(view, spaces)
  return (
    <>
      <h1 className="shrink-0">
        {compared ? t('compare.title') : (spaceName ?? t('board.title'))}
      </h1>
      {spaceName === undefined && (
        <span className="-ml-2 flex min-w-0 items-center text-muted">
          {parts.map((part, index) => (
            <Fragment key={index}>
              <span className="sep">{'·'}</span>
              <span className="truncate">{part}</span>
            </Fragment>
          ))}
        </span>
      )}

      {searchable && (
        <button
          type="button"
          className="search ml-auto"
          aria-label={t('board.search')}
          aria-keyshortcuts={shortcuts.palette}
          aria-haspopup="dialog"
          onClick={() => openPalette()}
        >
          <Search />
          <span className="title-search-label">{t('board.search')}</span>
          <kbd>{shortcutLabel(shortcuts.palette, currentPlatform())}</kbd>
        </button>
      )}
    </>
  )
}
