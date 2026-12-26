import type { Platform } from './platform'

/** A path for display with the home folder shown as `~`; Windows compares the home without regard to case. */
export function withTilde(path: string, home: string, platform: Platform): string {
  const fold = (text: string): string => (platform === 'windows' ? text.toLowerCase() : text)
  const separator = platform === 'windows' ? '\\' : '/'
  if (fold(path) === fold(home)) return '~'
  return fold(path).startsWith(fold(home) + separator) ? `~${path.slice(home.length)}` : path
}

/** The part of a typed path after `~/`, on windows also after `~\`; null when it does not start with one. */
export function belowTilde(path: string, platform: Platform): string | null {
  return (platform === 'windows' ? /^~[\\/]/ : /^~\//).test(path) ? path.slice(2) : null
}
