import { needsAttention, type spaceAttention } from '../board-model'
import { placeLabel, shortcutTooltip } from '../shortcut-tooltip'
import { spaceShortcut, type Shortcuts } from '../../../shared/shortcuts'
import { useContext, useEffect, useRef } from 'react'
import { LayoutGrid, Pencil, Plus, Trash2 } from 'lucide-react'
import type { Space } from '../../../shared/types'
import { usePopover } from '../hooks'
import { SidebarDragContext } from '../sidebar-drag'
import { isBoardSelected, openSettings, select, selectSpace, useMoly } from '../store'
import { t } from '../strings/t'
import { RefusedMoveTooltip } from './RefusedMoveTooltip'
import { SpaceMark } from './SpaceMark'

export function SpaceTabs({
  spaces,
  shortcuts,
  space,
  onEdit,
  onDelete
}: {
  shortcuts: Shortcuts
  spaces: { item: Space; status: ReturnType<typeof spaceAttention> }[]
  space: Space | null
  onEdit: (space: Space | 'new') => void
  onDelete: (id: string) => void
}): React.JSX.Element {
  const drag = useContext(SidebarDragContext)
  const onBoard = useMoly(isBoardSelected)
  const { ref, open, setOpen } = usePopover<HTMLDivElement>()
  const tabs = useRef<HTMLDivElement>(null)
  const order = spaces.map(({ item }) => item.id).join(',')
  useEffect(() => {
    const reveal = (): void => {
      const row = tabs.current
      const selected = row?.querySelector<HTMLElement>('[aria-current="page"]')
      selected?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    }
    reveal()
    const observer = new ResizeObserver(reveal)
    if (tabs.current) observer.observe(tabs.current)
    return () => observer.disconnect()
  }, [onBoard, space?.id, order])
  const attention = spaces.some(({ status }) => needsAttention(status))
  return (
    <>
      <div ref={tabs} className="space-tabs" role="group" aria-label={t('sidebar.boardAndSpaces')}>
        <button
          type="button"
          className={`space-tab ${onBoard ? 'is-selected' : ''}`}
          aria-label={placeLabel(t('sidebar.boardAll'), attention)}
          title={shortcutTooltip(t('sidebar.boardAll'), shortcuts.board)}
          aria-current={onBoard ? 'page' : undefined}
          onClick={() => select(null)}
        >
          <LayoutGrid />
          {attention && <span className="space-attention" aria-hidden="true" />}
        </button>
        <span
          className="mx-1 h-4 w-px shrink-0 bg-line"
          role="separator"
          aria-orientation="vertical"
        />
        {spaces.map(({ item, status }, index) => {
          const selected = !onBoard && item.id === space?.id
          const dragProps = drag({ kind: 'spaces', id: item.id }, 'horizontal')
          return (
            <button
              key={item.id}
              {...dragProps}
              type="button"
              className={`space-tab ${selected ? 'is-selected' : ''}`}
              aria-label={placeLabel(item.name, needsAttention(status))}
              title={shortcutTooltip(item.name, spaceShortcut(shortcuts, index))}
              aria-current={selected ? 'page' : undefined}
              onClick={() => selectSpace(item.id)}
              onContextMenu={(event) => {
                event.preventDefault()
                selectSpace(item.id)
                // The keys go to the menu, not to the chat box of the space it opened.
                useMoly.setState({ composerFocusFor: null })
                setOpen(true)
              }}
            >
              <SpaceMark space={item} />
              {dragProps['data-drop'] === 'refused' && (
                <RefusedMoveTooltip fixed className="w-48" />
              )}
              {status && (
                <span
                  className={`space-attention ${status === 'running' ? 'is-running' : ''}`}
                  aria-hidden="true"
                />
              )}
            </button>
          )
        })}
        <button
          type="button"
          className="space-tab"
          aria-label={t('sidebar.createSpace')}
          title={t('sidebar.createSpace')}
          onClick={() => onEdit('new')}
        >
          <Plus />
        </button>
      </div>
      {space && !onBoard && (
        <div ref={ref} className="group relative mx-4 mt-0.5 flex items-center gap-1">
          <h2 className="min-w-0 flex-1 text-[15px] font-semibold">
            <button
              type="button"
              className="w-full truncate text-left"
              aria-label={t('space.menu', { name: space.name })}
              aria-haspopup="menu"
              aria-expanded={open}
              onClick={() => setOpen(!open)}
              onContextMenu={(event) => {
                event.preventDefault()
                setOpen(true)
              }}
            >
              {space.name}
            </button>
          </h2>
          <button
            type="button"
            className="icon-btn sm opacity-0 group-focus-within:opacity-100 group-hover:opacity-100"
            aria-label={t('space.edit')}
            title={t('space.edit')}
            onClick={() => onEdit(space)}
          >
            <Pencil />
          </button>
          {open && (
            <div role="menu" className="pop top-full left-0" onClick={() => setOpen(false)}>
              <button
                type="button"
                role="menuitem"
                className="menu-item"
                onClick={() => onEdit(space)}
              >
                {t('space.rename')}
              </button>
              <button
                type="button"
                role="menuitem"
                className="menu-item"
                onClick={() => openSettings('general', space.id)}
              >
                {t('settings.title')}
              </button>
              <div role="separator" className="my-1 border-t border-line" />
              <button
                type="button"
                role="menuitem"
                className="menu-item"
                onClick={() => onDelete(space.id)}
              >
                <Trash2 className="lucide size-3.5" />
                {t('delete.spaceButton')}
              </button>
            </div>
          )}
        </div>
      )}
    </>
  )
}
