import { isTextEntry } from './dom'

export function menuItems(popover: ParentNode | null): HTMLElement[] {
  return [
    ...(popover?.querySelectorAll<HTMLElement>('[role="menu"] [role^="menuitem"]:not(:disabled)') ??
      [])
  ]
}

// `from` is -1 while the focus is still outside the items.
function nextIndex(key: string, from: number, count: number): number | null {
  switch (key) {
    case 'ArrowDown':
      return (from + 1) % count
    case 'ArrowUp':
      return from > 0 ? from - 1 : count - 1
    case 'Home':
      return 0
    case 'End':
      return count - 1
    default:
      return null
  }
}

export function moveMenuFocus(popover: HTMLElement, event: KeyboardEvent): void {
  if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
  if (event.defaultPrevented || isTextEntry(event.target)) return
  const items = menuItems(popover)
  if (items.length === 0) return
  const from = items.findIndex((item) => item === document.activeElement)
  const next = nextIndex(event.key, from, items.length)
  if (next === null) return
  event.preventDefault()
  items[next].focus()
}
