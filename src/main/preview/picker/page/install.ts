// Page functions, like describe.ts: self-contained declarations run in the preview's main world.
import type { Box, FreezeReport, PickerMode, Point, Shape } from '../../../../shared/frontend-mode'
import type { PickerCommand } from '../picker'
import { describeArea, describePage, type PageLimits } from './area'
import { describeElement } from './describe'
import { shapeBox, shapeElement } from './draw'
import { startFreeze, type Freezer } from './freeze'
import {
  cssEntries,
  endPatch,
  inlineProperties,
  producerElements,
  rootVariables,
  startPatch,
  type PagePatch,
  type PatchLimits
} from './patch'

export interface PickerPageOptions {
  idleMs: number
  // The longest one capture command waits for painted frames; it must end before main's limit.
  captureMs: number
  events: number
  servedFrom: number
  describe: PageLimits
  patch: PatchLimits
  markerFont: string
}

type MarkerPin = Extract<PickerCommand, { type: 'markers' }>['pins'][number]

interface PickerHandle {
  next(): Promise<unknown>
  command(command: PickerCommand): unknown
  dispose(): boolean
}

type HandleSlots = Record<string, PickerHandle | undefined>

export function installPicker(
  key: string,
  generation: string,
  options: PickerPageOptions
): boolean {
  const slots = window as unknown as HandleSlots
  if (slots[key]) return true
  const color = '#4653e3'
  const drawColor = '#d93a3f'
  // Constants live inside the function: only its text reaches the page.
  // A pointer that moves farther than this while Shift is held draws an area instead of clicking.
  const dragPx = 4
  // The wait for a style change to reach the screen when the page gets no animation frames.
  const paintWaitMs = 200
  // The most frame pairs measure waits for the viewport to stop resizing before it reports it.
  const viewportSettleRounds = 6
  // How long a freeze watches for changes it cannot stop.
  const timerWatchMs = 300
  const maxDrawings = 100
  // Freeze holds the page's animation frames; the overlay keeps the real ones.
  const frame = window.requestAnimationFrame.bind(window)
  const cancelFrame = window.cancelAnimationFrame.bind(window)
  const style = (element: ElementCSSInlineStyle, properties: Record<string, string>): void => {
    for (const [name, value] of Object.entries(properties)) element.style.setProperty(name, value)
  }
  const place = (element: HTMLElement, box: DOMRect): void =>
    style(element, {
      left: `${box.left}px`,
      top: `${box.top}px`,
      width: `${box.width}px`,
      height: `${box.height}px`
    })

  const host = document.createElement('moly-picker-overlay')
  style(host, {
    position: 'fixed',
    inset: '0',
    display: 'block',
    'pointer-events': 'none',
    'z-index': '2147483647'
  })
  const root = host.attachShadow({ mode: 'closed' })
  const layer = document.createElement('div')
  layer.dataset.part = 'markers'
  const outline = document.createElement('div')
  outline.dataset.part = 'outline'
  style(outline, {
    position: 'fixed',
    display: 'none',
    'box-sizing': 'border-box',
    border: `2px solid ${color}`,
    background: 'rgba(47, 107, 220, 0.08)',
    'pointer-events': 'none'
  })
  const band = document.createElement('div')
  band.dataset.part = 'band'
  style(band, {
    position: 'fixed',
    display: 'none',
    'box-sizing': 'border-box',
    border: `1px dashed ${color}`,
    background: 'rgba(47, 107, 220, 0.08)',
    'pointer-events': 'none'
  })
  const drawLayer = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  drawLayer.dataset.part = 'drawings'
  style(drawLayer, {
    position: 'fixed',
    inset: '0',
    width: '100%',
    height: '100%',
    overflow: 'visible',
    'pointer-events': 'none'
  })
  root.append(layer, drawLayer, outline, band)
  document.documentElement.appendChild(host)

  let mode: PickerMode | null = null
  let hovered: Element | null = null
  let trail: Element[] = []
  let counter = 0
  let pins: MarkerPin[] = []
  let reported = ''
  let drag: { x: number; y: number; moved: boolean } | null = null
  let sketch: { from: Point; to: Point; moved: boolean } | null = null
  let drawings: { pinId: string; shape: Shape }[] = []
  // The pin new drawings attach to; null while there are no pins.
  let activePinId: string | null = null
  // The pin whose drawings a capture shows, while one is taken.
  let capturePinId: string | null = null
  let freezer: Freezer | null = null
  let suppressClick = false
  let animation = 0
  let waiter: (() => void) | null = null
  const queue: unknown[] = []
  const targets = new Map<string, WeakRef<Element>>()
  const ids = new WeakMap<Element, string>()
  let patch: PagePatch | null = null
  const unpatch = (): void => {
    if (patch) endPatch(patch)
    patch = null
  }

  const servedFrom = (): string[] =>
    Array.from(document.querySelectorAll('style[data-vite-dev-id]'))
      .slice(0, options.servedFrom)
      .map((element) => element.getAttribute('data-vite-dev-id') ?? '')
  const push = (event: unknown): void => {
    queue.push(event)
    if (queue.length > options.events) queue.shift()
    waiter?.()
  }
  const find = (selector: string): Element | null => {
    try {
      return document.querySelector(selector)
    } catch {
      return null
    }
  }
  const drawOutline = (): void => {
    if (mode !== 'element' || !hovered || !hovered.isConnected) {
      style(outline, { display: 'none' })
      return
    }
    place(outline, hovered.getBoundingClientRect())
    style(outline, { display: 'block' })
  }
  const drawMarkers = (): void => {
    const missing: string[] = []
    const parts: HTMLElement[] = []
    for (const pin of pins) {
      const found: Element[] = []
      pin.targetIds.forEach((targetId, index) => {
        const known = targets.get(targetId)?.deref()
        const element = known?.isConnected ? known : find(pin.selectors[index] ?? '')
        if (element) found.push(element)
        else missing.push(targetId)
      })
      for (const element of found) {
        const box = document.createElement('div')
        box.dataset.part = 'marker-box'
        style(box, {
          position: 'fixed',
          'box-sizing': 'border-box',
          border: `1px dashed ${color}`,
          'pointer-events': 'none'
        })
        place(box, element.getBoundingClientRect())
        parts.push(box)
      }
      const first = found[0]
      if (!first) continue
      const anchor = first.getBoundingClientRect()
      const size = 18
      const above = anchor.top - size - 2
      const badge = document.createElement('div')
      badge.dataset.part = 'marker'
      badge.textContent = String(pin.n)
      style(badge, {
        position: 'fixed',
        left: `${Math.max(0, anchor.left)}px`,
        top: `${above >= 0 ? above : Math.min(anchor.bottom + 2, innerHeight - size)}px`,
        'min-width': `${size}px`,
        height: `${size}px`,
        padding: '0 4px',
        'box-sizing': 'border-box',
        'border-radius': '4px',
        border: `1px solid ${color}`,
        background: '#fff',
        color,
        font: `500 11px/16px ${options.markerFont}`,
        'font-variant-numeric': 'tabular-nums',
        'text-align': 'center',
        'pointer-events': 'none'
      })
      parts.push(badge)
    }
    layer.replaceChildren(...parts)
    const missingKey = missing.join('\n')
    if (missingKey !== reported) {
      reported = missingKey
      push({ kind: 'markers', missing })
    }
  }
  const scrolled = (point: Point): Point => ({ x: point.x + scrollX, y: point.y + scrollY })
  const sketched = (): Shape | null => {
    if (!sketch?.moved) return null
    const from = scrolled(sketch.from)
    const to = scrolled(sketch.to)
    return mode === 'draw-arrow'
      ? { type: 'arrow', from, to }
      : { type: 'outline', rect: shapeBox({ type: 'arrow', from, to }) }
  }
  const drawDrawings = (): void => {
    const live = sketched()
    const shown =
      capturePinId === null ? drawings : drawings.filter(({ pinId }) => pinId === capturePinId)
    const shapes = shown.map(({ shape }) => shape).concat(live ?? [])
    drawLayer.replaceChildren(
      ...shapes.map((shape) => shapeElement(shape, scrollX, scrollY, drawColor))
    )
    // A capture hides the overlay, except the drawings of the pin being captured.
    drawLayer.style.setProperty('visibility', capturePinId === null ? 'inherit' : 'visible')
  }
  const redraw = (): void => {
    drawOutline()
    drawMarkers()
    drawDrawings()
  }
  const schedule = (): void => {
    if (animation === 0)
      animation = frame(() => {
        animation = 0
        redraw()
      })
  }
  const register = (element: Element): string => {
    let targetId = ids.get(element)
    if (!targetId) {
      counter++
      targetId = `${generation}:${counter}`
      ids.set(element, targetId)
    }
    targets.set(targetId, new WeakRef(element))
    return targetId
  }
  const commit = (element: Element, additive: boolean): void => {
    push({
      kind: 'select',
      additive,
      element: describeElement(element, register(element), options.describe)
    })
  }
  const dragBox = (event: MouseEvent, from: { x: number; y: number }): Box => {
    const left = Math.max(0, Math.min(from.x, event.clientX))
    const top = Math.max(0, Math.min(from.y, event.clientY))
    const right = Math.min(innerWidth, Math.max(from.x, event.clientX))
    const bottom = Math.min(innerHeight, Math.max(from.y, event.clientY))
    return { x: left, y: top, width: right - left, height: bottom - top }
  }
  const finishDrag = (event: MouseEvent): void => {
    const finished = drag
    drag = null
    style(band, { display: 'none' })
    drawOutline()
    if (!finished?.moved) return
    suppressClick = true
    setTimeout(() => (suppressClick = false), 0)
    const area = describeArea(dragBox(event, finished), host, options.describe, register)
    if (area) push({ kind: 'area', container: area.container, summary: area.summary })
  }
  // Resolves after two real animation frames, so the page has painted; a hidden page gets none.
  const frames = (limitMs: number): Promise<void> =>
    new Promise((resolve) => {
      const wait = document.visibilityState === 'visible' ? limitMs : Math.min(paintWaitMs, limitMs)
      let second = 0
      const first = frame(() => (second = frame(finish)))
      const timer = setTimeout(finish, wait)
      function finish(): void {
        clearTimeout(timer)
        cancelFrame(first)
        cancelFrame(second)
        resolve()
      }
    })
  const measure = async (
    pinId: string,
    targetIds: string[],
    withDrawings: boolean
  ): Promise<unknown> => {
    const found: Element[] = []
    for (const targetId of targetIds) {
      const element = targets.get(targetId)?.deref()
      if (element?.isConnected) found.push(element)
    }
    found[0]?.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' })
    capturePinId = withDrawings ? pinId : null
    drawDrawings()
    const deadline = Date.now() + options.captureMs
    let viewport = { width: innerWidth, height: innerHeight }
    for (let round = 0; round < viewportSettleRounds && Date.now() < deadline; round++) {
      await frames(deadline - Date.now())
      const now = { width: innerWidth, height: innerHeight }
      const steady = now.width === viewport.width && now.height === viewport.height
      viewport = now
      if (steady) break
    }
    if (found.length === 0) return { box: null, viewport }
    let left = Infinity
    let top = Infinity
    let right = -Infinity
    let bottom = -Infinity
    const grow = (rect: Box): void => {
      left = Math.min(left, rect.x)
      top = Math.min(top, rect.y)
      right = Math.max(right, rect.x + rect.width)
      bottom = Math.max(bottom, rect.y + rect.height)
    }
    for (const element of found) grow(element.getBoundingClientRect())
    if (withDrawings)
      for (const drawing of drawings) {
        if (drawing.pinId !== pinId) continue
        const { x, y, width, height } = shapeBox(drawing.shape)
        grow({ x: x - scrollX, y: y - scrollY, width, height })
      }
    const box = { x: left, y: top, width: right - left, height: bottom - top }
    return { box: box.width > 0 && box.height > 0 ? box : null, viewport }
  }
  const setMode = (next: PickerMode | null): void => {
    mode = next
    if (mode !== 'element') {
      hovered = null
      trail = []
      drag = null
      style(band, { display: 'none' })
    }
    sketch = null
    redraw()
  }
  const moveSketch = (current: NonNullable<typeof sketch>, event: MouseEvent): void => {
    current.to = { x: event.clientX, y: event.clientY }
    current.moved =
      Math.hypot(current.to.x - current.from.x, current.to.y - current.from.y) > dragPx
  }
  const finishSketch = (): void => {
    const shape = sketched()
    sketch = null
    if (!shape) return redraw()
    let area: ReturnType<typeof describeArea> = null
    if (activePinId === null) {
      const box = shapeBox(shape)
      area = describeArea(
        { ...box, x: box.x - scrollX, y: box.y - scrollY },
        host,
        options.describe,
        register
      )
      if (!area) return redraw()
    }
    const pinId = activePinId ?? `${generation}:pin:${++counter}`
    activePinId = pinId
    drawings = [...drawings, { pinId, shape }].slice(-maxDrawings)
    push({ kind: 'drawing', pinId, shape, area })
    redraw()
  }
  const setFrozen = async (on: boolean): Promise<FreezeReport | null> => {
    if (!on) {
      freezer?.undo()
      freezer = null
      return null
    }
    if (!freezer) {
      const started = startFreeze()
      freezer = started
      if (await started.timerDriven(timerWatchMs, host))
        started.report.skipped.push({ kind: 'timer-driven-animation' })
    }
    return freezer?.report ?? null
  }
  const block = (event: Event): void => {
    if (mode === null) return
    event.preventDefault()
    event.stopImmediatePropagation()
    const drawing = mode !== 'element'
    if (event.type === 'pointerdown' && event instanceof MouseEvent && event.button === 0) {
      const from = { x: event.clientX, y: event.clientY }
      if (drawing) sketch = { from, to: from, moved: false }
      else if (event.shiftKey) drag = { ...from, moved: false }
    } else if (event.type === 'pointerup' && event instanceof MouseEvent) {
      if (drawing) {
        if (sketch) moveSketch(sketch, event)
        finishSketch()
      } else finishDrag(event)
    }
    if (event.type !== 'click' || drawing) return
    if (suppressClick) {
      suppressClick = false
      return
    }
    const target = event.target instanceof Element ? event.target : hovered
    if (target) commit(target, event instanceof MouseEvent && event.shiftKey)
  }
  const hover = (event: Event): void => {
    if (mode === null) return
    if (sketch && event instanceof MouseEvent) {
      moveSketch(sketch, event)
      drawDrawings()
      return
    }
    if (mode !== 'element') return
    if (drag && event instanceof MouseEvent) {
      if (Math.hypot(event.clientX - drag.x, event.clientY - drag.y) > dragPx) drag.moved = true
      if (drag.moved) {
        style(outline, { display: 'none' })
        const { x, y, width, height } = dragBox(event, drag)
        style(band, {
          display: 'block',
          left: `${x}px`,
          top: `${y}px`,
          width: `${width}px`,
          height: `${height}px`
        })
      }
      return
    }
    if (!(event.target instanceof Element) || event.target === hovered) return
    hovered = event.target
    trail = []
    drawOutline()
  }
  const onKey = (event: KeyboardEvent): void => {
    if (mode === null) return
    const typing =
      event.target instanceof HTMLElement &&
      (event.target.isContentEditable || /^(input|textarea|select)$/i.test(event.target.tagName))
    const toggle =
      event.key.toLowerCase() === 'f' &&
      !event.repeat &&
      !typing &&
      !event.ctrlKey &&
      !event.metaKey &&
      !event.altKey
    if (!toggle && !['Escape', 'ArrowUp', 'ArrowDown', 'Enter'].includes(event.key)) return
    event.preventDefault()
    event.stopImmediatePropagation()
    if (toggle) {
      void setFrozen(freezer === null).then((report) => push({ kind: 'freeze', report }))
      return
    }
    if (event.key === 'Escape') {
      setMode(null)
      push({ kind: 'exit' })
    } else if (event.key === 'ArrowUp') {
      const parent = hovered?.parentElement
      if (hovered && parent && parent !== document.documentElement) {
        trail.push(hovered)
        hovered = parent
      }
    } else if (event.key === 'ArrowDown') {
      const child = trail.pop() ?? hovered?.firstElementChild ?? null
      if (child) hovered = child
    } else if (hovered) {
      commit(hovered, event.shiftKey)
    }
    drawOutline()
  }

  const blocked = [
    'pointerdown',
    'pointerup',
    'mousedown',
    'mouseup',
    'click',
    'dblclick',
    'auxclick',
    'contextmenu'
  ]
  for (const type of blocked) window.addEventListener(type, block, true)
  window.addEventListener('pointermove', hover, true)
  window.addEventListener('keydown', onKey, true)
  window.addEventListener('scroll', schedule, true)
  window.addEventListener('resize', schedule)
  const observer = new MutationObserver(schedule)
  observer.observe(document.documentElement, {
    childList: true,
    subtree: true,
    characterData: true
  })

  const handle: PickerHandle = {
    next: () =>
      new Promise((resolve) => {
        waiter?.()
        if (!host.isConnected) document.documentElement.appendChild(host)
        const answer = (): void => {
          clearTimeout(timer)
          waiter = null
          resolve({ generation, events: queue.splice(0), servedFrom: servedFrom() })
        }
        const timer = setTimeout(answer, options.idleMs)
        if (queue.length > 0) answer()
        else waiter = answer
      }),
    command: async (command) => {
      switch (command.type) {
        case 'mode':
          setMode(command.mode)
          return { ok: true }
        case 'markers': {
          pins = command.pins
          const pinned = new Set(pins.flatMap(({ targetIds }) => targetIds))
          for (const targetId of targets.keys()) if (!pinned.has(targetId)) targets.delete(targetId)
          const known = new Set(pins.map(({ id }) => id))
          drawings = drawings.filter(({ pinId }) => known.has(pinId))
          drawMarkers()
          return { ok: true }
        }
        case 'describePage':
          return describePage(options.describe, register)
        case 'captureMode':
          capturePinId = null
          if (command.on) host.style.setProperty('visibility', 'hidden')
          else host.style.removeProperty('visibility')
          drawDrawings()
          await frames(options.captureMs)
          return { ok: true }
        case 'captureBox':
          return measure(command.pinId, command.targetIds, command.drawings)
        case 'freeze':
          return { report: await setFrozen(command.on) }
        case 'activePin':
          activePinId = command.pinId
          return { ok: true }
        case 'patch': {
          unpatch()
          const element = targets.get(command.targetId)?.deref()
          if (!element?.isConnected) return { patched: 0 }
          const { editId, css, text, expect } = command
          const elements = producerElements(element, options.patch.fiberWalk)
          patch = startPatch(elements, editId, css, text, expect, () =>
            push({ kind: 'patched', editId, generation })
          )
          return { patched: elements.length }
        }
        case 'unpatch':
          if (patch?.editId === command.editId) unpatch()
          return { ok: true }
        case 'rootVariables':
          return { variables: rootVariables(options.patch) }
        case 'cssEntries':
          return cssEntries(options.patch)
        case 'inlineStyle': {
          const element = targets.get(command.targetId)?.deref()
          return {
            properties: element?.isConnected
              ? inlineProperties(element, options.patch.styleProperties)
              : null
          }
        }
      }
    },
    dispose: () => {
      for (const type of blocked) window.removeEventListener(type, block, true)
      window.removeEventListener('pointermove', hover, true)
      window.removeEventListener('keydown', onKey, true)
      window.removeEventListener('scroll', schedule, true)
      window.removeEventListener('resize', schedule)
      observer.disconnect()
      if (animation !== 0) cancelFrame(animation)
      waiter?.()
      drag = null
      freezer?.undo()
      freezer = null
      unpatch()
      host.remove()
      delete slots[key]
      return true
    }
  }
  Object.defineProperty(window, key, { value: handle, configurable: true })
  return true
}

// The page can replace its handle's methods, so replies leave as JSON whose length is checked here:
// Electron would otherwise copy an object of any size into main before main validates it.
export async function pollPicker(key: string, maxChars: number): Promise<string | null> {
  const handle = (window as unknown as HandleSlots)[key]
  if (!handle) return null
  try {
    const json = JSON.stringify(await handle.next())
    return typeof json === 'string' && json.length <= maxChars ? json : ''
  } catch {
    return ''
  }
}

export async function commandPicker(
  key: string,
  command: PickerCommand,
  maxChars: number
): Promise<string | null> {
  const handle = (window as unknown as HandleSlots)[key]
  if (!handle) return null
  try {
    const json = JSON.stringify(await handle.command(command))
    return typeof json === 'string' && json.length <= maxChars ? json : ''
  } catch {
    return ''
  }
}

export function disposePicker(key: string): boolean {
  const handle = (window as unknown as HandleSlots)[key]
  handle?.dispose()
  return true
}
