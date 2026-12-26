import { expect, it } from 'vitest'
import { belowTilde, withTilde } from '../../src/shared/home-path'

it('writes the home folder as ~ and leaves other paths alone', () => {
  expect(withTilde('/Users/me', '/Users/me', 'mac')).toBe('~')
  expect(withTilde('/Users/me/molylab/worktrees', '/Users/me', 'mac')).toBe('~/molylab/worktrees')
  expect(withTilde('/Users/mel/x', '/Users/me', 'mac')).toBe('/Users/mel/x')
  expect(withTilde('/data/x', '/Users/me', 'mac')).toBe('/data/x')
})

it('matches a Windows home without regard to case and keeps backslashes', () => {
  expect(withTilde('C:\\Users\\Ann\\.claude', 'C:\\Users\\Ann', 'windows')).toBe('~\\.claude')
  expect(withTilde('c:\\users\\ann', 'C:\\Users\\Ann', 'windows')).toBe('~')
  expect(withTilde('C:\\Users\\Annex\\x', 'C:\\Users\\Ann', 'windows')).toBe('C:\\Users\\Annex\\x')
})

it('reads what follows ~ with either separator on Windows and only / on macOS', () => {
  expect(belowTilde('~/skills', 'mac')).toBe('skills')
  expect(belowTilde('~\\skills', 'mac')).toBeNull()
  expect(belowTilde('~/skills', 'windows')).toBe('skills')
  expect(belowTilde('~\\skills\\a', 'windows')).toBe('skills\\a')
  expect(belowTilde('~ann\\skills', 'windows')).toBeNull()
  expect(belowTilde('C:\\skills', 'windows')).toBeNull()
})
