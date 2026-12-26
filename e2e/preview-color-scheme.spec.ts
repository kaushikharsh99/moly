import { expect, test, type Page } from '@playwright/test'
import { openFixture } from './frontend-fixture'

const PAGE = '[data-testid="page"]'
const PROBE = '[data-testid="scheme-probe"]'
const DARK_QUERY = "matchMedia('(prefers-color-scheme: dark)').matches"
const SLATE_900 = 'oklch(0.208 0.042 265.755)'

const BACKGROUND = `getComputedStyle(document.querySelector('${PAGE}')).backgroundColor`
const COLOR = `getComputedStyle(document.querySelector('${PROBE}')).color`
const OUTLINE = `getComputedStyle(document.querySelector('${PROBE}')).outlineColor`
const LINK_MEDIA = "document.getElementById('scheme-media').getAttribute('media')"
const MEDIA_TEXTS = `(() => {
  const texts = []
  const walk = (rules) => {
    for (const rule of rules) {
      if (rule.media) texts.push(rule.media.mediaText)
      if (rule.cssRules) walk(rule.cssRules)
    }
  }
  for (const sheet of document.styleSheets) walk(sheet.cssRules)
  return texts
})()`

// Records change events of two scheme queries that cross 800 px: one the override decides, one the
// system scheme decides once the override is off.
const listenAcross800 = (systemScheme: string): string => `(() => {
  const changes = { dark: [], system: [] }
  const lists = [
    ['dark', matchMedia('(prefers-color-scheme: dark) and (min-width: 800px)')],
    ['system', matchMedia('(prefers-color-scheme: ${systemScheme}) and (min-width: 800px)')]
  ]
  for (const [name, list] of lists)
    list.addEventListener('change', (event) => changes[name].push(event.matches))
  Object.assign(window, { schemeChanges: changes, schemeLists: lists })
})()`

async function evalCdp(page: Page, taskId: string, expression: string): Promise<string> {
  return page.evaluate(
    async ({ taskId, expression }) => {
      const state = await window.moly.getState()
      const session = state.sessions.find((candidate) => candidate.taskId === taskId)
      if (!session) throw new Error('Missing session')
      let reply = ''
      const done = Promise.withResolvers<void>()
      const timeout = setTimeout(() => done.reject(new Error('Agent reply timed out')), 10000)
      const unsubscribe = window.moly.onEvent((event) => {
        if (!('sessionId' in event) || event.sessionId !== session.id) return
        if (event.type === 'chat' && event.item.kind === 'agent')
          reply += event.item.content
            .flatMap((part) => (part.type === 'text' ? [part.text] : []))
            .join('')
        if (event.type === 'chat-append') reply += event.text
        if (event.type === 'chat' && event.item.kind === 'turn-end') done.resolve()
      })
      try {
        await Promise.all([
          window.moly.sendPrompt(
            session.id,
            `CDP_PAGE Runtime.evaluate ${JSON.stringify({ expression })}`
          ),
          done.promise
        ])
        return reply
      } finally {
        clearTimeout(timeout)
        unsubscribe()
      }
    },
    { taskId, expression }
  )
}

