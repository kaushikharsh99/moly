export const MIN_SIDEBAR_WIDTH = 220
export const DEFAULT_SIDEBAR_WIDTH = 248
export const MAX_SIDEBAR_WIDTH = 420

export function validSidebarWidth(value: unknown): value is number {
  return typeof value === 'number' && value >= MIN_SIDEBAR_WIDTH && value <= MAX_SIDEBAR_WIDTH
}
