import { useEffect, useRef } from 'react'
import {
  DEFAULT_SIDEBAR_WIDTH,
  MAX_SIDEBAR_WIDTH,
  MIN_SIDEBAR_WIDTH
} from '../../../shared/sidebar-width'
import { sidebarWidth } from '../rail-width'
import { run } from '../store'
import { t } from '../strings/t'

const KEY_STEP = 20

const clamp = (width: number): number =>
  Math.min(MAX_SIDEBAR_WIDTH, Math.max(MIN_SIDEBAR_WIDTH, Math.round(width)))

export function SidebarResizer({ width }: { width: number }): React.JSX.Element {
  const handle = useRef<HTMLDivElement>(null)
  const dragged = useRef<number | null>(null)
  const save = (next: number): void => {
    if (next !== width) run(window.moly.updateSettings({ sidebarWidth: next }))
  }
  // The shortcut can collapse the sidebar in the middle of a drag, which takes the handle away.
  useEffect(() => {
    const frame = handle.current?.parentElement
    return () => {
      frame?.removeAttribute('data-resizing')
      if (dragged.current !== null)
        run(window.moly.updateSettings({ sidebarWidth: dragged.current }))
    }
  }, [])
  return (
    <div
      ref={handle}
      role="separator"
      aria-label={t('sidebar.resize')}
      aria-orientation="vertical"
      aria-valuemin={MIN_SIDEBAR_WIDTH}
      aria-valuemax={MAX_SIDEBAR_WIDTH}
      aria-valuenow={width}
      tabIndex={0}
      className="sidebar-resizer"
      onPointerDown={(event) => {
        if (event.button === 0) event.currentTarget.setPointerCapture(event.pointerId)
      }}
      onPointerMove={(event) => {
        const { currentTarget, clientX, pointerId } = event
        if (!currentTarget.hasPointerCapture(pointerId)) return
        dragged.current = clamp(clientX)
        // Straight to the frame, so a drag does not draw the whole app again on every move.
        const frame = currentTarget.parentElement
        frame?.toggleAttribute('data-resizing', true)
        frame?.style.setProperty('--sidebar-width', sidebarWidth(dragged.current))
      }}
      onLostPointerCapture={(event) => {
        event.currentTarget.parentElement?.removeAttribute('data-resizing')
        if (dragged.current !== null) save(dragged.current)
        dragged.current = null
      }}
      onDoubleClick={() => save(DEFAULT_SIDEBAR_WIDTH)}
      onKeyDown={(event) => {
        if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
        event.preventDefault()
        save(clamp(width + (event.key === 'ArrowRight' ? KEY_STEP : -KEY_STEP)))
      }}
    />
  )
}
