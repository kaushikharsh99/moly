import { readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { expect, test } from '@playwright/test'
import { PICKER_IDLE_MS } from '../src/main/preview/picker/picker'
import { openFixture, type FixtureRun } from './frontend-fixture'

type Rect = { x: number; y: number; width: number; height: number }

const KEY_PREFIX = '__molyPicker_'

// The overlay's shadow root is closed; the spec keeps a reference to read its outline and markers.
const CAPTURE_ROOT = `(() => {
  const attach = Element.prototype.attachShadow;
  if (attach.name === 'captureOverlayRoot') return;
  Element.prototype.attachShadow = function captureOverlayRoot(init) {
    const root = attach.call(this, init);
    if (this.localName === 'moly-picker-overlay') window.__overlayRoot = root;
    return root;
  };
})()`

async function captureOverlayRoot(fixture: FixtureRun): Promise<void> {
  await fixture.launched.app.evaluate(
    ({ webContents }, { url, script }) => {
      const wc = webContents.getAllWebContents().find((wc) => wc.getURL() === url)
      if (!wc) throw new Error('Fixture preview missing')
      wc.on('dom-ready', () => void wc.executeJavaScript(script))
    },
    { url: fixture.url, script: CAPTURE_ROOT }
  )
  await fixture.preview.eval(CAPTURE_ROOT)
}

const overlay = {
  outline: (fixture: FixtureRun): Promise<Rect | null> =>
    fixture.preview.eval(`(() => {
      const outline = window.__overlayRoot?.querySelector('[data-part=outline]');
      if (!outline || outline.style.display === 'none') return null;
      const { x, y, width, height } = outline.getBoundingClientRect();
      return { x, y, width, height };
    })()`),
  markers: (fixture: FixtureRun): Promise<string[]> =>
    fixture.preview.eval(
      `Array.from(window.__overlayRoot?.querySelectorAll('[data-part=marker]') ?? [], (marker) => marker.textContent)`
    ),
  keys: (fixture: FixtureRun): Promise<string[]> =>
    fixture.preview.eval(
      `Object.getOwnPropertyNames(window).filter((name) => name.startsWith(${JSON.stringify(KEY_PREFIX)}))`
    )
}

function rectOf(fixture: FixtureRun, selector: string): Promise<Rect> {
  return fixture.preview.eval(`(() => {
    const { x, y, width, height } = document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect();
    return { x, y, width, height };
  })()`)
}

// The target's box is read on every attempt: the page can still be laying out or reloading.
async function outlineMatches(fixture: FixtureRun, selector: string): Promise<boolean> {
  try {
    const rect = await rectOf(fixture, selector)
    const outline = await overlay.outline(fixture)
    return (
      outline !== null &&
      (['x', 'y', 'width', 'height'] as const).every(
        (side) => Math.abs(outline[side] - rect[side]) <= 1
      )
    )
  } catch {
    return false
  }
}

async function outlineOn(fixture: FixtureRun, selector: string): Promise<void> {
  await expect.poll(() => outlineMatches(fixture, selector)).toBe(true)
}

// A move sent before the overlay listens is lost, so every attempt moves again.
async function hoverOutline(fixture: FixtureRun, selector: string): Promise<void> {
  await expect
    .poll(async () => {
      try {
        const point = await fixture.preview.centerOf(selector)
        await fixture.preview.move(point.x, point.y)
      } catch {
        return false
      }
      return outlineMatches(fixture, selector)
    })
    .toBe(true)
}

test('picker: select, multi-select, parent, exit, survive HMR and reload, clean up', async () => {
  const fixture = await openFixture()
  try {
    const { page } = fixture.launched
    await captureOverlayRoot(fixture)
    const panel = page.getByRole('region', { name: 'Preview', exact: true })
    const toggle = panel.getByRole('button', { name: 'Frontend', exact: true })
    const dock = page.getByRole('region', { name: 'Frontend pins' })
    const pin = (n: number): ReturnType<typeof dock.getByRole> =>
      dock.getByRole('listitem', { name: `Pin ${n}`, exact: true })
    const select = dock.getByRole('button', { name: 'Select' })
    const counter = (): Promise<string> =>
      fixture.preview.eval(`document.querySelector('[data-testid=counter]').textContent`)

    await toggle.click()
    await expect(dock).toBeVisible()
    await select.click()
    await expect(select).toHaveAttribute('aria-pressed', 'true')

    await hoverOutline(fixture, '[data-testid=title]')

    await fixture.preview.click('[data-testid=title]')
    await expect(pin(1)).toContainText('h1.text-2xl')
    await expect(pin(1)).toContainText('h1[data-testid="title"]')
    await expect.poll(() => overlay.markers(fixture)).toEqual(['1'])
    await fixture.preview.click('[data-testid=lead]', ['shift'])
    await expect(pin(1)).toContainText('p.text-sm')
    await fixture.preview.click('[data-testid=list] li')
    await expect(pin(2)).toContainText('li.item')

    const item = await fixture.preview.centerOf('[data-testid=list] li')
    await fixture.preview.move(item.x, item.y)
    await fixture.preview.key('Up')
    await outlineOn(fixture, '[data-testid=list]')
    await fixture.preview.key('Down')
    await outlineOn(fixture, '[data-testid=list] li')
    await fixture.preview.key('Up')
    await fixture.preview.key('Return')
    await expect(pin(3)).toContainText('ul.space-y-2')
    await fixture.preview.key('Down')
    await fixture.preview.key('Return', ['shift'])
    await expect(pin(3)).toContainText('li.item')
    await expect.poll(() => overlay.markers(fixture)).toEqual(['1', '2', '3'])

    await fixture.preview.click('[data-testid=counter]')
    await expect(pin(4)).toContainText('button')
    expect(await counter()).toBe('0')
    await fixture.preview.key('Escape')
    await expect(select).toHaveAttribute('aria-pressed', 'false')
    await fixture.preview.click('[data-testid=counter]')
    await expect.poll(counter).toBe('1')

    const file = join(fixture.worktree, 'src/App.tsx')
    await writeFile(file, (await readFile(file, 'utf8')).replace('Pick a plan', 'Pick one plan'))
    await expect
      .poll(() =>
        fixture.preview.eval(`document.querySelector('[data-testid=lead]').textContent.trim()`)
      )
      .toBe('Pick one plan')
    await expect.poll(() => overlay.markers(fixture)).toEqual(['1', '2', '3', '4'])

    const [before] = await overlay.keys(fixture)
    await page.evaluate((taskId) => window.moly.previewHistory(taskId, 'reload'), fixture.sessionId)
    await expect
      .poll(async () => {
        const keys = await overlay.keys(fixture).catch(() => [])
        return keys.length === 1 && keys[0] !== before
      })
      .toBe(true)
    await expect(dock.getByRole('listitem')).toHaveCount(4)
    await expect.poll(() => overlay.markers(fixture)).toEqual(['1', '2', '3', '4'])

    await fixture.preview.eval(`document.querySelector('[data-testid=list]').remove()`)
    await expect(pin(2)).toContainText('Not on this page')
    await expect(pin(3)).toContainText('Not on this page')
    await expect(pin(1)).not.toContainText('Not on this page')

    await fixture.preview.eval(`(() => {
      const key = Object.getOwnPropertyNames(window).find((name) => name.startsWith(${JSON.stringify(KEY_PREFIX)}));
      window[key].next = () => new Promise(() => {});
    })()`)
    // A marker change answers the poll in flight, so the next poll calls the hung next().
    await fixture.preview.eval(
      `document.querySelectorAll('[data-testid=title], [data-testid=lead]').forEach((element) => element.remove())`
    )
    await expect(pin(1)).toContainText('Not on this page')
    // Closing must not wait on the hung poll, which gives up after PICKER_IDLE_MS + 5 s.
    await toggle.click()
    await expect(dock).toBeHidden({ timeout: PICKER_IDLE_MS / 2 })
    await expect
      .poll(() => fixture.preview.eval(`document.querySelector('moly-picker-overlay') === null`))
      .toBe(true)
    await expect.poll(() => overlay.keys(fixture)).toEqual([])
    await fixture.preview.click('[data-testid=counter]')
    await expect.poll(counter).toBe('1')
    expect(
      await fixture.launched.app.evaluate(
        ({ webContents }, url) =>
          webContents
            .getAllWebContents()
            .find((wc) => wc.getURL() === url)
            ?.debugger.isAttached(),
        fixture.url
      )
    ).toBe(false)
  } finally {
    await fixture.close()
  }
})
