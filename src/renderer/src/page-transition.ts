import { flushSync } from 'react-dom'

// Long enough for a page to draw the data it reads from its cache, too short to feel as a wait.
const FIRST_READ_MS = 60

// Crossfades the window from the page it shows to the one the update opens.
export function crossfade(update: () => void): void {
  if (
    typeof document.startViewTransition !== 'function' ||
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  ) {
    update()
    return
  }
  const transition = document.startViewTransition(async () => {
    flushSync(update)
    await new Promise((resolve) => setTimeout(resolve, FIRST_READ_MS))
  })
  // A newer transition, or a hidden window, skips this one; the update itself has still run.
  transition.ready.catch(() => {})
}
