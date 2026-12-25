import { plural, t } from '../renderer/src/strings/t'
import { UI_FONT_STACK } from '../shared/fonts'
import type { Platform } from '../shared/platform'
import type { RestartProgress, RestartStepId, RestartStepState } from './soft-restart'

const RESTART_NOW_URL = 'moly-restart:now'
const RESTART_CANCEL_URL = 'moly-restart:cancel'

export function restartAction(url: string): 'restartNow' | 'cancel' | null {
  if (url === RESTART_NOW_URL) return 'restartNow'
  return url === RESTART_CANCEL_URL ? 'cancel' : null
}

const GLYPHS: Record<RestartStepState, string> = {
  pending: '<svg class="idle" viewBox="0 0 24 24"><circle cx="12" cy="12" r="4.5"/></svg>',
  skipped: '<svg class="idle" viewBox="0 0 24 24"><circle cx="12" cy="12" r="4.5"/></svg>',
  running:
    '<svg class="run" viewBox="0 0 24 24"><circle cx="12" cy="12" r="8" opacity=".3"/><path d="M12 4a8 8 0 0 1 6.93 12"/></svg>',
  done: '<svg class="done" viewBox="0 0 24 24"><circle cx="12" cy="12" r="8"/><path d="m8.6 12.3 2.3 2.3 4.6-4.7"/></svg>'
}

function escape(text: string): string {
  return text.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`)
}

function turnsLabel(progress: RestartProgress, running: boolean, now: number): string {
  const turns = progress.turns
  if (!turns || !running) return t('restart.turnsEnded')
  return plural('restart.turns', turns.sessions.length, {
    seconds: Math.max(0, Math.ceil((turns.deadline - now) / 1000))
  })
}

function stepLabel(id: Exclude<RestartStepId, 'turns'>, quit: boolean): string {
  return t(quit && id === 'restarting' ? 'restart.quitting' : `restart.${id}`)
}

export function restartBody(progress: RestartProgress, now: number): string {
  const waiting = progress.steps.some(({ id, state }) => id === 'turns' && state === 'running')
  const steps = progress.steps
    .filter(({ id }) => id !== 'turns' || progress.turns)
    .map(({ id, state }) => {
      const label =
        id === 'turns' ? turnsLabel(progress, waiting, now) : stepLabel(id, progress.quit)
      const text = escape(state === 'skipped' ? t('restart.skipped', { step: label }) : label)
      const names =
        id === 'turns' && waiting && progress.turns
          ? `<ul>${progress.turns.sessions.map((name) => `<li>${escape(name)}</li>`).join('')}</ul>`
          : ''
      return `<li class="${state}">${GLYPHS[state]}<div>${text}${names}</div></li>`
    })
    .join('')
  const actions = waiting
    ? `<footer><a class="btn" href="${RESTART_CANCEL_URL}">${t('restart.cancel')}</a><a class="btn primary" href="${RESTART_NOW_URL}">${t(progress.quit ? 'quit.now' : 'restart.now')}</a></footer>`
    : ''
  return `<ol>${steps}</ol>${actions}`
}

const LIGHT =
  '--bg:#fff;--fg:#171717;--muted:#6b6b6b;--control:#fff;--line:#e5e5e5;--line-strong:#d4d4d4;--st-run:#3d3d3d;--st-idle:#8a8a8a;--st-done:#2a9257;--scroll-thumb:#8a8a8a'
const DARK =
  '--bg:#141414;--fg:#ededed;--muted:#9b9b9b;--control:#262626;--line:rgba(255,255,255,.08);--line-strong:rgba(255,255,255,.13);--st-run:#d4d4d4;--st-idle:#858585;--st-done:#3fb26f;--scroll-thumb:#6e6e6e'

export function restartTitle(quit: boolean): string {
  return t(quit ? 'restart.quitTitle' : 'restart.title')
}

// Windows draws wide system scrollbars unless told otherwise; macOS overlays its own.
const WINDOWS_SCROLLBARS = 'scrollbar-width:thin;scrollbar-color:var(--scroll-thumb) transparent'

export function restartDocument(dark: boolean, title: string, platform: Platform): string {
  return `<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'"><title>${escape(title)}</title><style>
:root{${dark ? DARK : LIGHT};--accent:#4653e3;--on-accent:#fff;color-scheme:${dark ? 'dark' : 'light'}}
html,body{height:100%;margin:0}body{display:flex;flex-direction:column;background:var(--bg);color:var(--fg);font:13px ${UI_FONT_STACK}}
ol,ul{list-style:none;margin:0;padding:0}ol{flex:1;overflow:auto;padding:16px 20px${platform === 'windows' ? `;${WINDOWS_SCROLLBARS}` : ''}}li{display:flex;gap:8px;margin:8px 0;line-height:14px}li.pending,li.skipped{color:var(--muted)}
ul{margin-top:6px;color:var(--muted)}ul li{margin:4px 0}
svg{flex:none;width:14px;height:14px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}.run{color:var(--st-run);animation:spin 1.1s linear infinite}.idle{color:var(--st-idle)}.done{color:var(--st-done)}
@keyframes spin{to{transform:rotate(360deg)}}@media(prefers-reduced-motion:reduce){.run{animation:none}}
footer{display:flex;justify-content:flex-end;gap:8px;padding:12px 20px;border-top:1px solid var(--line)}
.btn{display:inline-flex;align-items:center;height:26px;padding:0 10px;border:1px solid var(--line-strong);border-radius:6px;background:var(--control);color:var(--fg);font-weight:500;text-decoration:none}.primary{border-color:var(--accent);background:var(--accent);color:var(--on-accent)}
</style><body></body>`
}
