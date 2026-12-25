import { useLayoutEffect, useRef, useState, type RefObject } from 'react'
import { sidebarItems } from '../../shared/sidebar-order'
import type { AppState } from '../../shared/types'
import { dialogOpen } from './dom'
import { DEFAULT_SIDEBAR_WIDTH } from '../../shared/sidebar-width'
import {
  IDLE_SWIPE,
  RELEASE_DELAY_MS,
  swipeEntryOffset,
  swipeOffset,
  swipeStep,
  swipeTarget,
  type Swipe
} from './sidebar-swipe-model'
import { SPACE_SWITCH_MS, spaceSwitchTransition } from './space-switch-motion'
import { select, selectSpace } from './store'

const SETTLE_DURATION_MS = 180
const LINE_HEIGHT = 16

function place(panel: HTMLElement, offset: number | null, transition: string): void {
  panel.style.transition = transition
  panel.style.transform = offset === null ? 'none' : `translateX(${offset}px)`
}

export function useSidebarSwipe(
  state: AppState,
  spaceId: string | undefined
): { ref: RefObject<HTMLElement | null>; moving: boolean } {
  const ref = useRef<HTMLElement>(null)
  const swipe = useRef<Swipe>(IDLE_SWIPE)
  const entry = useRef<number | null>(null)
  const order = ['', ...sidebarItems(state.spaces).map(({ id }) => id)]
  const orderKey = order.join(',')
  const [moving, setMoving] = useState(false)
  useLayoutEffect(() => {
    const sidebar = ref.current
    const panel = sidebar?.firstElementChild
    if (!sidebar || !(panel instanceof HTMLElement)) return
    const ids = orderKey.split(',')
    const index = Math.max(0, ids.indexOf(spaceId ?? ''))
    let timer: ReturnType<typeof setTimeout> | undefined
    let landing: ReturnType<typeof setTimeout> | undefined
    if (entry.current !== null) {
      setMoving(true)
      place(panel, entry.current, 'none')
      void panel.offsetWidth
      place(panel, null, spaceSwitchTransition('transform'))
      entry.current = null
      landing = setTimeout(() => setMoving(false), SPACE_SWITCH_MS)
    }
    const decide = (): void => {
      const { distance, end, start } = swipe.current
      const width = sidebar.clientWidth || DEFAULT_SIDEBAR_WIDTH
      const next = swipeTarget(index, ids.length, distance, width, end - start)
      setMoving(false)
      if (next === index) {
        place(panel, null, `transform ${SETTLE_DURATION_MS}ms ease-out`)
        return
      }
      entry.current = swipeEntryOffset(distance, width)
      if (next === 0) select(null)
      else selectSpace(ids[next])
    }
    const wheel = (event: WheelEvent): void => {
      if (event.ctrlKey || event.metaKey || dialogOpen()) return
      const row = event.target instanceof Element ? event.target.closest('.space-tabs') : null
      if (row && row.scrollWidth > row.clientWidth) return
      if (Math.abs(event.deltaX) <= Math.abs(event.deltaY)) return
      event.preventDefault()
      const width = sidebar.clientWidth || DEFAULT_SIDEBAR_WIDTH
      const delta =
        event.deltaX * (event.deltaMode === 1 ? LINE_HEIGHT : event.deltaMode === 2 ? width : 1)
      const step = swipeStep(swipe.current, delta, Date.now())
      swipe.current = step.swipe
      clearTimeout(timer)
      if (step.began) {
        entry.current = null
        clearTimeout(landing)
        setMoving(true)
      }
      if (step.swipe.phase === 'tail' && !step.lifted) return
      if (step.lifted) {
        decide()
        return
      }
      place(panel, swipeOffset(index, ids.length, step.swipe.distance, width), 'none')
      timer = setTimeout(() => {
        decide()
        swipe.current = IDLE_SWIPE
      }, RELEASE_DELAY_MS)
    }
    sidebar.addEventListener('wheel', wheel, { passive: false })
    return () => {
      sidebar.removeEventListener('wheel', wheel)
      clearTimeout(timer)
      clearTimeout(landing)
      if (swipe.current.phase === 'drag') swipe.current = IDLE_SWIPE
      place(panel, null, 'none')
      setMoving(false)
    }
  }, [orderKey, spaceId, state.settings.sidebarCollapsed])
  return { ref, moving }
}
