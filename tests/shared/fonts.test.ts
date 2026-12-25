import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { MONO_FONT_STACK, UI_FONT_STACK } from '../../src/shared/fonts'

const theme = readFileSync('src/renderer/src/theme.css', 'utf8')
const variable = (name: string): string | undefined =>
  theme
    .match(new RegExp(`--${name}:([^;]+);`))?.[1]
    .replace(/\s+/g, ' ')
    .trim()

it('keeps the generated-page stacks equal to the theme variables', () => {
  expect(variable('font-ui')).toBe(UI_FONT_STACK)
  expect(variable('font-mono')).toBe(MONO_FONT_STACK)
})

it('writes font stacks only in the theme', () => {
  for (const file of ['main.css', 'skills.css', 'markdown.css']) {
    const css = readFileSync(`src/renderer/src/${file}`, 'utf8')
    expect(css).not.toMatch(/'SF Mono'|Menlo|-apple-system/)
  }
})

it('defines the scrollbar thumb for light, dark and mono', () => {
  expect(theme.match(/--scroll-thumb: #[0-9a-f]{6};/g)).toHaveLength(3)
})