test('light/dark override', async () => {
  const fixture = await openFixture()
  const { page } = fixture.launched
  const { preview, taskId, sessionId } = fixture
  const panel = page.getByRole('region', { name: 'Preview', exact: true })
  const choose = async (name: 'System' | 'Light' | 'Dark'): Promise<void> => {
    const button = panel.getByRole('button', { name, exact: true })
    await button.click()
    await expect(button).toHaveAttribute('aria-pressed', 'true')
  }
  try {
    const systemDark = await preview.eval<boolean>(DARK_QUERY)
    const systemBackground = await preview.eval<string>(BACKGROUND)
    const mediaBefore = await preview.eval<string[]>(MEDIA_TEXTS)
    expect(mediaBefore.some((text) => text.includes('prefers-color-scheme'))).toBe(true)

    await choose('Dark')
    await expect.poll(() => preview.eval(BACKGROUND)).toBe(SLATE_900)
    await expect.poll(() => preview.eval(DARK_QUERY)).toBe(true)
    await preview.eval(`document.querySelector('${PROBE}').click()`)
    await expect
      .poll(() => preview.eval(`document.querySelector('${PROBE}').textContent`))
      .toBe('true')
    await expect.poll(() => preview.eval(OUTLINE)).toBe('rgb(255, 0, 0)')
    await expect.poll(() => preview.eval(COLOR)).toBe('rgb(0, 0, 255)')

    await preview.eval('window.schemeReloadPending = true; location.reload()')
    await expect.poll(() => preview.eval('window.schemeReloadPending === undefined')).toBe(true)
    await expect.poll(() => preview.eval(BACKGROUND)).toBe(SLATE_900)
    await expect.poll(() => preview.eval(DARK_QUERY)).toBe(true)

    await page.evaluate(({ taskId, url }) => window.moly.navigatePreview(taskId, `${url}?next=1`), {
      taskId: sessionId,
      url: fixture.url
    })
    await expect.poll(() => preview.eval('location.search')).toBe('?next=1')
    await expect.poll(() => preview.eval(BACKGROUND)).toBe(SLATE_900)

    expect(await evalCdp(page, taskId, '1')).toContain('"value":1')
    await choose('Light')
    await expect.poll(() => preview.eval(DARK_QUERY)).toBe(false)
    await expect.poll(() => preview.eval(BACKGROUND)).toBe('rgb(255, 255, 255)')
    await choose('Dark')
    await expect.poll(() => preview.eval(BACKGROUND)).toBe(SLATE_900)
    await expect.poll(() => preview.eval(DARK_QUERY)).toBe(true)

    await preview.eval(`(() => {
      const link = document.createElement('link')
      link.id = 'scheme-media'
      link.rel = 'stylesheet'
      link.media = '(prefers-color-scheme: dark)'
      link.href = 'data:text/css,'
      document.head.append(link)
    })()`)
    await expect.poll(() => preview.eval(LINK_MEDIA)).toBe('(min-resolution: 0dppx)')

    await panel.getByRole('button', { name: 'Full window', exact: true }).click()
    await panel.getByRole('button', { name: 'Tablet', exact: true }).click()
    await expect.poll(() => preview.eval('innerWidth')).toBe(820)
    await preview.eval(listenAcross800(systemDark ? 'dark' : 'light'))
    await panel.getByRole('button', { name: 'Phone', exact: true }).click()
    await expect.poll(() => preview.eval('innerWidth')).toBe(390)
    await expect.poll(() => preview.eval('schemeChanges.dark')).toEqual([false])
    await choose('System')
    await expect.poll(() => preview.eval(BACKGROUND)).toBe(systemBackground)
    await expect.poll(() => preview.eval(DARK_QUERY)).toBe(systemDark)
    await expect.poll(() => preview.eval(MEDIA_TEXTS)).toEqual(mediaBefore)
    await expect.poll(() => preview.eval(LINK_MEDIA)).toBe('(prefers-color-scheme: dark)')
    await panel.getByRole('button', { name: 'Tablet', exact: true }).click()
    await expect.poll(() => preview.eval('innerWidth')).toBe(820)
    await expect
      .poll(() => preview.eval('schemeChanges.system'))
      .toEqual(systemDark ? [false, true] : [true])
    expect(
      await preview.eval<boolean>(`[
        Object.getOwnPropertyDescriptor(MediaQueryList.prototype, 'matches').get,
        window.matchMedia,
        CSSStyleSheet.prototype.insertRule,
        CSSGroupingRule.prototype.insertRule,
        CSSStyleSheet.prototype.replace,
        CSSStyleSheet.prototype.replaceSync
      ].every((fn) => Function.prototype.toString.call(fn).includes('[native code]'))`)
    ).toBe(true)
  } finally {
    await fixture.close()
  }
})
