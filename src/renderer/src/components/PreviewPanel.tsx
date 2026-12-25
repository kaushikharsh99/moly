import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { ExternalLink, AppWindow, Maximize2, Minimize2, X } from 'lucide-react'
import {
  MIN_PREVIEW_WIDTH,
  type AppState,
  type PreviewState,
  type Task
} from '../../../shared/types'
import { usePreviewCapture } from '../preview-capture'
import { dialogOpen, overlayOpen } from '../dom'
import { errorMessage } from '../format'
import { apply, run, useMoly } from '../store'
import { t } from '../strings/t'
import { DEVICES } from '../../../shared/preview-device'
import { NAVIGATION } from '../preview-options'
import { usePopover } from '../hooks'
import { FOLD_ORDER, hiddenCount, untruncatedWidth } from '../preview-fold'
import { PreviewOverflowMenu } from './PreviewOverflowMenu'
import { PreviewViewControls } from './PreviewViewControls'
import { FrontendDock } from './frontend/FrontendDock'

function measureExtra(extra: HTMLElement): number {
  const text = extra.querySelector<HTMLElement>('[data-fold-text]') ?? extra
  const style = getComputedStyle(extra)
  return untruncatedWidth({
    width: extra.getBoundingClientRect().width,
    hiddenText: text.scrollWidth - text.clientWidth,
    maxWidth: parseFloat(style.maxWidth) || Infinity,
    margins: (parseFloat(style.marginLeft) || 0) + (parseFloat(style.marginRight) || 0)
  })
}

