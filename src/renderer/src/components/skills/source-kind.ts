import { belowTilde } from '../../../../shared/home-path'
import { isExactPath } from '../../../../shared/path-rules'
import type { Platform } from '../../../../shared/platform'
import type { SkillImportInput } from '../../../../shared/types'

export function detectSource(value: string, platform: Platform): SkillImportInput['kind'] | null {
  const text = value.trim()
  if (/^https?:\/\/[^\s?#]+\.(zip|skill)([?#]\S*)?$/i.test(text)) return null
  if (/^((https|ssh):\/\/\S+|git@[a-zA-Z0-9.-]+:[^/\s]\S*)$/.test(text)) return 'git'
  if (!isExactPath(text, platform) && belowTilde(text, platform) === null) return null
  return /\.(zip|skill)$/i.test(text) ? 'zip' : 'folder'
}