export function PreviewPanel({
  task,
  preview,
  state
}: {
  task: Task
  preview: PreviewState
  state: AppState
}): React.JSX.Element {
  const body = useRef<HTMLDivElement>(null)
  const bar = useRef<HTMLFormElement>(null)
  const [folded, setFolded] = useState(0)
  const hidden = FOLD_ORDER.slice(0, folded)
  const menu = usePopover<HTMLDivElement>()
  const section = useRef<HTMLElement>(null)
  const [draft, setDraft] = useState<string | null>(null)
  const url = draft ?? preview.url ?? ''
  const pageShown = preview.url !== null && preview.url !== 'about:blank'
  const [dialog, setDialog] = useState(overlayOpen)
  const frozen = usePreviewCapture(
    preview.sessionId,
    pageShown && preview.placement === 'panel' && (menu.open || dialog)
  )
  useLayoutEffect(() => {
    const update = (): void => setDialog(overlayOpen())
    const observer = new MutationObserver(update)
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['open', 'role']
    })
    update()
    return () => observer.disconnect()
  }, [])
  useLayoutEffect(() => {
    const sessionId = preview.sessionId
    return () => {
      run(window.moly.setPreviewBounds(sessionId, null))
    }
  }, [preview.sessionId])
  const [error, setError] = useState<string | null>(null)
  const [full, setFull] = useState(false)
  const [width, setWidth] = useState<number | null>(state.settings.previewWidth)
  const shown = width === null ? null : Math.max(MIN_PREVIEW_WIDTH, width)
  const suggested = useMoly((store): string | null => {
    if (preview.url !== null && preview.url !== 'about:blank') return null
    for (const session of state.sessions.filter((session) => session.taskId === task.id)) {
      const url = store.devServerUrls[session.id]
      if (url) return url
    }
    return null
  })
  const driver = preview.driven && state.sessions.find(({ id }) => id === preview.sessionId)
  const pins = useMoly((store) => store.frontendPins[preview.sessionId])
  const schemeNotice = useMoly((store) => store.schemes[preview.sessionId]?.notice ?? null)
  const dockOpen = pins?.open ?? false
  useEffect(() => {
    run(
      window.moly.getPins(preview.sessionId).then((pins) => apply({ type: 'frontend-pins', pins }))
    )
  }, [preview.sessionId])
  useEffect(() => {
    const leave = (): void => {
      if (!dialogOpen()) setFull(false)
    }
    const key = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') leave()
    }
    window.addEventListener('keydown', key)
    const unsubscribe = window.moly.onEvent((event) => {
      if (event.type === 'preview-escape' && event.sessionId === preview.sessionId) leave()
    })
    return () => {
      window.removeEventListener('keydown', key)
      unsubscribe()
    }
  }, [preview.sessionId])
  useLayoutEffect(() => {
    const element = bar.current
    if (!element) return
    const fold = (): void => {
      const extras = [...element.querySelectorAll<HTMLElement>('[data-fold-extra]')].map(
        measureExtra
      )
      setFolded(hiddenCount(element.getBoundingClientRect().width, extras))
    }
    const resize = new ResizeObserver(fold)
    resize.observe(element)
    fold()
    return () => resize.disconnect()
  }, [full, suggested, task.title])
  const { setOpen: setMenuOpen } = menu
  useEffect(() => {
    if (folded === 0) setMenuOpen(false)
  }, [folded, setMenuOpen])
  useLayoutEffect(() => {
    let last = ''
    const update = (): void => {
      const rect = body.current?.getBoundingClientRect()
      const bounds =
        pageShown &&
        preview.placement === 'panel' &&
        !frozen.hidden &&
        rect &&
        rect.width > 0 &&
        rect.height > 0
          ? { x: rect.x, y: rect.y, width: rect.width, height: rect.height }
          : null
      const serialized = JSON.stringify(bounds)
      if (serialized === last) return
      last = serialized
      run(window.moly.setPreviewBounds(preview.sessionId, bounds))
    }
    const resize = new ResizeObserver(update)
    if (body.current) resize.observe(body.current)
    window.addEventListener('resize', update)
    update()
    return () => {
      resize.disconnect()
      window.removeEventListener('resize', update)
    }
  }, [preview.sessionId, preview.placement, full, pageShown, frozen.hidden])
  const act = (action: Promise<unknown>): void => {
    setError(null)
    void action.catch((failure: unknown) => setError(errorMessage(failure)))
  }
  const frontendDisabled = !pageShown && !dockOpen
  const toggleFrontend = (): void => act(window.moly.setFrontendOpen(preview.sessionId, !dockOpen))
  const toggleFull = (): void => setFull(!full)
  const openInBrowser = (): void => act(window.moly.openPreviewInBrowser(preview.sessionId))
  const FullIcon = full ? Minimize2 : Maximize2
  const currentWidth = (): number =>
    shown ?? section.current?.getBoundingClientRect().width ?? MIN_PREVIEW_WIDTH
  const saveWidth = (next: number): void => {
    setWidth(next)
    run(window.moly.updateSettings({ previewWidth: next }))
  }
  return (
    <section
      ref={section}
      data-preview-full={full || undefined}
      aria-label={t('preview.title')}
      className={`${full ? 'absolute inset-0 z-10' : 'relative shrink-0'} flex min-h-0 flex-col border-l border-line bg-bg`}
      style={
        full
          ? undefined
          : { width: shown ?? '50%', minWidth: MIN_PREVIEW_WIDTH, maxWidth: 'calc(100% - 360px)' }
      }
    >
      {!full && (
        <div
          role="separator"
          aria-label={t('preview.resize')}
          aria-orientation="vertical"
          aria-valuemin={MIN_PREVIEW_WIDTH}
          aria-valuenow={shown === null ? undefined : Math.round(shown)}
          tabIndex={0}
          className="absolute inset-y-0 -left-1 z-10 w-2 cursor-col-resize"
          onPointerDown={(event) => event.currentTarget.setPointerCapture(event.pointerId)}
          onPointerMove={(event) => {
            if (!event.currentTarget.hasPointerCapture(event.pointerId)) return
            const right =
              event.currentTarget.parentElement?.getBoundingClientRect().right ?? window.innerWidth
            setWidth(Math.max(MIN_PREVIEW_WIDTH, right - event.clientX))
          }}
          onPointerUp={(event) => {
            event.currentTarget.releasePointerCapture(event.pointerId)
            saveWidth(currentWidth())
          }}
          onKeyDown={(event) => {
            if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
            event.preventDefault()
            saveWidth(
              Math.max(MIN_PREVIEW_WIDTH, currentWidth() + (event.key === 'ArrowLeft' ? 20 : -20))
            )
          }}
        />
      )}
      <form
        ref={bar}
        className="pv-bar"
        onSubmit={(event) => {
          event.preventDefault()
          act(window.moly.navigatePreview(preview.sessionId, url))
          setDraft(null)
        }}
      >
        {full && (
          <span
            data-fold-extra
            className="mr-2 ml-1 max-w-[260px] truncate text-[13px] font-semibold"
          >
            {task.title}
          </span>
        )}
        {NAVIGATION.filter(([action]) => !hidden.includes(action)).map(([action, Icon]) => (
          <button
            key={action}
            type="button"
            className="icon-btn"
            aria-label={t(`preview.${action}`)}
            title={t(`preview.${action}`)}
            onClick={() => act(window.moly.previewHistory(preview.sessionId, action))}
          >
            <Icon className="lucide size-3.5" />
          </button>
        ))}
        <input
          className="pv-url"
          aria-label={t('preview.url')}
          value={url}
          onChange={(event) => setDraft(event.target.value)}
        />
        {suggested && (
          <button
            type="button"
            data-fold-extra
            className="btn pv-chip"
            title={t('preview.openUrl', { url: suggested })}
            onClick={() => act(window.moly.navigatePreview(preview.sessionId, suggested))}
          >
            <span data-fold-text className="truncate">
              {t('preview.openUrl', { url: suggested })}
            </span>
          </button>
        )}
        <div className="flex-1" />
        <PreviewViewControls preview={preview} hidden={hidden} act={act} />
        {!hidden.includes('frontend') && (
          <button
            type="button"
            className="btn"
            aria-pressed={dockOpen}
            disabled={frontendDisabled}
            onClick={toggleFrontend}
          >
            {t('frontend.toggle')}
          </button>
        )}
        {!hidden.includes('openInBrowser') && (
          <button
            type="button"
            className="icon-btn"
            aria-label={t('preview.openInBrowser')}
            title={t('preview.openInBrowser')}
            onClick={openInBrowser}
          >
            <ExternalLink className="lucide size-3.5" />
          </button>
        )}
        {!hidden.includes('full') && (
          <button
            type="button"
            className="icon-btn"
            aria-label={t(full ? 'preview.restore' : 'preview.full')}
            title={t(full ? 'preview.restore' : 'preview.full')}
            aria-pressed={full}
            onClick={toggleFull}
          >
            <FullIcon className="lucide size-3.5" />
          </button>
        )}
        {!hidden.includes('separate') && (
          <button
            type="button"
            className="icon-btn"
            aria-label={t('preview.separate')}
            title={t('preview.separate')}
            disabled={preview.placement === 'window'}
            onClick={() => act(window.moly.detachPreview(preview.sessionId))}
          >
            <AppWindow className="lucide size-3.5" />
          </button>
        )}
        {folded > 0 && (
          <PreviewOverflowMenu
            hidden={hidden}
            preview={preview}
            full={full}
            dockOpen={dockOpen}
            frontendDisabled={frontendDisabled}
            popover={menu}
            act={act}
            toggleFrontend={toggleFrontend}
            toggleFull={toggleFull}
          />
        )}
        <button
          type="button"
          className="icon-btn"
          aria-label={t('preview.close')}
          title={t('preview.close')}
          onClick={() =>
            act(
              (dockOpen
                ? window.moly.setFrontendOpen(preview.sessionId, false)
                : Promise.resolve()
              ).then(() => window.moly.closePreview(preview.sessionId))
            )
          }
        >
          <X className="lucide size-3.5" />
        </button>
      </form>
      {preview.deviceClamped && preview.device && (
        <p role="status" className="pv-drive">
          {t('preview.deviceClamped', {
            device: t(`preview.${preview.device}`),
            width: DEVICES[preview.device].width
          })}
        </p>
      )}
      {schemeNotice && (
        <p role="status" className="pv-drive">
          {schemeNotice}
        </p>
      )}
      {driver && (
        <div className="pv-drive" role="status">
          {t('preview.driven', { label: driver.name })}
        </div>
      )}
      {(error || preview.error) && (
        <p
          role="alert"
          className="flex min-h-[30px] flex-none items-center border-b border-line px-3 py-1 text-xs text-st-error"
        >
          {error || preview.error}
        </p>
      )}
      {preview.placement === 'window' ? (
        <div className="grid flex-1 place-content-center justify-items-center gap-1.5 text-center">
          <span className="empty-icon" aria-hidden="true">
            <AppWindow />
          </span>
          <p className="text-[13px] font-medium text-fg">{t('preview.detached')}</p>
          <button className="btn" onClick={() => act(window.moly.dockPreview(preview.sessionId))}>
            {t('preview.dock')}
          </button>
        </div>
      ) : (
        <div ref={body} className="relative min-h-0 flex-1" aria-busy={preview.loading}>
          {frozen.capture && (
            <img
              alt=""
              src={frozen.capture.url}
              className="pointer-events-none absolute"
              style={{
                left: frozen.capture.bounds.x,
                top: frozen.capture.bounds.y,
                width: frozen.capture.bounds.width,
                height: frozen.capture.bounds.height
              }}
              onLoad={frozen.loaded}
              onError={frozen.failed}
            />
          )}
          {!pageShown && (
            <div className="flex h-full flex-col items-center justify-center gap-1.5 bg-bg text-center">
              <p className="text-[13px] font-medium text-fg">
                {preview.title || t('preview.empty')}
              </p>
              <p className="text-xs text-muted">
                {suggested ? t('preview.suggestHint', { url: suggested }) : t('preview.emptyHint')}
              </p>
            </div>
          )}
        </div>
      )}
      {pins?.open && <FrontendDock pins={pins} act={act} />}
    </section>
  )
}
